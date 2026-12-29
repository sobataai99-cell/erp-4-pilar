/**
 * Uji Persediaan & HPP rata-rata tertimbang (standar Amir 2026-12-30)
 * di database LOKAL PGlite (in-memory). Data live TIDAK disentuh.
 *
 * Jalankan: npx tsx scripts/test-hpp-rata-rata.ts
 *
 * Dibuktikan dengan angka persis:
 * 1) Fungsi murni: beli 10 @Rp100 + beli 10 @Rp120 → rata-rata Rp110;
 *    jual/pakai 5 → HPP Rp550, sisa 15 senilai Rp1.650; retur penjualan
 *    5 masuk snapshot Rp550 → stok/nilai kembali persis; retur pembelian
 *    10 @Rp120 → sisa 10 senilai Rp1.000, rata-rata Rp100.
 * 2) Pembulatan: nilai Rp100/3 unit keluar bertahap habis persis Rp100.
 * 3) Saldo awal migrasi 0018: batch Rp0 memakai harga master.
 * 4) Mesin pembalikan: retur penjualan snapshot, retur pembelian
 *    rata-rata sisa, void POS snapshot walau rata-rata sudah berubah;
 *    jurnal debit = kredit.
 */
import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { eq } from "drizzle-orm";
import * as schema from "../src/db/schema";
import { COA_SEED } from "../src/lib/coa";
import {
  applyStockIn,
  applyStockOutAverage,
  applyStockOutSnapshot,
  cumulativeSnapshotCost,
  openingState,
  parseAvg,
  type AvgState,
} from "../src/lib/average-cost";
import { buildReversalPlan, executeReversalPlan } from "../src/lib/reversal";

let passed = 0;
let failed = 0;
function check(name: string, ok: boolean, detail = "") {
  if (ok) { passed++; console.log(`  ✓ ${name}`); }
  else { failed++; console.log(`  ✗ ${name} ${detail}`); }
}
const rp = (n: number) => `Rp${n.toLocaleString("id-ID")}`;

async function main() {
  // ── 1) Skenario angka wajib (fungsi murni) ──────────────────────────
  console.log("Skenario wajib rata-rata tertimbang:");
  let st: AvgState = { qty: 0, value: 0, avg: 0 };
  st = applyStockIn(st, 10, 10 * 100).state;
  console.log(`  beli 10 @${rp(100)} → stok ${st.qty}, nilai ${rp(st.value)}, rata-rata ${rp(st.avg)}`);
  st = applyStockIn(st, 10, 10 * 120).state;
  console.log(`  beli 10 @${rp(120)} → stok ${st.qty}, nilai ${rp(st.value)}, rata-rata ${rp(st.avg)}`);
  check("Rata-rata sesudah dua pembelian = Rp110", st.qty === 20 && st.value === 2200 && st.avg === 110, JSON.stringify(st));

  const jual = applyStockOutAverage(st, 5);
  st = jual.state;
  console.log(`  jual/pakai 5 → HPP ${rp(jual.totalCost)}, sisa ${st.qty} senilai ${rp(st.value)}, rata-rata ${rp(st.avg)}`);
  check("HPP 5 unit = Rp550, sisa 15 senilai Rp1.650", jual.totalCost === 550 && st.qty === 15 && st.value === 1650 && st.avg === 110);

  const returJual = applyStockIn(st, 5, jual.totalCost);
  st = returJual.state;
  console.log(`  retur penjualan 5 masuk snapshot ${rp(jual.totalCost)} → stok ${st.qty}, nilai ${rp(st.value)}, rata-rata ${rp(st.avg)}`);
  check("Retur penjualan kembali persis (20 unit, Rp2.200, rata-rata Rp110)", st.qty === 20 && st.value === 2200 && st.avg === 110);

  const returBeli = applyStockOutSnapshot(st, 10, 10 * 120);
  st = returBeli.state;
  console.log(`  retur pembelian 10 @${rp(120)} → sisa ${st.qty} senilai ${rp(st.value)}, rata-rata sisa ${rp(st.avg)}`);
  check("Retur pembelian: sisa 10 senilai Rp1.000, rata-rata Rp100", st.qty === 10 && st.value === 1000 && st.avg === 100 && returBeli.difference === 0);

  // Pembulatan rupiah: 3 unit senilai Rp100.
  let r: AvgState = applyStockIn({ qty: 0, value: 0, avg: 0 }, 3, 100).state;
  const out1 = applyStockOutAverage(r, 1); r = out1.state;
  const out2 = applyStockOutAverage(r, 2); r = out2.state;
  console.log(`  pembulatan: 3 unit ${rp(100)} → keluar 1 HPP ${rp(out1.totalCost)}, keluar 2 HPP ${rp(out2.totalCost)}, sisa nilai ${rp(r.value)}`);
  check("Pembulatan habis persis (33 + 67 = 100, sisa Rp0)", out1.totalCost === 33 && out2.totalCost === 67 && r.qty === 0 && r.value === 0);

  // Alokasi snapshot retur sebagian kumulatif.
  const parts = [0, 1, 2].map((already) =>
    cumulativeSnapshotCost({ originQty: 3, originTotalCost: 100, alreadyReturnedQty: already, returnQty: 1 }));
  console.log(`  snapshot retur 1+1+1 dari total ${rp(100)}: ${parts.map(rp).join(" + ")}`);
  check("Alokasi snapshot kumulatif persis Rp100", parts.join(",") === "33,34,33");

  // Saldo awal: batch Rp0 memakai master.
  const opening = openingState({
    batches: [{ qty: 10, costPrice: 0 }, { qty: 10, costPrice: 200 }],
    masterCost: 150,
  });
  console.log(`  saldo awal batch 10@${rp(0)} + 10@${rp(200)}, master ${rp(150)} → nilai ${rp(opening.value)}, rata-rata ${rp(opening.avg)}`);
  check("Saldo awal batch Rp0 memakai master (nilai Rp3.500, rata-rata Rp175)",
    opening.qty === 20 && opening.value === 3500 && opening.avg === 175);

  // ── 2) Migrasi 0018 + backfill saldo awal di PGlite ─────────────────
  console.log("\nMigrasi 0018 + saldo awal (PGlite lokal):");
  const client = new PGlite();
  const db = drizzle(client, { schema });
  const files = readdirSync("drizzle").filter((f) => f.endsWith(".sql")).sort();
  const applyFile = async (f: string) => {
    const sql = readFileSync(`drizzle/${f}`, "utf8");
    for (const stmt of sql.split("--> statement-breakpoint").map((x) => x.trim()).filter(Boolean)) {
      await client.query(stmt);
    }
  };
  for (const f of files.filter((x) => x < "0018")) {
    await applyFile(f);
    if (f.startsWith("0000")) {
      await client.query(`INSERT INTO companies (id, name, industry, stage, notes) VALUES (1, 'Uji Lokal', 'Meubel', 'uji', '') ON CONFLICT (id) DO NOTHING`);
    }
  }
  // Data lama sebelum migrasi rata-rata (kolom baru belum ada).
  await client.query(`
    INSERT INTO products (id, company_id, name, type, unit, sale_price, cost_price, min_stock, notes)
    VALUES
      ('PRD-A', 1, 'Produk A', 'barang_jadi', 'pcs', 300, 150, 0, ''),
      ('PRD-B', 1, 'Produk B', 'bahan', 'pcs', 0, 80, 0, ''),
      ('PRD-C', 1, 'Produk C', 'barang_jadi', 'pcs', 100, 50, 0, '')`);
  await client.query(`
    INSERT INTO batches (company_id, product_id, warehouse, batch_no, expiry_date, qty, cost_price)
    VALUES
      (1, 'PRD-A', 'Gudang Utama', 'B-LAMA-0', '', 10, 0),
      (1, 'PRD-A', 'Gudang Utama', 'B-LAMA-200', '', 10, 200)`);
  await client.query(`
    INSERT INTO stock_items (company_id, product_id, warehouse, qty)
    VALUES (1, 'PRD-A', 'Gudang Utama', 20), (1, 'PRD-B', 'Gudang Utama', 5)`);
  await client.query(`
    INSERT INTO customers (id, company_id, name) VALUES ('CUST-RETAIL', 1, 'Pelanggan Retail'), ('CUST-001', 1, 'Ibu Sari')`);
  await client.query(`
    INSERT INTO pos_sales (id, company_id, customer_id, subtotal, total, payment_method, cash_received, channel, status)
    VALUES ('POS-LAMA', 1, 'CUST-RETAIL', 600, 600, 'tunai', 600, 'Offline/Toko', 'selesai')`);
  await client.query(`
    INSERT INTO pos_sale_items (pos_sale_id, product_id, qty, price, subtotal)
    VALUES ('POS-LAMA', 'PRD-A', 2, 300, 600)`);
  await client.query(`
    INSERT INTO sales_orders (id, company_id, customer_id, status, total)
    VALUES ('SO-LAMA', 1, 'CUST-001', 'selesai', 300), ('SO-BARU', 1, 'CUST-001', 'baru', 300)`);
  await client.query(`
    INSERT INTO sales_order_items (sales_order_id, product_id, qty, price, subtotal)
    VALUES ('SO-LAMA', 'PRD-A', 1, 300, 300), ('SO-BARU', 'PRD-A', 1, 300, 300)`);

  await applyFile("0018_hpp-rata-rata.sql");
  const prodsAfter = await db.select().from(schema.products);
  const prodA = prodsAfter.find((p) => p.id === "PRD-A")!;
  const prodB = prodsAfter.find((p) => p.id === "PRD-B")!;
  const prodC = prodsAfter.find((p) => p.id === "PRD-C")!;
  console.log(`  PRD-A: nilai ${rp(prodA.inventoryValue)}, rata-rata ${rp(parseAvg(prodA.avgCostPrice))}, terinisialisasi ${prodA.avgCostInitialized}`);
  console.log(`  PRD-B (tanpa batch): nilai ${rp(prodB.inventoryValue)}, rata-rata ${rp(parseAvg(prodB.avgCostPrice))}`);
  console.log(`  PRD-C (tanpa stok): nilai ${rp(prodC.inventoryValue)}, rata-rata awal ${rp(parseAvg(prodC.avgCostPrice))}, terinisialisasi ${prodC.avgCostInitialized}`);
  check("Backfill PRD-A nilai Rp3.500 rata-rata Rp175", prodA.inventoryValue === 3500 && parseAvg(prodA.avgCostPrice) === 175 && prodA.avgCostInitialized);
  check("Backfill PRD-B dari stock_items nilai Rp400 rata-rata Rp80", prodB.inventoryValue === 400 && parseAvg(prodB.avgCostPrice) === 80 && prodB.avgCostInitialized);
  check("PRD-C tanpa stok rata-rata awal master Rp50, belum terinisialisasi", prodC.inventoryValue === 0 && parseAvg(prodC.avgCostPrice) === 50 && !prodC.avgCostInitialized);
  const posLamaItem = (await db.select().from(schema.posSaleItems))[0];
  const soItems = await db.select().from(schema.salesOrderItems);
  check("Snapshot historis POS = master (2 × Rp150 = Rp300)",
    posLamaItem.costSnapshot && posLamaItem.costTotal === 300 && parseAvg(posLamaItem.costPrice) === 150);
  check("Snapshot SO selesai terisi, SO belum kirim belum",
    soItems.find((i) => i.salesOrderId === "SO-LAMA")?.costTotal === 150 &&
    soItems.find((i) => i.salesOrderId === "SO-BARU")?.costSnapshot === false);

  // ── 3) Mesin pembalikan: retur jual, retur beli, void POS ──────────
  console.log("\nMesin pembalikan dengan snapshot + rata-rata:");
  for (const a of COA_SEED) await db.insert(schema.chartOfAccounts).values({ companyId: 1, ...a, isActive: true });
  const coa = await db.select().from(schema.chartOfAccounts);
  await db.insert(schema.cashAccounts).values([
    { companyId: 1, name: "Kas", type: "kas", balance: 10_000_000 },
    { companyId: 1, name: "Bank BCA", type: "bank", balance: 0 },
  ]);
  await db.insert(schema.suppliers).values({ id: "SUP-001", companyId: 1, name: "Supplier Uji", contact: "", phone: "", email: "", address: "", leadTimeDays: 0, notes: "" });

  async function seedProduct(id: string, qty: number, value: number) {
    const avg = qty > 0 ? value / qty : 0;
    await db.insert(schema.products).values({
      id, companyId: 1, name: id, type: "barang_jadi", unit: "pcs", salePrice: 200,
      costPrice: Math.round(avg), avgCostPrice: avg.toFixed(4), inventoryValue: value,
      avgCostInitialized: true, minStock: 0, notes: "", taxClass: "kena_ppn",
    });
    await db.insert(schema.batches).values({ companyId: 1, productId: id, warehouse: "Gudang Utama", batchNo: "B-AWAL", expiryDate: "", qty, costPrice: Math.round(avg) });
    await db.insert(schema.stockItems).values({ companyId: 1, productId: id, warehouse: "Gudang Utama", qty });
  }
  async function productState(id: string) {
    const [p] = await db.select().from(schema.products).where(eq(schema.products.id, id));
    const batches = (await db.select().from(schema.batches)).filter((b) => b.productId === id);
    return { qty: batches.reduce((s, b) => s + b.qty, 0), value: p.inventoryValue, avg: parseAvg(p.avgCostPrice) };
  }
  async function journalBalanced(): Promise<boolean> {
    const lines = await db.select().from(schema.journalLines);
    const debit = lines.reduce((s, l) => s + l.debit, 0);
    const kredit = lines.reduce((s, l) => s + l.kredit, 0);
    return debit === kredit;
  }
  async function accountBalance(code: string): Promise<number> {
    const acc = coa.find((a) => a.code === code)!;
    const lines = (await db.select().from(schema.journalLines)).filter((l) => l.accountId === acc.id);
    return lines.reduce((s, l) => s + l.debit - l.kredit, 0);
  }

  // Retur penjualan: stok 15 senilai Rp1.650 (sesudah jual 5 @rata-rata 110),
  // retur 5 baik snapshot Rp550 → kembali 20 / Rp2.200 / rata-rata Rp110.
  await seedProduct("PRD-D", 15, 1650);
  await db.insert(schema.posSales).values({
    id: "POS-D", companyId: 1, customerId: "CUST-RETAIL", subtotal: 1000, total: 1000,
    paymentMethod: "tunai", cashReceived: 1000, channel: "Offline/Toko", status: "selesai",
  });
  await db.insert(schema.posSaleItems).values({
    posSaleId: "POS-D", productId: "PRD-D", qty: 5, price: 200, subtotal: 1000,
    costPrice: "110.0000", costTotal: 550, costSnapshot: true,
  });
  const kas = (await db.select().from(schema.cashAccounts)).find((a) => a.name === "Kas")!;
  await db.insert(schema.cashTransactions).values({
    companyId: 1, accountId: kas.id, type: "masuk", amount: 1000,
    description: "Penjualan kasir POS-D", refType: "POS", refId: "POS-D",
  });
  await db.insert(schema.salesReturns).values({
    id: "RTJ-D", companyId: 1, posSaleId: "POS-D", customerId: "CUST-RETAIL",
    status: "menunggu", reason: "Uji retur", refundTotal: 1000, refundMethod: "tunai",
  });
  await db.insert(schema.salesReturnItems).values({
    returnId: "RTJ-D", productId: "PRD-D", qty: 5, price: 200, subtotal: 1000, condition: "baik",
  });
  const planReturJual = await buildReversalPlan(
    { kind: "retur_jual", refId: "RTJ-D", reason: "Uji retur", actor: "Uji" }, db);
  check("Rencana retur penjualan valid", planReturJual.ok, planReturJual.error ?? "");
  const execReturJual = await executeReversalPlan(planReturJual, { kind: "retur_jual", refId: "RTJ-D", reason: "Uji retur", actor: "Uji" }, db);
  const stateD = await productState("PRD-D");
  console.log(`  retur jual 5: stok ${stateD.qty}, nilai ${rp(stateD.value)}, rata-rata ${rp(stateD.avg)}; jurnal ${execReturJual.journalId}`);
  check("Retur penjualan: stok/nilai/rata-rata kembali persis + jurnal seimbang",
    execReturJual.ok && stateD.qty === 20 && stateD.value === 2200 && stateD.avg === 110 && (await journalBalanced()));
  check("Jurnal retur: Persediaan debit Rp550, HPP kredit Rp550",
    (await accountBalance("1302")) === 550 && (await accountBalance("5101")) === -550);

  // Retur pembelian: stok 20 senilai Rp2.200 rata-rata Rp110 (beli
  // 10@100 + 10@120), retur PO kedua 10@120 → sisa 10 / Rp1.000 / Rp100.
  await seedProduct("PRD-E", 20, 2200);
  await db.insert(schema.purchaseOrders).values({
    id: "PO-E2", companyId: 1, supplierId: "SUP-001", status: "diterima", total: 1200, dueDate: "2027-01-15",
  });
  await db.insert(schema.purchaseOrderItems).values({
    purchaseOrderId: "PO-E2", productId: "PRD-E", qty: 10, price: 120, subtotal: 1200,
  });
  await db.insert(schema.payables).values({
    id: "AP-E2", companyId: 1, supplierId: "SUP-001", purchaseOrderId: "PO-E2",
    amount: 1332, paid: 0, dueDate: "2027-01-15", status: "belum_lunas",
  });
  await db.insert(schema.taxInputs).values({ companyId: 1, purchaseOrderId: "PO-E2", dpp: 1200, ppn: 132, date: "2026-12-30" });
  await db.insert(schema.purchaseReturns).values({
    id: "RTB-E", companyId: 1, purchaseOrderId: "PO-E2", supplierId: "SUP-001",
    status: "menunggu", reason: "Uji retur beli", total: 1200,
  });
  await db.insert(schema.purchaseReturnItems).values({
    returnId: "RTB-E", productId: "PRD-E", qty: 10, price: 120, subtotal: 1200,
  });
  const planReturBeli = await buildReversalPlan(
    { kind: "retur_beli", refId: "RTB-E", reason: "Uji retur beli", actor: "Uji" }, db);
  check("Rencana retur pembelian valid", planReturBeli.ok, planReturBeli.error ?? "");
  console.log(`  ringkasan: ${planReturBeli.summary.join("; ")}`);
  const execReturBeli = await executeReversalPlan(planReturBeli, { kind: "retur_beli", refId: "RTB-E", reason: "Uji retur beli", actor: "Uji" }, db);
  const stateE = await productState("PRD-E");
  console.log(`  retur beli 10 @${rp(120)}: sisa stok ${stateE.qty}, nilai ${rp(stateE.value)}, rata-rata sisa ${rp(stateE.avg)}`);
  check("Retur pembelian: sisa 10 / Rp1.000 / rata-rata Rp100 + jurnal seimbang",
    execReturBeli.ok && stateE.qty === 10 && stateE.value === 1000 && stateE.avg === 100 && (await journalBalanced()));

  // Void POS sesudah rata-rata berubah: jual 5 snapshot Rp550 (rata-rata
  // 110), lalu beli 10@200 → stok 25 nilai Rp3.650 rata-rata Rp146.
  // Void mengembalikan 5 senilai snapshot Rp550 (bukan 5×146=730):
  // stok 30, nilai Rp4.200, rata-rata Rp140.
  await seedProduct("PRD-F", 25, 3650);
  await db.insert(schema.posSales).values({
    id: "POS-F", companyId: 1, customerId: "CUST-RETAIL", subtotal: 1000, total: 1000,
    paymentMethod: "tunai", cashReceived: 1000, channel: "Offline/Toko", status: "selesai",
  });
  await db.insert(schema.posSaleItems).values({
    posSaleId: "POS-F", productId: "PRD-F", qty: 5, price: 200, subtotal: 1000,
    costPrice: "110.0000", costTotal: 550, costSnapshot: true,
  });
  await db.insert(schema.cashTransactions).values({
    companyId: 1, accountId: kas.id, type: "masuk", amount: 1000,
    description: "Penjualan kasir POS-F", refType: "POS", refId: "POS-F",
  });
  const planVoid = await buildReversalPlan(
    { kind: "void_pos", refId: "POS-F", reason: "Uji void", actor: "Uji" }, db);
  check("Rencana void POS valid", planVoid.ok, planVoid.error ?? "");
  const execVoid = await executeReversalPlan(planVoid, { kind: "void_pos", refId: "POS-F", reason: "Uji void", actor: "Uji" }, db);
  const stateF = await productState("PRD-F");
  console.log(`  void POS 5 snapshot ${rp(550)} (rata-rata sebelum ${rp(146)}): stok ${stateF.qty}, nilai ${rp(stateF.value)}, rata-rata ${rp(stateF.avg)}`);
  check("Void POS memakai snapshot asal, bukan rata-rata hari ini",
    execVoid.ok && stateF.qty === 30 && stateF.value === 4200 && stateF.avg === 140 && (await journalBalanced()));

  // Snapshot mutasi stok retur/void tersimpan.
  const moves = await db.select().from(schema.stockMoves);
  const moveRetur = moves.find((m) => m.refType === "retur_jual" && m.refId === "RTJ-D");
  const moveReturBeli = moves.find((m) => m.refType === "retur_beli" && m.refId === "RTB-E");
  check("Snapshot stock_moves retur jual Rp550 / retur beli Rp1.200",
    moveRetur?.totalCost === 550 && moveReturBeli?.totalCost === 1200,
    JSON.stringify({ moveRetur, moveReturBeli }));

  console.log(`\nHasil: ${passed} lulus, ${failed} gagal.`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error("Uji gagal jalan:", err);
  process.exit(1);
});
