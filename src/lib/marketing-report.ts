import type { Campaign, CampaignChannel, Lead, MarketingActivity } from "./data";
import type { ActivityAwarenessLog, ActivityAwarenessRow } from "./awareness";

/** Nilai menang bersih lead: value asal dikurangi retur selesai (satu kali). */
export function wonValueNet(lead: Lead, returnByLead?: Map<string, number>): number {
  return Math.max(0, lead.value - (returnByLead?.get(lead.id) ?? 0));
}

/** Lead yang dihitung rapot/KPI: terverifikasi saja. */
export function countedLeads(leads: Lead[]): Lead[] {
  return leads.filter((l) => l.verificationStatus !== "perlu_verifikasi");
}

export type ChannelReport = {
  channel: string;
  activity: string;
  budget: number;
  /** Biaya nyata dari aktivitas yang menempel campaign, per channel. */
  spentActivity: number;
  /** Biaya manual lama sebelum biaya satu pintu di aktivitas — tidak hilang. */
  spentLegacy: number;
  spent: number;
  remaining: number;
  targetLead: number;
  leadsIn: number;
  leadsNew: number;
  leadsExisting: number;
  won: number;
  wonValue: number;
  costPerLead: number | null;
  recorded: boolean;
  active: boolean;
  /** Paket penilaian per channel (Amir 2026-12-18, tanpa kalimat insight). */
  views: number;
  reach: number;
  interactions: number;
  clicks: number;
  wonNew: number;
  wonExisting: number;
  wonValueNew: number;
  wonValueExisting: number;
  referralLeads: number;
  referralWon: number;
  roas: number | null;
  conversionPct: number | null;
  costPer1kViews: number | null;
  /** SEHAT/PANTAU/BOROS — dasarnya mengikuti Jenis Campaign. */
  rating: "SEHAT" | "PANTAU" | "BOROS";
  ratingBasis: string;
};

/** Penentu capaian utama campaign mengikuti Jenis Campaign. */
export function campaignPrimaryTarget(campaignType: string): string {
  switch (campaignType) {
    case "Promo & Penjualan": return "Omzet menang (ROAS)";
    case "Akuisisi Customer Baru": return "Lead New + jadi customer (menang)";
    case "Reaktivasi Customer Lama": return "Customer aktif lagi + omzet eksisting";
    case "Awareness & Brand": return "Views/jangkauan + interaksi";
    case "Referral": return "Lead referral + menang";
    default: return "Lead masuk + omzet menang";
  }
}

type RatingInput = {
  spent: number; views: number; reach: number; interactions: number; clicks: number;
  targetLead: number; leadsIn: number; leadsNew: number; leadsExisting: number;
  won: number; wonValue: number; wonNew: number; wonExisting: number; wonValueExisting: number;
  referralLeads: number; referralWon: number; roas: number | null;
};

/**
 * Label penilaian per channel. Dasar mengikuti Jenis Campaign — bukan
 * satu rumus ROAS untuk semua: awareness tidak dinilai omzet, promo
 * ramai views tanpa pembeli tidak terbaca sehat.
 */
export function channelRating(campaignType: string, r: RatingInput): { rating: ChannelReport["rating"]; basis: string } {
  const basis = campaignPrimaryTarget(campaignType);
  const noData = r.spent === 0 && r.views === 0 && r.leadsIn === 0;
  if (noData) return { rating: "PANTAU", basis: `${basis} · belum ada data` };
  switch (campaignType) {
    case "Promo & Penjualan":
      if (r.spent === 0) return { rating: r.won > 0 ? "SEHAT" : "PANTAU", basis };
      if ((r.roas ?? 0) >= 2) return { rating: "SEHAT", basis };
      if ((r.roas ?? 0) >= 1) return { rating: "PANTAU", basis };
      return { rating: r.leadsIn > 0 && r.won === 0 ? "PANTAU" : "BOROS", basis };
    case "Akuisisi Customer Baru": {
      const capaian = r.targetLead > 0 ? r.leadsNew / r.targetLead : (r.leadsNew > 0 ? 1 : 0);
      if (capaian >= 0.8 || (r.wonNew > 0 && capaian >= 0.4)) return { rating: "SEHAT", basis };
      if (capaian >= 0.4 || r.leadsNew > 0) return { rating: "PANTAU", basis };
      return { rating: "BOROS", basis };
    }
    case "Reaktivasi Customer Lama":
      if (r.wonExisting > 0) return { rating: "SEHAT", basis };
      if (r.leadsExisting > 0) return { rating: "PANTAU", basis };
      return { rating: "BOROS", basis };
    case "Awareness & Brand": {
      const engaged = r.views > 0 && (r.interactions / r.views >= 0.01 || r.clicks > 0);
      if (r.views >= 1000 || (r.views > 0 && engaged)) return { rating: "SEHAT", basis };
      if (r.views > 0 || r.reach > 0) return { rating: "PANTAU", basis };
      return { rating: "BOROS", basis };
    }
    case "Referral":
      if (r.referralWon > 0) return { rating: "SEHAT", basis };
      if (r.referralLeads > 0) return { rating: "PANTAU", basis };
      return { rating: "BOROS", basis };
    default:
      if (r.won > 0 && (r.spent === 0 || (r.roas ?? 0) >= 1)) return { rating: "SEHAT", basis };
      if (r.leadsIn > 0 || r.views > 0) return { rating: "PANTAU", basis };
      return { rating: "BOROS", basis };
  }
}

/**
 * Rapot per channel campaign: rencana (anggaran + target lead dari
 * Perencanaan opsional) vs realisasi (biaya aktivitas menempel per
 * channel + lead masuk Channel Asal). Channel yang jalan tanpa rencana
 * tetap tampil. Biaya manual lama tampil terpisah, tidak hilang.
 */
export function campaignChannelReport(
  campaign: Campaign,
  channels: CampaignChannel[],
  leads: Lead[],
  activities: MarketingActivity[] = [],
  awarenessRows: ActivityAwarenessRow[] = [],
  returnByLead?: Map<string, number>,
): { rows: ChannelReport[]; total: ChannelReport } {
  const mine = countedLeads(leads).filter((l) => l.campaignId === campaign.id);
  const recorded = channels.filter((c) => c.campaignId === campaign.id);
  const myActivities = activities.filter((a) => a.campaignId === campaign.id);
  const activityChannels = myActivities.flatMap((a) => a.channels ?? [{ id: 0, channel: a.channel, types: a.activityType ? [a.activityType] : [], cost: a.cost, views: 0, reach: 0, interactions: 0, clicks: 0, metricsUpdatedAt: "", metricsHistory: [] }]);
  const names = new Set<string>([...recorded.map((c) => c.channel), ...mine.map((l) => l.source), ...activityChannels.map((c) => c.channel)]);
  const rows: ChannelReport[] = [...names].map((channel) => {
    const rec = recorded.find((c) => c.channel === channel);
    const inChannel = mine.filter((l) => l.source === channel);
    const wonLeads = inChannel.filter((l) => l.stage === "menang");
    const spentActivity = activityChannels.filter((c) => c.channel === channel).reduce((sum, c) => sum + c.cost, 0);
    const spentLegacy = rec?.spent ?? 0;
    const spent = spentActivity + spentLegacy;
    const types = [...new Set(activityChannels.filter((c) => c.channel === channel).flatMap((c) => c.types))];
    const myActivityIds = new Set(myActivities.map((a) => a.id));
    const aw = awarenessRows.filter((a) => myActivityIds.has(a.activityId) && a.channel === channel);
    const views = aw.reduce((sum, a) => sum + a.views, 0);
    const wonNewLeads = wonLeads.filter((l) => l.category !== "eksisting");
    const wonExistingLeads = wonLeads.filter((l) => l.category === "eksisting");
    const referral = inChannel.filter((l) => l.opportunityType === "referral" || l.referredByCustomerId);
    const partial = {
      spent, views,
      reach: aw.reduce((sum, a) => sum + a.reach, 0),
      interactions: aw.reduce((sum, a) => sum + a.interactions, 0),
      clicks: aw.reduce((sum, a) => sum + a.clicks, 0),
      targetLead: rec?.targetLead ?? 0,
      leadsIn: inChannel.length,
      leadsNew: inChannel.filter((l) => l.category !== "eksisting").length,
      leadsExisting: inChannel.filter((l) => l.category === "eksisting").length,
      won: wonLeads.length,
      wonValue: wonLeads.reduce((sum, l) => sum + wonValueNet(l, returnByLead), 0),
      wonNew: wonNewLeads.length,
      wonExisting: wonExistingLeads.length,
      wonValueExisting: wonExistingLeads.reduce((sum, l) => sum + wonValueNet(l, returnByLead), 0),
      referralLeads: referral.length,
      referralWon: referral.filter((l) => l.stage === "menang").length,
      roas: spent > 0 ? Number((wonLeads.reduce((sum, l) => sum + wonValueNet(l, returnByLead), 0) / spent).toFixed(2)) : null,
    };
    const { rating, basis } = channelRating(campaign.campaignType ?? "", partial);
    return {
      channel,
      activity: [rec?.activity, types.join(", ")].filter(Boolean).join(" · "),
      budget: rec?.budget ?? 0,
      spentActivity, spentLegacy, spent,
      remaining: (rec?.budget ?? 0) - spent,
      targetLead: rec?.targetLead ?? 0,
      leadsIn: inChannel.length,
      leadsNew: inChannel.filter((l) => l.category !== "eksisting").length,
      leadsExisting: inChannel.filter((l) => l.category === "eksisting").length,
      won: wonLeads.length,
      wonValue: wonLeads.reduce((sum, l) => sum + wonValueNet(l, returnByLead), 0),
      costPerLead: inChannel.length > 0 ? Math.round(spent / inChannel.length) : null,
      recorded: Boolean(rec),
      active: rec?.active ?? true,
      views: partial.views, reach: partial.reach, interactions: partial.interactions, clicks: partial.clicks,
      wonNew: partial.wonNew, wonExisting: partial.wonExisting,
      wonValueNew: wonNewLeads.reduce((sum, l) => sum + wonValueNet(l, returnByLead), 0),
      wonValueExisting: partial.wonValueExisting,
      referralLeads: partial.referralLeads, referralWon: partial.referralWon,
      roas: partial.roas,
      conversionPct: views > 0 ? Number(((inChannel.length / views) * 100).toFixed(2)) : null,
      costPer1kViews: views > 0 ? Math.round((spent / views) * 1000) : null,
      rating, ratingBasis: basis,
    };
  }).sort((a, b) => a.channel.localeCompare(b.channel, "id"));
  const sum = (f: (r: ChannelReport) => number) => rows.reduce((acc, r) => acc + f(r), 0);
  const total: ChannelReport = {
    channel: "Total campaign", activity: "",
    budget: sum((r) => r.budget), spentActivity: sum((r) => r.spentActivity), spentLegacy: sum((r) => r.spentLegacy),
    spent: sum((r) => r.spent), remaining: sum((r) => r.remaining),
    targetLead: sum((r) => r.targetLead), leadsIn: sum((r) => r.leadsIn),
    leadsNew: sum((r) => r.leadsNew), leadsExisting: sum((r) => r.leadsExisting),
    won: sum((r) => r.won), wonValue: sum((r) => r.wonValue),
    costPerLead: sum((r) => r.leadsIn) > 0 ? Math.round(sum((r) => r.spent) / sum((r) => r.leadsIn)) : null,
    recorded: true, active: true,
    views: sum((r) => r.views), reach: sum((r) => r.reach), interactions: sum((r) => r.interactions), clicks: sum((r) => r.clicks),
    wonNew: sum((r) => r.wonNew), wonExisting: sum((r) => r.wonExisting),
    wonValueNew: sum((r) => r.wonValueNew), wonValueExisting: sum((r) => r.wonValueExisting),
    referralLeads: sum((r) => r.referralLeads), referralWon: sum((r) => r.referralWon),
    roas: sum((r) => r.spent) > 0 ? Number((sum((r) => r.wonValue) / sum((r) => r.spent)).toFixed(2)) : null,
    conversionPct: sum((r) => r.views) > 0 ? Number(((sum((r) => r.leadsIn) / sum((r) => r.views)) * 100).toFixed(2)) : null,
    costPer1kViews: sum((r) => r.views) > 0 ? Math.round((sum((r) => r.spent) / sum((r) => r.views)) * 1000) : null,
    rating: "PANTAU", ratingBasis: campaignPrimaryTarget(campaign.campaignType ?? ""),
  };
  const totalRating = channelRating(campaign.campaignType ?? "", total);
  total.rating = totalRating.rating;
  total.ratingBasis = totalRating.basis;
  return { rows, total };
}

export function activityResult(activity: MarketingActivity, leads: Lead[], touches: { activityId: string }[], returnByLead?: Map<string, number>) {
  const mine = countedLeads(leads).filter((l) => l.activityId === activity.id);
  return {
    leadsNew: mine.filter((l) => l.category !== "eksisting").length,
    leadsExisting: mine.filter((l) => l.category === "eksisting").length,
    won: mine.filter((l) => l.stage === "menang").length,
    wonValue: mine.filter((l) => l.stage === "menang").reduce((s, l) => s + wonValueNet(l, returnByLead), 0),
    extraTouches: touches.filter((t) => t.activityId === activity.id).length,
    costPerLead: mine.length > 0 ? Math.round(activity.cost / mine.length) : null,
  };
}

export type SubActivityReport = {
  subActivity: string;
  views: number;
  reach: number;
  interactions: number;
  clicks: number;
  cost: number;
  updatedDate: string;
  notes: string;
  hasUpdate: boolean;
  leadsNew: number;
  leadsExisting: number;
  leadsTotal: number;
  won: number;
  wonValue: number;
  conversionPct: number | null;
  costPerLead: number | null;
  costPer1kViews: number | null;
  history: ActivityAwarenessLog[];
};

export type ActivityChannelReport = {
  channel: string;
  cost: number;
  isOrganic: boolean;
  views: number;
  reach: number;
  interactions: number;
  clicks: number;
  leadsNew: number;
  leadsExisting: number;
  leadsTotal: number;
  unassignedLeads: number;
  won: number;
  wonValue: number;
  conversionPct: number | null;
  costPerLead: number | null;
  costPer1kViews: number | null;
  subActivities: SubActivityReport[];
};

export type ActivityReportDetail = {
  activity: MarketingActivity;
  channels: ActivityChannelReport[];
  totalViews: number;
  totalReach: number;
  totalInteractions: number;
  totalClicks: number;
  totalLeads: number;
  totalLeadsNew: number;
  totalLeadsExisting: number;
  totalWon: number;
  totalWonValue: number;
  totalCost: number;
  conversionPct: number | null;
  costPerLead: number | null;
  costPer1kViews: number | null;
};

/**
 * Report hierarkis 3-level per aktivitas:
 * Sub-Kegiatan (Reels, Stories, Broadcast, Status WA, dll.) -> Channel -> Aktivitas Total.
 */
export function activityHierarchicalReport(
  activity: MarketingActivity,
  leads: Lead[],
  awarenessRows: ActivityAwarenessRow[],
  awarenessLogs: ActivityAwarenessLog[] = [],
  returnByLead?: Map<string, number>,
): ActivityReportDetail {
  const mineLeads = countedLeads(leads).filter((l) => l.activityId === activity.id);
  const mineAwareness = awarenessRows.filter((a) => a.activityId === activity.id);
  const mineLogs = awarenessLogs.filter((a) => a.activityId === activity.id);
  const rawChannels = activity.channels?.length
    ? activity.channels
    : [{ channel: activity.channel, types: activity.activityType ? [activity.activityType] : [], cost: activity.cost }];

  // Sertakan juga channel dari lead yang menempel aktivitas ini meski belum tercatat di konfigurasi channel.
  const channelMap = new Map<string, { channel: string; types: string[]; cost: number }>();
  for (const c of rawChannels) {
    channelMap.set(c.channel, { channel: c.channel, types: [...c.types], cost: c.cost });
  }
  for (const l of mineLeads) {
    if (l.source && !channelMap.has(l.source)) {
      channelMap.set(l.source, { channel: l.source, types: l.activitySubType ? [l.activitySubType] : [], cost: 0 });
    } else if (l.source && l.activitySubType) {
      const entry = channelMap.get(l.source)!;
      if (!entry.types.includes(l.activitySubType)) entry.types.push(l.activitySubType);
    }
  }

  const channels: ActivityChannelReport[] = [...channelMap.values()].map((c) => {
    const subNames = c.types.length > 0 ? c.types : ["Umum"];
    const channelLeads = mineLeads.filter((l) => l.source === c.channel);

    const subActivities: SubActivityReport[] = subNames.map((subName) => {
      const dbSub = subName === "Umum" ? "" : subName;
      const aw = mineAwareness.find(
        (a) => a.channel === c.channel && (a.subActivity === subName || (dbSub === "" && a.subActivity === "")),
      );
      const logs = mineLogs
        .filter((a) => a.channel === c.channel && (a.subActivity === subName || (dbSub === "" && a.subActivity === "")))
        .slice(0, 10);
      const subLeads = channelLeads.filter((l) => (l.activitySubType || "") === subName || (dbSub === "" && !(l.activitySubType || "")));
      const views = aw?.views ?? 0;
      const subCost = aw?.cost ?? 0;
      const leadsNew = subLeads.filter((l) => l.category !== "eksisting").length;
      const leadsExisting = subLeads.filter((l) => l.category === "eksisting").length;
      const leadsTotal = subLeads.length;
      const wonLeads = subLeads.filter((l) => l.stage === "menang");
      return {
        subActivity: subName,
        views,
        reach: aw?.reach ?? 0,
        interactions: aw?.interactions ?? 0,
        clicks: aw?.clicks ?? 0,
        cost: subCost,
        updatedDate: aw?.updatedDate ?? "",
        notes: aw?.notes ?? "",
        hasUpdate: Boolean(aw),
        leadsNew,
        leadsExisting,
        leadsTotal,
        won: wonLeads.length,
        wonValue: wonLeads.reduce((s, l) => s + wonValueNet(l, returnByLead), 0),
        conversionPct: views > 0 ? Number(((leadsTotal / views) * 100).toFixed(2)) : null,
        costPerLead: leadsTotal > 0 ? Math.round(subCost / leadsTotal) : null,
        costPer1kViews: views > 0 ? Math.round((subCost / views) * 1000) : null,
        history: logs,
      };
    });

    const sumSubCost = subActivities.reduce((s, x) => s + x.cost, 0);
    const effectiveCost = sumSubCost > 0 ? sumSubCost : c.cost;
    const views = subActivities.reduce((s, x) => s + x.views, 0);
    const reach = subActivities.reduce((s, x) => s + x.reach, 0);
    const interactions = subActivities.reduce((s, x) => s + x.interactions, 0);
    const clicks = subActivities.reduce((s, x) => s + x.clicks, 0);
    const leadsNew = channelLeads.filter((l) => l.category !== "eksisting").length;
    const leadsExisting = channelLeads.filter((l) => l.category === "eksisting").length;
    const leadsTotal = channelLeads.length;
    const assignedCount = subActivities.reduce((s, x) => s + x.leadsTotal, 0);
    const wonLeads = channelLeads.filter((l) => l.stage === "menang");

    return {
      channel: c.channel,
      cost: effectiveCost,
      isOrganic: effectiveCost === 0,
      views,
      reach,
      interactions,
      clicks,
      leadsNew,
      leadsExisting,
      leadsTotal,
      unassignedLeads: Math.max(0, leadsTotal - assignedCount),
      won: wonLeads.length,
      wonValue: wonLeads.reduce((s, l) => s + wonValueNet(l, returnByLead), 0),
      conversionPct: views > 0 ? Number(((leadsTotal / views) * 100).toFixed(2)) : null,
      costPerLead: leadsTotal > 0 ? Math.round(effectiveCost / leadsTotal) : null,
      costPer1kViews: views > 0 ? Math.round((effectiveCost / views) * 1000) : null,
      subActivities,
    };
  });

  const totalViews = channels.reduce((s, c) => s + c.views, 0);
  const totalReach = channels.reduce((s, c) => s + c.reach, 0);
  const totalInteractions = channels.reduce((s, c) => s + c.interactions, 0);
  const totalClicks = channels.reduce((s, c) => s + c.clicks, 0);
  const totalLeads = mineLeads.length;
  const totalLeadsNew = mineLeads.filter((l) => l.category !== "eksisting").length;
  const totalLeadsExisting = mineLeads.filter((l) => l.category === "eksisting").length;
  const wonAll = mineLeads.filter((l) => l.stage === "menang");
  const totalWon = wonAll.length;
  const totalWonValue = wonAll.reduce((s, l) => s + wonValueNet(l, returnByLead), 0);
  const totalCost = channels.reduce((s, c) => s + c.cost, 0);

  return {
    activity,
    channels,
    totalViews,
    totalReach,
    totalInteractions,
    totalClicks,
    totalLeads,
    totalLeadsNew,
    totalLeadsExisting,
    totalWon,
    totalWonValue,
    totalCost,
    conversionPct: totalViews > 0 ? Number(((totalLeads / totalViews) * 100).toFixed(2)) : null,
    costPerLead: totalLeads > 0 ? Math.round(totalCost / totalLeads) : null,
    costPer1kViews: totalViews > 0 ? Math.round((totalCost / totalViews) * 1000) : null,
  };
}

/** KPI Marketing vs Sales terpisah; omzet dihitung satu kali di target perusahaan. */
export function marketingSalesKpi(leads: Lead[], campaignChannels: CampaignChannel[], activities: MarketingActivity[], returnByLead?: Map<string, number>) {
  const counted = countedLeads(leads);
  const program = counted.filter((l) => l.opportunitySource === "program_marketing");
  const personal = counted.filter((l) => l.opportunitySource === "aktivitas_sales");
  const campaignLeads = counted.filter((l) => l.campaignId);
  const campaignSpent = campaignChannels.reduce((s, c) => s + c.spent, 0);
  const activityCost = activities.reduce((s, a) => s + a.cost, 0);
  const won = counted.filter((l) => l.stage === "menang");
  const closed = counted.filter((l) => l.stage === "menang" || l.stage === "kalah");
  return {
    marketing: {
      leadNew: program.filter((l) => l.category !== "eksisting").length,
      leadExisting: program.filter((l) => l.category === "eksisting").length,
      campaignLeads: campaignLeads.length,
      campaignConversion: campaignLeads.length ? Math.round((campaignLeads.filter((l) => l.stage === "menang").length / campaignLeads.length) * 100) : 0,
      costPerLead: program.length ? Math.round((campaignSpent + activityCost) / program.length) : null,
      reactivated: program.filter((l) => l.category === "eksisting" && l.stage === "menang").length,
      awarenessExisting: program.filter((l) => l.category === "eksisting" && !l.campaignId).length,
      campaignExisting: program.filter((l) => l.category === "eksisting" && l.campaignId).length,
    },
    sales: {
      handled: counted.filter((l) => !["baru"].includes(l.stage) || l.touchType === "personal").length,
      personalExisting: personal.filter((l) => l.category === "eksisting").length,
      closingRate: closed.length ? Math.round((won.length / closed.length) * 100) : 0,
      won: won.length,
      wonValue: won.reduce((s, l) => s + wonValueNet(l, returnByLead), 0),
      repeat: counted.filter((l) => l.opportunityType === "beli_lagi" && l.stage === "menang").length,
      upsell: counted.filter((l) => l.opportunityType === "beli_lebih_banyak" && l.stage === "menang").length,
      crossSell: counted.filter((l) => l.opportunityType === "produk_lain" && l.stage === "menang").length,
      referral: counted.filter((l) => l.opportunityType === "referral" && l.stage === "menang").length,
    },
  };
}
