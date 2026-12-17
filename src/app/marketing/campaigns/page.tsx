import { connection } from "next/server";
import {
  loadActivityTypes, loadCampaignChannels, loadCampaigns, loadLeadTouches, loadLeads,
  loadMarketingActivities, loadMarketingLeadTargets, todayStr,
} from "@/lib/data";
import { hasDb } from "@/db";
import { canManage } from "@/lib/rbac";
import { ACTIVITY_CATEGORIES, CHANNELS } from "@/lib/catalog";
import {
  createCampaignV2, createMarketingActivity, saveActivityType, saveMarketingLeadTarget, updateCampaignChannel,
} from "@/app/actions-live";
import { activityResult, campaignChannelReport, countedLeads, marketingSalesKpi } from "@/lib/marketing-report";
import { Card, CardHeader, PageHeader, Stat, TableWrap, Th, Td, Money, Empty, Field, inputCls, SubmitButton, NoDbNote, RowButton } from "@/components/ui";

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

export default async function CampaignsPage() {
  await connection();
  const [campaigns, channels, leads, activities, activityTypes, touches, leadTargets, canEdit] = await Promise.all([
    loadCampaigns(), loadCampaignChannels(), loadLeads(), loadMarketingActivities(),
    loadActivityTypes(), loadLeadTouches(), loadMarketingLeadTargets(), canManage("Campaign & Promosi"),
  ]);
  const period = todayStr().slice(0, 7);
  const target = leadTargets.find((t) => t.period === period) ?? { targetNew: 0, targetExisting: 0 };
  const counted = countedLeads(leads).filter((l) => l.opportunitySource === "program_marketing" && l.createdAt.slice(0, 7) === period);
  const realNew = counted.filter((l) => l.category !== "eksisting").length;
  const realEks = counted.filter((l) => l.category === "eksisting").length;
  const kpi = marketingSalesKpi(leads, channels, activities);

  return (
    <div>
      <PageHeader title="Campaign & Promosi" sub="Campaign, aktivitas marketing, dan rapot per channel." />
      {!hasDb && <NoDbNote />}

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={`Target Lead New (${period})`} value={`${realNew}/${target.targetNew}`} sub={`capaian ${pct(realNew, target.targetNew)}`} />
        <Stat label={`Target Lead Eksisting (${period})`} value={`${realEks}/${target.targetExisting}`} sub={`capaian ${pct(realEks, target.targetExisting)}`} />
        <Stat label="KPI Marketing — lead program" value={String(kpi.marketing.leadNew + kpi.marketing.leadExisting)} sub={`New ${kpi.marketing.leadNew} · Eksisting ${kpi.marketing.leadExisting}`} />
        <Stat label="KPI Sales — closing" value={String(kpi.sales.won)} sub={`tingkat closing ${kpi.sales.closingRate}%`} />
      </div>

      {canEdit && (
        <Card className="mb-4">
          <CardHeader title="Input Campaign dan Promosi" sub="Pilih channel yang digunakan, lalu isi anggaran dan target lead tiap channel." />
          <form action={createCampaignV2} className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Nama Campaign *"><input name="name" required className={inputCls} placeholder="Mis. Promo Meja Jati" /></Field>
            <Field label="Target Omzet (Rp)"><input name="targetOmzet" type="number" min="0" className={inputCls} placeholder="0" /></Field>
            <Field label="Tanggal Mulai"><input name="startDate" type="date" className={inputCls} /></Field>
            <Field label="Tanggal Selesai"><input name="endDate" type="date" className={inputCls} /></Field>
            <div className="sm:col-span-2 lg:col-span-4">
              <p className="mb-2 text-sm font-semibold text-slate-700">Channel yang Digunakan *</p>
              <div className="grid gap-3 lg:grid-cols-2">
                {CHANNELS.map((channel) => (
                  <div key={channel} className="rounded-2xl border border-slate-200 p-3">
                    <label className="flex items-center gap-2 text-sm font-bold text-slate-900">
                      <input type="checkbox" name={`use_${channel}`} value="1" className="h-4 w-4" /> {channel}
                    </label>
                    <div className="mt-2 grid gap-2 sm:grid-cols-2">
                      <input name={`activity_${channel}`} className={inputCls} placeholder={ACTIVITY_PLACEHOLDER[channel] ?? "Aktivitas di channel ini"} aria-label={`Aktivitas ${channel}`} />
                      <input name={`budget_${channel}`} type="number" min="0" className={inputCls} placeholder="Anggaran (Rp)" aria-label={`Anggaran ${channel}`} />
                      <input name={`spent_${channel}`} type="number" min="0" className={inputCls} placeholder="Biaya terpakai (Rp)" aria-label={`Biaya terpakai ${channel}`} />
                      <input name={`targetLead_${channel}`} type="number" min="0" className={inputCls} placeholder="Target Lead" aria-label={`Target lead ${channel}`} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div className="sm:col-span-2 lg:col-span-4"><SubmitButton label="Simpan campaign" /></div>
          </form>
        </Card>
      )}

      {canEdit && (
        <Card className="mb-4">
          <CardHeader title="Input Aktivitas Marketing" sub="Biaya 0 berarti organik; terisi berarti berbayar." />
          <form action={createMarketingActivity} className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Nama Aktivitas *"><input name="name" required className={inputCls} placeholder="Mis. Status WA promo meja" /></Field>
            <Field label="Kategori Tujuan *">
              <select name="category" required defaultValue="" className={inputCls}>
                <option value="" disabled>Pilih kategori…</option>
                {ACTIVITY_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </Field>
            <Field label="Campaign">
              <select name="campaignId" defaultValue="" className={inputCls}>
                <option value="">— bukan campaign —</option>
                {campaigns.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.id})</option>)}
              </select>
            </Field>
            <Field label="Channel *">
              <select name="channel" required defaultValue="" className={inputCls}>
                <option value="" disabled>Pilih channel…</option>
                {CHANNELS.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </Field>
            <Field label="Jenis Aktivitas">
              <input name="activityType" list="jenis-aktivitas" className={inputCls} placeholder="Mis. Status WA, Reels, Broadcast" />
              <datalist id="jenis-aktivitas">
                {activityTypes.filter((t) => t.active).map((t) => <option key={t.id} value={t.name} label={t.channel} />)}
              </datalist>
            </Field>
            <Field label="Biaya Aktivitas (Rp)"><input name="cost" type="number" min="0" defaultValue="0" className={inputCls} /></Field>
            <Field label="Catatan"><input name="notes" className={inputCls} /></Field>
            <div className="flex items-end"><SubmitButton label="Simpan aktivitas" /></div>
          </form>
        </Card>
      )}

      <Card className="mb-4">
        <CardHeader title="Rapot campaign per channel" sub="Lead masuk terbaca dari lead yang menempel campaign ini." />
        {campaigns.length === 0 && <div className="p-5"><Empty text="Belum ada campaign." /></div>}
        {campaigns.map((campaign) => {
          const { rows, total } = campaignChannelReport(campaign, channels, leads);
          return (
            <div key={campaign.id} className="border-t border-slate-100 first:border-0">
              <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-4">
                <p className="font-bold text-slate-900">{campaign.name} <span className="text-xs font-normal text-slate-400">{campaign.id} · {campaign.startDate} s/d {campaign.endDate}</span></p>
                <p className="text-xs text-slate-500">Target omzet <Money value={campaign.targetOmzet} /> · Menang <Money value={total.wonValue} /></p>
              </div>
              <TableWrap>
                <table className="w-full min-w-[980px] border-collapse">
                  <thead><tr className="border-b border-slate-100 bg-slate-50/60">
                    <Th>Channel</Th><Th>Aktivitas</Th><Th>Anggaran</Th><Th>Biaya terpakai</Th><Th>Sisa</Th>
                    <Th>Target Lead vs Masuk</Th><Th>Lead masuk</Th><Th>Menang + omzet</Th><Th>Biaya per lead</Th>
                  </tr></thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.channel} className="border-b border-slate-100 last:border-0">
                        <Td className="font-semibold text-slate-900">{r.channel}{!r.active ? " (dihentikan)" : ""}{!r.recorded ? <span className="block text-xs font-normal text-amber-700">channel belum dicatat di campaign</span> : null}</Td>
                        <Td className="text-xs">{r.activity || "—"}</Td>
                        <Td><Money value={r.budget} /></Td>
                        <Td><Money value={r.spent} /></Td>
                        <Td><Money value={r.remaining} /></Td>
                        <Td>{r.targetLead} vs {r.leadsIn} ({pct(r.leadsIn, r.targetLead)}){r.targetLead > r.leadsIn ? <span className="block text-xs text-slate-500">kurang {r.targetLead - r.leadsIn}</span> : null}</Td>
                        <Td>{r.leadsIn}<span className="block text-xs text-slate-500">New {r.leadsNew} · Eksisting {r.leadsExisting}</span></Td>
                        <Td>{r.won} · <Money value={r.wonValue} /></Td>
                        <Td>{r.costPerLead === null ? <span className="text-xs text-amber-700">biaya belum dicatat</span> : <><Money value={r.costPerLead} /><span className="block text-xs text-slate-500">{r.spent.toLocaleString("id-ID")} ÷ {r.leadsIn} lead</span></>}</Td>
                      </tr>
                    ))}
                    <tr className="bg-slate-50 font-semibold">
                      <Td>Total campaign</Td><Td>—</Td><Td><Money value={total.budget} /></Td><Td><Money value={total.spent} /></Td><Td><Money value={total.remaining} /></Td>
                      <Td>{total.targetLead} vs {total.leadsIn} ({pct(total.leadsIn, total.targetLead)})</Td>
                      <Td>{total.leadsIn}</Td><Td>{total.won} · <Money value={total.wonValue} /></Td>
                      <Td>{total.costPerLead === null ? "—" : <Money value={total.costPerLead} />}</Td>
                    </tr>
                  </tbody>
                </table>
              </TableWrap>
              {canEdit && (
                <details className="px-5 pb-4">
                  <summary className="cursor-pointer text-sm font-semibold text-blue-800">Ubah / tambah channel campaign ini</summary>
                  <div className="mt-3 grid gap-3 lg:grid-cols-2">
                    {CHANNELS.map((channel) => {
                      const rec = channels.find((c) => c.campaignId === campaign.id && c.channel === channel);
                      return (
                        <form key={channel} action={updateCampaignChannel} className="rounded-2xl border border-slate-200 p-3">
                          <input type="hidden" name="campaignId" value={campaign.id} />
                          <input type="hidden" name="channel" value={channel} />
                          <p className="mb-2 text-sm font-bold text-slate-900">{channel}{rec && !rec.active ? " — dihentikan" : ""}</p>
                          <div className="grid gap-2 sm:grid-cols-2">
                            <input name="activity" defaultValue={rec?.activity ?? ""} className={inputCls} placeholder={ACTIVITY_PLACEHOLDER[channel]} aria-label={`Aktivitas ${channel}`} />
                            <input name="budget" type="number" min="0" defaultValue={rec?.budget ?? 0} className={inputCls} aria-label={`Anggaran ${channel}`} />
                            <input name="spent" type="number" min="0" defaultValue={rec?.spent ?? 0} className={inputCls} aria-label={`Biaya terpakai ${channel}`} />
                            <input name="targetLead" type="number" min="0" defaultValue={rec?.targetLead ?? 0} className={inputCls} aria-label={`Target lead ${channel}`} />
                          </div>
                          <div className="mt-2 flex items-center gap-3">
                            <label className="flex items-center gap-2 text-xs text-slate-600">
                              <input type="checkbox" name="active" value="1" defaultChecked={rec?.active ?? true} className="h-4 w-4" /> Channel aktif
                            </label>
                            <RowButton label={rec ? "Simpan channel" : "Tambah channel"} />
                          </div>
                        </form>
                      );
                    })}
                  </div>
                </details>
              )}
            </div>
          );
        })}
      </Card>

      <Card className="mb-4">
        <CardHeader title="Aktivitas Marketing" sub="Hasil terbaca dari lead yang menempel aktivitas ini." />
        <TableWrap>
          <table className="w-full min-w-[860px] border-collapse">
            <thead><tr className="border-b border-slate-100 bg-slate-50/60">
              <Th>Aktivitas</Th><Th>Kategori Tujuan</Th><Th>Channel / Jenis</Th><Th>Biaya</Th><Th>Lead New</Th><Th>Lead Eksisting</Th><Th>Menang</Th><Th>Biaya per lead</Th>
            </tr></thead>
            <tbody>
              {activities.map((a) => {
                const r = activityResult(a, leads, touches);
                return (
                  <tr key={a.id} className="border-b border-slate-100 last:border-0">
                    <Td className="font-semibold text-slate-900">{a.name}<span className="block text-xs font-normal text-slate-400">{a.id}{a.campaignId ? ` · ${a.campaignId}` : ""}</span></Td>
                    <Td className="text-xs">{a.category}</Td>
                    <Td className="text-xs">{a.channel}{a.activityType ? ` · ${a.activityType}` : ""}</Td>
                    <Td><Money value={a.cost} /> <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${a.cost === 0 ? "bg-emerald-50 text-emerald-700 ring-emerald-200" : "bg-amber-50 text-amber-800 ring-amber-200"}`}>{a.cost === 0 ? "Organik" : "Berbayar"}</span></Td>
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

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="KPI Marketing vs Sales" sub="Omzet dihitung satu kali di target perusahaan." />
          <div className="grid gap-4 p-5 sm:grid-cols-2 text-sm">
            <div>
              <p className="mb-2 font-bold text-slate-900">Marketing</p>
              <ul className="space-y-1 text-slate-600">
                <li>Lead New dari program: <strong>{kpi.marketing.leadNew}</strong></li>
                <li>Lead Eksisting dari campaign: <strong>{kpi.marketing.campaignExisting}</strong></li>
                <li>Lead Eksisting dari awareness: <strong>{kpi.marketing.awarenessExisting}</strong></li>
                <li>Konversi campaign: <strong>{kpi.marketing.campaignConversion}%</strong></li>
                <li>Customer aktif lagi lewat program: <strong>{kpi.marketing.reactivated}</strong></li>
                <li>Biaya per lead: <strong>{kpi.marketing.costPerLead === null ? "—" : <Money value={kpi.marketing.costPerLead} />}</strong></li>
              </ul>
            </div>
            <div>
              <p className="mb-2 font-bold text-slate-900">Sales</p>
              <ul className="space-y-1 text-slate-600">
                <li>Lead ditangani: <strong>{kpi.sales.handled}</strong></li>
                <li>Peluang eksisting aktivitas sales: <strong>{kpi.sales.personalExisting}</strong></li>
                <li>Tingkat closing: <strong>{kpi.sales.closingRate}%</strong></li>
                <li>Menang: <strong>{kpi.sales.won}</strong> · <Money value={kpi.sales.wonValue} /></li>
                <li>Beli lagi {kpi.sales.repeat} · lebih banyak {kpi.sales.upsell} · produk lain {kpi.sales.crossSell} · referral {kpi.sales.referral}</li>
              </ul>
            </div>
          </div>
          {canEdit && (
            <form action={saveMarketingLeadTarget} className="grid gap-3 border-t border-slate-100 p-5 sm:grid-cols-4">
              <Field label="Periode"><input name="period" type="month" defaultValue={period} className={inputCls} /></Field>
              <Field label="Target Lead New"><input name="targetNew" type="number" min="0" defaultValue={target.targetNew} className={inputCls} /></Field>
              <Field label="Target Lead Eksisting"><input name="targetExisting" type="number" min="0" defaultValue={target.targetExisting} className={inputCls} /></Field>
              <div className="flex items-end"><SubmitButton label="Simpan target lead" /></div>
            </form>
          )}
        </Card>

        <Card>
          <CardHeader title="Master Jenis Aktivitas per Channel" sub="Bisa ditambah, diganti nama, dan dinonaktifkan." />
          <div className="max-h-80 overflow-auto p-5">
            <ul className="space-y-2 text-sm">
              {activityTypes.filter((t) => t.active).map((t) => (
                <li key={t.id} className="flex flex-wrap items-center gap-2">
                  <span className="w-28 shrink-0 text-xs font-semibold text-slate-500">{t.channel}</span>
                  {canEdit ? (
                    <form action={saveActivityType} className="flex flex-1 flex-wrap items-center gap-2">
                      <input type="hidden" name="id" value={t.id} />
                      <input type="hidden" name="channel" value={t.channel} />
                      <input name="name" defaultValue={t.name} className={`${inputCls} flex-1`} aria-label={`Jenis aktivitas ${t.channel}`} />
                      <RowButton label="Simpan" />
                      <button name="action" value="hapus" className="rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 ring-1 ring-inset ring-rose-200 hover:bg-rose-50">Nonaktifkan</button>
                    </form>
                  ) : <span>{t.name}</span>}
                </li>
              ))}
            </ul>
            {activityTypes.filter((t) => t.active).length === 0 && <Empty text="Master jenis aktivitas kosong — jalankan migrasi 0009." />}
          </div>
          {canEdit && (
            <form action={saveActivityType} className="grid gap-3 border-t border-slate-100 p-5 sm:grid-cols-3">
              <Field label="Channel">
                <select name="channel" required defaultValue="" className={inputCls}>
                  <option value="" disabled>Pilih channel…</option>
                  {CHANNELS.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </Field>
              <Field label="Jenis aktivitas baru"><input name="name" required className={inputCls} placeholder="Mis. Live TikTok" /></Field>
              <div className="flex items-end"><SubmitButton label="Tambah jenis" /></div>
            </form>
          )}
        </Card>
      </div>
    </div>
  );
}
