import { connection } from "next/server";
import Link from "next/link";
import type { ReactNode } from "react";
import { loadLeads, loadCustomers, loadCampaigns, loadEmployees, dateInJakarta, fmtDate, rp, type Lead } from "@/lib/data";
import { salesAssignmentLabel } from "@/lib/sales";
import { hasDb } from "@/db";
import { CHANNEL_LABEL, CHANNEL_TABS, channelOfSource, contactButtons, type Channel } from "@/lib/kontak";
import { stageLabel } from "@/lib/catalog";
import { Card, CardHeader, PageHeader, Stat, StatusBadge, Money, Empty, NoDbNote } from "@/components/ui";

type SearchParams = { channel?: string; lead?: string; pesan?: string; detail?: string };

/** Kelompokkan lead per kanal dari sumbernya. "Lainnya" menampung semua sumber di luar 5 kanal utama. */
function groupByChannel(leads: Lead[]): Record<Channel, Lead[]> {
  const out: Record<Channel, Lead[]> = { whatsapp: [], instagram: [], facebook: [], tiktok: [], shopee: [], tokopedia: [], marketplace: [], lainnya: [] };
  for (const l of leads) out[channelOfSource(l.source)].push(l);
  return out;
}

function channelHref(channel: Channel, leadId?: string): string {
  const qs = new URLSearchParams({ channel });
  if (leadId) qs.set("lead", leadId);
  return `/marketing/omnichat?${qs.toString()}`;
}

/** Baris data di panel detail (label + isi). */
function DetailRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap justify-between gap-x-3 gap-y-0.5 border-b border-slate-100 px-5 py-2.5 last:border-0">
      <span className="text-xs font-semibold text-slate-500">{label}</span>
      <span className="text-sm text-slate-900">{children}</span>
    </div>
  );
}

export default async function OmniChatPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await connection();
  const params = await searchParams;
  const channel: Channel = (CHANNEL_TABS as string[]).includes(params.channel ?? "") ? (params.channel as Channel) : "whatsapp";
  const [allLeads, customers, campaigns, employees] = await Promise.all([
    loadLeads(), loadCustomers(), loadCampaigns(), loadEmployees(),
  ]);
  const customerById = new Map(customers.map((c) => [c.id, c]));
  const campaignById = new Map(campaigns.map((c) => [c.id, c]));
  const employeeById = new Map(employees.map((e) => [e.id, e]));
  const grouped = groupByChannel(allLeads);
  const list = grouped[channel];
  const selected = list.find((l) => l.id === params.lead) ?? list[0] ?? null;
  const baru = allLeads.filter((l) => l.stage === "baru").length;
  const menang = allLeads.filter((l) => l.stage === "menang").length;

  return (
    <div>
      <PageHeader
        title="OmniChat"
        sub="Semua percakapan pelanggan dari semua channel dalam satu tempat — WhatsApp, Instagram, Facebook, TikTok, Shopee, dan Tokopedia — diambil dari lead yang sudah ada di aplikasi."
      />
      {!hasDb && <NoDbNote />}
      {params.pesan === "ok" && (
        <div className="mb-5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{params.detail ?? "Berhasil."}</div>
      )}
      {params.pesan === "gagal" && (
        <div className="mb-5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{params.detail ?? "Gagal."}</div>
      )}

      {/* ── Banner: belum terhubung API ───────────────────────────────── */}
      <div className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-relaxed text-amber-900">
        <p className="font-bold">Belum terhubung API — chat dibuka di aplikasi aslinya.</p>
        <p>
          Halaman ini sudah siap dipakai: daftar percakapan di bawah adalah lead yang sudah ada, dan tombol klik-kontak
          membuka chat di WhatsApp / Instagram / Facebook / TikTok. Sinkronisasi chat langsung di dalam aplikasi
          (WA Business API, IG Messaging API, API marketplace) adalah Tahap L4 — dikerjakan belakangan.
        </p>
      </div>

      {/* ── Ringkasan ─────────────────────────────────────────────────── */}
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Stat label="Total percakapan" value={String(allLeads.length)} sub="satu lead = satu percakapan" />
        <Stat label="Perlu ditindaklanjuti" value={String(baru)} sub="lead tahap baru" />
        <Stat label="Sudah menang" value={String(menang)} sub="lead tahap menang" />
      </div>

      {/* ── Tab channel ───────────────────────────────────────────────── */}
      <div className="mb-4 flex flex-wrap gap-2" role="tablist" aria-label="Channel percakapan">
        {CHANNEL_TABS.map((ch) => (
          <Link
            key={ch}
            href={channelHref(ch)}
            role="tab"
            aria-selected={channel === ch}
            className={`rounded-xl px-4 py-2 text-sm font-semibold ring-1 ring-inset ${
              channel === ch ? "bg-blue-800 text-white ring-blue-800" : "bg-white text-slate-700 ring-slate-200 hover:bg-slate-50"
            }`}
          >
            {CHANNEL_LABEL[ch]} ({grouped[ch].length})
          </Link>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-5">
        {/* ── Daftar percakapan ─────────────────────────────────────── */}
        <Card className="lg:col-span-2">
          <CardHeader title={`Percakapan — ${CHANNEL_LABEL[channel]}`} sub={`${list.length} percakapan${channel === "lainnya" ? " dari sumber Walk-in, Pameran, Referral, dan lainnya" : ""}. Klik untuk melihat detail.`} />
          {list.length === 0 ? (
            <div className="p-5">
              <Empty text="Belum ada percakapan di channel ini." />
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {list.map((l) => (
                <li key={l.id}>
                  <Link
                    href={channelHref(channel, l.id)}
                    className={`block px-5 py-3 hover:bg-slate-50 ${selected?.id === l.id ? "bg-blue-50/60" : ""}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-bold text-slate-900">{l.name}</p>
                      <StatusBadge status={l.stage} />
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {l.notes ? l.notes : l.contactHandle ? `Akun: ${l.contactHandle}` : l.phone ? `WA: ${l.phone}` : "Belum ada catatan."}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-400">
                      <Money value={l.value} /> · {l.createdAt ? fmtDate(dateInJakarta(l.createdAt)) : "—"} · Sales: {salesAssignmentLabel(l, l.salesEmployeeId ? employeeById.get(l.salesEmployeeId)?.name : null)}
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {/* ── Panel detail ──────────────────────────────────────────── */}
        <Card className="lg:col-span-3">
          {selected ? (
            <>
              <CardHeader
                title={selected.name}
                sub={`${CHANNEL_LABEL[channelOfSource(selected.source)]} · ${selected.source} · lead ${selected.id}`}
                action={<StatusBadge status={selected.stage} />}
              />
              <DetailRow label="Sumber">{selected.source}</DetailRow>
              <DetailRow label="Tahap">{stageLabel(selected.stage)}</DetailRow>
              <DetailRow label="Perkiraan nilai">{rp(selected.value)}</DetailRow>
              <DetailRow label="Tanggal lead">{selected.createdAt ? fmtDate(dateInJakarta(selected.createdAt)) : "—"}</DetailRow>
              <DetailRow label="No. WA / Telepon">{selected.phone || "—"}</DetailRow>
              <DetailRow label="Nama akun / username">{selected.contactHandle || "—"}</DetailRow>
              <DetailRow label="Email">{selected.email || "—"}</DetailRow>
              <DetailRow label="Alamat">{selected.address || "—"}</DetailRow>
              <DetailRow label="Sales penanggung jawab">{salesAssignmentLabel(selected, selected.salesEmployeeId ? employeeById.get(selected.salesEmployeeId)?.name : null)}</DetailRow>
              <DetailRow label="Campaign">{selected.campaignId ? `${campaignById.get(selected.campaignId)?.name ?? selected.campaignId} (${selected.campaignId})` : "—"}</DetailRow>
              <DetailRow label="Direferensikan oleh">{selected.referredByCustomerId ? `${customerById.get(selected.referredByCustomerId)?.name ?? selected.referredByCustomerId} (${selected.referredByCustomerId})` : "—"}</DetailRow>
              <DetailRow label="Customer">{selected.customerId ? `${customerById.get(selected.customerId)?.name ?? selected.customerId} (${selected.customerId})` : "Belum jadi customer"}</DetailRow>

              {/* Tombol klik-kontak — hanya tautan, tanpa API */}
              <div className="border-b border-slate-100 px-5 py-3">
                <p className="mb-2 text-xs font-semibold text-slate-500">HUBUNGI LEAD</p>
                <div className="flex flex-wrap gap-1.5">
                  {contactButtons(selected).map((b) =>
                    b.href ? (
                      <a key={b.key} href={b.href} target="_blank" rel="noopener noreferrer" title={`${b.label}: ${b.text}`} className="rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200 hover:bg-emerald-100">
                        Buka {b.label}
                      </a>
                    ) : (
                      <span key={b.key} title={b.text} className="rounded-full bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-600 ring-1 ring-inset ring-slate-200">
                        {b.label}: {b.text}
                      </span>
                    ),
                  )}
                  {contactButtons(selected).length === 0 && <span className="text-xs text-slate-400">Belum ada jalur kontak.</span>}
                </div>
              </div>

              {/* Catatan tindak lanjut */}
              <div className="border-b border-slate-100 px-5 py-3">
                <p className="mb-1 text-xs font-semibold text-slate-500">CATATAN TINDAK LANJUT</p>
                <p className="text-sm leading-relaxed text-slate-900">{selected.notes || "Belum ada catatan."}</p>
                <p className="mt-1 text-xs leading-relaxed text-slate-500">
                  Jalur pemanasan: follow-up di channel asal ({CHANNEL_LABEL[channelOfSource(selected.source)]})
                  {selected.phone ? ", lalu kumpulkan nomor WA bila belum ada" : ", tujuannya mengumpulkan nomor WA — “boleh minta nomor WA-nya? saya kirim katalog + penawaran lewat WA”"}
                  .
                </p>
              </div>

              {/* Lengkapi data HANYA di halaman Data Customer (aturan
                  pemilik 2026-12-11) — panel ini tidak lagi punya form
                  Lengkapi kontak. */}
              <div className="px-5 py-3">
                <p className="text-xs leading-relaxed text-slate-500">
                  Lengkapi data lead ini di{" "}
                  <Link href="/marketing/customers" className="font-semibold text-blue-800 hover:underline">
                    Data Customer
                  </Link>{" "}
                  (setelah dijadikan customer).
                </p>
                <div className="mt-3">
                  <Link href={`/marketing/leads?q=${encodeURIComponent(selected.name)}`} className="text-sm font-semibold text-blue-800 hover:underline">
                    Lihat di Lead &amp; Pipeline →
                  </Link>
                </div>
              </div>
            </>
          ) : (
            <div className="p-5">
              <Empty text="Pilih percakapan di sebelah kiri untuk melihat detail." />
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
