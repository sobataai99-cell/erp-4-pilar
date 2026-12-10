"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { nextDocId } from "@/lib/journal";
import { requestApproval } from "@/lib/approvals";
import { currentActor } from "@/lib/auth";

/**
 * Server Actions retur (Tahap 2, Paket 3).
 * Membuat retur berstatus "menunggu" + meminta approval Manajer/Direktur.
 * Eksekusi (stok, jurnal, piutang/hutang) HANYA terjadi setelah approval
 * disetujui, lewat executeSalesReturn / executePurchaseReturn di lib/returns.ts.
 */

export type ReturnItemInput = { productId: string; qty: number; price: number; condition?: "baik" | "rusak" };
export type CreateReturnResult = { ok: boolean; id?: string; error?: string };

export async function createSalesReturn(input: {
  salesOrderId: string;
  items: ReturnItemInput[];
  reason: string;
  refundMethod: "kredit" | "tunai";
}): Promise<CreateReturnResult> {
  if (!db) return { ok: false, error: "Database belum terhubung" };
  const sos = await db.select().from(schema.salesOrders).where(eq(schema.salesOrders.id, input.salesOrderId));
  if (sos.length === 0) return { ok: false, error: `Sales Order ${input.salesOrderId} tidak ditemukan` };
  const so = sos[0];
  const soItems = await db.select().from(schema.salesOrderItems).where(eq(schema.salesOrderItems.salesOrderId, so.id));
  const clean: { productId: string; qty: number; price: number; condition: "baik" | "rusak" }[] = [];
  for (const it of input.items) {
    if (it.qty <= 0) continue;
    const origin = soItems.find((o) => o.productId === it.productId);
    if (!origin) return { ok: false, error: `Produk ${it.productId} tidak ada di SO ${so.id}` };
    if (it.qty > origin.qty) {
      return { ok: false, error: `Jumlah retur ${it.productId} (${it.qty}) melebihi jumlah di SO (${origin.qty})` };
    }
    clean.push({ productId: it.productId, qty: it.qty, price: it.price > 0 ? it.price : origin.price, condition: it.condition ?? "baik" });
  }
  if (clean.length === 0) return { ok: false, error: "Isi dulu jumlah barang yang diretur (minimal 1)" };
  const refundTotal = clean.reduce((s, i) => s + i.qty * i.price, 0);
  const rows = await db.select({ id: schema.salesReturns.id }).from(schema.salesReturns);
  const id = await nextDocId("RTJ", rows.map((r) => r.id));
  const invs = await db.select().from(schema.receivables);
  const inv = invs.find((r) => r.salesOrderId === so.id);
  const actor = await currentActor();
  await db.insert(schema.salesReturns).values({
    id,
    companyId: 1,
    salesOrderId: so.id,
    invoiceId: inv?.id ?? "",
    customerId: so.customerId,
    status: "menunggu",
    reason: input.reason,
    refundTotal,
    refundMethod: input.refundMethod,
    requestedBy: actor,
  });
  for (const it of clean) {
    await db.insert(schema.salesReturnItems).values({ returnId: id, productId: it.productId, qty: it.qty, price: it.price, subtotal: it.qty * it.price, condition: it.condition });
  }
  await requestApproval({
    type: "retur",
    refType: "retur",
    refId: id,
    title: `Retur penjualan ${id}`,
    detail: `${so.id} — ${so.customerId} — ${input.reason} — refund ${refundTotal.toLocaleString("id-ID")} (${input.refundMethod}).`,
    amount: refundTotal,
    payload: { returnId: id, kind: "sales" },
    requestedBy: actor,
  });
  revalidatePath("/marketing/retur");
  return { ok: true, id };
}

export async function createPurchaseReturn(input: {
  purchaseOrderId: string;
  items: { productId: string; qty: number; price: number }[];
  reason: string;
}): Promise<CreateReturnResult> {
  if (!db) return { ok: false, error: "Database belum terhubung" };
  const pos = await db.select().from(schema.purchaseOrders).where(eq(schema.purchaseOrders.id, input.purchaseOrderId));
  if (pos.length === 0) return { ok: false, error: `Purchase Order ${input.purchaseOrderId} tidak ditemukan` };
  const po = pos[0];
  const poItems = await db.select().from(schema.purchaseOrderItems).where(eq(schema.purchaseOrderItems.purchaseOrderId, po.id));
  const clean: { productId: string; qty: number; price: number }[] = [];
  for (const it of input.items) {
    if (it.qty <= 0) continue;
    const origin = poItems.find((o) => o.productId === it.productId);
    if (!origin) return { ok: false, error: `Produk ${it.productId} tidak ada di PO ${po.id}` };
    if (it.qty > origin.qty) {
      return { ok: false, error: `Jumlah retur ${it.productId} (${it.qty}) melebihi jumlah di PO (${origin.qty})` };
    }
    clean.push({ productId: it.productId, qty: it.qty, price: it.price > 0 ? it.price : origin.price });
  }
  if (clean.length === 0) return { ok: false, error: "Isi dulu jumlah barang yang diretur (minimal 1)" };
  const total = clean.reduce((s, i) => s + i.qty * i.price, 0);
  const rows = await db.select({ id: schema.purchaseReturns.id }).from(schema.purchaseReturns);
  const id = await nextDocId("RTB", rows.map((r) => r.id));
  const actor = await currentActor();
  await db.insert(schema.purchaseReturns).values({
    id,
    companyId: 1,
    purchaseOrderId: po.id,
    supplierId: po.supplierId,
    status: "menunggu",
    reason: input.reason,
    total,
    requestedBy: actor,
  });
  for (const it of clean) {
    await db.insert(schema.purchaseReturnItems).values({ returnId: id, productId: it.productId, qty: it.qty, price: it.price, subtotal: it.qty * it.price });
  }
  await requestApproval({
    type: "retur",
    refType: "retur",
    refId: id,
    title: `Retur pembelian ${id}`,
    detail: `${po.id} — ${po.supplierId} — ${input.reason} — nilai ${total.toLocaleString("id-ID")}.`,
    amount: total,
    payload: { returnId: id, kind: "purchase" },
    requestedBy: actor,
  });
  revalidatePath("/produksi/retur-pembelian");
  return { ok: true, id };
}
