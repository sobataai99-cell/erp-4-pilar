/**
 * Uji paket penilaian Dashboard Campaign 2026-12-18: label
 * SEHAT/PANTAU/BOROS per channel dasarnya Jenis Campaign, ROAS,
 * omzet New/Eksisting, konversi views→lead, biaya/1.000 views.
 * Tanpa kartu/kalimat insight. Murni fungsi report, tanpa DB.
 * Jalankan: npx tsx scripts/test-penilaian-campaign.ts
 */
import { campaignChannelReport, campaignPrimaryTarget, channelRating } from "../src/lib/marketing-report";
import type { Campaign, Lead, MarketingActivity } from "../src/lib/data";
import type { ActivityAwarenessRow } from "../src/lib/awareness";

let passed = 0, failed = 0;
function check(name: string, ok: boolean, detail = "") {
  if (ok) { passed++; console.log(`  ✓ ${name}`); }
  else { failed++; console.log(`  ✗ ${name} ${detail}`); }
}

const campaign = (campaignType: string): Campaign => ({
  id: "CMP-T", name: "Uji", campaignType, channel: "", budget: 0,
  targetOmzet: 10000000, startDate: "", endDate: "", status: "Aktif",
});
const lead = (over: Partial<Lead>): Lead => ({
  id: "LD-T", name: "Uji", source: "Instagram", phone: "", contactHandle: "", email: "",
  address: "", notes: "", stage: "baru", value: 0, campaignId: "CMP-T", customerId: "",
  salesEmployeeId: null, salesNoSales: true, referredByCustomerId: null, createdAt: "",
  category: "new", opportunitySource: "program_marketing", opportunityType: "order_baru",
  activityId: "AKT-T", productId: "", verificationStatus: "", touchType: "non_personal",
  followUpDate: "", lostReason: "", ...over,
});
const activity: MarketingActivity = {
  id: "AKT-T", name: "Reels uji", category: "Campaign & Promosi", campaignId: "CMP-T",
  channel: "Instagram", activityType: "Reels", cost: 900000, notes: "", createdAt: "",
  channels: [{ channel: "Instagram", types: ["Reels"], cost: 900000 }],
  contentUrl: "", screenshotThumb: "",
};
const awareness: ActivityAwarenessRow[] = [{
  id: 1, activityId: "AKT-T", channel: "Instagram", subActivity: "Reels",
  views: 18400, reach: 15000, interactions: 300, clicks: 40, cost: 900000,
  updatedDate: "2026-12-18", notes: "",
}];
const channels = [{ id: 1, campaignId: "CMP-T", channel: "Instagram", activity: "", budget: 1500000, spent: 0, targetLead: 4, active: true }];

// Promo: omzet menang New 3,8jt, biaya 900rb → ROAS 4,22 SEHAT; eksisting masuk belum menang.
const promo = campaignChannelReport(campaign("Promo & Penjualan"), channels, [
  lead({ id: "L1", stage: "menang", value: 3800000 }),
  lead({ id: "L2", category: "eksisting", customerId: "CUST-1" }),
], [activity], awareness);
const pr = promo.rows[0];
check("promo ROAS 4,22", pr.roas === 4.22, String(pr.roas));
check("promo SEHAT", pr.rating === "SEHAT", pr.rating);
check("omzet pisah New/Eksisting", pr.wonValueNew === 3800000 && pr.wonValueExisting === 0 && pr.wonNew === 1 && pr.wonExisting === 0);
check("views dari awareness aktivitas menempel", pr.views === 18400);
check("konversi views→lead 0,01%", pr.conversionPct === 0.01, String(pr.conversionPct));
check("biaya/1.000 views 48913", pr.costPer1kViews === 48913, String(pr.costPer1kViews));
check("total ikut dinilai", promo.total.rating === "SEHAT" && promo.total.roas === 4.22);

// Awareness: views tinggi omzet nol TIDAK boros.
const aw = campaignChannelReport(campaign("Awareness & Brand"), channels, [], [activity], awareness);
check("awareness views tinggi = SEHAT walau omzet 0", aw.rows[0].rating === "SEHAT", aw.rows[0].rating);
// Promo ramai views tanpa lead/pembeli = BOROS.
const promoSepi = campaignChannelReport(campaign("Promo & Penjualan"), channels, [], [activity], awareness);
check("promo ramai views tanpa pembeli = BOROS", promoSepi.rows[0].rating === "BOROS", promoSepi.rows[0].rating);
// Akuisisi: Lead New 2/4 = 50% PANTAU; 4/4 SEHAT.
const ak = campaignChannelReport(campaign("Akuisisi Customer Baru"), channels, [lead({ id: "A1" }), lead({ id: "A2" })], [activity], awareness);
check("akuisisi 2/4 Lead New = PANTAU", ak.rows[0].rating === "PANTAU", ak.rows[0].rating);
// Reaktivasi: eksisting menang = SEHAT; hanya masuk = PANTAU.
const re = campaignChannelReport(campaign("Reaktivasi Customer Lama"), channels, [
  lead({ id: "R1", category: "eksisting", customerId: "C1", stage: "menang", value: 2000000 }),
], [activity], awareness);
check("reaktivasi eksisting menang = SEHAT", re.rows[0].rating === "SEHAT", re.rows[0].rating);
// Referral: lead referral menang = SEHAT.
const rf = campaignChannelReport(campaign("Referral"), channels, [
  lead({ id: "F1", opportunityType: "referral", stage: "menang", value: 1000000 }),
], [activity], awareness);
check("referral menang = SEHAT + terhitung", rf.rows[0].rating === "SEHAT" && rf.rows[0].referralWon === 1);
// Belum ada data = PANTAU belum ada data, bukan BOROS.
const kosong = channelRating("Promo & Penjualan", {
  spent: 0, views: 0, reach: 0, interactions: 0, clicks: 0, targetLead: 0,
  leadsIn: 0, leadsNew: 0, leadsExisting: 0, won: 0, wonValue: 0, wonNew: 0,
  wonExisting: 0, wonValueExisting: 0, referralLeads: 0, referralWon: 0, roas: null,
});
check("belum ada data = PANTAU", kosong.rating === "PANTAU" && kosong.basis.includes("belum ada data"));
check("penentu capaian per jenis", campaignPrimaryTarget("Awareness & Brand").includes("Views") && campaignPrimaryTarget("Promo & Penjualan").includes("ROAS"));

console.log(`\n${passed} lolos, ${failed} gagal`);
if (failed > 0) process.exit(1);
