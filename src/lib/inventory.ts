import { eq } from "drizzle-orm";
import { db } from "@/db";
import * as schema from "@/db/schema";
import {
  applyStockIn,
  applyStockOutAverage,
  applyStockOutSnapshot,
  avgToDb,
  effectiveAvg,
  stateFromProduct,
  type AvgState,
} from "./average-cost";

/**
 * Stok berbasis batch + FEFO (Tahap 2, Paket 6) dengan penilaian
 * rata-rata tertimbang (standar Amir 2026-12-30, lib/average-cost.ts).
 *
 * Batch/gudang mengatur URUTAN keluar (FEFO — kadaluarsa terdekat dulu)
 * dan stock_items.qty selalu = jumlah batch per gudang. HARGA memakai
 * satu rata-rata berjalan per produk (semua gudang): dihitung ulang tiap
 * pemasukan, HPP keluar memakai rata-rata terbaru, dan tiap mutasi
 * menyimpan snapshot unit_cost/total_cost di stock_moves supaya
 * pembalikan/retur membalik nilai asal persis.
 */

export const DEFAULT_WAREHOUSE = "Gudang Utama";

export type BatchRow = {
  id: number;
  productId: string;
  warehouse: string;
  batchNo: string;
  expiryDate: string;
  qty: number;
  costPrice: number;
};

export type StockValuation = {
  /** Harga pokok per unit mutasi ini (snapshot). */
  unitCost: number;
  /** Nilai pokok total mutasi ini, integer rupiah (snapshot). */
  totalCost: number;
  /** Rata-rata berjalan sesudah mutasi. */
  avgCostPrice: number;
  /** Nilai persediaan produk sesudah mutasi (semua gudang). */
  inventoryValue: number;
  /** Qty total produk sesudah mutasi (semua gudang). */
  stockQty: number;
};

function todayStr(): string {
  return new Date().toISOString().slice(0, 10);
}

async function syncStockItem(productId: string, warehouse: string): Promise<void> {
  if (!db) return;
  const rows = await db.select().from(schema.batches);
  const total = rows.filter((b) => b.productId === productId && b.warehouse === warehouse).reduce((s, b) => s + b.qty, 0);
  const items = await db.select().from(schema.stockItems);
  const item = items.find((i) => i.productId === productId && i.warehouse === warehouse);
  if (item) {
    await db.update(schema.stockItems).set({ qty: total, updatedAt: new Date() }).where(eq(schema.stockItems.id, item.id));
  } else if (total > 0) {
    await db.insert(schema.stockItems).values({ companyId: 1, productId, warehouse, qty: total, updatedAt: new Date() });
  }
}

/** Keadaan rata-rata produk saat ini (saldo awal dihitung sekali bila perlu). */
async function loadAvgState(productId: string): Promise<{ product: typeof schema.products.$inferSelect | null; state: AvgState }> {
  if (!db) return { product: null, state: { qty: 0, value: 0, avg: 0 } };
  const [products, batches, stockItems] = await Promise.all([
    db.select().from(schema.products).where(eq(schema.products.id, productId)),
    db.select().from(schema.batches),
    db.select().from(schema.stockItems),
  ]);
  const product = products[0] ?? null;
  const own = batches.filter((b) => b.productId === productId && b.qty > 0);
  const stockQty = stockItems.filter((i) => i.productId === productId).reduce((s, i) => s + i.qty, 0);
  return { product, state: stateFromProduct(product, own, stockQty) };
}

async function saveAvgState(productId: string, state: AvgState): Promise<void> {
  if (!db) return;
  await db
    .update(schema.products)
    .set({
      avgCostPrice: avgToDb(state.avg),
      inventoryValue: Math.round(state.value),
      avgCostInitialized: true,
    })
    .where(eq(schema.products.id, productId));
}

/** Harga rata-rata berjalan satu produk (untuk HPP/tampilan). */
export async function getAvgCost(productId: string): Promise<number> {
  const { product, state } = await loadAvgState(productId);
  return state.qty > 0 ? state.avg : effectiveAvg(product);
}

/** Daftar batch satu produk (FEFO: kadaluarsa terdekat dulu, tanpa kadaluarsa terakhir). */
export async function getBatches(productId: string, warehouse?: string): Promise<BatchRow[]> {
  if (!db) return [];
  const rows = await db.select().from(schema.batches);
  const list = rows
    .filter((b) => b.productId === productId && (!warehouse || b.warehouse === warehouse) && b.qty > 0)
    .sort((a, b) => {
      const ea = a.expiryDate || "9999-12-31";
      const eb = b.expiryDate || "9999-12-31";
      if (ea !== eb) return ea < eb ? -1 : 1;
      return a.id - b.id;
    });
  return list.map((b) => ({ id: b.id, productId: b.productId, warehouse: b.warehouse, batchNo: b.batchNo, expiryDate: b.expiryDate, qty: b.qty, costPrice: b.costPrice }));
}

/**
 * Stok masuk ke batch tertentu (atau buat batch baru) + rata-rata
 * dihitung ulang dari nilai masuknya:
 * - pembelian/GRN: costPrice = harga beli PO per unit (atau totalCost);
 * - hasil produksi: totalCost = total biaya bahan terpakai;
 * - retur/pembalikan: totalCost = snapshot HPP asal;
 * - penyesuaian masuk tanpa harga: dinilai rata-rata berjalan
 *   (rata-rata tidak berubah);
 * - transfer antar gudang (valuation "transfer"): nilai total produk
 *   tidak berubah, rata-rata tidak dihitung ulang.
 */
export async function receiveStock(input: {
  productId: string;
  qty: number;
  warehouse?: string;
  batchNo?: string;
  expiryDate?: string;
  costPrice?: number;
  totalCost?: number;
  valuation?: "masuk" | "transfer";
  refType: string;
  refId: string;
  note: string;
}): Promise<{ ok: boolean; batchId?: number; error?: string } & Partial<StockValuation>> {
  if (!db) return { ok: false, error: "Database belum terhubung" };
  if (input.qty <= 0) return { ok: false, error: "Jumlah harus lebih dari 0" };
  const warehouse = input.warehouse ?? DEFAULT_WAREHOUSE;
  const batchNo = input.batchNo ?? `B-${todayStr()}`;
  const expiryDate = input.expiryDate ?? "";
  const { product, state } = await loadAvgState(input.productId);
  const isTransfer = input.valuation === "transfer";
  const totalCost = isTransfer
    ? Math.round(input.totalCost ?? state.avg * input.qty)
    : input.totalCost !== undefined
      ? Math.round(input.totalCost)
      : input.costPrice !== undefined
        ? Math.round(input.costPrice * input.qty)
        : Math.round(effectiveAvg(product) * input.qty);
  const unitCost = input.qty > 0 ? totalCost / input.qty : 0;
  const next = isTransfer
    ? { state: { qty: state.qty, value: state.value, avg: state.avg } }
    : applyStockIn(state, input.qty, totalCost);

  const rows = await db.select().from(schema.batches);
  // Urutkan per id supaya penggabungan batch selalu deterministik
  // (tanpa ORDER BY, urutan baris tidak dijamin).
  rows.sort((a, b) => a.id - b.id);
  const existing = rows.find((b) => b.productId === input.productId && b.warehouse === warehouse && b.batchNo === batchNo && b.expiryDate === expiryDate);
  let batchId: number;
  if (existing) {
    batchId = existing.id;
    // Harga batch gabungan = rata-rata isi batch lama + masuknya
    // (batch lama Rp0 memakai harga masuk sebagai acuannya).
    const batchUnit = input.costPrice ?? unitCost;
    const oldUnit = existing.costPrice > 0 ? existing.costPrice : batchUnit;
    const mergedCost = existing.qty + input.qty > 0
      ? Math.round((existing.qty * oldUnit + input.qty * batchUnit) / (existing.qty + input.qty))
      : Math.round(batchUnit);
    await db.update(schema.batches).set({ qty: existing.qty + input.qty, costPrice: mergedCost }).where(eq(schema.batches.id, batchId));
  } else {
    const inserted = await db
      .insert(schema.batches)
      .values({ companyId: 1, productId: input.productId, warehouse, batchNo, expiryDate, qty: input.qty, costPrice: Math.round(input.costPrice ?? unitCost) })
      .returning({ id: schema.batches.id });
    batchId = inserted[0].id;
  }
  await syncStockItem(input.productId, warehouse);
  await saveAvgState(input.productId, next.state);
  await db.insert(schema.stockMoves).values({
    companyId: 1,
    productId: input.productId,
    type: "masuk",
    qty: input.qty,
    refType: input.refType,
    refId: input.refId,
    note: input.note,
    batchId,
    warehouse,
    unitCost: avgToDb(unitCost),
    totalCost,
  });
  return {
    ok: true,
    batchId,
    unitCost,
    totalCost,
    avgCostPrice: next.state.avg,
    inventoryValue: next.state.value,
    stockQty: isTransfer ? state.qty : next.state.qty,
  };
}

/**
 * Stok keluar memakai FEFO (batch paling dekat kadaluarsa keluar dulu).
 * Penilaian:
 * - "rata-rata" (bawaan): HPP = qty × rata-rata terbaru;
 * - "snapshot": keluar sebesar nilai asal (retur/void pembelian memakai
 *   harga beli PO), rata-rata sisa = nilai sisa ÷ qty sisa;
 * - "transfer": nilai total produk tidak berubah.
 * Snapshot unit/total tersimpan di stock_moves tiap batch yang terpakai.
 */
export async function issueStockFEFO(input: {
  productId: string;
  qty: number;
  warehouse?: string;
  valuation?: "rata-rata" | "snapshot" | "transfer";
  totalCost?: number;
  unitCost?: number;
  refType: string;
  refId: string;
  note: string;
}): Promise<{ ok: boolean; error?: string; usedBatches?: { batchNo: string; qty: number; totalCost: number }[]; difference?: number } & Partial<StockValuation>> {
  if (!db) return { ok: false, error: "Database belum terhubung" };
  if (input.qty <= 0) return { ok: false, error: "Jumlah harus lebih dari 0" };
  const warehouse = input.warehouse ?? DEFAULT_WAREHOUSE;
  const batches = await getBatches(input.productId, warehouse);
  const available = batches.reduce((s, b) => s + b.qty, 0);
  if (available < input.qty) {
    return { ok: false, error: `Stok ${input.productId} di ${warehouse} tidak cukup (tersedia ${available})` };
  }
  const { state } = await loadAvgState(input.productId);
  const valuation = input.valuation ?? "rata-rata";
  let nextState: AvgState;
  let totalCost: number;
  let unitCost: number;
  let difference = 0;
  if (valuation === "transfer") {
    totalCost = Math.round(state.avg * input.qty);
    unitCost = state.avg;
    nextState = state;
  } else if (valuation === "snapshot") {
    const snapshotTotal = input.totalCost !== undefined
      ? Math.round(input.totalCost)
      : Math.round((input.unitCost ?? state.avg) * input.qty);
    const r = applyStockOutSnapshot(state, input.qty, snapshotTotal);
    nextState = r.state;
    totalCost = r.totalCost;
    unitCost = r.unitCost;
    difference = r.difference;
  } else {
    const r = applyStockOutAverage(state, input.qty);
    nextState = r.state;
    totalCost = r.totalCost;
    unitCost = r.unitCost;
  }

  let remaining = input.qty;
  let allocated = 0;
  const usedBatches: { batchNo: string; qty: number; totalCost: number }[] = [];
  for (const b of batches) {
    if (remaining <= 0) break;
    const take = Math.min(b.qty, remaining);
    // Alokasi nilai ke batch kumulatif: jumlah snapshot mutasi persis
    // totalCost (tidak drift pembulatan antar-batch).
    const upTo = Math.round((totalCost * (input.qty - remaining + take)) / input.qty);
    const takeCost = upTo - allocated;
    allocated = upTo;
    await db.update(schema.batches).set({ qty: b.qty - take }).where(eq(schema.batches.id, b.id));
    await db.insert(schema.stockMoves).values({
      companyId: 1,
      productId: input.productId,
      type: "keluar",
      qty: take,
      refType: input.refType,
      refId: input.refId,
      note: `${input.note} (batch ${b.batchNo}${b.expiryDate ? `, kedaluwarsa ${b.expiryDate}` : ""})`,
      batchId: b.id,
      warehouse,
      unitCost: avgToDb(take > 0 ? takeCost / take : unitCost),
      totalCost: takeCost,
    });
    usedBatches.push({ batchNo: b.batchNo, qty: take, totalCost: takeCost });
    remaining -= take;
  }
  await syncStockItem(input.productId, warehouse);
  await saveAvgState(input.productId, nextState);
  // Produk bernomor seri: tandai nomor seri tertua sebagai terjual.
  try {
    const prods = await db.select().from(schema.products);
    const prod = prods.find((p) => p.id === input.productId);
    if (prod?.isSerialized) {
      const serials = await db.select().from(schema.serialNumbers);
      const availableSerials = serials
        .filter((s) => s.productId === input.productId && s.status === "tersedia")
        .sort((a, b) => a.id - b.id)
        .slice(0, input.qty);
      for (const s of availableSerials) {
        await db.update(schema.serialNumbers).set({ status: "terjual", refType: input.refType, refId: input.refId }).where(eq(schema.serialNumbers.id, s.id));
      }
    }
  } catch { /* nomor seri bersifat pelengkap */ }
  return {
    ok: true,
    usedBatches,
    unitCost,
    totalCost,
    difference,
    avgCostPrice: nextState.avg,
    inventoryValue: nextState.value,
    stockQty: valuation === "transfer" ? state.qty : nextState.qty,
  };
}

/** Pindah stok antar gudang (FEFO dari gudang asal, batch sama di gudang tujuan).
 *  Transfer tidak mengubah nilai/rata-rata produk. */
export async function transferStock(input: {
  productId: string;
  qty: number;
  fromWarehouse: string;
  toWarehouse: string;
  note: string;
}): Promise<{ ok: boolean; error?: string }> {
  if (!db) return { ok: false, error: "Database belum terhubung" };
  if (input.fromWarehouse === input.toWarehouse) return { ok: false, error: "Gudang asal dan tujuan sama" };
  const batches = await getBatches(input.productId, input.fromWarehouse);
  const available = batches.reduce((s, b) => s + b.qty, 0);
  if (available < input.qty) return { ok: false, error: `Stok di ${input.fromWarehouse} tidak cukup (tersedia ${available})` };
  // Catat batch yang dipindah sebelum dikeluarkan.
  let remaining = input.qty;
  const taken: { batchNo: string; expiryDate: string; costPrice: number; qty: number }[] = [];
  for (const b of batches) {
    if (remaining <= 0) break;
    const take = Math.min(b.qty, remaining);
    taken.push({ batchNo: b.batchNo, expiryDate: b.expiryDate, costPrice: b.costPrice, qty: take });
    remaining -= take;
  }
  const out = await issueStockFEFO({
    productId: input.productId,
    qty: input.qty,
    warehouse: input.fromWarehouse,
    valuation: "transfer",
    refType: "transfer",
    refId: `${input.fromWarehouse}→${input.toWarehouse}`,
    note: `Pindah ke ${input.toWarehouse}. ${input.note}`,
  });
  if (!out.ok) return out;
  for (const [i, t] of taken.entries()) {
    await receiveStock({
      productId: input.productId,
      qty: t.qty,
      totalCost: out.usedBatches?.[i]?.totalCost,
      warehouse: input.toWarehouse,
      batchNo: t.batchNo,
      expiryDate: t.expiryDate,
      costPrice: t.costPrice,
      valuation: "transfer",
      refType: "transfer",
      refId: `${input.fromWarehouse}→${input.toWarehouse}`,
      note: `Pindahan dari ${input.fromWarehouse}. ${input.note}`,
    });
  }
  return { ok: true };
}

/** Batch yang akan kadaluarsa dalam X hari (peringatan di halaman stok). */
export async function expiringBatches(withinDays: number): Promise<(BatchRow & { productName: string; daysLeft: number })[]> {
  if (!db) return [];
  const rows = await db.select().from(schema.batches);
  const prods = await db.select().from(schema.products);
  const now = new Date();
  const out: (BatchRow & { productName: string; daysLeft: number })[] = [];
  for (const b of rows) {
    if (b.qty <= 0 || !b.expiryDate) continue;
    const daysLeft = Math.floor((new Date(`${b.expiryDate}T00:00:00`).getTime() - now.getTime()) / 86400000);
    if (daysLeft <= withinDays) {
      out.push({
        id: b.id,
        productId: b.productId,
        warehouse: b.warehouse,
        batchNo: b.batchNo,
        expiryDate: b.expiryDate,
        qty: b.qty,
        costPrice: b.costPrice,
        productName: prods.find((p) => p.id === b.productId)?.name ?? b.productId,
        daysLeft,
      });
    }
  }
  return out.sort((a, b) => a.daysLeft - b.daysLeft);
}

/** Total stok satu produk di semua gudang. */
export async function totalStock(productId: string): Promise<number> {
  if (!db) return 0;
  const rows = await db.select().from(schema.stockItems);
  return rows.filter((r) => r.productId === productId).reduce((s, r) => s + r.qty, 0);
}
