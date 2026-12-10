import { LEAD_STAGES, LEAD_SOURCES } from "./catalog";
import type { Campaign, Customer, Lead, Quotation, SalesOrder, SalesTarget } from "./data";
import { computePipeline, type StageKey } from "./pipeline";

/**
 * Hitungan Dashboard 7 Jurus Banjir Order (Lapis 1 — BRM 2.0).
 * Murni fungsi (tanpa database) supaya bisa diuji langsung, mengikuti
 * pola src/lib/pipeline.ts. Semua angka dihitung dari data yang sudah
 * hidup; yang tidak ada datanya dikembalikan sebagai null dan halaman
 * menampilkannya sebagai "Belum ada data" — bukan angka karangan.
 *
 * Konvensi yang dipakai (supaya angkanya sama dengan halaman lain):
 * - Omzet per periode dihitung dari Sales Order berdasarkan tanggal
 *   kirim (deliveryDate), sama seperti halaman Target & Laporan
 *   Penjualan. SO tanpa tanggal kirim tidak masuk periode mana pun.
 * - Order per kanal ditelusur lewat customer.source (sumber tercatat
 *   saat lead dijadikan customer).
 * - Sumber "Referensi" (ejaan lama di data contoh) dihitung sebagai
 *   referral, sama seperti "Referral".
 */

export const REFERRAL_SOURCES = ["Referral", "Referensi"];

export interface MemberLike {
  tier: string;
  pointsBalance: number;
  totalSpent: number;
}

export interface VoucherLike {
  active: boolean;
}

export interface StageStep {
  stage: StageKey;
  count: number;
  value: number;
  /** % lead yang lolos dari tahap sebelumnya ke tahap ini (null bila belum ada lead di kedua tahap). */
  conversionFromPrev: number | null;
  /** Penjelasan jujur di bawah % (mis. "0 dari 5 lead pindah tahap"). */
  conversionNote: string;
}

export interface SourceStat {
  source: string;
  leads: number;
  leadValue: number;
  orders: number;
  orderValue: number;
  /** % dari total nilai order. */
  orderShare: number | null;
}

export interface CampaignStat {
  id: string;
  name: string;
  channel: string;
  budget: number;
  status: string;
  leads: number;
  leadValue: number;
  /** Budget ÷ jumlah lead (null bila belum ada lead dari campaign ini). */
  costPerLead: number | null;
}

export interface TujuhJurusData {
  /** Periode berjalan "YYYY-MM" (dipakai untuk omzet vs target). */
  period: string;
  /** Omzet bulan berjalan vs target bulan itu. */
  monthTarget: number;
  monthActual: number;
  /** Pencapaian % (null bila tidak ada target bulan ini). */
  monthPct: number | null;
  /** Ringkasan pipeline (pakai ulang computePipeline). */
  pipeline: ReturnType<typeof computePipeline>;
  /** Corong akuisisi: 5 tahap + % lolos tiap langkah. */
  akuisisi: StageStep[];
  /** Corong retensi. */
  retensi: {
    /** Pelanggan yang pernah membeli (≥1 SO). */
    buyers: number;
    /** Pelanggan yang beli berulang (≥2 SO). */
    repeatCustomers: number;
    /** % pembeli yang kembali (null bila belum ada pembeli). */
    repeatRate: number | null;
    /** Rata-rata nilai per SO (null bila belum ada SO). */
    avgTransactionValue: number | null;
    /** Rata-rata jumlah SO per pembeli (null bila belum ada pembeli). */
    frequency: number | null;
    /** Pemasukan per pelanggan (null bila belum ada pembeli). */
    revenuePerCustomer: number | null;
    /** Rata-rata unit per SO (null bila belum ada SO). */
    unitsPerTransaction: number | null;
    /** % pemasukan dari pelanggan repeat (null bila belum ada pemasukan). */
    repeatRevenueShare: number | null;
    /** Total nilai semua SO. */
    totalRevenue: number;
    totalOrders: number;
  };
  perSource: SourceStat[];
  campaigns: CampaignStat[];
  activeCampaigns: number;
  totalCampaignBudget: number;
  /** Lead dari referral (sumber Referral / Referensi). */
  referralLeads: number;
  referralValue: number;
  /** % lead referral dari semua lead (null bila belum ada lead). */
  referralShare: number | null;
  members: {
    count: number;
    totalPoints: number;
    byTier: Record<string, number>;
  };
  activeVouchers: number;
}

function pctOrNull(part: number, whole: number): number | null {
  if (whole <= 0) return null;
  return Math.round((part / whole) * 100);
}

export function computeTujuhJurus(input: {
  leads: Lead[];
  customers: Customer[];
  salesOrders: SalesOrder[];
  quotations: Quotation[];
  campaigns: Campaign[];
  targets: SalesTarget[];
  members: MemberLike[];
  vouchers: VoucherLike[];
  /** Periode "YYYY-MM"; default bulan berjalan. */
  period?: string;
}): TujuhJurusData {
  const { leads, customers, salesOrders, quotations, campaigns, targets, members, vouchers } = input;
  const now = new Date();
  const period = input.period ?? `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

  const pipeline = computePipeline(leads, quotations, salesOrders);

  // ── Omzet bulan berjalan vs target (konvensi halaman Target) ───────
  const monthActual = salesOrders
    .filter((so) => (so.deliveryDate || "").startsWith(period))
    .reduce((s, so) => s + so.total, 0);
  const monthTarget = targets.filter((t) => t.period === period).reduce((s, t) => s + t.target, 0);
  const monthPct = monthTarget > 0 ? Math.round((monthActual / monthTarget) * 100) : null;

  // ── Corong akuisisi: % lolos antar tahap ───────────────────────────
  // Lolos dari tahap A ke B = lead yang sudah sampai di B atau sesudahnya
  // dibagi semua lead yang pernah di A (yang masih di A + yang sudah lanjut).
  // Lead kalah tidak dihitung sebagai "lanjut" maupun "masih di A".
  const stageCounts = LEAD_STAGES.map((st) => pipeline.stages[st].count);
  const akuisisi: StageStep[] = LEAD_STAGES.slice(0, 5).map((stage, i) => {
    if (i === 0) {
      return { stage, count: stageCounts[0], value: pipeline.stages[stage].value, conversionFromPrev: null, conversionNote: "Langkah pertama corong" };
    }
    const advanced = stageCounts.slice(i, 5).reduce((s, c) => s + c, 0);
    const staying = stageCounts[i - 1];
    const denom = advanced + staying;
    if (denom === 0) {
      return { stage, count: stageCounts[i], value: pipeline.stages[stage].value, conversionFromPrev: null, conversionNote: "Belum ada lead" };
    }
    const pct = Math.round((advanced / denom) * 100);
    return {
      stage,
      count: stageCounts[i],
      value: pipeline.stages[stage].value,
      conversionFromPrev: pct,
      conversionNote: `${advanced} dari ${denom} lead pindah tahap`,
    };
  });

  // ── Corong retensi ──────────────────────────────────────────────────
  const ordersByCustomer = new Map<string, { count: number; revenue: number }>();
  for (const so of salesOrders) {
    const cur = ordersByCustomer.get(so.customerId) ?? { count: 0, revenue: 0 };
    cur.count += 1;
    cur.revenue += so.total;
    ordersByCustomer.set(so.customerId, cur);
  }
  const buyers = ordersByCustomer.size;
  let repeatCustomers = 0;
  let repeatRevenue = 0;
  for (const { count, revenue } of ordersByCustomer.values()) {
    if (count >= 2) {
      repeatCustomers += 1;
      repeatRevenue += revenue;
    }
  }
  const totalRevenue = salesOrders.reduce((s, so) => s + so.total, 0);
  const totalUnits = salesOrders.reduce((s, so) => s + so.items.reduce((a, i) => a + i.qty, 0), 0);
  const retensi: TujuhJurusData["retensi"] = {
    buyers,
    repeatCustomers,
    repeatRate: pctOrNull(repeatCustomers, buyers),
    avgTransactionValue: salesOrders.length > 0 ? Math.round(totalRevenue / salesOrders.length) : null,
    frequency: buyers > 0 ? Math.round((salesOrders.length / buyers) * 100) / 100 : null,
    revenuePerCustomer: buyers > 0 ? Math.round(totalRevenue / buyers) : null,
    unitsPerTransaction: salesOrders.length > 0 ? Math.round((totalUnits / salesOrders.length) * 100) / 100 : null,
    repeatRevenueShare: pctOrNull(repeatRevenue, totalRevenue),
    totalRevenue,
    totalOrders: salesOrders.length,
  };

  // ── Lead & order per kanal/sumber ───────────────────────────────────
  const sourceByCustomer = new Map(customers.map((c) => [c.id, c.source || "Lainnya"]));
  const perSourceMap = new Map<string, SourceStat>();
  const ensure = (source: string): SourceStat => {
    const cur = perSourceMap.get(source) ?? { source, leads: 0, leadValue: 0, orders: 0, orderValue: 0, orderShare: null };
    perSourceMap.set(source, cur);
    return cur;
  };
  for (const l of leads) {
    const s = ensure(l.source || "Lainnya");
    s.leads += 1;
    s.leadValue += l.value;
  }
  for (const so of salesOrders) {
    const s = ensure(sourceByCustomer.get(so.customerId) ?? "Lainnya");
    s.orders += 1;
    s.orderValue += so.total;
  }
  const perSource = [...perSourceMap.values()]
    .map((s) => ({ ...s, orderShare: pctOrNull(s.orderValue, totalRevenue) }))
    .sort((a, b) => b.orderValue - a.orderValue || b.leads - a.leads);
  // Sumber yang belum pernah muncul tetap ditampilkan (0 lead, 0 order)
  // supaya daftar kanal lengkap seperti di form lead.
  for (const src of LEAD_SOURCES) {
    if (!perSourceMap.has(src)) {
      perSource.push({ source: src, leads: 0, leadValue: 0, orders: 0, orderValue: 0, orderShare: null });
    }
  }

  // ── Campaign: lead per campaign + biaya per lead ────────────────────
  const campaignsStat: CampaignStat[] = campaigns.map((c) => {
    const linked = leads.filter((l) => l.campaignId === c.id);
    const leadValue = linked.reduce((s, l) => s + l.value, 0);
    return {
      id: c.id,
      name: c.name,
      channel: c.channel,
      budget: c.budget,
      status: c.status,
      leads: linked.length,
      leadValue,
      costPerLead: linked.length > 0 ? Math.round(c.budget / linked.length) : null,
    };
  });
  const activeCampaigns = campaigns.filter((c) => c.status === "Aktif").length;
  const totalCampaignBudget = campaigns.reduce((s, c) => s + c.budget, 0);

  // ── Referral ────────────────────────────────────────────────────────
  const referral = leads.filter((l) => REFERRAL_SOURCES.includes(l.source));
  const referralValue = referral.reduce((s, l) => s + l.value, 0);

  // ── Member & voucher ────────────────────────────────────────────────
  const byTier: Record<string, number> = {};
  for (const m of members) byTier[m.tier] = (byTier[m.tier] ?? 0) + 1;

  return {
    period,
    monthTarget,
    monthActual,
    monthPct,
    pipeline,
    akuisisi,
    retensi,
    perSource,
    campaigns: campaignsStat,
    activeCampaigns,
    totalCampaignBudget,
    referralLeads: referral.length,
    referralValue,
    referralShare: pctOrNull(referral.length, leads.length),
    members: {
      count: members.length,
      totalPoints: members.reduce((s, m) => s + m.pointsBalance, 0),
      byTier,
    },
    activeVouchers: vouchers.filter((v) => v.active).length,
  };
}
