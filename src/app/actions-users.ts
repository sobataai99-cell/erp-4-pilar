"use server";

import { revalidatePath } from "next/cache";
import { getSessionUser } from "@/lib/auth";
import { createUser, updateUser, resetUserPassword } from "@/lib/users";

/**
 * Server Actions Manajemen Pengguna (Pengaturan → Pengguna).
 * Lapisan tipis di atas src/lib/users.ts — semua aturan akses (Owner
 * vs HRD, larangan menyasar akun Owner, pengaman akun sendiri & Owner
 * terakhir) ditegakkan di lib, jadi tidak bisa dilewati dari UI.
 */

type ActionResult = { ok: boolean; error?: string; message?: string };

function str(v: FormDataEntryValue | null): string {
  return typeof v === "string" ? v.trim() : "";
}

/** Buat pengguna baru (nama, username unik, role, kata sandi). */
export async function createUserAction(formData: FormData): Promise<ActionResult> {
  const actor = await getSessionUser();
  if (!actor) return { ok: false, error: "Anda belum masuk." };
  const r = await createUser(actor, {
    name: str(formData.get("name")),
    username: str(formData.get("username")),
    role: str(formData.get("role")),
    password: String(formData.get("password") ?? ""),
    confirmPassword: String(formData.get("confirmPassword") ?? ""),
  });
  if (r.ok) revalidatePath("/pengaturan/pengguna");
  return r;
}

/** Ubah pengguna (nama, username, role, status aktif). */
export async function updateUserAction(formData: FormData): Promise<ActionResult> {
  const actor = await getSessionUser();
  if (!actor) return { ok: false, error: "Anda belum masuk." };
  const usernameRaw = formData.get("username");
  const r = await updateUser(actor, {
    userId: Number(formData.get("userId")),
    name: str(formData.get("name")),
    role: str(formData.get("role")),
    active: formData.get("active") === "true",
    ...(typeof usernameRaw === "string" ? { username: usernameRaw } : {}),
  });
  if (r.ok) revalidatePath("/pengaturan/pengguna");
  return r;
}

/** Reset kata sandi pengguna lain. */
export async function resetUserPasswordAction(formData: FormData): Promise<ActionResult> {
  const actor = await getSessionUser();
  if (!actor) return { ok: false, error: "Anda belum masuk." };
  const r = await resetUserPassword(actor, {
    userId: Number(formData.get("userId")),
    password: String(formData.get("password") ?? ""),
    confirmPassword: String(formData.get("confirmPassword") ?? ""),
  });
  if (r.ok) revalidatePath("/pengaturan/pengguna");
  return r;
}
