"use client";

/**
 * Dropdown tahap lead yang LANGSUNG menyimpan saat dipilih — tanpa tombol
 * Simpan (aturan pemilik 2026-12-11). Server action `changeStage` (dari
 * halaman lead) diterima sebagai prop. Selama menyimpan, dropdown
 * dinonaktifkan dan tampil "Menyimpan…"; bila berhasil tampil
 * "Tersimpan ✓" sesaat; bila gagal, pilihan kembali ke semula dan tampil
 * pesan gagal.
 */
import { useEffect, useRef, useState, useTransition } from "react";
import { stageLabel } from "@/lib/catalog";

export default function StageSelect({
  leadId,
  stage,
  stages,
  onChangeStage,
}: {
  leadId: string;
  stage: string;
  stages: readonly string[];
  onChangeStage: (formData: FormData) => Promise<void>;
}) {
  const [value, setValue] = useState(stage);
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [isPending, startTransition] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  function handle(next: string) {
    if (next === value) return;
    const prev = value;
    setValue(next);
    setStatus("saving");
    startTransition(async () => {
      try {
        const fd = new FormData();
        fd.set("leadId", leadId);
        fd.set("stage", next);
        await onChangeStage(fd);
        setStatus("saved");
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => setStatus("idle"), 2500);
      } catch {
        setValue(prev);
        setStatus("error");
      }
    });
  }

  return (
    <span className="inline-flex items-center gap-1.5">
      <select
        value={value}
        disabled={isPending}
        onChange={(e) => handle(e.target.value)}
        className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs disabled:opacity-60"
        aria-label="Ubah tahap"
      >
        {stages.map((s) => (
          <option key={s} value={s}>
            {stageLabel(s)}
          </option>
        ))}
      </select>
      {status === "saving" && <span className="text-[11px] whitespace-nowrap text-slate-400">Menyimpan…</span>}
      {status === "saved" && <span className="text-[11px] font-semibold whitespace-nowrap text-emerald-600">Tersimpan ✓</span>}
      {status === "error" && <span className="text-[11px] font-semibold whitespace-nowrap text-rose-600">Gagal — coba lagi</span>}
    </span>
  );
}
