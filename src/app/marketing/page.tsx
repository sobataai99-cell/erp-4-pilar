import { connection } from "next/server";
import Link from "next/link";
import {
  dateInJakarta,
  loadCampaignChannels,
  loadCampaigns,
  loadLeads,
  loadMarketingActivities,
  loadMarketingLeadTargets,
  loadReturnValueByLead,
  rp,
} from "@/lib/data";
import { loadActivityAwareness } from "@/lib/awareness";
import { activityHierarchicalReport, campaignChannelReport, countedLeads } from "@/lib/marketing-report";
import { Badge, Card, CardHeader, Empty, Stat } from "@/components/ui";
import { DashboardFilters, DonutComposition, FunnelVisual, TrendBarChart } from "./ExecutiveCharts";
import { ActivityLinkChip, ActivityThumb } from "@/components/ActivityMedia";

function jakartaMonthNow(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
  }).format(new Date());
}

function monthLabel(ym: string): string {
  if (ym === "semua") return "Semua Periode";
  const [y, m] = ym.split("-").map(Number);
  if (!y || !m) return ym;
  return new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric" }).format(new Date(y, m - 1, 1));
}

function prevMonth(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  if (!y || !m) return "";
  const d = new Date(y, m - 2, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function deltaText(curr: number, prev: number): { text: string; tone: "up" | "down" | "flat" } {
  if (prev <= 0 && curr <= 0) return { text: "— vs bln lalu", tone: "flat" };
  if (prev <= 0) return { text: "▲ baru bln ini", tone: "up" };
  const pct = ((curr - prev) / prev) * 100;
  const rounded = Math.abs(pct).toFixed(1);
  if (pct > 0.5) return { text: `▲ +${rounded}% vs bln lalu`, tone: "up" };
  if (pct < -0.5) return { text: `▼ -${rounded}% vs bln lalu`, tone: "down" };
  return { text: "• 0% vs bln lalu", tone: "flat" };
}

function pctStr(part: number, whole: number): string {
  if (whole <= 0) return "—";
  return `${((part / whole) * 100).toFixed(1)}%`;
}

export default async function MarketingPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string; channel?: string }>;
}) {
  await connection();
  const params = await searchParams;
  const currentMonth = jakartaMonthNow();

  const [allLeads, campaigns, campaignChannels, activities, awarenessRows, leadTargets, returnByLead] = await Promise.all([
    loadLeads(),
    loadCampaigns(),
    loadCampaignChannels(),
    loadMarketingActivities(),
    loadActivityAwareness(),
    loadMarketingLeadTargets(),
    loadReturnValueByLead(),
  ]);

  const monthSet = new Set<string>([currentMonth]);
  for (const l of allLeads) {
    if (l.createdAt) monthSet.add(dateInJakarta(l.createdAt).slice(0, 7));
  }
  for (const a of activities) {
    if (a.createdAt) monthSet.add(dateInJakarta(a.createdAt).slice(0, 7));
  }
  const sortedMonths = [...monthSet].filter((m) => /^\d{4}-\d{2}$/.test(m)).sort().reverse();
  const periodOptions = [
    { value: "semua", label: "Semua Periode" },
    ...sortedMonths.map((m) => ({ value: m, label: monthLabel(m) })),
  ];
  const period = params.period && (params.period === "semua" || sortedMonths.includes(params.period))
    ? params.period
    : "semua";

  const channelSet = new Set<string>();
  for (const l of allLeads) if (l.source) channelSet.add(l.source);
  for (const a of activities) for (const c of a.channels ?? []) if (c.channel) channelSet.add(c.channel);
  const channelOptions = [...channelSet].sort((a, b) => a.localeCompare(b, "id"));
  const channel = params.channel && channelOptions.includes(params.channel) ? params.channel : "Semua";

  const matchPeriod = (iso: string) => period === "semua" || (iso ? dateInJakarta(iso).slice(0, 7) === period : false);
  const matchChannel = (ch: string) => channel === "Semua" || ch === channel;

  const verifiedAll = countedLeads(allLeads);
  const pendingVerifCount = allLeads.filter((l) => l.verificationStatus === "perlu_verifikasi").length;

  const filteredLeads = verifiedAll.filter((l) => matchPeriod(l.createdAt) && matchChannel(l.source));
  const filteredActivities = activities.filter((a) => matchPeriod(a.createdAt));

  // Laporan hierarkis aktivitas (sudah roll-up Sub-Kegiatan -> Channel -> Aktivitas)
  const activityReports = filteredActivities.map((a) => activityHierarchicalReport(a, verifiedAll, awarenessRows, [], returnByLead));

  // Agregasi per channel (untuk filter & leaderboard)
  type ChannelAgg = {
    channel: string;
    views: number;
    reach: number;
    interactions: number;
    clicks: number;
    cost: number;
    leadsNew: number;
    leadsExisting: number;
    leadsTotal: number;
    won: number;
    wonValue: number;
  };
  const chAggMap = new Map<string, ChannelAgg>();
  const ensureCh = (ch: string): ChannelAgg => {
    if (!chAggMap.has(ch)) {
      chAggMap.set(ch, {
        channel: ch, views: 0, reach: 0, interactions: 0, clicks: 0,
        cost: 0, leadsNew: 0, leadsExisting: 0, leadsTotal: 0, won: 0, wonValue: 0,
      });
    }
    return chAggMap.get(ch)!;
  };

  for (const rep of activityReports) {
    for (const c of rep.channels) {
      if (!matchChannel(c.channel)) continue;
      const agg = ensureCh(c.channel);
      agg.views += c.views;
      agg.reach += c.reach;
      agg.interactions += c.interactions;
      agg.clicks += c.clicks;
      agg.cost += c.cost;
    }
  }
  for (const l of filteredLeads) {
    if (!l.source) continue;
    const agg = ensureCh(l.source);
    agg.leadsTotal += 1;
    if (l.category === "eksisting") agg.leadsExisting += 1;
    else agg.leadsNew += 1;
    if (l.stage === "menang") {
      agg.won += 1;
      agg.wonValue += l.value;
    }
  }
  const channelLeaderboard = [...chAggMap.values()].sort((a, b) => b.wonValue - a.wonValue || b.leadsTotal - a.leadsTotal);

  const totalViews = channelLeaderboard.reduce((s, c) => s + c.views, 0);
  const totalReach = channelLeaderboard.reduce((s, c) => s + c.reach, 0);
  const totalInteractions = channelLeaderboard.reduce((s, c) => s + c.interactions, 0);
  const totalClicks = channelLeaderboard.reduce((s, c) => s + c.clicks, 0);
  const totalCost = channelLeaderboard.reduce((s, c) => s + c.cost, 0);

  const wonLeads = filteredLeads.filter((l) => l.stage === "menang");
  const totalOmzet = wonLeads.reduce((s, l) => s + l.value, 0);
  const totalLeadsCount = filteredLeads.length;
  const newCount = filteredLeads.filter((l) => l.category !== "eksisting").length;
  const existingCount = filteredLeads.filter((l) => l.category === "eksisting").length;
  const qualifiedCount = filteredLeads.filter((l) => !["baru", "kalah"].includes(l.stage)).length;
  const activePipelineLeads = filteredLeads.filter((l) => !["menang", "kalah"].includes(l.stage));
  const activePipelineValue = activePipelineLeads.reduce((s, l) => s + l.value, 0);
  const aov = wonLeads.length > 0 ? Math.round(totalOmzet / wonLeads.length) : 0;
  const cpl = totalLeadsCount > 0 ? Math.round(totalCost / totalLeadsCount) : null;
  const roas = totalCost > 0 ? (totalOmzet / totalCost).toFixed(2) : null;

  // Perbandingan vs bulan sebelumnya (bila filter bukan "semua")
  const prevYm = period !== "semua" ? prevMonth(period) : "";
  const prevLeads = prevYm
    ? verifiedAll.filter((l) => l.createdAt && dateInJakarta(l.createdAt).slice(0, 7) === prevYm && matchChannel(l.source))
    : [];
  const prevOmzet = prevLeads.filter((l) => l.stage === "menang").reduce((s, l) => s + l.value, 0);
  const omzetDelta = prevYm ? deltaText(totalOmzet, prevOmzet) : { text: `${wonLeads.length} closing menang`, tone: "flat" as const };
  const leadDelta = prevYm ? deltaText(totalLeadsCount, prevLeads.length) : { text: `New ${newCount} · Eksisting ${existingCount}`, tone: "flat" as const };

  // Tren 6 bulan terakhir (WIB)
  const trendMonths = sortedMonths.slice(0, 6).reverse();
  const trendPoints = trendMonths.map((ym) => {
    const mLeads = verifiedAll.filter((l) => l.createdAt && dateInJakarta(l.createdAt).slice(0, 7) === ym && matchChannel(l.source));
    return {
      label: ym.slice(5) + "/" + ym.slice(2, 4),
      omzet: mLeads.filter((l) => l.stage === "menang").reduce((s, l) => s + l.value, 0),
      leads: mLeads.length,
    };
  });

  // Top Sub-Kegiatan lintas aktivitas
  const subLeaderboard = activityReports
    .flatMap((rep) =>
      rep.channels
        .filter((c) => matchChannel(c.channel))
        .flatMap((c) =>
          c.subActivities.map((sub) => ({
            activityName: rep.activity.name,
            activityId: rep.activity.id,
            channel: c.channel,
            subActivity: sub.subActivity,
            views: sub.views,
            leads: sub.leadsTotal,
            won: sub.won,
            wonValue: sub.wonValue,
            cost: sub.cost,
          })),
        ),
    )
    .sort((a, b) => b.leads - a.leads || b.views - a.views)
    .slice(0, 6);

  // Target bulan berjalan (WIB)
  const targetPeriod = period === "semua" ? currentMonth : period;
  const monthTarget = leadTargets.find((t) => t.period === targetPeriod);
  const monthLeadsForTarget = verifiedAll.filter((l) => l.createdAt && dateInJakarta(l.createdAt).slice(0, 7) === targetPeriod);
  const monthNewReal = monthLeadsForTarget.filter((l) => l.category !== "eksisting").length;
  const monthExReal = monthLeadsForTarget.filter((l) => l.category === "eksisting").length;

  // Campaign aktif
  const activeCampaigns = campaigns.filter((c) => !/dihentikan|selesai|nonaktif/i.test(c.status ?? ""));

  // Funnel steps
  const funnelBase = Math.max(1, totalViews || totalReach || totalLeadsCount);
  const funnelSteps = [
    { label: "Ditonton (Views)", value: totalViews, rate: "100%", color: "bg-blue-700", widthPct: (totalViews / funnelBase) * 100 },
    { label: "Jangkauan", value: totalReach, rate: pctStr(totalReach, totalViews), color: "bg-blue-600", widthPct: (totalReach / funnelBase) * 100 },
    { label: "Klik", value: totalClicks, rate: pctStr(totalClicks, totalViews), color: "bg-cyan-600", widthPct: (totalClicks / funnelBase) * 100 },
    { label: "Lead Masuk", value: totalLeadsCount, rate: pctStr(totalLeadsCount, totalViews), color: "bg-amber-500", widthPct: (totalLeadsCount / funnelBase) * 100 },
    { label: "Kualifikasi+", value: qualifiedCount, rate: pctStr(qualifiedCount, totalLeadsCount), color: "bg-orange-500", widthPct: (qualifiedCount / funnelBase) * 100 },
    { label: "Closing Menang", value: wonLeads.length, rate: pctStr(wonLeads.length, totalLeadsCount), color: "bg-emerald-600", widthPct: (wonLeads.length / funnelBase) * 100 },
  ];

  // Executive Summary otomatis dari data
  const topChannel = channelLeaderboard[0];
  const topSub = subLeaderboard[0];
  const summaryPoints: { tone: string; text: string }[] = [
    {
      tone: "bg-emerald-600",
      text: `Omzet menang ${rp(totalOmzet)} dari ${wonLeads.length} closing (AOV ${rp(aov)}, Win Rate ${pctStr(wonLeads.length, totalLeadsCount)}).`,
    },
    {
      tone: "bg-blue-600",
      text: `Total ${totalLeadsCount} lead terverifikasi (${newCount} New · ${existingCount} Eksisting) dan ${activePipelineLeads.length} prospek aktif senilai ${rp(activePipelineValue)}.`,
    },
    {
      tone: "bg-amber-500",
      text: topChannel
        ? `Channel teratas: ${topChannel.channel} (${topChannel.leadsTotal} lead, ${topChannel.won} menang, omzet ${rp(topChannel.wonValue)}).`
        : "Belum ada data channel pada periode ini.",
    },
    {
      tone: "bg-purple-600",
      text: topSub
        ? `Sub-kegiatan terproduktif: ${topSub.channel} · ${topSub.subActivity} (${topSub.views.toLocaleString("id-ID")} views, ${topSub.leads} lead).`
        : "Belum ada sub-kegiatan tercatat.",
    },
    ...(pendingVerifCount > 0
      ? [{ tone: "bg-rose-600", text: `Perhatian: ${pendingVerifCount} lead menunggu verifikasi identitas sebelum masuk KPI.` }]
      : []),
  ];

  // Gambaran visual konten aktivitas (pilot link+screenshot 2026-12-31):
  // thumbnail ringan dari aktivitas yang sama, klik untuk versi jelas.
  const mediaActivities = [...filteredActivities]
    .filter((a) => a.screenshotThumb || a.contentUrl)
    .sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""))
    .slice(0, 8);

  return (
    <div className="space-y-3">
      {/* Header Eksekutif + Filter Periode & Channel */}
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight text-slate-900">MARKETING EXECUTIVE DASHBOARD</h1>
          <p className="text-xs font-medium text-slate-600">
            Performa Marketing · <span className="rounded bg-amber-300/80 px-1.5 py-0.5 font-bold text-slate-900">{monthLabel(period)}</span>
            {channel !== "Semua" ? ` · Channel ${channel}` : ""}
          </p>
        </div>
        <DashboardFilters period={period} channel={channel} periods={periodOptions} channels={channelOptions} />
      </div>

      {/* Baris 1: 6 Kartu KPI Eksekutif */}
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-6">
        <Stat label="Omzet Menang" value={rp(totalOmzet)} sub={omzetDelta.text} variant="blue" />
        <Stat
          label="Lead Terverifikasi"
          value={String(totalLeadsCount)}
          sub={pendingVerifCount > 0 ? `${leadDelta.text} · ${pendingVerifCount} verif` : leadDelta.text}
          variant="cyan"
        />
        <Stat
          label="Win Rate &amp; Konversi"
          value={pctStr(wonLeads.length, totalLeadsCount)}
          sub={`Views→Lead ${pctStr(totalLeadsCount, totalViews)}`}
          variant="green"
        />
        <Stat label="Rata-rata Deal (AOV)" value={rp(aov)} sub={`Pipeline ${rp(activePipelineValue)}`} variant="purple" />
        <Stat
          label="Biaya Marketing"
          value={rp(totalCost)}
          sub={cpl !== null ? `CPL ${rp(cpl)}` : "CPL —"}
          variant="orange"
        />
        <Stat
          label="ROAS"
          value={roas ? `${roas}x` : "—"}
          sub={`${totalViews.toLocaleString("id-ID")} views · ${totalInteractions.toLocaleString("id-ID")} interaksi`}
          variant="red"
        />
      </div>

      {/* Gambaran visual: konten aktivitas terbaru berlink/berscreenshot */}
      {mediaActivities.length > 0 && (
        <Card>
          <CardHeader
            title="Konten Aktivitas Terbaru"
            sub="Screenshot & link konten — klik gambar untuk versi jelas"
            action={
              <Link href="/marketing/campaigns?tab=aktivitas" className="rounded bg-white/15 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-white/25">
                Aktivitas Marketing
              </Link>
            }
          />
          <div className="flex gap-2.5 overflow-x-auto p-3">
            {mediaActivities.map((a) => (
              <div key={a.id} className="w-36 shrink-0">
                {a.screenshotThumb ? (
                  <ActivityThumb activityId={a.id} thumb={a.screenshotThumb} name={a.name} className="h-20 w-36" />
                ) : (
                  <div className="flex h-20 w-36 items-center justify-center rounded-lg border border-dashed border-blue-300 bg-blue-50 px-2 text-center text-[11px] font-semibold text-blue-800">
                    Tanpa screenshot
                  </div>
                )}
                <p className="mt-1 truncate text-[11px] font-bold text-slate-900" title={a.name}>{a.name}</p>
                <p className="truncate text-[11px] text-slate-500">{a.channel}</p>
                <div className="mt-0.5"><ActivityLinkChip url={a.contentUrl} /></div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Baris 2: Funnel · Tren Lead & Omzet · Komposisi Lead */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        <Card>
          <CardHeader title="Marketing Funnel" sub="Awareness hingga closing menang" />
          <FunnelVisual steps={funnelSteps} />
        </Card>

        <Card>
          <CardHeader title="Tren Lead &amp; Omzet" sub="6 bulan terakhir (WIB)" />
          <TrendBarChart points={trendPoints} />
        </Card>

        <Card>
          <CardHeader title="Komposisi Lead" sub="New (Biru) vs Eksisting (Hijau)" />
          <DonutComposition newCount={newCount} existingCount={existingCount} />
        </Card>
      </div>

      {/* Baris 3: Performa Channel · Top Sub-Kegiatan & Target · Executive Summary */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        <Card>
          <CardHeader
            title="Performa per Channel"
            sub={`${channelLeaderboard.length} channel aktif`}
            action={
              <Link href="/marketing/campaigns?tab=aktivitas" className="rounded bg-white/15 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-white/25">
                Detail
              </Link>
            }
          />
          {channelLeaderboard.length === 0 ? (
            <Empty text="Belum ada data channel." />
          ) : (
            <div className="divide-y divide-slate-100 p-2">
              {channelLeaderboard.map((c) => (
                <div key={c.channel} className="py-2 first:pt-0.5 last:pb-0.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-900">{c.channel}</span>
                    <span className="font-bold text-emerald-700">{rp(c.wonValue)}</span>
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center justify-between gap-1 text-[11px] text-slate-600">
                    <span>
                      {c.views.toLocaleString("id-ID")} views · {c.clicks.toLocaleString("id-ID")} klik
                    </span>
                    <span>
                      <strong className="text-blue-700">New {c.leadsNew}</strong> ·{" "}
                      <strong className="text-emerald-700">Eks {c.leadsExisting}</strong> · Menang {c.won}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card>
          <CardHeader
            title="Top Sub-Kegiatan &amp; Target"
            sub={`Target bulan ${targetPeriod}`}
            action={
              <Link href="/marketing/targets" className="rounded bg-white/15 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-white/25">
                Target
              </Link>
            }
          />
          <div className="space-y-2.5 p-3">
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-lg border border-blue-200 bg-blue-50/70 p-2">
                <p className="text-[11px] font-semibold text-blue-800">Target Lead New</p>
                <p className="text-sm font-bold text-blue-950">
                  {monthNewReal} / {monthTarget?.targetNew ?? 0}
                </p>
                <p className="text-[11px] text-blue-700">{pctStr(monthNewReal, monthTarget?.targetNew ?? 0)}</p>
              </div>
              <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-2">
                <p className="text-[11px] font-semibold text-emerald-800">Target Lead Eksisting</p>
                <p className="text-sm font-bold text-emerald-950">
                  {monthExReal} / {monthTarget?.targetExisting ?? 0}
                </p>
                <p className="text-[11px] text-emerald-700">{pctStr(monthExReal, monthTarget?.targetExisting ?? 0)}</p>
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Top Sub-Kegiatan</p>
              {subLeaderboard.length === 0 ? (
                <p className="text-xs text-slate-400">Belum ada sub-kegiatan tercatat.</p>
              ) : (
                subLeaderboard.map((s) => (
                  <div key={`${s.activityId}-${s.channel}-${s.subActivity}`} className="flex items-center justify-between rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-xs">
                    <div className="min-w-0 truncate">
                      <span className="font-bold text-slate-900">{s.subActivity}</span>
                      <span className="text-slate-500"> · {s.channel} ({s.activityName})</span>
                    </div>
                    <span className="ml-2 shrink-0 font-semibold text-slate-700">
                      {s.leads} lead · {s.views.toLocaleString("id-ID")} views
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader title="Executive Summary" sub="Insight otomatis dari data transaksi" />
          <div className="space-y-2 p-3">
            {summaryPoints.map((pt, i) => (
              <div key={i} className="flex items-start gap-2 text-xs leading-relaxed text-slate-700">
                <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${pt.tone}`} />
                <span>{pt.text}</span>
              </div>
            ))}
            <div className="flex flex-wrap gap-1.5 pt-2">
              <Link href="/marketing/leads" className="rounded-md bg-blue-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-blue-800">
                Kelola Leads
              </Link>
              <Link href="/marketing/campaigns?tab=aktivitas" className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50">
                Aktivitas Marketing
              </Link>
              <Link href="/marketing/campaigns?tab=dashboard" className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50">
                Campaign &amp; Promosi
              </Link>
            </div>
          </div>
        </Card>
      </div>

      {/* Baris 4: Progres Campaign Aktif */}
      <Card>
        <CardHeader
          title="Progres Campaign Aktif"
          sub={`${activeCampaigns.length} campaign aktif (roll-up otomatis dari aktivitas & lead)`}
          action={
            <Link href="/marketing/campaigns?tab=dashboard" className="rounded bg-white/15 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-white/25">
              Buka Campaign &amp; Promosi
            </Link>
          }
        />
        {activeCampaigns.length === 0 ? (
          <Empty text="Belum ada campaign aktif." />
        ) : (
          <div className="grid grid-cols-1 gap-2.5 p-3 md:grid-cols-2 lg:grid-cols-3">
            {activeCampaigns.map((c) => {
              const { total } = campaignChannelReport(c, campaignChannels, allLeads, activities, [], returnByLead);
              return (
                <div key={c.id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-bold text-slate-900">{c.name}</span>
                    <Badge tone="emerald">Aktif</Badge>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    {c.id}{c.campaignType ? ` · ${c.campaignType}` : ""}
                  </p>
                  <div className="mt-2 grid grid-cols-2 gap-1.5">
                    <div>
                      <span className="text-[11px] text-slate-500">Anggaran / Terpakai</span>
                      <p className="font-semibold text-slate-900">
                        {rp(total.spent)} / {rp(total.budget)}
                      </p>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500">Lead / Target</span>
                      <p className="font-semibold text-slate-900">
                        {total.leadsIn} / {total.targetLead} ({pctStr(total.leadsIn, total.targetLead)})
                      </p>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500">Omzet Menang</span>
                      <p className="font-bold text-emerald-700">{rp(total.wonValue)}</p>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500">Target Omzet</span>
                      <p className="font-semibold text-slate-800">{rp(c.targetOmzet)}</p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
