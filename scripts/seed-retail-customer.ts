/**
 * Seed Pelanggan Retail — pelanggan generik penampung penjualan kasir
 * tanpa nama pelanggan (keputusan pemilik 2026-12-10, Distribusi Target
 * Omzet): semua data transaksi harus ada ID pelanggannya.
 * Jalankan:  npx tsx --env-file=.env.local scripts/seed-retail-customer.ts
 * Idempotent: memakai onConflictDoNothing pada id — aman dijalankan ulang,
 * hanya ada SATU baris CUST-RETAIL.
 *
 * Pelanggan Retail adalah ember (bucket), BUKAN orang: penjualan kasir
 * tanpa pelanggan tercatat atas namanya, dan dashboard TIDAK menghitungnya
 * sebagai 1 orang di jumlah pelanggan New/Eksisting (ditampilkan sebagai
 * baris tersendiri "POS — Pelanggan Retail").
 */
import { config } from "dotenv";
config({ path: ".env.local" });
import { db } from "../src/db";
import * as schema from "../src/db/schema";

export const RETAIL_CUSTOMER_ID = "CUST-RETAIL";

async function main() {
  if (!db) throw new Error("DATABASE_URL belum diisi di .env.local");
  const rows = await db
    .insert(schema.customers)
    .values({
      id: RETAIL_CUSTOMER_ID,
      companyId: 1,
      name: "Pelanggan Retail",
      contact: "",
      phone: "",
      email: "",
      address: "",
      source: "Walk-in",
      notes:
        "Pelanggan generik penampung penjualan kasir tanpa nama pelanggan — bukan orang, jangan dihitung sebagai pelanggan.",
    })
    .onConflictDoNothing()
    .returning({ id: schema.customers.id });
  const all = await db.select().from(schema.customers);
  const retail = all.filter((c) => c.id === RETAIL_CUSTOMER_ID);
  console.log(
    rows.length > 0
      ? "OK — Pelanggan Retail dibuat."
      : "OK — Pelanggan Retail sudah ada (tidak dibuat ganda).",
  );
  console.log(`Total pelanggan: ${all.length}, baris Pelanggan Retail: ${retail.length}`);
  if (retail.length !== 1) throw new Error(`Pelanggan Retail harus tepat 1 baris, dapat ${retail.length}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
