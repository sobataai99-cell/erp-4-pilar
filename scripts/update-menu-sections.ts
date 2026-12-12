/**
 * Restrukturisasi menu sidebar (keputusan pemilik 2026-12-13):
 * Marketing dipecah menjadi Marketing, Sales, dan Purchasing; Supplier &
 * Purchasing + Retur Pembelian pindah dari Produksi ke Purchasing.
 *
 * Skrip ini hanya memperbarui pengelompokan (`modules.pillar`) dan urutan
 * (`modules.sort_order`) semua baris modul standar — termasuk baris duplikat
 * lama — mengikuti katalog terbaru. Identitas modul, route, dan seluruh
 * baris permissions TIDAK diubah. Idempotent: bila tidak ada perubahan,
 * tidak menulis apa pun dan tidak menambah audit log.
 *
 * Jalankan: npx tsx --env-file=.env.local scripts/update-menu-sections.ts
 */
import { config } from "dotenv";
config({ path: ".env.local" });
import { eq } from "drizzle-orm";
import { db } from "../src/db";
import * as schema from "../src/db/schema";
import { CATALOG_MODULES } from "../src/lib/catalog";
import { moduleMenuIndex } from "../src/lib/menu";

async function main() {
  if (!db) throw new Error("DATABASE_URL belum diisi di .env.local");

  const rows = await db.select().from(schema.modules);
  const catalogByName = new Map(CATALOG_MODULES.map((m) => [m.name, m]));
  let changed = 0;

  for (const row of rows) {
    const catalog = catalogByName.get(row.name);
    const targetPillar = catalog?.pillar ?? (row.name === "Pengguna" ? "hr" : row.pillar);
    const targetSortOrder = moduleMenuIndex(row.name);
    if (row.pillar === targetPillar && row.sortOrder === targetSortOrder) continue;
    await db
      .update(schema.modules)
      .set({ pillar: targetPillar, sortOrder: targetSortOrder })
      .where(eq(schema.modules.id, row.id));
    changed++;
    console.log(`  #${row.id} ${row.name}: ${row.pillar}/${row.sortOrder} -> ${targetPillar}/${targetSortOrder}`);
  }

  if (changed > 0) {
    await db.insert(schema.auditLogs).values({
      companyId: 1,
      actor: "Sistem",
      action: "Menu sidebar direstrukturisasi",
      note: `Marketing dipecah menjadi Marketing, Sales, dan Purchasing; Supplier & Purchasing + Retur Pembelian pindah dari Produksi ke Purchasing. ${changed} baris modul diperbarui pengelompokan/urutannya; route dan hak akses tidak berubah.`,
    });
  }

  console.log(changed > 0 ? `Selesai: ${changed} baris modul diperbarui.` : "Selesai: tidak ada perubahan (sudah sesuai katalog).");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
