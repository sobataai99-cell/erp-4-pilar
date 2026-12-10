"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { currentActor } from "@/lib/auth";
import { canManage } from "@/lib/rbac";

// ── Server Actions Target New / Eksisting (Distribusi Target Omzet) ─────
// Pembagian target bulanan menjadi Target New (pelanggan baru) + Target
// Eksisting (pelanggan lama). Diisi di halaman Target & Laporan Penjualan.

function num(v: FormDataEntryValue | null, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? Math.floor(n) : fallback;
}

async function logAudit(actor: string, action: string, note: string) {
  if (!db) return;
  try {
    await db.insert(schema.auditLogs).values({ companyId: 1, actor, action, note });
  } catch { /* audit tidak boleh menggagalkan aksi utama */ }
}

/**
 * Simpan pembagian target satu baris target. Aturan: New + Eksisting harus
 * sama dengan Total (bila salah satu diisi). Isi 0 + 0 = belum dipecah.
 * Hanya role yang boleh mengelola modul "Target & Laporan Penjualan".
 */
export async function updateTargetSplit(formData: FormData): Promise<{ ok: boolean; message: string }> {
  if (!db) return { ok: false, message: "Database belum terhubung" };
  if (!(await canManage("Target & Laporan Penjualan"))) {
    return { ok: false, message: "Role Anda tidak boleh mengubah target" };
  }
  const id = num(formData.get("id"));
  const targetNew = Math.max(0, num(formData.get("targetNew")));
  const targetExisting = Math.max(0, num(formData.get("targetExisting")));
  const rows = await db.select().from(schema.salesTargets).where(eq(schema.salesTargets.id, id));
  if (rows.length === 0) return { ok: false, message: "Target tidak ditemukan" };
  const row = rows[0];
  if (targetNew + targetExisting > 0 && targetNew + targetExisting !== row.target) {
    return {
      ok: false,
      message: `Target New (${targetNew.toLocaleString("id-ID")}) + Target Eksisting (${targetExisting.toLocaleString("id-ID")}) harus sama dengan Total (${row.target.toLocaleString("id-ID")})`,
    };
  }
  await db
    .update(schema.salesTargets)
    .set({ targetNew, targetExisting })
    .where(eq(schema.salesTargets.id, id));
  await logAudit(
    await currentActor(),
    "Pembagian target diubah",
    `Target ${row.period} (${row.ownerName || "-"}): New Rp${targetNew.toLocaleString("id-ID")} + Eksisting Rp${targetExisting.toLocaleString("id-ID")} dari total Rp${row.target.toLocaleString("id-ID")}.`,
  );
  revalidatePath("/marketing/targets");
  revalidatePath("/marketing/tujuh-jurus");
  revalidatePath("/");
  return { ok: true, message: "Pembagian target tersimpan" };
}
