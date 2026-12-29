import { LEAD_SOURCES } from "./catalog";
import type { Campaign, Customer, Lead, PosSale, Quotation, Receivable, SalesOrder, SalesReturnRow, SalesTarget } from "./data";
import { RETAIL_CUSTOMER_ID } from "./data";
import { computePipeline } from "./pipeline";
import { addMonths, yearPeriods } from "./periods";

/**
 * Hitungan Dashboard "Distribusi Target Omzet" (dulu "7 Jurus Banjir
 * Order", Lapis 1 — BRM 2.0) + Target Omzet Tahunan/Bulanan Berjalan
 * (konsep terkunci pemilik 2026-12-15). Murni fungsi (tanpa database)
 * supaya bisa diuji langsung, mengikuti pola src/lib/pipeline.ts.
 * Semua angka dihitung dari data yang sudah hidup; yang tidak ada
 * datanya dikembalikan sebagai null dan halaman menampilkannya sebagai
 * "Belum ada data" — bukan angka karangan.
 *
 * Konvensi yang dipakai (supaya angkanya sama dengan halaman lain):
 * - Transaksi = PENJUALAN NYATA berdasarkan TANGGAL FAKTUR (keputusan
 *   pemilik 2026-12-15, menggantikan aturan F1 "terkirim dan/atau
 *   tertagih"): Sales Order dihitung saat FAKTUR terbit (receivables,
 *   tanggal = invoice_date), nilai = jumlah faktur. Barang terkirim
 *   tetapi belum difakturkan TIDAK dihitung. Penjualan POS dihitung
 *   dari tanggal struk (bayar di tempat). Tanggal kirim rencana
 *   (deliveryDate SO) tidak pernah dipakai.
 * - Transaksi didedup: SO yang dibuat dari POS (pos_sales.salesOrderId
 *   terisi) dihitung lewat baris POS-nya — faktur POS-nya tidak dihitung
 *   lagi. Satu penjualan nyata dihitung sekali.
 * - Retur penjualan yang selesai mengurangi realisasi pada bulan retur
 *   itu terjadi (bulan yang sudah ditutup tidak diubah). Kantongnya:
 *   New bila retur terjadi di bulan transaksi pertama pelanggan itu,
 *   selain itu Eksisting; retur Pelanggan Retail mengurangi Retail.
 * - New vs Eksisting berdasarkan ID UNIK pelanggan SEUMUR HIDUP (bukan
 *   periode): transaksi pertama (faktur/POS pertama) = New, berikutnya
 *   = Eksisting selamanya. Periode hanya jendela laporan target.
 * - Target disusun per bulan (New + Eksisting diisi manual); target
 *   tahunan = jumlah 12 bulan. Tahun berjalan Januari–Desember.
 * - HUTANG TARGET: kekurangan kumulatif s.d. bulan lalu dalam tahun
 *   berjalan (target kumulatif − realisasi kumulatif). Positif = hutang,
 *   negatif = tabungan/kelebihan. Target bulanan tetap; beban bulan
 *   berjalan = target bulan ini + hutang. Hutang per kantong (New /
 *   Eksisting) hanya dihitung dari bulan yang pembagiannya terisi;
 *   hutang total dari semua bulan. Reset tiap Januari.
 * - "Pelanggan Retail" (CUST-RETAIL) adalah ember penampung penjualan
 *   kasir tanpa nama pelanggan — BUKAN orang: tidak dihitung sebagai
 *   pelanggan di jumlah pembeli/repeat, ditampilkan sebagai baris
 *   tersendiri. Baris POS lama yang customerId-nya kosong juga Retail.
 * - Order per kanal ditelusur lewat customer.source. Transaksi Retail
 *   ditampilkan di kanal "POS Retail".
 * - Sumber "Referensi" (ejaan lama) dihitung sebagai referral.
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

/** Satu transaksi penjualan yang sudah didedup (satu penjualan = satu baris). */
export interface Txn {
  id: string;
  customerId: string;
  total: number;
  /** Tanggal efektif "YYYY-MM-DD" (SO: tanggal faktur terbit; POS: tanggal struk). */
  date: string;
  source: "so" | "pos";
  units: number;
  createdAt: string;
}

export interface NewStep {
  key: "masuk" | "warm" | "hot" | "sukses" | "gagal";
  label: string;
  count: number;
  value: number;
  conversionFromPrev: number | null;
  conversionNote: string;
  breakdown?: { label: string; count: number; value: number }[];
}

export interface SourceStat {
  source: string;
  leads: number;
  leadValue: number;
  orders: number;
  orderValue: number;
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
  costPerLead: number | null;
}

/** Satu bulan dalam tabel tahun berjalan. */
export interface MonthTargetRow {
  period: string;
  target: number;
  targetNew: number;
  targetExisting: number;
  /** true bila pembagian New/Eksisting bulan ini sudah diisi. */
  splitFilled: boolean;
  actual: number;
  actualNew: number;
  actualExisting: number;
  actualRetail: number;
  pct: number | null;
  /** Hutang terbawa di AWAL bulan ini (kumulatif s.d. bulan sebelumnya). */
  hutangTotal: number;
  hutangNew: number;
  hutangExisting: number;
  /** Beban bulan ini = target + hutang terbawa. */
  bebanTotal: number;
  bebanNew: number;
  bebanExisting: number;
}

/** Ringkasan target tahun berjalan + hutang untuk bulan terpilih. */
export interface TargetOmzet {
  year: number;
  months: MonthTargetRow[];
  yearTarget: number;
  yearTargetNew: number;
  yearTargetExisting: number;
  yearActual: number;
  yearActualNew: number;
  yearActualExisting: number;
  yearActualRetail: number;
  yearPct: number | null;
  /** Kumulatif Januari s.d. bulan terpilih. */
  cumulativeTarget: number;
  cumulativeActual: number;
  cumulativePct: number | null;
  /** Hutang s.d. bulan sebelum bulan terpilih (negatif = tabungan). */
  hutangTotal: number;
  hutangNew: number;
  hutangExisting: number;
  /** Catatan bila ada bulan kumulatif yang pembagiannya belum diisi. */
  hutangCatatan: string | null;
  bebanTotal: number;
  bebanNew: number;
  bebanExisting: number;
  /** Sisa target tahunan setelah realisasi kumulatif s.d. bulan terpilih. */
  sisaTarget: number;
  /** Jumlah bulan setelah bulan terpilih dalam tahun ini. */
  sisaBulan: number;
  /** Rata-rata beban per bulan tersisa (null bila tidak ada sisa bulan). */
  sisaBebanRataRata: number | null;
  /** Ritme bulan berjalan (hanya bila bulan terpilih = bulan ini). */
  ritme: {
    hariBerjalan: number;
    hariDalamBulan: number;
    targetProRata: number;
    /** Realisasi vs target pro-rata hari berjalan (%). */
    pctRitme: number | null;
  } | null;
}

export interface DistribusiData {
  /** Bulan terpilih "YYYY-MM". */
  period: string;
  monthTarget: number;
  monthActual: number;
  monthPct: number | null;
  targetNew: number;
  targetExisting: number;
  splitFilled: boolean;
  monthNewActual: number;
  monthExistingActual: number;
  monthRetailActual: number;
  monthNewPct: number | null;
  monthExistingPct: number | null;
  /** Target tahun berjalan + hutang target (konsep 2026-12-15). */
  target: TargetOmzet;
  pipeline: ReturnType<typeof computePipeline>;
  newCustomer: {
    steps: NewStep[];
    totalLeads: number;
    totalValue: number;
  };
  eksisting: {
    buyers: number;
    repeatCustomers: number;
    repeatRate: number | null;
    repeatRevenue: number;
    repeatRevenueShare: number | null;
    avgTransactionValue: number | null;
    frequency: number | null;
    revenuePerCustomer: number | null;
    unitsPerTransaction: number | null;
    totalRevenue: number;
    totalOrders: number;
    soRevenue: number;
    posRevenue: number;
    retail: { count: number; revenue: number };
    memberBuyers: number;
  };
  perSource: SourceStat[];
  campaigns: CampaignStat[];
  activeCampaigns: number;
  totalCampaignBudget: number;
  referralLeads: number;
  referralValue: number;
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
  /** Faktur/piutang — bukti penjualan sudah difakturkan (tanggal faktur). */
  receivables?: Receivable[];
  /** Retur penjualan — yang selesai mengurangi realisasi bulan retur. */
  salesReturns?: SalesReturnRow[];
  /** Bulan terpilih "YYYY-MM"; default bulan berjalan. */
  period?: string;
  /** Hari ini "YYYY-MM-DD" (zona Jakarta); default tanggal sistem. */
  today?: string;
}): DistribusiData {
  const { leads, customers, salesOrders, posSales, quotations, campaigns, members, vouchers } = input;
  // Target per sales adalah rincian; target perusahaan tetap satu-satunya
  // dasar Distribusi + hutang target supaya tidak terhitung dobel.
  const targets = input.targets.filter((t) => !t.targetScope || t.targetScope === "perusahaan");
  const receivables = input.receivables ?? [];
  const salesReturns = (input.salesReturns ?? []).filter((r) => r.status === "selesai" && r.refundTotal > 0);
  const today = input.today ?? new Date().toISOString().slice(0, 10);
  const period = input.period ?? today.slice(0, 7);

  const pipeline = computePipeline(leads, quotations, salesOrders);

  // ── Transaksi: faktur terbit (SO) + struk POS, didedup ──────────────
  const soById = new Map(salesOrders.map((so) => [so.id, so]));
  const posLinkedSoIds = new Set(posSales.map((p) => p.salesOrderId).filter((id) => id !== ""));
  const invsBySo = new Map<string, Receivable[]>();
  const invsNoSo: Receivable[] = [];
  for (const r of receivables) {
    if (r.status === "dibatalkan") continue; // void faktur keluar realisasi
    if (r.salesOrderId && posLinkedSoIds.has(r.salesOrderId)) continue; // faktur POS: dihitung lewat struk
    if (r.salesOrderId) {
      const list = invsBySo.get(r.salesOrderId) ?? [];
      list.push(r);
      invsBySo.set(r.salesOrderId, list);
    } else {
      invsNoSo.push(r);
    }
  }
  const invoiceDateOf = (r: Receivable) => toDateStr(r.invoiceDate || r.createdAt || "");
  const txns: Txn[] = [];
  for (const [soId, invs] of invsBySo) {
    const so = soById.get(soId);
    const dates = invs.map(invoiceDateOf).filter((d) => d !== "").sort();
    txns.push({
      id: soId,
      customerId: so?.customerId ?? invs[0].customerId,
      total: invs.reduce((s, r) => s + r.amount, 0),
      date: dates[0] ?? "",
      source: "so",
      units: so ? so.items.reduce((s, i) => s + i.qty, 0) : 0,
      createdAt: so ? toDateStr(so.createdAt) : (dates[0] ?? ""),
    });
  }
  for (const r of invsNoSo) {
    txns.push({
      id: r.id,
      customerId: r.customerId,
      total: r.amount,
      date: invoiceDateOf(r),
      source: "so",
      units: 0,
      createdAt: invoiceDateOf(r),
    });
  }
  for (const p of posSales) {
    if (p.status === "dibatalkan") continue; // void POS keluar realisasi
    txns.push({
      id: p.id,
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
  const firstTxn = new Map<string, Txn>();
  for (const [cust, list] of txnsByCustomer) {
    const dated = list.filter((t) => t.date !== "");
    if (dated.length > 0) firstTxn.set(cust, [...dated].sort(txnOrder)[0]);
  }
  const isFirstTxn = (t: Txn) => firstTxn.get(t.customerId)?.id === t.id;

  // ── Realisasi per bulan per kantong (termasuk retur) ────────────────
  interface MonthActual { new: number; existing: number; retail: number }
  const actualByPeriod = new Map<string, MonthActual>();
  const bucket = (p: string): MonthActual => {
    const cur = actualByPeriod.get(p) ?? { new: 0, existing: 0, retail: 0 };
    actualByPeriod.set(p, cur);
    return cur;
  };
  for (const t of txns) {
    if (!t.date) continue;
    const b = bucket(t.date.slice(0, 7));
    if (t.customerId === RETAIL_CUSTOMER_ID) b.retail += t.total;
    else if (isFirstTxn(t)) b.new += t.total;
    else b.existing += t.total;
  }
  for (const r of salesReturns) {
    const date = toDateStr(r.createdAt);
    if (!date) continue;
    const b = bucket(date.slice(0, 7));
    if (r.customerId === RETAIL_CUSTOMER_ID) b.retail -= r.refundTotal;
    else if (firstTxn.get(r.customerId)?.date.slice(0, 7) === date.slice(0, 7)) b.new -= r.refundTotal;
    else b.existing -= r.refundTotal;
  }
  const actualOf = (p: string): MonthActual => actualByPeriod.get(p) ?? { new: 0, existing: 0, retail: 0 };

  // ── Target bulan terpilih ───────────────────────────────────────────
  const periodTargets = targets.filter((t) => t.period === period);
  const monthTarget = periodTargets.reduce((s, t) => s + t.target, 0);
  const targetNew = periodTargets.reduce((s, t) => s + (t.targetNew ?? 0), 0);
  const targetExisting = periodTargets.reduce((s, t) => s + (t.targetExisting ?? 0), 0);
  const splitFilled = targetNew + targetExisting > 0;
  const mAct = actualOf(period);
  const monthNewActual = mAct.new;
  const monthExistingActual = mAct.existing;
  const monthRetailActual = mAct.retail;
  const monthActual = monthNewActual + monthExistingActual + monthRetailActual;
  const monthPct = pctOrNull(monthActual, monthTarget);
  const monthNewPct = pctOrNull(monthNewActual, targetNew);
  const monthExistingPct = pctOrNull(monthExistingActual, targetExisting);

  // ── Target tahun berjalan + hutang target ───────────────────────────
  const year = Number(period.slice(0, 4));
  const targetByPeriod = new Map<string, { target: number; targetNew: number; targetExisting: number }>();
  for (const t of targets) {
    const cur = targetByPeriod.get(t.period) ?? { target: 0, targetNew: 0, targetExisting: 0 };
    cur.target += t.target;
    cur.targetNew += t.targetNew ?? 0;
    cur.targetExisting += t.targetExisting ?? 0;
    targetByPeriod.set(t.period, cur);
  }
  const months: MonthTargetRow[] = [];
  let cumTarget = 0;
  let cumActual = 0;
  let hutangTotalRun = 0;
  let hutangNewRun = 0;
  let hutangExistingRun = 0;
  let unfilledBefore = 0;
  for (const p of yearPeriods(year)) {
    const tg = targetByPeriod.get(p) ?? { target: 0, targetNew: 0, targetExisting: 0 };
    const act = actualOf(p);
    const actual = act.new + act.existing + act.retail;
    const split = tg.targetNew + tg.targetExisting > 0;
    const row: MonthTargetRow = {
      period: p,
      target: tg.target,
      targetNew: tg.targetNew,
      targetExisting: tg.targetExisting,
      splitFilled: split,
      actual,
      actualNew: act.new,
      actualExisting: act.existing,
      actualRetail: act.retail,
      pct: pctOrNull(actual, tg.target),
      hutangTotal: hutangTotalRun,
      hutangNew: hutangNewRun,
      hutangExisting: hutangExistingRun,
      bebanTotal: tg.target + hutangTotalRun,
      bebanNew: tg.targetNew + hutangNewRun,
      bebanExisting: tg.targetExisting + hutangExistingRun,
    };
    months.push(row);
    if (p <= period) {
      cumTarget += tg.target;
      cumActual += actual;
    }
    if (p < period && tg.target > 0 && !split) unfilledBefore += 1;
    // Hutang bulan berikutnya = kekurangan kumulatif s.d. bulan ini.
    hutangTotalRun += tg.target - actual;
    if (split) {
      hutangNewRun += tg.targetNew - act.new;
      hutangExistingRun += tg.targetExisting - act.existing;
    }
  }
  const selRow = months.find((m) => m.period === period) ?? months[0];
  const yearTarget = months.reduce((s, m) => s + m.target, 0);
  const yearTargetNew = months.reduce((s, m) => s + m.targetNew, 0);
  const yearTargetExisting = months.reduce((s, m) => s + m.targetExisting, 0);
  const yearActualNew = months.reduce((s, m) => s + m.actualNew, 0);
  const yearActualExisting = months.reduce((s, m) => s + m.actualExisting, 0);
  const yearActualRetail = months.reduce((s, m) => s + m.actualRetail, 0);
  const yearActual = yearActualNew + yearActualExisting + yearActualRetail;
  const monthIndex = Number(period.slice(5, 7));
  const sisaBulan = 12 - monthIndex;
  const sisaTarget = yearTarget - cumActual;
  let ritme: TargetOmzet["ritme"] = null;
  if (period === today.slice(0, 7)) {
    const hariBerjalan = Number(today.slice(8, 10));
    const hariDalamBulan = new Date(year, monthIndex, 0).getDate();
    const targetProRata = Math.round((monthTarget * hariBerjalan) / hariDalamBulan);
    ritme = {
      hariBerjalan,
      hariDalamBulan,
      targetProRata,
      pctRitme: pctOrNull(monthActual, targetProRata),
    };
  }
  const target: TargetOmzet = {
    year,
    months,
    yearTarget,
    yearTargetNew,
    yearTargetExisting,
    yearActual,
    yearActualNew,
    yearActualExisting,
    yearActualRetail,
    yearPct: pctOrNull(yearActual, yearTarget),
    cumulativeTarget: cumTarget,
    cumulativeActual: cumActual,
    cumulativePct: pctOrNull(cumActual, cumTarget),
    hutangTotal: selRow.hutangTotal,
    hutangNew: selRow.hutangNew,
    hutangExisting: selRow.hutangExisting,
    hutangCatatan:
      unfilledBefore > 0
        ? `${unfilledBefore} bulan sebelumnya pembagian New/Eksisting-nya belum diisi, jadi hutang per kantong belum termasuk bulan itu (hutang total tetap lengkap).`
        : null,
    bebanTotal: selRow.bebanTotal,
    bebanNew: selRow.bebanNew,
    bebanExisting: selRow.bebanExisting,
    sisaTarget,
    sisaBulan,
    sisaBebanRataRata: sisaBulan > 0 ? Math.round(sisaTarget / sisaBulan) : null,
    ritme,
  };

  // ── Corong atas — New Customer, ala pipeline ────────────────────────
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
      { key: "masuk", label: "Lead masuk", count: st.baru.count, value: st.baru.value, conversionFromPrev: null, conversionNote: "Langkah pertama" },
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
  // Pemasukan seumur hidup bersih setelah retur selesai.
  const returnsByCustomer = new Map<string, number>();
  let namedReturns = 0;
  let soReturns = 0;
  let posReturns = 0;
  let retailReturns = 0;
  for (const r of salesReturns) {
    if (r.customerId === RETAIL_CUSTOMER_ID) {
      retailReturns += r.refundTotal;
      continue;
    }
    namedReturns += r.refundTotal;
    returnsByCustomer.set(r.customerId, (returnsByCustomer.get(r.customerId) ?? 0) + r.refundTotal);
    if (r.salesOrderId) soReturns += r.refundTotal;
    else posReturns += r.refundTotal;
  }
  const buyers = txnsByCustomer.size;
  let repeatCustomers = 0;
  let repeatRevenue = 0;
  for (const [cust, list] of txnsByCustomer) {
    if (list.length >= 2) {
      repeatCustomers += 1;
      repeatRevenue += list.reduce((s, t) => s + t.total, 0) - (returnsByCustomer.get(cust) ?? 0);
    }
  }
  const namedRevenue = namedTxns.reduce((s, t) => s + t.total, 0) - namedReturns;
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
    soRevenue: namedTxns.filter((t) => t.source === "so").reduce((s, t) => s + t.total, 0) - soReturns,
    posRevenue: namedTxns.filter((t) => t.source === "pos").reduce((s, t) => s + t.total, 0) - posReturns,
    retail: {
      count: retailTxns.length,
      revenue: retailTxns.reduce((s, t) => s + t.total, 0) - retailReturns,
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
    const s = ensure(t.customerId === RETAIL_CUSTOMER_ID ? "POS Retail" : (sourceByCustomer.get(t.customerId) ?? "Lainnya"));
    s.orders += 1;
    s.orderValue += t.total;
  }
  for (const r of salesReturns) {
    const s = ensure(r.customerId === RETAIL_CUSTOMER_ID ? "POS Retail" : (sourceByCustomer.get(r.customerId) ?? "Lainnya"));
    s.orderValue -= r.refundTotal;
  }
  const totalOrderValue = [...perSourceMap.values()].reduce((s, x) => s + x.orderValue, 0);
  const perSource = [...perSourceMap.values()]
    .map((s) => ({ ...s, orderShare: pctOrNull(s.orderValue, totalOrderValue) }))
    .sort((a, b) => b.orderValue - a.orderValue || b.leads - a.leads);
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
    target,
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

/** Periode bulan sebelum bulan berjalan (untuk pengingat tutup buku). */
export function previousPeriod(today: string): string {
  return addMonths(today.slice(0, 7), -1);
}
