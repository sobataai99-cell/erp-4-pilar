import { cookies } from "next/headers";
import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { generateSecret as otpGenerateSecret, generateURI, verifySync } from "otplib";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import * as schema from "@/db/schema";

/**
 * Login & sesi (Tahap 2).
 * Sesi = token acak di tabel sessions + cookie httpOnly "erp-session".
 * Kata sandi disimpan sebagai hash bcrypt, tidak pernah mentah.
 * 2FA memakai TOTP (aplikasi authenticator seperti Google Authenticator).
 */

export const SESSION_COOKIE = "erp-session";
const SESSION_DAYS = 7;

export type SessionUser = { id: number; name: string; username: string; role: string; employeeId: string | null; totpEnabled: boolean };

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 10);
}

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  try {
    return await bcrypt.compare(plain, hash);
  } catch {
    return false;
  }
}

export async function createSession(userId: number): Promise<string> {
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  if (db) {
    await db.insert(schema.sessions).values({ id: token, companyId: 1, userId, expiresAt });
  }
  const c = await cookies();
  c.set(SESSION_COOKIE, token, {
    httpOnly: true,
    path: "/",
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
  return token;
}

export async function destroySession(): Promise<void> {
  const c = await cookies();
  const token = c.get(SESSION_COOKIE)?.value;
  if (token && db) {
    try {
      await db.delete(schema.sessions).where(eq(schema.sessions.id, token));
    } catch { /* abaikan */ }
  }
  c.delete(SESSION_COOKIE);
}

/** Pengguna dari sesi aktif; null bila belum login / sesi kedaluwarsa. */
export async function getSessionUser(): Promise<SessionUser | null> {
  if (!db) return null;
  let token: string | undefined;
  try {
    const c = await cookies();
    token = c.get(SESSION_COOKIE)?.value;
  } catch {
    return null; // di luar konteks request (skrip uji) = tidak ada sesi
  }
  if (!token) return null;
  try {
    const rows = await db.select().from(schema.sessions).where(eq(schema.sessions.id, token));
    if (rows.length === 0) return null;
    const s = rows[0];
    if (s.expiresAt.getTime() < Date.now()) {
      await db.delete(schema.sessions).where(eq(schema.sessions.id, token));
      return null;
    }
    const users = await db.select().from(schema.users).where(eq(schema.users.id, s.userId));
    if (users.length === 0 || !users[0].active) return null;
    const u = users[0];
    return { id: u.id, name: u.name, username: u.username, role: u.role, employeeId: u.employeeId, totpEnabled: u.totpEnabled };
  } catch {
    return null;
  }
}

/** Nama pengguna aktif untuk jejak audit; "Sistem" bila tidak ada sesi (mode contoh). */
export async function currentActor(): Promise<string> {
  const u = await getSessionUser();
  return u ? `${u.name} (${u.role})` : "Sistem";
}

// ── 2FA TOTP (otplib v13, API fungsional) ─────────────────────────────

export function newTotpSecret(): string {
  return otpGenerateSecret();
}

export function totpAuthUrl(secret: string, username: string): string {
  return generateURI({ issuer: "ERP 4 Pilar", label: username, secret });
}

export function verifyTotp(secret: string, token: string): boolean {
  try {
    // Toleransi 30 detik (1 langkah waktu) untuk jam HP yang sedikit meleset.
    const r = verifySync({ secret, token: token.replace(/\s/g, ""), epochTolerance: 30 });
    return r.valid;
  } catch {
    return false;
  }
}
