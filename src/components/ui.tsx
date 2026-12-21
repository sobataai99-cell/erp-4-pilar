import type { ReactNode } from "react";
import { rp } from "@/lib/data";
import { STAGE_LABELS } from "@/lib/catalog";

/**
 * Komponen UI bersama — arah desain disetujui Amir 2026-12-18 dari pratinjau:
 * warna tegas tiap kartu (kepala card solid bergiliran, kartu statistik
 * warna penuh), compact rapat supaya halaman tidak panjang ke bawah.
 * New = biru, Eksisting = hijau konsisten.
 */

const HEADER_GRADIENTS = [
  "bg-gradient-to-r from-[#1d4ed8] to-[#1e40af]", // biru
  "bg-gradient-to-r from-[#ea580c] to-[#c2410c]", // oranye
  "bg-gradient-to-r from-[#7c3aed] to-[#6d28d9]", // ungu
  "bg-gradient-to-r from-[#059669] to-[#047857]", // hijau
  "bg-gradient-to-r from-[#0891b2] to-[#0e7490]", // cyan
  "bg-gradient-to-r from-[#e11d48] to-[#be123c]", // rose
  "bg-gradient-to-r from-[#4f46e5] to-[#4338ca]", // indigo
  "bg-gradient-to-r from-[#d97706] to-[#b45309]", // amber
] as const;

function hashOf(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) >>> 0;
  return h;
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <section className={`overflow-hidden rounded-xl border border-slate-300 bg-white shadow-[0_2px_8px_rgba(15,23,42,0.12)] ${className}`}>
      {children}
    </section>
  );
}

export function CardHeader({ title, sub, action }: { title: string; sub?: string; action?: ReactNode }) {
  const gradient = HEADER_GRADIENTS[hashOf(title) % HEADER_GRADIENTS.length];
  return (
    <div className={`flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-white ${gradient}`}>
      <div className="min-w-0">
        <h2 className="text-sm font-bold tracking-tight">{title}</h2>
        {sub && <p className="text-xs text-white/85">{sub}</p>}
      </div>
      {action}
    </div>
  );
}

export function PageHeader({ title, sub, action }: { title: string; sub?: string; action?: ReactNode }) {
  return (
    <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-slate-900">{title}</h1>
        {sub && <p className="mt-0.5 max-w-2xl text-xs leading-relaxed text-slate-600">{sub}</p>}
      </div>
      {action}
    </div>
  );
}

/**
 * Kepala halaman menempel saat isi di-scroll (Amir 2026-12-21, seperti
 * dashboard utama di dalam sub-menu): judul/tab/panel filter tetap di
 * atas, statistik ikut bila muat (desktop). Gaya mencontoh bar atas HP
 * yang sudah sticky (bg tembus + backdrop-blur); di HP menempel di
 * bawah bar atas itu, di desktop di tepi atas. Latar mengikuti latar
 * halaman (#e8eef7) supaya isi yang lewat di bawahnya tidak tembus.
 */
export const stickyTopCls =
  "sticky top-[65px] z-30 -mx-4 bg-[#e8eef7]/95 px-4 pt-2 pb-2 shadow-[0_10px_16px_-12px_rgba(15,23,42,0.35)] backdrop-blur max-lg:[&_h1]:text-base max-lg:[&>div:first-child_p]:hidden sm:-mx-6 sm:px-6 lg:top-0";

/**
 * Bar filter compact satu baris (Amir 2026-12-21): Cari, kotak
 * bulan-tahun, status/filter khusus tiap menu, dan Reset sejajar naik
 * ke baris yang sama — tidak turun baris sendiri. Di HP satu baris
 * geser samping, di desktop membungkus hanya bila filternya memang
 * banyak (daftar lead).
 */
export const filterBarCls =
  "mb-2 flex flex-nowrap items-end gap-2 overflow-x-auto rounded-xl border border-slate-200 bg-white px-2.5 py-2 lg:flex-wrap lg:px-3 [&>*]:shrink-0";

/** Tombol Reset bar filter: compact, sejajar tinggi isian filter. */
export const resetBtnCls =
  "inline-block rounded-lg bg-white px-3 py-1.5 text-sm font-semibold whitespace-nowrap text-slate-700 ring-1 ring-inset ring-slate-300 hover:bg-slate-50";

/**
 * Statistik di kepala sticky: desktop persis seperti semula (grid),
 * HP menyusut jadi satu baris geser samping — kartu kecil, keterangan
 * bawah disembunyikan — supaya isi tetap lega.
 */
export const stickyStatsCls =
  "flex gap-1.5 overflow-x-auto pb-0.5 lg:grid lg:gap-2 lg:overflow-visible lg:pb-0 [&>*]:min-w-[7.5rem] [&>*]:shrink-0 [&>*]:p-2.5 lg:[&>*]:min-w-0 lg:[&>*]:p-5 [&_p:nth-child(3)]:hidden lg:[&_p:nth-child(3)]:block";

/** Gradien kartu statistik warna penuh tegas (bukan pastel). */
const STAT_GRADIENTS = {
  blue: "bg-gradient-to-br from-[#2563eb] to-[#1e3a8a]",
  green: "bg-gradient-to-br from-[#16a34a] to-[#14532d]",
  orange: "bg-gradient-to-br from-[#f97316] to-[#9a3412]",
  red: "bg-gradient-to-br from-[#e11d48] to-[#881337]",
  cyan: "bg-gradient-to-br from-[#0891b2] to-[#164e63]",
  purple: "bg-gradient-to-br from-[#9333ea] to-[#581c87]",
} as const;

export type StatVariant = keyof typeof STAT_GRADIENTS;
const STAT_ORDER = Object.keys(STAT_GRADIENTS) as StatVariant[];

export function Stat({
  label,
  value,
  sub,
  variant,
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: string;
  variant?: StatVariant;
}) {
  const v = variant ?? STAT_ORDER[hashOf(label) % STAT_ORDER.length];
  return (
    <div className={`rounded-xl p-4 sm:p-5 text-white shadow-[0_4px_14px_rgba(15,23,42,0.25)] ${STAT_GRADIENTS[v]}`}>
      <p className="text-[11px] font-semibold tracking-wide text-white/85 uppercase">{label}</p>
      {/* Angka mengecil otomatis di layar kecil (clamp mengikuti lebar layar),
          jadi nilai panjang tidak pernah keluar dari kartu di HP. */}
      <p className="mt-0.5 text-[clamp(1rem,5vw,1.25rem)] leading-tight font-bold break-words tracking-tight text-white">{value}</p>
      {sub && <p className="mt-0.5 text-xs text-white/85">{sub}</p>}
    </div>
  );
}

export function Money({ value, className = "" }: { value: number; className?: string }) {
  return <span className={`font-mono text-sm tabular-nums ${className}`}>{rp(value)}</span>;
}

const BADGE_TONES: Record<string, string> = {
  emerald: "bg-emerald-600 text-white ring-emerald-700",
  amber: "bg-amber-500 text-white ring-amber-600",
  rose: "bg-rose-600 text-white ring-rose-700",
  stone: "bg-slate-500 text-white ring-slate-600",
  sky: "bg-sky-600 text-white ring-sky-700",
  violet: "bg-violet-600 text-white ring-violet-700",
};

export function Badge({ tone = "stone", children }: { tone?: keyof typeof BADGE_TONES; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${BADGE_TONES[tone]}`}>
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
  return <p className="px-4 py-6 text-center text-sm text-slate-400">{text}</p>;
}

/** Tabel responsif: di HP bisa di-scroll horizontal. */
export function TableWrap({ children }: { children: ReactNode }) {
  return <div className="overflow-x-auto">{children}</div>;
}

export function Th({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <th className={`px-3 py-2 text-left text-[11px] font-bold tracking-wide text-slate-600 uppercase ${className}`}>{children}</th>;
}

export function Td({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <td className={`px-3 py-2 align-top text-sm text-slate-700 ${className}`}>{children}</td>;
}

/** Tombol aksi kecil di dalam tabel (form POST). */
export function RowButton({ label, tone = "default" }: { label: string; tone?: "default" | "danger" | "primary" }) {
  const cls =
    tone === "primary"
      ? "bg-blue-700 text-white hover:bg-blue-800"
      : tone === "danger"
        ? "bg-rose-600 text-white hover:bg-rose-700"
        : "bg-white text-slate-700 ring-1 ring-inset ring-slate-300 hover:bg-slate-50";
  return (
    <button type="submit" className={`rounded-lg px-2.5 py-1 text-xs font-semibold whitespace-nowrap ${cls}`}>
      {label}
    </button>
  );
}

/** Field formulir. Bintang merah pada label = wajib diisi. */
export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  const required = label.trimEnd().endsWith("*");
  const text = required ? label.trimEnd().slice(0, -1).trimEnd() : label;
  return (
    <label className="block">
      <span className="mb-0.5 block text-[11px] font-bold tracking-wide text-slate-600 uppercase">
        {text}
        {required && <span className="text-rose-600"> *</span>}
      </span>
      {children}
      {hint && <span className="mt-0.5 block text-xs text-slate-400">{hint}</span>}
    </label>
  );
}

export const inputCls =
  "w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-200";

export function SubmitButton({ label, className = "" }: { label: string; className?: string }) {
  return (
    <button
      type="submit"
      className={`rounded-lg bg-gradient-to-r from-[#f97316] to-[#ea580c] px-3.5 py-1.5 text-sm font-bold text-white shadow-[0_2px_8px_rgba(234,88,12,0.4)] hover:from-[#ea580c] hover:to-[#c2410c] ${className}`}
    >
      {label}
    </button>
  );
}

/** Pesan bila database belum terhubung (mode seed). */
export function NoDbNote() {
  return (
    <div className="mb-3 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800">
      Mode contoh — database belum terhubung. Data di halaman ini berasal dari data contoh (seed).
      Tombol tambah/ubah membutuhkan database Neon; ikuti DEPLOY_CHECKLIST.md untuk menghubungkannya.
    </div>
  );
}
