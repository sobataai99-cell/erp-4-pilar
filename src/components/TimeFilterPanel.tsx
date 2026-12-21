"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname, useRouter } from "next/navigation";
import type { TimeFilter } from "@/components/TimeFilterFields";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

/** Tahun berjalan zona Asia/Jakarta (sama di server dan browser). */
function currentYearJakarta(): number {
  return Number(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric" }).format(new Date()));
}

/**
 * Satu kotak bulan-tahun compact (Amir 2026-12-21: daripada bulan
 * memanjang, kolom tahun diklik muncul kalender tahunan — bulan dan
 * tahun dipilih dari 1 kotak yang sama). Kotaknya menampilkan pilihan
 * sekarang ("Semua waktu" / "Des 2026"); diklik membuka popover
 * kalender tahunan (geser tahun ‹ › + grid bulan Jan–Des, plus pilihan
 * Semua waktu bila model filternya memang punya). Klik bulan langsung
 * menerapkan filter dan menutup — gaya flow otomatis compact, tanpa
 * tombol Filter, keadaan bertentangan tidak tampil bersamaan.
 *
 * Popover dirender lewat portal ke body dengan posisi fixed dari kotak
 * pemicunya, supaya tidak terpotong bar filter yang geser samping
 * (overflow-x) maupun kepala sticky ber-backdrop-blur.
 */
function MonthYearBox({
  label,
  display,
  activeYear,
  activeMonth,
  allowAll,
  allActive,
  onPick,
}: {
  label: string;
  display: string;
  activeYear: number | null;
  activeMonth: number | null;
  allowAll: boolean;
  allActive: boolean;
  onPick: (periode: string | null, form: HTMLFormElement | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const [year, setYear] = useState(activeYear ?? currentYearJakarta());
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement | null>(null);

  function place() {
    const el = btnRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const width = 264;
    const left = Math.max(8, Math.min(r.left, window.innerWidth - width - 8));
    const below = r.bottom + 6;
    const top = below + 300 > window.innerHeight && r.top > 310 ? r.top - 306 : below;
    setPos({ top, left });
  }

  function toggle() {
    if (open) {
      setOpen(false);
      return;
    }
    formRef.current = btnRef.current?.closest("form") ?? null;
    setYear(activeYear ?? currentYearJakarta());
    place();
    setOpen(true);
  }

  useEffect(() => {
    if (!open) return;
    function onDown(e: MouseEvent) {
      const t = e.target as Node;
      if (popRef.current?.contains(t) || btnRef.current?.contains(t)) return;
      setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    function onMove() {
      place();
    }
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", onMove);
    window.addEventListener("scroll", onMove, true);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onMove);
      window.removeEventListener("scroll", onMove, true);
    };
  }, [open]);

  function pick(periode: string | null) {
    setOpen(false);
    onPick(periode, formRef.current);
  }

  const chip = (on: boolean) =>
    `rounded-lg px-2 py-1.5 text-xs font-semibold ring-1 ring-inset ${
      on ? "bg-blue-700 text-white ring-blue-800" : "bg-white text-slate-700 ring-slate-300 hover:bg-slate-50"
    }`;

  return (
    <div>
      <span className="mb-0.5 block text-[11px] font-bold tracking-wide text-slate-600 uppercase">{label}</span>
      <button
        ref={btnRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`${label}: ${display}. Klik untuk memilih bulan dan tahun`}
        title="Klik untuk memilih bulan dan tahun"
        onClick={toggle}
        className="flex min-w-[8.5rem] items-center justify-between gap-2 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-semibold whitespace-nowrap text-slate-900 outline-none hover:bg-slate-50 focus:border-blue-600 focus:ring-2 focus:ring-blue-200"
      >
        <span>{display}</span>
        <span aria-hidden="true" className="text-xs text-slate-500">▾</span>
      </button>
      {open &&
        pos &&
        createPortal(
          <div
            ref={popRef}
            role="dialog"
            aria-label={`Pilih bulan dan tahun — ${label}`}
            style={{ top: pos.top, left: pos.left, width: 264 }}
            className="fixed z-50 rounded-xl border border-slate-300 bg-white p-2.5 shadow-[0_16px_40px_-12px_rgba(15,23,42,0.45)]"
          >
            {allowAll && (
              <button
                type="button"
                aria-pressed={allActive}
                onClick={() => !allActive && pick(null)}
                className={`${chip(allActive)} mb-2 w-full`}
              >
                Semua waktu
              </button>
            )}
            <div className="mb-2 flex items-center justify-between gap-1.5">
              <button type="button" aria-label="Tahun sebelumnya" onClick={() => setYear((y) => y - 1)} className={`${chip(false)} px-3`}>
                ‹
              </button>
              <span className="text-sm font-bold text-slate-900" aria-label={`Tahun ${year}`}>{year}</span>
              <button type="button" aria-label="Tahun berikutnya" onClick={() => setYear((y) => y + 1)} className={`${chip(false)} px-3`}>
                ›
              </button>
            </div>
            <div className="grid grid-cols-3 gap-1.5" role="group" aria-label={`Bulan tahun ${year}`}>
              {MONTHS.map((monthLabel, i) => {
                const periode = `${year}-${String(i + 1).padStart(2, "0")}`;
                const on = activeYear === year && activeMonth === i + 1;
                return (
                  <button
                    key={monthLabel}
                    type="button"
                    aria-pressed={on}
                    title={`Bulan ${monthLabel} ${year}`}
                    onClick={() => !on && pick(periode)}
                    className={chip(on)}
                  >
                    {monthLabel}
                  </button>
                );
              })}
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}

/**
 * Filter waktu pipeline satu kotak compact (gaya Amir: flow otomatis,
 * tombol kecil): Semua waktu atau bulan + tahun tertentu dipilih dari
 * kotak yang sama. Begitu terpilih filter langsung jalan tanpa tombol
 * Filter; memilih bulan otomatis mode bulan tertentu, memilih Semua
 * waktu membersihkan bulan — keadaan bertentangan (Semua waktu bersama
 * bulan terpilih) tidak pernah tampil. Filter lain di form yang sama
 * (search, kategori, dst) ikut terbawa apa adanya, jadi filter waktu
 * tidak menunggu tombol Filter mereka.
 */
export function TimeFilterPanel({ filter }: { filter: TimeFilter }) {
  const router = useRouter();
  const pathname = usePathname();
  const activeYear = filter.waktu === "periode" ? Number(filter.periode.slice(0, 4)) : null;
  const activeMonth = filter.waktu === "periode" ? Number(filter.periode.slice(5, 7)) : null;
  const display =
    filter.waktu === "periode" && activeMonth ? `${MONTHS[activeMonth - 1]} ${activeYear}` : "Semua waktu";

  function apply(periode: string | null, form: HTMLFormElement | null) {
    const qs = new URLSearchParams();
    if (form) {
      for (const [key, value] of new FormData(form).entries()) {
        if (key === "waktu" || key === "periode" || key === "page") continue;
        const v = String(value).trim();
        if (v) qs.set(key, v);
      }
    }
    if (periode) {
      qs.set("waktu", "periode");
      qs.set("periode", periode);
    }
    const s = qs.toString();
    router.push(s ? `${pathname}?${s}` : pathname);
  }

  return (
    <MonthYearBox
      label="Waktu"
      display={display}
      activeYear={activeYear}
      activeMonth={activeMonth}
      allowAll
      allActive={filter.waktu === "semua"}
      onPick={apply}
    />
  );
}

/**
 * Kotak bulan untuk Periode yang memang selalu bulan tertentu
 * (Pajak, Distribusi Target Omzet): bentuk satu kotak kalender
 * tahunannya persis filter waktu pipeline, tanpa pilihan Semua waktu
 * karena periodenya wajib satu bulan. Klik bulan langsung jalan tanpa
 * tombol Tampilkan; filter lain di form yang sama dan parameter aktif
 * (tab, customer, dst) ikut terbawa.
 */
export function MonthFilterPanel({ periode, label = "Periode" }: { periode: string; label?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const activeYear = Number(periode.slice(0, 4)) || null;
  const activeMonth = Number(periode.slice(5, 7)) || null;
  const display = activeYear && activeMonth ? `${MONTHS[activeMonth - 1]} ${activeYear}` : periode;

  function apply(nextPeriode: string | null, form: HTMLFormElement | null) {
    if (!nextPeriode) return;
    const qs = new URLSearchParams(window.location.search);
    qs.delete("page");
    qs.delete("pesan");
    qs.delete("detail");
    if (form) {
      for (const [key, value] of new FormData(form).entries()) {
        if (key === "periode" || key === "page") continue;
        const v = String(value).trim();
        if (v) qs.set(key, v);
        else qs.delete(key);
      }
    }
    qs.set("periode", nextPeriode);
    router.push(`${pathname}?${qs.toString()}`, { scroll: false });
  }

  return (
    <MonthYearBox
      label={label}
      display={display}
      activeYear={activeYear}
      activeMonth={activeMonth}
      allowAll={false}
      allActive={false}
      onPick={apply}
    />
  );
}
