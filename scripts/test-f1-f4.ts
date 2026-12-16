/**
 * Uji F1 + F4 lawan server lokal + database asli.
 * Server harus sudah jalan:  npm run build && npx next start -p 3100
 * Jalankan:  npx tsx --env-file=.env.local scripts/test-f1-f4.ts
 *
 * F1 (disesuaikan 2026-12-15) — realisasi dari TANGGAL FAKTUR terbit
 *   (data hidup Des 2026 = Rp0, Nov 2026 = Rp41.650.000 dari invoice_date).
 * F4 — poin member dari faktur SO yang terbit (bukan dari SO "baru"):
 *   data hidup MBR-001/002/003 cocok dengan faktur; ujung-ke-ujung:
 *   SO uji + DO dikonfirmasi lewat action confirmDelivery (RSC) →
 *   faktur terbit → member dapat poin + totalSpent naik; retur uji
 *   lewat executeSalesReturn → poin + totalSpent dibalik.
 * Bersih-bersih: SEMUA yang dibuat dihapus dan semua saldo/stok
 * dikembalikan ke baseline (SO + DO + faktur + jurnal + stok + member
 * + customer uji). Jejak audit log dibiarkan (append-only).
 */
import { neon } from "@neondatabase/serverless";
import crypto from "node:crypto";
import { readFileSync, existsSync } from "node:fs";
import { loadLeads, loadCustomers, loadSalesOrders, loadPosSales, loadQuotations, loadCampaigns, loadTargets, loadReceivables, loadSalesReturns } from "../src/lib/data";
import { getMemberData } from "../src/app/actions-member";
import { computeTujuhJurus } from "../src/lib/tujuh-jurus";
import { executeSalesReturn } from "../src/lib/returns";
import { pointsFor } from "../src/lib/pricing";

const BASE = process.env.BASE_URL ?? "http://localhost:3100";
const sql = neon(process.env.DATABASE_URL!);
const PRODUCT_ID = "PRD-KURSI-01"; // Kursi Kayu, jual Rp450.000
const CUST_ID = "CUST-UJI-F4";
const MEMBER_ID = "MBR-UJI-F4";
const SO_ID = "SO-UJI-F4";
const DO_ID = "DO-UJI-F4";
const RTJ_ID = "RTJ-UJI-F4";
const SO_TOTAL = 450000;
const EXPECTED_POINTS = pointsFor(SO_TOTAL, "Regular"); // 45

let passed = 0;
let failed = 0;
function check(name: string, ok: boolean, detail = "") {
  if (ok) {
    passed++;
    console.log(`  ✓ ${name}`);
  } else {
    failed++;
    console.log(`  ✗ ${name} ${detail}`);
  }
}

/** ID server action confirmDelivery dari server reference manifest hasil build. */
function findActionId(): string {
  const candidates = [
    ".next/server/app/produksi/deliveries/page/server-reference-manifest.json",
    ".next/server/server-reference-manifest.json",
  ];
  for (const p of candidates) {
    if (!existsSync(p)) continue;
    const manifest = JSON.parse(readFileSync(p, "utf8"));
    const node = manifest?.node ?? {};
    for (const [id, entry] of Object.entries<any>(node)) {
      if (entry?.exportedName === "confirmDelivery" && String(entry?.filename ?? "").endsWith("actions.ts")) return id;
    }
  }
  throw new Error("ID action confirmDelivery tidak ditemukan di server reference manifest — jalankan npm run build dulu");
}

async function main() {
  // ── 1) F1 — data hidup ───────────────────────────────────────────────
  console.log("1) Realisasi tanggal faktur — data hidup");
  const [leads, customers, salesOrders, posSales, quotations, campaigns, targets, memberData, receivables, salesReturns] = await Promise.all([
    loadLeads(), loadCustomers(), loadSalesOrders(), loadPosSales(), loadQuotations(), loadCampaigns(), loadTargets(), getMemberData(), loadReceivables(), loadSalesReturns(),
  ]);
  const dDes = computeTujuhJurus({ leads, customers, salesOrders, posSales, quotations, campaigns, targets, members: memberData.members, vouchers: memberData.vouchers, receivables, salesReturns, period: "2026-12" });
  check("realisasi Des 2026 Rp0 (belum ada faktur Desember)", dDes.monthActual === 0 && dDes.monthNewActual === 0 && dDes.monthExistingActual === 0, `dapat ${dDes.monthActual} / New ${dDes.monthNewActual} / Eks ${dDes.monthExistingActual}`);
  const decCompanyTarget = targets.filter((t) => t.period === "2026-12" && (!t.targetScope || t.targetScope === "perusahaan")).reduce((sum, t) => sum + t.target, 0);
  check(`pencapaian Des 0% dari target perusahaan Rp${decCompanyTarget.toLocaleString("id-ID")}`, dDes.monthTarget === decCompanyTarget && dDes.monthPct === 0, `dapat ${dDes.monthPct}% target Rp${dDes.monthTarget}`);
  const dNov = computeTujuhJurus({ leads, customers, salesOrders, posSales, quotations, campaigns, targets, members: memberData.members, vouchers: memberData.vouchers, receivables, salesReturns, period: "2026-11" });
  check("realisasi Nov 2026 Rp41.650.000 (SO-001 19 meja + SO-003)", dNov.monthActual === 41650000, `dapat Rp${dNov.monthActual}`);
  check("realisasi New Nov Rp41.650.000, Eksisting Rp0", dNov.monthNewActual === 41650000 && dNov.monthExistingActual === 0, `dapat New ${dNov.monthNewActual} Eks ${dNov.monthExistingActual}`);
  check("pembeli 2 (hanya yang sudah difakturkan)", dDes.eksisting.buyers === 2, `dapat ${dDes.eksisting.buyers}`);

  // ── 2) F4 — member data hidup cocok dengan faktur ─────────────────────
  console.log("2) F4 — member contoh cocok dengan faktur yang terbit");
  const members = (await sql`SELECT * FROM members ORDER BY id`) as any[];
  const byId = new Map(members.map((m: any) => [m.id, m]));
  const m1 = byId.get("MBR-001") as any;
  const m2 = byId.get("MBR-002") as any;
  const m3 = byId.get("MBR-003") as any;
  check("MBR-001: totalSpent Rp16.150.000 (INV-001), Silver, 2018 poin", Number(m1?.total_spent) === 16150000 && m1?.tier === "Silver" && Number(m1?.points_balance) === 2018, JSON.stringify({ t: m1?.total_spent, tier: m1?.tier, p: m1?.points_balance }));
  check("MBR-002: totalSpent Rp0 (belum ada faktur), Regular, 0 poin", Number(m2?.total_spent) === 0 && m2?.tier === "Regular" && Number(m2?.points_balance) === 0, JSON.stringify({ t: m2?.total_spent, tier: m2?.tier, p: m2?.points_balance }));
  check("MBR-003: totalSpent Rp25.500.000 (INV-002), Gold, 3825 poin", Number(m3?.total_spent) === 25500000 && m3?.tier === "Gold" && Number(m3?.points_balance) === 3825, JSON.stringify({ t: m3?.total_spent, tier: m3?.tier, p: m3?.points_balance }));
  const ledger = (await sql`SELECT member_id, type, SUM(points) AS n FROM point_ledger GROUP BY member_id, type`) as any[];
  const bal = (id: string) =>
    ledger.filter((l: any) => l.member_id === id).reduce((s: number, l: any) => s + (l.type === "dapat" ? Number(l.n) : -Number(l.n)), 0);
  check("ledger cocok dengan saldo: MBR-001 2018, MBR-002 0, MBR-003 3825", bal("MBR-001") === 2018 && bal("MBR-002") === 0 && bal("MBR-003") === 3825, `dapat ${bal("MBR-001")} / ${bal("MBR-002")} / ${bal("MBR-003")}`);
  check("total poin beredar 5.843", dDes.members.totalPoints === 5843, `dapat ${dDes.members.totalPoints}`);

  // ── 3) F4 ujung-ke-ujung: SO → DO → faktur → poin, lalu retur ────────
  console.log("3) F4 ujung-ke-ujung — faktur terbit memberi poin, retur membalik");
  const baseBatches = (await sql`SELECT id, qty FROM batches WHERE product_id=${PRODUCT_ID} AND warehouse='Gudang Utama'`) as any[];
  const baseStockItem = (await sql`SELECT qty FROM stock_items WHERE product_id=${PRODUCT_ID} AND warehouse='Gudang Utama'`) as any[];
  const baseBatchQty = baseBatches.reduce((s: number, b: any) => s + Number(b.qty), 0);
  const baseStockQty = baseStockItem.length > 0 ? Number(baseStockItem[0].qty) : null;
  check("stok Kursi Kayu cukup untuk uji (≥1)", baseBatchQty >= 1, `dapat ${baseBatchQty}`);

  // Sesi login amirur (Owner).
  const userRows = await sql`SELECT id FROM users WHERE username='amirur'`;
  const token = crypto.randomBytes(32).toString("hex");
  const expires = new Date(Date.now() + 60 * 60 * 1000).toISOString();
  await sql`INSERT INTO sessions (id, company_id, user_id, expires_at) VALUES (${token}, 1, ${userRows[0].id}, ${expires})`;
  const cookie = `erp-session=${token}`;

  let invId = "";
  try {
    // Data uji: customer + member + SO + item + DO.
    await sql`INSERT INTO customers (id, company_id, name, contact, phone, email, address, source, notes) VALUES (${CUST_ID}, 1, 'Uji F4', '', '081234567890', '', '', 'Walk-in', 'Customer uji F1+F4 — dihapus sesudah uji')`;
    await sql`INSERT INTO members (id, company_id, customer_id, tier, total_spent, points_balance) VALUES (${MEMBER_ID}, 1, ${CUST_ID}, 'Regular', 0, 0)`;
    await sql`INSERT INTO sales_orders (id, company_id, customer_id, quotation_id, status, total, delivery_date, discount_pct, discount_amount, dpp, ppn) VALUES (${SO_ID}, 1, ${CUST_ID}, '', 'baru', ${SO_TOTAL}, '', 0, 0, ${SO_TOTAL}, 0)`;
    await sql`INSERT INTO sales_order_items (sales_order_id, product_id, qty, price, subtotal) VALUES (${SO_ID}, ${PRODUCT_ID}, 1, 450000, 450000)`;
    await sql`INSERT INTO deliveries (id, company_id, sales_order_id, status, delivered_at, notes) VALUES (${DO_ID}, 1, ${SO_ID}, 'disiapkan', '', 'DO uji F4')`;

    // Konfirmasi DO lewat action RSC → faktur terbit + poin member.
    const actionId = findActionId();
    const res = await fetch(`${BASE}/produksi/deliveries`, {
      method: "POST",
      headers: { cookie, "Next-Action": actionId, "Content-Type": "text/plain", Accept: "text/x-component" },
      body: JSON.stringify([DO_ID]),
    });
    const body = await res.text();
    check("POST confirmDelivery HTTP 200", res.status === 200, `status ${res.status}, potongan: ${body.slice(0, 200)}`);
    const inv = (await sql`SELECT * FROM receivables WHERE sales_order_id=${SO_ID}`) as any[];
    check("faktur terbit untuk SO uji (Rp450.000)", inv.length === 1 && Number(inv[0].amount) === SO_TOTAL, JSON.stringify(inv.map((r: any) => ({ id: r.id, amount: r.amount }))));
    if (inv.length !== 1) throw new Error("faktur tidak terbit — hentikan uji e2e");
    invId = inv[0].id;
    const mAfter = (await sql`SELECT * FROM members WHERE id=${MEMBER_ID}`)[0] as any;
    check(`member dapat ${EXPECTED_POINTS} poin saat faktur terbit`, Number(mAfter.points_balance) === EXPECTED_POINTS, `dapat ${mAfter.points_balance}`);
    check("member totalSpent naik Rp450.000, tier tetap Regular", Number(mAfter.total_spent) === SO_TOTAL && mAfter.tier === "Regular", `dapat ${mAfter.total_spent} / ${mAfter.tier}`);
    const led = (await sql`SELECT * FROM point_ledger WHERE member_id=${MEMBER_ID}`) as any[];
    check("1 baris ledger 'dapat' ref SO = id faktur", led.length === 1 && led[0].type === "dapat" && Number(led[0].points) === EXPECTED_POINTS && led[0].ref_type === "SO" && led[0].ref_id === invId, JSON.stringify(led));
    const soAfter = (await sql`SELECT status FROM sales_orders WHERE id=${SO_ID}`)[0] as any;
    const doAfter = (await sql`SELECT status FROM deliveries WHERE id=${DO_ID}`)[0] as any;
    check("SO selesai, DO diterima", soAfter?.status === "selesai" && doAfter?.status === "diterima", `SO ${soAfter?.status} DO ${doAfter?.status}`);

    // Konfirmasi kedua = no-op (tidak dobel poin).
    const res2 = await fetch(`${BASE}/produksi/deliveries`, {
      method: "POST",
      headers: { cookie, "Next-Action": actionId, "Content-Type": "text/plain", Accept: "text/x-component" },
      body: JSON.stringify([DO_ID]),
    });
    const mAfter2 = (await sql`SELECT * FROM members WHERE id=${MEMBER_ID}`)[0] as any;
    check("konfirmasi DO kedua tidak menambah poin lagi", res2.status === 200 && Number(mAfter2.points_balance) === EXPECTED_POINTS && Number(mAfter2.total_spent) === SO_TOTAL, `dapat ${mAfter2.points_balance} poin / ${mAfter2.total_spent}`);

    // Retur penuh lewat executor (tanpa approval — executor-nya yang diuji).
    await sql`INSERT INTO sales_returns (id, company_id, sales_order_id, invoice_id, customer_id, status, reason, refund_total, refund_method, requested_by) VALUES (${RTJ_ID}, 1, ${SO_ID}, ${invId}, ${CUST_ID}, 'disetujui', 'Uji F4 — retur penuh', ${SO_TOTAL}, 'kredit', 'Uji F4')`;
    await sql`INSERT INTO sales_return_items (return_id, product_id, qty, price, subtotal, condition) VALUES (${RTJ_ID}, ${PRODUCT_ID}, 1, 450000, 450000, 'baik')`;
    const r = await executeSalesReturn(RTJ_ID, "Uji F4");
    check("executeSalesReturn berhasil", r.ok === true, r.error ?? "");
    const mRet = (await sql`SELECT * FROM members WHERE id=${MEMBER_ID}`)[0] as any;
    check("retur: poin kembali 0", Number(mRet.points_balance) === 0, `dapat ${mRet.points_balance}`);
    check("retur: totalSpent kembali 0, tier Regular", Number(mRet.total_spent) === 0 && mRet.tier === "Regular", `dapat ${mRet.total_spent} / ${mRet.tier}`);
    const ledRet = (await sql`SELECT * FROM point_ledger WHERE member_id=${MEMBER_ID} AND ref_type='retur_jual'`) as any[];
    check("retur: 1 baris ledger 'pakai' 45 poin (retur_jual)", ledRet.length === 1 && ledRet[0].type === "pakai" && Number(ledRet[0].points) === EXPECTED_POINTS, JSON.stringify(ledRet));
    const invRet = (await sql`SELECT * FROM receivables WHERE id=${invId}`)[0] as any;
    check("retur: piutang faktur berkurang jadi Rp0", Number(invRet?.amount) === 0, `dapat ${invRet?.amount}`);
    const retRow = (await sql`SELECT status FROM sales_returns WHERE id=${RTJ_ID}`)[0] as any;
    check("retur: status selesai", retRow?.status === "selesai", `dapat ${retRow?.status}`);
  } finally {
    // ── Bersih-bersih ────────────────────────────────────────────────────
    console.log("Membersihkan data uji F4 ...");
    const jes = (await sql`SELECT id FROM journal_entries WHERE (source_type='SO' AND source_id=${SO_ID}) OR (source_type='retur_jual' AND source_id=${RTJ_ID})`) as any[];
    for (const row of jes) await sql`DELETE FROM journal_lines WHERE entry_id=${row.id}`;
    await sql`DELETE FROM journal_entries WHERE (source_type='SO' AND source_id=${SO_ID}) OR (source_type='retur_jual' AND source_id=${RTJ_ID})`;
    await sql`DELETE FROM sales_return_items WHERE return_id=${RTJ_ID}`;
    await sql`DELETE FROM sales_returns WHERE id=${RTJ_ID}`;
    await sql`DELETE FROM receivables WHERE sales_order_id=${SO_ID}`;
    await sql`DELETE FROM deliveries WHERE id=${DO_ID}`;
    await sql`DELETE FROM sales_order_items WHERE sales_order_id=${SO_ID}`;
    await sql`DELETE FROM sales_orders WHERE id=${SO_ID}`;
    await sql`DELETE FROM stock_moves WHERE ref_id IN (${DO_ID}, ${RTJ_ID})`;
    // Kembalikan batch ke baseline; hapus batch baru (dari retur).
    const nowBatches = (await sql`SELECT id, qty FROM batches WHERE product_id=${PRODUCT_ID} AND warehouse='Gudang Utama'`) as any[];
    const baseIds = new Set(baseBatches.map((b: any) => Number(b.id)));
    for (const b of nowBatches) {
      if (baseIds.has(Number(b.id))) {
        const base = baseBatches.find((x: any) => Number(x.id) === Number(b.id));
        await sql`UPDATE batches SET qty=${Number(base.qty)} WHERE id=${Number(b.id)}`;
      } else {
        await sql`DELETE FROM batches WHERE id=${Number(b.id)}`;
      }
    }
    if (baseStockQty !== null) await sql`UPDATE stock_items SET qty=${baseStockQty} WHERE product_id=${PRODUCT_ID} AND warehouse='Gudang Utama'`;
    await sql`DELETE FROM point_ledger WHERE member_id=${MEMBER_ID}`;
    await sql`DELETE FROM members WHERE id=${MEMBER_ID}`;
    await sql`DELETE FROM customers WHERE id=${CUST_ID}`;
    await sql`DELETE FROM sessions WHERE id=${token}`;
    console.log("Bersih-bersih selesai.");
  }

  // ── 4) Verifikasi baseline kembali ─────────────────────────────────────
  const after = {
    members: Number((await sql`SELECT count(*) AS n FROM members`)[0].n),
    customers: Number((await sql`SELECT count(*) AS n FROM customers`)[0].n),
    salesOrders: Number((await sql`SELECT count(*) AS n FROM sales_orders`)[0].n),
    receivables: Number((await sql`SELECT count(*) AS n FROM receivables`)[0].n),
    deliveries: Number((await sql`SELECT count(*) AS n FROM deliveries`)[0].n),
    returns: Number((await sql`SELECT count(*) AS n FROM sales_returns`)[0].n),
    journalsSO: Number((await sql`SELECT count(*) AS n FROM journal_entries WHERE source_type='SO' AND source_id=${SO_ID}`)[0].n),
    batchQty: (await sql`SELECT qty FROM batches WHERE product_id=${PRODUCT_ID} AND warehouse='Gudang Utama'`).reduce((s: number, b: any) => s + Number(b.qty), 0),
  };
  check("members kembali 3", after.members === 3, `dapat ${after.members}`);
  check("customers kembali 4", after.customers === 4, `dapat ${after.customers}`);
  check("sales_orders kembali 5", after.salesOrders === 5, `dapat ${after.salesOrders}`);
  check("receivables kembali 2", after.receivables === 2, `dapat ${after.receivables}`);
  check("deliveries kembali 2", after.deliveries === 2, `dapat ${after.deliveries}`);
  check("sales_returns kembali 0", after.returns === 0, `dapat ${after.returns}`);
  check("jurnal SO uji terhapus", after.journalsSO === 0, `dapat ${after.journalsSO}`);
  check("stok batch Kursi kembali seperti baseline", after.batchQty === baseBatchQty, `dapat ${after.batchQty} vs ${baseBatchQty}`);

  console.log(`\nHasil: ${passed} lolos, ${failed} gagal.`);
  if (failed > 0) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
