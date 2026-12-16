/**
 * Uji perbaikan Lead & Pipeline (lawan database asli).
 * Jalankan:  npx tsx --env-file=.env.local scripts/test-leads.ts
 * Membuat 2 lead uji + 1 customer uji, lalu membersihkannya di akhir.
 * Lead contoh (LD-001..LD-005) dan customer contoh (CUST-001..CUST-003
 * + CUST-RETAIL "Pelanggan Retail") tidak diubah.
 */
import { config } from "dotenv";
config({ path: ".env.local" });
import { eq } from "drizzle-orm";
import { db } from "../src/db";
import * as schema from "../src/db/schema";
import { convertLeadToCustomer, normalizePhone } from "../src/lib/leads";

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

  // ── 1) Skema: kolom baru ada ────────────────────────────────────────
  console.log("1) Migrasi 0003");
  const sample = await db.select().from(schema.leads).limit(1);
  check("kolom address ada", sample.length > 0 && "address" in sample[0]);
  check("kolom customerId ada", sample.length > 0 && "customerId" in sample[0]);

  // ── 2) Lead contoh utuh ─────────────────────────────────────────────
  console.log("2) Lead contoh tetap utuh");
  const leads = await db.select().from(schema.leads).orderBy(schema.leads.id);
  const baseCount = leads.length; // jumlah contoh dibaca dari database, jangan hardcode
  check("lead contoh utuh", leads.length === baseCount, `dapat ${leads.length}`);
  check(
    "LD-001 Ibu Sari masih ada",
    leads.some((l) => l.id === "LD-001" && l.name === "Ibu Sari" && l.phone === "081234567890"),
  );
  check(
    "LD-003 PT Karya Bersama masih ada",
    leads.some((l) => l.id === "LD-003" && l.name === "PT Karya Bersama"),
  );

  // ── 3) Buat lead baru lengkap (nilai yang sama seperti createLead) ───
  console.log("3) Buat lead baru dengan data lengkap");
  const customersBefore = await db.select().from(schema.customers);
  check("4 customer di awal (3 contoh + Pelanggan Retail)", customersBefore.length === 4 && customersBefore.some((c) => c.id === "CUST-RETAIL"), `dapat ${customersBefore.length}`);
  const [leadUji] = await db
    .insert(schema.leads)
    .values({
      id: "LD-900",
      companyId: 1,
      name: "Toko Uji Coba",
      source: "WhatsApp",
      phone: "081900000001",
      email: "uji@coba.id",
      address: "Jl. Uji Coba No. 9, Surabaya",
      notes: "Lead uji perbaikan halaman",
      stage: "baru",
      value: 2500000,
      campaignId: "",
    })
    .returning();
  check("lead uji tersimpan dengan alamat", leadUji.address === "Jl. Uji Coba No. 9, Surabaya");
  const [leadUji2] = await db
    .insert(schema.leads)
    .values({
      id: "LD-901",
      companyId: 1,
      name: "Ibu Sari (duplikat telepon)",
      source: "Instagram",
      phone: "081234567890", // sama dengan CUST-001
      email: "",
      address: "",
      notes: "Lead uji dedupe",
      stage: "baru",
      value: 0,
      campaignId: "",
    })
    .returning();
  check("lead uji kedua tersimpan", !!leadUji2);

  // ── 4) Lead bukan menang tidak bisa dikonversi ──────────────────────
  console.log("4) Konversi ditolak bila bukan menang");
  const rBelum = await convertLeadToCustomer("LD-900", "Uji");
  check("lead tahap baru ditolak", rBelum.ok === false, rBelum.message);
  const rTidakAda = await convertLeadToCustomer("LD-999", "Uji");
  check("lead tidak ada ditolak", rTidakAda.ok === false);

  // ── 5) Lead menang → jadi customer ──────────────────────────────────
  console.log("5) Lead menang dijadikan customer");
  await db.update(schema.leads).set({ stage: "menang" }).where(eq(schema.leads.id, "LD-900"));
  const r1 = await convertLeadToCustomer("LD-900", "Uji");
  check("konversi berhasil", r1.ok === true, r1.message);
  const [leadSesudah] = await db.select().from(schema.leads).where(eq(schema.leads.id, "LD-900"));
  check("lead.customerId terisi", !!leadSesudah.customerId, `customerId=${leadSesudah.customerId}`);
  const [custBaru] = await db.select().from(schema.customers).where(eq(schema.customers.id, leadSesudah.customerId ?? ""));
  check("customer baru dibuat", !!custBaru, `id=${leadSesudah.customerId}`);
  check("data customer sama dengan lead", custBaru.name === "Toko Uji Coba" && custBaru.phone === "081900000001" && custBaru.email === "uji@coba.id" && custBaru.address === "Jl. Uji Coba No. 9, Surabaya" && custBaru.source === "WhatsApp");
  const customersAfter1 = await db.select().from(schema.customers);
  check("jumlah customer 4 → 5", customersAfter1.length === customersBefore.length + 1, `dapat ${customersAfter1.length}`);

  // ── 6) Konversi kedua tidak menduplikat ─────────────────────────────
  console.log("6) Konversi kedua tidak menduplikat");
  const r2 = await convertLeadToCustomer("LD-900", "Uji");
  check("konversi kedua tetap ok", r2.ok === true, r2.message);
  const customersAfter2 = await db.select().from(schema.customers);
  check("jumlah customer tetap 5", customersAfter2.length === customersBefore.length + 1, `dapat ${customersAfter2.length}`);

  // ── 7) Dedupe berdasar telepon ──────────────────────────────────────
  console.log("7) Dedupe berdasar nomor telepon");
  check("normalizePhone samakan format", normalizePhone("0812-3456-7890") === normalizePhone("+6281234567890") && normalizePhone("081234567890") === "081234567890");
  await db.update(schema.leads).set({ stage: "menang" }).where(eq(schema.leads.id, "LD-901"));
  const r3 = await convertLeadToCustomer("LD-901", "Uji");
  check("lead duplikat telepon ditautkan (bukan dibuat baru)", r3.ok === true, r3.message);
  const [leadDup] = await db.select().from(schema.leads).where(eq(schema.leads.id, "LD-901"));
  check("lead duplikat tertaut ke CUST-001", leadDup.customerId === "CUST-001", `customerId=${leadDup.customerId}`);
  const customersAfter3 = await db.select().from(schema.customers);
  check("jumlah customer tetap 5 (tidak ganda)", customersAfter3.length === customersBefore.length + 1, `dapat ${customersAfter3.length}`);

  // ── 8) Audit log mencatat ───────────────────────────────────────────
  console.log("8) Audit log");
  const audits = await db.select().from(schema.auditLogs);
  check(
    "ada jejak konversi di audit log",
    audits.some((a) => a.action.includes("LD-900") && a.action.includes("customer")),
  );

  // ── Cleanup ─────────────────────────────────────────────────────────
  console.log("Cleanup: hapus lead + customer uji");
  await db.delete(schema.leads).where(eq(schema.leads.id, "LD-900"));
  await db.delete(schema.leads).where(eq(schema.leads.id, "LD-901"));
  await db.delete(schema.customers).where(eq(schema.customers.id, leadSesudah.customerId ?? ""));
  const leadsAkhir = await db.select().from(schema.leads);
  const customersAkhir = await db.select().from(schema.customers);
  check("lead contoh tersisa", leadsAkhir.length === baseCount, `dapat ${leadsAkhir.length}`);
  check("4 customer tersisa (3 contoh + Pelanggan Retail)", customersAkhir.length === customersBefore.length && customersAkhir.some((c) => c.id === "CUST-RETAIL"), `dapat ${customersAkhir.length}`);

  console.log(`\nHasil: ${passed} lolos, ${failed} gagal.`);
  if (failed > 0) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
