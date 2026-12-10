/**
 * Uji hitung Dashboard 7 Jurus (murni fungsi, tanpa ubah data).
 * Jalankan:  npx tsx --env-file=.env.local scripts/test-tujuh-jurus.ts
 * Menguji computeTujuhJurus lawan database asli (periode 2026-12) +
 * kasus sintetis (konversi antar tahap, repeat, campaign tanpa lead,
 * tanpa target, data kosong).
 */
import { loadLeads, loadCustomers, loadSalesOrders, loadQuotations, loadCampaigns, loadTargets } from "../src/lib/data";
import { getMemberData } from "../src/app/actions-member";
import { computeTujuhJurus } from "../src/lib/tujuh-jurus";
import type { Lead, Customer, SalesOrder, Quotation, Campaign, SalesTarget } from "../src/lib/data";

let passed = 0;
let failed = 0;
function check(name: string, ok: boolean, detail = "") {
  if (ok) {
    passed++;
    console.log(`  ✓ ${name}`);
  } else {
    failed++;
    console.log(`  ✗ ${name} ${detail}`);
  }
}

const empty = { leads: [] as Lead[], customers: [] as Customer[], salesOrders: [] as SalesOrder[], quotations: [] as Quotation[], campaigns: [] as Campaign[], targets: [] as SalesTarget[], members: [], vouchers: [] };

async function main() {
  console.log("1) Data hidup — periode 2026-12");
  const [leads, customers, salesOrders, quotations, campaigns, targets, memberData] = await Promise.all([
    loadLeads(),
    loadCustomers(),
    loadSalesOrders(),
    loadQuotations(),
    loadCampaigns(),
    loadTargets(),
    getMemberData(),
  ]);
  const d = computeTujuhJurus({ leads, customers, salesOrders, quotations, campaigns, targets, members: memberData.members, vouchers: memberData.vouchers, period: "2026-12" });
  check("periode 2026-12", d.period === "2026-12");
  check("5 lead, semua Baru Rp67.500.000", leads.length === 5 && d.akuisisi[0].count === 5 && d.akuisisi[0].value === 67500000, `dapat ${d.akuisisi[0].count} orang Rp${d.akuisisi[0].value}`);
  check("tahap lain 0 orang", d.akuisisi.slice(1).every((s) => s.count === 0));
  check("omzet Des 2026 Rp4.500.000 (SO-002 by tanggal kirim)", d.monthActual === 4500000, `dapat Rp${d.monthActual}`);
  check("target Des 2026 Rp25.000.000, pencapaian 18%", d.monthTarget === 25000000 && d.monthPct === 18, `target Rp${d.monthTarget} pct ${d.monthPct}`);
  check("konversi Baru→Kualifikasi 0% (0 dari 5 pindah)", d.akuisisi[1].conversionFromPrev === 0 && d.akuisisi[1].conversionNote === "0 dari 5 lead pindah tahap", `dapat ${d.akuisisi[1].conversionFromPrev} ${d.akuisisi[1].conversionNote}`);
  check("konversi tahap kosong = null", d.akuisisi.slice(2).every((s) => s.conversionFromPrev === null));
  check("win rate null (belum ada menang/kalah)", d.pipeline.summary.winRate === null);
  check("pembeli 3, repeat 2, repeatRate 67%", d.retensi.buyers === 3 && d.retensi.repeatCustomers === 2 && d.retensi.repeatRate === 67, `dapat ${d.retensi.buyers}/${d.retensi.repeatCustomers}/${d.retensi.repeatRate}`);
  check("rata-rata transaksi Rp13.700.000", d.retensi.avgTransactionValue === 13700000, `dapat ${d.retensi.avgTransactionValue}`);
  check("frekuensi 1,67x, pemasukan per pelanggan Rp22.833.333", d.retensi.frequency === 1.67 && d.retensi.revenuePerCustomer === 22833333, `dapat ${d.retensi.frequency} / ${d.retensi.revenuePerCustomer}`);
  check("unit per transaksi 18", d.retensi.unitsPerTransaction === 18);
  check("pemasukan dari repeat 63%", d.retensi.repeatRevenueShare === 63, `dapat ${d.retensi.repeatRevenueShare}`);
  const wa = d.perSource.find((s) => s.source === "WhatsApp");
  check("WhatsApp: 1 lead, 2 order, Rp34.000.000, 50%", wa?.leads === 1 && wa?.orders === 2 && wa?.orderValue === 34000000 && wa?.orderShare === 50, JSON.stringify(wa));
  const pameran = d.perSource.find((s) => s.source === "Pameran");
  check("Pameran: 1 lead, 1 order, Rp25.500.000, 37%", pameran?.leads === 1 && pameran?.orders === 1 && pameran?.orderValue === 25500000 && pameran?.orderShare === 37, JSON.stringify(pameran));
  check("2 campaign, 1 aktif, total budget Rp13.000.000", d.campaigns.length === 2 && d.activeCampaigns === 1 && d.totalCampaignBudget === 13000000);
  const c1 = d.campaigns.find((c) => c.id === "CMP-001");
  check("CMP-001: 2 lead, biaya per lead Rp2.500.000", c1?.leads === 2 && c1?.costPerLead === 2500000, JSON.stringify(c1));
  const c2 = d.campaigns.find((c) => c.id === "CMP-002");
  check("CMP-002: 1 lead, biaya per lead Rp8.000.000", c2?.leads === 1 && c2?.costPerLead === 8000000, JSON.stringify(c2));
  check("referral 1 lead (Referensi) Rp4.500.000, 20%", d.referralLeads === 1 && d.referralValue === 4500000 && d.referralShare === 20, `dapat ${d.referralLeads} Rp${d.referralValue} ${d.referralShare}%`);
  check("member 3, poin 6.400, tier Silver/Regular/Gold", d.members.count === 3 && d.members.totalPoints === 6400 && d.members.byTier.Silver === 1 && d.members.byTier.Gold === 1, JSON.stringify(d.members));
  check("voucher aktif 3", d.activeVouchers === 3);

  console.log("2) Kasus sintetis — konversi antar tahap");
  const synLeads: Lead[] = [
    { id: "L1", name: "A", source: "WhatsApp", phone: "", email: "", address: "", notes: "", stage: "baru", value: 100, campaignId: "", customerId: "" },
    { id: "L2", name: "B", source: "WhatsApp", phone: "", email: "", address: "", notes: "", stage: "baru", value: 100, campaignId: "", customerId: "" },
    { id: "L3", name: "C", source: "Instagram", phone: "", email: "", address: "", notes: "", stage: "kualifikasi", value: 100, campaignId: "", customerId: "" },
    { id: "L4", name: "D", source: "Instagram", phone: "", email: "", address: "", notes: "", stage: "kualifikasi", value: 100, campaignId: "", customerId: "" },
    { id: "L5", name: "E", source: "TikTok", phone: "", email: "", address: "", notes: "", stage: "penawaran", value: 100, campaignId: "", customerId: "" },
    { id: "L6", name: "F", source: "TikTok", phone: "", email: "", address: "", notes: "", stage: "menang", value: 100, campaignId: "", customerId: "" },
    { id: "L7", name: "G", source: "Walk-in", phone: "", email: "", address: "", notes: "", stage: "kalah", value: 100, campaignId: "", customerId: "" },
  ];
  const syn = computeTujuhJurus({ ...empty, leads: synLeads, period: "2026-12" });
  check("Baru→Kualifikasi 67% (4 dari 6)", syn.akuisisi[1].conversionFromPrev === 67, `dapat ${syn.akuisisi[1].conversionFromPrev}`);
  check("Kualifikasi→Penawaran 50% (2 dari 4)", syn.akuisisi[2].conversionFromPrev === 50, `dapat ${syn.akuisisi[2].conversionFromPrev}`);
  check("Penawaran→Negosiasi 50% (1 dari 2)", syn.akuisisi[3].conversionFromPrev === 50, `dapat ${syn.akuisisi[3].conversionFromPrev}`);
  check("Negosiasi→Menang 100% (1 dari 1)", syn.akuisisi[4].conversionFromPrev === 100, `dapat ${syn.akuisisi[4].conversionFromPrev}`);
  check("win rate 50% (1 menang / 1 menang + 1 kalah)", syn.pipeline.summary.winRate === 50);

  console.log("3) Kasus sintetis — repeat, ATV, campaign tanpa lead, tanpa target");
  const syn2 = computeTujuhJurus({
    ...empty,
    customers: [
      { id: "C1", name: "Satu", contact: "", phone: "", email: "", address: "", source: "WhatsApp", notes: "" },
      { id: "C2", name: "Dua", contact: "", phone: "", email: "", address: "", source: "Instagram", notes: "" },
    ],
    salesOrders: [
      { id: "S1", customerId: "C1", customerName: "Satu", quotationId: "", status: "selesai", total: 10000000, deliveryDate: "2026-12-05", items: [{ productId: "P1", productName: "X", qty: 2, price: 5000000, subtotal: 10000000 }] },
      { id: "S2", customerId: "C1", customerName: "Satu", quotationId: "", status: "selesai", total: 20000000, deliveryDate: "2026-12-20", items: [{ productId: "P1", productName: "X", qty: 4, price: 5000000, subtotal: 20000000 }] },
      { id: "S3", customerId: "C2", customerName: "Dua", quotationId: "", status: "selesai", total: 5000000, deliveryDate: "2026-11-10", items: [{ productId: "P1", productName: "X", qty: 1, price: 5000000, subtotal: 5000000 }] },
    ],
    campaigns: [{ id: "K1", name: "Tanpa lead", channel: "TikTok", budget: 1000000, startDate: "2026-12-01", endDate: "2026-12-31", status: "Aktif" }],
    period: "2026-12",
  });
  check("repeat 1 dari 2 pembeli = 50%", syn2.retensi.repeatCustomers === 1 && syn2.retensi.repeatRate === 50);
  check("ATV Rp11.666.667 (35jt / 3 SO)", syn2.retensi.avgTransactionValue === 11666667, `dapat ${syn2.retensi.avgTransactionValue}`);
  check("frekuensi 1,5x", syn2.retensi.frequency === 1.5, `dapat ${syn2.retensi.frequency}`);
  check("pemasukan dari repeat 86% (30jt / 35jt)", syn2.retensi.repeatRevenueShare === 86, `dapat ${syn2.retensi.repeatRevenueShare}`);
  check("omzet Des Rp30.000.000 (SO Nov tidak masuk)", syn2.monthActual === 30000000, `dapat ${syn2.monthActual}`);
  check("tanpa target: monthPct null", syn2.monthTarget === 0 && syn2.monthPct === null);
  check("campaign tanpa lead: costPerLead null", syn2.campaigns[0].costPerLead === null);

  console.log("4) Data kosong");
  const nol = computeTujuhJurus({ ...empty, period: "2026-12" });
  check("semua nol/null tanpa crash", nol.akuisisi.every((s) => s.count === 0 && s.conversionFromPrev === null) && nol.retensi.buyers === 0 && nol.retensi.avgTransactionValue === null && nol.monthPct === null && nol.referralLeads === 0);

  console.log(`\nHasil: ${passed} lolos, ${failed} gagal.`);
  if (failed > 0) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
