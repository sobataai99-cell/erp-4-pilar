/**
 * Uji alur POS tanpa pelanggan (Pelanggan Retail) lawan server lokal + database asli.
 * Server harus sudah jalan:  npm run build && npx next start -p 3100
 * Jalankan:  npx tsx --env-file=.env.local scripts/test-pos-retail.ts
 *
 * Alur: login sebagai amirur (Owner) -> panggil server action createPosSale
 * lewat POST RSC (header Next-Action, id diambil dari client reference
 * manifest hasil build) dengan 1x Kursi Kayu, TANPA customerId.
 * Lalu verifikasi: pos_sales.customerId = CUST-RETAIL, TIDAK ada SO/faktur
 * yang dibuat, jurnal + kas + faktur pajak + stok tercatat, dan dashboard
 * menghitung penjualan itu di bucket Retail (bukan sebagai pelanggan).
 * Bersih-bersih: SEMUA yang dibuat dihapus dan semua saldo/kounter/stok
 * dikembalikan ke baseline (pos_sale + item, jurnal + baris jurnal,
 * transaksi kas + saldo, faktur pajak + nomor urut faktur, stok + mutasi).
 * Satu-satunya jejak yang sengaja dibiarkan: baris audit log (append-only,
 * mencatat bahwa penjualan uji ini pernah terjadi lalu dibatalkan).
 */
import { neon } from "@neondatabase/serverless";
import crypto from "node:crypto";
import { readFileSync, existsSync } from "node:fs";
import { computeTujuhJurus } from "../src/lib/tujuh-jurus";
import { loadLeads, loadCustomers, loadSalesOrders, loadPosSales, loadQuotations, loadCampaigns, loadTargets, loadReceivables, loadSalesReturns } from "../src/lib/data";
import { getMemberData } from "../src/app/actions-member";

const BASE = process.env.BASE_URL ?? "http://localhost:3100";
const sql = neon(process.env.DATABASE_URL!);
const PRODUCT_ID = "PRD-KURSI-01"; // Kursi Kayu, jual Rp450.000, stok 16 di batch B-AWAL-2026
const QTY = 1;
const CASH_RECEIVED = 500000;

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

/** ID server action createPosSale dari server reference manifest hasil build. */
function findActionId(): string {
  const candidates = [
    ".next/server/app/marketing/pos/page/server-reference-manifest.json",
    ".next/server/server-reference-manifest.json",
  ];
  for (const p of candidates) {
    if (!existsSync(p)) continue;
    const manifest = JSON.parse(readFileSync(p, "utf8"));
    const node = manifest?.node ?? {};
    for (const [id, entry] of Object.entries<any>(node)) {
      if (entry?.exportedName === "createPosSale" && String(entry?.filename ?? "").endsWith("actions-pos.ts")) return id;
    }
  }
  throw new Error("ID action createPosSale tidak ditemukan di server reference manifest — jalankan npm run build dulu");
}

async function main() {
  const today = new Date();
  const period = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
  console.log(`Periode hari ini: ${period}`);

  // ── 0) Baseline ────────────────────────────────────────────────────────
  const base = {
    posSales: Number((await sql`SELECT count(*) AS n FROM pos_sales`)[0].n),
    salesOrders: Number((await sql`SELECT count(*) AS n FROM sales_orders`)[0].n),
    receivables: Number((await sql`SELECT count(*) AS n FROM receivables`)[0].n),
    journalsPos: Number((await sql`SELECT count(*) AS n FROM journal_entries WHERE source_type='POS'`)[0].n),
    cashTx: Number((await sql`SELECT count(*) AS n FROM cash_transactions`)[0].n),
    cashBalance: Number((await sql`SELECT balance FROM cash_accounts WHERE id=1`)[0].balance),
    taxInvoices: Number((await sql`SELECT count(*) AS n FROM tax_invoices`)[0].n),
    taxSeq: (await sql`SELECT value FROM company_settings WHERE key='tax_invoice_seq'`)[0]?.value ?? null,
    batchQty: Number((await sql`SELECT qty FROM batches WHERE product_id=${PRODUCT_ID} AND warehouse='Gudang Utama'`)[0].qty),
    stockItemQty: Number((await sql`SELECT qty FROM stock_items WHERE product_id=${PRODUCT_ID} AND warehouse='Gudang Utama'`)[0]?.qty ?? -1),
    stockMoves: Number((await sql`SELECT count(*) AS n FROM stock_moves WHERE ref_type='POS'`)[0].n),
    soIds: (await sql`SELECT id FROM sales_orders`).map((r: any) => r.id),
    invIds: (await sql`SELECT id FROM receivables`).map((r: any) => r.id),
  };
  console.log("Baseline:", JSON.stringify(base));
  check("POS masih kosong sebelum uji", base.posSales === 0, `dapat ${base.posSales}`);
  check("stok Kursi Kayu cukup (16)", base.batchQty >= QTY, `dapat ${base.batchQty}`);

  // ── 1) Sesi login amirur ───────────────────────────────────────────────
  const userRows = await sql`SELECT id FROM users WHERE username='amirur'`;
  const token = crypto.randomBytes(32).toString("hex");
  const expires = new Date(Date.now() + 60 * 60 * 1000).toISOString();
  await sql`INSERT INTO sessions (id, company_id, user_id, expires_at) VALUES (${token}, 1, ${userRows[0].id}, ${expires})`;
  const cookie = `erp-session=${token}`;

  let posId = "";
  let saleTotal = 0;
  try {
    // ── 2) Panggil createPosSale lewat POST RSC ───────────────────────────
    const actionId = findActionId();
    console.log(`Action ID: ${actionId}`);
    const input = { items: [{ productId: PRODUCT_ID, qty: QTY }], salesSelection: "KRY-005", customerId: null, paymentMethod: "tunai", cashReceived: CASH_RECEIVED, shiftId: null };
    // encodeReply untuk argumen JSON sederhana mengembalikan STRING (bukan
    // FormData): body-nya adalah serialisasi Flight dari ARRAY argumen.
    const res = await fetch(`${BASE}/marketing/pos`, {
      method: "POST",
      headers: { cookie, "Next-Action": actionId, "Content-Type": "text/plain", Accept: "text/x-component" },
      body: JSON.stringify([input]),
    });
    const body = await res.text();
    const okMatch = body.includes('"ok":true') || body.includes('\\"ok\\":true');
    const idMatch = body.match(/"posSaleId"\s*:\s*"(POS-[0-9]+)"/) || body.match(/posSaleId[^A-Z0-9]*(POS-[0-9]+)/);
    check("POST action createPosSale berhasil (HTTP 200 + ok:true)", res.status === 200 && okMatch, `status ${res.status}, potongan: ${body.slice(0, 300)}`);
    if (!idMatch) throw new Error(`posSaleId tidak ditemukan di respons: ${body.slice(0, 500)}`);
    posId = idMatch[1];
    const totalMatch = body.match(/"total"\s*:\s*(\d+)/);
    saleTotal = totalMatch ? Number(totalMatch[1]) : 0;
    console.log(`Penjualan uji: ${posId}, total Rp${saleTotal.toLocaleString("id-ID")}`);
    check("total penjualan > 0 (harga + PPn)", saleTotal > 0, `dapat ${saleTotal}`);

    // ── 3) Verifikasi database ───────────────────────────────────────────
    const sale = (await sql`SELECT * FROM pos_sales WHERE id=${posId}`)[0];
    check("pos_sales.sales_employee_id = KRY-005 (Agus Prasetyo)", sale?.sales_employee_id === "KRY-005" && sale?.sales_no_sales === false, `dapat ${sale?.sales_employee_id}/${sale?.sales_no_sales}`);
    check("pos_sales.customerId = CUST-RETAIL", sale?.customer_id === "CUST-RETAIL", `dapat ${sale?.customer_id}`);
    check("pos_sales.sales_order_id kosong (tanpa SO)", !sale?.sales_order_id, `dapat ${sale?.sales_order_id}`);
    check("pos_sales.invoice_id kosong (tanpa faktur)", !sale?.invoice_id, `dapat ${sale?.invoice_id}`);
    check("pos_sales.total cocok dengan hasil action", Number(sale?.total) === saleTotal, `dapat ${sale?.total} vs ${saleTotal}`);
    const items = await sql`SELECT * FROM pos_sale_items WHERE pos_sale_id=${posId}`;
    check("1 baris pos_sale_items (1 Kursi Kayu)", items.length === 1 && items[0].product_id === PRODUCT_ID && Number(items[0].qty) === QTY, JSON.stringify(items));
    const soCount = Number((await sql`SELECT count(*) AS n FROM sales_orders`)[0].n);
    check("TIDAK ada SO baru", soCount === base.salesOrders, `dapat ${soCount} vs baseline ${base.salesOrders}`);
    const invCount = Number((await sql`SELECT count(*) AS n FROM receivables`)[0].n);
    check("TIDAK ada faktur piutang baru", invCount === base.receivables, `dapat ${invCount} vs baseline ${base.receivables}`);
    const je = await sql`SELECT * FROM journal_entries WHERE source_type='POS' AND source_id=${posId}`;
    check("1 jurnal POS tercatat", je.length === 1, `dapat ${je.length}`);
    if (je.length === 1) {
      const lines = await sql`SELECT * FROM journal_lines WHERE entry_id=${je[0].id}`;
      const debit = lines.reduce((s: number, l: any) => s + Number(l.debit), 0);
      const kredit = lines.reduce((s: number, l: any) => s + Number(l.kredit), 0);
      check("jurnal seimbang (debit = kredit)", debit === kredit && debit > 0, `debit ${debit} kredit ${kredit}`);
    }
    const cashTx = await sql`SELECT * FROM cash_transactions WHERE ref_type='POS' AND ref_id=${posId}`;
    check("1 transaksi kas masuk sebesar total", cashTx.length === 1 && Number(cashTx[0].amount) === saleTotal, JSON.stringify(cashTx));
    const cashNow = Number((await sql`SELECT balance FROM cash_accounts WHERE id=1`)[0].balance);
    check("saldo Kas naik sebesar total", cashNow === base.cashBalance + saleTotal, `dapat ${cashNow} vs ${base.cashBalance + saleTotal}`);
    const tax = await sql`SELECT * FROM tax_invoices WHERE invoice_id=${posId}`;
    check("1 faktur pajak tercatat (PKP, PPn > 0)", tax.length === 1, `dapat ${tax.length}`);
    const batchNow = Number((await sql`SELECT qty FROM batches WHERE product_id=${PRODUCT_ID} AND warehouse='Gudang Utama'`)[0].qty);
    check("stok berkurang 1", batchNow === base.batchQty - QTY, `dapat ${batchNow} vs ${base.batchQty}`);
    const moves = await sql`SELECT * FROM stock_moves WHERE ref_type='POS' AND ref_id=${posId}`;
    check("1 mutasi stok keluar tercatat", moves.length === 1 && Number(moves[0].qty) === QTY, JSON.stringify(moves));

    // ── 4) Dashboard menghitungnya di bucket Retail ──────────────────────
    const [leads, customers, salesOrders, posSales, quotations, campaigns, targets, memberData, receivables, salesReturns] = await Promise.all([
      loadLeads(), loadCustomers(), loadSalesOrders(), loadPosSales(), loadQuotations(), loadCampaigns(), loadTargets(), getMemberData(), loadReceivables(), loadSalesReturns(),
    ]);
    const d = computeTujuhJurus({ leads, customers, salesOrders, posSales, quotations, campaigns, targets, members: memberData.members, vouchers: memberData.vouchers, receivables, salesReturns, period });
    check("dashboard: Retail 1 struk sebesar total penjualan", d.eksisting.retail.count === 1 && d.eksisting.retail.revenue === saleTotal, `dapat ${d.eksisting.retail.count} / Rp${d.eksisting.retail.revenue}`);
    check("dashboard: jumlah pembeli tetap 2 (Retail bukan orang; F1: hanya penjualan nyata)", d.eksisting.buyers === 2, `dapat ${d.eksisting.buyers}`);
    check("dashboard: realisasi Retail bulan ini = total penjualan", d.monthRetailActual === saleTotal, `dapat ${d.monthRetailActual}`);
    check("dashboard: realisasi New/Eksisting Rp0 (F1: SO-002 belum terkirim/ditagih)", d.monthNewActual === 0 && d.monthExistingActual === 0, `dapat New ${d.monthNewActual} Eks ${d.monthExistingActual}`);
    const posRetail = d.perSource.find((s) => s.source === "POS Retail");
    check("dashboard: kanal POS Retail 1 order sebesar total", posRetail?.orders === 1 && posRetail?.orderValue === saleTotal, JSON.stringify(posRetail));
  } finally {
    // ── 5) Bersih-bersih: hapus semua yang dibuat, kembalikan semua saldo ─
    if (posId) {
      console.log(`Membersihkan ${posId} ...`);
      const je = await sql`SELECT id FROM journal_entries WHERE source_type='POS' AND source_id=${posId}`;
      for (const row of je) await sql`DELETE FROM journal_lines WHERE entry_id=${row.id}`;
      await sql`DELETE FROM journal_entries WHERE source_type='POS' AND source_id=${posId}`;
      await sql`DELETE FROM cash_transactions WHERE ref_type='POS' AND ref_id=${posId}`;
      if (saleTotal > 0) await sql`UPDATE cash_accounts SET balance = balance - ${saleTotal} WHERE id=1`;
      await sql`DELETE FROM tax_invoices WHERE invoice_id=${posId}`;
      if (base.taxSeq !== null) await sql`UPDATE company_settings SET value=${base.taxSeq} WHERE key='tax_invoice_seq'`;
      const moves = await sql`SELECT batch_id, qty FROM stock_moves WHERE ref_type='POS' AND ref_id=${posId}`;
      for (const m of moves) {
        if (m.batch_id) await sql`UPDATE batches SET qty = qty + ${Number(m.qty)} WHERE id=${m.batch_id}`;
      }
      await sql`DELETE FROM stock_moves WHERE ref_type='POS' AND ref_id=${posId}`;
      if (base.stockItemQty >= 0) await sql`UPDATE stock_items SET qty=${base.stockItemQty} WHERE product_id=${PRODUCT_ID} AND warehouse='Gudang Utama'`;
      await sql`DELETE FROM pos_sale_items WHERE pos_sale_id=${posId}`;
      await sql`DELETE FROM pos_sales WHERE id=${posId}`;
      // Pengaman: bila ada SO/faktur yang tidak sengaja tercipta, hapus juga.
      const soNow = (await sql`SELECT id FROM sales_orders`).map((r: any) => r.id);
      for (const id of soNow.filter((id: string) => !base.soIds.includes(id))) {
        await sql`DELETE FROM sales_order_items WHERE sales_order_id=${id}`;
        await sql`DELETE FROM sales_orders WHERE id=${id}`;
      }
      const invNow = (await sql`SELECT id FROM receivables`).map((r: any) => r.id);
      for (const id of invNow.filter((id: string) => !base.invIds.includes(id))) {
        await sql`DELETE FROM receivables WHERE id=${id}`;
      }
      console.log("Bersih-bersih selesai.");
    }
    await sql`DELETE FROM sessions WHERE id=${token}`;
  }

  // ── 6) Verifikasi baseline kembali ─────────────────────────────────────
  const after = {
    posSales: Number((await sql`SELECT count(*) AS n FROM pos_sales`)[0].n),
    salesOrders: Number((await sql`SELECT count(*) AS n FROM sales_orders`)[0].n),
    receivables: Number((await sql`SELECT count(*) AS n FROM receivables`)[0].n),
    journalsPos: Number((await sql`SELECT count(*) AS n FROM journal_entries WHERE source_type='POS'`)[0].n),
    cashTx: Number((await sql`SELECT count(*) AS n FROM cash_transactions`)[0].n),
    cashBalance: Number((await sql`SELECT balance FROM cash_accounts WHERE id=1`)[0].balance),
    taxInvoices: Number((await sql`SELECT count(*) AS n FROM tax_invoices`)[0].n),
    taxSeq: (await sql`SELECT value FROM company_settings WHERE key='tax_invoice_seq'`)[0]?.value ?? null,
    batchQty: Number((await sql`SELECT qty FROM batches WHERE product_id=${PRODUCT_ID} AND warehouse='Gudang Utama'`)[0].qty),
    stockItemQty: Number((await sql`SELECT qty FROM stock_items WHERE product_id=${PRODUCT_ID} AND warehouse='Gudang Utama'`)[0]?.qty ?? -1),
    stockMoves: Number((await sql`SELECT count(*) AS n FROM stock_moves WHERE ref_type='POS'`)[0].n),
  };
  check("pos_sales kembali 0", after.posSales === base.posSales, `dapat ${after.posSales}`);
  check("sales_orders kembali 5", after.salesOrders === base.salesOrders, `dapat ${after.salesOrders}`);
  check("receivables kembali seperti baseline", after.receivables === base.receivables, `dapat ${after.receivables}`);
  check("jurnal POS kembali 0", after.journalsPos === base.journalsPos, `dapat ${after.journalsPos}`);
  check("transaksi kas kembali seperti baseline", after.cashTx === base.cashTx, `dapat ${after.cashTx}`);
  check("saldo Kas kembali seperti baseline", after.cashBalance === base.cashBalance, `dapat ${after.cashBalance}`);
  check("faktur pajak kembali 0", after.taxInvoices === base.taxInvoices, `dapat ${after.taxInvoices}`);
  check("nomor urut faktur pajak kembali seperti baseline", after.taxSeq === base.taxSeq, `dapat ${after.taxSeq}`);
  check("stok Kursi Kayu kembali seperti baseline", after.batchQty === base.batchQty, `dapat ${after.batchQty}`);
  check("stock_items kembali seperti baseline", after.stockItemQty === base.stockItemQty, `dapat ${after.stockItemQty}`);
  check("mutasi stok POS kembali 0", after.stockMoves === base.stockMoves, `dapat ${after.stockMoves}`);

  console.log(`\nHasil: ${passed} lolos, ${failed} gagal.`);
  if (failed > 0) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
