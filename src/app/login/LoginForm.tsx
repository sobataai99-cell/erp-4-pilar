"use client";

import { useState } from "react";
import { loginAction, verifyTotpLoginAction } from "@/app/actions-auth";
import PasswordInput from "@/components/PasswordInput";

/**
 * Formulir login 2 langkah:
 * 1) username + kata sandi → bila akun memakai 2FA, lanjut ke langkah 2;
 * 2) kode 6 digit dari aplikasi authenticator.
 */
export default function LoginForm() {
  const [step, setStep] = useState<1 | 2>(1);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submitStep1(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const fd = new FormData();
      fd.set("username", username);
      fd.set("password", password);
      const r = await loginAction(fd);
      if (!r.ok) {
        setError(r.error ?? "Username atau kata sandi salah");
        return;
      }
      if (r.needsTotp) {
        setStep(2);
        return;
      }
      window.location.href = "/";
    } finally {
      setBusy(false);
    }
  }

  async function submitStep2(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const fd = new FormData();
      fd.set("username", username);
      fd.set("code", code);
      const r = await verifyTotpLoginAction(fd);
      if (!r.ok) {
        setError(r.error ?? "Kode authenticator salah");
        return;
      }
      window.location.href = "/";
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-[#0a0f38] to-[#141a52] px-4 py-10">
      <div className="w-full max-w-sm">
        {/* Brand */}
        <div className="mb-6 text-center">
          <div className="mx-auto w-[140px] rounded-xl bg-white p-2">
            <img src="/logo.png" alt="Logo ERP 4 Pilar" className="h-auto w-full rounded-xl object-cover" />
          </div>
          <h1 className="mt-3 text-2xl font-bold tracking-tight text-white">ERP 4 Pilar</h1>
          <p className="mt-1 text-sm text-blue-200/80">Marketing, Sales, Purchasing, Produksi, Finansial &amp; HR — dalam satu sistem.</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-xl sm:p-6">
          {step === 1 ? (
            <form onSubmit={submitStep1} className="grid gap-3">
              <h2 className="text-base font-bold text-slate-900">Masuk</h2>
              <label className="block">
                <span className="mb-1 block text-xs font-semibold tracking-wide text-slate-500 uppercase">Username</span>
                <input
                  name="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                  autoComplete="username"
                  autoFocus
                  placeholder="Mis. hartono"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-200"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-semibold tracking-wide text-slate-500 uppercase">Kata sandi</span>
                <PasswordInput
                  name="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  autoComplete="current-password"
                  placeholder="Kata sandi Anda"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-200"
                />
              </label>
              {error && (
                <p className="rounded-xl bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700" role="alert">
                  {error}
                </p>
              )}
              <button
                type="submit"
                disabled={busy}
                className="rounded-xl bg-blue-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-900 disabled:opacity-60"
              >
                {busy ? "Memeriksa…" : "Masuk"}
              </button>
            </form>
          ) : (
            <form onSubmit={submitStep2} className="grid gap-3">
              <h2 className="text-base font-bold text-slate-900">Kode authenticator</h2>
              <p className="text-sm leading-relaxed text-slate-500">
                Akun <strong className="text-slate-700">{username}</strong> memakai autentikator dua langkah. Buka aplikasi
                authenticator di HP Anda lalu masukkan kode 6 digit yang tampil.
              </p>
              <label className="block">
                <span className="mb-1 block text-xs font-semibold tracking-wide text-slate-500 uppercase">Kode 6 digit</span>
                <input
                  name="code"
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  required
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  autoFocus
                  placeholder="123456"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-center text-lg font-mono tracking-[0.3em] text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-200"
                />
              </label>
              {error && (
                <p className="rounded-xl bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700" role="alert">
                  {error}
                </p>
              )}
              <button
                type="submit"
                disabled={busy}
                className="rounded-xl bg-blue-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-900 disabled:opacity-60"
              >
                {busy ? "Memeriksa…" : "Verifikasi & masuk"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setStep(1);
                  setCode("");
                  setError("");
                }}
                className="text-sm font-semibold text-blue-800 hover:underline"
              >
                ← Kembali ke username &amp; kata sandi
              </button>
            </form>
          )}
        </div>

        <p className="mt-6 text-center text-xs leading-relaxed text-blue-200/70">
          by RancangAlur — Rancang Sistem Sesuai Alurmu
        </p>
      </div>
    </div>
  );
}
