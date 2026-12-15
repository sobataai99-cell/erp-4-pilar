"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { closePeriodAction, reopenPeriodAction } from "@/app/actions-periods";

export interface TutupBukuRow {
  period: string;
  label: string;
  targetText: string;
  actualText: string;
  pctText: string;
  status: "terbuka" | "terkunci";
  closedBy: string;
  closedAtText: string;
  reopenedBy: string;
  reopenReason: string;
  isCurrent: boolean;
}

/**
 * Daftar bulan + tombol Tutup Bulan / Buka Kembali.
 * Tutup: layar konfirmasi berisi angka final bulan itu.
 * Buka kembali: hanya Owner, wajib alasan.
 */
export default function TutupBukuClient({
  rows,
  canClose,
  canReopen,
}: {
  rows: TutupBukuRow[];
  canClose: boolean;
  canReopen: boolean;
}) {
  const router = useRouter();
  const [confirming, setConfirming] = useState<string | null>(null);
  const [reopening, setReopening] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function doClose(period: string) {
    setBusy(true);
    setMsg(null);
    const r = await closePeriodAction(period);
    setBusy(false);
    setMsg({ ok: r.ok, text: r.message });
    if (r.ok) {
      setConfirming(null);
      router.refresh();
    }
  }

  async function doReopen(period: string) {
    setBusy(true);
    setMsg(null);
    const r = await reopenPeriodAction(period, reason);
    setBusy(false);
    setMsg({ ok: r.ok, text: r.message });
    if (r.ok) {
      setReopening(null);
      setReason("");
      router.refresh();
    }
  }

  return (
    <div>
      {msg && (
        <p className={`mb-3 rounded-xl px-3 py-2 text-xs font-semibold ${msg.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-800"}`}>
          {msg.text}
        </p>
      )}
      <div className="divide-y divide-slate-100">
        {rows.map((r) => (
          <div key={r.period} className={`px-4 py-3 sm:px-5 ${r.isCurrent ? "bg-blue-50/60" : ""}`}>
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-900">
                  {r.label}
                  {r.isCurrent && <span className="ml-2 text-xs font-semibold text-blue-800">bulan berjalan</span>}
                </p>
                <p className="text-xs text-slate-500">
                  Target {r.targetText} · realisasi {r.actualText}
                  {r.pctText ? ` (${r.pctText})` : ""}
                  {r.status === "terkunci" && r.closedBy ? ` · ditutup oleh ${r.closedBy}${r.closedAtText ? `, ${r.closedAtText}` : ""}` : ""}
                  {r.status === "terbuka" && r.reopenedBy ? ` · dibuka kembali oleh ${r.reopenedBy}: ${r.reopenReason}` : ""}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <span
                  className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${
                    r.status === "terkunci" ? "bg-slate-100 text-slate-600 ring-slate-200" : "bg-emerald-50 text-emerald-700 ring-emerald-200"
                  }`}
                >
                  {r.status === "terkunci" ? "Terkunci" : "Terbuka"}
                </span>
                {r.status === "terbuka" && canClose && confirming !== r.period && (
                  <button
                    type="button"
                    onClick={() => {
                      setConfirming(r.period);
                      setReopening(null);
                      setMsg(null);
                    }}
                    className="rounded-xl bg-blue-900 px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-blue-950"
                  >
                    Tutup Bulan
                  </button>
                )}
                {r.status === "terkunci" && canReopen && reopening !== r.period && (
                  <button
                    type="button"
                    onClick={() => {
                      setReopening(r.period);
                      setConfirming(null);
                      setReason("");
                      setMsg(null);
                    }}
                    className="rounded-xl border border-slate-300 bg-white px-3.5 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Buka Kembali
                  </button>
                )}
              </div>
            </div>

            {confirming === r.period && (
              <div className="mt-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3">
                <p className="text-sm font-bold text-amber-900">Tutup {r.label}?</p>
                <p className="mt-1 text-xs leading-relaxed text-amber-900">
                  Angka final: target {r.targetText}, realisasi {r.actualText}
                  {r.pctText ? ` (${r.pctText})` : ""}. Setelah ditutup, transaksi dan jurnal bertanggal {r.label} ditolak —
                  faktur, penjualan POS, jurnal manual, dan retur tidak bisa lagi masuk ke bulan ini. Membuka kembali hanya bisa
                  oleh Owner dengan alasan.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => doClose(r.period)}
                    className="rounded-xl bg-blue-900 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-950 disabled:opacity-50"
                  >
                    {busy ? "Menutup…" : `Ya, tutup ${r.label}`}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setConfirming(null)}
                    className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  >
                    Batal
                  </button>
                </div>
              </div>
            )}

            {reopening === r.period && (
              <div className="mt-3 rounded-xl border border-slate-300 bg-slate-50 px-4 py-3">
                <p className="text-sm font-bold text-slate-900">Buka kembali {r.label}?</p>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  Bulan ini akan menerima transaksi lagi. Alasan wajib diisi dan tercatat di audit log.
                </p>
                <input
                  type="text"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Alasan membuka kembali…"
                  aria-label={`Alasan membuka kembali ${r.label}`}
                  className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                />
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy || reason.trim() === ""}
                    onClick={() => doReopen(r.period)}
                    className="rounded-xl bg-blue-900 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-950 disabled:opacity-50"
                  >
                    {busy ? "Membuka…" : `Ya, buka kembali ${r.label}`}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setReopening(null)}
                    className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  >
                    Batal
                  </button>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
