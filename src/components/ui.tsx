import type { ReactNode } from "react";
import { rp } from "@/lib/data";
import { STAGE_LABELS } from "@/lib/catalog";

/** Komponen UI bersama — minimalis, kartu putih, sudut lembut. */

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-2xl border border-slate-200 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.08)] ${className}`}>{children}</section>;
}

export function CardHeader({ title, sub, action }: { title: string; sub?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
      <div>
        <h2 className="text-base font-bold tracking-tight text-slate-900">{title}</h2>
        {sub && <p className="mt-0.5 text-sm text-slate-500">{sub}</p>}
      </div>
      {action}
    </div>
  );
}

export function PageHeader({ title, sub, action }: { title: string; sub?: string; action?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">{title}</h1>
        {sub && <p className="mt-1 max-w-2xl text-sm leading-relaxed text-slate-500">{sub}</p>}
      </div>
      {action}
    </div>
  );
}

/** Gradien kartu statistik — palet "ERP Blue" navy, digelapkan satu tingkat lagi. */
const STAT_GRADIENTS = {
  blue: "bg-gradient-to-br from-[#172554] to-[#1e3a8a]",
  green: "bg-gradient-to-br from-[#14532d] to-[#166534]",
  orange: "bg-gradient-to-br from-[#9a3412] to-[#c2410c]",
  red: "bg-gradient-to-br from-[#7f1d1d] to-[#991b1b]",
  cyan: "bg-gradient-to-br from-[#155e75] to-[#0e7490]",
  purple: "bg-gradient-to-br from-[#581c87] to-[#6b21a8]",
} as const;

export type StatVariant = keyof typeof STAT_GRADIENTS;

export function Stat({
  label,
  value,
  sub,
  tone = "text-slate-900",
  variant,
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: string;
  variant?: StatVariant;
}) {
  if (variant) {
    return (
      <div className={`rounded-2xl p-4 sm:p-5 text-white shadow-[0_4px_14px_rgba(15,23,42,0.20)] ${STAT_GRADIENTS[variant]}`}>
        <p className="text-xs font-semibold tracking-wide text-white/85 uppercase">{label}</p>
        {/* Angka mengecil otomatis di layar kecil (clamp mengikuti lebar layar),
            jadi nilai panjang tidak pernah keluar dari kartu di HP. */}
        <p className="mt-1 text-[clamp(1rem,5vw,1.25rem)] leading-tight font-bold break-words tracking-tight text-white">{value}</p>
        {sub && <p className="mt-0.5 text-xs text-white/85">{sub}</p>}
      </div>
    );
  }
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-[0_1px_3px_rgba(15,23,42,0.08)]">
      <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">{label}</p>
      {/* Angka mengecil otomatis di layar kecil (clamp mengikuti lebar layar),
          jadi nilai panjang tidak pernah keluar dari kartu di HP. */}
      <p className={`mt-1 text-[clamp(1rem,5vw,1.25rem)] leading-tight font-bold break-words tracking-tight ${tone}`}>{value}</p>
      {sub && <p className="mt-0.5 text-xs text-slate-500">{sub}</p>}
    </div>
  );
}

export function Money({ value, className = "" }: { value: number; className?: string }) {
  return <span className={`font-mono text-sm tabular-nums ${className}`}>{rp(value)}</span>;
}

const BADGE_TONES: Record<string, string> = {
  emerald: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  amber: "bg-amber-50 text-amber-700 ring-amber-200",
  rose: "bg-rose-50 text-rose-700 ring-rose-200",
  stone: "bg-slate-100 text-slate-600 ring-slate-200",
  sky: "bg-sky-50 text-sky-700 ring-sky-200",
  violet: "bg-violet-50 text-violet-700 ring-violet-200",
};

export function Badge({ tone = "stone", children }: { tone?: keyof typeof BADGE_TONES; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${BADGE_TONES[tone]}`}>
      {children}
    </span>
  );
}

/** Peta status → warna badge. */
export function StatusBadge({ status }: { status: string }) {
  const map: Record<string, keyof typeof BADGE_TONES> = {
    selesai: "emerald",
    disetujui: "emerald",
    lunas: "emerald",
    diterima: "emerald",
    hadir: "emerald",
    aktif: "emerald",
    buka: "emerald",
    menang: "emerald",
    berjalan: "sky",
    diproses: "sky",
    dikirim: "sky",
    terkirim: "sky",
    menunggu: "amber",
    baru: "amber",
    draft: "stone",
    rencana: "stone",
    penawaran: "amber",
    negosiasi: "amber",
    kualifikasi: "amber",
    belum_lunas: "rose",
    ditolak: "rose",
    kalah: "rose",
    dibatalkan: "rose",
    gugur: "rose",
    terlambat: "amber",
    izin: "violet",
    sakit: "violet",
    cuti: "violet",
    dibayar: "emerald",
  };
  // Tahap lead ditampilkan dengan nama tampilannya (kualifikasi → Prospek).
  return <Badge tone={map[status] ?? "stone"}>{STAGE_LABELS[status] ?? status.replaceAll("_", " ")}</Badge>;
}

export function Empty({ text }: { text: string }) {
  return <p className="px-5 py-8 text-center text-sm text-slate-400">{text}</p>;
}

/** Tabel responsif: di HP bisa di-scroll horizontal. */
export function TableWrap({ children }: { children: ReactNode }) {
  return <div className="overflow-x-auto">{children}</div>;
}

export function Th({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <th className={`px-4 py-3 text-left text-xs font-semibold tracking-wide text-slate-500 uppercase ${className}`}>{children}</th>;
}

export function Td({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <td className={`px-4 py-3 align-top text-sm text-slate-700 ${className}`}>{children}</td>;
}

/** Tombol aksi kecil di dalam tabel (form POST). */
export function RowButton({ label, tone = "default" }: { label: string; tone?: "default" | "danger" | "primary" }) {
  const cls =
    tone === "primary"
      ? "bg-blue-800 text-white hover:bg-blue-900"
      : tone === "danger"
        ? "bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-200 hover:bg-rose-100"
        : "bg-white text-slate-700 ring-1 ring-inset ring-slate-200 hover:bg-slate-50";
  return (
    <button type="submit" className={`rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap ${cls}`}>
      {label}
    </button>
  );
}

/** Field formulir. */
export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-semibold tracking-wide text-slate-500 uppercase">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-slate-400">{hint}</span>}
    </label>
  );
}

export const inputCls =
  "w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-200";

export function SubmitButton({ label, className = "" }: { label: string; className?: string }) {
  return (
    <button
      type="submit"
      className={`rounded-xl bg-blue-800 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-900 ${className}`}
    >
      {label}
    </button>
  );
}

/** Pesan bila database belum terhubung (mode seed). */
export function NoDbNote() {
  return (
    <div className="mb-5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
      Mode contoh — database belum terhubung. Data di halaman ini berasal dari data contoh (seed).
      Tombol tambah/ubah membutuhkan database Neon; ikuti DEPLOY_CHECKLIST.md untuk menghubungkannya.
    </div>
  );
}
