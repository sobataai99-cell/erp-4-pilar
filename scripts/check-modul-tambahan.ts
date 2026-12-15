/**
 * Periksa (dan bila diminta hapus) modul tambahan hasil form "Tambah modul"
 * (isStandard=false) di database live. Form itu dihapus 2026-12-16 atas
 * keputusan pemilik: modul kosong tanpa halaman/logika/relasi.
 * Jalankan:  npx tsx --env-file=.env.local scripts/check-modul-tambahan.ts
 * Hapus:     HAPUS=1 npx tsx --env-file=.env.local scripts/check-modul-tambahan.ts
 */
import { config } from "dotenv";
config({ path: ".env.local" });
import { eq } from "drizzle-orm";
import { db } from "../src/db";
import * as schema from "../src/db/schema";

async function main() {
  if (!db) throw new Error("DATABASE_URL tidak ada");
  const all = await db.select().from(schema.modules);
  const standard = all.filter((m) => m.isStandard);
  const extra = all.filter((m) => !m.isStandard);
  console.log(`Total baris modules: ${all.length} (standar ${standard.length}, tambahan ${extra.length})`);
  for (const m of extra) {
    console.log(`  tambahan: id=${m.id} nama="${m.name}" menu=${m.pillar} enabled=${m.enabled} deskripsi="${m.description}"`);
  }
  if (extra.length === 0) {
    console.log("Tidak ada modul tambahan. Database bersih.");
    return;
  }
  if (process.env.HAPUS !== "1") {
    console.log("Mode periksa saja. Jalankan dengan HAPUS=1 untuk menghapus modul tambahan + permissions-nya.");
    return;
  }
  for (const m of extra) {
    const perms = await db.delete(schema.permissions).where(eq(schema.permissions.moduleId, m.id)).returning();
    await db.delete(schema.modules).where(eq(schema.modules.id, m.id));
    console.log(`  dihapus: "${m.name}" (id=${m.id}) + ${perms.length} baris permissions`);
  }
  const after = await db.select().from(schema.modules);
  console.log(`Sesudah hapus: ${after.length} baris modules, tambahan tersisa ${after.filter((m) => !m.isStandard).length}`);
}

main().then(
  () => process.exit(0),
  (err) => {
    console.error(err);
    process.exit(1);
  },
);
