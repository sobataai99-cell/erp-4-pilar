/**
 * Uji HTTP lokal revisi pratinjau 2026-12-18: halaman berubah tampil
 * benar. Server harus jalan: npx next start -p 3105
 * Jalankan: npx tsx --env-file=.env.local scripts/test-revisi-pratinjau-http.ts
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
  const token = `uji-revisi-${Date.now()}`;
  await db.insert(schema.sessions).values({ id: token, companyId: 1, userId: owner.id, expiresAt: new Date(Date.now() + 3600_000) });
  const get = async (path: string) => {
    const res = await fetch(`${BASE}${path}`, { headers: { cookie: `erp-session=${token}` }, redirect: "manual" });
    const html = (await res.text()).replace(/<!--.*?-->/g, "");
    return { status: res.status, html };
  };
  try {
    const dash = await get("/");
    check("Dashboard 200 + dua kolom New/Eksisting", dash.status === 200 && dash.html.includes("New Customer") && dash.html.includes("Eksisting Customer"));
    check("Dashboard tanpa KPI Marketing vs Sales", !dash.html.includes("KPI Marketing vs Sales"));

    const camp = await get("/marketing/campaigns?tab=input");
    check("Campaign Input 200 + sub-menu tiga tab", camp.status === 200 && camp.html.includes("Dashboard Campaign") && camp.html.includes("Aktivitas Marketing"));
    check("Input Campaign + Input Aktivitas tampil", camp.html.includes("Input Campaign dan Promosi") && camp.html.includes("Input Aktivitas Marketing"));
    check("tanpa KPI, tanpa Master Jenis, tanpa Target Lead Marketing card",
      !camp.html.includes("KPI Marketing") && !camp.html.includes("Master Jenis Aktivitas per Channel") && !camp.html.includes("Target Lead Marketing"));
    check("channel tombol kecil berkotak centang", camp.html.includes("Channel yang Digunakan") && camp.html.includes('type="checkbox"'));

    const campDash = await get("/marketing/campaigns?tab=dashboard");
    check("Dashboard Campaign compact + history", campDash.status === 200 && campDash.html.includes("History campaign"));

    const akt = await get("/marketing/campaigns?tab=aktivitas");
    check("Aktivitas Marketing dashboard tampil", akt.status === 200 && akt.html.includes("Dashboard Aktivitas Marketing"));

    const leads = await get("/marketing/leads");
    check("Form lead sederhana tampil", leads.status === 200 && leads.html.includes("wajib terhubung ke aktivitas marketing yang lagi live"));
    check("Channel Asal + Campaign + Aktivitas live wajib", leads.html.includes("Channel Asal") && leads.html.includes("Aktivitas Marketing yang lagi live"));
    check("placeholder abu-abu hidden", leads.html.includes("Pilih channel asal") && leads.html.includes("Pilih campaign"));
    check("tanpa kata kecantol, tanpa Data tambahan", !leads.html.toLowerCase().includes("kecantol") && !leads.html.includes("Data tambahan"));
    check("status identitas terbaca otomatis", leads.html.includes("Status identitas terbaca otomatis"));

    const master = await get("/pengaturan/master-aktivitas");
    check("Pengaturan Master Aktivitas 200", master.status === 200 && master.html.includes("Master Jenis Aktivitas per Channel"));
    check("Master Aktivitas di sidebar Pengaturan", master.html.includes("Master Aktivitas"));

    const bi = await get("/bi");
    check("BI tanpa KPI Marketing vs Sales", bi.status === 200 && !bi.html.includes("KPI Marketing vs Sales"));

    const pipeline = await get("/sales/pipeline");
    check("Pipeline Sales 200 tanpa KPI", pipeline.status === 200 && !pipeline.html.includes("KPI Marketing"));
  } finally {
    await db.delete(schema.sessions).where(eq(schema.sessions.id, token));
  }
  console.log(`\nHasil: ${passed} lulus, ${failed} gagal`);
  if (failed > 0) process.exit(1);
}
main().catch((e) => { console.error(e); process.exit(1); });
