/**
 * Terapkan migrasi bernomor ke Neon secara manual.
 *
 * PERINGATAN: `npx drizzle-kit migrate` dengan driver HTTP @neondatabase/serverless
 * keluar kode 0 tapi TIDAK membuat tabel. Jadi migrasi diterapkan manual lewat
 * HTTP driver, lalu dicatat di tabel jurnal drizzle (`drizzle.__drizzle_migrations`)
 * supaya drizzle-kit tahu migrasi ini sudah diterapkan.
 *
 * Cara pakai (dari folder proyek, setelah DATABASE_URL ada di .env.local):
 *   npx tsx --env-file=.env.local scripts/apply-migration.ts [nama-file-migrasi]
 * Tanpa argumen, memakai 0000_secret_shockwave.sql.
 */
import { readFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { neon } from "@neondatabase/serverless";
import { config } from "dotenv";

config({ path: ".env.local" });

const MIGRATION_DIR = "drizzle";
const MIGRATION_FILE = process.argv[2] ?? "0000_secret_shockwave.sql";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("DATABASE_URL tidak ditemukan. Isi .env.local dulu (lihat DEPLOY_CHECKLIST.md).");
    process.exit(1);
  }
  const path = `${MIGRATION_DIR}/${MIGRATION_FILE}`;
  if (!existsSync(path)) {
    console.error(`File migrasi tidak ditemukan: ${path}`);
    process.exit(1);
  }
  const sql = readFileSync(path, "utf8");
  const hash = createHash("sha256").update(sql).digest("hex");
  const client = neon(url);

  // 1) Buat skema + tabel jurnal drizzle bila belum ada.
  await client`CREATE SCHEMA IF NOT EXISTS "drizzle"`;
  await client`
    CREATE TABLE IF NOT EXISTS "drizzle"."__drizzle_migrations" (
      id SERIAL PRIMARY KEY,
      hash text NOT NULL,
      created_at bigint
    )`;
  // 2) Cek apakah migrasi ini sudah diterapkan.
  const done = await client`SELECT id FROM "drizzle"."__drizzle_migrations" WHERE hash = ${hash}`;
  if (done.length > 0) {
    console.log(`Migrasi ${MIGRATION_FILE} sudah diterapkan sebelumnya. Tidak ada yang diubah.`);
    return;
  }
  // 3) Jalankan SQL migrasi per pernyataan (HTTP driver menolak banyak
  // perintah dalam satu prepared statement, jadi pecah di breakpoint).
  const statements = sql
    .split("--> statement-breakpoint")
    .map((s) => s.trim())
    .filter(Boolean);
  for (const st of statements) {
    await client.query(st);
  }
  // 4) Catat di jurnal drizzle.
  await client`INSERT INTO "drizzle"."__drizzle_migrations" (hash, created_at) VALUES (${hash}, ${Date.now()})`;
  console.log(`OK — migrasi ${MIGRATION_FILE} diterapkan.`);
}

main().catch((err) => {
  console.error("Gagal menerapkan migrasi:", err);
  process.exit(1);
});
