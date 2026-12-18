/**
 * Uji HTTP evaluasi aktivitas dua jalur. Server: npx next start -p 3105
 * Jalankan: npx tsx --env-file=.env.local scripts/test-aktivitas-dua-jalur-http.ts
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
  const token = `uji-dua-jalur-${Date.now()}`;
  await db.insert(schema.sessions).values({ id: token, companyId: 1, userId: owner.id, expiresAt: new Date(Date.now() + 3600_000) });
  const get = async (path: string) => {
    const res = await fetch(`${BASE}${path}`, { headers: { cookie: `erp-session=${token}` }, redirect: "manual" });
    const html = (await res.text()).replace(/<!--.*?-->/g, "");
    return { status: res.status, html };
  };
  try {
    const page = await get("/marketing/campaigns?tab=aktivitas");
    check("tab Aktivitas 200", page.status === 200);
    check("dashboard dua jalur per channel", page.html.includes("Dashboard Aktivitas Marketing — dua jalur per channel"));
    check("jalur awareness + konversi berdampingan", page.html.includes("Jalur awareness — ditonton") && page.html.includes("Jalur konversi — lead"));
    check("petunjuk update manual platform", page.html.includes("di-update manual dari platform"));
    check("stat total views + konversi", page.html.includes("Total ditonton / views") && page.html.includes("Konversi views → lead"));
    check("insight biaya per 1.000 views", page.html.includes("biaya per 1.000 views"));
    const activities = await db.select().from(schema.marketingActivities);
    if (activities.length > 0) {
      check("form update awareness per channel", page.html.includes("Update awareness") && page.html.includes("Simpan update"));
      check("label views sesuai channel", page.html.includes("Dilihat (views Status WA)") || page.html.includes("Ditonton (Reels/Stories)") || page.html.includes("Ditonton / dilihat"));
    }
  } finally {
    await db.delete(schema.sessions).where(eq(schema.sessions.id, token));
  }
  console.log(`\nHasil: ${passed} lulus, ${failed} gagal`);
  if (failed > 0) process.exit(1);
}
main().catch((e) => { console.error(e); process.exit(1); });
