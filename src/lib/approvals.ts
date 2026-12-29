import { eq } from "drizzle-orm";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { getSetting } from "./settings";
import type { SessionUser } from "./auth";

/**
 * Approval multi-level (Tahap 2, Paket 1).
 * Level 1 = Manajer, Level 2 = Direktur / Owner.
 * Alur yang butuh approval: diskon quotation di atas ambang, PO di atas
 * ambang, jual di bawah HPP, retur, dan penyesuaian stok.
 * Eksekusi setelah disetujui ditangani pemanggil (actions-auth.ts):
 * retur & penyesuaian stok dieksekusi saat approve; diskon/PO/HPP
 * hanya menjadi "izin" yang dicek alur asalnya.
 */

export type ApprovalType = "diskon_quotation" | "po_besar" | "jual_dibawah_hpp" | "retur" | "penyesuaian_stok" | "pembalikan";

export type ApprovalRow = {
  id: number;
  type: string;
  refType: string;
  refId: string;
  title: string;
  detail: string;
  amount: number;
  payload: Record<string, unknown>;
  requestedBy: string;
  status: "menunggu" | "disetujui" | "ditolak";
  levelRequired: number;
  levelApproved: number;
  decidedBy: string;
  createdAt: Date;
};

/** Level yang dibutuhkan untuk satu jenis approval & nominal. */
export async function levelRequiredFor(type: ApprovalType, amount: number): Promise<number> {
  if (type === "po_besar") {
    const l2 = Number((await getSetting("approval_po_amount_l2")) || "50000000");
    return amount >= l2 ? 2 : 1;
  }
  if (type === "retur" || type === "pembalikan") {
    const l2 = Number((await getSetting("approval_retur_amount_l2")) || "5000000");
    return amount >= l2 ? 2 : 1;
  }
  return 1;
}

/** Role apa saja boleh menyetujui level ini? */
export function canApproveLevel(role: string, level: number): boolean {
  if (level <= 1) return role === "Manajer" || role === "Direktur" || role === "Owner";
  return role === "Direktur" || role === "Owner";
}

/** Buat permintaan approval baru (idempotent per ref bila masih menunggu). */
export async function requestApproval(input: {
  type: ApprovalType;
  refType: string;
  refId: string;
  title: string;
  detail: string;
  amount: number;
  payload?: Record<string, unknown>;
  requestedBy: string;
}): Promise<number | null> {
  if (!db) return null;
  const levelRequired = await levelRequiredFor(input.type, input.amount);
  const existing = await db.select().from(schema.approvals);
  const pending = existing.find((a) => a.type === input.type && a.refId === input.refId && a.status === "menunggu");
  if (pending) return pending.id;
  const rows = await db
    .insert(schema.approvals)
    .values({
      companyId: 1,
      type: input.type,
      refType: input.refType,
      refId: input.refId,
      title: input.title,
      detail: input.detail,
      amount: input.amount,
      payload: input.payload ?? {},
      requestedBy: input.requestedBy,
      status: "menunggu",
      levelRequired,
      levelApproved: 0,
    })
    .returning({ id: schema.approvals.id });
  return rows[0]?.id ?? null;
}

/** Apakah sudah ada approval "disetujui" untuk ref ini? */
export async function hasApproved(type: ApprovalType, refId: string): Promise<boolean> {
  if (!db) return false;
  const rows = await db.select().from(schema.approvals);
  return rows.some((a) => a.type === type && a.refId === refId && a.status === "disetujui");
}

/** Apakah masih ada approval "menunggu" untuk ref ini? */
export async function hasPending(type: ApprovalType, refId: string): Promise<boolean> {
  if (!db) return false;
  const rows = await db.select().from(schema.approvals);
  return rows.some((a) => a.type === type && a.refId === refId && a.status === "menunggu");
}

/**
 * Putuskan approval. Kembalikan approval sesudah diputuskan.
 * Bila level yang dibutuhkan 2 dan yang menyetujui baru level 1,
 * status tetap "menunggu" (levelApproved naik ke 1).
 */
export async function decideApproval(
  approvalId: number,
  decision: "disetujui" | "ditolak",
  user: SessionUser,
): Promise<ApprovalRow | null> {
  if (!db) return null;
  const rows = await db.select().from(schema.approvals).where(eq(schema.approvals.id, approvalId));
  if (rows.length === 0) return null;
  const a = rows[0];
  if (a.status !== "menunggu") return null;
  const nextLevel = a.levelRequired >= 2 && a.levelApproved < 1 ? 1 : a.levelRequired;
  if (!canApproveLevel(user.role, nextLevel)) return null;
  if (decision === "ditolak") {
    await db
      .update(schema.approvals)
      .set({ status: "ditolak", decidedBy: user.name, decidedAt: new Date() })
      .where(eq(schema.approvals.id, approvalId));
    return { ...(a as unknown as ApprovalRow), status: "ditolak", decidedBy: user.name };
  }
  const levelApproved = Math.max(a.levelApproved, nextLevel);
  const done = levelApproved >= a.levelRequired;
  await db
    .update(schema.approvals)
    .set({
      levelApproved,
      status: done ? "disetujui" : "menunggu",
      decidedBy: user.name,
      decidedAt: new Date(),
    })
    .where(eq(schema.approvals.id, approvalId));
  return {
    ...(a as unknown as ApprovalRow),
    status: done ? "disetujui" : "menunggu",
    levelApproved,
    decidedBy: user.name,
  };
}

/** Daftar approval (terbaru dulu), dengan filter status. */
export async function listApprovals(status?: string): Promise<ApprovalRow[]> {
  if (!db) return [];
  const rows = await db.select().from(schema.approvals);
  const list = rows
    .filter((a) => !status || a.status === status)
    .sort((a, b) => b.id - a.id)
    .map((a) => ({
      id: a.id,
      type: a.type,
      refType: a.refType,
      refId: a.refId,
      title: a.title,
      detail: a.detail,
      amount: a.amount,
      payload: (a.payload ?? {}) as Record<string, unknown>,
      requestedBy: a.requestedBy,
      status: a.status as ApprovalRow["status"],
      levelRequired: a.levelRequired,
      levelApproved: a.levelApproved,
      decidedBy: a.decidedBy,
      createdAt: a.createdAt,
    }));
  return list;
}

/** Jumlah approval menunggu yang bisa diputuskan role ini. */
export async function pendingCountFor(role: string): Promise<number> {
  const list = await listApprovals("menunggu");
  return list.filter((a) => {
    const nextLevel = a.levelRequired >= 2 && a.levelApproved < 1 ? 1 : a.levelRequired;
    return canApproveLevel(role, nextLevel);
  }).length;
}
