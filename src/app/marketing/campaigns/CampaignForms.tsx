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

function ChannelToggle({ channel, on, onToggle, name }: { channel: string; on: boolean; onToggle: (on: boolean) => void; name: string }) {
  return (
    <label
      className={`flex cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${
        on ? "bg-blue-700 text-white ring-blue-800" : "bg-white text-slate-700 ring-slate-300 hover:bg-slate-50"
      }`}
    >
      <input type="checkbox" name={name} value="1" checked={on} onChange={(e) => onToggle(e.target.checked)} className="h-3.5 w-3.5 accent-orange-500" />
      {channel}
    </label>
  );
}

/**
 * Perencanaan campaign (opsional, keputusan Amir 2026-12-18): channel
 * rencana distribusi tombol centang kecil; kartu per channel dicentang
 * berisi anggaran rencana + target lead rencana. Biaya nyata tidak
 * dicatat di sini — satu pintu di Aktivitas Marketing.
 */
export function CampaignChannelPicker({ channels }: { channels: readonly string[] }) {
  const [picked, setPicked] = useState<string[]>([]);
  const toggle = (channel: string, on: boolean) =>
    setPicked((prev) => (on ? [...prev, channel] : prev.filter((c) => c !== channel)));
  return (
    <div>
      <p className="mb-1.5 text-[11px] font-bold tracking-wide text-slate-600 uppercase">
        Perencanaan — channel rencana distribusi (opsional)
      </p>
      <div className="flex flex-wrap gap-1.5">
        {channels.map((channel) => (
          <ChannelToggle key={channel} channel={channel} name={`use_${channel}`} on={picked.includes(channel)} onToggle={(on) => toggle(channel, on)} />
        ))}
      </div>
      {picked.length > 0 && (
        <div className="mt-2 grid gap-2 lg:grid-cols-2">
          {channels
            .filter((channel) => picked.includes(channel))
            .map((channel) => (
              <div key={channel} className="rounded-xl border-2 border-blue-600 bg-blue-50/50 p-2.5">
                <p className="mb-1.5 text-xs font-bold text-slate-900">{channel} — rencana</p>
                <div className="grid gap-1.5 sm:grid-cols-3">
                  <input name={`activity_${channel}`} className={inputCls} placeholder={ACTIVITY_PLACEHOLDER[channel] ?? "Rencana di channel ini"} aria-label={`Rencana ${channel}`} />
                  <input name={`budget_${channel}`} type="number" min="0" className={inputCls} placeholder="Anggaran rencana (Rp)" aria-label={`Anggaran rencana ${channel}`} />
                  <input name={`targetLead_${channel}`} type="number" min="0" className={inputCls} placeholder="Target lead rencana" aria-label={`Target lead rencana ${channel}`} />
                </div>
              </div>
            ))}
        </div>
      )}
    </div>
  );
}

/**
 * Input Aktivitas Marketing multi-channel (keputusan Amir 2026-12-18):
 * channel tombol centang bisa banyak; kartu per channel dicentang
 * berisi Jenis Aktivitas multi-centang (hanya jenis milik channel itu
 * dari master) + Biaya channel itu. Total biaya jumlah semua channel.
 */
export function ActivityMultiChannelFields({
  channels,
  activityTypes,
}: {
  channels: readonly string[];
  activityTypes: { channel: string; name: string }[];
}) {
  const [picked, setPicked] = useState<string[]>([]);
  const [types, setTypes] = useState<Record<string, string[]>>({});
  const [costs, setCosts] = useState<Record<string, string>>({});
  const toggleChannel = (channel: string, on: boolean) =>
    setPicked((prev) => (on ? [...prev, channel] : prev.filter((c) => c !== channel)));
  const toggleType = (channel: string, type: string, on: boolean) =>
    setTypes((prev) => ({ ...prev, [channel]: on ? [...(prev[channel] ?? []), type] : (prev[channel] ?? []).filter((t) => t !== type) }));
  const total = picked.reduce((sum, c) => sum + (Number(costs[c]) || 0), 0);
  return (
    <div className="sm:col-span-2 lg:col-span-4">
      <p className="mb-1.5 text-[11px] font-bold tracking-wide text-slate-600 uppercase">
        Channel yang Digunakan <span className="text-rose-600">*</span>
      </p>
      <div className="flex flex-wrap gap-1.5">
        {channels.map((channel) => (
          <ChannelToggle key={channel} channel={channel} name={`use_${channel}`} on={picked.includes(channel)} onToggle={(on) => toggleChannel(channel, on)} />
        ))}
      </div>
      {picked.length > 0 && (
        <div className="mt-2 grid gap-2 lg:grid-cols-2">
          {channels
            .filter((channel) => picked.includes(channel))
            .map((channel) => {
              const channelTypes = activityTypes.filter((t) => t.channel === channel);
              const chosen = types[channel] ?? [];
              return (
                <div key={channel} className="rounded-xl border-2 border-purple-600 bg-purple-50/50 p-2.5">
                  <p className="mb-1.5 text-xs font-bold text-slate-900">
                    {channel}
                    {chosen.length > 0 && <span className="ml-2 font-semibold text-purple-800">{chosen.length} jenis dicentang</span>}
                  </p>
                  <p className="mb-1 text-[11px] font-bold tracking-wide text-slate-600 uppercase">
                    Jenis Aktivitas {channel} <span className="text-rose-600">*</span>
                  </p>
                  {channelTypes.length === 0 ? (
                    <p className="text-xs text-amber-800">Belum ada jenis aktivitas {channel} di master — tambah di Pengaturan › Master Aktivitas.</p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {channelTypes.map((t) => {
                        const on = chosen.includes(t.name);
                        return (
                          <label
                            key={t.name}
                            className={`flex cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${
                              on ? "bg-purple-700 text-white ring-purple-800" : "bg-white text-slate-700 ring-slate-300 hover:bg-slate-50"
                            }`}
                          >
                            <input
                              type="checkbox"
                              name={`type_${channel}`}
                              value={t.name}
                              checked={on}
                              onChange={(e) => toggleType(channel, t.name, e.target.checked)}
                              className="h-3.5 w-3.5 accent-orange-500"
                            />
                            {t.name}
                          </label>
                        );
                      })}
                    </div>
                  )}
                  <label className="mt-2 block">
                    <span className="mb-0.5 block text-[11px] font-bold tracking-wide text-slate-600 uppercase">Biaya Aktivitas {channel} (Rp)</span>
                    <input
                      name={`cost_${channel}`}
                      type="number"
                      min="0"
                      value={costs[channel] ?? "0"}
                      onChange={(e) => setCosts((prev) => ({ ...prev, [channel]: e.target.value }))}
                      className={inputCls}
                    />
                  </label>
                </div>
              );
            })}
        </div>
      )}
      {picked.length > 0 && (
        <p className="mt-2 rounded-xl border border-dashed border-emerald-600 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900">
          Total biaya aktivitas: Rp{total.toLocaleString("id-ID")} ({picked.length} channel) · {total === 0 ? "organik" : "berbayar"} — terbaca dari biaya.
        </p>
      )}
    </div>
  );
}
