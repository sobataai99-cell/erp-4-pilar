import { eq } from "drizzle-orm";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { buildReversalPlan, executeReversalPlan } from "./reversal";
import type { ApprovalRow } from "./approvals";

/**
 * Executor retur — sejak Standar Pembalikan Transaksi (2026-12-29)
 * seluruh rantai retur dijalankan mesin pembalikan (lib/reversal.ts)
 * dalam satu batch atomik: stok + HPP/persediaan, jurnal, piutang/hutang
 * + refund kas akun asal, PPN + faktur pajak, poin/voucher/member,
 * batas kumulatif, snapshot harga asal, audit log, dokumen REV-xxx.
 * Dipanggil actions-auth saat approval retur disetujui.
 */

export type ReturnResult = { ok: boolean; error?: string };

export async function executeSalesReturn(returnId: string, actor: string): Promise<ReturnResult> {
  const rows = db ? await db.select().from(schema.salesReturns).where(eq(schema.salesReturns.id, returnId)) : [];
  const req = { kind: "retur_jual" as const, refId: returnId, reason: rows[0]?.reason || `Retur penjualan ${returnId}`, actor };
  const plan = await buildReversalPlan(req);
  if (!plan.ok) return { ok: false, error: plan.error };
  const r = await executeReversalPlan(plan, req);
  return r.ok ? { ok: true } : { ok: false, error: r.error };
}

export async function executePurchaseReturn(returnId: string, actor: string): Promise<ReturnResult> {
  const rows = db ? await db.select().from(schema.purchaseReturns).where(eq(schema.purchaseReturns.id, returnId)) : [];
  const req = { kind: "retur_beli" as const, refId: returnId, reason: rows[0]?.reason || `Retur pembelian ${returnId}`, actor };
  const plan = await buildReversalPlan(req);
  if (!plan.ok) return { ok: false, error: plan.error };
  const r = await executeReversalPlan(plan, req);
  return r.ok ? { ok: true } : { ok: false, error: r.error };
}

/** Dispatcher approval retur: payload {returnId, kind}. */
export async function executeApprovedReturn(approval: ApprovalRow): Promise<ReturnResult> {
  const payload = (approval.payload ?? {}) as { returnId?: string; kind?: string };
  const returnId = typeof payload.returnId === "string" && payload.returnId ? payload.returnId : approval.refId;
  const actor = approval.decidedBy || "Sistem";
  if (payload.kind === "purchase") return executePurchaseReturn(returnId, actor);
  return executeSalesReturn(returnId, actor);
}

export const executeReturn = executeApprovedReturn;
