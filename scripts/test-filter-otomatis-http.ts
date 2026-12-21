/**
 * Uji HTTP filter otomatis semua menu hasil audit (Amir 2026-12-21):
 * pipeline (3 tampilan), Customer, Stok, Audit Log, Distribusi Target,
 * Pajak, plus Campaign & Aktivitas Marketing — dropdown langsung jalan,
 * cari debounce/Enter, satu kotak bulan-tahun kalender tahunan, tanpa tombol
 * Filter/Tampilkan. Dashboard Campaign menyaring tanggal mulai
 * campaign, Aktivitas menyaring tanggal aktivitas dibuat.
 * Server harus sudah jalan: npm run build && npx next start -p 3105
 * Jalankan: BASE_URL=http://localhost:3105 npx tsx --env-file=.env.local scripts/test-filter-otomatis-http.ts
 * Membuat 2 campaign + 2 aktivitas uji (Nov + Des 2026) + 1 sesi Owner,
 * membersihkan di akhir, dan memverifikasi target Desember utuh.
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
/** Tombol submit berlabel Filter/Tampilkan tidak boleh ada lagi. */
function noFilterButton(html: string): boolean {
  return !/>Filter<\/button>/.test(html) && !/>Tampilkan<\/button>/.test(html);
}

async function main() {
  if (!db) throw new Error("DATABASE_URL belum diisi di .env.local");
  const users = await db.select().from(schema.users);
  const owner = users.find((u) => u.role === "Owner") ?? users[0];
  if (!owner) throw new Error("pengguna Owner tidak ditemukan");
  const token = randomBytes(32).toString("hex");
  await db.insert(schema.sessions).values({ id: token, companyId: 1, userId: owner.id, expiresAt: new Date(Date.now() + 3600_000) });
  const cookie = `erp-session=${token}`;
  const stamp = Date.now().toString(36);
  const cmpNov = `Campaign Uji Filter Nov ${stamp}`;
  const cmpDes = `Campaign Uji Filter Des ${stamp}`;
  const aktNov = `Aktivitas Uji Filter Nov ${stamp}`;
  const aktDes = `Aktivitas Uji Filter Des ${stamp}`;
  await db.insert(schema.campaigns).values([
    { id: "CMP-991", companyId: 1, name: cmpNov, campaignType: "Promo & Penjualan", startDate: "2026-11-10", endDate: "2026-11-20", status: "Aktif" },
    { id: "CMP-992", companyId: 1, name: cmpDes, campaignType: "Promo & Penjualan", startDate: "2026-12-10", endDate: "2026-12-20", status: "Dihentikan" },
  ]);
  await db.insert(schema.marketingActivities).values([
    { id: "AKT-991", companyId: 1, name: aktNov, category: "Campaign & Promosi", channel: "Instagram", cost: 0, createdAt: new Date("2026-11-15T03:00:00Z") },
    { id: "AKT-992", companyId: 1, name: aktDes, category: "Awareness & Brand Reminder", channel: "Instagram", cost: 0, createdAt: new Date("2026-12-15T03:00:00Z") },
  ]);
  try {
    console.log("1) Pipeline: tanpa tombol Filter, panel waktu + Reset tetap");
    let html = await get(`/marketing/leads`, cookie);
    check("Daftar lead: tanpa tombol Filter, panel Semua waktu ada", noFilterButton(html) && html.includes("Semua waktu") && html.includes(">Reset</a>"));
    html = await get(`/marketing/leads?view=pipeline`, cookie);
    check("Tab Pipeline: tanpa tombol Filter", noFilterButton(html) && html.includes("Semua waktu"));
    html = await get(`/sales/pipeline`, cookie);
    check("Pipeline Sales: tanpa tombol Filter", noFilterButton(html) && html.includes("Semua waktu"));
    check("Sticky: kepala menempel (judul/tab/filter) di pipeline + sales",
      html.includes("sticky top-[65px]") && html.includes("max-lg:[&amp;_h1]:text-base"));

    console.log("2) Customer, Stok, Audit Log: tanpa tombol Filter");
    html = await get(`/marketing/customers`, cookie);
    check("Customer: tanpa tombol Filter, kategori ada", noFilterButton(html) && html.includes("Kategori customer"));
    html = await get(`/marketing/customers?kategori=retail`, cookie);
    check("Customer kategori=retail: hanya Pelanggan Retail tampil", html.includes("CUST-RETAIL") && html.includes("1 pelanggan tampil"));
    html = await get(`/produksi/stock`, cookie);
    check("Stok: tanpa tombol Filter, filter gudang ada", noFilterButton(html) && html.includes("Semua gudang"));
    html = await get(`/pengaturan/audit-log`, cookie);
    check("Audit Log: tanpa tombol Filter", noFilterButton(html) && html.includes("Kata kunci"));

    console.log("3) Distribusi Target & Pajak: satu kotak bulan-tahun, tanpa input month/Tampilkan");
    html = await get(`/marketing/targets?tab=distribusi&periode=2026-12`, cookie);
    check("Distribusi: kotak Periode Des 2026, tanpa strip bulan/type=month/Tampilkan",
      html.includes("Des 2026") && html.includes('aria-haspopup="dialog"') && !html.includes(">Jan<") && !html.includes('type="month"') && noFilterButton(html));
    html = await get(`/finansial/pajak?periode=2026-12`, cookie);
    check("Pajak: kotak Periode Des 2026, tanpa strip bulan/type=month/Tampilkan",
      html.includes("Des 2026") && html.includes('aria-haspopup="dialog"') && !html.includes(">Jan<") && !html.includes('type="month"') && noFilterButton(html));

    console.log("4) Dashboard Campaign: filter waktu/status/cari");
    html = await get(`/marketing/campaigns?tab=dashboard&q=${encodeURIComponent("Campaign Uji Filter")}`, cookie);
    check("Semua waktu: dua campaign uji tampil + panel + tanpa tombol Filter",
      html.includes(cmpNov) && html.includes(cmpDes) && html.includes("Semua waktu") && noFilterButton(html));
    check("Bar satu baris: Cari → kotak Waktu → Status → Reset sejajar",
      html.indexOf("Nama campaign") < html.indexOf('aria-haspopup="dialog"') &&
      html.indexOf('aria-haspopup="dialog"') < html.indexOf("Semua status") &&
      html.indexOf("Semua status") < html.indexOf(">Reset</a>"));
    check("Sticky Campaign: kepala menempel + statistik menyusut di HP (geser samping)",
      html.includes("sticky top-[65px]") && html.includes("overflow-x-auto") && html.includes("min-w-[7.5rem]"));
    html = await get(`/marketing/campaigns?tab=dashboard&q=${encodeURIComponent("Campaign Uji Filter")}&waktu=periode&periode=2026-11`, cookie);
    check("Periode 2026-11: hanya campaign Nov (tanggal mulai)", html.includes(cmpNov) && !html.includes(cmpDes));
    html = await get(`/marketing/campaigns?tab=dashboard&q=${encodeURIComponent("Campaign Uji Filter")}&status=dihentikan`, cookie);
    check("Status dihentikan: hanya campaign Des", html.includes(cmpDes) && !html.includes(cmpNov));

    console.log("5) Aktivitas Marketing: filter waktu/kategori/cari");
    html = await get(`/marketing/campaigns?tab=aktivitas&q=${encodeURIComponent("Aktivitas Uji Filter")}`, cookie);
    check("Semua waktu: dua aktivitas uji tampil + panel + tanpa tombol Filter",
      html.includes(aktNov) && html.includes(aktDes) && html.includes("Semua waktu") && noFilterButton(html));
    html = await get(`/marketing/campaigns?tab=aktivitas&q=${encodeURIComponent("Aktivitas Uji Filter")}&waktu=periode&periode=2026-12`, cookie);
    check("Periode 2026-12: hanya aktivitas Des (tanggal dibuat)", html.includes(aktDes) && !html.includes(aktNov));
    html = await get(`/marketing/campaigns?tab=aktivitas&q=${encodeURIComponent("Aktivitas Uji Filter")}&kategori=${encodeURIComponent("Campaign & Promosi")}`, cookie);
    check("Kategori Campaign & Promosi: hanya aktivitas Nov", html.includes(aktNov) && !html.includes(aktDes));
  } finally {
    await db.delete(schema.marketingActivities).where(inArray(schema.marketingActivities.id, ["AKT-991", "AKT-992"]));
    await db.delete(schema.campaigns).where(inArray(schema.campaigns.id, ["CMP-991", "CMP-992"]));
    await db.delete(schema.sessions).where(eq(schema.sessions.id, token));
    const leftC = await db.select().from(schema.campaigns).where(inArray(schema.campaigns.id, ["CMP-991", "CMP-992"]));
    const leftA = await db.select().from(schema.marketingActivities).where(inArray(schema.marketingActivities.id, ["AKT-991", "AKT-992"]));
    check("Cleanup campaign + aktivitas uji bersih", leftC.length === 0 && leftA.length === 0);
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
