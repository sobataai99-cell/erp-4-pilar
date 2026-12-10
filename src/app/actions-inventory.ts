"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { transferStock } from "@/lib/inventory";
import { currentActor } from "@/lib/auth";

/**
 * Server Actions gudang & produk (Tahap 2, Paket 6).
 * Dipakai halaman Inventory & Gudang (transfer antar gudang) dan
 * Master Produk (barcode, klasifikasi pajak, produk bernomor seri).
 */

async function logAudit(actor: string, action: string, note: string): Promise<void> {
  if (!db) return;
  try {
    await db.insert(schema.auditLogs).values({ companyId: 1, actor, action, note });
  } catch {
    /* audit tidak boleh menggagalkan aksi utama */
  }
}

/** Ubah barcode, klasifikasi pajak, dan penanda serialized satu produk. */
export async function updateProductTax(
  productId: string,
  barcode: string,
  taxClass: "kena_ppn" | "non_ppn" | "bebas_ppn",
  isSerialized: boolean,
): Promise<{ ok: boolean; error?: string }> {
  if (!db) return { ok: false, error: "Database belum terhubung" };
  const rows = await db.select().from(schema.products).where(eq(schema.products.id, productId));
  if (rows.length === 0) return { ok: false, error: `Produk ${productId} tidak ditemukan` };
  await db
    .update(schema.products)
    .set({ barcode: barcode.trim(), taxClass, isSerialized })
    .where(eq(schema.products.id, productId));
  const taxLabel = taxClass === "kena_ppn" ? "Kena PPn" : taxClass === "non_ppn" ? "Non PPn" : "Bebas PPn";
  await logAudit(await currentActor(), `Produk ${productId} diubah`, `Barcode "${barcode.trim() || "-"}", pajak ${taxLabel}, serialized ${isSerialized ? "ya" : "tidak"}.`);
  revalidatePath("/produksi/products");
  return { ok: true };
}

/** Pindah stok antar gudang (FEFO dari gudang asal, batch sama di gudang tujuan). */
export async function transferStockAction(
  productId: string,
  qty: number,
  fromWarehouse: string,
  toWarehouse: string,
): Promise<{ ok: boolean; error?: string }> {
  if (!db) return { ok: false, error: "Database belum terhubung" };
  if (qty <= 0) return { ok: false, error: "Jumlah harus lebih dari 0" };
  const actor = await currentActor();
  const r = await transferStock({ productId, qty, fromWarehouse, toWarehouse, note: `Transfer manual oleh ${actor}` });
  if (!r.ok) return { ok: false, error: r.error };
  await logAudit(actor, `Transfer stok ${productId}`, `${qty} unit dari ${fromWarehouse} ke ${toWarehouse}.`);
  revalidatePath("/produksi/stock");
  return { ok: true };
}
