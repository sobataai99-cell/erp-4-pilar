import { eq } from "drizzle-orm";
import { db } from "@/db";
import * as schema from "@/db/schema";

/**
 * Pengaturan perusahaan (kunci-nilai, company_id = 1).
 * Bila database belum ada / kunci belum diisi, dipakai nilai default.
 */

export const SETTING_DEFAULTS: Record<string, string> = {
  /** Perusahaan PKP (kena PPn) atau bukan. */
  pkp: "true",
  /** Ambang diskon quotation yang butuh approval (persen). */
  approval_discount_pct: "10",
  /** Ambang PO yang butuh approval (rupiah). */
  approval_po_amount: "10000000",
  /** Ambang PO yang butuh approval level 2 (rupiah). */
  approval_po_amount_l2: "50000000",
  /** Ambang refund retur yang butuh approval level 2 (rupiah). */
  approval_retur_amount_l2: "5000000",
  /** Ambang pembalikan transaksi (void/batal/koreksi) yang wajib approval (rupiah). */
  approval_pembalikan_amount: "1000000",
  /** Awalan nomor faktur pajak, mis. 010.000 */
  tax_invoice_prefix: "010.000",
  /** 2 digit tahun untuk nomor faktur pajak, mis. 26 */
  tax_invoice_year: "26",
  /** Nomor urut faktur pajak terakhir (8 digit). */
  tax_invoice_seq: "0",
  /** Gambar QRIS statis toko (data URL, diunggah sekali di pengaturan). */
  qris_image: "",
  /** Nama rekening kas untuk penjualan tunai POS. */
  pos_cash_account: "Kas",
  /** Nama rekening bank untuk transfer / QRIS / EDC POS. */
  pos_bank_account: "Bank BCA",
};

export async function getSetting(key: string): Promise<string> {
  const fallback = SETTING_DEFAULTS[key] ?? "";
  if (!db) return fallback;
  try {
    const rows = await db.select().from(schema.companySettings).where(eq(schema.companySettings.key, key));
    if (rows.length > 0) return rows[0].value;
  } catch { /* fallback */ }
  return fallback;
}

export async function getSettings(): Promise<Record<string, string>> {
  const out: Record<string, string> = { ...SETTING_DEFAULTS };
  if (!db) return out;
  try {
    const rows = await db.select().from(schema.companySettings);
    for (const r of rows) out[r.key] = r.value;
  } catch { /* fallback */ }
  return out;
}

export async function setSetting(key: string, value: string): Promise<void> {
  if (!db) return;
  const rows = await db.select().from(schema.companySettings).where(eq(schema.companySettings.key, key));
  if (rows.length > 0) {
    await db.update(schema.companySettings).set({ value, updatedAt: new Date() }).where(eq(schema.companySettings.id, rows[0].id));
  } else {
    await db.insert(schema.companySettings).values({ companyId: 1, key, value });
  }
}

export async function isPkp(): Promise<boolean> {
  return (await getSetting("pkp")) === "true";
}
