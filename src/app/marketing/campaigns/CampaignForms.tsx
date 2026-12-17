"use client";

import { useState } from "react";
import { inputCls } from "@/components/ui";

const ACTIVITY_PLACEHOLDER: Record<string, string> = {
  WhatsApp: "Contoh: Broadcast promo ke customer lama",
  Instagram: "Contoh: Reels + iklan story",
  Facebook: "Contoh: Iklan feed + grup komunitas",
  TikTok: "Contoh: Video live shopping",
  Shopee: "Contoh: Flash sale + Shopee Live",
  Tokopedia: "Contoh: TopAds + voucher toko",
  "Google Maps": "Contoh: Iklan peta + foto toko",
  "Offline/Toko": "Contoh: Spanduk + display toko",
  Pameran: "Contoh: Booth + brosur",
  Referral: "Contoh: Program ajak teman",
  "Walk-in": "Contoh: Sapaan pengunjung toko",
  Lainnya: "Contoh: Kegiatan di channel ini",
};

/**
 * Channel campaign: tombol-tombol kecil berkotak centang; kartu isian
 * channel hanya muncul bila channel itu dicentang (revisi Amir
 * 2026-12-17 malam) supaya form tidak panjang ke bawah.
 */
export function CampaignChannelPicker({ channels }: { channels: readonly string[] }) {
  const [picked, setPicked] = useState<string[]>([]);
  const toggle = (channel: string, on: boolean) =>
    setPicked((prev) => (on ? [...prev, channel] : prev.filter((c) => c !== channel)));
  return (
    <div>
      <p className="mb-1.5 text-[11px] font-bold tracking-wide text-slate-600 uppercase">
        Channel yang Digunakan <span className="text-rose-600">*</span>
      </p>
      <div className="flex flex-wrap gap-1.5">
        {channels.map((channel) => {
          const on = picked.includes(channel);
          return (
            <label
              key={channel}
              className={`flex cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${
                on ? "bg-blue-700 text-white ring-blue-800" : "bg-white text-slate-700 ring-slate-300 hover:bg-slate-50"
              }`}
            >
              <input
                type="checkbox"
                name={`use_${channel}`}
                value="1"
                checked={on}
                onChange={(e) => toggle(channel, e.target.checked)}
                className="h-3.5 w-3.5 accent-orange-500"
              />
              {channel}
            </label>
          );
        })}
      </div>
      {picked.length > 0 && (
        <div className="mt-2 grid gap-2 lg:grid-cols-2">
          {channels
            .filter((channel) => picked.includes(channel))
            .map((channel) => (
              <div key={channel} className="rounded-xl border-2 border-blue-600 bg-blue-50/50 p-2.5">
                <p className="mb-1.5 text-xs font-bold text-slate-900">{channel}</p>
                <div className="grid gap-1.5 sm:grid-cols-2">
                  <input name={`activity_${channel}`} className={inputCls} placeholder={ACTIVITY_PLACEHOLDER[channel] ?? "Aktivitas di channel ini"} aria-label={`Aktivitas ${channel}`} />
                  <input name={`budget_${channel}`} type="number" min="0" className={inputCls} placeholder="Anggaran (Rp)" aria-label={`Anggaran ${channel}`} />
                  <input name={`spent_${channel}`} type="number" min="0" className={inputCls} placeholder="Biaya terpakai (Rp)" aria-label={`Biaya terpakai ${channel}`} />
                  <input name={`targetLead_${channel}`} type="number" min="0" className={inputCls} placeholder="Target Lead" aria-label={`Target lead ${channel}`} />
                </div>
              </div>
            ))}
        </div>
      )}
    </div>
  );
}

/**
 * Channel + Jenis Aktivitas: dropdown Jenis Aktivitas terkunci sebelum
 * channel dipilih dan hanya menampilkan jenis milik channel terpilih
 * (master di Pengaturan › Master Aktivitas).
 */
export function ActivityChannelFields({
  channels,
  activityTypes,
}: {
  channels: readonly string[];
  activityTypes: { channel: string; name: string }[];
}) {
  const [channel, setChannel] = useState("");
  const types = activityTypes.filter((t) => t.channel === channel);
  return (
    <>
      <label className="block">
        <span className="mb-0.5 block text-[11px] font-bold tracking-wide text-slate-600 uppercase">
          Channel <span className="text-rose-600">*</span>
        </span>
        <select name="channel" required value={channel} onChange={(e) => setChannel(e.target.value)} className={inputCls}>
          <option value="" disabled hidden>
            Pilih channel…
          </option>
          {channels.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </label>
      <label className="block">
        <span className="mb-0.5 block text-[11px] font-bold tracking-wide text-slate-600 uppercase">Jenis Aktivitas</span>
        <select name="activityType" disabled={!channel} defaultValue="" key={channel} className={`${inputCls} disabled:bg-slate-100 disabled:text-slate-400`}>
          <option value="" disabled hidden>
            {channel ? "Pilih jenis aktivitas…" : "Pilih channel dulu…"}
          </option>
          {types.map((t) => (
            <option key={t.name} value={t.name}>
              {t.name}
            </option>
          ))}
        </select>
      </label>
    </>
  );
}
