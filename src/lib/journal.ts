import { eq } from "drizzle-orm";
import { db } from "@/db";
import * as schema from "@/db/schema";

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

/** Ubah stok + catat kartu stok (stock_moves) dalam satu langkah. */
export async function adjustStock(
  productId: string,
  delta: number, // positif = masuk, negatif = keluar
  refType: string,
  refId: string,
  note: string,
): Promise<{ ok: boolean; error?: string }> {
  if (!db) return { ok: false, error: "Database belum terhubung" };
  const items = await db.select().from(schema.stockItems);
  const item = items.find((i) => i.productId === productId);
  const now = new Date();
  if (item) {
    const next = item.qty + delta;
    if (next < 0) return { ok: false, error: `Stok ${productId} tidak cukup (tersedia ${item.qty})` };
    await db
      .update(schema.stockItems)
      .set({ qty: next, updatedAt: now })
      .where(eq(schema.stockItems.id, item.id));
  } else {
    if (delta < 0) return { ok: false, error: `Stok ${productId} tidak ditemukan` };
    await db.insert(schema.stockItems).values({
      companyId: 1,
      productId,
      warehouse: "Gudang Utama",
      qty: delta,
      updatedAt: now,
    });
  }
  await db.insert(schema.stockMoves).values({
    companyId: 1,
    productId,
    type: delta >= 0 ? "masuk" : "keluar",
    qty: Math.abs(delta),
    refType,
    refId,
    note,
  });
  return { ok: true };
}
