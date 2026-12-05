import { defineConfig } from "drizzle-kit";
import * as dotenv from "dotenv";

dotenv.config({ path: ".env.local" });

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  // `drizzle-kit generate` tidak memakai koneksi, jadi URL kosong di sini
  // tidak masalah. `drizzle-kit migrate` JANGAN dipakai dengan driver HTTP
  // @neondatabase/serverless: ia keluar kode 0 tapi tidak membuat tabel.
  // Terapkan migrasi manual lewat scripts/apply-migration.ts (lihat
  // DEPLOY_CHECKLIST.md).
  dbCredentials: { url: process.env.DATABASE_URL ?? "" },
});
