import { eq } from "drizzle-orm";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { lockedPeriodError } from "./periods";

/**
 * Pembukuan jurnal double-entry.
 * Aturan kaidah: tiap jurnal HARUS seimbang (total debit = total kredit).
 * Fungsi ini menolak jurnal yang tidak seimbang sebelum apa pun ditulis.
 */
export type JournalLineInput = {
  accountCode: string;
  debit?: number;
  kredit?: number;
};

export async function postJournal(input: {
  id: string;
  date: string;
  sourceType: string;
  sourceId: string;
  description: string;
  lines: JournalLineInput[];
}): Promise<{ ok: boolean; error?: string }> {
  if (!db) return { ok: false, error: "Database belum terhubung" };
  // Tutup buku: jurnal bertanggal bulan terkunci ditolak (cut-off manual).
  const lockError = await lockedPeriodError(input.date);
  if (lockError) return { ok: false, error: lockError };
  const debit = input.lines.reduce((s, l) => s + (l.debit ?? 0), 0);
  const kredit = input.lines.reduce((s, l) => s + (l.kredit ?? 0), 0);
  if (debit <= 0 || debit !== kredit) {
    return { ok: false, error: `Jurnal tidak seimbang: debit ${debit} ≠ kredit ${kredit}` };
  }
  const accounts = await db.select().from(schema.chartOfAccounts);
  const byCode = new Map(accounts.map((a) => [a.code, a.id]));
  for (const l of input.lines) {
    if (!byCode.has(l.accountCode)) return { ok: false, error: `Akun ${l.accountCode} tidak ditemukan di COA` };
  }
  await db
    .insert(schema.journalEntries)
    .values({
      id: input.id,
      companyId: 1,
      date: input.date,
      sourceType: input.sourceType,
      sourceId: input.sourceId,
      description: input.description,
      status: "posted",
    })
    .onConflictDoNothing();
  for (const l of input.lines) {
    await db.insert(schema.journalLines).values({
      entryId: input.id,
      accountId: byCode.get(l.accountCode)!,
      debit: l.debit ?? 0,
      kredit: l.kredit ?? 0,
    });
  }
  return { ok: true };
}

/** Nomor jurnal berikutnya: JE-015, JE-016, ... */
export async function nextJournalId(): Promise<string> {
  if (!db) return "JE-???";
  const rows = await db.select({ id: schema.journalEntries.id }).from(schema.journalEntries);
  let max = 0;
  for (const r of rows) {
    const n = Number(r.id.replace("JE-", ""));
    if (Number.isFinite(n) && n > max) max = n;
  }
  return `JE-${String(max + 1).padStart(3, "0")}`;
}

/** Nomor dokumen berikutnya untuk sebuah awalan (SO, WO, PO, DO, Q, INV, AP). */
export async function nextDocId(
  prefix: string,
  ids: string[],
): Promise<string> {
  let max = 0;
  for (const id of ids) {
    const n = Number(id.replace(`${prefix}-`, ""));
    if (Number.isFinite(n) && n > max) max = n;
  }
  return `${prefix}-${String(max + 1).padStart(3, "0")}`;
}

/**
 * Ubah stok + catat kartu stok (stock_moves) dalam satu langkah.
 * Tahap 2: stok berbasis batch + FEFO — stok keluar mengambil batch yang
 * paling dekat kadaluarsanya; stok masuk menambah batch (baru atau yang
 * sama nomor & kadaluarsanya). Penilaian rata-rata tertimbang (2026-12-30):
 * masuk menghitung ulang rata-rata, keluar memakai rata-rata terbaru;
 * nilai snapshot mutasi dikembalikan agar jurnal memakai angka yang sama.
 * Tanda tangan lama tetap jalan: adjustStock(productId, delta, refType, refId, note).
 */
export async function adjustStock(
  productId: string,
  delta: number, // positif = masuk, negatif = keluar
  refType: string,
  refId: string,
  note: string,
  opts?: {
    warehouse?: string;
    batchNo?: string;
    expiryDate?: string;
    /** Harga masuk per unit (pembelian) / snapshot keluar per unit. */
    costPrice?: number;
    /** Nilai masuk total (hasil produksi/retur) / snapshot keluar total. */
    totalCost?: number;
    /** Keluar: "rata-rata" (bawaan, HPP) atau "snapshot" (retur pembelian). */
    valuation?: "rata-rata" | "snapshot";
  },
): Promise<{
  ok: boolean;
  error?: string;
  unitCost?: number;
  totalCost?: number;
  avgCostPrice?: number;
  inventoryValue?: number;
  difference?: number;
}> {
  if (!db) return { ok: false, error: "Database belum terhubung" };
  const { receiveStock, issueStockFEFO } = await import("./inventory");
  const warehouse = opts?.warehouse ?? "Gudang Utama";
  if (delta > 0) {
    const r = await receiveStock({
      productId,
      qty: delta,
      warehouse,
      batchNo: opts?.batchNo,
      expiryDate: opts?.expiryDate,
      costPrice: opts?.costPrice,
      totalCost: opts?.totalCost,
      refType,
      refId,
      note,
    });
    return r.ok
      ? { ok: true, unitCost: r.unitCost, totalCost: r.totalCost, avgCostPrice: r.avgCostPrice, inventoryValue: r.inventoryValue }
      : { ok: false, error: r.error };
  }
  if (delta < 0) {
    const r = await issueStockFEFO({
      productId,
      qty: -delta,
      warehouse,
      valuation: opts?.valuation,
      totalCost: opts?.totalCost,
      unitCost: opts?.costPrice,
      refType,
      refId,
      note,
    });
    return r.ok
      ? { ok: true, unitCost: r.unitCost, totalCost: r.totalCost, avgCostPrice: r.avgCostPrice, inventoryValue: r.inventoryValue, difference: r.difference }
      : { ok: false, error: r.error };
  }
  return { ok: true, unitCost: 0, totalCost: 0 };
}
