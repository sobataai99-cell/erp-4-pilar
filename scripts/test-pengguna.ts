/**
 * Uji Manajemen Pengguna (lawan database asli).
 * Jalankan:  npx tsx --env-file=.env.local scripts/test-pengguna.ts
 * Uji 1-13 di bawah. Pengguna uji "uji_coba" dibiarkan aktif di akhir
 * supaya bisa dipakai uji login HTTP; hapus dengan:
 *   CLEANUP=1 npx tsx --env-file=.env.local scripts/test-pengguna.ts
 * (atau jalankan skrip ini dua kali — pembuatan kedua gagal bersih karena
 * username sudah dipakai, lalu cleanup tetap jalan bila CLEANUP=1.)
 */
import { config } from "dotenv";
config({ path: ".env.local" });
import { eq, and } from "drizzle-orm";
import { db } from "../src/db";
import * as schema from "../src/db/schema";
import {
  canOpenUserManagement,
  roleOptionsFor,
  listVisibleUsers,
  createUser,
  updateUser,
  resetUserPassword,
  checkLogin,
  countActiveOwners,
  type Actor,
} from "../src/lib/users";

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

/** Owner dicari dari role (username Owner bisa diganti pemiliknya — dulu "hartono", kini "amirur"). */
async function ownerActor(): Promise<Actor> {
  const rows = await db!.select().from(schema.users).where(eq(schema.users.role, "Owner"));
  const u = rows.find((r) => r.active) ?? rows[0];
  return { id: u.id, name: u.name, username: u.username, role: u.role };
}

async function main() {
  if (!db) throw new Error("DATABASE_URL belum diisi di .env.local");
  const hartono = await ownerActor(); // Owner (username bisa berubah)
  const rina = await actorOf("rina"); // HRD
  const andi = await actorOf("andi"); // Manajer
  console.log(`aktor: owner=${hartono.username} (${hartono.role}, id ${hartono.id}), rina=${rina.role} (id ${rina.id}), andi=${andi.role}`);

  // ── 1) Siapa boleh buka halaman ───────────────────────────────────
  console.log("1) Hak buka halaman");
  check("Owner boleh buka", canOpenUserManagement("Owner") === true);
  check("HRD boleh buka", canOpenUserManagement("HRD") === true);
  check("Manajer tidak boleh buka", canOpenUserManagement("Manajer") === false);
  check("Finance & Akuntansi tidak boleh buka", canOpenUserManagement("Finance & Akuntansi") === false);

  // ── 2) Pilihan role di dropdown ────────────────────────────────────
  console.log("2) Dropdown role");
  check("Owner: 8 pilihan termasuk Owner", roleOptionsFor("Owner").length === 8 && roleOptionsFor("Owner").includes("Owner"));
  check("HRD: 7 pilihan, tanpa Owner", roleOptionsFor("HRD").length === 7 && !roleOptionsFor("HRD").includes("Owner"));

  // ── 3) Daftar yang terlihat ────────────────────────────────────────
  console.log("3) Daftar pengguna yang terlihat");
  const ownerList = await listVisibleUsers(hartono);
  const hrdList = await listVisibleUsers(rina);
  check("Owner melihat semua (6 akun)", ownerList.length === 6, `dapat ${ownerList.length}`);
  check("HRD tidak melihat Owner", hrdList.length === 5 && hrdList.every((u) => u.role !== "Owner"), `dapat ${hrdList.length}`);

  // ── 4) HRD tidak bisa membuat pengguna role Owner ──────────────────
  console.log("4) HRD membuat Owner → ditolak");
  const r4 = await createUser(rina, { name: "Palsu", username: "palsu_owner", role: "Owner", password: "Palsu1234", confirmPassword: "Palsu1234" });
  check("ditolak", r4.ok === false, r4.error ?? "");

  // ── 5) Owner membuat pengguna baru + login ─────────────────────────
  console.log("5) Owner membuat pengguna uji_coba");
  const r5 = await createUser(hartono, { name: "Uji Coba", username: "uji_coba", role: "Staff / Umum", password: "UjiCoba123", confirmPassword: "UjiCoba123" });
  check("dibuat", r5.ok === true, r5.error ?? "");
  check("login kata sandi benar", (await checkLogin("uji_coba", "UjiCoba123")) === true);
  check("login kata sandi salah ditolak", (await checkLogin("uji_coba", "salah1234")) === false);
  const ujiRows = await db.select().from(schema.users).where(eq(schema.users.username, "uji_coba"));
  check("2FA mati untuk pengguna baru", ujiRows[0]?.totpEnabled === false);
  const r5b = await createUser(hartono, { name: "Duplikat", username: "uji_coba", role: "Staff / Umum", password: "UjiCoba123", confirmPassword: "UjiCoba123" });
  check("username ganda ditolak", r5b.ok === false, r5b.error ?? "");
  const uji = ujiRows[0];

  // ── 6) HRD menyasar akun Owner (dipalsukan) → ditolak ──────────────
  console.log("6) Aksi HRD ke akun Owner → ditolak");
  const hashBefore = (await db.select().from(schema.users).where(eq(schema.users.id, hartono.id)))[0].passwordHash;
  const nameBefore = hartono.name; // nama tampilan bisa diganti pemiliknya (dulu "Hartono Wijaya")
  const r6a = await updateUser(rina, { userId: hartono.id, name: "Hartono Palsu", role: "HRD", active: true });
  check("ubah Owner ditolak", r6a.ok === false, r6a.error ?? "");
  const r6b = await resetUserPassword(rina, { userId: hartono.id, password: "Palsu1234", confirmPassword: "Palsu1234" });
  check("reset kata sandi Owner ditolak", r6b.ok === false, r6b.error ?? "");
  check("nama Owner tidak berubah", (await db.select().from(schema.users).where(eq(schema.users.id, hartono.id)))[0].name === nameBefore);
  const hashAfter = (await db.select().from(schema.users).where(eq(schema.users.id, hartono.id)))[0].passwordHash;
  check("hash kata sandi Hartono tidak berubah", hashBefore === hashAfter);

  // ── 7) Tidak bisa menonaktifkan akun sendiri ───────────────────────
  console.log("7) Nonaktifkan akun sendiri → ditolak");
  const r7 = await updateUser(rina, { userId: rina.id, name: "Rina Marlina", role: "HRD", active: false });
  check("ditolak", r7.ok === false, r7.error ?? "");
  const r7b = await updateUser(rina, { userId: rina.id, name: "Rina Marlina", role: "Manajer", active: true });
  check("ubah role sendiri ditolak", r7b.ok === false, r7b.error ?? "");

  // ── 8) Pengaman Owner aktif terakhir (aktor sintetis) ──────────────
  console.log("8) Owner aktif terakhir");
  const owners = await countActiveOwners();
  check("saat ini 1 Owner aktif", owners === 1, `dapat ${owners}`);
  const ghost: Actor = { id: 999, name: "Hantu", username: "hantu", role: "Owner" };
  const r8 = await updateUser(ghost, { userId: hartono.id, name: "Hartono Wijaya", role: "Owner", active: false });
  check("nonaktifkan Owner terakhir ditolak", r8.ok === false, r8.error ?? "");
  const r8b = await updateUser(ghost, { userId: hartono.id, name: "Hartono Wijaya", role: "HRD", active: true });
  check("ubah role Owner terakhir ditolak", r8b.ok === false, r8b.error ?? "");

  // ── 9) HRD boleh ubah pengguna non-Owner; Owner boleh reset ───────
  console.log("9) Aksi yang memang dibolehkan");
  const r9a = await updateUser(rina, { userId: uji.id, name: "Uji Coba Diubah", role: "Staff / Umum", active: true });
  check("HRD ubah pengguna biasa", r9a.ok === true, r9a.error ?? "");
  const r9b = await resetUserPassword(hartono, { userId: uji.id, password: "Baru1234", confirmPassword: "Baru1234" });
  check("Owner reset kata sandi", r9b.ok === true, r9b.error ?? "");
  check("kata sandi baru berlaku", (await checkLogin("uji_coba", "Baru1234")) === true);
  check("kata sandi lama tidak berlaku", (await checkLogin("uji_coba", "UjiCoba123")) === false);
  const r9c = await updateUser(hartono, { userId: uji.id, name: "Uji Coba Diubah", role: "Staff / Umum", active: false });
  check("Owner nonaktifkan pengguna uji", r9c.ok === true, r9c.error ?? "");
  check("akun nonaktif tidak bisa login", (await checkLogin("uji_coba", "Baru1234")) === false);
  await db.update(schema.users).set({ active: true }).where(eq(schema.users.id, uji.id));

  // ── 10) Modul Pengguna di matriks hak akses ────────────────────────
  console.log("10) Modul Pengguna di hak akses");
  const mods = await db.select().from(schema.modules).where(eq(schema.modules.name, "Pengguna"));
  check("modul Pengguna ada", mods.length === 1);
  const perms = await db
    .select({ roleName: schema.roles.name, level: schema.permissions.level })
    .from(schema.permissions)
    .innerJoin(schema.roles, eq(schema.permissions.roleId, schema.roles.id))
    .where(and(eq(schema.permissions.moduleId, mods[0].id)));
  const levelOf = (role: string) => perms.filter((p) => p.roleName === role).map((p) => p.level);
  check("Owner=penuh", levelOf("Owner").every((l) => l === "penuh") && levelOf("Owner").length > 0, JSON.stringify(levelOf("Owner")));
  check("HRD=kelola", levelOf("HRD").every((l) => l === "kelola") && levelOf("HRD").length > 0, JSON.stringify(levelOf("HRD")));
  check("Manajer=none", levelOf("Manajer").every((l) => l === "none") && levelOf("Manajer").length > 0, JSON.stringify(levelOf("Manajer")));

  // ── 11) Audit log ──────────────────────────────────────────────────
  console.log("11) Audit log");
  const logs = await db.select().from(schema.auditLogs);
  const userLogs = logs.filter((l) => l.action.startsWith("Pengguna") || l.action.startsWith("Kata sandi pengguna"));
  check("aksi pengguna tercatat di audit log", userLogs.length >= 4, `dapat ${userLogs.length}`);
  for (const l of userLogs.slice(-6)) console.log(`     - ${l.action} | ${l.actor} | ${l.note.slice(0, 80)}`);

  // ── Cleanup ────────────────────────────────────────────────────────
  if (process.env.CLEANUP === "1") {
    await db.delete(schema.users).where(eq(schema.users.username, "uji_coba"));
    console.log("cleanup: pengguna uji_coba dihapus (catatan audit tetap tersimpan)");
  } else {
    console.log("pengguna uji_coba dibiarkan aktif untuk uji login HTTP (hapus dengan CLEANUP=1)");
  }

  console.log(`\nHASIL: ${passed} lolos, ${failed} gagal`);
  if (failed > 0) process.exit(1);
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
