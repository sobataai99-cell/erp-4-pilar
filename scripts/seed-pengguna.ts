/**
 * Seed Manajemen Pengguna (menu Pengaturan → Pengguna).
 * Jalankan:  npx tsx --env-file=.env.local scripts/seed-pengguna.ts
 * Idempotent: semua insert dicek dulu / memakai onConflictDoNothing.
 *
 * Isi:
 * 1) Normalisasi role pengguna contoh ke nama katalog (Tahap 2 memakai
 *    nama pendek "Finance"/"Marketing"/"Produksi" — RBAC tidak mengenalinya
 *    sehingga akun dewi/agus/joko tidak mendapat hak akses modul apa pun).
 *    Kata sandi TIDAK diubah.
 * 2) Modul "Pengguna" di matriks hak akses (pillar HR): Owner=penuh,
 *    HRD=kelola, role lain=none.
 */
import { config } from "dotenv";
config({ path: ".env.local" });
import { eq } from "drizzle-orm";
import { db } from "../src/db";
import * as schema from "../src/db/schema";

const COMPANY_ID = 1;

/** Nama role pendek (seed Tahap 2) → nama katalog standar. */
const ROLE_FIX: Record<string, string> = {
  Finance: "Finance & Akuntansi",
  Marketing: "Marketing & Sales",
  Produksi: "Produksi & Gudang",
};

async function main() {
  if (!db) throw new Error("DATABASE_URL belum diisi di .env.local");

  // ── 1) Normalisasi role pengguna ──────────────────────────────────
  for (const [shortName, fullName] of Object.entries(ROLE_FIX)) {
    const rows = await db.select().from(schema.users).where(eq(schema.users.role, shortName));
    for (const u of rows) {
      await db.update(schema.users).set({ role: fullName }).where(eq(schema.users.id, u.id));
      console.log(`role diperbaiki: ${u.username} ${shortName} → ${fullName}`);
    }
  }

  // ── 2) Modul "Pengguna" ───────────────────────────────────────────
  let moduleId: number;
  const existing = await db.select().from(schema.modules).where(eq(schema.modules.name, "Pengguna"));
  if (existing.length > 0) {
    moduleId = existing[0].id;
    console.log(`modul "Pengguna" sudah ada (id ${moduleId})`);
  } else {
    const rows = await db
      .insert(schema.modules)
      .values({
        companyId: COMPANY_ID,
        pillar: "hr",
        name: "Pengguna",
        description: "Mengelola akun login: buat pengguna, atur role, reset kata sandi, nonaktifkan akun.",
        workflow: ["Buat pengguna baru", "Atur role & status aktif", "Reset kata sandi bila lupa", "Nonaktifkan akun yang sudah tidak bekerja"],
        outputs: "Hanya orang yang tepat yang bisa masuk; HRD tidak melihat akun Owner.",
        isStandard: true,
        enabled: true,
        sortOrder: 99,
      })
      .returning({ id: schema.modules.id });
    moduleId = rows[0].id;
    console.log(`modul "Pengguna" dibuat (id ${moduleId})`);
  }

  // ── 3) Hak akses modul Pengguna ────────────────────────────────────
  const roles = await db.select().from(schema.roles);
  let inserted = 0;
  for (const r of roles) {
    const level = r.name === "Owner" ? "penuh" : r.name === "HRD" ? "kelola" : "none";
    const done = await db
      .insert(schema.permissions)
      .values({ companyId: COMPANY_ID, roleId: r.id, moduleId, level: level as "none" | "lihat" | "kelola" | "approve" | "penuh" })
      .onConflictDoNothing()
      .returning({ id: schema.permissions.id });
    if (done.length > 0) inserted++;
  }
  console.log(`permissions modul Pengguna: ${inserted} baris baru (Owner=penuh, HRD=kelola, lain=none)`);
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
