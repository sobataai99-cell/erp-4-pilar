/**
 * Uji: Sumber wajib diisi saat buat lead (server action createLead).
 * Hanya menguji jalur PENOLAKAN (tanpa sumber / sumber tidak dikenal) —
 * jalur itu berhenti sebelum menyentuh cookies/database tulis.
 * Jalankan: npx tsx --env-file=.env.local scripts/test-sumber-wajib.ts
 */
import { config } from "dotenv";
config({ path: ".env.local" });
import { db } from "../src/db";
import * as schema from "../src/db/schema";
import { createLead } from "../src/app/actions";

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

async function countLeads() {
  if (!db) throw new Error("DATABASE_URL belum diisi di .env.local");
  return (await db.select().from(schema.leads)).length;
}

async function main() {
  if (!db) throw new Error("DATABASE_URL belum diisi di .env.local");
  const before = await countLeads();
  console.log(`Lead sebelum uji: ${before}`);

  // 1) Tanpa sumber → ditolak, tidak ada lead baru
  const f1 = new FormData();
  f1.set("name", "Uji Tanpa Sumber");
  f1.set("phone", "081900000001");
  f1.set("source", "");
  await createLead(f1);
  check("tanpa sumber ditolak", (await countLeads()) === before);

  // 2) Sumber tidak dikenal → ditolak
  const f2 = new FormData();
  f2.set("name", "Uji Sumber Asal");
  f2.set("phone", "081900000002");
  f2.set("source", "BukanSumber");
  await createLead(f2);
  check("sumber tidak dikenal ditolak", (await countLeads()) === before);

  // 3) Tanpa nama tetap ditolak (aturan lama masih jalan)
  const f3 = new FormData();
  f3.set("name", "");
  f3.set("phone", "081900000003");
  f3.set("source", "WhatsApp");
  await createLead(f3);
  check("tanpa nama tetap ditolak", (await countLeads()) === before);

  console.log(`\nHasil: ${passed} lolos, ${failed} gagal.`);
  if (failed > 0) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
