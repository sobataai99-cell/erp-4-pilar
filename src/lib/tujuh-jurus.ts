import { LEAD_STAGES, LEAD_SOURCES } from "./catalog";
import type { Campaign, Customer, Delivery, Lead, PosSale, Quotation, Receivable, SalesOrder, SalesTarget } from "./data";
import { RETAIL_CUSTOMER_ID } from "./data";
import { computePipeline, type StageKey } from "./pipeline";

/**
 * Hitungan Dashboard "Distribusi Target Omzet" (dulu "7 Jurus Banjir
 * Order", Lapis 1 — BRM 2.0). Murni fungsi (tanpa database) supaya bisa
 * diuji langsung, mengikuti pola src/lib/pipeline.ts. Semua angka dihitung
 * dari data yang sudah hidup; yang tidak ada datanya dikembalikan sebagai
 * null dan halaman menampilkannya sebagai "Belum ada data" — bukan angka
 * karangan.
 *
 * Konvensi yang dipakai (supaya angkanya sama dengan halaman lain):
 * - Transaksi = PENJUALAN NYATA saja: Sales Order yang SUDAH TERKIRIM
 *   (ada Delivery/DO dengan tanggal kirim nyata) dan/atau SUDAH TERTAGIH
 *   (ada invoice/faktur di receivables) + penjualan POS. SO yang masih
 *   "baru" — belum dikirim dan belum difakturkan — BUKAN transaksi dan
 *   tidak dihitung di mana pun (bukan realisasi bulan, bukan pembeli,
 *   bukan repeat). Tanggal kirim yang direncanakan (deliveryDate SO)
 *   TIDAK dipakai: yang dipakai adalah tanggal kirim NYATA (tanggal DO)
 *   atau tanggal faktur terbit bila belum ada DO. Nilainya = jumlah
 *   faktur bila sudah difakturkan, bila belum = total SO.
 *   (Keputusan pemilik 2026-12-11, temuan audit F1: yang dihitung
 *   adalah yang sudah terkirim dan/atau sudah tertagih, bukan deadline
 *   atau tanggal rencana. Konsekuensi di data contoh: SO-002 tidak
 *   terhitung — realisasi Desember 2026 jadi Rp0.)
 * - Transaksi didedup: SO yang dibuat dari POS (pos_sales.salesOrderId
 *   terisi) dihitung lewat baris POS-nya, bukan lewat SO-nya — satu
 *   penjualan nyata dihitung sekali.
 * - Tanggal transaksi: SO pakai tanggal kirim nyata (DO) atau tanggal
 *   faktur; POS pakai tanggal dibuat (createdAt).
 * - New vs Eksisting berdasarkan ID UNIK pelanggan SEUMUR HIDUP (bukan
 *   periode): transaksi pertama seorang pelanggan = New, transaksi
 *   berikutnya = Eksisting selamanya. Periode (bulan) hanya jendela
 *   laporan target bulanan: realisasi New bulan itu = transaksi di bulan
 *   itu yang merupakan transaksi pertama pelanggan tersebut. Transaksi
 *   pertama ditentukan dari tanggal NYATA (DO/faktur), bukan tanggal
 *   rencana.
 * - "Pelanggan Retail" (CUST-RETAIL) adalah ember penampung penjualan
 *   kasir tanpa nama pelanggan — BUKAN orang: tidak dihitung sebagai
 *   pelanggan di jumlah pembeli/repeat, ditampilkan sebagai baris
 *   tersendiri. Baris POS lama yang customerId-nya kosong juga dihitung
 *   sebagai Retail.
 * - Order per kanal ditelusur lewat customer.source (sumber tercatat
 *   saat lead dijadikan customer). Transaksi Retail ditampilkan di kanal
 *   "POS Retail", bukan disembunyikan di Walk-in.
 * - Sumber "Referensi" (ejaan lama di data contoh) dihitung sebagai
 *   referral, sama seperti "Referral".
 */

export const REFERRAL_SOURCES = ["Referral", "Referensi"];

export interface MemberLike {
  customerId: string;
  tier: string;
  pointsBalance: number;
  totalSpent: number;
}

export interface VoucherLike {
  active: boolean;
}

/**
 * Satu transaksi penjualan yang sudah didedup (satu penjualan nyata =
 * satu baris). SO yang dibuat dari POS tidak muncul di sini — yang muncul
 * adalah baris POS-nya.
 */
export interface Txn {
  id: string;
  customerId: string;
  total: number;
  /** Tanggal efektif "YYYY-MM-DD" (SO: tanggal kirim nyata DO atau tanggal faktur; POS: tanggal dibuat). */
  date: string;
  source: "so" | "pos";
  units: number;
  /** Tanggal dibuat "YYYY-MM-DD" (penentu urutan bila tanggal efektif sama). */
  createdAt: string;
}

export interface NewStep {
  key: "masuk" | "warm" | "hot" | "sukses" | "gagal";
  label: string;
  count: number;
  /** Total potensi nilai (field value lead) — BUKAN uang masuk. */
  value: number;
  /** % yang lolos dari langkah sebelumnya ke langkah ini (null bila belum ada lead di kedua langkah). */
  conversionFromPrev: number | null;
  /** Penjelasan jujur di bawah % (mis. "0 dari 5 lead pindah tahap"). */
  conversionNote: string;
  /** Hot dipecah: berapa di Penawaran, berapa di Negosiasi. */
  breakdown?: { label: string; count: number; value: number }[];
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

export interface DistribusiData {
  /** Periode berjalan "YYYY-MM" (dipakai untuk omzet vs target). */
  period: string;
  /** Omzet bulan berjalan vs target bulan itu (semua transaksi, termasuk POS Retail). */
  monthTarget: number;
  monthActual: number;
  /** Pencapaian % (null bila tidak ada target bulan ini). */
  monthPct: number | null;
  /** Pembagian target bulan itu (0 = belum dipecah di halaman Target). */
  targetNew: number;
  targetExisting: number;
  /** true bila pembagian sudah diisi (new + eksisting > 0). */
  splitFilled: boolean;
  /** Realisasi bulan berjalan: transaksi pertama pelanggan. */
  monthNewActual: number;
  /** Realisasi bulan berjalan: transaksi pelanggan lama. */
  monthExistingActual: number;
  /** Realisasi bulan berjalan: POS — Pelanggan Retail. */
  monthRetailActual: number;
  monthNewPct: number | null;
  monthExistingPct: number | null;
  /** Ringkasan pipeline (pakai ulang computePipeline). */
  pipeline: ReturnType<typeof computePipeline>;
  /** Corong atas — New Customer, ala pipeline, dari lead. */
  newCustomer: {
    steps: NewStep[];
    totalLeads: number;
    totalValue: number;
  };
  /** Corong bawah — Eksisting Customer, per 3 strategi (Beli Lagi, Lebih Banyak, Referral). */
  eksisting: {
    /** Pelanggan bernama yang pernah membeli (≥1 transaksi, seumur hidup; Retail tidak dihitung). */
    buyers: number;
    /** Pelanggan yang beli berulang (≥2 transaksi, seumur hidup). */
    repeatCustomers: number;
    /** % pembeli yang kembali (null bila belum ada pembeli). */
    repeatRate: number | null;
    /** Omzet dari pelanggan repeat (semua transaksi mereka). */
    repeatRevenue: number;
    /** % pemasukan dari pelanggan repeat (null bila belum ada pemasukan). */
    repeatRevenueShare: number | null;
    /** Rata-rata nilai per transaksi pelanggan bernama (null bila belum ada transaksi). */
    avgTransactionValue: number | null;
    /** Rata-rata jumlah transaksi per pembeli (null bila belum ada pembeli). */
    frequency: number | null;
    /** Pemasukan per pelanggan (null bila belum ada pembeli). */
    revenuePerCustomer: number | null;
    /** Rata-rata unit per transaksi (null bila belum ada transaksi). */
    unitsPerTransaction: number | null;
    /** Total pemasukan pelanggan bernama (SO + POS, tanpa Retail). */
    totalRevenue: number;
    /** Jumlah transaksi pelanggan bernama. */
    totalOrders: number;
    /** Pemasukan lewat Sales Order (pelanggan bernama). */
    soRevenue: number;
    /** Pemasukan lewat POS (pelanggan bernama). */
    posRevenue: number;
    /** Ember Pelanggan Retail: penjualan kasir tanpa nama pelanggan. */
    retail: { count: number; revenue: number };
    /** Pelanggan eksisting yang terdaftar sebagai member. */
    memberBuyers: number;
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

function toDateStr(v: string): string {
  return (v || "").slice(0, 10);
}

/** Urutan transaksi: tanggal efektif, lalu tanggal dibuat, lalu id (stabil). */
function txnOrder(a: Txn, b: Txn): number {
  if (a.date !== b.date) return a.date < b.date ? -1 : 1;
  if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? -1 : 1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

export function computeTujuhJurus(input: {
  leads: Lead[];
  customers: Customer[];
  salesOrders: SalesOrder[];
  posSales: PosSale[];
  quotations: Quotation[];
  campaigns: Campaign[];
  targets: SalesTarget[];
  members: MemberLike[];
  vouchers: VoucherLike[];
  /** Surat jalan (DO) — bukti barang sudah terkirim. */
  deliveries?: Delivery[];
  /** Faktur/piutang — bukti penjualan sudah tertagih. */
  receivables?: Receivable[];
  /** Periode "YYYY-MM"; default bulan berjalan. */
  period?: string;
}): DistribusiData {
  const { leads, customers, salesOrders, posSales, quotations, campaigns, targets, members, vouchers } = input;
  const deliveries = input.deliveries ?? [];
  const receivables = input.receivables ?? [];
  const now = new Date();
  const period = input.period ?? `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

  const pipeline = computePipeline(leads, quotations, salesOrders);

  // ── Transaksi yang sudah didedup (SO dari POS dihitung lewat POS) ───
  // Aturan F1 (2026-12-11): SO dihitung sebagai transaksi HANYA bila
  // sudah terkirim (ada DO dengan tanggal kirim nyata) dan/atau sudah
  // tertagih (ada faktur). deliveryDate SO (tanggal rencana) TIDAK
  // dipakai sama sekali. Nilai = jumlah faktur bila sudah difakturkan
  // (mis. SO-001: faktur 19 meja Rp16.150.000, bukan total SO Rp17jt),
  // bila belum difakturkan = total SO. Tanggal = tanggal DO paling awal,
  // atau tanggal faktur terbit bila belum ada DO.
  const posLinkedSoIds = new Set(posSales.map((p) => p.salesOrderId).filter((id) => id !== ""));
  const dosBySo = new Map<string, Delivery[]>();
  for (const d of deliveries) {
    const list = dosBySo.get(d.salesOrderId) ?? [];
    list.push(d);
    dosBySo.set(d.salesOrderId, list);
  }
  const invsBySo = new Map<string, Receivable[]>();
  for (const r of receivables) {
    if (!r.salesOrderId) continue;
    const list = invsBySo.get(r.salesOrderId) ?? [];
    list.push(r);
    invsBySo.set(r.salesOrderId, list);
  }
  const txns: Txn[] = [];
  for (const so of salesOrders) {
    if (posLinkedSoIds.has(so.id)) continue; // sudah dihitung lewat baris POS
    // DO yang sudah benar-benar terkirim = ada tanggal kirim nyata.
    const deliveredDates = (dosBySo.get(so.id) ?? [])
      .map((d) => toDateStr(d.deliveredAt))
      .filter((d) => d !== "")
      .sort();
    const invs = invsBySo.get(so.id) ?? [];
    if (deliveredDates.length === 0 && invs.length === 0) continue; // belum terkirim & belum tertagih → bukan transaksi
    const invDates = invs
      .map((r) => toDateStr(r.createdAt ?? ""))
      .filter((d) => d !== "")
      .sort();
    const date = deliveredDates[0] ?? invDates[0] ?? "";
    const total = invs.length > 0 ? invs.reduce((s, r) => s + r.amount, 0) : so.total;
    txns.push({
      id: so.id,
      customerId: so.customerId,
      total,
      date,
      source: "so",
      units: so.items.reduce((s, i) => s + i.qty, 0),
      createdAt: toDateStr(so.createdAt),
    });
  }
  for (const p of posSales) {
    txns.push({
      id: p.id,
      // Baris POS lama yang customerId-nya kosong = Pelanggan Retail.
      customerId: p.customerId || RETAIL_CUSTOMER_ID,
      total: p.total,
      date: toDateStr(p.createdAt),
      source: "pos",
      units: p.units,
      createdAt: toDateStr(p.createdAt),
    });
  }
  const namedTxns = txns.filter((t) => t.customerId !== RETAIL_CUSTOMER_ID);
  const retailTxns = txns.filter((t) => t.customerId === RETAIL_CUSTOMER_ID);

  // ── Transaksi pertama tiap pelanggan (seumur hidup) ─────────────────
  const txnsByCustomer = new Map<string, Txn[]>();
  for (const t of namedTxns) {
    const list = txnsByCustomer.get(t.customerId) ?? [];
    list.push(t);
    txnsByCustomer.set(t.customerId, list);
  }
  const firstTxnId = new Map<string, string>();
  // Hanya transaksi BERTANGGAL yang bisa menjadi transaksi pertama
  // (tanggal nyata DO/faktur; transaksi tanpa tanggal tidak diketahui
  // kapan terjadinya — tidak bisa menjadi yang pertama).
  const datedByCustomer = new Map<string, Txn[]>();
  for (const t of namedTxns) {
    if (!t.date) continue;
    const list = datedByCustomer.get(t.customerId) ?? [];
    list.push(t);
    datedByCustomer.set(t.customerId, list);
  }
  for (const [cust, list] of datedByCustomer) {
    firstTxnId.set(cust, [...list].sort(txnOrder)[0].id);
  }
  const isFirstTxn = (t: Txn) => firstTxnId.get(t.customerId) === t.id;

  // ── Omzet bulan berjalan vs target (termasuk POS Retail) ────────────
  const monthTxns = txns.filter((t) => t.date.startsWith(period));
  const monthNewActual = monthTxns.filter((t) => t.customerId !== RETAIL_CUSTOMER_ID && isFirstTxn(t)).reduce((s, t) => s + t.total, 0);
  const monthExistingActual = monthTxns.filter((t) => t.customerId !== RETAIL_CUSTOMER_ID && !isFirstTxn(t)).reduce((s, t) => s + t.total, 0);
  const monthRetailActual = monthTxns.filter((t) => t.customerId === RETAIL_CUSTOMER_ID).reduce((s, t) => s + t.total, 0);
  const monthActual = monthNewActual + monthExistingActual + monthRetailActual;
  const periodTargets = targets.filter((t) => t.period === period);
  const monthTarget = periodTargets.reduce((s, t) => s + t.target, 0);
  const targetNew = periodTargets.reduce((s, t) => s + (t.targetNew ?? 0), 0);
  const targetExisting = periodTargets.reduce((s, t) => s + (t.targetExisting ?? 0), 0);
  const splitFilled = targetNew + targetExisting > 0;
  const monthPct = monthTarget > 0 ? Math.round((monthActual / monthTarget) * 100) : null;
  const monthNewPct = targetNew > 0 ? Math.round((monthNewActual / targetNew) * 100) : null;
  const monthExistingPct = targetExisting > 0 ? Math.round((monthExistingActual / targetExisting) * 100) : null;

  // ── Corong atas — New Customer, ala pipeline ────────────────────────
  // Lolos dari langkah A ke B = lead yang sudah sampai di B atau
  // sesudahnya dibagi semua lead yang pernah di A. Lead kalah tidak
  // dihitung sebagai "lanjut" maupun "masih di A".
  const st = pipeline.stages;
  const hotCount = st.penawaran.count + st.negosiasi.count;
  const hotValue = st.penawaran.value + st.negosiasi.value;
  const conv = (advanced: number, staying: number): { pct: number | null; note: string } => {
    const denom = advanced + staying;
    if (denom === 0) return { pct: null, note: "Belum ada lead" };
    return { pct: Math.round((advanced / denom) * 100), note: `${advanced} dari ${denom} lead pindah tahap` };
  };
  const toWarm = conv(st.kualifikasi.count + hotCount + st.menang.count, st.baru.count);
  const toHot = conv(hotCount + st.menang.count, st.kualifikasi.count);
  const toWon = conv(st.menang.count, hotCount);
  const newCustomer: DistribusiData["newCustomer"] = {
    steps: [
      { key: "masuk", label: "Lead masuk", count: st.baru.count, value: st.baru.value, conversionFromPrev: null, conversionNote: "Langkah pertama corong" },
      { key: "warm", label: "Warm customer", count: st.kualifikasi.count, value: st.kualifikasi.value, conversionFromPrev: toWarm.pct, conversionNote: toWarm.note },
      {
        key: "hot",
        label: "Hot customer",
        count: hotCount,
        value: hotValue,
        conversionFromPrev: toHot.pct,
        conversionNote: toHot.note,
        breakdown: [
          { label: "Penawaran", count: st.penawaran.count, value: st.penawaran.value },
          { label: "Negosiasi", count: st.negosiasi.count, value: st.negosiasi.value },
        ],
      },
      { key: "sukses", label: "Sukses", count: st.menang.count, value: st.menang.value, conversionFromPrev: toWon.pct, conversionNote: toWon.note },
      { key: "gagal", label: "Gagal", count: st.kalah.count, value: st.kalah.value, conversionFromPrev: null, conversionNote: "Tahap akhir — tidak lanjut" },
    ],
    totalLeads: leads.length,
    totalValue: leads.reduce((s, l) => s + l.value, 0),
  };

  // ── Corong bawah — Eksisting Customer, per 3 strategi ───────────────
  const buyers = txnsByCustomer.size;
  let repeatCustomers = 0;
  let repeatRevenue = 0;
  for (const list of txnsByCustomer.values()) {
    if (list.length >= 2) {
      repeatCustomers += 1;
      repeatRevenue += list.reduce((s, t) => s + t.total, 0);
    }
  }
  const namedRevenue = namedTxns.reduce((s, t) => s + t.total, 0);
  const namedUnits = namedTxns.reduce((s, t) => s + t.units, 0);
  const memberCustomerIds = new Set(members.map((m) => m.customerId));
  let memberBuyers = 0;
  for (const cust of txnsByCustomer.keys()) if (memberCustomerIds.has(cust)) memberBuyers += 1;
  const eksisting: DistribusiData["eksisting"] = {
    buyers,
    repeatCustomers,
    repeatRate: pctOrNull(repeatCustomers, buyers),
    repeatRevenue,
    repeatRevenueShare: pctOrNull(repeatRevenue, namedRevenue),
    avgTransactionValue: namedTxns.length > 0 ? Math.round(namedRevenue / namedTxns.length) : null,
    frequency: buyers > 0 ? Math.round((namedTxns.length / buyers) * 100) / 100 : null,
    revenuePerCustomer: buyers > 0 ? Math.round(namedRevenue / buyers) : null,
    unitsPerTransaction: namedTxns.length > 0 ? Math.round((namedUnits / namedTxns.length) * 100) / 100 : null,
    totalRevenue: namedRevenue,
    totalOrders: namedTxns.length,
    soRevenue: namedTxns.filter((t) => t.source === "so").reduce((s, t) => s + t.total, 0),
    posRevenue: namedTxns.filter((t) => t.source === "pos").reduce((s, t) => s + t.total, 0),
    retail: {
      count: retailTxns.length,
      revenue: retailTxns.reduce((s, t) => s + t.total, 0),
    },
    memberBuyers,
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
  for (const t of txns) {
    // Transaksi Retail tampil di kanal "POS Retail", bukan Walk-in.
    const s = ensure(t.customerId === RETAIL_CUSTOMER_ID ? "POS Retail" : (sourceByCustomer.get(t.customerId) ?? "Lainnya"));
    s.orders += 1;
    s.orderValue += t.total;
  }
  const totalOrderValue = txns.reduce((s, t) => s + t.total, 0);
  const perSource = [...perSourceMap.values()]
    .map((s) => ({ ...s, orderShare: pctOrNull(s.orderValue, totalOrderValue) }))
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
    targetNew,
    targetExisting,
    splitFilled,
    monthNewActual,
    monthExistingActual,
    monthRetailActual,
    monthNewPct,
    monthExistingPct,
    pipeline,
    newCustomer,
    eksisting,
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
