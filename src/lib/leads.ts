/**
 * Logika Lead & Pipeline (dipakai server action di src/app/actions.ts).
 * Fungsi di sini murni database — tanpa cookies/revalidate — supaya bisa
 * diuji langsung dari skrip (lihat scripts/test-leads.ts).
 */
import { eq } from "drizzle-orm";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { nextDocId } from "@/lib/journal";

async function logAudit(actor: string, action: string, note: string) {
  if (!db) return;
  try {
    await db.insert(schema.auditLogs).values({ companyId: 1, actor, action, note });
  } catch {
    /* audit tidak boleh menggagalkan aksi utama */
  }
}

/** Normalisasi nomor telepon untuk cek duplikat (hanya angka, 62 di depan jadi 0). */
export function normalizePhone(p: string): string {
  return p.replace(/[^0-9]/g, "").replace(/^62/, "0");
}

/**
 * Pastikan lead punya Customer (model identitas C: dua catatan terhubung,
 * satu wajah). Dipakai saat lead menang dan saat order masuk dari
 * quotation yang menempel ke lead. Cek duplikat nomor telepon: customer
 * lama dipakai lagi, tidak dibuat ganda. Referral lead terbawa ke customer
 * baru; customer lama yang referralnya masih kosong dilengkapi dari lead.
 */
export async function ensureCustomerForLead(
  leadId: string,
  actor: string,
): Promise<{ ok: boolean; message: string; customerId?: string; created?: boolean }> {
  if (!db) return { ok: false, message: "Database tidak tersedia." };
  const [lead] = await db.select().from(schema.leads).where(eq(schema.leads.id, leadId));
  if (!lead) return { ok: false, message: "Lead tidak ditemukan." };
  if (lead.customerId) {
    const [linked] = await db.select().from(schema.customers).where(eq(schema.customers.id, lead.customerId));
    if (linked) return { ok: true, customerId: linked.id, created: false, message: `Lead ini sudah terhubung ke customer ${linked.name} (${linked.id}).` };
  }
  const phoneNorm = normalizePhone(lead.phone);
  const customers = await db.select().from(schema.customers);
  const dup = phoneNorm ? customers.find((c) => c.phone && normalizePhone(c.phone) === phoneNorm) : undefined;
  if (dup) {
    await db.update(schema.leads).set({ customerId: dup.id }).where(eq(schema.leads.id, leadId));
    if (!dup.referredByCustomerId && lead.referredByCustomerId && lead.referredByCustomerId !== dup.id) {
      await db.update(schema.customers).set({ referredByCustomerId: lead.referredByCustomerId }).where(eq(schema.customers.id, dup.id));
    }
    await logAudit(actor, `Lead ${leadId} ditautkan ke customer yang sudah ada`, `${lead.name} — nomor telepon sama dengan ${dup.name} (${dup.id}), tidak dibuat ganda.`);
    return { ok: true, customerId: dup.id, created: false, message: `Nomor telepon sudah terdaftar atas nama ${dup.name} — lead ditautkan ke customer ${dup.id}, tidak dibuat ganda.` };
  }
  const id = await nextDocId("CUST", customers.map((c) => c.id));
  const handleNote = lead.contactHandle ? ` Akun ${lead.source}: ${lead.contactHandle}.` : "";
  await db.insert(schema.customers).values({
    id,
    companyId: 1,
    name: lead.name,
    contact: lead.name,
    phone: lead.phone,
    contactHandle: lead.contactHandle,
    email: lead.email,
    address: lead.address,
    source: lead.source,
    referredByCustomerId: lead.referredByCustomerId && lead.referredByCustomerId !== id ? lead.referredByCustomerId : null,
    notes: lead.notes ? `Dari lead ${lead.id}: ${lead.notes}.${handleNote}` : `Dari lead ${lead.id}.${handleNote}`,
  });
  await db.update(schema.leads).set({ customerId: id }).where(eq(schema.leads.id, leadId));
  await logAudit(actor, `Lead ${leadId} dijadikan customer ${id}`, `${lead.name} — ${lead.phone || lead.contactHandle || "tanpa nomor telepon"}.`);
  return { ok: true, customerId: id, created: true, message: `Customer ${id} (${lead.name}) dibuat dari lead ${leadId} dan sudah muncul di Customer & After-Sales.` };
}

/** Jadikan lead tahap "menang" sebagai Customer. */
export async function convertLeadToCustomer(
  leadId: string,
  actor: string,
): Promise<{ ok: boolean; message: string; customerId?: string }> {
  if (!db) return { ok: false, message: "Database tidak tersedia." };
  const [lead] = await db.select().from(schema.leads).where(eq(schema.leads.id, leadId));
  if (!lead) return { ok: false, message: "Lead tidak ditemukan." };
  if (lead.stage !== "menang") return { ok: false, message: "Hanya lead tahap menang yang bisa dijadikan customer." };
  return ensureCustomerForLead(leadId, actor);
}

/**
 * Tempelkan lead ke customer lama yang nomor WA-nya sama (anti-dobel /
 * order ulang). Dipakai tombol di daftar lead bila saat input pengguna
 * tidak memilih tempel otomatis.
 */
export async function attachLeadToExistingCustomer(
  leadId: string,
  actor: string,
): Promise<{ ok: boolean; message: string; customerId?: string }> {
  if (!db) return { ok: false, message: "Database tidak tersedia." };
  const [lead] = await db.select().from(schema.leads).where(eq(schema.leads.id, leadId));
  if (!lead) return { ok: false, message: "Lead tidak ditemukan." };
  if (lead.customerId) return { ok: true, customerId: lead.customerId, message: `Lead sudah terhubung ke customer ${lead.customerId}.` };
  const phoneNorm = normalizePhone(lead.phone);
  if (!phoneNorm) return { ok: false, message: "Lead tidak punya nomor WA untuk dicocokkan." };
  const customers = await db.select().from(schema.customers);
  const dup = customers.find((c) => c.phone && normalizePhone(c.phone) === phoneNorm);
  if (!dup) return { ok: false, message: "Tidak ada customer lama dengan nomor WA yang sama." };
  await db.update(schema.leads).set({ customerId: dup.id }).where(eq(schema.leads.id, leadId));
  if (!dup.referredByCustomerId && lead.referredByCustomerId && lead.referredByCustomerId !== dup.id) {
    await db.update(schema.customers).set({ referredByCustomerId: lead.referredByCustomerId }).where(eq(schema.customers.id, dup.id));
  }
  await logAudit(actor, `Lead ${leadId} ditempel ke customer lama`, `${lead.name} — order ulang customer ${dup.name} (${dup.id}), nomor WA sama.`);
  return { ok: true, customerId: dup.id, message: `Lead ditempel ke customer lama ${dup.name} (${dup.id}) sebagai order ulang.` };
}

/**
 * Lengkapi / ubah kontak lead yang sudah ada (keputusan pemilik 2026-12-11:
 * kontak BISA DILENGKAPI DI KEMUDIAN HARI — lead yang awalnya hanya punya
 * username Instagram bisa ditambah nomor WA-nya belakangan, begitu pula
 * sebaliknya). Validasi tetap: setelah edit minimal SATU jalur kontak
 * harus ada — tidak boleh dikosongkan semua. Perubahan tercatat di audit log.
 */
export async function updateLeadContact(
  leadId: string,
  actor: string,
  phone: string,
  contactHandle: string,
): Promise<{ ok: boolean; message: string }> {
  if (!db) return { ok: false, message: "Database tidak tersedia." };
  const [lead] = await db.select().from(schema.leads).where(eq(schema.leads.id, leadId));
  if (!lead) return { ok: false, message: "Lead tidak ditemukan." };
  const newPhone = (phone ?? "").trim();
  const newHandle = (contactHandle ?? "").trim().replace(/^@+/, "").trim();
  if (!newPhone && !newHandle) {
    return { ok: false, message: "Minimal satu jalur kontak harus diisi — nomor WA atau nama akun/username. Tidak boleh dikosongkan semua." };
  }
  const oldPhone = lead.phone ?? "";
  const oldHandle = lead.contactHandle ?? "";
  if (newPhone === oldPhone && newHandle === oldHandle) {
    return { ok: true, message: "Tidak ada perubahan kontak." };
  }
  await db.update(schema.leads).set({ phone: newPhone, contactHandle: newHandle }).where(eq(schema.leads.id, leadId));
  const describe = (p: string, h: string) => [p ? `WA ${p}` : "", h ? `akun ${h}` : ""].filter(Boolean).join(" + ") || "tanpa kontak";
  await logAudit(
    actor,
    `Kontak lead ${leadId} diubah`,
    `${lead.name} — dari ${describe(oldPhone, oldHandle)} menjadi ${describe(newPhone, newHandle)}.`,
  );
  return { ok: true, message: `Kontak ${lead.name} diperbarui (${describe(newPhone, newHandle)}).` };
}
