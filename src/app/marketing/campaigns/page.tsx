import { Fragment } from "react";
import { connection } from "next/server";
import Link from "next/link";
import {
  loadActivityTypes, loadAudit, loadCampaignChannels, loadCampaigns, loadLeadTouches, loadLeads,
  loadMarketingActivities, fmtDate, rp,
} from "@/lib/data";
import { hasDb } from "@/db";
import { canManage } from "@/lib/rbac";
import { ACTIVITY_CATEGORIES, CAMPAIGN_TYPES, CHANNELS } from "@/lib/catalog";
import {
  createCampaignV2, createMarketingActivity, saveActivityAwareness, setCampaignStatus, updateCampaignChannel, updateMarketingActivity,
} from "@/app/actions-live";
import { loadActivityAwareness, loadActivityAwarenessLogs } from "@/lib/awareness";
import { activityHierarchicalReport, campaignChannelReport, campaignPrimaryTarget } from "@/lib/marketing-report";
import { ActivityCardList } from "./ActivityCardList";
import { Card, CardHeader, PageHeader, Stat, Empty, Field, inputCls, SubmitButton, NoDbNote, RowButton, Badge, stickyTopCls, filterBarCls, stickyStatsCls } from "@/components/ui";
import { CampaignChannelPicker, ActivityMultiChannelFields } from "./CampaignForms";
import { ResetForm } from "@/components/ResetForm";
import { parseTimeFilter, leadInTimeFilter } from "@/components/TimeFilterFields";
import { TimeFilterPanel } from "@/components/TimeFilterPanel";
import { AutoSearchInput, AutoSelect } from "@/components/AutoFilter";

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

function pct(part: number, whole: number): string {
  return whole > 0 ? `${Math.round((part / whole) * 100)}%` : "—";
}

/** Label views menyesuaikan cara main channel-nya, bahasa awam. */
const VIEWS_LABEL: Record<string, string> = {
  WhatsApp: "Dilihat (views Status WA)",
  Instagram: "Ditonton (Reels/Stories)",
  Facebook: "Ditonton / dilihat",
  TikTok: "Ditonton",
  Shopee: "Dilihat (produk/live)",
  Tokopedia: "Dilihat (produk/live)",
  "Google Maps": "Dilihat di peta",
  "Offline/Toko": "Pengunjung / terjangkau",
  Pameran: "Pengunjung booth",
  "Walk-in": "Pengunjung",
  Referral: "Terjangkau",
  Lainnya: "Ditonton / dilihat",
};

function pctText(value: number | null): string {
  if (value === null) return "—";
  return `${value.toLocaleString("id-ID", { maximumFractionDigits: 2 })}%`;
}

const TABS = [
  { id: "input", label: "Input" },
  { id: "dashboard", label: "Dashboard Campaign" },
  { id: "aktivitas", label: "Aktivitas Marketing" },
] as const;

/**
 * Campaign & Promosi bersub-menu atas (revisi pratinjau Amir 2026-12-17):
 * Input · Dashboard Campaign · Aktivitas Marketing. Dashboard evaluasi
 * compact, warna tegas. KPI Marketing vs Sales dan card Target Lead
 * Marketing disembunyikan/dihapus sementara; Master Jenis Aktivitas
 * pindah ke Pengaturan paling bawah.
 */
export default async function CampaignsPage({ searchParams }: { searchParams: Promise<{ tab?: string; waktu?: string; periode?: string; q?: string; status?: string; kategori?: string }> }) {
  await connection();
  const params = await searchParams;
  const tab = TABS.some((t) => t.id === params.tab) ? params.tab! : "input";
  const [campaigns, channels, leads, activities, activityTypes, touches, awarenessRows, awarenessLogs, audit, canEdit] = await Promise.all([
    loadCampaigns(), loadCampaignChannels(), loadLeads(), loadMarketingActivities(),
    loadActivityTypes(), loadLeadTouches(), loadActivityAwareness(), loadActivityAwarenessLogs(), loadAudit(), canManage("Campaign & Promosi"),
  ]);
  const isActive = (status: string) => !/dihentikan|selesai|nonaktif/i.test(status ?? "");
  const sortedCampaigns = [...campaigns].sort((a, b) => Number(isActive(b.status)) - Number(isActive(a.status)));
  // Filter tampilan otomatis compact (gaya Amir, sama seperti pipeline):
  // panel waktu Semua waktu / bulan-tahun + cari + dropdown langsung
  // jalan tanpa tombol Filter. Dashboard menyaring tanggal mulai
  // campaign, Aktivitas menyaring tanggal aktivitas dibuat; logic
  // evaluasi tidak diubah, statistik mengikuti yang tampil.
  const timeFilter = parseTimeFilter(params);
  const q = (params.q ?? "").trim();
  const qLower = q.toLowerCase();
  const statusFilter = ["aktif", "dihentikan"].includes(params.status ?? "") ? params.status! : "semua";
  const kategoriFilter = (ACTIVITY_CATEGORIES as readonly string[]).includes(params.kategori ?? "") ? params.kategori! : "semua";
  const shownCampaigns = sortedCampaigns.filter((c) => {
    if (!leadInTimeFilter(c.startDate, timeFilter)) return false;
    if (qLower && !`${c.name} ${c.id}`.toLowerCase().includes(qLower)) return false;
    if (statusFilter === "aktif" && !isActive(c.status)) return false;
    if (statusFilter === "dihentikan" && isActive(c.status)) return false;
    return true;
  });
  const shownCampaignIds = new Set(shownCampaigns.map((c) => c.id));
  const shownActivities = activities.filter((a) => {
    if (!leadInTimeFilter(a.createdAt, timeFilter)) return false;
    if (qLower && !`${a.name} ${a.id}`.toLowerCase().includes(qLower)) return false;
    if (kategoriFilter !== "semua" && a.category !== kategoriFilter) return false;
    return true;
  });
  const activityReports = tab === "aktivitas"
    ? [...shownActivities]
        .sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""))
        .map((a) => activityHierarchicalReport(a, leads, awarenessRows, awarenessLogs))
    : [];
  const activityTotalViews = activityReports.reduce((sum, r) => sum + r.totalViews, 0);
  const activityTotalLeads = activityReports.reduce((sum, r) => sum + r.totalLeads, 0);
  const activityConvPct = activityTotalViews > 0 ? `${((activityTotalLeads / activityTotalViews) * 100).toFixed(2)}%` : "—";
  const tabHref = (id: string) => {
    const qs = new URLSearchParams();
    qs.set("tab", id);
    if (q) qs.set("q", q);
    if (timeFilter.waktu === "periode") { qs.set("waktu", "periode"); qs.set("periode", timeFilter.periode); }
    return `/marketing/campaigns?${qs.toString()}`;
  };
  const historyOf = (campaignId: string) =>
    audit
      .filter((a) => a.entity === campaignId || a.action.includes(campaignId))
      .sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""))
      .slice(0, 20);

  return (
    <div>
      <div className={stickyTopCls}>
      <PageHeader title="Campaign & Promosi" />
      <div className="mb-2 flex flex-wrap gap-1.5" role="tablist" aria-label="Sub-menu Campaign & Promosi">
        {TABS.map((t) => (
          <Link
            key={t.id}
            href={tabHref(t.id)}
            role="tab"
            aria-selected={tab === t.id}
            className={`rounded-lg px-2.5 py-1 text-xs font-bold ring-1 ring-inset sm:px-3 sm:py-1.5 sm:text-sm ${
              tab === t.id ? "bg-blue-700 text-white ring-blue-800" : "bg-white text-slate-700 ring-slate-300 hover:bg-slate-50"
            }`}
          >
            {t.label}
          </Link>
        ))}
      </div>
      {tab === "dashboard" && (<>
          <form method="get" className={filterBarCls}>
            <input type="hidden" name="tab" value="dashboard" />
            <Field label="Cari">
              <AutoSearchInput name="q" defaultValue={q} className={inputCls} placeholder="Nama campaign" />
            </Field>
            <TimeFilterPanel filter={timeFilter} />
            <Field label="Status">
              <AutoSelect name="status" defaultValue={statusFilter} className={inputCls}>
                <option value="semua">Semua status</option>
                <option value="aktif">Aktif</option>
                <option value="dihentikan">Dihentikan</option>
              </AutoSelect>
            </Field>
            <div className="flex gap-2">
              <a href="/marketing/campaigns?tab=dashboard" className="rounded-xl bg-white px-4 py-2 text-sm font-semibold text-slate-700 ring-1 ring-inset ring-slate-200 hover:bg-slate-50">Reset</a>
            </div>
          </form>
          <div className={`${stickyStatsCls} lg:grid-cols-5`}>
            <Stat label="Campaign" value={String(shownCampaigns.length)} variant="orange" />
            <Stat label="Aktif" value={String(shownCampaigns.filter((c) => isActive(c.status)).length)} variant="green" />
            <Stat label="Dihentikan" value={String(shownCampaigns.filter((c) => !isActive(c.status)).length)} variant="red" />
            <Stat label="Lead dari campaign" value={String(leads.filter((l) => l.campaignId && shownCampaignIds.has(l.campaignId) && l.verificationStatus !== "perlu_verifikasi").length)} variant="blue" />
            <Stat label="Biaya terpakai" value={rp(activities.filter((a) => a.campaignId && shownCampaignIds.has(a.campaignId)).reduce((s, a) => s + a.cost, 0) + channels.filter((c) => shownCampaignIds.has(c.campaignId)).reduce((s, c) => s + c.spent, 0))} variant="purple" />
          </div>

      </>)}
      {tab === "aktivitas" && (<>
          <form method="get" className={filterBarCls}>
            <input type="hidden" name="tab" value="aktivitas" />
            <Field label="Cari">
              <AutoSearchInput name="q" defaultValue={q} className={inputCls} placeholder="Nama aktivitas" />
            </Field>
            <TimeFilterPanel filter={timeFilter} />
            <Field label="Kategori Tujuan">
              <AutoSelect name="kategori" defaultValue={kategoriFilter} className={inputCls}>
                <option value="semua">Semua kategori</option>
                {ACTIVITY_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </AutoSelect>
            </Field>
            <div className="flex gap-2">
              <a href="/marketing/campaigns?tab=aktivitas" className="rounded-xl bg-white px-4 py-2 text-sm font-semibold text-slate-700 ring-1 ring-inset ring-slate-200 hover:bg-slate-50">Reset</a>
            </div>
          </form>
          <div className={`${stickyStatsCls} lg:grid-cols-5`}>
            <Stat label="Total aktivitas" value={String(shownActivities.length)} sub={`organik ${shownActivities.filter((a) => a.cost === 0).length} · berbayar ${shownActivities.filter((a) => a.cost > 0).length}`} variant="purple" />
            <Stat label="Total ditonton / views" value={activityTotalViews.toLocaleString("id-ID")} sub="jalur awareness per sub-kegiatan" variant="cyan" />
            <Stat label="Total biaya" value={String(activityReports.reduce((s, r) => s + r.totalCost, 0).toLocaleString("id-ID"))} variant="orange" />
            <Stat
              label="Lead dari aktivitas"
              value={String(activityTotalLeads)}
              sub={`New ${activityReports.reduce((s, r) => s + r.totalLeadsNew, 0)} · Eksisting ${activityReports.reduce((s, r) => s + r.totalLeadsExisting, 0)}`}
              variant="blue"
            />
            <Stat label="Konversi views → lead" value={activityConvPct} sub="lead aktivitas ÷ views" variant="green" />
          </div>
      </>)}
      </div>
      {!hasDb && <NoDbNote />}
      {tab === "input" && (
        <>
          {canEdit ? (
            <>
              <Card className="mb-3">
                <CardHeader title="Input Campaign dan Promosi" />
                <ResetForm action={createCampaignV2} className="grid gap-2.5 p-3 sm:grid-cols-2 lg:grid-cols-4">
                  <Field label="Nama Campaign *"><input name="name" required className={inputCls} placeholder="Mis. Promo Meja Jati" /></Field>
                  <Field label="Jenis Campaign *">
                    <select name="campaignType" required defaultValue="" className={inputCls}>
                      <option value="" disabled hidden>Pilih jenis campaign…</option>
                      {CAMPAIGN_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                    </select>
                  </Field>
                  <Field label="Target Omzet (Rp)"><input name="targetOmzet" type="number" min="0" className={inputCls} placeholder="0" /></Field>
                  <Field label="Tanggal Mulai"><input name="startDate" type="date" className={inputCls} /></Field>
                  <Field label="Tanggal Selesai"><input name="endDate" type="date" className={inputCls} /></Field>
                  <div className="sm:col-span-2 lg:col-span-4">
                    <CampaignChannelPicker channels={CHANNELS} />
                  </div>
                  <div className="sm:col-span-2 lg:col-span-4"><SubmitButton label="Simpan campaign" /></div>
                </ResetForm>
              </Card>

              <Card className="mb-3">
                <CardHeader title="Input Aktivitas Marketing" sub="Biaya 0 = organik, terisi = berbayar." />
                <ResetForm action={createMarketingActivity} className="grid gap-2.5 p-3 sm:grid-cols-2 lg:grid-cols-4">
                  <Field label="Nama Aktivitas *"><input name="name" required className={inputCls} placeholder="Mis. Status WA promo meja" /></Field>
                  <Field label="Kategori Tujuan *">
                    <select name="category" required defaultValue="" className={inputCls}>
                      <option value="" disabled hidden>Pilih kategori…</option>
                      {ACTIVITY_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </Field>
                  <Field label="Campaign">
                    <select name="campaignId" defaultValue="" className={inputCls}>
                      <option value="">Tanpa campaign</option>
                      {campaigns.filter((c) => isActive(c.status)).map((c) => <option key={c.id} value={c.id}>{c.name} ({c.id})</option>)}
                    </select>
                  </Field>
                  <ActivityMultiChannelFields channels={CHANNELS} activityTypes={activityTypes.filter((t) => t.active).map((t) => ({ channel: t.channel, name: t.name }))} />
                  <Field label="Catatan"><input name="notes" className={inputCls} /></Field>
                  <div className="flex items-end"><SubmitButton label="Simpan aktivitas" /></div>
                </ResetForm>
              </Card>
            </>
          ) : (
            <Card><Empty text="Anda tidak punya akses menginput campaign/aktivitas." /></Card>
          )}
        </>
      )}

      {tab === "dashboard" && (
        <>
          {shownCampaigns.length === 0 && <Card><Empty text={campaigns.length === 0 ? "Belum ada campaign." : "Tidak ada campaign pada filter ini."} /></Card>}
          {shownCampaigns.map((campaign) => {
            const { rows, total } = campaignChannelReport(campaign, channels, leads, activities, awarenessRows);
            const active = isActive(campaign.status);
            const history = historyOf(campaign.id);
            return (
              <Card key={campaign.id} className={`mb-3 border-2 ${active ? "!border-emerald-600" : "!border-rose-800"}`}>
                <CardHeader
                  title={`${campaign.name} — ${active ? "Aktif" : "Dihentikan"}`}
                  sub={`${campaign.id}${campaign.campaignType ? ` · ${campaign.campaignType}` : ""} · ${campaign.startDate || "—"} s/d ${campaign.endDate || "—"}`}
                  action={
                    canEdit ? (
                      <form action={setCampaignStatus}>
                        <input type="hidden" name="campaignId" value={campaign.id} />
                        <input type="hidden" name="status" value={active ? "Dihentikan" : "Aktif"} />
                        <button type="submit" className="rounded-lg bg-white px-2.5 py-1 text-xs font-bold text-slate-800 hover:bg-slate-100">
                          {active ? "Hentikan campaign" : "Aktifkan lagi"}
                        </button>
                      </form>
                    ) : undefined
                  }
                />
                <div className="grid grid-cols-2 gap-2 p-3 sm:grid-cols-5">
                  <Stat label="Target omzet" value={String(campaign.targetOmzet.toLocaleString("id-ID"))} variant="blue" />
                  <Stat label="Anggaran" value={String(total.budget.toLocaleString("id-ID"))} variant="purple" />
                  <Stat label="Biaya terpakai" value={String(total.spent.toLocaleString("id-ID"))} variant="orange" />
                  <Stat label="Lead masuk" value={`${total.leadsIn} (${pct(total.leadsIn, total.targetLead)})`} sub={`target ${total.targetLead} · New ${total.leadsNew} · Eksisting ${total.leadsExisting}`} variant="cyan" />
                  <Stat label="Menang + omzet" value={`${total.won} · ${total.wonValue.toLocaleString("id-ID")}`} sub={total.costPerLead === null ? "biaya per lead —" : `biaya per lead ${total.costPerLead.toLocaleString("id-ID")}`} variant="green" />
                </div>
                <div className="flex flex-wrap items-center gap-2 px-3 pb-2 text-xs text-slate-700">
                  <Badge tone={total.rating === "SEHAT" ? "emerald" : total.rating === "BOROS" ? "rose" : "amber"}>{total.rating}</Badge>
                  <span>Penentu capaian ({campaign.campaignType || "Lainnya"}): <b>{campaignPrimaryTarget(campaign.campaignType ?? "")}</b></span>
                  <span className="text-slate-500">target lead {total.leadsIn}/{total.targetLead} · target omzet {rp(total.wonValue)}/{rp(campaign.targetOmzet)}{total.roas !== null ? ` · ROAS ${total.roas.toLocaleString("id-ID")}×` : ""}</span>
                </div>
                <div className="px-3 pb-3">
                  {rows.length === 0 ? (
                    <Empty text="Belum ada channel pada campaign ini." />
                  ) : (
                    <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                      {rows.map((r) => {
                        const channelActs = activities
                          .filter((a) => a.campaignId === campaign.id)
                          .map((a) => activityHierarchicalReport(a, leads, awarenessRows, awarenessLogs))
                          .filter((rep) => rep.channels.some((c) => c.channel === r.channel));

                        return (
                          <div key={r.channel} className="flex flex-col rounded-xl border border-slate-300 bg-white shadow-xs">
                            <div className="flex flex-wrap items-center justify-between gap-2 rounded-t-xl border-b border-slate-200 bg-slate-100/90 px-3 py-2">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-sm font-bold text-blue-900">{r.channel}</span>
                                <Badge tone={r.rating === "SEHAT" ? "emerald" : r.rating === "BOROS" ? "rose" : "amber"}>{r.rating}</Badge>
                                {!r.active && <Badge tone="rose">Dihentikan</Badge>}
                                {!r.recorded && <Badge tone="amber">Jalan tanpa rencana</Badge>}
                              </div>
                              <span className="text-xs font-semibold text-slate-700" title={`Dasar penilaian: ${r.ratingBasis}`}>
                                {r.targetLead} target · {r.leadsIn} masuk ({pct(r.leadsIn, r.targetLead)})
                              </span>
                            </div>

                            <div className="grid grid-cols-2 gap-2 border-b border-slate-100 p-3 text-xs sm:grid-cols-3">
                              <div>
                                <span className="text-[11px] text-slate-500">Anggaran Rencana</span>
                                <p className="font-bold text-slate-900">{rp(r.budget)}</p>
                              </div>
                              <div>
                                <span className="text-[11px] text-slate-500">Biaya Terpakai</span>
                                <p className="font-bold text-slate-900">{rp(r.spent)}</p>
                                {r.spentLegacy > 0 && (
                                  <p className="text-[11px] text-slate-500">incl. legacy {rp(r.spentLegacy)}</p>
                                )}
                              </div>
                              <div>
                                <span className="text-[11px] text-slate-500">Sisa Anggaran</span>
                                <p className={`font-bold ${r.remaining < 0 ? "text-rose-700" : "text-emerald-700"}`}>
                                  {rp(r.remaining)}
                                </p>
                              </div>
                              <div>
                                <span className="text-[11px] text-slate-500">Lead Masuk</span>
                                <p className="font-bold text-slate-900">{r.leadsIn} lead</p>
                                <p className="text-[11px]">
                                  <span className="font-semibold text-blue-700">New {r.leadsNew}</span>
                                  {" · "}
                                  <span className="font-semibold text-emerald-700">Eks {r.leadsExisting}</span>
                                </p>
                              </div>
                              <div>
                                <span className="text-[11px] text-slate-500">Menang + Omzet</span>
                                <p className="font-bold text-slate-900">{r.won} · {rp(r.wonValue)}</p>
                                <p className="text-[11px]">
                                  <span className="font-semibold text-blue-700">New {r.wonNew} · {rp(r.wonValueNew)}</span>
                                  {" · "}
                                  <span className="font-semibold text-emerald-700">Eks {r.wonExisting} · {rp(r.wonValueExisting)}</span>
                                </p>
                              </div>
                              <div>
                                <span className="text-[11px] text-slate-500">Biaya / Lead</span>
                                <p className="font-bold text-slate-900">
                                  {r.costPerLead === null ? "—" : rp(r.costPerLead)}
                                </p>
                              </div>
                              <div>
                                <span className="text-[11px] text-slate-500">Ditonton / Views</span>
                                <p className="font-bold text-slate-900">{r.views.toLocaleString("id-ID")}</p>
                                <p className="text-[11px] text-slate-500">Jangkauan {r.reach.toLocaleString("id-ID")} · Interaksi {r.interactions.toLocaleString("id-ID")} · Klik {r.clicks.toLocaleString("id-ID")}</p>
                              </div>
                              <div>
                                <span className="text-[11px] text-slate-500">Konversi Views → Lead</span>
                                <p className="font-bold text-slate-900">{pctText(r.conversionPct)}</p>
                                <p className="text-[11px] text-slate-500">biaya/1.000 views {r.costPer1kViews === null ? "—" : rp(r.costPer1kViews)}</p>
                              </div>
                              <div>
                                <span className="text-[11px] text-slate-500">ROAS</span>
                                <p className="font-bold text-slate-900">{r.roas === null ? "—" : `${r.roas.toLocaleString("id-ID")}×`}</p>
                                <p className="text-[11px] text-slate-500">dasar: {r.ratingBasis}</p>
                              </div>
                            </div>

                            {/* Card Sub-Aktivitas & Sub-Kegiatan di bawah Channel Campaign */}
                            {channelActs.length > 0 ? (
                              <div className="space-y-2 bg-slate-50/60 p-2.5">
                                {channelActs.map((rep) => {
                                  const chRep = rep.channels.find((c) => c.channel === r.channel)!;
                                  return (
                                    <div key={rep.activity.id} className="rounded-lg border border-slate-200 bg-white p-2">
                                      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1">
                                        <span className="text-xs font-bold text-slate-900">
                                          {rep.activity.name} <span className="font-normal text-slate-400">({rep.activity.id})</span>
                                        </span>
                                        <span className="text-[11px] font-semibold text-slate-600">
                                          {chRep.views.toLocaleString("id-ID")} views · {chRep.leadsTotal} lead · {rp(chRep.cost)}
                                        </span>
                                      </div>
                                      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                                        {chRep.subActivities.map((sub) => (
                                          <div key={sub.subActivity} className="rounded-md border border-slate-200 bg-slate-50/70 px-2 py-1.5 text-[11px]">
                                            <div className="flex items-center justify-between font-semibold text-slate-800">
                                              <span>{sub.subActivity}</span>
                                              <span>{sub.views.toLocaleString("id-ID")} views</span>
                                            </div>
                                            <div className="mt-0.5 flex items-center justify-between text-slate-600">
                                              <span>
                                                <span className="font-semibold text-blue-700">New {sub.leadsNew}</span>
                                                {" · "}
                                                <span className="font-semibold text-emerald-700">Eks {sub.leadsExisting}</span>
                                              </span>
                                              <span>Menang {sub.won} ({rp(sub.wonValue)})</span>
                                            </div>
                                          </div>
                                        ))}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            ) : (
                              <p className="px-3 py-2 text-[11px] text-slate-500">
                                {r.activity ? `Rencana: ${r.activity}` : "Belum ada aktivitas marketing yang menempel channel ini."}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
                <details className="px-3 py-2">
                  <summary className="cursor-pointer text-xs font-bold text-blue-800">History campaign ({history.length})</summary>
                  {history.length === 0 ? (
                    <p className="py-2 text-xs text-slate-500">Belum ada catatan history.</p>
                  ) : (
                    <ul className="space-y-1 py-2 text-xs text-slate-600">
                      {history.map((h) => (
                        <li key={h.id}>
                          <span className="font-semibold text-slate-800">{h.action}</span> — {h.note}
                          <span className="text-slate-400"> · {h.actor}{h.createdAt ? ` · ${fmtDate(h.createdAt.slice(0, 10))}` : ""}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </details>
                {canEdit && (
                  <details className="px-3 pb-3">
                    <summary className="cursor-pointer text-xs font-bold text-blue-800">Ubah / tambah perencanaan channel campaign ini</summary>
                    <div className="mt-2 grid gap-2 lg:grid-cols-2">
                      {CHANNELS.map((channel) => {
                        const rec = channels.find((c) => c.campaignId === campaign.id && c.channel === channel);
                        return (
                          <form key={channel} action={updateCampaignChannel} className="rounded-xl border border-slate-300 p-2.5">
                            <input type="hidden" name="campaignId" value={campaign.id} />
                            <input type="hidden" name="channel" value={channel} />
                            <p className="mb-1.5 text-xs font-bold text-slate-900">{channel}{rec && !rec.active ? " — dihentikan" : ""}</p>
                            <div className="grid gap-1.5 sm:grid-cols-2">
                              <input name="activity" defaultValue={rec?.activity ?? ""} className={inputCls} placeholder={ACTIVITY_PLACEHOLDER[channel]} aria-label={`Aktivitas ${channel}`} />
                              <input name="budget" type="number" min="0" defaultValue={rec?.budget ?? 0} className={inputCls} aria-label={`Anggaran rencana ${channel}`} />
                              <input name="targetLead" type="number" min="0" defaultValue={rec?.targetLead ?? 0} className={inputCls} aria-label={`Target lead rencana ${channel}`} />
                            </div>
                            <div className="mt-1.5 flex items-center gap-3">
                              <label className="flex items-center gap-1.5 text-xs text-slate-600">
                                <input type="checkbox" name="active" value="1" defaultChecked={rec?.active ?? true} className="h-3.5 w-3.5" /> Channel aktif
                              </label>
                              <RowButton label={rec ? "Simpan perencanaan" : "Tambah perencanaan"} />
                            </div>
                          </form>
                        );
                      })}
                    </div>
                  </details>
                )}
              </Card>
            );
          })}
        </>
      )}

      {tab === "aktivitas" && (
        <>
          <ActivityCardList
            reports={activityReports}
            canEdit={canEdit}
            channels={CHANNELS}
            categories={ACTIVITY_CATEGORIES}
            activityTypes={activityTypes.filter((t) => t.active).map((t) => ({ channel: t.channel, name: t.name }))}
            onSaveAwareness={saveActivityAwareness}
            onUpdateActivity={updateMarketingActivity}
          />
        </>
      )}
    </div>
  );
}
