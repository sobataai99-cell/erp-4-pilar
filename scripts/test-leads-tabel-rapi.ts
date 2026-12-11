/**
 * Uji edit customer di Data Customer (DB + logika murni, lawan database asli).
 * - Ubah telepon/handle/email/alamat tersimpan + tercatat di audit log.
 * - Handle dengan @ di depan disimpan tanpa @.
 * - Validasi: nama wajib; minimal SATU jalur kontak (telepon/email/handle)
 *   — kosongkan semua ditolak, data utuh.
 * - Customer tidak dikenal ditolak.
 * Jalankan: npx tsx --env-file=.env.local scripts/test-leads-tabel-rapi.ts
 * Membuat 2 customer uji lalu membersihkannya; catatan audit dibiarkan
 * (append-only). Jumlah contoh dibaca dari database, jangan hardcode.
 */
import { config } from "dotenv";
config({ path: ".env.local" });
import { eq } from "drizzle-orm";
import { db } from "../src/db";
import * as schema from "../src/db/schema";
import { updateCustomer } from "../src/lib/customers";

let passed = 0;
let failed = 0;
function check(name: string, ok: boolean, detail = "") {
  if (ok) {
    passed++;
    console.log(`  ✓ ${name}`);
  } else {
    failed++;
    console.log(`  ✗ ${name} ${detail}`);
  }
}

async function main() {
  if (!db) throw new Error("DATABASE_URL belum diisi di .env.local");
  const baseCustomers = (await db.select().from(schema.customers)).length;
  console.log(`Customer contoh: ${baseCustomers}`);

  await db.insert(schema.customers).values([
    { id: "CUST-T01", companyId: 1, name: "Uji Customer Satu", contact: "", phone: "081900000001", contactHandle: "", email: "", address: "Jl. Uji 1", source: "WhatsApp", notes: "" },
    { id: "CUST-T02", companyId: 1, name: "Uji Customer Dua", contact: "", phone: "", contactHandle: "uji.toko", email: "", address: "", source: "Instagram", notes: "" },
  ]);

  try {
    // 1) Ubah lengkap: tambah email + handle + alamat baru
    const r1 = await updateCustomer("CUST-T01", "uji", {
      name: "Uji Customer Satu", contact: "Pak Uji", phone: "081900000001",
      contactHandle: "uji.satu", email: "satu@uji.id", address: "Jl. Uji 1A", source: "WhatsApp",
    });
    const [c1] = await db.select().from(schema.customers).where(eq(schema.customers.id, "CUST-T01"));
    check("ubah customer tersimpan (email + handle + alamat)", r1.ok && c1.email === "satu@uji.id" && c1.contactHandle === "uji.satu" && c1.address === "Jl. Uji 1A" && c1.contact === "Pak Uji", r1.message);

    // 2) Handle dengan @ disimpan tanpa @
    const r2 = await updateCustomer("CUST-T02", "uji", {
      name: "Uji Customer Dua", contact: "", phone: "", contactHandle: "@uji.toko.baru",
      email: "", address: "", source: "Instagram",
    });
    const [c2] = await db.select().from(schema.customers).where(eq(schema.customers.id, "CUST-T02"));
    check("handle disimpan tanpa @ di depan", r2.ok && c2.contactHandle === "uji.toko.baru", c2.contactHandle);

    // 3) Kosongkan semua jalur kontak → ditolak, data utuh
    const r3 = await updateCustomer("CUST-T01", "uji", {
      name: "Uji Customer Satu", contact: "Pak Uji", phone: "",
      contactHandle: "", email: "", address: "Jl. Uji 1A", source: "WhatsApp",
    });
    const [c1b] = await db.select().from(schema.customers).where(eq(schema.customers.id, "CUST-T01"));
    check("kosongkan semua kontak ditolak", !r3.ok && c1b.phone === "081900000001" && c1b.email === "satu@uji.id", r3.message);

    // 4) Nama kosong → ditolak
    const r4 = await updateCustomer("CUST-T01", "uji", {
      name: "  ", contact: "", phone: "081900000001",
      contactHandle: "", email: "", address: "", source: "WhatsApp",
    });
    check("nama kosong ditolak", !r4.ok, r4.message);

    // 5) Customer tidak dikenal → ditolak
    const r5 = await updateCustomer("CUST-TIDAK-ADA", "uji", {
      name: "X", contact: "", phone: "081900000000",
      contactHandle: "", email: "", address: "", source: "WhatsApp",
    });
    check("customer tidak dikenal ditolak", !r5.ok, r5.message);

    // 6) Perubahan tercatat di audit log
    const audits = await db.select().from(schema.auditLogs).where(eq(schema.auditLogs.action, "Customer CUST-T01 diubah"));
    check("perubahan customer tercatat di audit log", audits.length >= 1, `dapat ${audits.length}`);

    // 7) Satu jalur kontak saja (email saja) tetap boleh
    const r7 = await updateCustomer("CUST-T01", "uji", {
      name: "Uji Customer Satu", contact: "", phone: "",
      contactHandle: "", email: "satu@uji.id", address: "", source: "WhatsApp",
    });
    const [c1c] = await db.select().from(schema.customers).where(eq(schema.customers.id, "CUST-T01"));
    check("email saja sebagai satu-satunya kontak boleh", r7.ok && c1c.email === "satu@uji.id" && c1c.phone === "", r7.message);
  } finally {
    console.log("Cleanup: hapus 2 customer uji");
    await db.delete(schema.customers).where(eq(schema.customers.id, "CUST-T01"));
    await db.delete(schema.customers).where(eq(schema.customers.id, "CUST-T02"));
    const sisa = (await db.select().from(schema.customers)).length;
    check(`${baseCustomers} customer contoh tersisa`, sisa === baseCustomers, `dapat ${sisa}`);
  }

  console.log(`\nHasil: ${passed} lolos, ${failed} gagal.`);
  if (failed > 0) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
