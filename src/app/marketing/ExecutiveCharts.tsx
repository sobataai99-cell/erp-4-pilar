"use client";

import { useRouter } from "next/navigation";

export function DashboardFilters({
  period,
  channel,
  periods,
  channels,
}: {
  period: string;
  channel: string;
  periods: { value: string; label: string }[];
  channels: string[];
}) {
  const router = useRouter();

  function updateFilter(nextPeriod: string, nextChannel: string) {
    const params = new URLSearchParams();
    if (nextPeriod) params.set("period", nextPeriod);
    if (nextChannel && nextChannel !== "Semua") params.set("channel", nextChannel);
    const qs = params.toString();
    router.push(qs ? `/marketing?${qs}` : "/marketing");
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <label className="flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 shadow-xs">
        <span className="text-slate-500">Periode</span>
        <select
          value={period}
          onChange={(e) => updateFilter(e.target.value, channel)}
          className="bg-transparent font-bold text-slate-900 outline-none"
          aria-label="Filter periode"
        >
          {periods.map((p) => (
            <option key={p.value} value={p.value}>
              {p.label}
            </option>
          ))}
        </select>
      </label>

      <label className="flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 shadow-xs">
        <span className="text-slate-500">Channel</span>
        <select
          value={channel}
          onChange={(e) => updateFilter(period, e.target.value)}
          className="bg-transparent font-bold text-slate-900 outline-none"
          aria-label="Filter channel"
        >
          <option value="Semua">Semua Channel</option>
          {channels.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

export function FunnelVisual({
  steps,
}: {
  steps: { label: string; value: number; rate: string; color: string; widthPct: number }[];
}) {
  return (
    <div className="space-y-1.5 p-3">
      <div className="flex items-center justify-between px-1 text-[11px] font-bold uppercase tracking-wide text-slate-500">
        <span>Tahap</span>
        <span>Jumlah &amp; Konversi</span>
      </div>
      {steps.map((s) => (
        <div key={s.label} className="grid grid-cols-[105px_1fr_62px] items-center gap-2 text-xs">
          <span className="truncate font-semibold text-slate-700">{s.label}</span>
          <div className="flex justify-center">
            <div
              className={`flex h-7 items-center justify-center rounded-md px-2 text-xs font-bold text-white shadow-xs ${s.color}`}
              style={{ width: `${Math.max(24, s.widthPct)}%` }}
            >
              {s.value.toLocaleString("id-ID")}
            </div>
          </div>
          <span className="text-right font-mono text-[11px] font-bold text-slate-700">{s.rate}</span>
        </div>
      ))}
    </div>
  );
}

export function DonutComposition({
  newCount,
  existingCount,
}: {
  newCount: number;
  existingCount: number;
}) {
  const total = newCount + existingCount;
  const newPct = total > 0 ? Math.round((newCount / total) * 1000) / 10 : 0;
  const exPct = total > 0 ? Math.round((existingCount / total) * 1000) / 10 : 0;
  const r = 42;
  const circ = 2 * Math.PI * r;
  const newDash = total > 0 ? (newCount / total) * circ : 0;
  const exDash = total > 0 ? (existingCount / total) * circ : 0;

  return (
    <div className="flex flex-col items-center justify-center gap-3 p-3 sm:flex-row">
      <div className="relative h-32 w-32 shrink-0">
        <svg viewBox="0 0 110 110" className="h-full w-full -rotate-90">
          <circle cx="55" cy="55" r={r} fill="none" stroke="#e2e8f0" strokeWidth="18" />
          {total > 0 && (
            <>
              <circle
                cx="55"
                cy="55"
                r={r}
                fill="none"
                stroke="#1d4ed8"
                strokeWidth="18"
                strokeDasharray={`${newDash} ${circ}`}
                strokeDashoffset={0}
              />
              <circle
                cx="55"
                cy="55"
                r={r}
                fill="none"
                stroke="#059669"
                strokeWidth="18"
                strokeDasharray={`${exDash} ${circ}`}
                strokeDashoffset={-newDash}
              />
            </>
          )}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-[10px] font-semibold uppercase text-slate-500">Total Lead</span>
          <span className="text-lg font-bold text-slate-900">{total.toLocaleString("id-ID")}</span>
        </div>
      </div>

      <div className="w-full space-y-2 text-xs">
        <div className="rounded-lg border border-blue-200 bg-blue-50/70 p-2">
          <div className="flex items-center justify-between font-bold text-blue-900">
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-sm bg-blue-700" />
              Lead New
            </span>
            <span>{newPct}%</span>
          </div>
          <p className="mt-0.5 text-[11px] text-blue-800">{newCount.toLocaleString("id-ID")} prospek baru</p>
        </div>

        <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-2">
          <div className="flex items-center justify-between font-bold text-emerald-900">
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-sm bg-emerald-600" />
              Lead Eksisting
            </span>
            <span>{exPct}%</span>
          </div>
          <p className="mt-0.5 text-[11px] text-emerald-800">{existingCount.toLocaleString("id-ID")} repeat / eksisting</p>
        </div>
      </div>
    </div>
  );
}

export function TrendBarChart({
  points,
}: {
  points: { label: string; omzet: number; leads: number }[];
}) {
  const maxOmzet = Math.max(1, ...points.map((p) => p.omzet));
  const maxLeads = Math.max(1, ...points.map((p) => p.leads));
  const w = 360;
  const h = 150;
  const padX = 24;
  const padY = 18;
  const plotW = w - padX * 2;
  const plotH = h - padY * 2;
  const barW = points.length > 0 ? Math.max(12, Math.min(30, plotW / points.length - 8)) : 20;

  const linePoints = points
    .map((p, i) => {
      const x = padX + (points.length === 1 ? plotW / 2 : (i / (points.length - 1)) * plotW);
      const y = padY + plotH - (p.leads / maxLeads) * plotH;
      return `${x},${y}`;
    })
    .join(" ");

  return (
    <div className="p-3">
      <div className="mb-1.5 flex items-center justify-between text-[11px] text-slate-600">
        <span className="flex items-center gap-1.5 font-semibold">
          <span className="inline-block h-2.5 w-2.5 rounded-sm bg-blue-600" />
          Omzet Menang
        </span>
        <span className="flex items-center gap-1.5 font-semibold">
          <span className="inline-block h-2.5 w-2.5 rounded-full bg-amber-500" />
          Jumlah Lead
        </span>
      </div>
      {points.length === 0 ? (
        <p className="py-10 text-center text-xs text-slate-400">Belum ada data tren.</p>
      ) : (
        <svg viewBox={`0 0 ${w} ${h}`} className="h-40 w-full">
          <line x1={padX} y1={padY + plotH} x2={w - padX} y2={padY + plotH} stroke="#cbd5e1" strokeWidth="1" />
          {points.map((p, i) => {
            const cx = padX + (points.length === 1 ? plotW / 2 : (i / (points.length - 1)) * plotW);
            const barH = (p.omzet / maxOmzet) * plotH;
            const y = padY + plotH - barH;
            return (
              <g key={p.label}>
                <rect x={cx - barW / 2} y={y} width={barW} height={barH} rx="3" fill="#2563eb" opacity="0.85" />
                <text x={cx} y={h - 4} textAnchor="middle" fontSize="9" fill="#475569">
                  {p.label}
                </text>
              </g>
            );
          })}
          {points.length > 1 && <polyline fill="none" stroke="#f59e0b" strokeWidth="2.5" points={linePoints} />}
          {points.map((p, i) => {
            const cx = padX + (points.length === 1 ? plotW / 2 : (i / (points.length - 1)) * plotW);
            const cy = padY + plotH - (p.leads / maxLeads) * plotH;
            return (
              <g key={`${p.label}-dot`}>
                <circle cx={cx} cy={cy} r="3.5" fill="#f59e0b" stroke="#ffffff" strokeWidth="1.5" />
                <text x={cx} y={Math.max(10, cy - 6)} textAnchor="middle" fontSize="9" fontWeight="bold" fill="#b45309">
                  {p.leads}
                </text>
              </g>
            );
          })}
        </svg>
      )}
    </div>
  );
}
