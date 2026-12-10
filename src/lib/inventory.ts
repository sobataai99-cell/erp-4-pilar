import { eq } from "drizzle-orm";
import { db } from "@/db";
import * as schema from "@/db/schema";

/**
 * Stok berbasis batch + FEFO (Tahap 2, Paket 6).
 * Setiap stok masuk tercatat sebagai batch (nomor + tanggal kadaluarsa).
 * Setiap stok keluar mengambil dari batch yang paling dekat kadaluarsanya
 * (FEFO — First Expired, First Out). stock_items.qty selalu = jumlah batch.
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

/** Stok masuk ke batch tertentu (atau buat batch baru). */
export async function receiveStock(input: {
  productId: string;
  qty: number;
  warehouse?: string;
  batchNo?: string;
  expiryDate?: string;
  costPrice?: number;
  refType: string;
  refId: string;
  note: string;
}): Promise<{ ok: boolean; batchId?: number; error?: string }> {
  if (!db) return { ok: false, error: "Database belum terhubung" };
  if (input.qty <= 0) return { ok: false, error: "Jumlah harus lebih dari 0" };
  const warehouse = input.warehouse ?? DEFAULT_WAREHOUSE;
  const batchNo = input.batchNo ?? `B-${todayStr()}`;
  const expiryDate = input.expiryDate ?? "";
  const rows = await db.select().from(schema.batches);
  // Urutkan per id supaya penggabungan batch selalu deterministik
  // (tanpa ORDER BY, urutan baris tidak dijamin).
  rows.sort((a, b) => a.id - b.id);
  const existing = rows.find((b) => b.productId === input.productId && b.warehouse === warehouse && b.batchNo === batchNo && b.expiryDate === expiryDate);
  let batchId: number;
  if (existing) {
    batchId = existing.id;
    await db.update(schema.batches).set({ qty: existing.qty + input.qty }).where(eq(schema.batches.id, batchId));
  } else {
    const inserted = await db
      .insert(schema.batches)
      .values({ companyId: 1, productId: input.productId, warehouse, batchNo, expiryDate, qty: input.qty, costPrice: input.costPrice ?? 0 })
      .returning({ id: schema.batches.id });
    batchId = inserted[0].id;
  }
  await syncStockItem(input.productId, warehouse);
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
  });
  return { ok: true, batchId };
}

/** Stok keluar memakai FEFO (batch paling dekat kadaluarsa keluar dulu). */
export async function issueStockFEFO(input: {
  productId: string;
  qty: number;
  warehouse?: string;
  refType: string;
  refId: string;
  note: string;
}): Promise<{ ok: boolean; error?: string; usedBatches?: { batchNo: string; qty: number }[] }> {
  if (!db) return { ok: false, error: "Database belum terhubung" };
  if (input.qty <= 0) return { ok: false, error: "Jumlah harus lebih dari 0" };
  const warehouse = input.warehouse ?? DEFAULT_WAREHOUSE;
  const batches = await getBatches(input.productId, warehouse);
  const available = batches.reduce((s, b) => s + b.qty, 0);
  if (available < input.qty) {
    return { ok: false, error: `Stok ${input.productId} di ${warehouse} tidak cukup (tersedia ${available})` };
  }
  let remaining = input.qty;
  const usedBatches: { batchNo: string; qty: number }[] = [];
  for (const b of batches) {
    if (remaining <= 0) break;
    const take = Math.min(b.qty, remaining);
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
    });
    usedBatches.push({ batchNo: b.batchNo, qty: take });
    remaining -= take;
  }
  await syncStockItem(input.productId, warehouse);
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
  return { ok: true, usedBatches };
}

/** Pindah stok antar gudang (FEFO dari gudang asal, batch sama di gudang tujuan). */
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
    refType: "transfer",
    refId: `${input.fromWarehouse}→${input.toWarehouse}`,
    note: `Pindah ke ${input.toWarehouse}. ${input.note}`,
  });
  if (!out.ok) return out;
  for (const t of taken) {
    await receiveStock({
      productId: input.productId,
      qty: t.qty,
      warehouse: input.toWarehouse,
      batchNo: t.batchNo,
      expiryDate: t.expiryDate,
      costPrice: t.costPrice,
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
