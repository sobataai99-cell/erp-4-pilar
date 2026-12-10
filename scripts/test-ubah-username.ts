/**
 * Uji ubah username di tempat (lawan database asli).
 * Jalankan:  npx tsx --env-file=.env.local scripts/test-ubah-username.ts
 * Pengguna uji "uji_nama" dibuat lalu dihapus di akhir; catatan audit
 * tetap tersimpan (audit log memang append-only).
 */
import { config } from "dotenv";
config({ path: ".env.local" });
import { eq, inArray } from "drizzle-orm";
import { randomBytes } from "node:crypto";
import { db } from "../src/db";
import * as schema from "../src/db/schema";
import { createUser, updateUser, checkLogin, type Actor } from "../src/lib/users";
// Catatan: createSession() tidak bisa dipakai dari skrip tsx karena
// memanggil cookies() Next.js — sesi dibuat langsung di tabel sessions
// (pola yang sama dipakai skrip uji HTTP).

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

async function actorOf(username: string): Promise<Actor> {
  const rows = await db!.select().from(schema.users).where(eq(schema.users.username, username));
  const u = rows[0];
  return { id: u.id, name: u.name, username: u.username, role: u.role };
}

async function userRow(username: string) {
  const rows = await db!.select().from(schema.users).where(eq(schema.users.username, username));
  return rows[0];
}

const TEST_NAMES = ["uji_nama", "uji_nama_baru"];

async function main() {
  if (!db) throw new Error("DATABASE_URL belum diisi di .env.local");
  // Bersihkan sisa jalan sebelumnya (bila ada).
  const leftovers = await db.select().from(schema.users).where(inArray(schema.users.username, TEST_NAMES));
  for (const u of leftovers) {
    await db.delete(schema.sessions).where(eq(schema.sessions.userId, u.id));
    await db.delete(schema.users).where(eq(schema.users.id, u.id));
  }

  const hartono = await actorOf("hartono"); // Owner
  const rina = await actorOf("rina"); // HRD
  console.log(`aktor: hartono=${hartono.role}, rina=${rina.role}`);
  // Pengaman: kembalikan username rina bila jalan sebelumnya berhenti
  // di tengah uji ganti-nama-sendiri.
  const rinaBaru = await userRow("rina_baru");
  if (rinaBaru) {
    await db.update(schema.users).set({ username: "rina" }).where(eq(schema.users.id, rinaBaru.id));
    console.log("pengaman: rina_baru dikembalikan menjadi rina");
  }

  // ── 1) Buat pengguna uji ───────────────────────────────────────────
  console.log("1) Buat pengguna uji_nama");
  const r1 = await createUser(hartono, { name: "Uji Nama", username: "uji_nama", role: "Staff / Umum", password: "UjiNama123", confirmPassword: "UjiNama123" });
  check("dibuat", r1.ok === true, r1.error ?? "");
  check("login nama awal jalan", (await checkLogin("uji_nama", "UjiNama123")) === true);
  const uji = (await userRow("uji_nama"))!;
  const hashBefore = uji.passwordHash;

  // ── 2) Sesi dibuat SEBELUM rename, harus tetap berlaku sesudahnya ──
  console.log("2) Sesi lama tetap berlaku setelah rename");
  const token = randomBytes(32).toString("hex");
  await db.insert(schema.sessions).values({ id: token, companyId: 1, userId: uji.id, expiresAt: new Date(Date.now() + 60 * 60 * 1000) });
  const r2 = await updateUser(hartono, { userId: uji.id, name: "Uji Nama", role: "Staff / Umum", active: true, username: "uji_nama_baru" });
  check("rename oleh Owner berhasil", r2.ok === true, r2.error ?? "");
  check("pesan menyebut username baru", (r2.message ?? "").includes("uji_nama_baru"), r2.message ?? "");
  // Sesi diselesaikan seperti getSessionUser: token → userId → user.
  const sess = (await db.select().from(schema.sessions).where(eq(schema.sessions.id, token)))[0];
  const sessUser = sess ? (await db.select().from(schema.users).where(eq(schema.users.id, sess.userId)))[0] : undefined;
  check("sesi lama masih ada & mengarah ke pengguna yang sama", sess !== undefined && sessUser?.id === uji.id, `sesi ${sess ? "ada" : "hilang"}`);
  check("sesi lama menyelesaikan ke username baru", sessUser?.username === "uji_nama_baru", sessUser?.username ?? "");
  check("login nama baru + kata sandi sama jalan", (await checkLogin("uji_nama_baru", "UjiNama123")) === true);
  check("login nama lama ditolak", (await checkLogin("uji_nama", "UjiNama123")) === false);
  const after = (await userRow("uji_nama_baru"))!;
  check("hash kata sandi tidak berubah", after.passwordHash === hashBefore);
  check("2FA tetap mati", after.totpEnabled === false);
  check("role & nama tidak ikut berubah", after.role === "Staff / Umum" && after.name === "Uji Nama");

  // ── 3) Nama kembar & tidak valid ditolak ───────────────────────────
  console.log("3) Validasi username baru");
  const r3a = await updateUser(hartono, { userId: uji.id, name: "Uji Nama", role: "Staff / Umum", active: true, username: "agus" });
  check("nama sudah dipakai ditolak", r3a.ok === false, r3a.error ?? "");
  const r3b = await updateUser(hartono, { userId: uji.id, name: "Uji Nama", role: "Staff / Umum", active: true, username: "ab" });
  check("terlalu pendek ditolak", r3b.ok === false, r3b.error ?? "");
  const r3c = await updateUser(hartono, { userId: uji.id, name: "Uji Nama", role: "Staff / Umum", active: true, username: "ada spasi" });
  check("mengandung spasi ditolak", r3c.ok === false, r3c.error ?? "");
  const r3d = await updateUser(hartono, { userId: uji.id, name: "Uji Nama", role: "Staff / Umum", active: true, username: "UJI_NAMA_BARU" });
  check("nama sama beda huruf besar/kecil = tidak berubah, tetap ok", r3d.ok === true, r3d.error ?? "");
  check("username tetap lowercase setelah kirim huruf besar", (await userRow("uji_nama_baru"))?.username === "uji_nama_baru");

  // ── 4) HRD tidak boleh mengganti username Owner ────────────────────
  console.log("4) HRD menyasar akun Owner → ditolak");
  const r4 = await updateUser(rina, { userId: hartono.id, name: "Hartono Wijaya", role: "Owner", active: true, username: "hartono2" });
  check("ditolak", r4.ok === false, r4.error ?? "");
  check("username Hartono tidak berubah", (await actorOf("hartono")).username === "hartono");

  // ── 5) Ganti username sendiri BOLEH ────────────────────────────────
  // Catatan: yang bisa membuka halaman Pengguna hanya Owner/HRD, jadi
  // "akun sendiri" di sini adalah HRD rina mengganti username-nya
  // sendiri (Owner mengikuti jalur kode yang sama). Kata sandi rina
  // tidak diketahui skrip ini, jadi login tidak diuji di sini — yang
  // diuji adalah perubahan tersimpan dan langsung dikembalikan.
  console.log("5) Ganti username sendiri (HRD rina)");
  const r5 = await updateUser(rina, { userId: rina.id, name: rina.name, role: "HRD", active: true, username: "rina_baru" });
  check("berhasil", r5.ok === true, r5.error ?? "");
  check("username rina berubah di database", (await userRow("rina_baru"))?.id === rina.id);
  const r5b = await updateUser(rina, { userId: rina.id, name: rina.name, role: "HRD", active: true, username: "rina" });
  check("username dikembalikan ke rina", r5b.ok === true && (await actorOf("rina")).username === "rina", r5b.error ?? "");

  // ── 6) Panggilan lama tanpa field username tetap jalan ─────────────
  console.log("6) Kompatibilitas: updateUser tanpa username");
  const r6 = await updateUser(hartono, { userId: uji.id, name: "Uji Nama Diubah", role: "Staff / Umum", active: true });
  check("berhasil", r6.ok === true, r6.error ?? "");
  check("username dipertahankan", (await userRow("uji_nama_baru"))?.name === "Uji Nama Diubah");

  // ── 7) Audit log ───────────────────────────────────────────────────
  console.log("7) Audit log");
  const logs = await db.select().from(schema.auditLogs).where(eq(schema.auditLogs.action, "Username diubah"));
  const renameLog = logs.find((l) => l.note.includes("uji_nama diubah menjadi uji_nama_baru"));
  check("perubahan username tercatat", renameLog !== undefined, `dapat ${logs.length} entri Username diubah`);
  const renameLog2 = logs.find((l) => l.note.includes("rina diubah menjadi rina_baru"));
  check("rename sendiri juga tercatat", renameLog2 !== undefined);
  if (renameLog) console.log(`     - ${renameLog.action} | ${renameLog.note.slice(0, 110)}`);

  // ── 8) Pengguna lain tidak berubah ─────────────────────────────────
  console.log("8) Pengguna lain utuh");
  const all = await db.select({ username: schema.users.username }).from(schema.users);
  const names = all.map((u) => u.username);
  for (const n of ["hartono", "andi", "dewi", "rina", "agus", "joko"]) {
    check(`pengguna ${n} tetap ada`, names.includes(n));
  }

  // ── Cleanup ────────────────────────────────────────────────────────
  await db.delete(schema.sessions).where(eq(schema.sessions.userId, uji.id));
  await db.delete(schema.users).where(eq(schema.users.id, uji.id));
  const gone = await db.select().from(schema.users).where(inArray(schema.users.username, TEST_NAMES));
  check("pengguna uji dihapus (catatan audit tetap tersimpan)", gone.length === 0, `sisa ${gone.length}`);

  console.log(`\nHASIL: ${passed} lolos, ${failed} gagal`);
  if (failed > 0) process.exit(1);
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
