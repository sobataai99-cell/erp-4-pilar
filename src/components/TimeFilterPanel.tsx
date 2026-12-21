"use client";

import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import type { TimeFilter } from "@/components/TimeFilterFields";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

/** Tahun berjalan zona Asia/Jakarta (sama di server dan browser). */
function currentYearJakarta(): number {
  return Number(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric" }).format(new Date()));
}

/**
 * Panel filter waktu pipeline satu panel compact (gaya Amir 2026-12-19:
 * flow otomatis, tombol kecil): Semua waktu + tombol bulan Jan–Des +
 * geser tahun dalam satu panel. Begitu terpilih filter langsung jalan
 * tanpa tombol Filter; memilih bulan otomatis mode bulan tertentu,
 * memilih Semua waktu membersihkan bulan — keadaan bertentangan
 * (Semua waktu bersama bulan terpilih) tidak pernah tampil.
 * Filter lain di form yang sama (search, kategori, dst) ikut terbawa
 * apa adanya, jadi filter waktu tidak menunggu tombol Filter mereka.
 * Gaya tombol kecil mencontoh persis tombol centang channel campaign.
 */
export function TimeFilterPanel({ filter }: { filter: TimeFilter }) {
  const router = useRouter();
  const pathname = usePathname();
  const activeYear = filter.waktu === "periode" ? Number(filter.periode.slice(0, 4)) : null;
  const activeMonth = filter.waktu === "periode" ? Number(filter.periode.slice(5, 7)) : null;
  const [year, setYear] = useState(activeYear ?? currentYearJakarta());

  function apply(periode: string | null, el: HTMLElement) {
    const qs = new URLSearchParams();
    const form = el.closest("form");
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

  const chip = (on: boolean) =>
    `rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${
      on ? "bg-blue-700 text-white ring-blue-800" : "bg-white text-slate-700 ring-slate-300 hover:bg-slate-50"
    }`;

  return (
    <div>
      <span className="mb-0.5 block text-[11px] font-bold tracking-wide text-slate-600 uppercase">Waktu</span>
      <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 px-2 py-1.5" role="group" aria-label="Filter waktu">
        <button
          type="button"
          aria-pressed={filter.waktu === "semua"}
          onClick={(e) => filter.waktu !== "semua" && apply(null, e.currentTarget)}
          className={chip(filter.waktu === "semua")}
        >
          Semua waktu
        </button>
        <span className="mx-0.5 hidden h-4 w-px bg-slate-300 sm:block" aria-hidden="true" />
        <button type="button" aria-label="Tahun sebelumnya" onClick={() => setYear((y) => y - 1)} className={chip(false)}>
          ‹
        </button>
        <span className="min-w-10 text-center text-xs font-bold text-slate-900" aria-label={`Tahun ${year}`}>{year}</span>
        <button type="button" aria-label="Tahun berikutnya" onClick={() => setYear((y) => y + 1)} className={chip(false)}>
          ›
        </button>
        {MONTHS.map((label, i) => {
          const periode = `${year}-${String(i + 1).padStart(2, "0")}`;
          const on = activeYear === year && activeMonth === i + 1;
          return (
            <button
              key={label}
              type="button"
              aria-pressed={on}
              title={`Bulan ${label} ${year}`}
              onClick={(e) => !on && apply(periode, e.currentTarget)}
              className={chip(on)}
            >
              {label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Panel bulan untuk Periode yang memang selalu bulan tertentu
 * (Pajak, Distribusi Target Omzet): bentuk dan gaya tombol kecilnya
 * persis panel waktu pipeline, tanpa pilihan Semua waktu karena
 * periodenya wajib satu bulan. Klik bulan langsung jalan tanpa tombol
 * Tampilkan; filter lain di form yang sama dan parameter aktif
 * (tab, customer, dst) ikut terbawa.
 */
export function MonthFilterPanel({ periode, label = "Periode" }: { periode: string; label?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const activeYear = Number(periode.slice(0, 4));
  const activeMonth = Number(periode.slice(5, 7));
  const [year, setYear] = useState(activeYear || currentYearJakarta());

  function apply(nextPeriode: string, el: HTMLElement) {
    const qs = new URLSearchParams(window.location.search);
    qs.delete("page");
    qs.delete("pesan");
    qs.delete("detail");
    const form = el.closest("form");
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

  const chip = (on: boolean) =>
    `rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${
      on ? "bg-blue-700 text-white ring-blue-800" : "bg-white text-slate-700 ring-slate-300 hover:bg-slate-50"
    }`;

  return (
    <div>
      <span className="mb-0.5 block text-[11px] font-bold tracking-wide text-slate-600 uppercase">{label}</span>
      <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 px-2 py-1.5" role="group" aria-label="Filter periode">
        <button type="button" aria-label="Tahun sebelumnya" onClick={() => setYear((y) => y - 1)} className={chip(false)}>
          ‹
        </button>
        <span className="min-w-10 text-center text-xs font-bold text-slate-900" aria-label={`Tahun ${year}`}>{year}</span>
        <button type="button" aria-label="Tahun berikutnya" onClick={() => setYear((y) => y + 1)} className={chip(false)}>
          ›
        </button>
        {MONTHS.map((monthLabel, i) => {
          const nextPeriode = `${year}-${String(i + 1).padStart(2, "0")}`;
          const on = activeYear === year && activeMonth === i + 1;
          return (
            <button
              key={monthLabel}
              type="button"
              aria-pressed={on}
              title={`Bulan ${monthLabel} ${year}`}
              onClick={(e) => !on && apply(nextPeriode, e.currentTarget)}
              className={chip(on)}
            >
              {monthLabel}
            </button>
          );
        })}
      </div>
    </div>
  );
}
