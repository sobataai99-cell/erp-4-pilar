/**
 * Uji HTML: form tambah lead mewajibkan Sumber (lawan server lokal).
 * Server harus sudah jalan: npm run build && npx next start -p 3100
 * Jalankan: BASE_URL=http://localhost:3100 npx tsx --env-file=.env.local scripts/test-sumber-html.ts
 */
import { config } from "dotenv";
config({ path: ".env.local" });
import { eq } from "drizzle-orm";
import { randomBytes } from "node:crypto";
import { db } from "../src/db";
import * as schema from "../src/db/schema";

const BASE = process.env.BASE_URL ?? "http://localhost:3100";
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
  const [agus] = await db.select().from(schema.users).where(eq(schema.users.username, "agus"));
  if (!agus) throw new Error("pengguna agus tidak ditemukan");
  const token = randomBytes(32).toString("hex");
  await db.insert(schema.sessions).values({
    id: token,
    companyId: 1,
    userId: agus.id,
    expiresAt: new Date(Date.now() + 60 * 60 * 1000),
  });
  const cookie = `erp-session=${token}`;
  try {
    const res = await fetch(`${BASE}/marketing/leads`, { headers: { cookie } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const html = (await res.text()).replace(/<!-- -->/g, "");
    check("label Sumber bertanda *", html.includes("Sumber *"));
    check("dropdown sumber wajib (required)", /<select[^>]*name="source"[^>]*required/.test(html));
    check("opsi placeholder Pilih sumber ada", html.includes("Pilih sumber"));
    check("penjelasan menyebut Sumber wajib", html.includes("Sumber wajib"));
    check("nama + telepon tetap wajib", (html.match(/required=""/g) ?? []).length >= 3);
  } finally {
    await db.delete(schema.sessions).where(eq(schema.sessions.id, token));
  }
  console.log(`\nHasil: ${passed} lolos, ${failed} gagal.`);
  if (failed > 0) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
