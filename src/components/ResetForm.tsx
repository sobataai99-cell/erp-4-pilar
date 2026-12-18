"use client";

import { useRef, useState, type FormEvent, type ReactNode } from "react";

/**
 * Form yang reset penuh sesudah simpan BERHASIL (bug Amir 2026-12-18:
 * centang channel/jenis aktivitas masih tertinggal sesudah simpan,
 * berisiko tersimpan dobel / aktivitas berikutnya ikut data lama).
 * Action mengembalikan true hanya bila data benar-benar tersimpan;
 * gagal validasi (false) isian dipertahankan supaya bisa diperbaiki.
 * Reset dilakukan dengan me-remount form (key baru) sehingga state
 * client di dalamnya — tombol centang channel/jenis, pencarian
 * master — kembali kosong/awal, bukan hanya isian teks.
 */
export function ResetForm({
  action,
  className,
  children,
}: {
  action: (formData: FormData) => Promise<boolean>;
  className?: string;
  children: ReactNode;
}) {
  const [resetKey, setResetKey] = useState(0);
  const submitting = useRef(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitting.current) return;
    submitting.current = true;
    try {
      const ok = await action(new FormData(e.currentTarget));
      if (ok) setResetKey((k) => k + 1);
    } finally {
      submitting.current = false;
    }
  }

  return (
    <form key={resetKey} onSubmit={onSubmit} className={className}>
      {children}
    </form>
  );
}
