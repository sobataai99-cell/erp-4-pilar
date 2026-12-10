/**
 * Uji HTTP penggabungan Pipeline ke Lead & Pipeline (lawan server lokal + database asli).
 * Server harus sudah jalan:  npm run build && npx next start -p 3100
 * Jalankan:  BASE_URL=http://localhost:3100 npx tsx --env-file=.env.local scripts/test-leads-merge-http.ts
 * Membuat 1 sesi login agus, lalu membersihkannya di akhir. Tidak membuat/mengubah data lead.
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

async function get(path: string, cookie: string): Promise<string> {
  const res = await fetch(`${BASE}${path}`, { headers: { cookie }, redirect: "manual" });
  if (res.status >= 300 && res.status < 400) throw new Error(`redirect ${res.status} ke ${res.headers.get("location")} untuk ${path}`);
  if (!res.ok) throw new Error(`HTTP ${res.status} untuk ${path}`);
  return await res.text();
}

async function getRaw(path: string, cookie = "") {
  return fetch(`${BASE}${path}`, { headers: cookie ? { cookie } : {}, redirect: "manual" });
}

async function main() {
  if (!db) throw new Error("DATABASE_URL belum diisi di .env.local");

  // ── Tanpa login: route terlindungi ──────────────────────────────────
  console.log("0) Tanpa login");
  const r0 = await getRaw("/marketing/leads");
  check("leads tanpa login dialihkan ke /login", r0.status >= 300 && r0.status < 400 && String(r0.headers.get("location") ?? "").includes("/login"), `status ${r0.status}`);
  const r0b = await getRaw("/marketing/pipeline");
  check("pipeline lama tanpa login dialihkan ke /login", r0b.status >= 300 && r0b.status < 400 && String(r0b.headers.get("location") ?? "").includes("/login"), `status ${r0b.status}`);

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
  const baseLeads = await db.select().from(schema.leads);
  const baseCount = baseLeads.length; // jumlah contoh dibaca dari database, jangan hardcode
  const baruCount = baseLeads.filter((l) => l.stage === "baru").length;

  try {
    // ── 1) Tampilan Daftar (default) tidak berubah ───────────────────
    console.log("1) Tampilan Daftar (default)");
    const daftar = (await get("/marketing/leads", cookie)).replace(/<!-- -->/g, "");
    check("tab Daftar + Pipeline tampil", daftar.includes(">Daftar<") && daftar.includes(">Pipeline<"));
    check("tab Daftar aktif", daftar.includes('href="/marketing/leads"') && daftar.includes('aria-selected="true"'));
    check("form Tambah lead baru di atas", daftar.indexOf("Tambah lead baru") > -1 && daftar.indexOf("Tambah lead baru") < daftar.indexOf("Daftar lead"));
    check("field Sumber wajib", daftar.includes("Sumber *") && daftar.includes("Pilih sumber"));
    check("filter + pagination ada", daftar.includes('name="q"') && daftar.includes("Sebelumnya") && daftar.includes("Berikutnya"));
    check("lead contoh tampil", daftar.includes("Ibu Sari") && daftar.includes("Dedi Kurniawan"));

    // ── 2) Tampilan Pipeline ──────────────────────────────────────────
    console.log("2) Tampilan Pipeline");
    const pipe = (await get("/marketing/leads?view=pipeline", cookie)).replace(/<!-- -->/g, "");
    check("ringkasan Lead aktif tampil", pipe.includes("Lead aktif"));
    check(`kartu Baru ${baruCount} orang`, pipe.includes(`${baruCount} orang`));
    check("total nilai Rp67.500.000", pipe.includes("67.500.000"));
    check("kartu tahap lain 0 orang", pipe.includes("0 orang"));
    check("tingkat menang - (belum ada menang/kalah)", pipe.includes("Tingkat menang"));
    check("detail default tahap Baru", pipe.includes("Detail lead — Baru"));
    check("tombol Lihat ke Daftar terfilter tahap", pipe.includes('href="/marketing/leads?view=daftar&amp;tahap=baru"') || pipe.includes('href="/marketing/leads?view=daftar&tahap=baru"'));
    check("tab Pipeline aktif", pipe.includes('href="/marketing/leads?view=pipeline"'));

    // ── 3) Pilih tahap lain ───────────────────────────────────────────
    console.log("3) Pilih tahap");
    const menang = (await get("/marketing/leads?view=pipeline&tahap=menang", cookie)).replace(/<!-- -->/g, "");
    check("tahap menang: belum ada lead", menang.includes("Belum ada lead pada tahap ini."));
    check("tahap menang: kartu Menang Dipilih", menang.includes("Dipilih"));
    const nego = (await get("/marketing/leads?view=pipeline&tahap=negosiasi", cookie)).replace(/<!-- -->/g, "");
    check("tahap negosiasi: detail Negosiasi", nego.includes("Detail lead — Negosiasi"));

    // ── 4) Route lama me-redirect ─────────────────────────────────────
    console.log("4) Redirect route lama");
    const r1 = await getRaw("/marketing/pipeline", cookie);
    check("/marketing/pipeline redirect ke leads?view=pipeline", r1.status >= 300 && r1.status < 400 && String(r1.headers.get("location") ?? "").includes("/marketing/leads?view=pipeline"), `status ${r1.status} ke ${r1.headers.get("location")}`);
    const r2 = await getRaw("/marketing/pipeline?tahap=negosiasi&page=2", cookie);
    check("redirect mempertahankan tahap+page", String(r2.headers.get("location") ?? "").includes("tahap=negosiasi") && String(r2.headers.get("location") ?? "").includes("page=2"), `ke ${r2.headers.get("location")}`);

    // ── 5) Sidebar & halaman Marketing tanpa entri Pipeline ──────────
    console.log("5) Navigasi tanpa Pipeline Penjualan");
    check("sidebar tidak menautkan /marketing/pipeline", !daftar.includes('href="/marketing/pipeline"'));
    const marketing = (await get("/marketing", cookie)).replace(/<!-- -->/g, "");
    check("halaman Marketing tidak menautkan /marketing/pipeline", !marketing.includes('href="/marketing/pipeline"'));
    check("halaman Marketing masih menampilkan Lead & Pipeline", marketing.includes("Lead &amp; Pipeline") || marketing.includes("Lead & Pipeline"));

    // ── 6) Daftar: Lihat dari pipeline mendarat terfilter ────────────
    console.log("6) Lihat → Daftar terfilter");
    const lihat = (await get("/marketing/leads?view=daftar&tahap=baru", cookie)).replace(/<!-- -->/g, "");
    check(`daftar terfilter tahap baru menampilkan ${baruCount} lead`, lihat.includes("Ibu Sari") && lihat.includes(`Menampilkan 1–${baruCount} dari ${baruCount} lead`));
  } finally {
    await db.delete(schema.sessions).where(eq(schema.sessions.id, token));
    const sisa = await db.select().from(schema.leads);
    check("lead contoh utuh", sisa.length === baseCount, `dapat ${sisa.length}`);
  }

  console.log(`\nHasil: ${passed} lolos, ${failed} gagal.`);
  if (failed > 0) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
