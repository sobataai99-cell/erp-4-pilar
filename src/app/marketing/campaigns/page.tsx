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
  createCampaignV2, createMarketingActivity, setCampaignStatus, updateCampaignChannel,
} from "@/app/actions-live";
import { activityResult, campaignChannelReport } from "@/lib/marketing-report";
import { Card, CardHeader, PageHeader, Stat, TableWrap, Th, Td, Money, Empty, Field, inputCls, SubmitButton, NoDbNote, RowButton, Badge } from "@/components/ui";
import { CampaignChannelPicker, ActivityMultiChannelFields } from "./CampaignForms";
import { ResetForm } from "@/components/ResetForm";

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
export default async function CampaignsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  await connection();
  const params = await searchParams;
  const tab = TABS.some((t) => t.id === params.tab) ? params.tab! : "input";
  const [campaigns, channels, leads, activities, activityTypes, touches, audit, canEdit] = await Promise.all([
    loadCampaigns(), loadCampaignChannels(), loadLeads(), loadMarketingActivities(),
    loadActivityTypes(), loadLeadTouches(), loadAudit(), canManage("Campaign & Promosi"),
  ]);
  const isActive = (status: string) => !/dihentikan|selesai|nonaktif/i.test(status ?? "");
  const sortedCampaigns = [...campaigns].sort((a, b) => Number(isActive(b.status)) - Number(isActive(a.status)));
  const historyOf = (campaignId: string) =>
    audit
      .filter((a) => a.entity === campaignId || a.action.includes(campaignId))
      .sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""))
      .slice(0, 20);

  return (
    <div>
      <PageHeader title="Campaign & Promosi" />
      {!hasDb && <NoDbNote />}

      <div className="mb-3 flex flex-wrap gap-1.5" role="tablist" aria-label="Sub-menu Campaign & Promosi">
        {TABS.map((t) => (
          <Link
            key={t.id}
            href={`/marketing/campaigns?tab=${t.id}`}
            role="tab"
            aria-selected={tab === t.id}
            className={`rounded-lg px-3 py-1.5 text-sm font-bold ring-1 ring-inset ${
              tab === t.id ? "bg-blue-700 text-white ring-blue-800" : "bg-white text-slate-700 ring-slate-300 hover:bg-slate-50"
            }`}
          >
            {t.label}
          </Link>
        ))}
      </div>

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
          <div className="mb-3 grid grid-cols-2 gap-2 lg:grid-cols-5">
            <Stat label="Campaign" value={String(campaigns.length)} variant="orange" />
            <Stat label="Aktif" value={String(campaigns.filter((c) => isActive(c.status)).length)} variant="green" />
            <Stat label="Dihentikan" value={String(campaigns.filter((c) => !isActive(c.status)).length)} variant="red" />
            <Stat label="Lead dari campaign" value={String(leads.filter((l) => l.campaignId && l.verificationStatus !== "perlu_verifikasi").length)} variant="blue" />
            <Stat label="Biaya terpakai" value={rp(activities.filter((a) => a.campaignId).reduce((s, a) => s + a.cost, 0) + channels.reduce((s, c) => s + c.spent, 0))} variant="purple" />
          </div>

          {sortedCampaigns.length === 0 && <Card><Empty text="Belum ada campaign." /></Card>}
          {sortedCampaigns.map((campaign) => {
            const { rows, total } = campaignChannelReport(campaign, channels, leads, activities);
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
                <TableWrap>
                  <table className="w-full min-w-[900px] border-collapse">
                    <thead><tr className="border-b border-slate-200 bg-slate-100">
                      <Th>Channel</Th><Th>Aktivitas</Th><Th>Anggaran rencana</Th><Th>Biaya terpakai (aktivitas)</Th><Th>Sisa</Th>
                      <Th>Target lead rencana vs Masuk</Th><Th>Lead masuk</Th><Th>Menang + omzet</Th><Th>Biaya per lead</Th>
                    </tr></thead>
                    <tbody>
                      {rows.map((r) => (
                        <tr key={r.channel} className="border-b border-slate-100 last:border-0">
                          <Td className="font-semibold text-slate-900">{r.channel}{!r.active ? " (dihentikan)" : ""}{!r.recorded ? <span className="block text-xs font-normal text-amber-700">jalan tanpa rencana</span> : null}</Td>
                          <Td className="text-xs">{r.activity || "—"}</Td>
                          <Td><Money value={r.budget} /></Td>
                          <Td><Money value={r.spent} />{r.spentLegacy > 0 ? <span className="block text-xs text-slate-500">termasuk biaya tercatat sebelumnya <Money value={r.spentLegacy} /></span> : null}</Td>
                          <Td><Money value={r.remaining} /></Td>
                          <Td>{r.targetLead} vs {r.leadsIn} ({pct(r.leadsIn, r.targetLead)}){r.targetLead > r.leadsIn ? <span className="block text-xs text-slate-500">kurang {r.targetLead - r.leadsIn}</span> : null}</Td>
                          <Td>{r.leadsIn}<span className="block text-xs text-slate-500">New {r.leadsNew} · Eksisting {r.leadsExisting}</span></Td>
                          <Td>{r.won} · <Money value={r.wonValue} /></Td>
                          <Td>{r.costPerLead === null ? "—" : <><Money value={r.costPerLead} /><span className="block text-xs text-slate-500">{r.spent.toLocaleString("id-ID")} ÷ {r.leadsIn} lead</span></>}</Td>
                        </tr>
                      ))}
                      <tr className="bg-slate-100 font-semibold">
                        <Td>Total campaign</Td><Td>—</Td><Td><Money value={total.budget} /></Td><Td><Money value={total.spent} /></Td><Td><Money value={total.remaining} /></Td>
                        <Td>{total.targetLead} vs {total.leadsIn} ({pct(total.leadsIn, total.targetLead)})</Td>
                        <Td>{total.leadsIn}</Td><Td>{total.won} · <Money value={total.wonValue} /></Td>
                        <Td>{total.costPerLead === null ? "—" : <Money value={total.costPerLead} />}</Td>
                      </tr>
                    </tbody>
                  </table>
                </TableWrap>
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
          <div className="mb-3 grid grid-cols-2 gap-2 lg:grid-cols-5">
            <Stat label="Total aktivitas" value={String(activities.length)} variant="purple" />
            <Stat label="Total biaya" value={String(activities.reduce((s, a) => s + a.cost, 0).toLocaleString("id-ID"))} variant="orange" />
            <Stat label="Organik" value={String(activities.filter((a) => a.cost === 0).length)} variant="green" />
            <Stat label="Berbayar" value={String(activities.filter((a) => a.cost > 0).length)} variant="red" />
            <Stat
              label="Lead dari aktivitas"
              value={String(leads.filter((l) => l.activityId && l.verificationStatus !== "perlu_verifikasi").length)}
              sub={`New ${leads.filter((l) => l.activityId && l.category !== "eksisting").length} · Eksisting ${leads.filter((l) => l.activityId && l.category === "eksisting").length}`}
              variant="blue"
            />
          </div>
          <Card>
            <CardHeader title="Dashboard Aktivitas Marketing" sub="Hasil terbaca dari lead yang menempel aktivitas ini." />
            <TableWrap>
              <table className="w-full min-w-[860px] border-collapse">
                <thead><tr className="border-b border-slate-200 bg-slate-100">
                  <Th>Aktivitas</Th><Th>Kategori Tujuan</Th><Th>Channel / Jenis</Th><Th>Biaya</Th><Th>Lead New</Th><Th>Lead Eksisting</Th><Th>Menang</Th><Th>Biaya per lead</Th>
                </tr></thead>
                <tbody>
                  {[...activities].sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? "")).map((a) => {
                    const r = activityResult(a, leads, touches);
                    return (
                      <tr key={a.id} className="border-b border-slate-100 last:border-0">
                        <Td className="font-semibold text-slate-900">{a.name}<span className="block text-xs font-normal text-slate-400">{a.id}{a.campaignId ? ` · ${a.campaignId}` : ""}{a.createdAt ? ` · ${fmtDate(a.createdAt.slice(0, 10))}` : ""}</span></Td>
                        <Td className="text-xs">{a.category}</Td>
                        <Td className="text-xs">{(a.channels ?? []).map((c) => <span key={c.channel} className="block">{c.channel}: {c.types.join(", ") || "—"} · <Money value={c.cost} /></span>)}</Td>
                        <Td><Money value={a.cost} /> <Badge tone={a.cost === 0 ? "emerald" : "amber"}>{a.cost === 0 ? "Organik" : "Berbayar"}</Badge></Td>
                        <Td>{r.leadsNew}</Td><Td>{r.leadsExisting}</Td>
                        <Td>{r.won} · <Money value={r.wonValue} /></Td>
                        <Td>{r.costPerLead === null ? "—" : <Money value={r.costPerLead} />}</Td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {activities.length === 0 && <Empty text="Belum ada aktivitas marketing tercatat." />}
            </TableWrap>
          </Card>
        </>
      )}
    </div>
  );
}
