"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { currentActor } from "@/lib/auth";

/** Batalkan faktur pajak yang sudah terbit (PPn keluarannya tidak lagi dihitung). */
export async function cancelTaxInvoice(id: number): Promise<{ ok: boolean; error?: string }> {
  if (!db) return { ok: false, error: "Database belum terhubung" };
  const rows = await db.select().from(schema.taxInvoices).where(eq(schema.taxInvoices.id, id));
  if (rows.length === 0) return { ok: false, error: "Faktur pajak tidak ditemukan" };
  if (rows[0].status === "dibatalkan") return { ok: false, error: "Faktur pajak sudah dibatalkan" };
  await db.update(schema.taxInvoices).set({ status: "dibatalkan" }).where(eq(schema.taxInvoices.id, id));
  try {
    await db.insert(schema.auditLogs).values({
      companyId: 1,
      actor: await currentActor(),
      action: `Faktur pajak ${rows[0].nomor} dibatalkan`,
      note: `DPP ${rows[0].dpp.toLocaleString("id-ID")}, PPn ${rows[0].ppn.toLocaleString("id-ID")}.`,
    });
  } catch {
    /* audit tidak boleh menggagalkan aksi utama */
  }
  revalidatePath("/finansial/pajak");
  return { ok: true };
}
