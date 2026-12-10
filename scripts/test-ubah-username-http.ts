/**
 * Uji HTTP ubah username di tempat (lawan server lokal + database asli).
 * Server harus sudah jalan:  npm run build && npx next start -p 3100
 * Jalankan:  BASE_URL=http://localhost:3100 npx tsx --env-file=.env.local scripts/test-ubah-username-http.ts
 * Membuat 1 sesi login hartono + 1 pengguna uji, lalu membersihkannya
 * di akhir. Tidak mengubah pengguna lain.
 */
import { config } from "dotenv";
config({ path: ".env.local" });
import { eq } from "drizzle-orm";
import { randomBytes } from "node:crypto";
import { db } from "../src/db";
import * as schema from "../src/db/schema";
import { createUser, updateUser, type Actor } from "../src/lib/users";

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

async function getRaw(path: string, cookie = "") {
  return fetch(`${BASE}${path}`, { headers: cookie ? { cookie } : {}, redirect: "manual" });
}

async function get(path: string, cookie: string): Promise<string> {
  const res = await getRaw(path, cookie);
  if (res.status >= 300 && res.status < 400) throw new Error(`redirect ${res.status} ke ${res.headers.get("location")} untuk ${path}`);
  if (!res.ok) throw new Error(`HTTP ${res.status} untuk ${path}`);
  return await res.text();
}

async function makeSession(username: string): Promise<{ token: string; cookie: string; userId: number }> {
  const [u] = await db!.select().from(schema.users).where(eq(schema.users.username, username));
  if (!u) throw new Error(`pengguna ${username} tidak ditemukan`);
  const token = randomBytes(32).toString("hex");
  await db!.insert(schema.sessions).values({ id: token, companyId: 1, userId: u.id, expiresAt: new Date(Date.now() + 60 * 60 * 1000) });
  return { token, cookie: `erp-session=${token}`, userId: u.id };
}

async function main() {
  if (!db) throw new Error("DATABASE_URL belum diisi di .env.local");
  const [hartonoRow] = await db.select().from(schema.users).where(eq(schema.users.username, "hartono"));
  const hartono: Actor = { id: hartonoRow.id, name: hartonoRow.name, username: "hartono", role: "Owner" };

  // ── Tanpa login: halaman terlindungi ───────────────────────────────
  console.log("0) Tanpa login");
  const r0 = await getRaw("/pengaturan/pengguna");
  check("pengguna tanpa login dialihkan ke /login", r0.status >= 300 && r0.status < 400 && String(r0.headers.get("location") ?? "").includes("/login"), `status ${r0.status}`);

  // ── Pengguna uji + sesi (sesi dibuat SEBELUM rename) ──────────────
  const r1 = await createUser(hartono, { name: "Uji Nama Http", username: "uji_nama_http", role: "Staff / Umum", password: "UjiNama123", confirmPassword: "UjiNama123" });
  if (!r1.ok) throw new Error(`gagal membuat pengguna uji: ${r1.error}`);
  const uji = await makeSession("uji_nama_http");
  const owner = await makeSession("hartono");

  try {
    // ── 1) Sesi pengguna uji jalan sebelum rename ────────────────────
    console.log("1) Sesi sebelum rename");
    const d0 = await getRaw("/", uji.cookie);
    check("dashboard dengan sesi uji → 200", d0.status === 200, `status ${d0.status}`);

    // ── 2) Rename, lalu sesi YANG SAMA harus tetap jalan ────────────
    console.log("2) Sesi lama tetap berlaku setelah rename");
    const r2 = await updateUser(hartono, { userId: uji.userId, name: "Uji Nama Http", role: "Staff / Umum", active: true, username: "uji_nama_http2" });
    check("rename berhasil", r2.ok === true, r2.error ?? "");
    const d1 = await getRaw("/", uji.cookie);
    check("dashboard dengan sesi lama (setelah rename) → 200", d1.status === 200, `status ${d1.status}`);

    // ── 3) Halaman Pengguna menampilkan field Username di form ubah ──
    console.log("3) Form Ubah pengguna");
    const page = (await get("/pengaturan/pengguna", owner.cookie)).replace(/<!-- -->/g, "");
    check("judul Daftar pengguna tampil", page.includes("Daftar pengguna"));
    check("username baru tampil di daftar", page.includes("uji_nama_http2"));
    check("username lama tidak tampil", !page.includes("uji_nama_http<"));
    const usernameInputs = (page.match(/name="username"/g) ?? []).length;
    check("field Username ada di form Buat + form Ubah (2x)", usernameInputs === 2, `dapat ${usernameInputs}`);
    check("judul form Ubah pengguna tampil", page.includes("Ubah pengguna"));
    check("petunjuk field Username di form Ubah tampil", page.includes("Dipakai untuk login — harus unik."));
  } finally {
    await db.delete(schema.sessions).where(eq(schema.sessions.userId, uji.userId));
    await db.delete(schema.sessions).where(eq(schema.sessions.id, owner.token));
    await db.delete(schema.users).where(eq(schema.users.id, uji.userId));
    const gone = await db.select().from(schema.users).where(eq(schema.users.username, "uji_nama_http2"));
    check("pengguna uji dihapus", gone.length === 0, `sisa ${gone.length}`);
    const all = await db.select({ username: schema.users.username }).from(schema.users);
    const names = all.map((u) => u.username);
    check("6 pengguna asli utuh", ["hartono", "andi", "dewi", "rina", "agus", "joko"].every((n) => names.includes(n)), names.join(","));
  }

  console.log(`\nHasil: ${passed} lolos, ${failed} gagal.`);
  if (failed > 0) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
