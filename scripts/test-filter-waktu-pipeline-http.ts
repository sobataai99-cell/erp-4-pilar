/**
 * Uji HTTP filter waktu semua pipeline (Amir 2026-12-19): selain search,
 * semua pipeline filter waktu — satu kotak bulan-tahun compact
 * (Semua waktu / Des 2026, diklik membuka kalender tahunan, klik bulan langsung jalan tanpa tombol
 * Filter), menyaring tanggal lead masuk. Keadaan bertentangan
 * (waktu=semua bersama periode) dibaca Semua waktu, bulan dibersihkan.
 * Server harus sudah jalan: npm run build && npx next start -p 3105
 * Jalankan: BASE_URL=http://localhost:3105 npx tsx --env-file=.env.local scripts/test-filter-waktu-pipeline-http.ts
 * Membuat 2 lead uji (Nov + Des 2026) + 1 sesi agus, membersihkan di akhir,
 * dan memverifikasi target Desember utuh.
 */
import { config } from "dotenv";
config({ path: ".env.local" });
import { and, eq, inArray } from "drizzle-orm";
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
  const [agus] = await db.select().from(schema.users).where(eq(schema.users.username, "agus"));
  if (!agus) throw new Error("pengguna agus tidak ditemukan");
  const token = randomBytes(32).toString("hex");
  await db.insert(schema.sessions).values({ id: token, companyId: 1, userId: agus.id, expiresAt: new Date(Date.now() + 3600_000) });
  const cookie = `erp-session=${token}`;
  const ids = ["LD-991", "LD-992"];
  const stamp = Date.now().toString(36);
  const nameNov = `Lead Uji Waktu Nov ${stamp}`;
  const nameDes = `Lead Uji Waktu Des ${stamp}`;
  await db.insert(schema.leads).values([
    { id: ids[0], companyId: 1, name: nameNov, source: "WhatsApp", phone: "081990000001", stage: "kualifikasi", value: 1000, createdAt: new Date("2026-11-15T03:00:00Z") },
    { id: ids[1], companyId: 1, name: nameDes, source: "WhatsApp", phone: "081990000002", stage: "kualifikasi", value: 2000, createdAt: new Date("2026-12-15T03:00:00Z") },
  ]);
  try {
    console.log("1) Lead & Pipeline Marketing — Daftar");
    let html = await get(`/marketing/leads?q=${encodeURIComponent("Lead Uji Waktu")}`, cookie);
    check("Semua waktu (bawaan): dua lead tampil", html.includes(nameNov) && html.includes(nameDes));
    check("Satu kotak bulan-tahun: Semua waktu, diklik membuka kalender, tanpa strip bulan/select/month lama",
      html.includes("Semua waktu") && html.includes('aria-haspopup="dialog"') && !html.includes(">Jan<") && !html.includes('type="month"') && !html.includes("Bulan tertentu"));
    html = await get(`/marketing/leads?q=${encodeURIComponent("Lead Uji Waktu")}&waktu=semua&periode=2026-11`, cookie);
    check("Bertentangan waktu=semua+periode: dibaca Semua waktu, dua lead tampil", html.includes(nameNov) && html.includes(nameDes));
    html = await get(`/marketing/leads?q=${encodeURIComponent("Lead Uji Waktu")}&periode=2026-11`, cookie);
    check("Periode saja: otomatis bulan tertentu, hanya lead Nov", html.includes(nameNov) && !html.includes(nameDes));
    html = await get(`/marketing/leads?q=${encodeURIComponent("Lead Uji Waktu")}&waktu=periode&periode=2026-11`, cookie);
    check("Periode 2026-11: hanya lead Nov + kotak menampilkan Nov 2026", html.includes(nameNov) && !html.includes(nameDes) && html.includes("Nov 2026"));
    html = await get(`/marketing/leads?waktu=periode&periode=2026-12&q=${encodeURIComponent(nameNov)}`, cookie);
    check("Search + waktu bersama: Nov dicari di Des = kosong", html.includes("Tidak ada lead yang cocok dengan filter."));

    console.log("2) Lead & Pipeline Marketing — tab Pipeline");
    html = await get(`/marketing/leads?view=pipeline&tahap=kualifikasi&q=${encodeURIComponent("Lead Uji Waktu")}`, cookie);
    check("Pipeline semua waktu: dua lead tampil", html.includes(nameNov) && html.includes(nameDes));
    html = await get(`/marketing/leads?view=pipeline&tahap=kualifikasi&q=${encodeURIComponent("Lead Uji Waktu")}&waktu=periode&periode=2026-12`, cookie);
    check("Pipeline periode 2026-12: hanya lead Des", html.includes(nameDes) && !html.includes(nameNov));

    console.log("3) Pipeline & Follow-up Sales");
    html = await get(`/sales/pipeline?q=${encodeURIComponent("Lead Uji Waktu")}`, cookie);
    check("Sales semua waktu: dua lead tampil + search ada", html.includes(nameNov) && html.includes(nameDes) && html.includes("Semua waktu"));
    html = await get(`/sales/pipeline?q=${encodeURIComponent("Lead Uji Waktu")}&waktu=periode&periode=2026-11`, cookie);
    check("Sales periode 2026-11: hanya lead Nov", html.includes(nameNov) && !html.includes(nameDes));
    html = await get(`/sales/pipeline?waktu=periode&periode=2026-11&kategori=eksisting&q=${encodeURIComponent("Lead Uji Waktu")}`, cookie);
    check("Waktu + kategori bersama: lead New tersaring", !html.includes(nameNov) && !html.includes(nameDes));
  } finally {
    await db.delete(schema.leads).where(inArray(schema.leads.id, ids));
    await db.delete(schema.sessions).where(eq(schema.sessions.id, token));
    const left = await db.select().from(schema.leads).where(inArray(schema.leads.id, ids));
    check("Cleanup lead uji bersih", left.length === 0);
    const [target] = await db.select().from(schema.salesTargets)
      .where(and(eq(schema.salesTargets.period, "2026-12"), eq(schema.salesTargets.targetScope, "perusahaan")));
    check("Target Desember utuh Rp35jt = New Rp5jt + Eksisting Rp30jt",
      !!target && target.target === 35000000 && target.targetNew === 5000000 && target.targetExisting === 30000000,
      JSON.stringify(target ?? null));
  }
  console.log(`\n${passed} lolos, ${failed} gagal`);
  if (failed > 0) process.exit(1);
}
main().catch((e) => { console.error(e); process.exit(1); });
