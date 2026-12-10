import { db } from "@/db";
import * as schema from "@/db/schema";
import { getSetting, setSetting, isPkp } from "./settings";

/**
 * Pajak (Tahap 2, Paket 3).
 * PPn 11% dari DPP kena pajak. Harga jual dianggap BELUM termasuk PPn
 * (PPn ditambahkan di atas DPP) — ini default yang dipakai di Quotation,
 * Sales Order, faktur, dan POS.
 * Nomor faktur pajak Indonesia: 010.000-26.XXXXXXXX (8 digit urut).
 */

export const PPN_RATE = 0.11;

export type TaxClass = "kena_ppn" | "non_ppn" | "bebas_ppn";

/** Hitung DPP + PPn dari daftar item (harga satuan × jumlah, sebelum diskon). */
export function calcPpn(
  items: { price: number; qty: number; taxClass: TaxClass }[],
  discountAmount: number,
  pkp: boolean,
): { dpp: number; ppn: number; taxableDpp: number } {
  const subtotal = items.reduce((s, i) => s + i.price * i.qty, 0);
  const dpp = Math.max(0, subtotal - discountAmount);
  if (!pkp || dpp === 0) return { dpp, ppn: 0, taxableDpp: 0 };
  // Diskon dibagi proporsional ke item kena pajak.
  const taxableSubtotal = items.filter((i) => i.taxClass === "kena_ppn").reduce((s, i) => s + i.price * i.qty, 0);
  const taxableDpp = subtotal > 0 ? Math.round((dpp * taxableSubtotal) / subtotal) : 0;
  return { dpp, ppn: Math.round(taxableDpp * PPN_RATE), taxableDpp };
}

/** Nomor faktur pajak berikutnya (urut, 8 digit). */
export async function nextTaxInvoiceNumber(): Promise<string> {
  const prefix = await getSetting("tax_invoice_prefix");
  const year = await getSetting("tax_invoice_year");
  const seq = Number((await getSetting("tax_invoice_seq")) || "0") + 1;
  await setSetting("tax_invoice_seq", String(seq));
  return `${prefix}-${year}.${String(seq).padStart(8, "0")}`;
}

/** Buat catatan faktur pajak untuk satu faktur penjualan. */
export async function issueTaxInvoice(invoiceId: string, dpp: number, ppn: number, date: string): Promise<string | null> {
  if (!db) return null;
  if (!(await isPkp())) return null;
  if (ppn <= 0) return null;
  const nomor = await nextTaxInvoiceNumber();
  await db.insert(schema.taxInvoices).values({
    companyId: 1,
    invoiceId,
    nomor,
    dpp,
    ppn,
    total: dpp + ppn,
    date,
    status: "terbit",
  });
  return nomor;
}

/** Rekap PPn satu periode (YYYY-MM): keluaran, masukan, dan yang harus dibayar. */
export async function taxSummary(period: string): Promise<{ keluaran: number; masukan: number; bayar: number }> {
  let keluaran = 0;
  let masukan = 0;
  if (db) {
    try {
      const out = await db.select().from(schema.taxInvoices);
      keluaran = out.filter((t) => t.status === "terbit" && t.date.startsWith(period)).reduce((s, t) => s + t.ppn, 0);
      const inp = await db.select().from(schema.taxInputs);
      masukan = inp.filter((t) => t.date.startsWith(period)).reduce((s, t) => s + t.ppn, 0);
    } catch { /* 0 */ }
  }
  return { keluaran, masukan, bayar: Math.max(0, keluaran - masukan) };
}
