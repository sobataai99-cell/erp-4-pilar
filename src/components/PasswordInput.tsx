"use client";

import { useState, type InputHTMLAttributes } from "react";

/**
 * Kolom kata sandi dengan tombol mata di dalam kolom sebelah kanan
 * (aturan tetap Amir 2026-12-30, semua aplikasi): klik melihat sandi
 * yang sedang diinput, klik lagi menyembunyikan. Isian tidak terhapus
 * karena hanya type yang berganti password ↔ text.
 */
export default function PasswordInput({
  className = "",
  style,
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, "type">) {
  const [show, setShow] = useState(false);
  return (
    <span className="relative block">
      <input
        {...props}
        type={show ? "text" : "password"}
        className={className}
        style={{ ...style, paddingRight: 44 }}
      />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        aria-label={show ? "Sembunyikan kata sandi" : "Lihat kata sandi"}
        aria-pressed={show}
        title={show ? "Sembunyikan kata sandi" : "Lihat kata sandi"}
        className="absolute top-0 right-0 flex h-full w-10 items-center justify-center text-slate-500 hover:text-slate-800"
      >
        {show ? (
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M9.88 9.88a3 3 0 1 0 4.24 4.24" />
            <path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68" />
            <path d="M6.61 6.61A13.53 13.53 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61" />
            <line x1="2" y1="2" x2="22" y2="22" />
          </svg>
        ) : (
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
            <circle cx="12" cy="12" r="3" />
          </svg>
        )}
      </button>
    </span>
  );
}
