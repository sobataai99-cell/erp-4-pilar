import { eq, and } from "drizzle-orm";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { CATALOG_ROLES } from "./catalog";
import { hashPassword, verifyPassword } from "./auth";

/**
 * Manajemen Pengguna (menu Pengaturan → Pengguna).
 *
 * Aturan akses (ditegakkan DI SINI, di server — bukan hanya disembunyikan
 * di UI, supaya permintaan yang dipalsukan pun ditolak):
 * - Owner: melihat SEMUA pengguna; boleh buat/ubah/reset/nonaktifkan siapa
 *   pun; dropdown role berisi semua 8 role standar termasuk Owner.
 * - HRD: boleh membuka halaman ini, tapi pengguna ber-role Owner TIDAK
 *   MUNCUL di daftarnya; aksi apa pun yang menyasar akun Owner ditolak;
 *   dropdown role tidak berisi Owner.
 * - Role lain: tidak boleh membuka halaman (page.tsx menolak).
 *
 * Pengaman tambahan (berlaku untuk semua):
 * - Tidak boleh menonaktifkan akun sendiri.
 * - Tidak boleh mengubah role akun sendiri (mencegah terkunci dari akses).
 * - Tidak boleh menonaktifkan Owner aktif terakhir, dan tidak boleh
 *   mengubah role Owner aktif terakhir menjadi role lain.
 * Semua aksi dicatat ke audit_logs.
 */

/** 8 role standar — nama persis seperti di katalog & tabel roles. */
export const STANDARD_ROLES: string[] = CATALOG_ROLES.map((r) => r.name);

/** Role yang boleh membuka halaman Manajemen Pengguna. */
export const USER_MANAGEMENT_ROLES = ["Owner", "HRD"];

export type UserRow = {
  id: number;
  username: string;
  name: string;
  role: string;
  active: boolean;
  totpEnabled: boolean;
  employeeId: string | null;
  createdAt: Date;
};

export type Actor = { id: number; name: string; username: string; role: string };

export type UserResult = { ok: boolean; error?: string; message?: string; userId?: number };

function actorLabel(a: Actor): string {
  return `${a.name} (${a.role})`;
}

async function logAudit(actor: string, action: string, note: string) {
  if (!db) return;
  try {
    await db.insert(schema.auditLogs).values({ companyId: 1, actor, action, note });
  } catch {
    /* audit tidak boleh menggagalkan aksi utama */
  }
}

export function canOpenUserManagement(role: string): boolean {
  return USER_MANAGEMENT_ROLES.includes(role);
}

/** Pilihan role di dropdown pembuat/pengubah — HRD tidak melihat Owner. */
export function roleOptionsFor(actorRole: string): string[] {
  if (actorRole === "Owner") return [...STANDARD_ROLES];
  if (actorRole === "HRD") return STANDARD_ROLES.filter((r) => r !== "Owner");
  return [];
}

export async function countActiveOwners(): Promise<number> {
  if (!db) return 0;
  const rows = await db
    .select({ id: schema.users.id })
    .from(schema.users)
    .where(and(eq(schema.users.role, "Owner"), eq(schema.users.active, true)));
  return rows.length;
}

/** Daftar pengguna yang boleh dilihat aktor ini (HRD tidak melihat Owner). */
export async function listVisibleUsers(actor: Actor): Promise<UserRow[]> {
  if (!db) return [];
  const rows = await db.select().from(schema.users).orderBy(schema.users.id);
  const visible = actor.role === "HRD" ? rows.filter((u) => u.role !== "Owner") : rows;
  return visible.map((u) => ({
    id: u.id,
    username: u.username,
    name: u.name,
    role: u.role,
    active: u.active,
    totpEnabled: u.totpEnabled,
    employeeId: u.employeeId,
    createdAt: u.createdAt,
  }));
}

async function loadTarget(userId: number) {
  if (!db) return undefined;
  const rows = await db.select().from(schema.users).where(eq(schema.users.id, userId));
  return rows[0];
}

/** Aktor ini boleh mengelola pengguna? (Owner/HRD saja.) */
function assertManager(actor: Actor): string | null {
  if (!canOpenUserManagement(actor.role)) return "Hanya Owner atau HRD yang boleh mengelola pengguna.";
  return null;
}

/** Aktor ini boleh menyentuh akun target? (HRD dilarang menyasar akun Owner.) */
function assertTargetAllowed(actor: Actor, target: { role: string; username: string }): string | null {
  if (actor.role === "HRD" && target.role === "Owner") {
    return "HRD tidak boleh mengubah akun Owner.";
  }
  return null;
}

function validateUsername(username: string): string | null {
  if (username.length < 3) return "Username minimal 3 karakter.";
  if (/\s/.test(username)) return "Username tidak boleh mengandung spasi.";
  if (!/^[a-zA-Z0-9._-]+$/.test(username)) return "Username hanya boleh berisi huruf, angka, titik, garis bawah, dan strip.";
  return null;
}

function validatePassword(password: string, confirm: string): string | null {
  if (password.length < 8) return "Kata sandi minimal 8 karakter.";
  if (password !== confirm) return "Konfirmasi kata sandi tidak sama.";
  return null;
}

// ── Buat pengguna baru ──────────────────────────────────────────────────

export async function createUser(
  actor: Actor,
  input: { name: string; username: string; role: string; password: string; confirmPassword: string },
): Promise<UserResult> {
  const denied = assertManager(actor);
  if (denied) return { ok: false, error: denied };
  if (!db) return { ok: false, error: "Database tidak tersedia." };
  const name = input.name.trim();
  const username = input.username.trim().toLowerCase();
  const role = input.role.trim();
  if (!name) return { ok: false, error: "Nama harus diisi." };
  const badUsername = validateUsername(username);
  if (badUsername) return { ok: false, error: badUsername };
  if (!roleOptionsFor(actor.role).includes(role)) {
    return { ok: false, error: "Role tidak valid untuk Anda." };
  }
  const badPassword = validatePassword(input.password, input.confirmPassword);
  if (badPassword) return { ok: false, error: badPassword };

  let inserted: { id: number }[];
  try {
    inserted = await db
      .insert(schema.users)
      .values({
        companyId: 1,
        name,
        username,
        email: "",
        passwordHash: await hashPassword(input.password),
        role,
        employeeId: null,
        totpEnabled: false,
        totpSecret: "",
        active: true,
      })
      .returning({ id: schema.users.id });
  } catch {
    return { ok: false, error: `Username “${username}” sudah dipakai. Pilih username lain.` };
  }
  await logAudit(actorLabel(actor), "Pengguna dibuat", `${username} (${name}, ${role}) dibuat oleh ${actorLabel(actor)}.`);
  return { ok: true, message: `Pengguna ${username} berhasil dibuat.`, userId: inserted[0].id };
}

// ── Ubah pengguna (nama, username, role, status aktif) ──────────────────
// Username BOLEH diubah di tempat (keputusan pemilik 2026-12-10): akun
// tetap satu, jejak audit & riwayat kerja tetap utuh. Kata sandi, 2FA,
// dan role tidak berubah akibat ganti username. Sesi login yang sedang
// jalan tetap berlaku karena sesi terikat userId, bukan username
// (lihat src/lib/auth.ts: sessions.userId).
export async function updateUser(
  actor: Actor,
  input: { userId: number; name: string; role: string; active: boolean; username?: string },
): Promise<UserResult> {
  const denied = assertManager(actor);
  if (denied) return { ok: false, error: denied };
  if (!db) return { ok: false, error: "Database tidak tersedia." };
  const target = await loadTarget(input.userId);
  if (!target) return { ok: false, error: "Pengguna tidak ditemukan." };
  const targetDenied = assertTargetAllowed(actor, target);
  if (targetDenied) return { ok: false, error: targetDenied };

  const name = input.name.trim();
  if (!name) return { ok: false, error: "Nama harus diisi." };
  // Username baru (opsional — bila tidak dikirim, nama lama dipertahankan).
  // Aturan sama seperti pembuatan akun: lowercase, min 3 karakter, tanpa
  // spasi, dan harus unik.
  let newUsername = target.username;
  let usernameChanged = false;
  if (input.username !== undefined) {
    newUsername = input.username.trim().toLowerCase();
    const badUsername = validateUsername(newUsername);
    if (badUsername) return { ok: false, error: badUsername };
    usernameChanged = newUsername !== target.username;
    if (usernameChanged) {
      const clash = await db
        .select({ id: schema.users.id })
        .from(schema.users)
        .where(and(eq(schema.users.companyId, target.companyId), eq(schema.users.username, newUsername)));
      if (clash.length > 0) {
        return { ok: false, error: `Username “${newUsername}” sudah dipakai. Pilih username lain.` };
      }
    }
  }
  const role = input.role.trim();
  if (!roleOptionsFor(actor.role).includes(role)) {
    return { ok: false, error: "Role tidak valid untuk Anda." };
  }
  const isSelf = target.id === actor.id;
  if (isSelf && role !== target.role) {
    return { ok: false, error: "Role akun sendiri tidak boleh diubah — minta Owner lain yang mengubahnya." };
  }
  if (isSelf && !input.active) {
    return { ok: false, error: "Akun sendiri tidak boleh dinonaktifkan." };
  }
  // Pengaman Owner terakhir: jangan sampai tidak ada Owner aktif tersisa.
  if (target.role === "Owner" && target.active && (!input.active || role !== "Owner")) {
    const owners = await countActiveOwners();
    if (owners <= 1) {
      return { ok: false, error: "Tidak bisa: ini Owner aktif terakhir. Buat Owner lain dulu." };
    }
  }

  try {
    await db
      .update(schema.users)
      .set({ name, username: newUsername, role, active: input.active })
      .where(eq(schema.users.id, target.id));
  } catch {
    // Pengaman terakhir (unique constraint company+username) bila ada
    // balapan dengan pembuatan akun lain di saat yang sama.
    return { ok: false, error: `Username “${newUsername}” sudah dipakai. Pilih username lain.` };
  }
  if (usernameChanged) {
    await logAudit(
      actorLabel(actor),
      "Username diubah",
      `Username ${target.username} diubah menjadi ${newUsername} oleh ${actorLabel(actor)} (pengguna: ${name}, role ${role}, status ${input.active ? "aktif" : "nonaktif"}).`,
    );
    return { ok: true, message: `Username berhasil diubah menjadi ${newUsername}. Login berikutnya memakai username baru.` };
  }
  await logAudit(
    actorLabel(actor),
    "Pengguna diubah",
    `${target.username} (${target.name}) diubah oleh ${actorLabel(actor)}: nama “${name}”, role ${role}, status ${input.active ? "aktif" : "nonaktif"}.`,
  );
  return { ok: true, message: `Pengguna ${target.username} berhasil diubah.` };
}

// ── Reset kata sandi pengguna lain ──────────────────────────────────────

export async function resetUserPassword(
  actor: Actor,
  input: { userId: number; password: string; confirmPassword: string },
): Promise<UserResult> {
  const denied = assertManager(actor);
  if (denied) return { ok: false, error: denied };
  if (!db) return { ok: false, error: "Database tidak tersedia." };
  const target = await loadTarget(input.userId);
  if (!target) return { ok: false, error: "Pengguna tidak ditemukan." };
  const targetDenied = assertTargetAllowed(actor, target);
  if (targetDenied) return { ok: false, error: targetDenied };
  if (target.id === actor.id) {
    return { ok: false, error: "Kata sandi sendiri diganti lewat menu Keamanan, bukan dari sini." };
  }
  const badPassword = validatePassword(input.password, input.confirmPassword);
  if (badPassword) return { ok: false, error: badPassword };

  await db
    .update(schema.users)
    .set({ passwordHash: await hashPassword(input.password) })
    .where(eq(schema.users.id, target.id));
  await logAudit(actorLabel(actor), "Kata sandi pengguna direset", `Kata sandi ${target.username} (${target.name}) direset oleh ${actorLabel(actor)}.`);
  return { ok: true, message: `Kata sandi ${target.username} berhasil direset.` };
}

/** Cek login untuk keperluan uji: username + kata sandi benar dan akun aktif? */
export async function checkLogin(username: string, password: string): Promise<boolean> {
  if (!db) return false;
  const rows = await db.select().from(schema.users).where(eq(schema.users.username, username.toLowerCase()));
  const user = rows[0];
  if (!user || !user.active) return false;
  return verifyPassword(password, user.passwordHash);
}
