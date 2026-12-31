"use client";

import { useState } from "react";
import { Field, inputCls } from "@/components/ui";

/**
 * Link + screenshot konten Aktivitas Marketing (pilot Amir 2026-12-31).
 * Satu sumber melekat aktivitas, tanpa dobel isian: form cukup link
 * dan/atau unggah screenshot; daftar, dashboard campaign, dan
 * Ringkasan Marketing membaca dari aktivitas yang sama.
 * Gambar dikompres di browser saat dipilih: versi jelas maks 1280px
 * JPEG (kualitas diturunkan bertahap bila masih besar) + thumbnail
 * maks 360px ringan. Yang disimpan database ERP yang sama (pola
 * gambar QRIS), tanpa layanan penyimpanan baru.
 */

function drawToJpeg(img: HTMLImageElement, maxDim: number, quality: number): string {
  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", quality);
}

async function compressScreenshot(file: File): Promise<{ data: string; thumb: string; kb: number }> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("gambar tidak terbaca"));
      img.src = url;
    });
    let data = drawToJpeg(img, 1280, 0.82);
    for (const q of [0.72, 0.62, 0.52]) {
      if (data.length <= 850_000) break;
      data = drawToJpeg(img, 1280, q);
    }
    if (data.length > 850_000) data = drawToJpeg(img, 1024, 0.55);
    const thumb = drawToJpeg(img, 360, 0.72);
    return { data, thumb, kb: Math.round((data.length * 3) / 4 / 1024) };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Isian link + screenshot di form Input/Edit Aktivitas (opsional). */
export function ActivityMediaFields({
  defaultUrl = "",
  defaultThumb = "",
}: {
  defaultUrl?: string;
  defaultThumb?: string;
}) {
  const [thumb, setThumb] = useState(defaultThumb);
  const [data, setData] = useState("");
  const [removed, setRemoved] = useState(false);
  const [info, setInfo] = useState("");
  const [busy, setBusy] = useState(false);

  async function onPick(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setInfo("");
    try {
      const out = await compressScreenshot(file);
      if (!out.data || !out.thumb) throw new Error("gagal kompres");
      setData(out.data);
      setThumb(out.thumb);
      setRemoved(false);
      setInfo(`Terkompres jadi ±${out.kb.toLocaleString("id-ID")} KB, tetap jelas saat diklik.`);
    } catch {
      setInfo("Gambar tidak terbaca — coba file JPG/PNG lain.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Field label="Link Konten (opsional)">
        <input
          name="contentUrl"
          type="url"
          inputMode="url"
          defaultValue={defaultUrl}
          className={inputCls}
          placeholder="Mis. instagram.com/reel/… atau tiktok.com/@…/video/…"
        />
      </Field>
      <Field label="Screenshot Konten (opsional)">
        <div className="flex items-center gap-2">
          {thumb && !removed ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={thumb} alt="Screenshot konten" className="h-11 w-16 shrink-0 rounded-md border border-slate-300 object-cover" />
          ) : null}
          <input
            type="file"
            accept="image/*"
            aria-label="Unggah screenshot konten"
            onChange={(e) => onPick(e.target.files?.[0])}
            className="min-w-0 flex-1 text-xs text-slate-600 file:mr-2 file:rounded-md file:border-0 file:bg-blue-700 file:px-2.5 file:py-1.5 file:text-xs file:font-bold file:text-white hover:file:bg-blue-800"
          />
          <span
            title="Link dan/atau screenshot kontennya, supaya dashboard ada gambaran visualnya. Gambar otomatis dikompres saat dipilih: thumbnail ringan di daftar, klik untuk versi jelas. Boleh kosong salah satu atau dua-duanya."
            aria-label="Penjelasan link dan screenshot konten"
            className="flex h-5 w-5 shrink-0 cursor-help items-center justify-center rounded-full bg-blue-100 text-[11px] font-bold text-blue-800"
          >
            ?
          </span>
        </div>
        {busy && <p className="mt-1 text-[11px] text-slate-500">Mengompres gambar…</p>}
        {info && <p className="mt-1 text-[11px] text-slate-500">{info}</p>}
        {thumb && !removed && (
          <button
            type="button"
            onClick={() => { setRemoved(true); setData(""); setThumb(""); setInfo(""); }}
            className="mt-1 text-[11px] font-semibold text-rose-700 hover:underline"
          >
            Hapus screenshot
          </button>
        )}
      </Field>
      <input type="hidden" name="screenshotData" value={data} />
      <input type="hidden" name="screenshotThumb" value={data ? thumb : ""} />
      <input type="hidden" name="screenshotRemove" value={removed ? "1" : ""} />
    </>
  );
}

/** Penanda link konten, bisa diklik membuka konten aslinya. */
export function ActivityLinkChip({ url }: { url: string }) {
  if (!url) return null;
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      title={url}
      className="inline-flex shrink-0 items-center gap-1 rounded-full bg-blue-700 px-2 py-0.5 text-[11px] font-bold text-white hover:bg-blue-800"
    >
      Link konten ↗
    </a>
  );
}

/**
 * Thumbnail screenshot; klik membuka versi jelas (dimuat terpisah dari
 * server, daftar tetap ringan). Tanpa thumbnail tidak tampil apa-apa.
 */
export function ActivityThumb({
  activityId,
  thumb,
  name,
  className = "h-16 w-24",
}: {
  activityId: string;
  thumb: string;
  name: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  if (!thumb) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title="Klik untuk versi jelas"
        className="shrink-0 overflow-hidden rounded-lg border border-slate-300 shadow-xs hover:ring-2 hover:ring-blue-500"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={thumb} alt={`Screenshot ${name}`} className={`${className} object-cover`} loading="lazy" />
      </button>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-3"
          role="dialog"
          aria-modal="true"
          aria-label={`Screenshot jelas ${name}`}
          onClick={() => setOpen(false)}
        >
          <div className="max-h-[92dvh] w-full max-w-2xl overflow-hidden rounded-xl bg-white shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between bg-gradient-to-r from-[#1d4ed8] to-[#1e40af] px-3 py-2 text-white">
              <p className="truncate text-xs font-bold">{name} · {activityId}</p>
              <button type="button" onClick={() => setOpen(false)} className="rounded-md bg-white px-2.5 py-1 text-xs font-bold text-slate-800 hover:bg-slate-100">
                Tutup
              </button>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`/api/aktivitas-screenshot/${encodeURIComponent(activityId)}`}
              alt={`Screenshot jelas ${name}`}
              className="max-h-[82dvh] w-full object-contain"
            />
          </div>
        </div>
      )}
    </>
  );
}
