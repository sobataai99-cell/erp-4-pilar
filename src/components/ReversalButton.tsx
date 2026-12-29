"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { previewReversalAction, requestReversalAction } from "@/app/actions-reversal";
import { Field, inputCls } from "@/components/ui";

/**
 * Tombol Batalkan/Void/Refund/Koreksi + pop-up konfirmasi gaya ERP
 * (Standar Pembalikan Transaksi): pop-up di tengah halaman lewat portal
 * ke body, kepala gradien biru, ringkasan rantai yang akan berbalik,
 * alasan wajib, tombol Batal/Proses menempel di bawah, tidak tertutup
 * klik luar, anti dobel klik (tombol nonaktif + indikator proses).
 * Gagal validasi: pop-up tetap terbuka, isian dipertahankan.
 */
export function ReversalButton({
  kind,
  refId,
  label,
  title,
  payload,
  extraField,
  tone = "danger",
}: {
  kind: string;
  refId: string;
  label: string;
  title: string;
  payload?: Record<string, unknown>;
  /** Isian tambahan mis. biaya benar (koreksi marketing) / tahap tujuan lead. */
  extraField?: { name: string; label: string; type: "number" | "select"; options?: { value: string; label: string }[]; placeholder?: string };
  tone?: "danger" | "neutral";
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [extra, setExtra] = useState(extraField?.options?.[0]?.value ?? "");
  const [summary, setSummary] = useState<string[]>([]);
  const [amount, setAmount] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [doneMsg, setDoneMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);

  const effectivePayload = (): Record<string, unknown> => {
    const p: Record<string, unknown> = { ...(payload ?? {}) };
    if (extraField) p[extraField.name] = extraField.type === "number" ? Number(extra) : extra;
    return p;
  };

  useEffect(() => {
    if (!open) return;
    let alive = true;
    setSummary([]);
    setAmount(null);
    previewReversalAction({ kind, refId, payload: effectivePayload() }).then((r) => {
      if (!alive) return;
      if (r.ok) {
        setSummary(r.summary ?? []);
        setAmount(r.amount ?? null);
        setErrorMsg("");
      } else {
        setErrorMsg(r.error ?? "Tidak bisa dibalik.");
      }
    });
    return () => { alive = false; };
    // Pratinjau dihitung ulang saat pop-up dibuka / isian tambahan berubah.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, extra]);

  async function onSubmit() {
    if (submitting.current) return;
    if (!reason.trim()) {
      setErrorMsg("Alasan wajib diisi.");
      return;
    }
    submitting.current = true;
    setBusy(true);
    setErrorMsg("");
    try {
      const r = await requestReversalAction({ kind, refId, reason: reason.trim(), payload: effectivePayload() });
      if (r.ok) {
        setDoneMsg(r.message ?? "Berhasil dibalik.");
        setSummary(r.summary ?? summary);
        router.refresh();
      } else {
        setErrorMsg(r.error ?? "Pembalikan gagal.");
      }
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  const btnCls = tone === "danger"
    ? "rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-1 text-xs font-bold whitespace-nowrap text-rose-700 hover:bg-rose-100"
    : "rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold whitespace-nowrap text-slate-700 hover:bg-slate-50";

  return (
    <>
      <button type="button" className={btnCls} onClick={() => { setDoneMsg(""); setOpen(true); }}>
        {label}
      </button>
      {open && createPortal(
        <div
          className="modal-backdrop fixed inset-0 z-50 flex items-stretch justify-center bg-slate-900/50 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={title}
        >
          <div className="flex max-h-[100dvh] w-full flex-col overflow-hidden bg-white shadow-xl sm:max-h-[90vh] sm:max-w-lg sm:rounded-xl sm:border sm:border-slate-300">
            <div className="shrink-0 bg-gradient-to-r from-[#1d4ed8] to-[#1e40af] px-4 py-3 text-white">
              <h3 className="text-sm font-bold">{title}</h3>
              <p className="text-xs text-white/85">
                Dokumen asal tidak dihapus — dibuat dokumen pembalik bertanggal hari ini, terhubung ke asal, berlabel BATAL/RETUR/REFUND.
                {amount != null && amount > 0 ? ` Nilai dibalik Rp${amount.toLocaleString("id-ID")}.` : ""}
              </p>
            </div>
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
              {summary.length > 0 && (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                  <p className="mb-1 text-xs font-bold text-slate-700">Yang ikut berbalik satu rantai:</p>
                  <ul className="list-disc space-y-0.5 pl-4 text-xs text-slate-600">
                    {summary.map((line, i) => <li key={i}>{line}</li>)}
                  </ul>
                </div>
              )}
              {extraField && (
                <Field label={extraField.label}>
                  {extraField.type === "select" ? (
                    <select value={extra} onChange={(e) => setExtra(e.target.value)} className={inputCls}>
                      {(extraField.options ?? []).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                  ) : (
                    <input type="number" min="0" value={extra} onChange={(e) => setExtra(e.target.value)} className={inputCls} placeholder={extraField.placeholder ?? "0"} />
                  )}
                </Field>
              )}
              <Field label="Alasan *">
                <input
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className={inputCls}
                  placeholder="Mis. salah input, pelanggan batal, barang cacat"
                  disabled={busy || Boolean(doneMsg)}
                />
              </Field>
              {errorMsg && <p className="text-xs font-semibold text-rose-700">{errorMsg}</p>}
              {doneMsg && <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-2 text-xs font-semibold text-emerald-800">{doneMsg}</p>}
            </div>
            <div className="flex shrink-0 justify-end gap-2 border-t border-slate-200 bg-white px-3 py-2.5">
              <button
                type="button"
                onClick={() => setOpen(false)}
                disabled={busy}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
              >
                {doneMsg ? "Tutup" : "Batal"}
              </button>
              {!doneMsg && (
                <button
                  type="button"
                  onClick={onSubmit}
                  disabled={busy}
                  className="rounded-lg bg-gradient-to-r from-[#f97316] to-[#ea580c] px-3.5 py-1.5 text-sm font-bold text-white shadow-[0_2px_8px_rgba(234,88,12,0.4)] hover:from-[#ea580c] hover:to-[#c2410c] disabled:opacity-60"
                >
                  {busy ? "Memproses..." : "Proses pembalikan"}
                </button>
              )}
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}

/** Label BATAL/RETUR/REFUND untuk dokumen yang sudah dibalik. */
export function ReversalLabel({ status, returnedAmount }: { status?: string; returnedAmount?: number }) {
  if (status === "dibatalkan") {
    return <span className="ml-1 rounded bg-rose-600 px-1.5 py-0.5 text-[10px] font-bold text-white">BATAL</span>;
  }
  if ((returnedAmount ?? 0) > 0) {
    return <span className="ml-1 rounded bg-amber-500 px-1.5 py-0.5 text-[10px] font-bold text-white">RETUR</span>;
  }
  return null;
}
