/**
 * Uji HTTP paket penilaian Dashboard Campaign 2026-12-18.
 * Server: npx next start -p 3105
 * Jalankan: npx tsx --env-file=.env.local scripts/test-penilaian-campaign-http.ts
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
  const token = `uji-penilaian-${Date.now()}`;
  await db.insert(schema.sessions).values({ id: token, companyId: 1, userId: owner.id, expiresAt: new Date(Date.now() + 3600_000) });
  try {
    const res = await fetch(`${BASE}/marketing/campaigns?tab=dashboard`, { headers: { cookie: `erp-session=${token}` }, redirect: "manual" });
    const html = (await res.text()).replace(/<!--.*?-->/g, "");
    check("Dashboard Campaign 200", res.status === 200, String(res.status));
    check("label penilaian tampil", />SEHAT<|>PANTAU<|>BOROS</.test(html));
    check("penentu capaian mengikuti jenis", html.includes("Penentu capaian"));
    check("ROAS per channel", html.includes("ROAS"));
    check("konversi views→lead + biaya/1.000 views", html.includes("Konversi Views") && html.includes("biaya/1.000 views"));
    check("omzet pisah New/Eks", html.includes("New ") && html.includes("Eks "));
    check("tanpa kartu insight", !html.includes("Insight:"));
    const act = await fetch(`${BASE}/marketing/campaigns?tab=aktivitas`, { headers: { cookie: `erp-session=${token}` }, redirect: "manual" });
    check("tab Aktivitas tetap hidup", act.status === 200);
  } finally {
    await db.delete(schema.sessions).where(eq(schema.sessions.id, token));
  }
  console.log(`\nHasil: ${passed} lulus, ${failed} gagal`);
  if (failed > 0) process.exit(1);
}
main().catch((e) => { console.error(e); process.exit(1); });
