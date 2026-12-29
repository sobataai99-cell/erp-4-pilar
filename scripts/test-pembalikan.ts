/**
 * Uji Standar Pembalikan Transaksi di database LOKAL PGlite (in-memory).
 * Data live klien TIDAK disentuh sama sekali.
 *
 * Jalankan: npx tsx scripts/test-pembalikan.ts
 *
 * Alur dibuktikan dengan angka persis:
 * penjualan SO→faktur→pembayaran→retur sebagian→retur melebihi asal
 * ditolak→target berkurang tepat satu kali→void sisa lewat retur penuh
 * angka kembali baseline; void POS Pelanggan Retail; batal pembayaran
 * piutang; retur pembelian hutang lunas (kas kembali); batal payroll;
 * approval pembalikan besar; jurnal debit=kredit; neraca selisih Rp0.
 */
import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { eq } from "drizzle-orm";
import * as schema from "../src/db/schema";
import { COA_SEED } from "../src/lib/coa";
import { buildReversalPlan, executeReversalPlan, requestReversal, executeApprovedReversal } from "../src/lib/reversal";
import { computeSalesReport } from "../src/lib/sales-report";

let passed = 0;
let failed = 0;
function check(name: string, ok: boolean, detail = "") {
  if (ok) { passed++; console.log(`  ✓ ${name}`); }
  else { failed++; console.log(`  ✗ ${name} ${detail}`); }
}
const rp = (n: number) => `Rp${n.toLocaleString("id-ID")}`;

async function main() {
  const client = new PGlite();
  const db = drizzle(client, { schema });
  // Terapkan semua migrasi berurutan (termasuk 0017 pembalikan).
  const files = readdirSync("drizzle").filter((f) => f.endsWith(".sql")).sort();
  for (const f of files) {
    const sql = readFileSync(`drizzle/${f}`, "utf8");
    for (const st of sql.split("--> statement-breakpoint").map((x) => x.trim()).filter(Boolean)) {
      await client.query(st);
    }
    // Migrasi seed berikutnya mengasumsikan company 1 sudah ada.
    if (f.startsWith("0000")) {
      await client.query(`INSERT INTO companies (id, name, industry, stage, notes) VALUES (1, 'Uji Lokal', 'Meubel', 'uji', '') ON CONFLICT (id) DO NOTHING`);
    }
  }
  console.log(`Migrasi diterapkan lokal: ${files.length} file (terakhir ${files[files.length - 1]})`);

  // ── Seed minimal ──────────────────────────────────────────────────────
  for (const a of COA_SEED) await db.insert(schema.chartOfAccounts).values({ companyId: 1, ...a, isActive: true });
  const coa = await db.select().from(schema.chartOfAccounts);
  const accId = (code: string) => coa.find((a) => a.code === code)!.id;
  await db.insert(schema.cashAccounts).values([
    { companyId: 1, name: "Kas", type: "kas", balance: 10_000_000 },
    { companyId: 1, name: "Bank BCA", type: "bank", balance: 20_000_000 },
  ]);
  const cashAccs = await db.select().from(schema.cashAccounts);
  const kasId = cashAccs.find((a) => a.name === "Kas")!.id;
  await db.insert(schema.customers).values([
    { id: "CUST-RETAIL", companyId: 1, name: "Pelanggan Retail", contact: "", phone: "", contactHandle: "", email: "", address: "", source: "POS", notes: "" },
    { id: "CUST-001", companyId: 1, name: "Ibu Sari", contact: "", phone: "0812", contactHandle: "", email: "", address: "", source: "Instagram", notes: "" },
  ]);
  await db.insert(schema.suppliers).values({ id: "SUP-001", companyId: 1, name: "Supplier Kayu", contact: "", phone: "", email: "", address: "", leadTimeDays: 3, notes: "" });
  await db.insert(schema.products).values([
    { id: "PRD-MEJA-01", companyId: 1, name: "Meja Jati", type: "barang_jadi", unit: "pcs", salePrice: 1_000_000, costPrice: 600_000, minStock: 0, notes: "", taxClass: "kena_ppn" },
    { id: "BHN-KAYU-01", companyId: 1, name: "Kayu Jati", type: "bahan", unit: "lembar", salePrice: 0, costPrice: 200_000, minStock: 0, notes: "", taxClass: "kena_ppn" },
  ]);
  await db.insert(schema.employees).values({ id: "EMP-001", companyId: 1, name: "Agus Sales", position: "Sales", department: "Marketing", roleName: "Sales", isSales: true, joinDate: "2026-01-01", status: "aktif", phone: "", email: "", salary: 5_000_000, leaveBalance: 12 });
  await db.insert(schema.members).values({ id: "MBR-001", companyId: 1, customerId: "CUST-001", tier: "Regular", totalSpent: 0, pointsBalance: 100 });
  await db.insert(schema.vouchers).values({ companyId: 1, code: "HEMAT50", name: "Hemat 50rb", type: "nominal", value: 50_000, minSpend: 0, maxUses: 10, usedCount: 0, active: true });
  await db.insert(schema.campaigns).values({ id: "CMP-001", companyId: 1, name: "Promo Meja", campaignType: "Promo & Penjualan", channel: "Instagram", budget: 1_000_000, targetOmzet: 5_000_000, startDate: "2026-12-01", endDate: "2026-12-31", status: "Aktif" });
  await db.insert(schema.leads).values({ id: "LD-001", companyId: 1, name: "Ibu Sari", source: "Instagram", stage: "menang", value: 2_220_000, campaignId: "CMP-001", customerId: "CUST-001", salesEmployeeId: "EMP-001", category: "new" });
  // Stok awal 10 meja + 20 kayu, persediaan di jurnal pembuka.
  await db.insert(schema.batches).values([
    { companyId: 1, productId: "PRD-MEJA-01", warehouse: "Gudang Utama", batchNo: "B-AWAL", expiryDate: "", qty: 10, costPrice: 600_000 },
    { companyId: 1, productId: "BHN-KAYU-01", warehouse: "Gudang Utama", batchNo: "B-AWAL", expiryDate: "", qty: 20, costPrice: 200_000 },
  ]);
  await db.insert(schema.stockItems).values([
    { companyId: 1, productId: "PRD-MEJA-01", warehouse: "Gudang Utama", qty: 10 },
    { companyId: 1, productId: "BHN-KAYU-01", warehouse: "Gudang Utama", qty: 20 },
  ]);
  async function journal(sourceType: string, sourceId: string, desc: string, lines: { code: string; debit?: number; kredit?: number }[]) {
    const existing = await db.select({ id: schema.journalEntries.id }).from(schema.journalEntries);
    const max = existing.reduce((m, r) => Math.max(m, Number(r.id.replace("JE-", "")) || 0), 0);
    const id = `JE-${String(max + 1).padStart(3, "0")}`;
    await db.insert(schema.journalEntries).values({ id, companyId: 1, date: "2026-12-29", sourceType, sourceId, description: desc, status: "posted" });
    for (const l of lines) await db.insert(schema.journalLines).values({ entryId: id, accountId: accId(l.code), debit: l.debit ?? 0, kredit: l.kredit ?? 0 });
    return id;
  }
  // Modal awal: kas+bank+persediaan = modal.
  await journal("manual", "", "Saldo awal uji", [
    { code: "1101", debit: 10_000_000 }, { code: "1102", debit: 20_000_000 },
    { code: "1302", debit: 6_000_000 }, { code: "1301", debit: 4_000_000 },
    { code: "3101", kredit: 40_000_000 },
  ]);

  async function balances(): Promise<Map<string, number>> {
    const lines = await db.select().from(schema.journalLines);
    const out = new Map<string, number>();
    for (const l of lines) {
      const code = coa.find((a) => a.id === l.accountId)!.code;
      out.set(code, (out.get(code) ?? 0) + l.debit - l.kredit);
    }
    return out;
  }
  async function neracaSelisih(): Promise<number> {
    const b = await balances();
    let total = 0;
    for (const v of b.values()) total += v;
    return total; // debit-kredit semua akun harus 0
  }
  async function stockOf(productId: string): Promise<number> {
    const rows = await db.select().from(schema.batches);
    return rows.filter((r) => r.productId === productId).reduce((s, r) => s + r.qty, 0);
  }
  async function cashBalance(name: string): Promise<number> {
    const rows = await db.select().from(schema.cashAccounts);
    return rows.find((r) => r.name === name)!.balance;
  }
  const baseline = await balances();
  check("Baseline neraca selisih Rp0", (await neracaSelisih()) === 0);

  // ── Penjualan utuh: SO 2 meja @1jt, DPP 2jt, PPN 220rb, total 2.220.000
  console.log("\nPenjualan SO→faktur→pembayaran, lalu retur sebagian:");
  await db.insert(schema.salesOrders).values({
    id: "SO-001", companyId: 1, customerId: "CUST-001", leadId: "LD-001", salesEmployeeId: "EMP-001",
    status: "selesai", total: 2_220_000, dpp: 2_000_000, ppn: 220_000, channel: "Instagram",
  });
  await db.insert(schema.salesOrderItems).values({ salesOrderId: "SO-001", productId: "PRD-MEJA-01", qty: 2, price: 1_000_000, subtotal: 2_000_000 });
  await db.insert(schema.receivables).values({
    id: "INV-001", companyId: 1, customerId: "CUST-001", salesOrderId: "SO-001",
    amount: 2_220_000, paid: 0, dueDate: "2027-01-12", status: "belum_lunas",
    dpp: 2_000_000, ppn: 220_000, invoiceDate: "2026-12-29",
  });
  await db.insert(schema.taxInvoices).values({ companyId: 1, invoiceId: "INV-001", nomor: "010.000-26.00000001", dpp: 2_000_000, ppn: 220_000, total: 2_220_000, date: "2026-12-29", status: "terbit" });
  // Stok keluar 2, HPP 1,2jt, jurnal faktur, poin member +22 (Regular), totalSpent +2.220.000
  const batchMeja = (await db.select().from(schema.batches)).find((b) => b.productId === "PRD-MEJA-01")!;
  await db.update(schema.batches).set({ qty: 8 }).where(eq(schema.batches.id, batchMeja.id));
  await db.update(schema.stockItems).set({ qty: 8 }).where(eq(schema.stockItems.productId, "PRD-MEJA-01"));
  await journal("SO", "SO-001", "Faktur penjualan SO-001", [
    { code: "1201", debit: 2_220_000 }, { code: "4101", kredit: 2_000_000 }, { code: "2102", kredit: 220_000 },
    { code: "5101", debit: 1_200_000 }, { code: "1302", kredit: 1_200_000 },
  ]);
  await db.insert(schema.pointLedger).values({ companyId: 1, memberId: "MBR-001", type: "dapat", points: 22, refType: "SO", refId: "INV-001", note: "Poin belanja INV-001" });
  await db.update(schema.members).set({ totalSpent: 2_220_000, pointsBalance: 122 }).where(eq(schema.members.id, "MBR-001"));
  // Pembayaran penuh ke Kas.
  await journal("AR", "INV-001", "Pelunasan piutang INV-001", [{ code: "1101", debit: 2_220_000 }, { code: "1201", kredit: 2_220_000 }]);
  await db.update(schema.receivables).set({ paid: 2_220_000, status: "lunas" }).where(eq(schema.receivables.id, "INV-001"));
  await db.insert(schema.cashTransactions).values({ companyId: 1, accountId: kasId, type: "masuk", amount: 2_220_000, description: "Pembayaran INV-001", refType: "INV", refId: "INV-001" });
  await db.update(schema.cashAccounts).set({ balance: 12_220_000 }).where(eq(schema.cashAccounts.id, kasId));
  check("Sesudah jual: stok meja 8, kas Rp12.220.000", (await stockOf("PRD-MEJA-01")) === 8 && (await cashBalance("Kas")) === 12_220_000);

  // Target sebelum retur (realisasi per sales).
  async function salesActual(): Promise<number> {
    const [sos, invs, rets] = await Promise.all([
      db.select().from(schema.salesOrders), db.select().from(schema.receivables), db.select().from(schema.salesReturns),
    ]);
    const report = computeSalesReport({
      year: 2026, targets: [], employees: [{ id: "EMP-001", name: "Agus Sales", status: "aktif", isSales: true } as never],
      salesOrders: sos.map((s) => ({ id: s.id, salesEmployeeId: s.salesEmployeeId, salesNoSales: s.salesNoSales, status: s.status, items: [] }) as never),
      posSales: [],
      receivables: invs.map((r) => ({ id: r.id, salesOrderId: r.salesOrderId, amount: r.amount, status: r.status, invoiceDate: r.invoiceDate }) as never),
      salesReturns: rets.map((r) => ({ id: r.id, customerId: r.customerId, salesOrderId: r.salesOrderId, posSaleId: r.posSaleId, invoiceId: r.invoiceId, refundTotal: r.refundTotal, status: r.status, createdAt: new Date().toISOString().slice(0, 10) }) as never),
    });
    return report.find((r) => r.key === "EMP-001")?.actual ?? 0;
  }
  check(`Target realisasi sebelum retur ${rp(2_220_000)}`, (await salesActual()) === 2_220_000, `aktual ${await salesActual()}`);

  // Retur 1 meja (baik) lewat approval flow engine.
  await db.insert(schema.salesReturns).values({
    id: "RTJ-001", companyId: 1, salesOrderId: "SO-001", invoiceId: "INV-001", customerId: "CUST-001",
    status: "menunggu", reason: "Meja cacat kaki goyang", refundTotal: 1_110_000, refundMethod: "tunai", requestedBy: "Uji",
  });
  await db.insert(schema.salesReturnItems).values({ returnId: "RTJ-001", productId: "PRD-MEJA-01", qty: 1, price: 1_000_000, subtotal: 1_000_000, condition: "baik" });
  const reqRetur = { kind: "retur_jual" as const, refId: "RTJ-001", reason: "Meja cacat kaki goyang", actor: "Owner (Owner)" };
  const planRetur = await buildReversalPlan(reqRetur, db);
  check("Rencana retur valid, refund gross Rp1.110.000 (DPP 1jt + PPN 110rb)", planRetur.ok && planRetur.amount === 1_110_000, planRetur.error ?? `amount=${planRetur.amount}`);
  const execRetur = await executeReversalPlan(planRetur, reqRetur, db);
  check("Eksekusi retur berhasil + dokumen REV", execRetur.ok && Boolean(execRetur.revId), execRetur.error ?? "");
  check("Stok kembali 9, HPP dibalik (5101 sisa Rp600.000)", (await stockOf("PRD-MEJA-01")) === 9 && (await balances()).get("5101") === 600_000);
  check("Kas refund akun asal: Rp11.110.000", (await cashBalance("Kas")) === 11_110_000, `kas=${await cashBalance("Kas")}`);
  const invAfter = (await db.select().from(schema.receivables))[0];
  check("Faktur: amount snapshot tetap, paid Rp1.110.000, sisa Rp0 lunas",
    invAfter.amount === 2_220_000 && invAfter.paid === 1_110_000 && invAfter.status === "lunas");
  const taxAfter = (await db.select().from(schema.taxInvoices))[0];
  check("Faktur pajak disesuaikan DPP Rp1jt PPN Rp110rb", taxAfter.dpp === 1_000_000 && taxAfter.ppn === 110_000 && taxAfter.status === "terbit");
  const memberAfter = (await db.select().from(schema.members))[0];
  check("Member: totalSpent Rp1.110.000, poin 122−11=111", memberAfter.totalSpent === 1_110_000 && memberAfter.pointsBalance === 111,
    `${memberAfter.totalSpent}/${memberAfter.pointsBalance}`);
  check(`Target berkurang tepat satu kali: ${rp(1_110_000)} (bukan 0/dobel)`, (await salesActual()) === 1_110_000, `aktual ${await salesActual()}`);
  check("Neraca selisih Rp0 sesudah retur", (await neracaSelisih()) === 0);

  // Retur melebihi asal ditolak (sudah 1, minta 2 lagi, asal 2).
  await db.insert(schema.salesReturns).values({
    id: "RTJ-002", companyId: 1, salesOrderId: "SO-001", invoiceId: "INV-001", customerId: "CUST-001",
    status: "menunggu", reason: "Minta lagi", refundTotal: 0, refundMethod: "tunai", requestedBy: "Uji",
  });
  await db.insert(schema.salesReturnItems).values({ returnId: "RTJ-002", productId: "PRD-MEJA-01", qty: 2, price: 1_000_000, subtotal: 2_000_000, condition: "baik" });
  const planLebih = await buildReversalPlan({ kind: "retur_jual", refId: "RTJ-002", reason: "Minta lagi", actor: "Uji" }, db);
  check("Retur melebihi qty asal ditolak", !planLebih.ok && /melebihi/.test(planLebih.error ?? ""), planLebih.error ?? "");
  await db.delete(schema.salesReturnItems).where(eq(schema.salesReturnItems.returnId, "RTJ-002"));
  await db.delete(schema.salesReturns).where(eq(schema.salesReturns.id, "RTJ-002"));

  // Retur sisa 1 meja → angka kembali persis baseline (kecuali poin awal).
  await db.insert(schema.salesReturns).values({
    id: "RTJ-003", companyId: 1, salesOrderId: "SO-001", invoiceId: "INV-001", customerId: "CUST-001",
    status: "menunggu", reason: "Retur sisa", refundTotal: 0, refundMethod: "tunai", requestedBy: "Uji",
  });
  await db.insert(schema.salesReturnItems).values({ returnId: "RTJ-003", productId: "PRD-MEJA-01", qty: 1, price: 1_000_000, subtotal: 1_000_000, condition: "baik" });
  const req3 = { kind: "retur_jual" as const, refId: "RTJ-003", reason: "Retur sisa", actor: "Owner (Owner)" };
  const exec3 = await executeReversalPlan(await buildReversalPlan(req3, db), req3, db);
  check("Retur penuh selesai", exec3.ok, exec3.error ?? "");
  const afterFull = await balances();
  const bedaBaseline = [...baseline.entries()].filter(([code, v]) => (afterFull.get(code) ?? 0) !== v && code !== "4102");
  // 4101 penjualan 2jt debit retur? Retur memakai 4102; omzet bersih 4101+4102 = 0.
  const omzetBersih = -((afterFull.get("4101") ?? 0) + (afterFull.get("4102") ?? 0));
  check("Omzet bersih kembali Rp0, stok 10, kas baseline Rp10jt, target Rp0",
    omzetBersih === 0 && (await stockOf("PRD-MEJA-01")) === 10 && (await cashBalance("Kas")) === 10_000_000 && (await salesActual()) === 0,
    `omzet=${omzetBersih} beda=${JSON.stringify(bedaBaseline)}`);
  check("PPN Keluaran kembali Rp0, faktur pajak dibatalkan",
    (afterFull.get("2102") ?? 0) === 0 && (await db.select().from(schema.taxInvoices))[0].status === "dibatalkan");
  check("Neraca selisih Rp0 sesudah retur penuh", (await neracaSelisih()) === 0);

  // ── Void POS Pelanggan Retail ─────────────────────────────────────────
  console.log("\nVoid POS Pelanggan Retail:");
  await db.insert(schema.posSales).values({
    id: "POS-001", companyId: 1, customerId: "CUST-RETAIL", subtotal: 1_000_000, discount: 0,
    pointsUsed: 0, pointsEarned: 0, ppn: 110_000, total: 1_110_000, paymentMethod: "tunai",
    cashReceived: 1_200_000, changeAmount: 90_000, salesOrderId: "", invoiceId: "", cashier: "Kasir",
    salesNoSales: true, channel: "Offline/Toko", status: "selesai",
  });
  await db.insert(schema.posSaleItems).values({ posSaleId: "POS-001", productId: "PRD-MEJA-01", qty: 1, price: 1_000_000, subtotal: 1_000_000 });
  const bMeja2 = (await db.select().from(schema.batches)).filter((b) => b.productId === "PRD-MEJA-01").sort((a, b) => a.id - b.id)[0];
  await db.update(schema.batches).set({ qty: bMeja2.qty - 1 }).where(eq(schema.batches.id, bMeja2.id));
  await journal("POS", "POS-001", "Penjualan kasir POS-001", [
    { code: "1101", debit: 1_110_000 }, { code: "4101", kredit: 1_000_000 }, { code: "2102", kredit: 110_000 },
    { code: "5101", debit: 600_000 }, { code: "1302", kredit: 600_000 },
  ]);
  await db.insert(schema.cashTransactions).values({ companyId: 1, accountId: kasId, type: "masuk", amount: 1_110_000, description: "Penjualan kasir POS-001", refType: "POS", refId: "POS-001" });
  await db.update(schema.cashAccounts).set({ balance: 11_110_000 }).where(eq(schema.cashAccounts.id, kasId));
  await db.insert(schema.companySettings).values({ companyId: 1, key: "approval_pembalikan_amount", value: "999999999" });
  const voidPos = await requestReversal({ kind: "void_pos", refId: "POS-001", reason: "Salah input kasir", actor: "Owner (Owner)" }, db);
  check("Void POS Retail berhasil", voidPos.ok && !voidPos.pendingApproval, voidPos.error ?? "");
  const posAfter = (await db.select().from(schema.posSales))[0];
  check("POS berlabel BATAL, stok 10, kas baseline, neraca Rp0",
    posAfter.status === "dibatalkan" && (await stockOf("PRD-MEJA-01")) === 10 && (await cashBalance("Kas")) === 10_000_000 && (await neracaSelisih()) === 0);
  const voidPosLagi = await requestReversal({ kind: "void_pos", refId: "POS-001", reason: "Klik dobel", actor: "Owner (Owner)" }, db);
  check("Void POS kedua (dobel klik) ditolak", !voidPosLagi.ok, voidPosLagi.error ?? "");

  // ── Batal pembayaran piutang ──────────────────────────────────────────
  console.log("\nBatal pembayaran piutang:");
  await db.insert(schema.receivables).values({
    id: "INV-002", companyId: 1, customerId: "CUST-001", salesOrderId: "", amount: 500_000, paid: 500_000,
    dueDate: "2027-01-12", status: "lunas", dpp: 500_000, ppn: 0, invoiceDate: "2026-12-29",
  });
  await journal("AR", "INV-002", "Pelunasan INV-002", [{ code: "1101", debit: 500_000 }, { code: "1201", kredit: 500_000 }]);
  await db.insert(schema.cashTransactions).values({ companyId: 1, accountId: kasId, type: "masuk", amount: 500_000, description: "Pembayaran INV-002", refType: "INV", refId: "INV-002" });
  await db.update(schema.cashAccounts).set({ balance: 10_500_000 }).where(eq(schema.cashAccounts.id, kasId));
  const batalBayar = await requestReversal({ kind: "batal_bayar_piutang", refId: "INV-002", reason: "Salah catat pembayaran", actor: "Finance" }, db);
  const inv2 = (await db.select().from(schema.receivables)).find((r) => r.id === "INV-002")!;
  check("Piutang kembali belum lunas Rp500rb, kas keluar akun asal",
    batalBayar.ok && inv2.paid === 0 && inv2.status === "belum_lunas" && (await cashBalance("Kas")) === 10_000_000, batalBayar.error ?? "");

  // ── Retur pembelian hutang lunas → kas kembali ────────────────────────
  console.log("\nRetur pembelian (hutang sudah lunas):");
  await db.insert(schema.purchaseOrders).values({ id: "PO-001", companyId: 1, supplierId: "SUP-001", status: "diterima", total: 2_000_000, dueDate: "2027-01-12" });
  await db.insert(schema.purchaseOrderItems).values({ purchaseOrderId: "PO-001", productId: "BHN-KAYU-01", qty: 10, price: 200_000, subtotal: 2_000_000 });
  await db.insert(schema.payables).values({ id: "AP-001", companyId: 1, supplierId: "SUP-001", purchaseOrderId: "PO-001", amount: 2_220_000, paid: 2_220_000, dueDate: "2027-01-12", status: "lunas" });
  await db.insert(schema.taxInputs).values({ companyId: 1, purchaseOrderId: "PO-001", dpp: 2_000_000, ppn: 220_000, date: "2026-12-29" });
  await journal("PO", "PO-001", "Penerimaan PO-001", [
    { code: "1301", debit: 2_000_000 }, { code: "1105", debit: 220_000 }, { code: "2101", kredit: 2_220_000 },
  ]);
  await journal("AP", "AP-001", "Bayar hutang AP-001", [{ code: "2101", debit: 2_220_000 }, { code: "1101", kredit: 2_220_000 }]);
  await db.insert(schema.cashTransactions).values({ companyId: 1, accountId: kasId, type: "keluar", amount: 2_220_000, description: "Pembayaran AP-001", refType: "AP", refId: "AP-001" });
  await db.update(schema.cashAccounts).set({ balance: 7_780_000 }).where(eq(schema.cashAccounts.id, kasId));
  const stokKayuSebelum = await stockOf("BHN-KAYU-01");
  await db.insert(schema.purchaseReturns).values({
    id: "RTB-001", companyId: 1, purchaseOrderId: "PO-001", supplierId: "SUP-001",
    status: "menunggu", reason: "Kayu retak", total: 1_000_000, requestedBy: "Uji",
  });
  await db.insert(schema.purchaseReturnItems).values({ returnId: "RTB-001", productId: "BHN-KAYU-01", qty: 5, price: 200_000, subtotal: 1_000_000 });
  const reqRtb = { kind: "retur_beli" as const, refId: "RTB-001", reason: "Kayu retak", actor: "Owner (Owner)" };
  const planRtb = await buildReversalPlan(reqRtb, db);
  check("Retur beli gross Rp1.110.000 (DPP 1jt + PPN Masukan 110rb penuh)", planRtb.ok && planRtb.amount === 1_110_000, planRtb.error ?? `${planRtb.amount}`);
  const execRtb = await executeReversalPlan(planRtb, reqRtb, db);
  const apAfter = (await db.select().from(schema.payables))[0];
  check("Hutang lunas: kas kembali Rp1.110.000 ke akun asal, stok kayu −5",
    execRtb.ok && (await cashBalance("Kas")) === 8_890_000 && (await stockOf("BHN-KAYU-01")) === stokKayuSebelum - 5,
    execRtb.error ?? `kas=${await cashBalance("Kas")}`);
  check("Hutang sisa Rp0 (amount snapshot, paid berkurang refund)",
    apAfter.amount === 2_220_000 && apAfter.paid === 1_110_000 && apAfter.status === "lunas");
  check("PPN Masukan berkurang 110rb di jurnal + tax input",
    (await balances()).get("1105") === 110_000 && (await db.select().from(schema.taxInputs))[0].ppn === 110_000);
  check("Neraca selisih Rp0", (await neracaSelisih()) === 0);

  // ── Batal payroll ─────────────────────────────────────────────────────
  console.log("\nBatal pembayaran payroll:");
  await db.insert(schema.payrollRuns).values({ id: "PY-2026-12", companyId: 1, period: "2026-12", status: "dibayar", totalGross: 5_000_000, totalNet: 4_550_000 });
  await db.insert(schema.payrollLines).values({ runId: "PY-2026-12", employeeId: "EMP-001", gross: 5_000_000, bpjs: 200_000, pph21: 250_000, net: 4_550_000 });
  await journal("payroll", "PY-2026-12", "Gaji 2026-12", [
    { code: "6101", debit: 5_000_000 }, { code: "1101", kredit: 4_550_000 },
    { code: "2202", kredit: 250_000 }, { code: "2203", kredit: 200_000 },
  ]);
  await db.insert(schema.cashTransactions).values({ companyId: 1, accountId: kasId, type: "keluar", amount: 4_550_000, description: "Gaji periode 2026-12", refType: "payroll", refId: "PY-2026-12" });
  const kasSebelumPayroll = await cashBalance("Kas");
  await db.update(schema.cashAccounts).set({ balance: kasSebelumPayroll - 4_550_000 }).where(eq(schema.cashAccounts.id, kasId));
  const batalPayroll = await requestReversal({ kind: "batal_payroll", refId: "PY-2026-12", reason: "Salah periode gaji", actor: "Owner (Owner)" }, db);
  const runAfter = (await db.select().from(schema.payrollRuns))[0];
  check("Payroll kembali disetujui (belum dibayar), kas kembali, beban gaji Rp0",
    batalPayroll.ok && runAfter.status === "disetujui" && (await cashBalance("Kas")) === kasSebelumPayroll && ((await balances()).get("6101") ?? 0) === 0,
    batalPayroll.error ?? "");

  // ── Approval pembalikan besar ─────────────────────────────────────────
  console.log("\nApproval pembalikan besar:");
  await db.insert(schema.reversals).values({
    id: "REV-900", companyId: 1, kind: "void_faktur_jual", refType: "faktur_jual", refId: "INV-002",
    amount: 500_000, reason: "Faktur salah terbit", status: "menunggu", requestedBy: "Finance",
    payload: { requestPayload: {} },
  });
  const approved = await executeApprovedReversal("REV-900", "Direktur (Direktur)", db);
  const inv2After = (await db.select().from(schema.receivables)).find((r) => r.id === "INV-002")!;
  const rev900 = (await db.select().from(schema.reversals)).find((r) => r.id === "REV-900")!;
  check("Approval disetujui → void faktur tereksekusi, dokumen selesai",
    approved.ok && inv2After.status === "dibatalkan" && rev900.status === "selesai", approved.error ?? "");
  check("Jurnal semua seimbang, neraca selisih Rp0 akhir", (await neracaSelisih()) === 0);
  const auditRows = await db.select().from(schema.auditLogs);
  check("Audit log pembalikan tercatat dengan alasan + pelaku",
    auditRows.some((a) => a.menu === "Pembalikan Transaksi" && a.note.includes("Alasan:")));

  console.log(`\nHasil: ${passed} lulus, ${failed} gagal`);
  if (failed > 0) process.exit(1);
}

main().catch((e) => { console.error(e); process.exit(1); });
