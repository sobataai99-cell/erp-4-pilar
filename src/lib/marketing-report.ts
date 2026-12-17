import type { Campaign, CampaignChannel, Lead, MarketingActivity } from "./data";

/** Lead yang dihitung rapot/KPI: terverifikasi saja. */
export function countedLeads(leads: Lead[]): Lead[] {
  return leads.filter((l) => l.verificationStatus !== "perlu_verifikasi");
}

export type ChannelReport = {
  channel: string;
  activity: string;
  budget: number;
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

/** Rapot per channel campaign; lead channel belum dicatat tetap tampil. */
export function campaignChannelReport(
  campaign: Campaign,
  channels: CampaignChannel[],
  leads: Lead[],
): { rows: ChannelReport[]; total: ChannelReport } {
  const mine = countedLeads(leads).filter((l) => l.campaignId === campaign.id);
  const recorded = channels.filter((c) => c.campaignId === campaign.id);
  const names = new Set<string>([...recorded.map((c) => c.channel), ...mine.map((l) => l.source)]);
  const rows: ChannelReport[] = [...names].map((channel) => {
    const rec = recorded.find((c) => c.channel === channel);
    const inChannel = mine.filter((l) => l.source === channel);
    const wonLeads = inChannel.filter((l) => l.stage === "menang");
    const spent = rec?.spent ?? 0;
    return {
      channel,
      activity: rec?.activity ?? "",
      budget: rec?.budget ?? 0,
      spent,
      remaining: (rec?.budget ?? 0) - spent,
      targetLead: rec?.targetLead ?? 0,
      leadsIn: inChannel.length,
      leadsNew: inChannel.filter((l) => l.category !== "eksisting").length,
      leadsExisting: inChannel.filter((l) => l.category === "eksisting").length,
      won: wonLeads.length,
      wonValue: wonLeads.reduce((s, l) => s + l.value, 0),
      costPerLead: rec && inChannel.length > 0 ? Math.round(spent / inChannel.length) : null,
      recorded: Boolean(rec),
      active: rec?.active ?? true,
    };
  }).sort((a, b) => a.channel.localeCompare(b.channel, "id"));
  const sum = (f: (r: ChannelReport) => number) => rows.reduce((s, r) => s + f(r), 0);
  const total: ChannelReport = {
    channel: "Total campaign", activity: "",
    budget: sum((r) => r.budget), spent: sum((r) => r.spent), remaining: sum((r) => r.remaining),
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
