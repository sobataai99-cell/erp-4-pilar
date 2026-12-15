/**
 * Daftarkan modul "Tutup Buku" (Finansial) ke database + matriks hak akses.
 * Idempotent: baris modul/permissions yang sudah ada tidak diubah.
 * Level mengikuti defaultLevel katalog: Owner penuh, Direktur approve,
 * Manajer lihat, Finance & Akuntansi kelola, role lain none.
 *
 * Jalankan: npx tsx --env-file=.env.local scripts/seed-tutup-buku.ts
 */
import { config } from "dotenv";
config({ path: ".env.local" });
import { eq } from "drizzle-orm";
import { db } from "../src/db";
import * as schema from "../src/db/schema";
import { CATALOG_MODULES, defaultLevel } from "../src/lib/catalog";
import { moduleMenuIndex } from "../src/lib/menu";

async function main() {
  if (!db) throw new Error("DATABASE_URL belum diisi di .env.local");
  const catalog = CATALOG_MODULES.find((m) => m.name === "Tutup Buku");
  if (!catalog) throw new Error("Modul Tutup Buku tidak ada di katalog");

  let changed = 0;
  const existing = await db.select().from(schema.modules).where(eq(schema.modules.name, "Tutup Buku"));
  let moduleRow = existing[0];
  if (!moduleRow) {
    const [inserted] = await db
      .insert(schema.modules)
      .values({
        companyId: 1,
        pillar: catalog.pillar,
        name: catalog.name,
        description: catalog.description,
        workflow: catalog.workflow,
        outputs: catalog.outputs,
        isStandard: true,
        enabled: true,
        sortOrder: moduleMenuIndex(catalog.name),
      })
      .returning();
    moduleRow = inserted;
    changed++;
    console.log(`  modul Tutup Buku dibuat (#${moduleRow.id})`);
  }

  const roles = await db.select().from(schema.roles);
  const perms = await db.select().from(schema.permissions).where(eq(schema.permissions.moduleId, moduleRow.id));
  for (const role of roles) {
    if (perms.some((p) => p.roleId === role.id)) continue;
    const level = defaultLevel(role.name, catalog.pillar, catalog.name);
    await db.insert(schema.permissions).values({ companyId: 1, roleId: role.id, moduleId: moduleRow.id, level });
    changed++;
    console.log(`  permission ${role.name} -> ${level}`);
  }

  if (changed > 0) {
    await db.insert(schema.auditLogs).values({
      companyId: 1,
      actor: "Sistem",
      action: "Modul Tutup Buku didaftarkan",
      note: "Sub-menu Finansial → Tutup Buku (cut-off manual per bulan, konsep target omzet 2026-12-15). Hak akses: Owner penuh, Direktur approve, Manajer lihat, Finance & Akuntansi kelola, role lain none.",
    });
  }
  console.log(changed > 0 ? `Selesai: ${changed} baris dibuat.` : "Selesai: tidak ada perubahan (sudah terdaftar).");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
