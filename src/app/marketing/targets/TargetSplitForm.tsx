"use client";

import { useState } from "react";
import { updateTargetSplit } from "@/app/actions-targets";
import type { SalesTarget } from "@/lib/data";
import { rp } from "@/lib/data";

/** Form pembagian target bulanan (New + Eksisting). Hanya tampil bila role boleh mengelola Target. */
export default function TargetSplitForm({ targets }: { targets: SalesTarget[] }) {
  const [id, setId] = useState(targets[0] ? String(targets[0].id) : "");
  const [targetNew, setTargetNew] = useState("");
  const [targetExisting, setTargetExisting] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const selected = targets.find((t) => String(t.id) === id);

  async function save() {
    setMsg(null);
    setBusy(true);
    const fd = new FormData();
    fd.set("id", id);
    fd.set("targetNew", targetNew);
    fd.set("targetExisting", targetExisting);
    const r = await updateTargetSplit(fd);
    setBusy(false);
    setMsg({ ok: r.ok, text: r.message });
  }

  if (targets.length === 0) return null;

  return (
    <div className="mb-4 rounded-2xl border border-slate-200 bg-white p-5">
      <h2 className="text-sm font-bold text-slate-900">Pembagian target — New / Eksisting</h2>
      <p className="mt-0.5 text-xs leading-relaxed text-slate-500">
        Pecah target total satu periode menjadi Target New (pelanggan baru) + Target Eksisting (pelanggan lama). Keduanya harus
        sama dengan Total — isi 0 + 0 berarti belum dipecah. Pembagian ini tampil per corong di Distribusi Target Omzet.
      </p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="block">
          <span className="text-xs font-semibold text-slate-600">Periode target</span>
          <select
            value={id}
            onChange={(e) => {
              setId(e.target.value);
              setTargetNew("");
              setTargetExisting("");
              setMsg(null);
            }}
            className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          >
            {targets.map((t) => (
              <option key={t.id} value={t.id}>
                {t.period} — {t.ownerName || "-"} (Total {rp(t.target)})
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="text-xs font-semibold text-slate-600">Target New (Rp)</span>
          <input
            type="number"
            min={0}
            value={targetNew}
            onChange={(e) => setTargetNew(e.target.value)}
            placeholder={selected ? String(selected.targetNew) : "0"}
            className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </label>
        <label className="block">
          <span className="text-xs font-semibold text-slate-600">Target Eksisting (Rp)</span>
          <input
            type="number"
            min={0}
            value={targetExisting}
            onChange={(e) => setTargetExisting(e.target.value)}
            placeholder={selected ? String(selected.targetExisting) : "0"}
            className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </label>
        <div className="flex items-end">
          <button
            onClick={save}
            disabled={busy}
            className="w-full rounded-xl bg-blue-900 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-950 disabled:opacity-50"
          >
            {busy ? "Menyimpan…" : "Simpan pembagian"}
          </button>
        </div>
      </div>
      {msg && (
        <p className={`mt-3 rounded-xl px-3 py-2 text-xs font-semibold ${msg.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-800"}`}>
          {msg.text}
        </p>
      )}
    </div>
  );
}
