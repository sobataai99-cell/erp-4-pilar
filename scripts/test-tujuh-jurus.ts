/**
 * Uji hitung Dashboard Distribusi Target Omzet (murni fungsi, tanpa ubah data).
 * Jalankan:  npx tsx --env-file=.env.local scripts/test-tujuh-jurus.ts
 * Menguji computeTujuhJurus lawan database asli (periode 2026-12) +
 * kasus sintetis (konversi New Customer, repeat, dedup SO-dari-POS,
 * Pelanggan Retail, New vs Eksisting seumur hidup, pembagian target,
 * data kosong).
 */
import { loadLeads, loadCustomers, loadSalesOrders, loadPosSales, loadQuotations, loadCampaigns, loadTargets } from "../src/lib/data";
import { getMemberData } from "../src/app/actions-member";
import { computeTujuhJurus } from "../src/lib/tujuh-jurus";
import type { Lead, Customer, SalesOrder, PosSale, Quotation, Campaign, SalesTarget } from "../src/lib/data";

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

const empty = {
  leads: [] as Lead[],
  customers: [] as Customer[],
  salesOrders: [] as SalesOrder[],
  posSales: [] as PosSale[],
  quotations: [] as Quotation[],
  campaigns: [] as Campaign[],
  targets: [] as SalesTarget[],
  members: [] as { customerId: string; tier: string; pointsBalance: number; totalSpent: number }[],
  vouchers: [] as { active: boolean }[],
};

function mkLead(id: string, stage: string, value: number, source = "WhatsApp"): Lead {
  return { id, name: id, source, phone: "", contactHandle: "", email: "", address: "", notes: "", stage, value, campaignId: "", customerId: "", createdAt: "" };
}

async function main() {
  console.log("1) Data hidup — periode 2026-12");
  const [leads, customers, salesOrders, posSales, quotations, campaigns, targets, memberData] = await Promise.all([
    loadLeads(),
    loadCustomers(),
    loadSalesOrders(),
    loadPosSales(),
    loadQuotations(),
    loadCampaigns(),
    loadTargets(),
    getMemberData(),
  ]);
  const d = computeTujuhJurus({ leads, customers, salesOrders, posSales, quotations, campaigns, targets, members: memberData.members, vouchers: memberData.vouchers, period: "2026-12" });
  check("periode 2026-12", d.period === "2026-12");
  check("4 pelanggan (3 + Pelanggan Retail)", customers.length === 4 && customers.some((c) => c.id === "CUST-RETAIL"), `dapat ${customers.length}`);
  check("POS masih kosong", posSales.length === 0);
  // New Customer
  const nc = d.newCustomer.steps;
  check(`Lead masuk ${leads.length} orang Rp67.500.000`, nc[0].key === "masuk" && nc[0].count === leads.length && nc[0].value === 67500000, `dapat ${nc[0].count} Rp${nc[0].value}`);
  check("Warm 0, Hot 0 (pecahan Penawaran 0, Negosiasi 0)", nc[1].count === 0 && nc[2].count === 0 && nc[2].breakdown?.[0].count === 0 && nc[2].breakdown?.[1].count === 0);
  check("Sukses 0, Gagal 0", nc[3].count === 0 && nc[4].count === 0);
  check(`konversi masuk→warm 0% (0 dari ${leads.length} lead pindah tahap)`, nc[1].conversionFromPrev === 0 && nc[1].conversionNote === `0 dari ${leads.length} lead pindah tahap`, `dapat ${nc[1].conversionFromPrev} ${nc[1].conversionNote}`);
  check("konversi warm/hot kosong = null", nc[2].conversionFromPrev === null && nc[3].conversionFromPrev === null);
  check("win rate null (belum ada menang/kalah)", d.pipeline.summary.winRate === null);
  // Realisasi bulan berjalan
  check("omzet Des 2026 Rp4.500.000 (SO-002 by tanggal kirim)", d.monthActual === 4500000, `dapat Rp${d.monthActual}`);
  check("realisasi New Des Rp4.500.000, Eksisting Rp0, Retail Rp0", d.monthNewActual === 4500000 && d.monthExistingActual === 0 && d.monthRetailActual === 0, `dapat New ${d.monthNewActual} Eks ${d.monthExistingActual} Ret ${d.monthRetailActual}`);
  check("target Des 2026 Rp25.000.000, pencapaian 18%", d.monthTarget === 25000000 && d.monthPct === 18, `target Rp${d.monthTarget} pct ${d.monthPct}`);
  const t12 = targets.find((t) => t.period === "2026-12");
  const splitExpected = (t12?.targetNew ?? 0) + (t12?.targetExisting ?? 0) > 0;
  check("pembagian target sesuai database", d.splitFilled === splitExpected && d.targetNew === (t12?.targetNew ?? 0) && d.targetExisting === (t12?.targetExisting ?? 0), `split ${d.splitFilled} new ${d.targetNew} eks ${d.targetExisting}`);
  const expNewPct = (t12?.targetNew ?? 0) > 0 ? Math.round((d.monthNewActual / (t12?.targetNew ?? 1)) * 100) : null;
  const expEksPct = (t12?.targetExisting ?? 0) > 0 ? Math.round((d.monthExistingActual / (t12?.targetExisting ?? 1)) * 100) : null;
  check("pencapaian target New/Eksisting sesuai pembagian", d.monthNewPct === expNewPct && d.monthExistingPct === expEksPct, `new ${d.monthNewPct}% eks ${d.monthExistingPct}%`);
  // Eksisting
  const e = d.eksisting;
  check("pembeli 3, repeat 2, repeatRate 67%", e.buyers === 3 && e.repeatCustomers === 2 && e.repeatRate === 67, `dapat ${e.buyers}/${e.repeatCustomers}/${e.repeatRate}`);
  check("rata-rata transaksi Rp13.700.000", e.avgTransactionValue === 13700000, `dapat ${e.avgTransactionValue}`);
  check("frekuensi 1,67x, pemasukan per pelanggan Rp22.833.333", e.frequency === 1.67 && e.revenuePerCustomer === 22833333, `dapat ${e.frequency} / ${e.revenuePerCustomer}`);
  check("unit per transaksi 18", e.unitsPerTransaction === 18, `dapat ${e.unitsPerTransaction}`);
  check("pemasukan dari repeat 63%", e.repeatRevenueShare === 63, `dapat ${e.repeatRevenueShare}`);
  check("SO Rp68.500.000, POS Rp0, Retail 0 struk Rp0", e.soRevenue === 68500000 && e.posRevenue === 0 && e.retail.count === 0 && e.retail.revenue === 0, `dapat SO ${e.soRevenue} POS ${e.posRevenue} retail ${e.retail.count}/${e.retail.revenue}`);
  check("3 pembeli adalah member", e.memberBuyers === 3, `dapat ${e.memberBuyers}`);
  const wa = d.perSource.find((s) => s.source === "WhatsApp");
  check("WhatsApp: 1 lead, 2 order, Rp34.000.000, 50%", wa?.leads === 1 && wa?.orders === 2 && wa?.orderValue === 34000000 && wa?.orderShare === 50, JSON.stringify(wa));
  const pameran = d.perSource.find((s) => s.source === "Pameran");
  check("Pameran: 1 lead, 1 order, Rp25.500.000, 37%", pameran?.leads === 1 && pameran?.orders === 1 && pameran?.orderValue === 25500000 && pameran?.orderShare === 37, JSON.stringify(pameran));
  check("2 campaign, 1 aktif, total budget Rp13.000.000", d.campaigns.length === 2 && d.activeCampaigns === 1 && d.totalCampaignBudget === 13000000);
  const c1 = d.campaigns.find((c) => c.id === "CMP-001");
  check("CMP-001: 2 lead, biaya per lead Rp2.500.000", c1?.leads === 2 && c1?.costPerLead === 2500000, JSON.stringify(c1));
  const c2 = d.campaigns.find((c) => c.id === "CMP-002");
  check("CMP-002: 1 lead, biaya per lead Rp8.000.000", c2?.leads === 1 && c2?.costPerLead === 8000000, JSON.stringify(c2));
  check(`referral 1 lead (Referensi) Rp4.500.000, ${Math.round((1 / leads.length) * 100)}%`, d.referralLeads === 1 && d.referralValue === 4500000 && d.referralShare === Math.round((1 / leads.length) * 100), `dapat ${d.referralLeads} Rp${d.referralValue} ${d.referralShare}%`);
  check("member 3, poin 6.400, tier Silver/Regular/Gold", d.members.count === 3 && d.members.totalPoints === 6400 && d.members.byTier.Silver === 1 && d.members.byTier.Gold === 1, JSON.stringify(d.members));
  check("voucher aktif 3", d.activeVouchers === 3);

  console.log("2) Kasus sintetis — konversi New Customer");
  const synLeads = [mkLead("L1", "baru", 100), mkLead("L2", "baru", 100), mkLead("L3", "kualifikasi", 100, "Instagram"), mkLead("L4", "kualifikasi", 100, "Instagram"), mkLead("L5", "penawaran", 100, "TikTok"), mkLead("L6", "menang", 100, "TikTok"), mkLead("L7", "kalah", 100, "Walk-in")];
  const syn = computeTujuhJurus({ ...empty, leads: synLeads, period: "2026-12" });
  const s = syn.newCustomer.steps;
  check("masuk 2, warm 2, hot 1 (Penawaran 1, Negosiasi 0), sukses 1, gagal 1", s[0].count === 2 && s[1].count === 2 && s[2].count === 1 && s[2].breakdown?.[0].count === 1 && s[2].breakdown?.[1].count === 0 && s[3].count === 1 && s[4].count === 1, JSON.stringify(s.map((x) => x.count)));
  check("masuk→warm 67% (4 dari 6)", s[1].conversionFromPrev === 67, `dapat ${s[1].conversionFromPrev}`);
  check("warm→hot 50% (2 dari 4)", s[2].conversionFromPrev === 50, `dapat ${s[2].conversionFromPrev}`);
  check("hot→sukses 50% (1 dari 2)", s[3].conversionFromPrev === 50, `dapat ${s[3].conversionFromPrev}`);
  check("win rate 50% (1 menang / 1 menang + 1 kalah)", syn.pipeline.summary.winRate === 50);

  console.log("3) Kasus sintetis — repeat, ATV, campaign tanpa lead, tanpa target");
  const syn2 = computeTujuhJurus({
    ...empty,
    customers: [
      { id: "C1", name: "Satu", contact: "", phone: "", email: "", address: "", source: "WhatsApp", notes: "" },
      { id: "C2", name: "Dua", contact: "", phone: "", email: "", address: "", source: "Instagram", notes: "" },
    ],
    salesOrders: [
      { id: "S1", customerId: "C1", customerName: "Satu", quotationId: "", status: "selesai", total: 10000000, deliveryDate: "2026-12-05", createdAt: "2026-12-05", items: [{ productId: "P1", productName: "X", qty: 2, price: 5000000, subtotal: 10000000 }] },
      { id: "S2", customerId: "C1", customerName: "Satu", quotationId: "", status: "selesai", total: 20000000, deliveryDate: "2026-12-20", createdAt: "2026-12-20", items: [{ productId: "P1", productName: "X", qty: 4, price: 5000000, subtotal: 20000000 }] },
      { id: "S3", customerId: "C2", customerName: "Dua", quotationId: "", status: "selesai", total: 5000000, deliveryDate: "2026-11-10", createdAt: "2026-11-10", items: [{ productId: "P1", productName: "X", qty: 1, price: 5000000, subtotal: 5000000 }] },
    ],
    campaigns: [{ id: "K1", name: "Tanpa lead", channel: "TikTok", budget: 1000000, startDate: "2026-12-01", endDate: "2026-12-31", status: "Aktif" }],
    targets: [{ id: 1, period: "2026-12", ownerName: "Agus", target: 30000000, targetNew: 10000000, targetExisting: 20000000 }],
    period: "2026-12",
  });
  check("repeat 1 dari 2 pembeli = 50%", syn2.eksisting.repeatCustomers === 1 && syn2.eksisting.repeatRate === 50);
  check("ATV Rp11.666.667 (35jt / 3 SO)", syn2.eksisting.avgTransactionValue === 11666667, `dapat ${syn2.eksisting.avgTransactionValue}`);
  check("frekuensi 1,5x", syn2.eksisting.frequency === 1.5, `dapat ${syn2.eksisting.frequency}`);
  check("pemasukan dari repeat 86% (30jt / 35jt)", syn2.eksisting.repeatRevenueShare === 86, `dapat ${syn2.eksisting.repeatRevenueShare}`);
  check("omzet Des Rp30.000.000 (SO Nov tidak masuk)", syn2.monthActual === 30000000, `dapat ${syn2.monthActual}`);
  check("New Des Rp10.000.000 (S1 transaksi pertama C1), Eksisting Rp20.000.000 (S2)", syn2.monthNewActual === 10000000 && syn2.monthExistingActual === 20000000, `dapat New ${syn2.monthNewActual} Eks ${syn2.monthExistingActual}`);
  check("pembagian target terisi: New 100% (10/10jt), Eksisting 100% (20/20jt)", syn2.splitFilled === true && syn2.monthNewPct === 100 && syn2.monthExistingPct === 100, `dapat ${syn2.monthNewPct}/${syn2.monthExistingPct}`);
  check("campaign tanpa lead: costPerLead null", syn2.campaigns[0].costPerLead === null);

  console.log("4) Kasus sintetis — dedup SO-dari-POS, Retail, New seumur hidup");
  const syn3 = computeTujuhJurus({
    ...empty,
    customers: [
      { id: "C1", name: "Satu", contact: "", phone: "", email: "", address: "", source: "WhatsApp", notes: "" },
      { id: "C2", name: "Dua", contact: "", phone: "", email: "", address: "", source: "Instagram", notes: "" },
    ],
    salesOrders: [
      { id: "S1", customerId: "C1", customerName: "Satu", quotationId: "", status: "selesai", total: 10000000, deliveryDate: "2026-11-05", createdAt: "2026-11-05", items: [{ productId: "P1", productName: "X", qty: 2, price: 5000000, subtotal: 10000000 }] },
      { id: "S2", customerId: "C1", customerName: "Satu", quotationId: "", status: "selesai", total: 20000000, deliveryDate: "", createdAt: "2026-12-20", items: [{ productId: "P1", productName: "X", qty: 4, price: 5000000, subtotal: 20000000 }] },
      // SO dari POS — harus dihitung lewat baris POS-nya, bukan dua kali.
      { id: "S9", customerId: "C1", customerName: "Satu", quotationId: "", status: "selesai", total: 7000000, deliveryDate: "", createdAt: "2026-12-10", items: [{ productId: "P1", productName: "X", qty: 1, price: 7000000, subtotal: 7000000 }] },
    ],
    posSales: [
      { id: "P1", customerId: "C2", memberId: null, total: 5000000, createdAt: "2026-12-03", salesOrderId: "", units: 3 },
      { id: "P2", customerId: "C1", memberId: null, total: 7000000, createdAt: "2026-12-10", salesOrderId: "S9", units: 1 },
      // Tanpa pelanggan (customerId kosong di baris lama) = Pelanggan Retail.
      { id: "P3", customerId: null, memberId: null, total: 3000000, createdAt: "2026-12-12", salesOrderId: "", units: 2 },
    ],
    members: [{ customerId: "C1", tier: "Silver", pointsBalance: 100, totalSpent: 37000000 }],
    targets: [{ id: 1, period: "2026-12", ownerName: "Agus", target: 35000000, targetNew: 5000000, targetExisting: 30000000 }],
    period: "2026-12",
  });
  check("SO-dari-POS tidak ganda: total transaksi bernama 4 (bukan 5)", syn3.eksisting.totalOrders === 4, `dapat ${syn3.eksisting.totalOrders}`);
  check("total pemasukan bernama Rp42.000.000 (10+20+5+7jt)", syn3.eksisting.totalRevenue === 42000000, `dapat ${syn3.eksisting.totalRevenue}`);
  check("SO Rp30.000.000, POS Rp12.000.000", syn3.eksisting.soRevenue === 30000000 && syn3.eksisting.posRevenue === 12000000, `dapat SO ${syn3.eksisting.soRevenue} POS ${syn3.eksisting.posRevenue}`);
  check("Retail 1 struk Rp3.000.000, bukan pembeli", syn3.eksisting.retail.count === 1 && syn3.eksisting.retail.revenue === 3000000 && syn3.eksisting.buyers === 2, `dapat retail ${syn3.eksisting.retail.count}/${syn3.eksisting.retail.revenue} buyers ${syn3.eksisting.buyers}`);
  check("Des: New Rp5.000.000 (P1 pertama C2), Eksisting Rp7.000.000 (hanya P2 — S2 tanpa tanggal kirim tidak masuk bulan), Retail Rp3.000.000, total Rp15.000.000", syn3.monthNewActual === 5000000 && syn3.monthExistingActual === 7000000 && syn3.monthRetailActual === 3000000 && syn3.monthActual === 15000000, `dapat New ${syn3.monthNewActual} Eks ${syn3.monthExistingActual} Ret ${syn3.monthRetailActual} tot ${syn3.monthActual}`);
  check("C1 yang pertama belinya Nov tetap Eksisting di Des (bukan New lagi)", syn3.monthNewActual === 5000000, `dapat New ${syn3.monthNewActual}`);
  check("SO tanpa tanggal kirim (S2) bukan transaksi pertama siapa pun dan tidak masuk bulan", syn3.monthExistingActual === 7000000 && syn3.eksisting.soRevenue === 30000000, `dapat Eks ${syn3.monthExistingActual} SO ${syn3.eksisting.soRevenue}`);
  check("repeat 1 dari 2 = 50%, ATV Rp10.500.000, frekuensi 2x, per pelanggan Rp21.000.000", syn3.eksisting.repeatCustomers === 1 && syn3.eksisting.repeatRate === 50 && syn3.eksisting.avgTransactionValue === 10500000 && syn3.eksisting.frequency === 2 && syn3.eksisting.revenuePerCustomer === 21000000, JSON.stringify(syn3.eksisting));
  check("repeat revenue 88% (37jt / 42jt)", syn3.eksisting.repeatRevenueShare === 88, `dapat ${syn3.eksisting.repeatRevenueShare}`);
  check("unit per transaksi 2,5 (10 unit / 4 transaksi)", syn3.eksisting.unitsPerTransaction === 2.5, `dapat ${syn3.eksisting.unitsPerTransaction}`);
  check("pembagian target: New 100% (5/5jt), Eksisting 23% (7/30jt), total 43% (15/35jt)", syn3.monthNewPct === 100 && syn3.monthExistingPct === 23 && syn3.monthPct === 43, `dapat ${syn3.monthNewPct}/${syn3.monthExistingPct}/${syn3.monthPct}`);
  check("memberBuyers 1 (C1)", syn3.eksisting.memberBuyers === 1, `dapat ${syn3.eksisting.memberBuyers}`);
  const posRetail = syn3.perSource.find((s) => s.source === "POS Retail");
  check("kanal POS Retail: 0 lead, 1 order, Rp3.000.000", posRetail?.leads === 0 && posRetail?.orders === 1 && posRetail?.orderValue === 3000000, JSON.stringify(posRetail));

  console.log("5) Data kosong");
  const nol = computeTujuhJurus({ ...empty, period: "2026-12" });
  check(
    "semua nol/null tanpa crash",
    nol.newCustomer.steps.every((s) => s.count === 0 && s.conversionFromPrev === null) &&
      nol.eksisting.buyers === 0 &&
      nol.eksisting.avgTransactionValue === null &&
      nol.monthPct === null &&
      nol.referralLeads === 0 &&
      nol.splitFilled === false &&
      nol.eksisting.retail.count === 0,
  );

  console.log(`\nHasil: ${passed} lolos, ${failed} gagal.`);
  if (failed > 0) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
