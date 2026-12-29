"use server";

import { revalidatePath } from "next/cache";
import { currentActor, getSessionUser } from "@/lib/auth";
import { requestReversal, buildReversalPlan, type ReversalKind } from "@/lib/reversal";

/**
 * Server Action pembalikan transaksi (void/batal/koreksi/lead dibuka).
 * Alasan wajib; nilai besar masuk approval pola ERP; eksekusi atomik
 * lewat mesin lib/reversal.ts. Anti dobel klik dijaga tombol di layar
 * + cek dokumen pembalik yang sama di server.
 */

const KINDS: ReversalKind[] = [
  "void_faktur_jual", "void_faktur_beli", "void_pos",
  "batal_bayar_piutang", "batal_bayar_hutang", "batal_payroll",
  "batal_so", "batal_po", "koreksi_beban", "koreksi_biaya_marketing", "lead_dibuka",
];

export type ReversalActionResult = {
  ok: boolean;
  error?: string;
  message?: string;
  revId?: string;
  pendingApproval?: boolean;
  summary?: string[];
};

export async function requestReversalAction(input: {
  kind: string;
  refId: string;
  reason: string;
  payload?: Record<string, unknown>;
}): Promise<ReversalActionResult> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "Anda belum masuk." };
  if (!KINDS.includes(input.kind as ReversalKind)) return { ok: false, error: "Jenis pembalikan tidak dikenal." };
  if (!input.reason?.trim()) return { ok: false, error: "Alasan wajib diisi." };
  const actor = await currentActor();
  const r = await requestReversal({
    kind: input.kind as ReversalKind,
    refId: input.refId,
    reason: input.reason.trim(),
    actor,
    payload: input.payload ?? {},
  });
  if (!r.ok) return { ok: false, error: r.error ?? "Pembalikan gagal." };
  for (const p of [
    "/marketing/sales-orders", "/marketing/pos", "/marketing/leads", "/marketing/campaigns",
    "/marketing/retur", "/produksi/suppliers", "/produksi/retur-pembelian", "/produksi/stock",
    "/finansial/receivables", "/finansial/payables", "/finansial/cash", "/finansial/journals",
    "/finansial/reports", "/hr/payroll", "/pengaturan/approval", "/pengaturan/audit-log", "/",
  ]) {
    try { revalidatePath(p); } catch { /* abaikan */ }
  }
  return {
    ok: true,
    revId: r.revId,
    pendingApproval: r.pendingApproval,
    summary: r.summary,
    message: r.pendingApproval
      ? `Dokumen pembalik ${r.revId} menunggu persetujuan Manajer/Direktur (nilai besar). Belum ada angka yang berubah.`
      : `Berhasil dibalik — dokumen pembalik ${r.revId}. History asal tetap terbaca berlabel BATAL/RETUR.`,
  };
}

/** Pratinjau ringkasan rantai yang akan berbalik (pop-up konfirmasi). */
export async function previewReversalAction(input: {
  kind: string;
  refId: string;
  payload?: Record<string, unknown>;
}): Promise<{ ok: boolean; error?: string; amount?: number; summary?: string[] }> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "Anda belum masuk." };
  if (!KINDS.includes(input.kind as ReversalKind)) return { ok: false, error: "Jenis pembalikan tidak dikenal." };
  const plan = await buildReversalPlan({
    kind: input.kind as ReversalKind,
    refId: input.refId,
    reason: "pratinjau",
    actor: await currentActor(),
    payload: input.payload ?? {},
  });
  if (!plan.ok) return { ok: false, error: plan.error };
  return { ok: true, amount: plan.amount, summary: plan.summary };
}
