/**
 * Uji HTTP Dashboard 7 Jurus (lawan server lokal + database asli).
 * Server harus sudah jalan:  npm run build && npx next start -p 3100
 * Jalankan:  BASE_URL=http://localhost:3100 npx tsx --env-file=.env.local scripts/test-tujuh-jurus-http.ts
 * Membuat 1 sesi login agus, lalu membersihkannya di akhir. Tidak membuat/mengubah data.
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

  console.log("0) Tanpa login");
  const r0 = await getRaw("/marketing/tujuh-jurus");
  check("tujuh-jurus tanpa login dialihkan ke /login", r0.status >= 300 && r0.status < 400 && String(r0.headers.get("location") ?? "").includes("/login"), `status ${r0.status}`);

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

  try {
    console.log("1) Halaman dashboard");
    const html = (await get("/marketing/tujuh-jurus", cookie)).replace(/<!-- -->/g, "");
    check("judul 7 Jurus Banjir Order tampil", html.includes("7 Jurus Banjir Order"));
    check("omzet Des 2026 Rp4.500.000", html.includes("4.500.000"));
    check("target Rp25.000.000 + pencapaian 18%", html.includes("25.000.000") && html.includes("18%"));
    check("corong atas + corong bawah tampil", html.includes("Corong atas") && html.includes("Corong bawah"));
    check("Tahu/Tertarik jujur Belum ada data", html.includes("Belum ada data"));
    check("tahap Baru 5 orang", html.includes("5 orang"));
    check("konversi 0% lolos tampil", html.includes("0% lolos"));
    check("repeat 67% tampil", html.includes("67%"));
    check("rata-rata transaksi Rp13.700.000", html.includes("13.700.000"));
    check("7 kartu jurus tampil", ["Jurus 1", "Jurus 2", "Jurus 3", "Jurus 4", "Jurus 5", "Jurus 6", "Jurus 7"].every((j) => html.includes(j)));
    check("biaya per lead CMP-001 Rp2.500.000", html.includes("2.500.000"));
    check("biaya per lead CMP-002 Rp8.000.000", html.includes("8.000.000"));
    check("referral 1 lead tampil", html.includes("1 lead referral"));
    check("tautan ke Pipeline tampil", html.includes('href="/marketing/leads?view=pipeline"'));
    check("tautan ke Campaign tampil", html.includes('href="/marketing/campaigns"'));
    check("tautan ke Customer tampil", html.includes('href="/marketing/customers"'));

    console.log("2) Sidebar menampilkan entri baru");
    const leads = (await get("/marketing/leads", cookie)).replace(/<!-- -->/g, "");
    check("sidebar menautkan /marketing/tujuh-jurus", leads.includes('href="/marketing/tujuh-jurus"'));
    check("sidebar menampilkan nama 7 Jurus Banjir Order", leads.includes("7 Jurus Banjir Order"));

    console.log("3) Role tanpa akses Lead & Pipeline tidak melihat entri");
    const [rina] = await db.select().from(schema.users).where(eq(schema.users.username, "rina"));
    if (!rina) throw new Error("pengguna rina tidak ditemukan");
    const tokenRina = randomBytes(32).toString("hex");
    await db.insert(schema.sessions).values({
      id: tokenRina,
      companyId: 1,
      userId: rina.id,
      expiresAt: new Date(Date.now() + 60 * 60 * 1000),
    });
    try {
      const hrd = (await get("/marketing/leads", `erp-session=${tokenRina}`)).replace(/<!-- -->/g, "");
      check("HRD (tanpa akses Marketing) tidak melihat entri 7 Jurus", !hrd.includes('href="/marketing/tujuh-jurus"'));
    } finally {
      await db.delete(schema.sessions).where(eq(schema.sessions.id, tokenRina));
    }
  } finally {
    await db.delete(schema.sessions).where(eq(schema.sessions.id, token));
    const sisa = await db.select().from(schema.leads);
    check("5 lead contoh utuh", sisa.length === 5, `dapat ${sisa.length}`);
    const sisaSo = await db.select().from(schema.salesOrders);
    check("5 SO contoh utuh", sisaSo.length === 5, `dapat ${sisaSo.length}`);
  }

  console.log(`\nHasil: ${passed} lolos, ${failed} gagal.`);
  if (failed > 0) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
