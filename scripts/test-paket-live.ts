/**
 * Uji paket live 2026-12-17: income stream, Lead New/Eksisting, campaign
 * per channel, aktivitas, KPI, aset, modul. Data uji dibersihkan di akhir.
 * Jalankan: npx tsx --env-file=.env.local scripts/test-paket-live.ts
 */
import { config } from "dotenv";
config({ path: ".env.local" });
import { eq } from "drizzle-orm";
import { db } from "../src/db";
import * as schema from "../src/db/schema";
import { contactButtons } from "../src/lib/kontak";
import { campaignChannelReport, marketingSalesKpi } from "../src/lib/marketing-report";
import { realizationLines, streamReport } from "../src/lib/income-stream";
import { withDependencies } from "../src/lib/handbook";
import type { Lead } from "../src/lib/data";

let passed = 0, failed = 0;
function check(name: string, ok: boolean, detail = "") {
  if (ok) { passed++; console.log(`  ✓ ${name}`); }
  else { failed++; console.log(`  ✗ ${name} ${detail}`); }
}
const mkLead = (over: Partial<Lead>): Lead => ({
  id: "LD-X", name: "Uji", source: "Instagram", phone: "081200000001", contactHandle: "uji.toko",
  email: "", address: "", notes: "", stage: "baru", value: 0, campaignId: "", customerId: "",
  salesEmployeeId: null, salesNoSales: true, referredByCustomerId: null, createdAt: "2026-12-17",
  category: "new", opportunitySource: "program_marketing", opportunityType: "order_baru",
  activityId: "", productId: "", verificationStatus: "terverifikasi", touchType: "non_personal",
  followUpDate: "", lostReason: "", ...over,
});

async function main() {
  console.log("1) Tombol kontak urut channel sumber");
  const buttons = contactButtons({ source: "Instagram", phone: "081228327864", contactHandle: "depotpaksam" });
  check("Instagram dulu lalu WhatsApp", buttons[0]?.key === "handle" && buttons[1]?.key === "wa", JSON.stringify(buttons));
  const shopee = contactButtons({ source: "Shopee", phone: "", contactHandle: "toko.shopee" });
  check("Shopee teks akun tanpa tautan chat", shopee[0]?.href === null && shopee[0]?.label.includes("Shopee"));

  console.log("2) Rapot campaign per channel");
  const campaign = { id: "CMP-X", name: "Uji", channel: "Instagram", budget: 900000, targetOmzet: 5000000, startDate: "", endDate: "", status: "Aktif" };
  const channels = [{ id: 1, campaignId: "CMP-X", channel: "Instagram", activity: "Reels", budget: 900000, spent: 900000, targetLead: 5, active: true }];
  const leads = [
    mkLead({ id: "L1", campaignId: "CMP-X", stage: "menang", value: 2800000 }),
    mkLead({ id: "L2", campaignId: "CMP-X", category: "eksisting", customerId: "C1" }),
    mkLead({ id: "L3", campaignId: "CMP-X", source: "TikTok" }),
    mkLead({ id: "L4", campaignId: "CMP-X", verificationStatus: "perlu_verifikasi" }),
  ];
  const report = campaignChannelReport(campaign, channels, leads);
  const ig = report.rows.find((r) => r.channel === "Instagram")!;
  const tt = report.rows.find((r) => r.channel === "TikTok")!;
  check("lead terverifikasi saja dihitung (IG 2)", ig.leadsIn === 2, String(ig.leadsIn));
  check("biaya per lead 900rb/2=450rb", ig.costPerLead === 450000, String(ig.costPerLead));
  check("menang+omzet IG", ig.won === 1 && ig.wonValue === 2800000);
  check("channel belum dicatat tetap tampil", tt.leadsIn === 1 && tt.recorded === false && tt.costPerLead === 0);

  console.log("3) KPI tidak dobel");
  const kpi = marketingSalesKpi([
    mkLead({ id: "K1", category: "eksisting", customerId: "C1", stage: "menang", value: 2500000, campaignId: "CMP-X" }),
    mkLead({ id: "K2", category: "eksisting", customerId: "C2", stage: "menang", value: 1800000, opportunitySource: "aktivitas_sales", touchType: "personal" }),
    mkLead({ id: "K3", stage: "menang", value: 900000, opportunitySource: "datang_sendiri" }),
  ], channels, []);
  check("Marketing eksisting campaign 1", kpi.marketing.campaignExisting === 1);
  check("Sales personal eksisting 1", kpi.sales.personalExisting === 1);
  check("closing Sales 3 (omzet satu kali di perusahaan)", kpi.sales.won === 3);

  console.log("4) Income stream realisasi + belum terdistribusi");
  const lines = realizationLines({
    products: [{ id: "P1", name: "Meja", type: "barang_jadi", unit: "pcs", salePrice: 100, costPrice: 50, minStock: 0, notes: "", incomeStreamId: "STR-UTAMA" }],
    salesOrders: [{ id: "SO1", customerId: "C1", customerName: "Satu", quotationId: "", leadId: "", salesEmployeeId: null, salesNoSales: true, status: "selesai", total: 10000000, deliveryDate: "", channel: "WhatsApp", createdAt: "2026-12-01", items: [{ productId: "P1", productName: "Meja", qty: 1, price: 10000000, subtotal: 10000000 }] }],
    receivables: [{ id: "INV1", customerId: "C1", customerName: "Satu", salesOrderId: "SO1", amount: 10000000, paid: 0, dueDate: "", status: "belum_lunas", invoiceDate: "2026-12-05" }],
    posSales: [{ id: "POS1", customerId: "CUST-RETAIL", memberId: null, total: 500000, createdAt: "2026-12-06", salesOrderId: "", invoiceId: "", salesEmployeeId: null, salesNoSales: true, channel: "Offline/Toko", items: [{ productId: "P1", productName: "Meja", qty: 1, price: 500000, subtotal: 500000 }], units: 1 }],
    salesReturns: [],
  });
  const sr = streamReport({
    period: "2026-12",
    streams: [{ id: "STR-UTAMA", name: "Produk Utama", kind: "template", active: true, sortOrder: 1 }],
    streamTargets: [{ id: 1, period: "2026-12", streamId: "STR-UTAMA", targetNew: 4000000, targetExisting: 20000000 }],
    lines,
    companyTarget: { id: 1, period: "2026-12", ownerName: "Agus", target: 35000000, targetNew: 5000000, targetExisting: 30000000 },
  });
  check("realisasi New stream utama 10jt", sr.rows[0].actualNew === 10000000, JSON.stringify(sr.rows[0]));
  check("Retail kantong sendiri 500rb", sr.rows[0].actualRetail === 500000);
  check("belum terdistribusi New 1jt Eksisting 10jt", sr.undistributedNew === 1000000 && sr.undistributedExisting === 10000000);

  console.log("5) Ketergantungan modul");
  const keys = withDependencies(["sales_crm"]);
  check("Sales menarik Marketing+Inventory+Finansial+Pengaturan", ["marketing", "inventory", "finansial", "pengaturan"].every((k) => keys.has(k)), [...keys].join(","));

  if (!db) throw new Error("DATABASE_URL belum diisi");
  console.log("6) Database: satu peluang aktif + verifikasi + campaign/aktivitas");
  const { createLead } = await import("../src/app/actions");
  const { createCampaignV2, createMarketingActivity, saveStreamTarget, createOtherIncome, runDepreciation } = await import("../src/app/actions-live");
  const stamp = Date.now().toString().slice(-6);
  const phone = `081299${stamp}`;
  const fd = (obj: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(obj)) f.set(k, v); return f; };
  const call = async <T,>(fn: () => Promise<T>): Promise<T | undefined> => {
    try { return await fn(); } catch (e) {
      if (String(e).includes("static generation store missing")) return undefined;
      throw e;
    }
  };
  // Revisi 2026-12-18: lead Marketing wajib Campaign + Aktivitas live.
  await call(() => createCampaignV2(fd({ name: `Campaign Uji ${stamp}`, campaignType: "Promo & Penjualan", targetOmzet: "1000000", startDate: "2026-12-17", endDate: "2026-12-31", use_Instagram: "1", activity_Instagram: "Reels uji", budget_Instagram: "500000", spent_Instagram: "100000", targetLead_Instagram: "5" })));
  const camp = (await db.select().from(schema.campaigns)).find((c) => c.name === `Campaign Uji ${stamp}`);
  const campChannels = camp ? await db.select().from(schema.campaignChannels).where(eq(schema.campaignChannels.campaignId, camp.id)) : [];
  check("campaign + channel tersimpan", Boolean(camp) && campChannels.length === 1 && campChannels[0].targetLead === 5);
  await call(() => createMarketingActivity(fd({ name: `Aktivitas Uji ${stamp}`, category: "Awareness & Brand Reminder", channel: "WhatsApp", activityType: "Status WA", cost: "0", campaignId: camp?.id ?? "" })));
  const act = (await db.select().from(schema.marketingActivities)).find((a) => a.name === `Aktivitas Uji ${stamp}`);
  check("aktivitas organik biaya 0 tersimpan", Boolean(act) && act!.cost === 0);

  await call(() => createLead(fd({ name: `Uji Paket ${stamp}`, phone, source: "Instagram", contactHandle: `uji${stamp}`, salesEmployeeId: "__tanpa_sales__", campaignId: camp!.id, activityId: act!.id, notes: `meja uji ${stamp}` })));
  await call(() => createLead(fd({ name: `Uji Paket ${stamp}`, phone, source: "WhatsApp", salesEmployeeId: "__tanpa_sales__", campaignId: camp!.id, activityId: act!.id, notes: `meja uji ${stamp}` })));
  const mine = (await db.select().from(schema.leads)).filter((l) => l.phone === phone);
  check("sentuhan kedua tidak menambah lead", mine.length === 1, String(mine.length));
  const touches = mine[0] ? await db.select().from(schema.leadTouches).where(eq(schema.leadTouches.leadId, mine[0].id)) : [];
  check("dua sentuhan tercatat", touches.length === 2, String(touches.length));

  const custContoh = (await db.select().from(schema.customers)).find((c) => c.id !== "CUST-RETAIL" && c.phone);
  await call(() => createLead(fd({ name: custContoh!.name, phone: `081298${stamp}`, source: "WhatsApp", salesEmployeeId: "__tanpa_sales__", campaignId: camp!.id, activityId: act!.id, notes: `verifikasi ${stamp}` })));
  const unverified = (await db.select().from(schema.leads)).find((l) => l.phone === `081298${stamp}`);
  check("nama mirip customer kontak beda → Perlu Verifikasi", unverified?.verificationStatus === "perlu_verifikasi", unverified?.verificationStatus);

  console.log("7) Target stream tidak melebihi perusahaan + residual jurnal");
  const tooBig = (await call(() => saveStreamTarget(fd({ period: "2026-12", streamId: "STR-UTAMA", targetNew: "999999999", targetExisting: "0" }))))!;
  check("target stream melebihi perusahaan ditolak", tooBig.ok === false, tooBig.message);
  const other = (await call(() => createOtherIncome(fd({ description: `Residual uji ${stamp}`, date: "2026-12-17", amount: "123000" }))))!;
  check("pendapatan lain-lain terjurnal", other.ok, other.message);
  const otherRow = (await db.select().from(schema.otherIncomeTransactions)).find((o) => o.description === `Residual uji ${stamp}`);
  const journalLines = otherRow ? await db.select().from(schema.journalLines).where(eq(schema.journalLines.entryId, otherRow.journalEntryId)) : [];
  check("jurnal residual seimbang", journalLines.reduce((s, l) => s + l.debit, 0) === 123000 && journalLines.reduce((s, l) => s + l.kredit, 0) === 123000);

  console.log("8) Depresiasi tidak dobel periode sama");
  const dep1 = (await call(() => runDepreciation(fd({ period: "2099-01" }))))!;
  const dep2 = (await call(() => runDepreciation(fd({ period: "2099-01" }))))!;
  check("depresiasi pertama jalan / kedua ditolak", dep1.ok !== dep2.ok || dep2.ok === false, `${dep1.message} | ${dep2.message}`);

  console.log("9) Cleanup data uji");
  const leadIds = [mine[0]?.id, unverified?.id].filter(Boolean) as string[];
  for (const id of leadIds) {
    await db.delete(schema.leadTouches).where(eq(schema.leadTouches.leadId, id));
    await db.delete(schema.leads).where(eq(schema.leads.id, id));
  }
  if (act) { await db.delete(schema.marketingActivityChannels).where(eq(schema.marketingActivityChannels.activityId, act.id)); await db.delete(schema.marketingActivities).where(eq(schema.marketingActivities.id, act.id)); }
  if (camp) {
    await db.delete(schema.campaignChannels).where(eq(schema.campaignChannels.campaignId, camp.id));
    await db.delete(schema.campaigns).where(eq(schema.campaigns.id, camp.id));
  }
  if (otherRow) {
    await db.delete(schema.otherIncomeTransactions).where(eq(schema.otherIncomeTransactions.id, otherRow.id));
    await db.delete(schema.journalLines).where(eq(schema.journalLines.entryId, otherRow.journalEntryId));
    await db.delete(schema.journalEntries).where(eq(schema.journalEntries.id, otherRow.journalEntryId));
    // kembalikan saldo kas yang berubah? createOtherIncome tidak mengubah cash_transactions, hanya jurnal.
  }
  // Depresiasi uji 2099-01: kembalikan nilai buku aset + hapus jurnalnya.
  const depJournals = (await db.select().from(schema.journalEntries)).filter((j) => j.sourceType === "depresiasi" && j.sourceId === "2099-01");
  for (const j of depJournals) {
    const lines = await db.select().from(schema.journalLines).where(eq(schema.journalLines.entryId, j.id));
    const total = lines.reduce((s, l) => s + l.debit, 0);
    const assets = await db.select().from(schema.fixedAssets);
    for (const a of assets.filter((x) => x.lastDepreciationPeriod === "2099-01")) {
      const monthly = Math.min(a.cost, Math.round(a.cost / Math.max(1, a.usefulLifeMonths)));
      await db.update(schema.fixedAssets).set({
        bookValue: a.bookValue + monthly,
        accumulatedDepreciation: Math.max(0, (a.accumulatedDepreciation ?? 0) - monthly),
        lastDepreciationPeriod: "",
      }).where(eq(schema.fixedAssets.id, a.id));
    }
    void total;
    await db.delete(schema.journalLines).where(eq(schema.journalLines.entryId, j.id));
    await db.delete(schema.journalEntries).where(eq(schema.journalEntries.id, j.id));
  }
  const auditRows = await db.select().from(schema.auditLogs);
  for (const row of auditRows.filter((r) => r.note.includes(stamp) || leadIds.includes(r.entity) || r.entity === camp?.id || r.entity === act?.id || r.entity === otherRow?.id || r.entity === "2099-01")) {
    await db.delete(schema.auditLogs).where(eq(schema.auditLogs.id, row.id));
  }
  const leftLeads = (await db.select().from(schema.leads)).filter((l) => l.phone === phone || l.phone === `081298${stamp}`);
  check("cleanup lead uji bersih", leftLeads.length === 0);
  const dec = (await db.select().from(schema.salesTargets)).find((t) => t.period === "2026-12" && t.targetScope === "perusahaan");
  check("target Desember tetap 35jt (5+30)", dec?.target === 35000000 && dec?.targetNew === 5000000 && dec?.targetExisting === 30000000, JSON.stringify(dec));

  console.log(`\nHasil: ${passed} lulus, ${failed} gagal`);
  if (failed > 0) process.exit(1);
}
main().catch((e) => { console.error(e); process.exit(1); });
