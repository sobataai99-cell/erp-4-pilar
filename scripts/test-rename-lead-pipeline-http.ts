/**
 * Uji HTTP ganti nama modul "Leads & CRM" -> "Lead & Pipeline"
 * (lawan server lokal + database asli).
 * Server harus sudah jalan:  npm run build && npx next start -p 3100
 * Jalankan:  BASE_URL=http://localhost:3100 npx tsx --env-file=.env.local scripts/test-rename-lead-pipeline-http.ts
 * Membuat sesi login agus + rina + hartono, lalu membersihkannya di akhir.
 * Tidak membuat/mengubah data lead.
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

function noOldName(html: string): boolean {
  return !html.includes("Leads & CRM") && !html.includes("Leads &amp; CRM");
}

async function sessionFor(username: string): Promise<{ token: string; cookie: string }> {
  if (!db) throw new Error("DATABASE_URL belum diisi di .env.local");
  const [user] = await db.select().from(schema.users).where(eq(schema.users.username, username));
  if (!user) throw new Error(`pengguna ${username} tidak ditemukan`);
  const token = randomBytes(32).toString("hex");
  await db.insert(schema.sessions).values({
    id: token,
    companyId: 1,
    userId: user.id,
    expiresAt: new Date(Date.now() + 60 * 60 * 1000),
  });
  return { token, cookie: `erp-session=${token}` };
}

async function sessionForOwner(): Promise<{ token: string; cookie: string }> {
  // Owner dulu bernama "hartono"; sejak 2026-12-10 username-nya "amirur"
  // (diganti sendiri lewat fitur ubah username). Cari lewat role, bukan nama.
  if (!db) throw new Error("DATABASE_URL belum diisi di .env.local");
  const [user] = await db.select().from(schema.users).where(eq(schema.users.role, "Owner"));
  if (!user) throw new Error("pengguna Owner tidak ditemukan");
  const token = randomBytes(32).toString("hex");
  await db.insert(schema.sessions).values({
    id: token,
    companyId: 1,
    userId: user.id,
    expiresAt: new Date(Date.now() + 60 * 60 * 1000),
  });
  return { token, cookie: `erp-session=${token}` };
}

async function main() {
  if (!db) throw new Error("DATABASE_URL belum diisi di .env.local");

  // Jumlah lead contoh dibaca dari database (kini 6, bukan 5).
  const baseLeads = await db.select().from(schema.leads);
  const baseCount = baseLeads.length;
  const baseBaru = baseLeads.filter((l) => l.stage === "baru").length;
  const baseValue = baseLeads.reduce((s, l) => s + (l.value ?? 0), 0);

  const agus = await sessionFor("agus");
  const rina = await sessionFor("rina");
  const hartono = await sessionForOwner();

  try {
    // ── 0) Tanpa login ────────────────────────────────────────────────
    console.log("0) Tanpa login");
    const r0 = await getRaw("/marketing/leads");
    check("leads tanpa login dialihkan ke /login", r0.status >= 300 && r0.status < 400 && String(r0.headers.get("location") ?? "").includes("/login"), `status ${r0.status}`);

    // ── 1) Halaman Lead & Pipeline (agus) ────────────────────────────
    console.log("1) Halaman /marketing/leads sebagai agus");
    const daftar = (await get("/marketing/leads", agus.cookie)).replace(/<!-- -->/g, "");
    check("judul halaman 'Lead & Pipeline'", daftar.includes("Lead &amp; Pipeline") || daftar.includes("Lead & Pipeline"));
    check("tidak ada lagi teks 'Leads & CRM' di halaman", noOldName(daftar));
    check("tab Daftar + Pipeline tetap ada", daftar.includes(">Daftar<") && daftar.includes(">Pipeline<"));
    check("form Tambah lead baru tetap di atas", daftar.indexOf("Tambah lead baru") > -1 && daftar.indexOf("Tambah lead baru") < daftar.indexOf("Daftar lead"));
    check("lead contoh tetap tampil", daftar.includes("Ibu Sari") && daftar.includes("Dedi Kurniawan"));
    const pipe = (await get("/marketing/leads?view=pipeline", agus.cookie)).replace(/<!-- -->/g, "");
    check("tab Pipeline: kartu makro tetap tampil", pipe.includes("Lead aktif") && pipe.includes(`${baseBaru} orang`) && pipe.includes(baseValue.toLocaleString("id-ID")));
    check("tab Pipeline: tidak ada teks lama", noOldName(pipe));

    // ── 2) Sidebar + halaman Marketing ───────────────────────────────
    console.log("2) Sidebar & halaman Marketing");
    const home = (await get("/", agus.cookie)).replace(/<!-- -->/g, "");
    // Sidebar adalah komponen klien: nama modul diserialisasi di payload
    // flight sebagai "Lead \u0026 Pipeline" (bukan teks HTML biasa).
    check("sidebar agus menampilkan 'Lead & Pipeline'", home.includes("Lead \\u0026 Pipeline") || home.includes("Lead &amp; Pipeline") || home.includes("Lead & Pipeline"));
    check("sidebar agus menautkan /marketing/leads", home.includes('\\"href\\":\\"/marketing/leads\\"') || home.includes('href="/marketing/leads"'));
    check("sidebar agus tanpa teks lama", noOldName(home));
    const marketing = (await get("/marketing", agus.cookie)).replace(/<!-- -->/g, "");
    check("halaman Marketing menampilkan kartu 'Lead & Pipeline'", marketing.includes("Lead &amp; Pipeline") || marketing.includes("Lead & Pipeline"));
    check("halaman Marketing tanpa teks lama", noOldName(marketing));
    const tj = (await get("/marketing/tujuh-jurus", agus.cookie)).replace(/<!-- -->/g, "");
    check("tujuh-jurus: tautan 'Lihat Lead & Pipeline'", tj.includes("Lihat Lead &amp; Pipeline") || tj.includes("Lihat Lead & Pipeline"));
    check("tujuh-jurus: tanpa teks lama", noOldName(tj));

    // ── 3) Hak akses tetap benar ─────────────────────────────────────
    console.log("3) Hak akses");
    const homeRina = (await get("/", rina.cookie)).replace(/<!-- -->/g, "");
    check("HRD (rina) tidak melihat menu 'Lead & Pipeline'", !homeRina.includes("Lead & Pipeline") && !homeRina.includes("Lead &amp; Pipeline") && !homeRina.includes("Lead \\u0026 Pipeline"));
    const akses = (await get("/pengaturan/hak-akses", hartono.cookie)).replace(/<!-- -->/g, "");
    check("matriks hak akses menampilkan 'Lead & Pipeline'", akses.includes("Lead &amp; Pipeline") || akses.includes("Lead & Pipeline"));
    check("matriks hak akses tanpa teks lama", noOldName(akses));

    // ── 4) Redirect route lama tetap jalan ───────────────────────────
    console.log("4) Redirect route lama");
    const r1 = await getRaw("/marketing/pipeline", agus.cookie);
    check("/marketing/pipeline redirect ke leads?view=pipeline", r1.status >= 300 && r1.status < 400 && String(r1.headers.get("location") ?? "").includes("/marketing/leads?view=pipeline"), `status ${r1.status}`);
  } finally {
    for (const s of [agus, rina, hartono]) {
      await db.delete(schema.sessions).where(eq(schema.sessions.id, s.token));
    }
    const sisa = await db.select().from(schema.leads);
    check("lead contoh utuh", sisa.length === baseCount, `dapat ${sisa.length}`);
    const mods = await db.select().from(schema.modules);
    check("tidak ada baris modul bernama lama", mods.filter((m) => m.name === "Leads & CRM").length === 0);
    check("dua baris modul bernama baru", mods.filter((m) => m.name === "Lead & Pipeline").length === 2, `dapat ${mods.filter((m) => m.name === "Lead & Pipeline").length}`);
  }

  console.log(`\nHasil: ${passed} lolos, ${failed} gagal.`);
  if (failed > 0) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
