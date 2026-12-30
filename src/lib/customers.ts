/**
 * Logika Customer & After-Sales (dipakai server action di src/app/actions.ts).
 * Fungsi di sini murni database — tanpa cookies/revalidate — supaya bisa
 * diuji langsung dari skrip.
 *
 * Aturan pemilik 2026-12-11: tabel lengkap dan berurutan hanya ada di
 * submenu Data Customer — melengkapi data dilakukan DI SINI, bukan di
 * daftar lead maupun panel OmniChat. Minimal satu jalur kontak yang jelas
 * (nomor WA, email, atau nama akun/username) harus ada.
 */
import { writeAudit } from "./audit";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { LEAD_SOURCES } from "@/lib/catalog";

async function logAudit(actor: string, action: string, note: string, extra?: { menu?: string; entity?: string; beforeValue?: string; afterValue?: string }) {
  await writeAudit({ actor, action, note, ...extra });
}

export type CustomerUpdate = {
  name: string;
  contact: string;
  phone: string;
  contactHandle: string;
  email: string;
  address: string;
  source: string;
  referredByCustomerId?: string | null;
  notes?: string;
};

/**
 * Ubah data customer. Nama wajib; minimal satu jalur kontak yang jelas
 * (telepon, email, atau nama akun/username) harus terisi.
 */
export async function updateCustomer(
  customerId: string,
  actor: string,
  fields: CustomerUpdate,
): Promise<{ ok: boolean; message: string }> {
  if (!db) return { ok: false, message: "Database tidak tersedia." };
  const [customer] = await db.select().from(schema.customers).where(eq(schema.customers.id, customerId));
  if (!customer) return { ok: false, message: "Customer tidak ditemukan." };
  const name = (fields.name ?? "").trim();
  if (!name) return { ok: false, message: "Nama customer wajib diisi." };
  const phone = (fields.phone ?? "").trim();
  const email = (fields.email ?? "").trim();
  const contactHandle = (fields.contactHandle ?? "").trim().replace(/^@+/, "").trim();
  if (!phone && !email && !contactHandle) {
    return { ok: false, message: "Minimal satu jalur kontak harus diisi — nomor WA, email, atau nama akun/username. Tidak boleh dikosongkan semua." };
  }
  const source = (fields.source ?? "").trim();
  // "Referensi" adalah ejaan lama yang masih ada di data contoh.
  if (source && source !== "Referensi" && !LEAD_SOURCES.includes(source)) {
    return { ok: false, message: "Sumber harus dipilih dari daftar sumber yang tersedia." };
  }
  const referredByCustomerId = fields.referredByCustomerId?.trim() || null;
  if (referredByCustomerId === customerId) {
    return { ok: false, message: "Customer tidak bisa mereferensikan dirinya sendiri." };
  }
  if (referredByCustomerId) {
    const [referrer] = await db.select().from(schema.customers).where(eq(schema.customers.id, referredByCustomerId));
    if (!referrer) return { ok: false, message: "Customer pereferensi tidak ditemukan." };
  }
  await db
    .update(schema.customers)
    .set({
      name,
      contact: (fields.contact ?? "").trim(),
      phone,
      contactHandle,
      email,
      address: (fields.address ?? "").trim(),
      source,
      referredByCustomerId,
      // Catatan ikut diubah bila form mengirimnya (audit isian mati
      // 2026-12-31: sebelumnya catatan hanya bisa diisi saat buat).
      ...(fields.notes !== undefined ? { notes: fields.notes.trim() } : {}),
    })
    .where(eq(schema.customers.id, customerId));
  const describe = [phone ? `WA ${phone}` : "", email ? `email ${email}` : "", contactHandle ? `akun ${contactHandle}` : ""]
    .filter(Boolean)
    .join(" + ");
  await logAudit(actor, `Customer ${customerId} diubah`, `${name} — kontak: ${describe}.`);
  return { ok: true, message: `Data ${name} diperbarui.` };
}
