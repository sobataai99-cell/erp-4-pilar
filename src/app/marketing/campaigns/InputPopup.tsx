"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Field, inputCls } from "@/components/ui";
import { CampaignChannelPicker, ActivityMultiChannelFields } from "./CampaignForms";
import { ActivityMediaFields } from "@/components/ActivityMedia";

/**
 * Tombol Input pojok kanan atas + pop-up form input (pilihan B Amir
 * 2026-12-21): Campaign & Promosi dan Aktivitas Marketing sub-menu
 * sejajar di Marketing, tab Input hilang. Form yang sama persis seperti
 * tab Input lama, hanya dipindah ke pop-up — isian kesepakatan tidak
 * berubah. Ringan: tanpa pustaka baru, form hanya dirender saat pop-up
 * dibuka, pola pop-up mencontoh Update Awareness (tidak tertutup klik
 * luar tak sengaja supaya isian panjang tidak hilang). Simpan berhasil
 * menutup pop-up dan menyegarkan daftar/statistik tanpa pindah halaman;
 * gagal validasi pop-up tetap terbuka, isian dipertahankan.
 * Di HP pop-up selebar layar, isi scroll di dalam, tombol Simpan
 * menempel di bawah pop-up.
 */
export function InputPopup({
  kind,
  action,
  channels,
  campaignTypes,
  categories,
  activeCampaigns,
  activityTypes,
  autoOpen = false,
}: {
  kind: "campaign" | "aktivitas";
  action: (formData: FormData) => Promise<boolean>;
  channels: readonly string[];
  campaignTypes: readonly string[];
  categories: readonly string[];
  activeCampaigns: { id: string; name: string }[];
  activityTypes: { channel: string; name: string }[];
  autoOpen?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(autoOpen);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const submitting = useRef(false);

  const isCampaign = kind === "campaign";
  const title = isCampaign ? "Input Campaign dan Promosi" : "Input Aktivitas Marketing";

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitting.current) return;
    submitting.current = true;
    setSaving(true);
    setErrorMsg("");
    try {
      const ok = await action(new FormData(e.currentTarget));
      if (ok) {
        setOpen(false);
        router.refresh();
      } else {
        setErrorMsg("Belum tersimpan — periksa isian wajib bertanda * lalu simpan lagi.");
      }
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="shrink-0 rounded-lg bg-gradient-to-r from-[#f97316] to-[#ea580c] px-3 py-1.5 text-xs font-bold whitespace-nowrap text-white shadow-[0_2px_8px_rgba(234,88,12,0.4)] hover:from-[#ea580c] hover:to-[#c2410c] sm:px-3.5 sm:text-sm"
      >
        {isCampaign ? "+ Input Campaign" : "+ Input Aktivitas"}
      </button>
      {open && (
        <div
          className="modal-backdrop fixed inset-0 z-50 flex items-stretch justify-center bg-slate-900/50 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="input-popup-title"
        >
          <div className="flex max-h-[100dvh] w-full flex-col overflow-hidden bg-white shadow-xl sm:max-h-[90vh] sm:max-w-3xl sm:rounded-xl sm:border sm:border-slate-300">
            <div className="shrink-0 bg-gradient-to-r from-[#1d4ed8] to-[#1e40af] px-4 py-3 text-white">
              <h3 id="input-popup-title" className="text-sm font-bold">{title}</h3>
              {!isCampaign && <p className="text-xs text-white/85">Biaya 0 = organik, terisi = berbayar.</p>}
            </div>
            <form onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col">
              <div className="grid min-h-0 flex-1 content-start gap-2.5 overflow-y-auto p-3 sm:grid-cols-2">
                {isCampaign ? (
                  <>
                    <Field label="Nama Campaign *"><input name="name" required className={inputCls} placeholder="Mis. Promo Meja Jati" /></Field>
                    <Field label="Jenis Campaign *">
                      <select name="campaignType" required defaultValue="" className={inputCls}>
                        <option value="" disabled hidden>Pilih jenis campaign…</option>
                        {campaignTypes.map((t) => <option key={t} value={t}>{t}</option>)}
                      </select>
                    </Field>
                    <Field label="Target Omzet (Rp)"><input name="targetOmzet" type="number" min="0" className={inputCls} placeholder="0" /></Field>
                    <Field label="Tanggal Mulai"><input name="startDate" type="date" className={inputCls} /></Field>
                    <Field label="Tanggal Selesai"><input name="endDate" type="date" className={inputCls} /></Field>
                    <div className="sm:col-span-2">
                      <CampaignChannelPicker channels={channels} />
                    </div>
                  </>
                ) : (
                  <>
                    <Field label="Nama Aktivitas *"><input name="name" required className={inputCls} placeholder="Mis. Status WA promo meja" /></Field>
                    <Field label="Kategori Tujuan *">
                      <select name="category" required defaultValue="" className={inputCls}>
                        <option value="" disabled hidden>Pilih kategori…</option>
                        {categories.map((c) => <option key={c} value={c}>{c}</option>)}
                      </select>
                    </Field>
                    <Field label="Campaign">
                      <select name="campaignId" defaultValue="" className={inputCls}>
                        <option value="">Tanpa campaign</option>
                        {activeCampaigns.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.id})</option>)}
                      </select>
                    </Field>
                    <ActivityMultiChannelFields channels={channels} activityTypes={activityTypes} />
                    <ActivityMediaFields />
                    <Field label="Catatan"><input name="notes" className={inputCls} /></Field>
                  </>
                )}
                {errorMsg && <p className="text-xs font-semibold text-rose-700 sm:col-span-2">{errorMsg}</p>}
              </div>
              <div className="flex shrink-0 justify-end gap-2 border-t border-slate-200 bg-white px-3 py-2.5">
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  disabled={saving}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-gradient-to-r from-[#f97316] to-[#ea580c] px-3.5 py-1.5 text-sm font-bold text-white shadow-[0_2px_8px_rgba(234,88,12,0.4)] hover:from-[#ea580c] hover:to-[#c2410c] disabled:opacity-60"
                >
                  {saving ? "Menyimpan..." : isCampaign ? "Simpan campaign" : "Simpan aktivitas"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
