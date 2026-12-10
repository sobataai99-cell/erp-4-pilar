/**
 * Uji HTTP sortir + kolom Tanggal di /marketing/leads (lawan server lokal + database asli).
 * Server harus sudah jalan:  npm run build && npx next start -p 3100
 * Jalankan:  BASE_URL=http://localhost:3100 npx tsx --env-file=.env.local scripts/test-leads-sort-http.ts
 * Membuat 31 lead uji + 1 sesi login agus, lalu membersihkannya di akhir.
 * Jumlah contoh dibaca dari database (saat ini 6 lead), jangan hardcode.
 * Urutan yang diharapkan dihitung dari database sendiri (ORDER BY yang sama
 * seperti aplikasi) — bukan dari tebakan urutan di skrip.
 */
import { config } from "dotenv";
config({ path: ".env.local" });
import { asc, desc, eq, ilike } from "drizzle-orm";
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

async function get(path: string, cookie: string): Promise<string> {
  const res = await fetch(`${BASE}${path}`, { headers: { cookie }, redirect: "manual" });
  if (res.status >= 300 && res.status < 400) throw new Error(`redirect ${res.status} ke ${res.headers.get("location")} untuk ${path}`);
  if (!res.ok) throw new Error(`HTTP ${res.status} untuk ${path}`);
  return await res.text();
}

/** ID lead dalam urutan baris tabel (sel ID memakai font-mono). */
function idsInTable(html: string): string[] {
  const clean = html.replace(/<!-- -->/g, "");
  return [...clean.matchAll(/font-mono text-xs">([A-Za-z0-9-]+)</g)].map((m) => m[1]);
}

const COLS = {
  id: schema.leads.id,
  nama: schema.leads.name,
  sumber: schema.leads.source,
  tahap: schema.leads.stage,
  nilai: schema.leads.value,
  tanggal: schema.leads.createdAt,
} as const;
type SortKey = keyof typeof COLS;

/** Urutan yang diharapkan langsung dari database (ORDER BY yang sama seperti aplikasi). */
async function expectedOrder(col: SortKey, dir: "asc" | "desc"): Promise<string[]> {
  if (!db) throw new Error("DATABASE_URL belum diisi di .env.local");
  const rows = await db
    .select({ id: schema.leads.id })
    .from(schema.leads)
    .orderBy(dir === "asc" ? asc(COLS[col]) : desc(COLS[col]), asc(schema.leads.id));
  return rows.map((r) => r.id);
}

const WORDS = [
  "apel", "Apel", "zebra", "Zebra", "mangga", "Mangga", "budi", "Budi",
  "citra", "Citra", "duren", "Duren", "elang", "Elang", "fikri", "Fikri",
  "gajah", "Gajah", "harimau", "Harimau", "ikan", "Ikan", "jerapah", "Jerapah",
  "kucing", "Kucing", "lembu", "Lembu", "monyet", "Monyet", "nuri",
];
const SOURCES = ["WhatsApp", "Instagram", "Referral", "Pameran", "Walk-in", "TikTok"];
const STAGES = ["baru", "kualifikasi", "penawaran", "negosiasi", "menang", "kalah"] as const;

async function main() {
  if (!db) throw new Error("DATABASE_URL belum diisi di .env.local");

  // ── Sesi login agus (Marketing & Sales) ─────────────────────────────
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

  // ── Baseline dari database ──────────────────────────────────────────
  const baseRows = await db.select().from(schema.leads);
  const base = baseRows.length;

  // ── 31 lead uji: nama campur huruf besar/kecil, nilai & tanggal beda ──
  const testIds: string[] = [];
  for (let i = 0; i < 31; i++) {
    const id = `LD-S${String(i + 1).padStart(2, "0")}`;
    testIds.push(id);
    await db.insert(schema.leads).values({
      id,
      companyId: 1,
      name: `UjiSort ${WORDS[i]} ${String(i + 1).padStart(2, "0")}`,
      source: SOURCES[i % SOURCES.length],
      phone: `081955500${String(100 + i)}`,
      email: "",
      address: "",
      notes: "",
      stage: i === 0 ? "menang" : STAGES[i % STAGES.length],
      value: (i + 1) * 50000,
      campaignId: "",
      // i=30: 5 Jan 2026 17:30 UTC = 6 Jan 2026 00:30 WIB (uji zona waktu).
      createdAt: i === 30 ? new Date(Date.UTC(2026, 0, 5, 17, 30, 0)) : new Date(Date.UTC(2026, 0, 1 + (i % 30), 10, 0, 0)),
    });
  }
  const total = base + 31;

  try {
    // ── 1) Default: tanggal terbaru dulu ──────────────────────────────
    console.log("1) Default = tanggal terbaru dulu");
    const def = await get("/marketing/leads?perPage=100", cookie);
    const defIds = idsInTable(def);
    const expDef = await expectedOrder("tanggal", "desc");
    check(`default menampilkan ${total} lead`, defIds.length === total, `dapat ${defIds.length}`);
    check("default urut tanggal menurun (LD-006 terbaru di atas)", JSON.stringify(defIds) === JSON.stringify(expDef), `atas: ${defIds.slice(0, 3).join(",")}`);
    check("kolom Tanggal tampil", def.includes("Tanggal"));
    check("tanggal LD-006 tampil 11 Des 2026 (zona WIB)", def.includes("11 Des 2026"));
    check("tanggal 5 Jan 2026 tampil", def.includes("5 Jan 2026"));
    check("tanggal 6 Jan 2026 tampil (lead 00:30 WIB)", def.includes("6 Jan 2026"));

    // ── 2) Sort tiap kolom naik & turun = urutan database ─────────────
    console.log("2) Sort tiap kolom (server)");
    for (const key of Object.keys(COLS) as SortKey[]) {
      for (const dir of ["asc", "desc"] as const) {
        const html = await get(`/marketing/leads?sort=${key}&dir=${dir}&perPage=100`, cookie);
        const ids = idsInTable(html);
        const exp = await expectedOrder(key, dir);
        check(`sort ${key} ${dir} sama dengan database`, JSON.stringify(ids) === JSON.stringify(exp), `atas: ${ids.slice(0, 3).join(",")}`);
      }
    }

    // ── 3) Panah penanda arah ─────────────────────────────────────────
    console.log("3) Panah arah sort");
    const ascHtml = (await get("/marketing/leads?sort=nama&dir=asc", cookie)).replace(/<!-- -->/g, "");
    check("sort nama naik menampilkan panah bawah ↓", ascHtml.includes("↓"));
    check("tautan judul Nama di halaman naik mengarah ke turun", ascHtml.includes("sort=nama") && ascHtml.includes("dir=desc"));
    const descHtml = (await get("/marketing/leads?sort=nama&dir=desc", cookie)).replace(/<!-- -->/g, "");
    check("sort nama turun menampilkan panah atas ↑", descHtml.includes("↑"));

    // ── 4) Sort bertahan saat pindah halaman ──────────────────────────
    console.log("4) Sort + pagination");
    const p1 = await get("/marketing/leads?sort=nilai&dir=desc&perPage=25", cookie);
    const p1Ids = idsInTable(p1);
    const expNilai = await expectedOrder("nilai", "desc");
    check("halaman 1 sort nilai turun = 25 teratas database", JSON.stringify(p1Ids) === JSON.stringify(expNilai.slice(0, 25)), `atas: ${p1Ids.slice(0, 3).join(",")}`);
    check("tautan halaman 2 membawa sort+dir", p1.includes("sort=nilai") && p1.includes("dir=desc") && p1.includes("page=2"));
    const p2 = await get("/marketing/leads?sort=nilai&dir=desc&perPage=25&page=2", cookie);
    const p2Ids = idsInTable(p2);
    check("halaman 2 melanjutkan urutan nilai turun", JSON.stringify(p2Ids) === JSON.stringify(expNilai.slice(25)), `dapat ${p2Ids.length} baris`);

    // ── 5) Filter + sort berpadu ──────────────────────────────────────
    console.log("5) Filter + sort");
    const f = await get("/marketing/leads?q=UjiSort&sort=nilai&dir=asc&perPage=100", cookie);
    const fIds = idsInTable(f);
    const fRows = await db
      .select({ id: schema.leads.id })
      .from(schema.leads)
      .where(ilike(schema.leads.name, "%UjiSort%"))
      .orderBy(asc(schema.leads.value), asc(schema.leads.id));
    const fExp = fRows.map((r) => r.id);
    check("filter UjiSort + sort nilai naik = 31 lead uji terurut", fIds.length === 31 && JSON.stringify(fIds) === JSON.stringify(fExp), `dapat ${fIds.length}`);
    check("form filter mempertahankan sort (hidden input)", f.includes('name="sort" value="nilai"') && f.includes('name="dir" value="asc"'));

    // ── 6) Sort tidak dikenal → default tanggal terbaru ───────────────
    console.log("6) Sort tidak dikenal");
    const bad = await get("/marketing/leads?sort=ngawur&perPage=100", cookie);
    check("sort=ngawur kembali ke default tanggal menurun", JSON.stringify(idsInTable(bad)) === JSON.stringify(expDef));

    // ── 7) Pilihan jumlah tampil baru ─────────────────────────────────
    console.log("7) Tampil per halaman 500/1000/Semua data");
    const all = await get("/marketing/leads?perPage=all&sort=nilai&dir=asc", cookie);
    const allIds = idsInTable(all);
    const expNilaiAsc = await expectedOrder("nilai", "asc");
    check(`perPage=all menampilkan semua ${total} lead terurut`, allIds.length === total && JSON.stringify(allIds) === JSON.stringify(expNilaiAsc), `dapat ${allIds.length}`);
    check("perPage=all: teks Semua data, tanpa tombol halaman", all.includes("Semua data") && !all.includes(">Sebelumnya<") && !all.includes(">Berikutnya<"));
    check("perPage=all terbawa di tautan judul kolom", all.includes("perPage=all"));
    const p500 = await get("/marketing/leads?perPage=500", cookie);
    check("perPage=500 menampilkan semua lead", idsInTable(p500).length === total);
    check("opsi 500/1000/Semua data ada di dropdown", p500.includes('value="500"') && p500.includes('value="1000"') && p500.includes('value="all"'));

    // ── 8) Regresi: Jadikan Customer + ubah tahap tetap jalan ────────
    console.log("8) Regresi Daftar");
    check("tombol Jadikan Customer muncul (lead menang)", def.includes("Jadikan Customer"));
    check("dropdown ubah tahap ada", def.includes('aria-label="Ubah tahap"'));
    check("filter + pagination tetap ada", def.includes('name="q"') && def.includes("Sebelumnya"));
  } finally {
    // ── Cleanup ───────────────────────────────────────────────────────
    console.log("Cleanup: hapus 31 lead uji + sesi uji");
    for (const id of testIds) await db.delete(schema.leads).where(eq(schema.leads.id, id));
    await db.delete(schema.sessions).where(eq(schema.sessions.id, token));
    const sisa = await db.select().from(schema.leads);
    check(`${base} lead contoh tersisa`, sisa.length === base, `dapat ${sisa.length}`);
  }

  console.log(`\nHasil: ${passed} lolos, ${failed} gagal.`);
  if (failed > 0) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
