"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { saveYearTargets } from "@/app/actions-targets";
import { rp } from "@/lib/data";

const MONTHS_ID = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];

export interface YearTargetRow {
  period: string;
  targetNew: number;
  targetExisting: number;
  /** Target total tercatat (bila pembagian belum diisi, New/Eksisting 0). */
  target: number;
}

/**
 * Grid target setahun (konsep 2026-12-15): tiap bulan Target New +
 * Target Eksisting diisi manual; total tahunan terhitung otomatis dan
 * tampil sebagai total sementara saat mengisi.
 */
export default function YearTargetForm({ year, rows }: { year: number; rows: YearTargetRow[] }) {
  const [values, setValues] = useState<{ new: string; existing: string }[]>(() =>
    rows.map((r) => ({
      new: r.targetNew > 0 ? String(r.targetNew) : "",
      existing: r.targetExisting > 0 ? String(r.targetExisting) : "",
    })),
  );
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const totals = useMemo(() => {
    let n = 0;
    let e = 0;
    for (const v of values) {
      n += Math.max(0, Number(v.new) || 0);
      e += Math.max(0, Number(v.existing) || 0);
    }
    return { new: n, existing: e, total: n + e };
  }, [values]);

  function set(i: number, field: "new" | "existing", value: string) {
    setValues((prev) => prev.map((v, idx) => (idx === i ? { ...v, [field]: value } : v)));
    setMsg(null);
  }

  async function save() {
    setMsg(null);
    setBusy(true);
    const fd = new FormData();
    fd.set("year", String(year));
    values.forEach((v, i) => {
      fd.set(`new_${i + 1}`, v.new || "0");
      fd.set(`existing_${i + 1}`, v.existing || "0");
    });
    const r = await saveYearTargets(fd);
    setBusy(false);
    setMsg({ ok: r.ok, text: r.message });
  }

  return (
    <div className="mb-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-slate-900">Target omzet setahun — {year}</h2>
          <p className="mt-0.5 max-w-2xl text-xs leading-relaxed text-slate-500">
            Isi Target New (pelanggan baru) + Target Eksisting (pelanggan lama) tiap bulan secara manual.
            Target tahunan terhitung otomatis dari jumlah 12 bulan — lihat total sementara di bawah grid.
          </p>
        </div>
        <div className="flex items-center gap-2 text-sm font-semibold">
          <Link href={`/marketing/targets?tahun=${year - 1}`} className="rounded-lg border border-slate-300 px-2.5 py-1 text-slate-700 hover:bg-slate-50">
            ← {year - 1}
          </Link>
          <span className="rounded-lg bg-blue-900 px-2.5 py-1 text-white">{year}</span>
          <Link href={`/marketing/targets?tahun=${year + 1}`} className="rounded-lg border border-slate-300 px-2.5 py-1 text-slate-700 hover:bg-slate-50">
            {year + 1} →
          </Link>
        </div>
      </div>

      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[640px] border-collapse">
          <thead>
            <tr className="border-b border-slate-100 bg-slate-50/60 text-left">
              <th className="px-3 py-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">Bulan</th>
              <th className="px-3 py-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">Target New (Rp)</th>
              <th className="px-3 py-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">Target Eksisting (Rp)</th>
              <th className="px-3 py-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">Total bulan</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => {
              const monthTotal = Math.max(0, Number(values[i].new) || 0) + Math.max(0, Number(values[i].existing) || 0);
              const unfilled = r.target > 0 && r.targetNew + r.targetExisting === 0;
              return (
                <tr key={r.period} className="border-b border-slate-100 last:border-0">
                  <td className="px-3 py-2 text-sm font-semibold text-slate-900">
                    {MONTHS_ID[i]} {year}
                    {unfilled && (
                      <span className="block text-xs font-normal text-amber-700">
                        tercatat total {rp(r.target)}, pembagian belum diisi
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2">
                    <input
                      type="number"
                      min={0}
                      inputMode="numeric"
                      aria-label={`Target New ${MONTHS_ID[i]} ${year}`}
                      value={values[i].new}
                      onChange={(e) => set(i, "new", e.target.value)}
                      placeholder="0"
                      className="w-full min-w-[140px] rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </td>
                  <td className="px-3 py-2">
                    <input
                      type="number"
                      min={0}
                      inputMode="numeric"
                      aria-label={`Target Eksisting ${MONTHS_ID[i]} ${year}`}
                      value={values[i].existing}
                      onChange={(e) => set(i, "existing", e.target.value)}
                      placeholder="0"
                      className="w-full min-w-[140px] rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </td>
                  <td className="px-3 py-2 font-mono text-sm whitespace-nowrap text-slate-900">{rp(monthTotal)}</td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-slate-200 bg-blue-50/60">
              <td className="px-3 py-2.5 text-sm font-bold text-slate-900">Total tahunan {year} (sementara)</td>
              <td className="px-3 py-2.5 font-mono text-sm font-bold whitespace-nowrap text-slate-900">{rp(totals.new)}</td>
              <td className="px-3 py-2.5 font-mono text-sm font-bold whitespace-nowrap text-slate-900">{rp(totals.existing)}</td>
              <td className="px-3 py-2.5 font-mono text-sm font-bold whitespace-nowrap text-blue-900">{rp(totals.total)}</td>
            </tr>
          </tfoot>
        </table>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          onClick={save}
          disabled={busy}
          className="rounded-xl bg-blue-900 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-950 disabled:opacity-50"
        >
          {busy ? "Menyimpan…" : `Simpan target ${year}`}
        </button>
        <p className="text-xs text-slate-500">Tersimpan per bulan; tercatat di audit log.</p>
      </div>
      {msg && (
        <p className={`mt-3 rounded-xl px-3 py-2 text-xs font-semibold ${msg.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-800"}`}>
          {msg.text}
        </p>
      )}
    </div>
  );
}
