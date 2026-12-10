/**
 * Uji HTTP halaman /marketing/pipeline (lawan server lokal + database asli).
 * Server harus sudah jalan:  npm run build && npx next start -p 3100
 * Jalankan:  BASE_URL=http://localhost:3100 npx tsx --env-file=.env.local scripts/test-pipeline-http.ts
 * Membuat 55 lead uji + 1 sesi login agus, lalu membersihkannya di akhir.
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

  // ── 55 lead uji tahap "baru" @ Rp100.000 ────────────────────────────
  // 5 lead contoh + 55 uji = 60 orang, Rp67.500.000 + Rp5.500.000 = Rp73.000.000.
  const testIds: string[] = [];
  for (let i = 0; i < 55; i++) {
    const id = `LD-9${String(40 + i)}`; // LD-940..LD-994
    testIds.push(id);
    await db.insert(schema.leads).values({
      id,
      companyId: 1,
      name: `Lead Uji Pipeline ${i}`,
      source: "WhatsApp",
      phone: `08195555${String(100 + i)}`,
      email: "",
      address: "",
      notes: "",
      stage: "baru",
      value: 100000,
      campaignId: "",
    });
  }

  try {
    // ── 1) Tanpa login dialihkan ke /login ────────────────────────────
    console.log("1) Route terlindungi");
    const anon = await fetch(`${BASE}/marketing/pipeline`, { redirect: "manual" });
    check("Tanpa login → redirect ke /login", anon.status >= 300 && anon.status < 400 && String(anon.headers.get("location") ?? "").includes("/login"), `dapat ${anon.status} → ${anon.headers.get("location")}`);

    // ── 2) Dashboard makro + ringkasan ───────────────────────────────
    console.log("2) Dashboard makro + ringkasan");
    const html = await get("/marketing/pipeline", cookie);
    const clean = html.replace(/<!-- -->/g, "");
    check("Subtitle baru tampil", clean.includes("Ringkasan per tahap"), "");
    check("Kanban lama hilang (subtitle lama tidak ada)", !clean.includes("Papan tahap penjualan"), "");
    check("Teks kosong kanban lama tidak ada", !clean.includes("Tidak ada lead di tahap ini."), "");
    check("Lead aktif: 60 lead", clean.includes("60 lead"), "");
    check("Total nilai pipeline: Rp 73.000.000", clean.includes("Rp 73.000.000"), "");
    check("Nilai sudah menang: Rp 0", clean.includes("Rp 0"), "");
    check("Tingkat menang: -", clean.includes(">-<") || clean.includes(">\n-<") || /Tingkat menang[\s\S]{0,400}>\s*-\s*</.test(clean), "");
    check("Kartu Baru: 60 orang", clean.includes("60 orang"), "");
    check("Kartu Menang: 0 orang", clean.includes("0 orang"), "");
    check("Kartu Menang: 0 Sales Order", clean.includes("0 Sales Order"), "");
    check("Kartu Penawaran: 0 Quotation", clean.includes("0 Quotation"), "");
    check("Petunjuk klik kartu tampil", clean.includes("Klik kartu tahap untuk melihat detailnya."), "");

    // ── 3) Detail default = Baru, pagination 50/halaman ─────────────
    console.log("3) Detail tahap Baru + pagination");
    check("Judul detail: Detail lead — Baru", clean.includes("Detail lead — Baru"), "");
    check("Menampilkan 1–50 dari 60 lead", clean.includes("Menampilkan 1–50 dari 60 lead"), "");
    check("Lead contoh Ibu Sari tampil", clean.includes("Ibu Sari"), "");
    check("Tombol Lihat ada", clean.includes(">Lihat<"), "");
    const page2 = await get("/marketing/pipeline?tahap=baru&page=2", cookie);
    const clean2 = page2.replace(/<!-- -->/g, "");
    check("Halaman 2: Menampilkan 51–60 dari 60 lead", clean2.includes("Menampilkan 51–60 dari 60 lead"), "");
    check("Halaman 2: kartu Baru tetap terpilih", clean2.includes("Dipilih"), "");

    // ── 4) Klik kartu tahap lain ──────────────────────────────────────
    console.log("4) Detail tahap lain");
    const menang = await get("/marketing/pipeline?tahap=menang", cookie);
    const cleanM = menang.replace(/<!-- -->/g, "");
    check("Menang: detail kosong", cleanM.includes("Belum ada lead pada tahap ini."), "");
    check("Menang: judul detail benar", cleanM.includes("Detail lead — Menang"), "");
    const penawaran = await get("/marketing/pipeline?tahap=penawaran", cookie);
    check("Penawaran: detail kosong", penawaran.replace(/<!-- -->/g, "").includes("Belum ada lead pada tahap ini."), "");
    const kalah = await get("/marketing/pipeline?tahap=kalah", cookie);
    check("Kalah: detail kosong", kalah.replace(/<!-- -->/g, "").includes("Belum ada lead pada tahap ini."), "");
    const salah = await get("/marketing/pipeline?tahap=tidakada", cookie);
    check("Tahap tidak dikenal → kembali ke Baru", salah.replace(/<!-- -->/g, "").includes("Detail lead — Baru"), "");
  } finally {
    // ── Bersihkan ─────────────────────────────────────────────────────
    for (const id of testIds) {
      await db.delete(schema.leads).where(eq(schema.leads.id, id));
    }
    await db.delete(schema.sessions).where(eq(schema.sessions.id, token));
    console.log("  (data uji dibersihkan: 55 lead + 1 sesi)");
  }

  console.log(`\n${passed} lolos, ${failed} gagal`);
  if (failed > 0) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
