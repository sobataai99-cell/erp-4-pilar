"use client";

import { useState } from "react";
import {
  changePasswordAction,
  setup2faAction,
  verify2faSetupAction,
  disable2faAction,
} from "@/app/actions-auth";
import { Card, CardHeader, Field, inputCls, SubmitButton, Badge } from "@/components/ui";
import PasswordInput from "@/components/PasswordInput";

/** Formulir keamanan akun sendiri (client): ganti kata sandi + setup/matikan 2FA. */
export default function KeamananClient({
  user,
}: {
  user: { name: string; username: string; role: string; totpEnabled: boolean };
}) {
  const [pwMsg, setPwMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pwBusy, setPwBusy] = useState(false);

  const [totpEnabled, setTotpEnabled] = useState(user.totpEnabled);
  const [setup, setSetup] = useState<{ secret: string; qr: string } | null>(null);
  const [setupCode, setSetupCode] = useState("");
  const [setupMsg, setSetupMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [setupBusy, setSetupBusy] = useState(false);

  async function submitPassword(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPwMsg(null);
    setPwBusy(true);
    try {
      const r = await changePasswordAction(new FormData(e.currentTarget));
      setPwMsg({ ok: r.ok, text: r.ok ? (r.message ?? "Kata sandi berhasil diganti.") : (r.error ?? "Gagal mengganti kata sandi.") });
      if (r.ok) e.currentTarget.reset();
    } finally {
      setPwBusy(false);
    }
  }

  async function startSetup() {
    setSetupMsg(null);
    setSetupBusy(true);
    try {
      const r = await setup2faAction();
      if (!r.ok || !r.secret || !r.qr) {
        setSetupMsg({ ok: false, text: r.error ?? "Gagal membuat kode QR." });
        return;
      }
      setSetup({ secret: r.secret, qr: r.qr });
    } finally {
      setSetupBusy(false);
    }
  }

  async function submitSetup(e: React.FormEvent) {
    e.preventDefault();
    if (!setup) return;
    setSetupMsg(null);
    setSetupBusy(true);
    try {
      const fd = new FormData();
      fd.set("secret", setup.secret);
      fd.set("code", setupCode);
      const r = await verify2faSetupAction(fd);
      setSetupMsg({ ok: r.ok, text: r.ok ? (r.message ?? "2FA berhasil diaktifkan.") : (r.error ?? "Kode authenticator salah") });
      if (r.ok) {
        setTotpEnabled(true);
        setSetup(null);
        setSetupCode("");
      }
    } finally {
      setSetupBusy(false);
    }
  }

  async function submitDisable() {
    if (!window.confirm("Matikan 2FA untuk akun ini? Login berikutnya tidak lagi meminta kode authenticator.")) return;
    setSetupMsg(null);
    setSetupBusy(true);
    try {
      const r = await disable2faAction();
      setSetupMsg({ ok: r.ok, text: r.ok ? (r.message ?? "2FA dimatikan.") : (r.error ?? "Gagal mematikan 2FA.") });
      if (r.ok) setTotpEnabled(false);
    } finally {
      setSetupBusy(false);
    }
  }

  return (
    <div className="grid gap-3 lg:grid-cols-2">
      {/* Ganti kata sandi */}
      <Card>
        <CardHeader title="Ganti kata sandi" sub={`Akun ${user.name} (${user.username}, ${user.role}). Kata sandi baru minimal 8 karakter.`} />
        <form onSubmit={submitPassword} className="grid gap-3 p-3">
          <Field label="Kata sandi lama">
            <PasswordInput name="oldPassword" required autoComplete="current-password" className={inputCls} />
          </Field>
          <Field label="Kata sandi baru">
            <PasswordInput name="newPassword" required minLength={8} autoComplete="new-password" className={inputCls} />
          </Field>
          <Field label="Ulangi kata sandi baru">
            <PasswordInput name="confirmPassword" required minLength={8} autoComplete="new-password" className={inputCls} />
          </Field>
          {pwMsg && (
            <p className={`rounded-xl px-3 py-2 text-sm font-medium ${pwMsg.ok ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`} role="alert">
              {pwMsg.text}
            </p>
          )}
          <div>
            <SubmitButton label={pwBusy ? "Menyimpan…" : "Simpan kata sandi baru"} />
          </div>
        </form>
      </Card>

      {/* 2FA */}
      <Card>
        <CardHeader
          title="Autentikator dua langkah (2FA)"
          sub="Login jadi dua lapis: kata sandi + kode 6 digit dari aplikasi authenticator di HP."
          action={totpEnabled ? <Badge tone="emerald">2FA aktif</Badge> : <Badge tone="stone">2FA belum aktif</Badge>}
        />
        <div className="grid gap-3 p-3">
          {!totpEnabled && !setup && (
            <>
              <p className="text-sm leading-relaxed text-slate-500">
                Tekan tombol di bawah, lalu pindai kode QR dengan aplikasi authenticator (mis. Google Authenticator atau
                Microsoft Authenticator). Setelah itu masukkan kode 6 digit yang tampil di aplikasi.
              </p>
              {setupMsg && (
                <p className={`rounded-xl px-3 py-2 text-sm font-medium ${setupMsg.ok ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`} role="alert">
                  {setupMsg.text}
                </p>
              )}
              <div>
                <button
                  type="button"
                  onClick={startSetup}
                  disabled={setupBusy}
                  className="rounded-xl bg-blue-800 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-900 disabled:opacity-60"
                >
                  {setupBusy ? "Membuat kode…" : "Aktifkan 2FA"}
                </button>
              </div>
            </>
          )}

          {!totpEnabled && setup && (
            <form onSubmit={submitSetup} className="grid gap-3">
              <div className="flex flex-col items-center gap-3">
                <img src={setup.qr} alt="Kode QR untuk aplikasi authenticator" className="h-48 w-48 rounded-xl border border-slate-200" />
                <p className="text-center text-xs leading-relaxed text-slate-500">
                  Bila QR tidak bisa dipindai, masukkan kode rahasia ini manual di aplikasi authenticator:
                </p>
                <code className="rounded-lg bg-slate-100 px-3 py-2 font-mono text-sm break-all text-slate-800">{setup.secret}</code>
                <p className="text-center text-xs font-semibold text-amber-700">
                  Kode rahasia ini hanya tampil sekali — jangan dibagikan ke siapa pun.
                </p>
              </div>
              <Field label="Kode 6 digit dari aplikasi authenticator">
                <input
                  value={setupCode}
                  onChange={(e) => setSetupCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  required
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  placeholder="123456"
                  className={`${inputCls} text-center font-mono text-lg tracking-[0.3em]`}
                />
              </Field>
              {setupMsg && (
                <p className={`rounded-xl px-3 py-2 text-sm font-medium ${setupMsg.ok ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`} role="alert">
                  {setupMsg.text}
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                <SubmitButton label={setupBusy ? "Memeriksa…" : "Verifikasi & aktifkan 2FA"} />
                <button
                  type="button"
                  onClick={() => {
                    setSetup(null);
                    setSetupCode("");
                    setSetupMsg(null);
                  }}
                  className="rounded-xl px-4 py-2 text-sm font-semibold text-slate-600 ring-1 ring-inset ring-slate-200 hover:bg-slate-50"
                >
                  Batal
                </button>
              </div>
            </form>
          )}

          {totpEnabled && (
            <>
              <p className="text-sm leading-relaxed text-slate-500">
                2FA sudah aktif untuk akun ini. Setiap login akan meminta kode 6 digit dari aplikasi authenticator Anda.
              </p>
              {setupMsg && (
                <p className={`rounded-xl px-3 py-2 text-sm font-medium ${setupMsg.ok ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`} role="alert">
                  {setupMsg.text}
                </p>
              )}
              <div>
                <button
                  type="button"
                  onClick={submitDisable}
                  disabled={setupBusy}
                  className="rounded-xl bg-rose-50 px-4 py-2 text-sm font-semibold text-rose-700 ring-1 ring-inset ring-rose-200 hover:bg-rose-100 disabled:opacity-60"
                >
                  Matikan 2FA
                </button>
              </div>
            </>
          )}
        </div>
      </Card>
    </div>
  );
}
