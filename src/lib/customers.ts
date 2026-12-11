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
import { eq } from "drizzle-orm";
import { db } from "@/db";
import * as schema from "@/db/schema";

async function logAudit(actor: string, action: string, note: string) {
  if (!db) return;
  try {
    await db.insert(schema.auditLogs).values({ companyId: 1, actor, action, note });
  } catch {
    /* audit tidak boleh menggagalkan aksi utama */
  }
}

export type CustomerUpdate = {
  name: string;
  contact: string;
  phone: string;
  contactHandle: string;
  email: string;
  address: string;
  source: string;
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
  await db
    .update(schema.customers)
    .set({
      name,
      contact: (fields.contact ?? "").trim(),
      phone,
      contactHandle,
      email,
      address: (fields.address ?? "").trim(),
      source: (fields.source ?? "").trim(),
    })
    .where(eq(schema.customers.id, customerId));
  const describe = [phone ? `WA ${phone}` : "", email ? `email ${email}` : "", contactHandle ? `akun ${contactHandle}` : ""]
    .filter(Boolean)
    .join(" + ");
  await logAudit(actor, `Customer ${customerId} diubah`, `${name} — kontak: ${describe}.`);
  return { ok: true, message: `Data ${name} diperbarui.` };
}
