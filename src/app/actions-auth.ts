"use server";

import { writeAudit } from "@/lib/audit";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import QRCode from "qrcode";
import { db } from "@/db";
import * as schema from "@/db/schema";
import {
  createSession,
  destroySession,
  getSessionUser,
  hashPassword,
  verifyPassword,
  newTotpSecret,
  totpAuthUrl,
  verifyTotp,
  currentActor,
} from "@/lib/auth";
import { setSetting } from "@/lib/settings";
import { decideApproval } from "@/lib/approvals";
import { adjustStock, nextJournalId, postJournal } from "@/lib/journal";
import { lockedPeriodError } from "@/lib/periods";
import { todayStr } from "@/lib/data";
import { executeSalesReturn, executePurchaseReturn } from "@/lib/returns";
import { executeApprovedReversal, rejectReversal } from "@/lib/reversal";

/**
 * Server Actions keamanan & approval (Tahap 2, Paket 1):
 * login/logout, 2FA, ganti kata sandi, pengaturan perusahaan,
 * dan putusan approval (termasuk eksekusi retur & penyesuaian stok).
 */

type ActionResult = { ok: boolean; error?: string; message?: string };

/** Catat jejak ke audit_logs. Audit tidak boleh menggagalkan aksi utama. */
async function logAudit(actor: string, action: string, note: string, extra?: { menu?: string; entity?: string; beforeValue?: string; afterValue?: string }) {
  await writeAudit({ actor, action, note, ...extra });
}

function str(v: FormDataEntryValue | null): string {
  return typeof v === "string" ? v.trim() : "";
}

// ── Login / logout ──────────────────────────────────────────────────────

/** Langkah 1 login: cek username + kata sandi. */
export async function loginAction(
  formData: FormData,
): Promise<{ ok: boolean; needsTotp?: boolean; error?: string }> {
  const username = str(formData.get("username"));
  const password = String(formData.get("password") ?? "");
  if (!db || !username || !password) {
    return { ok: false, error: "Username atau kata sandi salah" };
  }
  const rows = await db.select().from(schema.users).where(eq(schema.users.username, username));
  const user = rows[0];
  if (!user || !user.active || !(await verifyPassword(password, user.passwordHash))) {
    await logAudit(username || "tidak diketahui", "Login gagal", "Username atau kata sandi salah.");
    return { ok: false, error: "Username atau kata sandi salah" };
  }
  // 2FA aktif → jangan buat sesi dulu; minta kode authenticator (langkah 2).
  if (user.totpEnabled) {
    return { ok: true, needsTotp: true };
  }
  await createSession(user.id);
  await logAudit(`${user.name} (${user.role})`, "Login", `Masuk sebagai ${user.username}.`);
  return { ok: true };
}

/** Langkah 2 login: cek kode 6 digit dari aplikasi authenticator. */
export async function verifyTotpLoginAction(
  formData: FormData,
): Promise<{ ok: boolean; error?: string }> {
  const username = str(formData.get("username"));
  const code = str(formData.get("code"));
  if (!db || !username || !code) {
    return { ok: false, error: "Kode authenticator salah" };
  }
  const rows = await db.select().from(schema.users).where(eq(schema.users.username, username));
  const user = rows[0];
  if (!user || !user.active || !user.totpEnabled || !verifyTotp(user.totpSecret, code)) {
    await logAudit(username, "Login gagal", "Kode authenticator salah.");
    return { ok: false, error: "Kode authenticator salah" };
  }
  await createSession(user.id);
  await logAudit(`${user.name} (${user.role})`, "Login", `Masuk sebagai ${user.username} (2FA).`);
  return { ok: true };
}

export async function logoutAction(): Promise<void> {
  const actor = await currentActor();
  await destroySession();
  await logAudit(actor, "Logout", "Keluar dari aplikasi.");
  redirect("/login");
}

// ── 2FA ─────────────────────────────────────────────────────────────────

/**
 * Mulai setup 2FA: buat secret baru + QR-nya.
 * Secret dikembalikan ke layar dan hanya ditampilkan SEKALI — simpan
 * belum dilakukan di sini; penyimpanan terjadi di verify2faSetupAction
 * setelah pengguna membuktikan kode dari aplikasinya benar.
 */
export async function setup2faAction(): Promise<{ ok: boolean; secret?: string; qr?: string; error?: string }> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "Anda belum masuk." };
  try {
    const secret = newTotpSecret();
    const qr = await QRCode.toDataURL(totpAuthUrl(secret, user.username));
    return { ok: true, secret, qr };
  } catch {
    return { ok: false, error: "Gagal membuat kode QR. Coba lagi." };
  }
}

/** Selesaikan setup 2FA: kode benar → simpan secret & aktifkan 2FA. */
export async function verify2faSetupAction(formData: FormData): Promise<ActionResult> {
  const user = await getSessionUser();
  if (!user || !db) return { ok: false, error: "Anda belum masuk." };
  const secret = str(formData.get("secret"));
  const code = str(formData.get("code"));
  if (!secret || !code) return { ok: false, error: "Kode authenticator salah" };
  if (!verifyTotp(secret, code)) {
    return { ok: false, error: "Kode authenticator salah" };
  }
  await db
    .update(schema.users)
    .set({ totpSecret: secret, totpEnabled: true })
    .where(eq(schema.users.id, user.id));
  await logAudit(`${user.name} (${user.role})`, "2FA diaktifkan", "Autentikator dua langkah diaktifkan untuk akun ini.");
  revalidatePath("/pengaturan/keamanan");
  return { ok: true, message: "2FA berhasil diaktifkan." };
}

/** Matikan 2FA untuk akun sendiri. */
export async function disable2faAction(): Promise<ActionResult> {
  const user = await getSessionUser();
  if (!user || !db) return { ok: false, error: "Anda belum masuk." };
  await db
    .update(schema.users)
    .set({ totpSecret: "", totpEnabled: false })
    .where(eq(schema.users.id, user.id));
  await logAudit(`${user.name} (${user.role})`, "2FA dimatikan", "Autentikator dua langkah dimatikan untuk akun ini.");
  revalidatePath("/pengaturan/keamanan");
  return { ok: true, message: "2FA dimatikan." };
}

// ── Kata sandi ──────────────────────────────────────────────────────────

export async function changePasswordAction(formData: FormData): Promise<ActionResult> {
  const user = await getSessionUser();
  if (!user || !db) return { ok: false, error: "Anda belum masuk." };
  const oldPassword = String(formData.get("oldPassword") ?? "");
  const newPassword = String(formData.get("newPassword") ?? "");
  const confirmPassword = String(formData.get("confirmPassword") ?? "");
  if (!oldPassword || !newPassword) return { ok: false, error: "Isi semua kolom kata sandi." };
  if (newPassword.length < 8) return { ok: false, error: "Kata sandi baru minimal 8 karakter." };
  if (newPassword !== confirmPassword) return { ok: false, error: "Konfirmasi kata sandi baru tidak sama." };
  const rows = await db.select().from(schema.users).where(eq(schema.users.id, user.id));
  const row = rows[0];
  if (!row || !(await verifyPassword(oldPassword, row.passwordHash))) {
    return { ok: false, error: "Kata sandi lama salah." };
  }
  await db
    .update(schema.users)
    .set({ passwordHash: await hashPassword(newPassword) })
    .where(eq(schema.users.id, user.id));
  await logAudit(`${user.name} (${user.role})`, "Kata sandi diganti", "Kata sandi akun ini diganti.");
  return { ok: true, message: "Kata sandi berhasil diganti." };
}

// ── Pengaturan perusahaan ────────────────────────────────────────────────

const COMPANY_SETTINGS_ROLES = ["Owner", "Direktur", "Finance", "Finance & Akuntansi"];

function numField(v: FormDataEntryValue | null, fallback: number): number {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

/** Simpan pengaturan perusahaan (PKP, ambang approval, faktur pajak, QRIS, rekening POS). */
export async function saveCompanySettingsAction(formData: FormData): Promise<ActionResult> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "Anda belum masuk." };
  if (!COMPANY_SETTINGS_ROLES.includes(user.role)) {
    return { ok: false, error: "Hanya Owner, Direktur, atau Finance yang boleh mengubah pengaturan perusahaan." };
  }
  const pkp = formData.get("pkp") === "true" ? "true" : "false";
  const discountPct = numField(formData.get("approval_discount_pct"), 10);
  const poAmount = numField(formData.get("approval_po_amount"), 10000000);
  const poAmountL2 = numField(formData.get("approval_po_amount_l2"), 50000000);
  const returAmountL2 = numField(formData.get("approval_retur_amount_l2"), 5000000);
  const pembalikanAmount = numField(formData.get("approval_pembalikan_amount"), 1000000);
  const taxPrefix = str(formData.get("tax_invoice_prefix")) || "010.000";
  const taxYear = str(formData.get("tax_invoice_year")) || "26";
  const cashAccount = str(formData.get("pos_cash_account")) || "Kas";
  const bankAccount = str(formData.get("pos_bank_account")) || "Bank BCA";
  const qrisImage = str(formData.get("qris_image"));
  const removeQris = formData.get("remove_qris") === "true";

  await setSetting("pkp", pkp);
  await setSetting("approval_discount_pct", String(discountPct));
  await setSetting("approval_po_amount", String(poAmount));
  await setSetting("approval_po_amount_l2", String(poAmountL2));
  await setSetting("approval_retur_amount_l2", String(returAmountL2));
  await setSetting("approval_pembalikan_amount", String(pembalikanAmount));
  await setSetting("tax_invoice_prefix", taxPrefix);
  await setSetting("tax_invoice_year", taxYear);
  await setSetting("pos_cash_account", cashAccount);
  await setSetting("pos_bank_account", bankAccount);
  // Gambar QRIS hanya berubah bila ada unggahan baru / diminta hapus.
  if (removeQris) {
    await setSetting("qris_image", "");
  } else if (qrisImage) {
    await setSetting("qris_image", qrisImage);
  }
  await logAudit(
    `${user.name} (${user.role})`,
    "Pengaturan perusahaan diubah",
    `PKP ${pkp === "true" ? "aktif" : "nonaktif"}; ambang diskon ${discountPct}%; PO L1 Rp${poAmount.toLocaleString("id-ID")}, L2 Rp${poAmountL2.toLocaleString("id-ID")}; retur L2 Rp${returAmountL2.toLocaleString("id-ID")}; pembalikan approval Rp${pembalikanAmount.toLocaleString("id-ID")}; awalan faktur ${taxPrefix}.${taxYear}.`,
  );
  revalidatePath("/pengaturan/perusahaan");
  return { ok: true, message: "Pengaturan perusahaan disimpan." };
}

// ── Approval ────────────────────────────────────────────────────────────

/**
 * Putuskan satu approval. Bila disetujui penuh:
 * - retur → eksekusi lewat lib/returns.ts (Paket 3): sales → executeSalesReturn,
 *   purchase → executePurchaseReturn, dipilih dari payload.kind.
 * - penyesuaian_stok → jalankan adjustStock dari payload.
 */
export async function decideApprovalAction(formData: FormData): Promise<ActionResult> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "Anda belum masuk." };
  const approvalId = Number(formData.get("approvalId"));
  const decision = str(formData.get("decision"));
  if (!Number.isFinite(approvalId) || (decision !== "disetujui" && decision !== "ditolak")) {
    return { ok: false, error: "Permintaan tidak valid." };
  }
  const result = await decideApproval(approvalId, decision, user);
  if (!result) {
    return { ok: false, error: "Approval tidak bisa diputuskan — mungkin sudah diputuskan, atau role Anda tidak boleh menyetujui level ini." };
  }
  const actor = `${user.name} (${user.role})`;
  if (decision === "ditolak") {
    // Standar pembalikan: penolakan mengubah status dokumen pembalik/retur
    // jadi ditolak, tidak nyangkut "menunggu".
    if (db && result.type === "retur") {
      const p = result.payload ?? {};
      const returnId = typeof p.returnId === "string" ? p.returnId : result.refId;
      if (p.kind === "purchase") {
        await db.update(schema.purchaseReturns).set({ status: "ditolak" }).where(eq(schema.purchaseReturns.id, returnId));
      } else {
        await db.update(schema.salesReturns).set({ status: "ditolak" }).where(eq(schema.salesReturns.id, returnId));
      }
    }
    if (result.type === "pembalikan") {
      const p = result.payload ?? {};
      await rejectReversal(typeof p.revId === "string" ? p.revId : result.refId, actor);
    }
    await logAudit(actor, `Approval #${result.id} ditolak`, `${result.title} — ${result.detail}`);
    revalidatePath("/pengaturan/approval");
    return { ok: true, message: "Approval ditolak." };
  }
  if (result.status === "menunggu") {
    // Level 1 menyetujui, masih menunggu level 2.
    await logAudit(actor, `Approval #${result.id} disetujui level 1`, `${result.title} — masih menunggu persetujuan level 2.`);
    revalidatePath("/pengaturan/approval");
    return { ok: true, message: "Disetujui level 1. Masih menunggu persetujuan level 2." };
  }
  // Disetujui penuh → eksekusi bila jenisnya butuh eksekusi.
  await logAudit(actor, `Approval #${result.id} disetujui`, `${result.title} — ${result.detail}`);
  if (result.type === "retur") {
    // Payload retur: { returnId, kind: "sales" | "purchase" } (dari actions-retur.ts).
    const p = result.payload ?? {};
    const returnId = typeof p.returnId === "string" ? p.returnId : result.refId;
    const kind = p.kind === "purchase" ? "purchase" : "sales";
    const r =
      kind === "purchase"
        ? await executePurchaseReturn(returnId, actor)
        : await executeSalesReturn(returnId, actor);
    await logAudit(
      actor,
      `Retur ${returnId} ${r.ok ? "dieksekusi" : "gagal dieksekusi"}`,
      r.ok
        ? `Approval #${result.id} disetujui; retur ${kind === "purchase" ? "pembelian" : "penjualan"} dijalankan.`
        : `Gagal: ${r.error ?? "tidak diketahui"} (approval #${result.id}).`,
    );
  } else if (result.type === "pembalikan") {
    const p = result.payload ?? {};
    const revId = typeof p.revId === "string" ? p.revId : result.refId;
    const r = await executeApprovedReversal(revId, actor);
    await logAudit(
      actor,
      `Pembalikan ${revId} ${r.ok ? "dieksekusi" : "gagal dieksekusi"}`,
      r.ok
        ? `Approval #${result.id} disetujui; satu rantai dibalik atomik. ${(r.summary ?? []).join("; ")}`
        : `Gagal: ${r.error ?? "tidak diketahui"} (approval #${result.id}). Dokumen pembalik tetap menunggu — perbaiki penyebabnya lalu setujui ulang lewat dokumen baru.`,
    );
    if (!r.ok) {
      revalidatePath("/pengaturan/approval");
      return { ok: false, error: `Approval disetujui tapi eksekusi pembalikan gagal: ${r.error ?? "tidak diketahui"}` };
    }
  } else if (result.type === "penyesuaian_stok") {
    const p = result.payload ?? {};
    const productId = typeof p.productId === "string" ? p.productId : "";
    const delta = Number(p.delta);
    const warehouse = typeof p.warehouse === "string" ? p.warehouse : undefined;
    const note = typeof p.note === "string" ? p.note : `Penyesuaian stok (approval #${result.id})`;
    if (productId && Number.isFinite(delta) && delta !== 0) {
      // Penyesuaian masuk dinilai rata-rata berjalan (rata-rata tidak
      // berubah), keluar memakai rata-rata terbaru. Jurnal persediaannya
      // dicek dulu (periode + COA) supaya stok tidak bergerak tanpa jurnal:
      // masuk Dr Persediaan/Cr Pendapatan Lain-lain (selisih opname),
      // keluar Dr Beban Kerugian Barang/Cr Persediaan.
      const lockError = await lockedPeriodError(todayStr());
      const coa = db ? await db.select().from(schema.chartOfAccounts) : [];
      const prod = db ? (await db.select().from(schema.products).where(eq(schema.products.id, productId)))[0] : undefined;
      const invCode = prod?.type === "bahan" ? "1301" : "1302";
      const contraCode = delta > 0 ? "4301" : "6702";
      const coaMissing = [invCode, contraCode].filter((code) => !coa.some((a) => a.code === code));
      if (lockError || coaMissing.length > 0) {
        await logAudit(
          actor,
          `Penyesuaian stok ${productId} gagal`,
          `Gagal: ${lockError ?? `Akun ${coaMissing.join(", ")} tidak ditemukan di COA`} (approval #${result.id}).`,
        );
      } else {
        const r = await adjustStock(productId, delta, "penyesuaian_stok", result.refId, note, { warehouse });
        let journalId = "";
        let journalError = "";
        if (r.ok && (r.totalCost ?? 0) > 0) {
          journalId = await nextJournalId();
          const value = r.totalCost ?? 0;
          const j = await postJournal({
            id: journalId,
            date: todayStr(),
            sourceType: "penyesuaian_stok",
            sourceId: result.refId,
            description: `Penyesuaian stok ${productId} (${delta > 0 ? "+" : ""}${delta} unit)`,
            lines: delta > 0
              ? [
                  { accountCode: invCode, debit: value },
                  { accountCode: contraCode, kredit: value },
                ]
              : [
                  { accountCode: contraCode, debit: value },
                  { accountCode: invCode, kredit: value },
                ],
          });
          if (!j.ok) journalError = j.error ?? "jurnal gagal";
        }
        await logAudit(
          actor,
          `Penyesuaian stok ${productId} ${r.ok ? "dieksekusi" : "gagal"}`,
          r.ok
            ? `${delta > 0 ? "+" : ""}${delta} unit di ${warehouse ?? "Gudang Utama"} senilai Rp${(r.totalCost ?? 0).toLocaleString("id-ID")} (rata-rata Rp${(r.avgCostPrice ?? 0).toLocaleString("id-ID", { maximumFractionDigits: 2 })}; approval #${result.id}${journalId && !journalError ? `; jurnal ${journalId}` : ""}${journalError ? `; PERINGATAN jurnal gagal: ${journalError}` : ""}).`
            : `Gagal: ${r.error ?? "tidak diketahui"} (approval #${result.id}).`,
        );
      }
    } else {
      await logAudit(actor, `Penyesuaian stok belum dieksekusi`, `Payload approval #${result.id} tidak lengkap (productId/delta).`);
    }
  }
  revalidatePath("/pengaturan/approval");
  return { ok: true, message: "Approval disetujui." };
}
