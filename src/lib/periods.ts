import { eq } from "drizzle-orm";
import { db } from "@/db";
import * as schema from "@/db/schema";

/**
 * Periode & Tutup Buku (cut-off MANUAL, konsep target omzet 2026-12-15).
 *
 * Bulan tetap terbuka sampai ditutup manual di Finansial → Tutup Buku
 * (jaga-jaga admin tidak real-time — TIDAK ada kunci otomatis). Bulan
 * terkunci menolak di server transaksi/jurnal bertanggal bulan itu.
 * Yang boleh menutup: Owner dan Finance & Akuntansi. Membuka kembali:
 * hanya Owner, wajib alasan. Keduanya tercatat di audit log.
 */

export const MONTHS_ID = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

/** "2026-12" → "Desember 2026". */
export function periodLabel(period: string): string {
  const [y, m] = period.split("-");
  const idx = Number(m) - 1;
  return MONTHS_ID[idx] ? `${MONTHS_ID[idx]} ${y}` : period;
}

/** Periode "YYYY-MM" dari tanggal "YYYY-MM-DD" ("" bila tidak valid). */
export function periodOf(dateStr: string): string {
  const m = (dateStr || "").match(/^(\d{4})-(\d{2})-\d{2}/);
  return m ? `${m[1]}-${m[2]}` : "";
}

export function isValidPeriod(period: string): boolean {
  const m = (period || "").match(/^(\d{4})-(\d{2})$/);
  if (!m) return false;
  const month = Number(m[2]);
  return month >= 1 && month <= 12;
}

/** Geser periode sebanyak n bulan (boleh negatif). */
export function addMonths(period: string, n: number): string {
  const [y, m] = period.split("-").map(Number);
  const total = y * 12 + (m - 1) + n;
  const yy = Math.floor(total / 12);
  const mm = (total % 12) + 1;
  return `${yy}-${String(mm).padStart(2, "0")}`;
}

/** 12 periode satu tahun kalender, Januari–Desember. */
export function yearPeriods(year: number): string[] {
  return Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, "0")}`);
}

export type PeriodStatus = "terbuka" | "terkunci";

export interface PeriodClosingRow {
  period: string;
  status: PeriodStatus;
  closedBy: string;
  closedAt: string;
  reopenedBy: string;
  reopenedAt: string;
  reopenReason: string;
}

/** Semua baris status periode yang pernah ditutup/dibuka kembali. */
export async function loadPeriodClosings(): Promise<PeriodClosingRow[]> {
  if (!db) return [];
  try {
    const rows = await db.select().from(schema.periodClosings);
    return rows.map((r) => ({
      period: r.period,
      status: r.status as PeriodStatus,
      closedBy: r.closedBy,
      closedAt: r.closedAt ? r.closedAt.toISOString() : "",
      reopenedBy: r.reopenedBy,
      reopenedAt: r.reopenedAt ? r.reopenedAt.toISOString() : "",
      reopenReason: r.reopenReason,
    }));
  } catch {
    return [];
  }
}

/** Bulan ini terkunci? (Tidak ada baris = terbuka.) */
export async function isPeriodLocked(period: string): Promise<boolean> {
  if (!db || !isValidPeriod(period)) return false;
  try {
    const rows = await db.select().from(schema.periodClosings).where(eq(schema.periodClosings.period, period));
    return rows.some((r) => r.status === "terkunci");
  } catch {
    return false;
  }
}

/**
 * Pesan penolakan bila tanggal jatuh di bulan terkunci, null bila boleh.
 * Dipakai semua jalur transaksi/jurnal sebagai pagar server.
 */
export async function lockedPeriodError(dateStr: string): Promise<string | null> {
  const period = periodOf(dateStr);
  if (!period) return null;
  if (await isPeriodLocked(period)) {
    return `Periode ${periodLabel(period)} sudah ditutup (terkunci) — transaksi bertanggal bulan itu ditolak. Buka kembali hanya bisa oleh Owner di Finansial → Tutup Buku.`;
  }
  return null;
}

async function logAudit(actor: string, action: string, note: string) {
  if (!db) return;
  try {
    await db.insert(schema.auditLogs).values({ companyId: 1, actor, action, note });
  } catch {
    /* audit tidak boleh menggagalkan aksi utama */
  }
}

export type PeriodActionResult = { ok: boolean; message: string };

/**
 * Tutup satu bulan. Hanya Owner / Finance & Akuntansi.
 * `finalNote` = angka final bulan itu (target vs realisasi) untuk audit log.
 */
export async function closePeriod(input: {
  period: string;
  actor: string;
  role: string;
  finalNote?: string;
}): Promise<PeriodActionResult> {
  if (!db) return { ok: false, message: "Database belum terhubung" };
  if (!isValidPeriod(input.period)) return { ok: false, message: "Periode tidak valid" };
  if (input.role !== "Owner" && input.role !== "Finance & Akuntansi") {
    return { ok: false, message: "Hanya Owner dan Finance yang boleh menutup bulan" };
  }
  const rows = await db.select().from(schema.periodClosings).where(eq(schema.periodClosings.period, input.period));
  const existing = rows[0];
  if (existing && existing.status === "terkunci") {
    return { ok: false, message: `Periode ${periodLabel(input.period)} sudah terkunci` };
  }
  const now = new Date();
  if (existing) {
    await db
      .update(schema.periodClosings)
      .set({ status: "terkunci", closedBy: input.actor, closedAt: now, updatedAt: now })
      .where(eq(schema.periodClosings.id, existing.id));
  } else {
    await db.insert(schema.periodClosings).values({
      companyId: 1,
      period: input.period,
      status: "terkunci",
      closedBy: input.actor,
      closedAt: now,
      updatedAt: now,
    });
  }
  await logAudit(
    input.actor,
    `Periode ${input.period} ditutup`,
    `Bulan ${periodLabel(input.period)} dikunci (cut-off manual).${input.finalNote ? ` Angka final: ${input.finalNote}` : ""}`,
  );
  return { ok: true, message: `Periode ${periodLabel(input.period)} ditutup dan terkunci` };
}

/** Buka kembali bulan terkunci. Hanya Owner, wajib alasan. */
export async function reopenPeriod(input: {
  period: string;
  actor: string;
  role: string;
  reason: string;
}): Promise<PeriodActionResult> {
  if (!db) return { ok: false, message: "Database belum terhubung" };
  if (!isValidPeriod(input.period)) return { ok: false, message: "Periode tidak valid" };
  if (input.role !== "Owner") {
    return { ok: false, message: "Membuka kembali bulan terkunci hanya boleh oleh Owner" };
  }
  const reason = (input.reason || "").trim();
  if (!reason) return { ok: false, message: "Alasan buka kembali wajib diisi" };
  const rows = await db.select().from(schema.periodClosings).where(eq(schema.periodClosings.period, input.period));
  const existing = rows[0];
  if (!existing || existing.status !== "terkunci") {
    return { ok: false, message: `Periode ${periodLabel(input.period)} tidak sedang terkunci` };
  }
  const now = new Date();
  await db
    .update(schema.periodClosings)
    .set({ status: "terbuka", reopenedBy: input.actor, reopenedAt: now, reopenReason: reason, updatedAt: now })
    .where(eq(schema.periodClosings.id, existing.id));
  await logAudit(
    input.actor,
    `Periode ${input.period} dibuka kembali`,
    `Bulan ${periodLabel(input.period)} dibuka kembali oleh Owner. Alasan: ${reason}`,
  );
  return { ok: true, message: `Periode ${periodLabel(input.period)} dibuka kembali` };
}
