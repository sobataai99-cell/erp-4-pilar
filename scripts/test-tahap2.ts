/**
 * Uji fungsional Tahap 2 terhadap database asli (baca + round-trip aman).
 * Jalankan: npx tsx --env-file=.env.local scripts/test-tahap2.ts
 * - Login: verifikasi kata sandi + TOTP (buat secret, buat kode, verifikasi).
 * - Harga: getPrice member & quantity.
 * - PPn: calcPpn.
 * - FEFO: keluarkan 1 Cat Kayu (harus dari batch paling dekat kadaluarsa),
 *   lalu kembalikan 1 ke batch yang sama (netto nol).
 * - Poin: pointsFor per tier.
 * - Approval: buat approval uji → setujui sebagai Owner → hapus lagi.
 * - Nomor faktur pajak: format + reset urutan ke 0 sesudahnya.
 * - Jurnal: semua jurnal tetap seimbang.
 */
import { config } from "dotenv";
config({ path: ".env.local" });
import { eq, sql } from "drizzle-orm";
import { db } from "../src/db";
import * as schema from "../src/db/schema";
import { verifyPassword } from "../src/lib/auth";
import { newTotpSecret, totpAuthUrl } from "../src/lib/auth";
import { generateSync } from "otplib";
import { verifyTotp } from "../src/lib/auth";
import { getPrice, pointsFor, calcTier } from "../src/lib/pricing";
import { calcPpn } from "../src/lib/tax";
import { nextTaxInvoiceNumber } from "../src/lib/tax";
import { setSetting } from "../src/lib/settings";
import { issueStockFEFO, receiveStock, getBatches } from "../src/lib/inventory";
import { requestApproval, decideApproval, listApprovals } from "../src/lib/approvals";

let pass = 0;
let fail = 0;
function check(name: string, cond: boolean, detail = "") {
  if (cond) {
    pass++;
    console.log(`  OK   ${name}${detail ? ` — ${detail}` : ""}`);
  } else {
    fail++;
    console.log(`  GAGAL ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

async function main() {
  if (!db) throw new Error("DATABASE_URL belum diisi di .env.local");

  console.log("1) Login & 2FA");
  const users = await db.select().from(schema.users);
  const hartono = users.find((u) => u.username === "hartono");
  check("user hartono ada (Owner)", !!hartono && hartono.role === "Owner");
  check("password awal Rancang123 benar", hartono ? await verifyPassword("Rancang123", hartono.passwordHash) : false);
  check("password salah ditolak", hartono ? !(await verifyPassword("salah123", hartono.passwordHash)) : false);
  const secret = newTotpSecret();
  const url = totpAuthUrl(secret, "hartono");
  check("URL authenticator (otpauth://) terbentuk", url.startsWith("otpauth://totp/"));
  const code = generateSync({ secret });
  check("kode TOTP terverifikasi", verifyTotp(secret, code));
  check("kode salah ditolak", !verifyTotp(secret, "000000"));

  console.log("2) Mesin harga (member & quantity)");
  const p1 = await getPrice("PRD-MEJA-01", "CUST-001", 1); // Ibu Sari = Silver (-5%)
  check("Meja utk Silver = Rp807.500", p1.unitPrice === 807500, `dapat ${p1.unitPrice} (${p1.source})`);
  const p2 = await getPrice("PRD-KURSI-01", "CUST-003", 1); // PT Karya Bersama = Gold (-10%)
  check("Kursi utk Gold = Rp405.000", p2.unitPrice === 405000, `dapat ${p2.unitPrice} (${p2.source})`);
  const p3 = await getPrice("PRD-MEJA-01", null, 10); // bukan member, qty 10 → harga quantity -5%
  check("Meja qty 10 (bukan member) = Rp807.500", p3.unitPrice === 807500, `dapat ${p3.unitPrice} (${p3.source})`);
  const p4 = await getPrice("PRD-MEJA-01", null, 1);
  check("Meja eceran bukan member = Rp850.000", p4.unitPrice === 850000, `dapat ${p4.unitPrice}`);

  console.log("3) PPn & poin");
  const ppn = calcPpn([{ price: 850000, qty: 1, taxClass: "kena_ppn" }], 0, true);
  check("PPn 1 meja = DPP 850.000 + PPn 93.500", ppn.dpp === 850000 && ppn.ppn === 93500, `DPP ${ppn.dpp}, PPn ${ppn.ppn}`);
  const ppnOff = calcPpn([{ price: 850000, qty: 1, taxClass: "kena_ppn" }], 0, false);
  check("PKP mati → PPn 0", ppnOff.ppn === 0);
  check("1jt belanja Gold = 150 poin", pointsFor(1000000, "Gold") === 150);
  check("tier Rp17jt = Silver", calcTier(17000000) === "Silver");
  check("tier Rp25,5jt = Gold", calcTier(25500000) === "Gold");

  console.log("4) FEFO (Cat Kayu: batch 2026-12-20 harus keluar dulu)");
  const before = await getBatches("PRD-CAT-01");
  const near = before.find((b) => b.batchNo === "B-CAT-2026-001");
  const far = before.find((b) => b.batchNo === "B-CAT-2026-002");
  check("2 batch Cat Kayu ada", before.length === 2 && !!near && !!far, `batch: ${before.map((b) => `${b.batchNo}=${b.qty}`).join(", ")}`);
  const out = await issueStockFEFO({ productId: "PRD-CAT-01", qty: 1, refType: "uji", refId: "TEST-FEFO", note: "Uji FEFO Tahap 2" });
  check("keluarkan 1 kaleng berhasil", out.ok, out.error ?? "");
  check("yang terpakai batch 2026-12-20", (out.usedBatches ?? [])[0]?.batchNo === "B-CAT-2026-001", JSON.stringify(out.usedBatches));
  const back = await receiveStock({ productId: "PRD-CAT-01", qty: 1, batchNo: "B-CAT-2026-001", expiryDate: "2026-12-20", costPrice: 40000, refType: "uji", refId: "TEST-FEFO", note: "Kembalikan uji FEFO" });
  check("kembalikan 1 kaleng berhasil", back.ok);
  const after = await getBatches("PRD-CAT-01");
  check("stok batch kembali seperti semula", after.find((b) => b.batchNo === "B-CAT-2026-001")?.qty === near?.qty && after.find((b) => b.batchNo === "B-CAT-2026-002")?.qty === far?.qty);

  console.log("5) Approval multi-level");
  const apprId = await requestApproval({ type: "po_besar", refType: "PO", refId: "TEST-001", title: "Uji approval", detail: "Data uji — dihapus lagi.", amount: 1000000, requestedBy: "Sistem (uji)" });
  check("permintaan approval dibuat", !!apprId);
  const decided = apprId ? await decideApproval(apprId, "disetujui", { id: 1, name: "Hartono Wijaya", username: "hartono", role: "Owner", employeeId: "KRY-001", totpEnabled: false }) : null;
  check("Owner menyetujui (level 1)", decided?.status === "disetujui", decided?.status);
  if (apprId) await db.delete(schema.approvals).where(eq(schema.approvals.id, apprId));
  const gone = await listApprovals();
  check("approval uji dibersihkan", !gone.some((a) => a.refId === "TEST-001"));

  console.log("6) Nomor faktur pajak");
  const nomor = await nextTaxInvoiceNumber();
  check("format 010.000-26.XXXXXXXX", /^010\.000-26\.\d{8}$/.test(nomor), nomor);
  await setSetting("tax_invoice_seq", "0"); // kembalikan supaya nomor pertama asli tetap ...00000001

  console.log("7) Jurnal tetap seimbang & seed utuh");
  const unbalanced = await db.execute(sql`SELECT je.id FROM journal_entries je JOIN journal_lines jl ON jl.entry_id = je.id GROUP BY je.id HAVING SUM(jl.debit) <> SUM(jl.kredit)`);
  check("semua jurnal seimbang", unbalanced.rows.length === 0, `${unbalanced.rows.length} jurnal tidak seimbang`);
  const counts = await db.execute(sql`SELECT (SELECT COUNT(*) FROM customers) c, (SELECT COUNT(*) FROM products) p, (SELECT COUNT(*) FROM sales_orders) so, (SELECT COUNT(*) FROM purchase_orders) po`);
  const r = counts.rows[0] as Record<string, string>;
  check("seed utuh (4 customer, 8 produk, 5 SO, 2 PO)", r.c === "4" && r.p === "8" && r.so === "5" && r.po === "2", JSON.stringify(r));

  console.log(`\nSELESAI: ${pass} lolos, ${fail} gagal`);
  process.exit(fail > 0 ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
