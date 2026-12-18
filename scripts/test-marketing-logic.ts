/**
 * Uji logic Marketing 2026-12-18: asal-usul lead wajib jelas,
 * aktivitas multi-channel multi-jenis, campaign jenis wajib +
 * perencanaan opsional, biaya satu pintu di aktivitas.
 * Jalankan: npx tsx --env-file=.env.local scripts/test-marketing-logic.ts
 */
import { config } from "dotenv";
config({ path: ".env.local" });
import { eq } from "drizzle-orm";
import { db } from "../src/db";
import * as schema from "../src/db/schema";
import { campaignChannelReport } from "../src/lib/marketing-report";
import { loadMarketingActivities } from "../src/lib/data";

let passed = 0, failed = 0;
function check(name: string, ok: boolean, detail = "") {
  if (ok) { passed++; console.log(`  ✓ ${name}`); }
  else { failed++; console.log(`  ✗ ${name} ${detail}`); }
}

async function main() {
  if (!db) throw new Error("DATABASE_URL belum diisi");
  const { createLead } = await import("../src/app/actions");
  const { createCampaignV2, createMarketingActivity } = await import("../src/app/actions-live");
  const stamp = Date.now().toString().slice(-6);
  const fd = (obj: Record<string, string | string[]>) => {
    const f = new FormData();
    for (const [k, v] of Object.entries(obj)) {
      if (Array.isArray(v)) v.forEach((x) => f.append(k, x));
      else f.set(k, v);
    }
    return f;
  };
  const call = async <T,>(fn: () => Promise<T>): Promise<T | undefined> => {
    try { return await fn(); } catch (e) {
      if (String(e).includes("static generation store missing")) return undefined;
      throw e;
    }
  };
  const leadByPhone = async (phone: string) => (await db!.select().from(schema.leads)).find((l) => l.phone === phone);

  // Campaign tanpa jenis → ditolak; tanpa perencanaan → tersimpan.
  await call(() => createCampaignV2(fd({ name: `Tanpa Jenis ${stamp}` })));
  check("campaign tanpa jenis ditolak", !(await db.select().from(schema.campaigns)).some((c) => c.name === `Tanpa Jenis ${stamp}`));
  await call(() => createCampaignV2(fd({ name: `Campaign Logic ${stamp}`, campaignType: "Promo & Penjualan", targetOmzet: "2000000" })));
  const camp = (await db.select().from(schema.campaigns)).find((c) => c.name === `Campaign Logic ${stamp}`);
  check("campaign jenis wajib + tanpa perencanaan tersimpan", Boolean(camp) && camp!.campaignType === "Promo & Penjualan");
  await call(() => createCampaignV2(fd({
    name: `Campaign Rencana ${stamp}`, campaignType: "Akuisisi Customer Baru",
    use_Instagram: "1", budget_Instagram: "1500000", targetLead_Instagram: "10",
    use_WhatsApp: "1", budget_WhatsApp: "300000", targetLead_WhatsApp: "4",
  })));
  const campPlan = (await db.select().from(schema.campaigns)).find((c) => c.name === `Campaign Rencana ${stamp}`);
  const planRows = campPlan ? await db.select().from(schema.campaignChannels).where(eq(schema.campaignChannels.campaignId, campPlan.id)) : [];
  check("perencanaan opsional tersimpan per channel", planRows.length === 2 && planRows.every((r) => r.spent === 0));

  // Aktivitas multi-channel multi-jenis + biaya per channel.
  await call(() => createMarketingActivity(fd({
    name: `Aktivitas Logic ${stamp}`, category: "Campaign & Promosi", campaignId: campPlan!.id,
    use_Instagram: "1", type_Instagram: ["Reels", "Stories", "Live"], cost_Instagram: "900000",
    use_WhatsApp: "1", type_WhatsApp: ["Status WA"], cost_WhatsApp: "100000",
    use_TikTok: "1", type_TikTok: ["Video Pendek"], cost_TikTok: "0",
  })));
  const act = (await db.select().from(schema.marketingActivities)).find((a) => a.name === `Aktivitas Logic ${stamp}`);
  const actChannels = act ? await db.select().from(schema.marketingActivityChannels).where(eq(schema.marketingActivityChannels.activityId, act.id)) : [];
  check("aktivitas multi-channel tersimpan + total biaya", Boolean(act) && act!.cost === 1000000 && actChannels.length === 3, JSON.stringify(actChannels));
  check("jenis multi-centang per channel tercatat",
    actChannels.find((c) => c.channel === "Instagram")?.activityTypes === "Reels, Stories, Live");
  // Jenis bukan milik channel → ditolak.
  await call(() => createMarketingActivity(fd({
    name: `Aktivitas Salah Jenis ${stamp}`, category: "Campaign & Promosi", campaignId: "",
    use_Instagram: "1", type_Instagram: ["Status WA"], cost_Instagram: "0",
  })));
  check("jenis bukan milik channel ditolak", !(await db.select().from(schema.marketingActivities)).some((a) => a.name === `Aktivitas Salah Jenis ${stamp}`));

  const base = { source: "Instagram", salesEmployeeId: "__tanpa_sales__", notes: `logic ${stamp}` };
  // Tanpa asal-usul → ditolak.
  await call(() => createLead(fd({ ...base, name: `Tanpa Asal ${stamp}`, phone: `081266${stamp}` })));
  check("lead tanpa asal-usul ditolak", !(await leadByPhone(`081266${stamp}`)));
  // Asal aktivitas → campaign terbaca, Program Marketing, Tertarik.
  await call(() => createLead(fd({ ...base, name: `Dari Aktivitas ${stamp}`, phone: `081265${stamp}`, origin: act!.id })));
  const leadAct = await leadByPhone(`081265${stamp}`);
  check("asal aktivitas: campaign terbaca + program marketing + Tertarik",
    leadAct?.campaignId === campPlan!.id && leadAct?.activityId === act!.id && leadAct?.opportunitySource === "program_marketing" && leadAct?.stage === "baru",
    JSON.stringify(leadAct));
  // Bukan aktivitas → datang sendiri, Prospek, tanpa campaign/aktivitas.
  await call(() => createLead(fd({ ...base, source: "Walk-in", name: `Datang Sendiri ${stamp}`, phone: `081264${stamp}`, origin: "__bukan__" })));
  const leadWalk = await leadByPhone(`081264${stamp}`);
  check("bukan aktivitas: datang sendiri + Prospek + tanpa rapot",
    leadWalk?.opportunitySource === "datang_sendiri" && leadWalk?.stage === "kualifikasi" && !leadWalk?.campaignId && !leadWalk?.activityId,
    JSON.stringify(leadWalk));
  // Referral murni → jenis referral.
  const cust = (await db.select().from(schema.customers)).find((c) => c.id !== "CUST-RETAIL");
  await call(() => createLead(fd({ ...base, source: "Referral", name: `Referral Murni ${stamp}`, phone: `081263${stamp}`, origin: "__bukan__", referredByCustomerId: cust!.id })));
  const leadRef = await leadByPhone(`081263${stamp}`);
  check("referral murni: jenis referral + datang sendiri",
    leadRef?.opportunityType === "referral" && leadRef?.opportunitySource === "datang_sendiri" && leadRef?.referredByCustomerId === cust!.id,
    JSON.stringify(leadRef));
  // Lead New personal Sales → Prospek Aktivitas Sales.
  await call(() => createLead(fd({ name: `Personal Baru ${stamp}`, phone: `081262${stamp}`, source: "WhatsApp", salesEmployeeId: "__tanpa_sales__", touchType: "personal", opportunitySource: "aktivitas_sales", notes: `logic ${stamp}` })));
  const leadPersonal = await leadByPhone(`081262${stamp}`);
  check("Lead New personal Sales: Prospek + Aktivitas Sales + New",
    leadPersonal?.stage === "kualifikasi" && leadPersonal?.opportunitySource === "aktivitas_sales" && leadPersonal?.category === "new" && !leadPersonal?.campaignId,
    JSON.stringify(leadPersonal));

  // Rapot rencana vs realisasi: biaya dari aktivitas, TikTok tanpa rencana.
  const activities = await loadMarketingActivities();
  const leads = (await db.select().from(schema.leads)).map((l) => ({
    ...l, campaignId: l.campaignId ?? "", activityId: l.activityId ?? "",
  })) as never[];
  const { rows, total } = campaignChannelReport(
    { id: campPlan!.id, name: campPlan!.name, channel: "", budget: 0, targetOmzet: 0, startDate: "", endDate: "", status: "Aktif" },
    planRows as never[], leads, activities,
  );
  const ig = rows.find((r) => r.channel === "Instagram");
  const tt = rows.find((r) => r.channel === "TikTok");
  check("rapot IG: anggaran rencana vs biaya aktivitas",
    ig?.budget === 1500000 && ig?.spentActivity === 900000 && ig?.remaining === 600000 && ig?.leadsIn === 1, JSON.stringify(ig));
  check("channel jalan tanpa rencana tetap tampil", Boolean(tt) && tt!.recorded === false && tt!.budget === 0);
  check("total biaya rapot dari aktivitas", total.spent === 1000000, String(total.spent));

  // Cleanup
  const myLeads = (await db.select().from(schema.leads)).filter((l) => l.notes.includes(stamp) || l.name.includes(stamp));
  for (const l of myLeads) {
    await db.delete(schema.leadTouches).where(eq(schema.leadTouches.leadId, l.id));
    await db.delete(schema.leads).where(eq(schema.leads.id, l.id));
  }
  if (act) {
    await db.delete(schema.marketingActivityChannels).where(eq(schema.marketingActivityChannels.activityId, act.id));
    await db.delete(schema.marketingActivities).where(eq(schema.marketingActivities.id, act.id));
  }
  for (const c of [camp, campPlan]) {
    if (!c) continue;
    await db.delete(schema.campaignChannels).where(eq(schema.campaignChannels.campaignId, c.id));
    await db.delete(schema.campaigns).where(eq(schema.campaigns.id, c.id));
  }
  const auditRows = await db.select().from(schema.auditLogs);
  for (const row of auditRows.filter((r) => r.note.includes(stamp) || myLeads.some((l) => l.id === r.entity) || [camp?.id, campPlan?.id, act?.id].includes(r.entity))) {
    await db.delete(schema.auditLogs).where(eq(schema.auditLogs.id, row.id));
  }
  const left = (await db.select().from(schema.leads)).filter((l) => l.name.includes(stamp));
  check("cleanup bersih", left.length === 0);
  const dec = (await db.select().from(schema.salesTargets)).find((t) => t.period === "2026-12" && t.targetScope === "perusahaan");
  check("target Desember tetap 35jt (5+30)", dec?.targetNew === 5000000 && dec?.targetExisting === 30000000, JSON.stringify(dec));

  console.log(`\nHasil: ${passed} lulus, ${failed} gagal`);
  if (failed > 0) process.exit(1);
}
main().catch((e) => { console.error(e); process.exit(1); });
