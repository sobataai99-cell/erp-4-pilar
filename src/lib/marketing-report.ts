import type { Campaign, CampaignChannel, Lead, MarketingActivity } from "./data";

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
};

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
      wonValue: wonLeads.reduce((sum, l) => sum + l.value, 0),
      costPerLead: inChannel.length > 0 ? Math.round(spent / inChannel.length) : null,
      recorded: Boolean(rec),
      active: rec?.active ?? true,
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
  };
  return { rows, total };
}

export function activityResult(activity: MarketingActivity, leads: Lead[], touches: { activityId: string }[]) {
  const mine = countedLeads(leads).filter((l) => l.activityId === activity.id);
  return {
    leadsNew: mine.filter((l) => l.category !== "eksisting").length,
    leadsExisting: mine.filter((l) => l.category === "eksisting").length,
    won: mine.filter((l) => l.stage === "menang").length,
    wonValue: mine.filter((l) => l.stage === "menang").reduce((s, l) => s + l.value, 0),
    extraTouches: touches.filter((t) => t.activityId === activity.id).length,
    costPerLead: mine.length > 0 ? Math.round(activity.cost / mine.length) : null,
  };
}

export type ActivityChannelEvaluation = {
  channelId: number;
  channel: string;
  types: string[];
  cost: number;
  /** Jalur awareness (update manual dari platform). */
  views: number; reach: number; interactions: number; clicks: number;
  metricsUpdatedAt: string;
  /** Jalur konversi (dari input lead, Channel Asal = channel ini). */
  leadsIn: number; leadsNew: number; leadsExisting: number;
  won: number; wonValue: number;
  costPerLead: number | null;
  /** Lead per 100 views, persen; null bila views belum di-update. */
  viewsToLeadPct: number | null;
  /** Biaya per 1.000 views; null bila organik / views kosong. */
  costPer1000Views: number | null;
};

/**
 * Evaluasi aktivitas dua jalur per channel (arahan Amir 2026-12-18):
 * awareness/ditonton dari update manual platform, konversi dari input
 * lead yang menempel aktivitas ini dengan Channel Asal channel tersebut.
 * Lead aktivitas ini yang Channel Asal-nya di luar channel aktivitas
 * dihitung terpisah (otherChannelLeads) supaya tidak hilang diam-diam.
 */
export function activityChannelEvaluation(activity: MarketingActivity, leads: Lead[]): {
  rows: ActivityChannelEvaluation[];
  total: ActivityChannelEvaluation;
  otherChannelLeads: number;
} {
  const mine = countedLeads(leads).filter((l) => l.activityId === activity.id);
  const channels = activity.channels ?? [];
  const rows: ActivityChannelEvaluation[] = channels.map((c) => {
    const inChannel = mine.filter((l) => l.source === c.channel);
    const wonLeads = inChannel.filter((l) => l.stage === "menang");
    return {
      channelId: c.id, channel: c.channel, types: c.types, cost: c.cost,
      views: c.views ?? 0, reach: c.reach ?? 0, interactions: c.interactions ?? 0, clicks: c.clicks ?? 0,
      metricsUpdatedAt: c.metricsUpdatedAt ?? "",
      leadsIn: inChannel.length,
      leadsNew: inChannel.filter((l) => l.category !== "eksisting").length,
      leadsExisting: inChannel.filter((l) => l.category === "eksisting").length,
      won: wonLeads.length,
      wonValue: wonLeads.reduce((s, l) => s + l.value, 0),
      costPerLead: inChannel.length > 0 ? Math.round(c.cost / inChannel.length) : null,
      viewsToLeadPct: (c.views ?? 0) > 0 ? (inChannel.length / c.views) * 100 : null,
      costPer1000Views: c.cost > 0 && (c.views ?? 0) > 0 ? Math.round((c.cost / c.views) * 1000) : null,
    };
  });
  const sum = (f: (r: ActivityChannelEvaluation) => number) => rows.reduce((acc, r) => acc + f(r), 0);
  const totalViews = sum((r) => r.views);
  const totalLeads = sum((r) => r.leadsIn);
  const totalCost = sum((r) => r.cost);
  const total: ActivityChannelEvaluation = {
    channelId: 0, channel: "Total aktivitas", types: [], cost: totalCost,
    views: totalViews, reach: sum((r) => r.reach), interactions: sum((r) => r.interactions), clicks: sum((r) => r.clicks),
    metricsUpdatedAt: "",
    leadsIn: totalLeads, leadsNew: sum((r) => r.leadsNew), leadsExisting: sum((r) => r.leadsExisting),
    won: sum((r) => r.won), wonValue: sum((r) => r.wonValue),
    costPerLead: totalLeads > 0 ? Math.round(totalCost / totalLeads) : null,
    viewsToLeadPct: totalViews > 0 ? (totalLeads / totalViews) * 100 : null,
    costPer1000Views: totalCost > 0 && totalViews > 0 ? Math.round((totalCost / totalViews) * 1000) : null,
  };
  const known = new Set(channels.map((c) => c.channel));
  return { rows, total, otherChannelLeads: mine.filter((l) => !known.has(l.source)).length };
}

/** KPI Marketing vs Sales terpisah; omzet dihitung satu kali di target perusahaan. */
export function marketingSalesKpi(leads: Lead[], campaignChannels: CampaignChannel[], activities: MarketingActivity[]) {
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
      wonValue: won.reduce((s, l) => s + l.value, 0),
      repeat: counted.filter((l) => l.opportunityType === "beli_lagi" && l.stage === "menang").length,
      upsell: counted.filter((l) => l.opportunityType === "beli_lebih_banyak" && l.stage === "menang").length,
      crossSell: counted.filter((l) => l.opportunityType === "produk_lain" && l.stage === "menang").length,
      referral: counted.filter((l) => l.opportunityType === "referral" && l.stage === "menang").length,
    },
  };
}
