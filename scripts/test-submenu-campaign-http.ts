/**
 * Uji HTTP sub-menu sejajar Campaign & Promosi + Aktivitas Marketing dan
 * tombol Input pop-up (pilihan B Amir 2026-12-21): sidebar dua sub-menu
 * sejajar di Marketing (tanpa item Campaign & Promosi bertab), tab Input
 * hilang, tombol + Input Campaign / + Input Aktivitas di kanan atas,
 * form pop-up hanya dirender saat dibuka (autoOpen tautan lama
 * tab=input / input=1), filter otomatis compact tetap jalan.
 * Server harus sudah jalan: npm run build && npx next start -p 3105
 * Jalankan: BASE_URL=http://localhost:3105 npx tsx --env-file=.env.local scripts/test-submenu-campaign-http.ts
 * Membuat 1 sesi Owner, membersihkan di akhir, target Desember utuh.
 */
import { config } from "dotenv";
config({ path: ".env.local" });
import { and, eq } from "drizzle-orm";
import { randomBytes } from "node:crypto";
import { db } from "../src/db";
import * as schema from "../src/db/schema";

const BASE = process.env.BASE_URL ?? "http://localhost:3105";
let passed = 0;
let failed = 0;
function check(name: string, ok: boolean, detail = "") {
  if (ok) { passed++; console.log(`  ✓ ${name}`); }
  else { failed++; console.log(`  ✗ ${name} ${detail}`); }
}
async function get(path: string, cookie: string): Promise<string> {
  const res = await fetch(`${BASE}${path}`, { headers: { cookie }, redirect: "manual" });
  if (!res.ok) throw new Error(`HTTP ${res.status} untuk ${path}`);
  return (await res.text()).replace(/<!-- -->/g, "");
}

async function main() {
  if (!db) throw new Error("DATABASE_URL belum diisi di .env.local");
  const users = await db.select().from(schema.users);
  const owner = users.find((u) => u.role === "Owner") ?? users[0];
  if (!owner) throw new Error("pengguna Owner tidak ditemukan");
  const token = randomBytes(32).toString("hex");
  await db.insert(schema.sessions).values({ id: token, companyId: 1, userId: owner.id, expiresAt: new Date(Date.now() + 3600_000) });
  const cookie = `erp-session=${token}`;
  try {
    console.log("1) Campaign & Promosi: sub-menu sejajar, tanpa tab Input, tombol Input kanan atas");
    let html = await get(`/marketing/campaigns?tab=dashboard`, cookie);
    check("Sidebar: Campaign & Promosi + Aktivitas Marketing sejajar",
      html.includes('href="/marketing/campaigns?tab=dashboard"') && html.includes('href="/marketing/campaigns?tab=aktivitas"')
      && html.includes(">Campaign &amp; Promosi<") && html.includes(">Aktivitas Marketing<"));
    check("Tidak ada item Dashboard Campaign terpisah", !html.includes(">Dashboard Campaign<"));
    check("Tanpa tab Input / tablist lama", !html.includes('role="tablist"') && !/>Input<\/a>/.test(html));
    check("Judul Campaign & Promosi + tombol + Input Campaign",
      html.includes(">Campaign &amp; Promosi</h1>") && html.includes("+ Input Campaign"));
    check("Form pop-up belum dirender sebelum dibuka (ringan)",
      !html.includes("Input Campaign dan Promosi") && !html.includes("Simpan campaign"));
    check("Filter compact tetap: Cari + Semua waktu + Status + Reset, tanpa tombol Filter",
      html.includes("Nama campaign") && html.includes("Semua waktu") && html.includes("Semua status")
      && html.includes(">Reset</a>") && !/>Filter<\/button>/.test(html));
    check("Sticky kepala tetap", html.includes("sticky top-[65px]"));

    console.log("2) Aktivitas Marketing: judul + tombol Input Aktivitas");
    html = await get(`/marketing/campaigns?tab=aktivitas`, cookie);
    check("Judul Aktivitas Marketing + tombol + Input Aktivitas",
      html.includes(">Aktivitas Marketing</h1>") && html.includes("+ Input Aktivitas"));
    check("Form pop-up belum dirender sebelum dibuka", !html.includes("Simpan aktivitas"));
    check("Filter compact tetap: Cari + Semua waktu + Kategori + Reset",
      html.includes("Nama aktivitas") && html.includes("Semua waktu") && html.includes("Semua kategori") && html.includes(">Reset</a>"));

    console.log("3) Bawaan tanpa tab = Campaign & Promosi; tautan lama tab=input membuka Aktivitas + pop-up");
    html = await get(`/marketing/campaigns`, cookie);
    check("Tanpa tab membuka Campaign & Promosi", html.includes(">Campaign &amp; Promosi</h1>") && html.includes("+ Input Campaign"));
    html = await get(`/marketing/campaigns?tab=input`, cookie);
    check("tab=input lama: Aktivitas + pop-up Input Aktivitas terbuka",
      html.includes(">Aktivitas Marketing</h1>") && html.includes("Input Aktivitas Marketing")
      && html.includes("Nama Aktivitas") && html.includes("Simpan aktivitas") && html.includes(">Batal<"));
    html = await get(`/marketing/campaigns?tab=aktivitas&input=1`, cookie);
    check("input=1: pop-up Input Aktivitas terbuka", html.includes("Simpan aktivitas") && html.includes("Kategori Tujuan"));

    console.log("4) Target Desember utuh");
    const [target] = await db.select().from(schema.salesTargets)
      .where(and(eq(schema.salesTargets.period, "2026-12"), eq(schema.salesTargets.targetScope, "perusahaan")));
    check("Target Desember Rp35jt = New Rp5jt + Eksisting Rp30jt",
      !!target && target.target === 35000000 && target.targetNew === 5000000 && target.targetExisting === 30000000,
      JSON.stringify(target ?? null));
  } finally {
    await db.delete(schema.sessions).where(eq(schema.sessions.id, token));
  }
  console.log(`\nHasil: ${passed} lolos, ${failed} gagal`);
  if (failed > 0) process.exit(1);
}

main().catch((e) => { console.error(e); process.exit(1); });
