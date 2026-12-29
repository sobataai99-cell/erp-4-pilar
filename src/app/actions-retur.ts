"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { nextDocId } from "@/lib/journal";
import { requestApproval } from "@/lib/approvals";
import { currentActor } from "@/lib/auth";
import { RETAIL_CUSTOMER_ID } from "@/lib/data";

/**
 * Server Actions retur (Standar Pembalikan Transaksi, 2026-12-29).
 * Retur dibuat berstatus "menunggu" + approval Manajer/Direktur; eksekusi
 * satu rantai (stok, HPP, jurnal, piutang/hutang, kas akun asal, PPN,
 * faktur pajak, poin/voucher) hanya setelah disetujui, lewat mesin
 * pembalikan di lib/reversal.ts.
 *
 * Harga memakai SNAPSHOT dokumen asal (input harga dari layar diabaikan).
 * Batas kumulatif: retur selesai + menunggu + baru tidak boleh melebihi
 * qty dokumen asal. Retur POS termasuk Pelanggan Retail (tanpa SO/faktur).
 */

export type ReturnItemInput = { productId: string; qty: number; price: number; condition?: "baik" | "rusak" };
export type CreateReturnResult = { ok: boolean; id?: string; error?: string };

async function returnedQtySales(match: { salesOrderId?: string; posSaleId?: string }): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  if (!db) return out;
  const rets = await db.select().from(schema.salesReturns);
  const ids = new Set(rets
    .filter((r) => (r.status === "selesai" || r.status === "menunggu") &&
      ((match.posSaleId && r.posSaleId === match.posSaleId) ||
        (match.salesOrderId && r.salesOrderId === match.salesOrderId && !r.posSaleId)))
    .map((r) => r.id));
  const items = await db.select().from(schema.salesReturnItems);
  for (const it of items) if (ids.has(it.returnId)) out.set(it.productId, (out.get(it.productId) ?? 0) + it.qty);
  return out;
}

export async function createSalesReturn(input: {
  salesOrderId?: string;
  posSaleId?: string;
  items: ReturnItemInput[];
  reason: string;
  refundMethod: "kredit" | "tunai";
}): Promise<CreateReturnResult> {
  if (!db) return { ok: false, error: "Database belum terhubung" };
  if (!input.reason?.trim()) return { ok: false, error: "Alasan retur wajib diisi" };

  let originItems: { productId: string; qty: number; price: number }[] = [];
  let customerId = "";
  let salesOrderId = "";
  let invoiceId = "";
  let posSaleId = "";
  let originTotal = 0;
  let originLabel = "";

  if (input.posSaleId) {
    const rows = await db.select().from(schema.posSales).where(eq(schema.posSales.id, input.posSaleId));
    if (rows.length === 0) return { ok: false, error: `Penjualan POS ${input.posSaleId} tidak ditemukan` };
    const pos = rows[0];
    if (pos.status === "dibatalkan") return { ok: false, error: `POS ${pos.id} sudah BATAL — tidak bisa diretur` };
    originItems = await db.select().from(schema.posSaleItems).where(eq(schema.posSaleItems.posSaleId, pos.id));
    customerId = pos.customerId || RETAIL_CUSTOMER_ID;
    salesOrderId = pos.salesOrderId || "";
    invoiceId = pos.invoiceId || "";
    posSaleId = pos.id;
    originTotal = pos.total;
    originLabel = `POS ${pos.id}`;
  } else if (input.salesOrderId) {
    const sos = await db.select().from(schema.salesOrders).where(eq(schema.salesOrders.id, input.salesOrderId));
    if (sos.length === 0) return { ok: false, error: `Sales Order ${input.salesOrderId} tidak ditemukan` };
    const so = sos[0];
    if (so.status === "dibatalkan") return { ok: false, error: `SO ${so.id} sudah BATAL — tidak bisa diretur` };
    originItems = await db.select().from(schema.salesOrderItems).where(eq(schema.salesOrderItems.salesOrderId, so.id));
    customerId = so.customerId;
    salesOrderId = so.id;
    const invs = await db.select().from(schema.receivables);
    const inv = invs.find((r) => r.salesOrderId === so.id && r.status !== "dibatalkan");
    invoiceId = inv?.id ?? "";
    originTotal = inv?.amount ?? so.total;
    originLabel = so.id;
  } else {
    return { ok: false, error: "Pilih Sales Order atau struk POS asal retur" };
  }

  const already = await returnedQtySales({ salesOrderId: salesOrderId || undefined, posSaleId: posSaleId || undefined });
  const clean: { productId: string; qty: number; price: number; condition: "baik" | "rusak" }[] = [];
  for (const it of input.items) {
    if (it.qty <= 0) continue;
    const origin = originItems.find((o) => o.productId === it.productId);
    if (!origin) return { ok: false, error: `Produk ${it.productId} tidak ada di ${originLabel}` };
    const used = already.get(it.productId) ?? 0;
    if (used + it.qty > origin.qty) {
      return { ok: false, error: `Retur ${it.productId} melebihi asal: sudah diretur ${used}, diminta ${it.qty}, asal ${origin.qty} — ditolak` };
    }
    // Snapshot harga dokumen asal.
    clean.push({ productId: it.productId, qty: it.qty, price: origin.price, condition: it.condition ?? "baik" });
  }
  if (clean.length === 0) return { ok: false, error: "Isi dulu jumlah barang yang diretur (minimal 1)" };

  // Perkiraan refund gross proporsional total asal (termasuk porsi PPN);
  // angka final dihitung ulang mesin pembalikan saat eksekusi.
  const originSubtotal = originItems.reduce((s, i) => s + i.price * i.qty, 0);
  const itemsValue = clean.reduce((s, i) => s + i.qty * i.price, 0);
  const refundTotal = originSubtotal > 0 ? Math.round((originTotal * itemsValue) / originSubtotal) : itemsValue;

  const rows = await db.select({ id: schema.salesReturns.id }).from(schema.salesReturns);
  const id = await nextDocId("RTJ", rows.map((r) => r.id));
  const actor = await currentActor();
  await db.insert(schema.salesReturns).values({
    id,
    companyId: 1,
    salesOrderId,
    posSaleId,
    invoiceId,
    customerId,
    status: "menunggu",
    reason: input.reason.trim(),
    refundTotal,
    refundMethod: posSaleId ? "tunai" : input.refundMethod,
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
    detail: `${originLabel} — ${customerId} — ${input.reason.trim()} — refund ±${refundTotal.toLocaleString("id-ID")}. Eksekusi membalik stok, HPP, jurnal, piutang/kas, PPN, poin/voucher satu rantai.`,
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
  if (!input.reason?.trim()) return { ok: false, error: "Alasan retur wajib diisi" };
  const pos = await db.select().from(schema.purchaseOrders).where(eq(schema.purchaseOrders.id, input.purchaseOrderId));
  if (pos.length === 0) return { ok: false, error: `Purchase Order ${input.purchaseOrderId} tidak ditemukan` };
  const po = pos[0];
  if (po.status === "dibatalkan") return { ok: false, error: `PO ${po.id} sudah BATAL — tidak bisa diretur` };
  const poItems = await db.select().from(schema.purchaseOrderItems).where(eq(schema.purchaseOrderItems.purchaseOrderId, po.id));

  // Batas kumulatif termasuk retur menunggu/selesai sebelumnya.
  const rets = await db.select().from(schema.purchaseReturns);
  const priorIds = new Set(rets
    .filter((r) => r.purchaseOrderId === po.id && (r.status === "selesai" || r.status === "menunggu"))
    .map((r) => r.id));
  const priorItems = await db.select().from(schema.purchaseReturnItems);
  const already = new Map<string, number>();
  for (const it of priorItems) if (priorIds.has(it.returnId)) already.set(it.productId, (already.get(it.productId) ?? 0) + it.qty);

  const clean: { productId: string; qty: number; price: number }[] = [];
  for (const it of input.items) {
    if (it.qty <= 0) continue;
    const origin = poItems.find((o) => o.productId === it.productId);
    if (!origin) return { ok: false, error: `Produk ${it.productId} tidak ada di PO ${po.id}` };
    const used = already.get(it.productId) ?? 0;
    if (used + it.qty > origin.qty) {
      return { ok: false, error: `Retur ${it.productId} melebihi asal: sudah diretur ${used}, diminta ${it.qty}, asal ${origin.qty} — ditolak` };
    }
    clean.push({ productId: it.productId, qty: it.qty, price: origin.price });
  }
  if (clean.length === 0) return { ok: false, error: "Isi dulu jumlah barang yang diretur (minimal 1)" };
  const dpp = clean.reduce((s, i) => s + i.qty * i.price, 0);
  const rows = await db.select({ id: schema.purchaseReturns.id }).from(schema.purchaseReturns);
  const id = await nextDocId("RTB", rows.map((r) => r.id));
  const actor = await currentActor();
  await db.insert(schema.purchaseReturns).values({
    id,
    companyId: 1,
    purchaseOrderId: po.id,
    supplierId: po.supplierId,
    status: "menunggu",
    reason: input.reason.trim(),
    total: dpp,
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
    detail: `${po.id} — ${po.supplierId} — ${input.reason.trim()} — nilai DPP ${dpp.toLocaleString("id-ID")} (+PPN Masukan dibalik). Eksekusi membalik stok, hutang/kas, PPN satu rantai.`,
    amount: dpp,
    payload: { returnId: id, kind: "purchase" },
    requestedBy: actor,
  });
  revalidatePath("/produksi/retur-pembelian");
  return { ok: true, id };
}
