/**
 * Uji HTTP logo kontak semua menu 2026-12-18 (aturan Amir: klik tautan
 * kontak hanya logo kecil di depan username/nomor, tanpa tulisan
 * "Buka WhatsApp"/"Buka akun ..."/"Telepon" sebagai teks tombol).
 * Server: npx next start -p 3105
 * Jalankan: npx tsx --env-file=.env.local scripts/test-logo-kontak-http.ts
 */
import { config } from "dotenv";
config({ path: ".env.local" });
import { eq } from "drizzle-orm";
import { db } from "../src/db";
import * as schema from "../src/db/schema";

let passed = 0, failed = 0;
function check(name: string, ok: boolean, detail = "") {
  if (ok) { passed++; console.log(`  ✓ ${name}`); }
  else { failed++; console.log(`  ✗ ${name} ${detail}`); }
}
const BASE = process.env.TEST_BASE ?? "http://localhost:3105";

async function main() {
  if (!db) throw new Error("DATABASE_URL belum diisi");
  const users = await db.select().from(schema.users);
  const owner = users.find((u) => u.role === "Owner") ?? users[0];
  const token = `uji-logo-kontak-${Date.now()}`;
  await db.insert(schema.sessions).values({ id: token, companyId: 1, userId: owner.id, expiresAt: new Date(Date.now() + 3600_000) });
  const pages: [string, string][] = [
    ["Daftar lead Marketing", "/marketing/leads"],
    ["Pipeline Sales", "/sales/pipeline"],
    ["OmniChat", "/marketing/omnichat"],
    ["Customer", "/marketing/customers"],
  ];
  try {
    for (const [name, path] of pages) {
      const res = await fetch(`${BASE}${path}`, { headers: { cookie: `erp-session=${token}` }, redirect: "manual" });
      const html = (await res.text()).replace(/<!--.*?-->/g, "");
      check(`${name} 200`, res.status === 200, String(res.status));
      check(
        `${name} tanpa teks tombol kontak`,
        !html.includes(">Buka WhatsApp<") && !html.includes(">Buka akun") && !/>Telepon</.test(html) && !html.includes("Buka Buka"),
      );
    }
    const leads = await fetch(`${BASE}/marketing/leads`, { headers: { cookie: `erp-session=${token}` } });
    const leadsHtml = (await leads.text()).replace(/<!--.*?-->/g, "");
    check("logo kontak bertitle platform tampil", leadsHtml.includes('title="Buka WhatsApp"') || leadsHtml.includes('title="Buka akun'));
  } finally {
    await db.delete(schema.sessions).where(eq(schema.sessions.id, token));
  }
  console.log(`\nHasil: ${passed} lulus, ${failed} gagal`);
  if (failed > 0) process.exit(1);
}
main().catch((e) => { console.error(e); process.exit(1); });
