/**
 * Uji HTTP halaman /marketing/leads (lawan server lokal + database asli).
 * Server harus sudah jalan:  npm run build && npx next start -p 3100
 * Jalankan:  BASE_URL=http://localhost:3100 npx tsx --env-file=.env.local scripts/test-leads-http.ts
 * Membuat 26 lead uji + 1 sesi login agus, lalu membersihkannya di akhir.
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

/** ID lead dalam urutan baris tabel (sel ID memakai font-mono). */
function idsInTable(html: string): string[] {
  const clean = html.replace(/<!-- -->/g, "");
  return [...clean.matchAll(/font-mono text-xs">([A-Za-z0-9-]+)</g)].map((m) => m[1]);
}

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

  // ── 26 lead uji ─────────────────────────────────────────────────────
  const baseRows = await db.select().from(schema.leads);
  const base = baseRows.length; // jumlah contoh dibaca dari database, jangan hardcode
  const total = base + 26;
  const sources = ["WhatsApp", "Instagram", "Referral", "Pameran", "Walk-in", "TikTok"];
  const stages = ["baru", "kualifikasi", "penawaran", "negosiasi", "menang", "kalah"] as const;
  const testIds: string[] = [];
  for (let i = 0; i < 26; i++) {
    const id = `LD-9${String(10 + i)}`; // LD-910..LD-935
    testIds.push(id);
    await db.insert(schema.leads).values({
      id,
      companyId: 1,
      name: i === 0 ? "Zebra Uji Cari" : `Lead Uji ${i}`,
      source: sources[i % sources.length],
      phone: `08190000${String(100 + i)}`,
      email: "",
      address: i === 0 ? "Jl. Zebra No. 1" : "",
      notes: "",
      stage: stages[i % stages.length],
      value: 100000,
      campaignId: "",
    });
  }
  // LD-910 (Zebra) jadi tahap menang supaya tombol Jadikan Customer muncul.
  await db.update(schema.leads).set({ stage: "menang" }).where(eq(schema.leads.id, "LD-910"));

  try {
    // ── 1) Tata letak: form di atas, daftar di bawah ──────────────────
    console.log("1) Tata letak + filter + tombol");
    const html = await get("/marketing/leads", cookie);
    const clean = html.replace(/<!-- -->/g, ""); // React menyisipkan komentar antar ekspresi JSX
    const formIdx = clean.indexOf("Tambah lead baru");
    const listIdx = clean.indexOf("Daftar lead");
    check("form Tambah lead baru tampil", formIdx > -1);
    check("form di ATAS daftar", formIdx > -1 && listIdx > -1 && formIdx < listIdx);
    check("field Alamat ada di form", clean.includes('name="address"'));
    check("field Nama + Telepon wajib", (clean.match(/required=""/g) ?? []).length >= 2);
    check("filter cari ada", clean.includes('name="q"'));
    check("filter sumber dropdown ada", clean.includes('name="sumber"'));
    check("filter tahap dropdown ada", clean.includes('name="tahap"'));
    check("pemilih jumlah tampil ada", clean.includes('name="perPage"') && clean.includes("100 data"));
    check("tombol Jadikan Customer muncul (lead menang)", clean.includes("Jadikan Customer"));
    check("tombol Reset filter ada", clean.includes(">Reset<"));
    check("navigasi halaman ada", clean.includes("Sebelumnya") && clean.includes("Berikutnya"));

    // ── 2) Pencarian ──────────────────────────────────────────────────
    console.log("2) Filter pencarian");
    const cari = (await get("/marketing/leads?q=Zebra", cookie)).replace(/<!-- -->/g, "");
    check("cari 'Zebra' menampilkan lead itu", cari.includes("Zebra Uji Cari"));
    check("cari 'Zebra' menyembunyikan lead lain", !cari.includes("081234567890") && !cari.includes("081298765432")); // nama customer tetap ada di dropdown referral

    // ── 3) Filter sumber & tahap ──────────────────────────────────────
    console.log("3) Filter sumber & tahap");
    const ig = (await get("/marketing/leads?sumber=Instagram", cookie)).replace(/<!-- -->/g, "");
    check("filter Instagram menampilkan Dedi Kurniawan", ig.includes("Dedi Kurniawan"));
    check("filter Instagram menyembunyikan Walk-in", !ig.includes("Toko Bangunan Maju"));
    const menang = (await get("/marketing/leads?tahap=menang", cookie)).replace(/<!-- -->/g, "");
    check("filter menang menampilkan Zebra", menang.includes("Zebra Uji Cari"));
    check("filter menang menyembunyikan penawaran", !menang.includes("081298765432"));

    // ── 4) Pagination ─────────────────────────────────────────────────
    console.log("4) Pagination");
    const p1 = (await get("/marketing/leads?perPage=25", cookie)).replace(/<!-- -->/g, "");
    check(`halaman 1: Menampilkan 1–25 dari ${total} lead`, p1.includes(`Menampilkan 1–25 dari ${total} lead`));
    check("halaman 1 ada tautan ke halaman 2", p1.includes("page=2"));
    const p2 = (await get("/marketing/leads?perPage=25&page=2", cookie)).replace(/<!-- -->/g, "");
    check(`halaman 2: Menampilkan 26–${total} dari ${total} lead`, p2.includes(`Menampilkan 26–${total} dari ${total} lead`));
    const p1Ids = idsInTable(p1);
    const p2Ids = idsInTable(p2);
    check("halaman 2 tidak mengulang lead halaman 1", p1Ids.length > 0 && p1Ids.every((id) => !p2Ids.includes(id)));
    check("halaman 2 menampilkan Ibu Sari (lead lama, urutan tanggal terbaru)", p2.includes("Ibu Sari"));
    const p100 = (await get("/marketing/leads?perPage=100", cookie)).replace(/<!-- -->/g, "");
    check(`perPage=100: Menampilkan 1–${total} dari ${total} lead`, p100.includes(`Menampilkan 1–${total} dari ${total} lead`));
    const pDefault = (await get("/marketing/leads", cookie)).replace(/<!-- -->/g, "");
    check(`default 50: Menampilkan 1–${total} dari ${total} lead`, pDefault.includes(`Menampilkan 1–${total} dari ${total} lead`));
  } finally {
    // ── Cleanup ───────────────────────────────────────────────────────
    console.log("Cleanup: hapus 26 lead uji + sesi uji");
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
