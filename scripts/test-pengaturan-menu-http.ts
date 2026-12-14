/**
 * Uji HTTP menu Pengaturan berpanah + simbol menu (aturan pemilik 2026-12-14):
 * - "Pengaturan" satu menu berpanah dengan sub-menu, bukan label bagian
 *   yang selalu terbuka.
 * - Menu utama bersimbol (megafon, grafik naik, paket, pabrik, dompet,
 *   orang-orang, roda gigi), bukan ubin huruf singkatan.
 * Server harus sudah jalan, mis.: npm run build && npx next start -p 3101
 * Jalankan: BASE_URL=http://localhost:3101 npx tsx --env-file=.env.local scripts/test-pengaturan-menu-http.ts
 * Membuat sesi login uji (Owner, HRD, Marketing & Sales), lalu menghapusnya.
 */
import { config } from "dotenv";
config({ path: ".env.local" });
import { readFileSync } from "node:fs";
import { eq } from "drizzle-orm";
import { randomBytes } from "node:crypto";
import { db } from "../src/db";
import * as schema from "../src/db/schema";
import { resolveOpenPillar, toggleOpenPillar } from "../src/lib/menu";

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

async function get(path: string, token: string) {
  const res = await fetch(`${BASE}${path}`, {
    headers: { cookie: `erp-session=${token}` },
    redirect: "manual",
  });
  const raw = res.status >= 300 && res.status < 400 ? "" : await res.text();
  return { status: res.status, html: raw.replace(/<!-- -->/g, "") };
}

async function main() {
  if (!db) throw new Error("DATABASE_URL belum diisi di .env.local");

  // Logika toggle menu Pengaturan sama seperti pilar (klik manual menang).
  check("Default di halaman pengaturan: menu Pengaturan terbuka", resolveOpenPillar(undefined, "pengaturan") === "pengaturan");
  check(
    "Klik saat terbuka menutup menu Pengaturan aktif",
    toggleOpenPillar("pengaturan", "pengaturan") === null && resolveOpenPillar(null, "pengaturan") === null,
  );
  check(
    "Klik menu lain menutup Pengaturan (akordeon)",
    toggleOpenPillar("pengaturan", "marketing") === "marketing" && toggleOpenPillar("marketing", "pengaturan") === "pengaturan",
  );

  // Keadaan diciutkan: simbol + title nama menu (periksa sumber komponen,
  // karena collapsed adalah status klien yang tidak dirender server).
  const sidebarSource = readFileSync("src/components/Sidebar.tsx", "utf8");
  check("Collapsed: title nama menu pada tombol pilar & Pengaturan", sidebarSource.includes("title={collapsed ? pillar.short : undefined}") && sidebarSource.includes('title={collapsed ? "Pengaturan" : undefined}'));
  check("Collapsed: simbol di tengah (justify-center)", sidebarSource.includes('collapsed ? "justify-center" : ""'));
  check("Tidak ada lagi ubin huruf singkatan di sumber", !sidebarSource.includes('marketing: "M"') && !sidebarSource.includes("text-[10px] font-bold"));

  const users = await db.select().from(schema.users);
  const pick = (role: string) => users.find((u) => u.role === role && u.active) ?? users.find((u) => u.role === role);
  const owner = pick("Owner");
  const hrd = pick("HRD");
  const marketing = pick("Marketing & Sales");
  if (!owner || !hrd || !marketing) throw new Error("pengguna uji (Owner/HRD/Marketing & Sales) tidak ditemukan");

  const tokens: string[] = [];
  const sessionFor = async (userId: number) => {
    const token = randomBytes(32).toString("hex");
    tokens.push(token);
    await db!.insert(schema.sessions).values({
      id: token,
      companyId: 1,
      userId,
      expiresAt: new Date(Date.now() + 60 * 60 * 1000),
    });
    return token;
  };

  try {
    const ownerToken = await sessionFor(owner.id);
    const hrdToken = await sessionFor(hrd.id);
    const marketingToken = await sessionFor(marketing.id);

    // Owner di Dashboard: menu Pengaturan tertutup secara default.
    const home = await get("/", ownerToken);
    check("Dashboard termuat dengan sesi Owner", home.status === 200, `status ${home.status}`);
    check("Menu Pengaturan tampil sebagai tombol berpanah tertutup", home.html.includes('aria-label="Buka sub-menu Pengaturan"'));
    check("Tidak ada label bagian PENGATURAN berdiri sendiri", !home.html.includes(">Pengaturan</p>"));
    check(
      "Sub-menu Pengaturan tidak tampil saat tertutup",
      !home.html.includes('href="/pengaturan/keamanan"') && !home.html.includes('href="/pengaturan/pengguna"'),
    );
    for (const icon of ["dashboard", "megaphone", "trending-up", "package", "factory", "wallet", "users", "settings"]) {
      check(`Simbol menu tampil: ${icon}`, home.html.includes(`data-menu-icon="${icon}"`));
    }
    check("Ubin huruf singkatan lama tidak ada di HTML", !home.html.includes("text-[10px] font-bold"));

    // Owner di halaman pengaturan: sub-menu terbuka lengkap.
    const keamanan = await get("/pengaturan/keamanan", ownerToken);
    check("Halaman Keamanan termuat", keamanan.status === 200, `status ${keamanan.status}`);
    check("Menu Pengaturan terbuka sebagai default di halaman pengaturan", keamanan.html.includes('aria-label="Tutup sub-menu Pengaturan"'));
    for (const href of [
      "/pengaturan/keamanan",
      "/pengaturan/perusahaan",
      "/pengaturan/approval",
      "/pengaturan/audit-log",
      "/pengaturan/pengguna",
      "/pengaturan/hak-akses",
    ]) {
      check(`Sub-menu Owner tampil: ${href}`, keamanan.html.includes(`href="${href}"`));
    }
    for (const icon of ["shield", "building", "check-circle", "scroll", "user", "key"]) {
      check(`Simbol sub-menu Pengaturan tampil: ${icon}`, keamanan.html.includes(`data-menu-icon="${icon}"`));
    }

    // HRD: Pengguna tampil, Hak Akses tidak (visibilitas tidak berubah).
    const hrdPage = await get("/pengaturan/keamanan", hrdToken);
    check("HRD melihat menu Pengaturan terbuka", hrdPage.html.includes('aria-label="Tutup sub-menu Pengaturan"'));
    check("HRD melihat sub-menu Pengguna", hrdPage.html.includes('href="/pengaturan/pengguna"'));
    check("HRD tidak melihat sub-menu Hak Akses", !hrdPage.html.includes('href="/pengaturan/hak-akses"'));

    // Marketing & Sales: tanpa Pengguna & Hak Akses, menu tetap tampil.
    const mktPage = await get("/pengaturan/keamanan", marketingToken);
    check("Marketing & Sales melihat menu Pengaturan", mktPage.html.includes('aria-label="Tutup sub-menu Pengaturan"'));
    check("Marketing & Sales melihat sub-menu Keamanan", mktPage.html.includes('href="/pengaturan/keamanan"'));
    check("Marketing & Sales tidak melihat sub-menu Pengguna", !mktPage.html.includes('href="/pengaturan/pengguna"'));
    check("Marketing & Sales tidak melihat sub-menu Hak Akses", !mktPage.html.includes('href="/pengaturan/hak-akses"'));
  } finally {
    for (const token of tokens) {
      await db.delete(schema.sessions).where(eq(schema.sessions.id, token));
    }
  }

  console.log(`\nHasil: ${passed} lolos, ${failed} gagal`);
  if (failed > 0) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
