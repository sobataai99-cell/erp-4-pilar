import { eq } from "drizzle-orm";
import { db as realDb } from "@/db";
import * as schema from "@/db/schema";
import { calcTier, pointsFor, type MemberTier } from "./pricing";
import { dateInJakarta } from "./data";
import {
  applyStockIn,
  applyStockOutAverage,
  applyStockOutSnapshot,
  avgToDb,
  cumulativeSnapshotCost,
  effectiveAvg,
  parseAvg,
  stateFromProduct,
  type AvgState,
} from "./average-cost";

/**
 * Mesin Pembalikan Transaksi (Standar Amir, 2026-12-29).
 *
 * Prinsip: batal/void/retur/refund/koreksi = DOKUMEN PEMBALIK (REV-xxx)
 * bertanggal hari ini (periode berjalan; asal di bulan terkunci tetap
 * dibalik di periode berjalan), terhubung dokumen asal, alasan wajib,
 * pelaku tercatat di audit log. Dokumen asal tidak dihapus.
 *
 * Satu aksi membalik semua rantai: omzet, piutang/hutang, kas akun asal,
 * stok, HPP/persediaan, PPN + faktur pajak, poin/voucher, target/KPI
 * (lewat status dokumen + dokumen retur — dihitung tepat satu kali di
 * laporan), status & sisa dokumen asal.
 *
 * Transaksional: rencana (plan) dibangun & divalidasi penuh dulu dari
 * snapshot data; semua tulisan dikumpulkan lalu dieksekusi SEKALI lewat
 * db.batch() Neon (atomik — gagal di tengah = semua batal). Tidak ada
 * tulisan sebelum validasi lolos.
 *
 * Snapshot: harga/HPP/tarif memakai nilai transaksi asal (item dokumen,
 * batch stok asal, baris payroll), bukan master hari ini.
 *
 * Persediaan rata-rata tertimbang (2026-12-30): stok masuk kembali
 * (void/retur penjualan) dinilai snapshot HPP asal lalu rata-rata
 * dihitung ulang; stok keluar ke supplier (retur/void pembelian) dinilai
 * harga beli asal lalu rata-rata sisa = nilai sisa ÷ qty sisa. Nilai
 * persediaan + rata-rata produk ikut diperbarui dalam batch atomik yang
 * sama dengan jurnal pembaliknya.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = any;

export type ReversalKind =
  | "void_faktur_jual" | "void_faktur_beli" | "void_pos"
  | "batal_bayar_piutang" | "batal_bayar_hutang" | "batal_payroll"
  | "batal_so" | "batal_po" | "koreksi_beban" | "koreksi_biaya_marketing"
  | "lead_dibuka" | "retur_jual" | "retur_beli";

export const REVERSAL_LABEL: Record<string, string> = {
  void_faktur_jual: "Void faktur penjualan",
  void_faktur_beli: "Void faktur pembelian",
  void_pos: "Void penjualan POS",
  batal_bayar_piutang: "Batal pembayaran piutang",
  batal_bayar_hutang: "Batal pembayaran hutang",
  batal_payroll: "Batal pembayaran payroll",
  batal_so: "Batal Sales Order",
  batal_po: "Batal Purchase Order",
  koreksi_beban: "Koreksi beban/kas keluar",
  koreksi_biaya_marketing: "Koreksi biaya marketing",
  lead_dibuka: "Lead menang dibuka lagi",
  retur_jual: "Retur penjualan",
  retur_beli: "Retur pembelian",
};

/** Jenis pembalikan penuh: hanya boleh satu yang menunggu/selesai per dokumen. */
const FULL_KINDS = new Set(["void_faktur_jual", "void_faktur_beli", "void_pos", "batal_payroll", "batal_so", "batal_po", "koreksi_beban"]);

export type ReversalPlan = {
  ok: boolean;
  error?: string;
  kind: ReversalKind;
  refType: string;
  refId: string;
  amount: number;
  /** Ringkasan rantai yang dibalik (untuk pop-up + payload snapshot). */
  summary: string[];
  payload: Record<string, unknown>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  queries: any[];
  journalId: string;
};

const rp = (n: number) => `Rp${Math.round(n).toLocaleString("id-ID")}`;
export function todayJakarta(): string {
  return dateInJakarta(new Date());
}

type Snap = Awaited<ReturnType<typeof loadSnap>>;
async function loadSnap(db: Db) {
  const [
    products, batches, stockItems, coa, cashAccounts, cashTransactions,
    receivables, payables, salesOrders, salesOrderItems, purchaseOrders, purchaseOrderItems,
    posSales, posSaleItems, salesReturns, salesReturnItems, purchaseReturns, purchaseReturnItems,
    members, pointLedger, vouchers, voucherUses, taxInvoices, taxInputs,
    payrollRuns, payrollLines, leads, deliveries, workOrders,
    marketingActivities, marketingActivityChannels, journalEntries, reversals,
    companySettings, periodClosings, serialNumbers, stockMoves,
  ] = await Promise.all([
    db.select().from(schema.products), db.select().from(schema.batches),
    db.select().from(schema.stockItems), db.select().from(schema.chartOfAccounts),
    db.select().from(schema.cashAccounts), db.select().from(schema.cashTransactions),
    db.select().from(schema.receivables), db.select().from(schema.payables),
    db.select().from(schema.salesOrders), db.select().from(schema.salesOrderItems),
    db.select().from(schema.purchaseOrders), db.select().from(schema.purchaseOrderItems),
    db.select().from(schema.posSales), db.select().from(schema.posSaleItems),
    db.select().from(schema.salesReturns), db.select().from(schema.salesReturnItems),
    db.select().from(schema.purchaseReturns), db.select().from(schema.purchaseReturnItems),
    db.select().from(schema.members), db.select().from(schema.pointLedger),
    db.select().from(schema.vouchers), db.select().from(schema.voucherUses),
    db.select().from(schema.taxInvoices), db.select().from(schema.taxInputs),
    db.select().from(schema.payrollRuns), db.select().from(schema.payrollLines),
    db.select().from(schema.leads), db.select().from(schema.deliveries),
    db.select().from(schema.workOrders), db.select().from(schema.marketingActivities),
    db.select().from(schema.marketingActivityChannels), db.select().from(schema.journalEntries),
    db.select().from(schema.reversals), db.select().from(schema.companySettings),
    db.select().from(schema.periodClosings), db.select().from(schema.serialNumbers),
    db.select().from(schema.stockMoves),
  ]);
  return {
    products, batches, stockItems, coa, cashAccounts, cashTransactions,
    receivables, payables, salesOrders, salesOrderItems, purchaseOrders, purchaseOrderItems,
    posSales, posSaleItems, salesReturns, salesReturnItems, purchaseReturns, purchaseReturnItems,
    members, pointLedger, vouchers, voucherUses, taxInvoices, taxInputs,
    payrollRuns, payrollLines, leads, deliveries, workOrders,
    marketingActivities, marketingActivityChannels, journalEntries, reversals,
    companySettings, periodClosings, serialNumbers, stockMoves,
  };
}

function setting(s: Snap, key: string, fallback: string): string {
  return s.companySettings.find((r: { key: string }) => r.key === key)?.value ?? fallback;
}

/** Pembangun rencana: kumpulkan query, jangan eksekusi apa pun. */
class Plan {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  queries: any[] = [];
  summary: string[] = [];
  journalId = "";
  private jeCount = 0;
  private batchDelta = new Map<number, number>(); // batchId -> delta qty
  private batchInValue = new Map<number, { qty: number; value: number }>(); // batch lama -> nilai masuk (harga batch gabungan)
  private newBatches = new Map<string, { productId: string; warehouse: string; batchNo: string; qty: number; costPrice: number; totalCost: number }>();
  private avgStates = new Map<string, AvgState>(); // productId -> keadaan rata-rata sesudah rencana
  private stockFinal = new Map<string, number>(); // product|warehouse -> qty akhir
  private cashDelta = new Map<number, number>();
  private memberPatch = new Map<string, { totalSpent?: number; pointsBalance?: number }>();

  constructor(private db: Db, private s: Snap, public revId: string, public today: string) {}

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  add(q: any) { this.queries.push(q); }
  note(text: string) { this.summary.push(text); }

  /** Jurnal pembalik seimbang; akun harus ada di COA. */
  journal(description: string, lines: { code: string; debit?: number; kredit?: number }[]): string | null {
    const clean = lines.filter((l) => (l.debit ?? 0) > 0 || (l.kredit ?? 0) > 0);
    if (clean.length === 0) return null;
    const debit = clean.reduce((a, l) => a + (l.debit ?? 0), 0);
    const kredit = clean.reduce((a, l) => a + (l.kredit ?? 0), 0);
    if (debit !== kredit || debit <= 0) throw new Error(`Jurnal pembalik tidak seimbang: debit ${debit} ≠ kredit ${kredit}`);
    const byCode = new Map(this.s.coa.map((a: { code: string; id: number }) => [a.code, a.id]));
    for (const l of clean) if (!byCode.has(l.code)) throw new Error(`Akun ${l.code} tidak ditemukan di COA`);
    let max = 0;
    for (const r of this.s.journalEntries) {
      const n = Number(String(r.id).replace("JE-", ""));
      if (Number.isFinite(n) && n > max) max = n;
    }
    const id = `JE-${String(max + 1 + this.jeCount).padStart(3, "0")}`;
    this.jeCount++;
    if (!this.journalId) this.journalId = id;
    this.add(this.db.insert(schema.journalEntries).values({
      id, companyId: 1, date: this.today, sourceType: "pembalikan", sourceId: this.revId,
      description, status: "posted",
    }));
    for (const l of clean) {
      this.add(this.db.insert(schema.journalLines).values({
        entryId: id, accountId: byCode.get(l.code), debit: l.debit ?? 0, kredit: l.kredit ?? 0,
      }));
    }
    this.note(`Jurnal ${id}: debit = kredit ${rp(debit)}`);
    return id;
  }

  private stockKey(productId: string, warehouse: string) { return `${productId}|${warehouse}`; }
  private initStock(productId: string, warehouse: string) {
    const k = this.stockKey(productId, warehouse);
    if (!this.stockFinal.has(k)) {
      const total = this.s.batches
        .filter((b: { productId: string; warehouse: string }) => b.productId === productId && b.warehouse === warehouse)
        .reduce((a: number, b: { qty: number }) => a + b.qty, 0);
      this.stockFinal.set(k, total);
    }
    return k;
  }

  /** Keadaan rata-rata produk (diinisialisasi sekali dari snapshot data). */
  private avgState(productId: string): AvgState {
    let state = this.avgStates.get(productId);
    if (!state) {
      const product = this.s.products.find((p: { id: string }) => p.id === productId);
      const batches = this.s.batches.filter((b: { productId: string; qty: number }) => b.productId === productId && b.qty > 0);
      const stockQty = this.s.stockItems
        .filter((i: { productId: string }) => i.productId === productId)
        .reduce((a: number, i: { qty: number }) => a + i.qty, 0);
      state = stateFromProduct(product, batches, stockQty);
      this.avgStates.set(productId, state);
    }
    return state;
  }

  /**
   * Stok masuk kembali (batch dokumen pembalik/retur) senilai snapshot
   * asal; rata-rata produk dihitung ulang dari nilai masuk itu.
   */
  stockIn(productId: string, qty: number, costPrice: number, refType: string, refId: string, note: string, warehouse = "Gudang Utama", opts?: { totalCost?: number }) {
    if (qty <= 0) return { unitCost: costPrice, totalCost: 0, avgCostPrice: this.avgState(productId).avg };
    const totalCost = opts?.totalCost !== undefined ? Math.round(opts.totalCost) : Math.round(costPrice * qty);
    const unitCost = totalCost / qty;
    const applied = applyStockIn(this.avgState(productId), qty, totalCost);
    this.avgStates.set(productId, applied.state);
    const k = this.initStock(productId, warehouse);
    this.stockFinal.set(k, (this.stockFinal.get(k) ?? 0) + qty);
    const batchNo = refId;
    const existing = this.s.batches.find((b: { productId: string; warehouse: string; batchNo: string; expiryDate: string }) =>
      b.productId === productId && b.warehouse === warehouse && b.batchNo === batchNo && b.expiryDate === "");
    if (existing) {
      this.batchDelta.set(existing.id, (this.batchDelta.get(existing.id) ?? 0) + qty);
      const cur = this.batchInValue.get(existing.id) ?? { qty: 0, value: 0 };
      cur.qty += qty;
      cur.value += totalCost;
      this.batchInValue.set(existing.id, cur);
    } else {
      const key = `${productId}|${warehouse}|${batchNo}`;
      const cur = this.newBatches.get(key);
      if (cur) { cur.qty += qty; cur.totalCost += totalCost; }
      else this.newBatches.set(key, { productId, warehouse, batchNo, qty, costPrice: Math.round(unitCost), totalCost });
    }
    this.add(this.db.insert(schema.stockMoves).values({
      companyId: 1, productId, type: "masuk", qty, refType, refId, note, batchId: existing?.id ?? null, warehouse,
      unitCost: avgToDb(unitCost), totalCost,
    }));
    // Nomor seri yang terjual lewat dokumen asal kembali tersedia.
    const prod = this.s.products.find((p: { id: string }) => p.id === productId);
    if (prod?.isSerialized) {
      const sold = this.s.serialNumbers
        .filter((x: { productId: string; status: string }) => x.productId === productId && x.status === "terjual")
        .sort((a: { id: number }, b: { id: number }) => b.id - a.id).slice(0, qty);
      for (const sn of sold) {
        this.add(this.db.update(schema.serialNumbers).set({ status: "tersedia", refType, refId }).where(eq(schema.serialNumbers.id, sn.id)));
      }
    }
    return { unitCost, totalCost, avgCostPrice: applied.state.avg };
  }

  /**
   * Stok keluar FEFO; gagal (throw) bila tidak cukup — sebelum ada tulisan.
   * Penilaian "snapshot" (retur/void pembelian): keluar sebesar harga beli
   * asal, rata-rata sisa = nilai sisa ÷ qty sisa; selisih di atas nilai
   * persediaan tercatat dikembalikan sebagai difference (dijurnal
   * pendapatan lain-lain, rata-rata tidak negatif). "rata-rata": HPP
   * memakai rata-rata terbaru.
   */
  stockOut(
    productId: string,
    qty: number,
    refType: string,
    refId: string,
    note: string,
    warehouse = "Gudang Utama",
    opts?: { valuation?: "rata-rata" | "snapshot"; totalCost?: number },
  ): { unitCost: number; totalCost: number; snapshotTotal: number; difference: number; avgCostPrice: number } {
    const state = this.avgState(productId);
    if (qty <= 0) return { unitCost: state.avg, totalCost: 0, snapshotTotal: 0, difference: 0, avgCostPrice: state.avg };
    const k = this.initStock(productId, warehouse);
    const batches = this.s.batches
      .filter((b: { productId: string; warehouse: string }) => b.productId === productId && b.warehouse === warehouse)
      .map((b: { id: number; qty: number; expiryDate: string; batchNo: string; costPrice: number }) => ({
        ...b, qty: b.qty + (this.batchDelta.get(b.id) ?? 0),
      }))
      .filter((b: { qty: number }) => b.qty > 0)
      .sort((a: { expiryDate: string; id: number }, b: { expiryDate: string; id: number }) =>
        (a.expiryDate || "9999-12-31").localeCompare(b.expiryDate || "9999-12-31") || a.id - b.id);
    const available = batches.reduce((a: number, b: { qty: number }) => a + b.qty, 0);
    if (available < qty) {
      throw new Error(`Stok ${productId} di ${warehouse} tidak cukup untuk dibalik (tersedia ${available}, perlu ${qty}) — barang mungkin sudah terpakai/terjual, selesaikan lewat koreksi pemakaian`);
    }
    let totalCost: number;
    let snapshotTotal: number;
    let difference = 0;
    let unitCost: number;
    if (opts?.valuation === "snapshot") {
      snapshotTotal = Math.round(opts.totalCost ?? state.avg * qty);
      const r = applyStockOutSnapshot(state, qty, snapshotTotal);
      this.avgStates.set(productId, r.state);
      totalCost = r.totalCost;
      difference = r.difference;
      unitCost = r.unitCost;
    } else {
      const r = applyStockOutAverage(state, qty);
      this.avgStates.set(productId, r.state);
      totalCost = r.totalCost;
      snapshotTotal = r.totalCost;
      unitCost = r.unitCost;
    }
    let remaining = qty;
    let allocated = 0;
    for (const b of batches) {
      if (remaining <= 0) break;
      const take = Math.min(b.qty, remaining);
      this.batchDelta.set(b.id, (this.batchDelta.get(b.id) ?? 0) - take);
      const upTo = Math.round((totalCost * (qty - remaining + take)) / qty);
      const takeCost = upTo - allocated;
      allocated = upTo;
      this.add(this.db.insert(schema.stockMoves).values({
        companyId: 1, productId, type: "keluar", qty: take, refType, refId,
        note: `${note} (batch ${b.batchNo})`, batchId: b.id, warehouse,
        unitCost: avgToDb(take > 0 ? takeCost / take : unitCost), totalCost: takeCost,
      }));
      remaining -= take;
    }
    this.stockFinal.set(k, (this.stockFinal.get(k) ?? 0) - qty);
    return { unitCost, totalCost, snapshotTotal, difference, avgCostPrice: this.avgStates.get(productId)?.avg ?? state.avg };
  }

  /** Kas/bank akun asal bergerak + arus kas tercatat. delta + = masuk. */
  cash(accountId: number, delta: number, description: string, refType: string, refId: string) {
    if (delta === 0) return;
    this.cashDelta.set(accountId, (this.cashDelta.get(accountId) ?? 0) + delta);
    this.add(this.db.insert(schema.cashTransactions).values({
      companyId: 1, accountId, type: delta > 0 ? "masuk" : "keluar",
      amount: Math.abs(delta), description, refType, refId,
    }));
    const acc = this.s.cashAccounts.find((a: { id: number }) => a.id === accountId);
    this.note(`Kas ${acc?.name ?? accountId} ${delta > 0 ? "bertambah" : "berkurang"} ${rp(Math.abs(delta))} (akun asal)`);
  }

  cashAccountByName(name: string) {
    return this.s.cashAccounts.find((a: { name: string }) => a.name === name) ?? null;
  }
  /** Kode akun jurnal untuk rekening kas/bank (Kas=1101, bank=1102). */
  cashCode(accountId: number | null, fallback = "1101"): string {
    const acc = this.s.cashAccounts.find((a: { id: number }) => a.id === accountId);
    if (!acc) return fallback;
    return acc.type === "bank" ? "1102" : "1101";
  }

  memberAdjust(memberId: string, dTotalSpent: number, dPoints: number, refType: string, refId: string, note: string) {
    const m = this.s.members.find((x: { id: string }) => x.id === memberId);
    if (!m) return;
    const cur = this.memberPatch.get(memberId) ?? {};
    const totalSpent = Math.max(0, (cur.totalSpent ?? m.totalSpent) + dTotalSpent);
    const pointsBalance = Math.max(0, (cur.pointsBalance ?? m.pointsBalance) + dPoints);
    const appliedPoints = pointsBalance - (cur.pointsBalance ?? m.pointsBalance);
    this.memberPatch.set(memberId, { totalSpent, pointsBalance });
    if (appliedPoints !== 0) {
      this.add(this.db.insert(schema.pointLedger).values({
        companyId: 1, memberId, type: appliedPoints > 0 ? "dapat" : "pakai",
        points: Math.abs(appliedPoints), refType, refId, note,
      }));
      this.note(`Poin member ${appliedPoints > 0 ? "kembali" : "ditarik"} ${Math.abs(appliedPoints)} poin`);
    }
    if (dTotalSpent !== 0) this.note(`Total belanja member ${dTotalSpent > 0 ? "bertambah" : "berkurang"} ${rp(Math.abs(dTotalSpent))}, tier dihitung ulang`);
  }

  /** Tutup rencana: batch stok, rata-rata produk, saldo kas, member — jadi query terakhir. */
  finalize() {
    for (const [batchId, delta] of this.batchDelta) {
      const b = this.s.batches.find((x: { id: number }) => x.id === batchId);
      if (!b) continue;
      const inValue = this.batchInValue.get(batchId);
      const patch: { qty: number; costPrice?: number } = { qty: b.qty + delta };
      if (inValue && b.qty + inValue.qty > 0) {
        const oldUnit = b.costPrice > 0 ? b.costPrice : inValue.value / Math.max(1, inValue.qty);
        patch.costPrice = Math.round((b.qty * oldUnit + inValue.value) / (b.qty + inValue.qty));
      }
      this.add(this.db.update(schema.batches).set(patch).where(eq(schema.batches.id, batchId)));
    }
    for (const nb of this.newBatches.values()) {
      this.add(this.db.insert(schema.batches).values({
        companyId: 1, productId: nb.productId, warehouse: nb.warehouse,
        batchNo: nb.batchNo, expiryDate: "", qty: nb.qty,
        costPrice: nb.qty > 0 ? Math.round(nb.totalCost / nb.qty) : nb.costPrice,
      }));
    }
    for (const [productId, state] of this.avgStates) {
      this.add(this.db.update(schema.products).set({
        avgCostPrice: avgToDb(state.avg),
        inventoryValue: Math.round(state.value),
        avgCostInitialized: true,
      }).where(eq(schema.products.id, productId)));
    }
    for (const [k, qty] of this.stockFinal) {
      const [productId, warehouse] = k.split("|");
      const item = this.s.stockItems.find((i: { productId: string; warehouse: string }) => i.productId === productId && i.warehouse === warehouse);
      if (item) this.add(this.db.update(schema.stockItems).set({ qty, updatedAt: new Date() }).where(eq(schema.stockItems.id, item.id)));
      else if (qty > 0) this.add(this.db.insert(schema.stockItems).values({ companyId: 1, productId, warehouse, qty, updatedAt: new Date() }));
    }
    for (const [accountId, delta] of this.cashDelta) {
      const acc = this.s.cashAccounts.find((a: { id: number }) => a.id === accountId);
      if (acc) this.add(this.db.update(schema.cashAccounts).set({ balance: acc.balance + delta }).where(eq(schema.cashAccounts.id, accountId)));
    }
    for (const [memberId, patch] of this.memberPatch) {
      const m = this.s.members.find((x: { id: string }) => x.id === memberId);
      if (!m) continue;
      const totalSpent = patch.totalSpent ?? m.totalSpent;
      this.add(this.db.update(schema.members).set({
        totalSpent, tier: calcTier(totalSpent), pointsBalance: patch.pointsBalance ?? m.pointsBalance,
      }).where(eq(schema.members.id, memberId)));
    }
  }
}

// ── Pembantu hitungan asal ───────────────────────────────────────────────

/** Total retur penjualan selesai untuk satu faktur/SO/POS. */
function returnedSales(s: Snap, match: { invoiceId?: string; salesOrderId?: string; posSaleId?: string }): number {
  return s.salesReturns
    .filter((r: { status: string; invoiceId: string; salesOrderId: string; posSaleId: string }) =>
      r.status === "selesai" &&
      ((match.invoiceId && r.invoiceId === match.invoiceId) ||
        (match.posSaleId && r.posSaleId === match.posSaleId) ||
        (match.salesOrderId && r.salesOrderId === match.salesOrderId && !r.posSaleId)))
    .reduce((a: number, r: { refundTotal: number }) => a + r.refundTotal, 0);
}
function returnedPurchase(s: Snap, purchaseOrderId: string): number {
  return s.purchaseReturns
    .filter((r: { status: string; purchaseOrderId: string }) => r.status === "selesai" && r.purchaseOrderId === purchaseOrderId)
    .reduce((a: number, r: { total: number }) => a + r.total, 0);
}
/** Qty sudah diretur (selesai + menunggu) per produk untuk batas kumulatif. */
function returnedQtySales(s: Snap, match: { salesOrderId?: string; posSaleId?: string }, excludeReturnId = ""): Map<string, number> {
  const ids = new Set(s.salesReturns
    .filter((r: { id: string; status: string; salesOrderId: string; posSaleId: string }) =>
      r.id !== excludeReturnId && (r.status === "selesai" || r.status === "menunggu") &&
      ((match.posSaleId && r.posSaleId === match.posSaleId) || (match.salesOrderId && r.salesOrderId === match.salesOrderId && !r.posSaleId)))
    .map((r: { id: string }) => r.id));
  const out = new Map<string, number>();
  for (const it of s.salesReturnItems) if (ids.has(it.returnId)) out.set(it.productId, (out.get(it.productId) ?? 0) + it.qty);
  return out;
}
function returnedQtyPurchase(s: Snap, purchaseOrderId: string, excludeReturnId = ""): Map<string, number> {
  const ids = new Set(s.purchaseReturns
    .filter((r: { id: string; status: string; purchaseOrderId: string }) =>
      r.id !== excludeReturnId && r.purchaseOrderId === purchaseOrderId && (r.status === "selesai" || r.status === "menunggu"))
    .map((r: { id: string }) => r.id));
  const out = new Map<string, number>();
  for (const it of s.purchaseReturnItems) if (ids.has(it.returnId)) out.set(it.productId, (out.get(it.productId) ?? 0) + it.qty);
  return out;
}

type OriginItem = {
  productId: string;
  qty: number;
  price: number;
  costPrice?: number | string;
  costTotal?: number;
  costSnapshot?: boolean;
};

/**
 * Snapshot HPP total satu baris dokumen asal penjualan.
 * Urutan: snapshot baris (cost_total saat barang keluar, termasuk isian
 * migrasi 0018 untuk transaksi lama) → snapshot mutasi stok asal
 * (stock_moves POS/DO) → rata-rata berjalan/master (data sangat lama
 * tanpa snapshot; angka terbaik yang tersedia, dicatat di laporan).
 */
function originCostTotal(
  s: Snap,
  item: OriginItem,
  originRef?: { refTypes: string[]; refId: string },
): number {
  if (item.costSnapshot) return Math.round(item.costTotal ?? parseAvg(item.costPrice) * item.qty);
  if (originRef?.refId) {
    const moves = s.stockMoves.filter((m: { productId: string; type: string; refType: string; refId: string; totalCost?: number }) =>
      m.productId === item.productId && m.type === "keluar" &&
      originRef.refTypes.includes(m.refType) && m.refId === originRef.refId && (m.totalCost ?? 0) > 0);
    const moveQty = moves.reduce((a: number, m: { qty: number }) => a + m.qty, 0);
    const moveTotal = moves.reduce((a: number, m: { totalCost?: number }) => a + (m.totalCost ?? 0), 0);
    if (moveQty > 0 && moveTotal > 0) return Math.round((moveTotal * item.qty) / moveQty);
  }
  const prod = s.products.find((p: { id: string }) => p.id === item.productId);
  return Math.round(effectiveAvg(prod) * item.qty);
}

/** Qty retur penjualan selesai yang kondisinya baik, per produk. */
function returnedGoodQtySales(s: Snap, match: { salesOrderId?: string; posSaleId?: string }, excludeReturnId = ""): Map<string, number> {
  const ids = new Set(s.salesReturns
    .filter((r: { id: string; status: string; salesOrderId: string; posSaleId: string }) =>
      r.id !== excludeReturnId && r.status === "selesai" &&
      ((match.posSaleId && r.posSaleId === match.posSaleId) || (match.salesOrderId && r.salesOrderId === match.salesOrderId && !r.posSaleId)))
    .map((r: { id: string }) => r.id));
  const out = new Map<string, number>();
  for (const it of s.salesReturnItems) {
    if (ids.has(it.returnId) && it.condition === "baik") out.set(it.productId, (out.get(it.productId) ?? 0) + it.qty);
  }
  return out;
}

/** Akun kas asal pembayaran faktur (transaksi kas terakhir belum dibalik). */
function originCashAccount(s: Snap, refTypes: string[], refId: string) {
  const txs = s.cashTransactions
    .filter((t: { refType: string; refId: string; reversedBy: string }) => refTypes.includes(t.refType) && t.refId === refId && !t.reversedBy)
    .sort((a: { id: number }, b: { id: number }) => b.id - a.id);
  if (txs.length === 0) return null;
  return s.cashAccounts.find((a: { id: number }) => a.id === txs[0].accountId) ?? null;
}

/**
 * Rantai pembalik penjualan bersama (void faktur / void POS / batal SO
 * berfaktur). Membalik omzet+DPP, PPN, piutang, kas refund akun asal,
 * stok+HPP, faktur pajak, poin/voucher/member. Target berkurang satu
 * kali: faktur/POS berstatus dibatalkan dikeluarkan dari realisasi.
 */
function planSalesVoid(db: Db, s: Snap, plan: Plan, input: {
  invoice?: Snap["receivables"][number] | null;
  pos?: Snap["posSales"][number] | null;
  so?: Snap["salesOrders"][number] | null;
  items: OriginItem[];
  dpp: number; ppn: number; total: number;
  label: string;
}) {
  const { invoice, pos, so, items, dpp, ppn, total } = input;
  // Stok + HPP kembali sebesar snapshot HPP asal per baris (bukan
  // rata-rata hari ini); rata-rata produk dihitung ulang dari nilai itu.
  const delivery = so
    ? s.deliveries.find((d: { salesOrderId: string; status: string }) => d.salesOrderId === so.id && d.status === "diterima")
      ?? s.deliveries.find((d: { salesOrderId: string }) => d.salesOrderId === so.id)
    : null;
  const originRef = pos
    ? { refTypes: ["POS"], refId: pos.id }
    : delivery ? { refTypes: ["DO"], refId: delivery.id } : undefined;
  let hpp = 0;
  for (const it of items) {
    const lineCost = originCostTotal(s, it, originRef);
    hpp += lineCost;
    plan.stockIn(it.productId, it.qty, it.qty > 0 ? lineCost / it.qty : 0, "pembalikan", plan.revId, `Void ${input.label} — stok kembali`, "Gudang Utama", { totalCost: lineCost });
  }
  if (items.length > 0) plan.note(`Stok kembali ${items.reduce((a, i) => a + i.qty, 0)} unit, HPP dibalik ${rp(hpp)}`);

  // Kas refund: POS selalu lunas di kasir; faktur sebesar yang sudah dibayar.
  const paidPart = pos ? total : Math.min(invoice?.paid ?? 0, total);
  const receivablePart = total - paidPart;
  let cashAcc = pos
    ? originCashAccount(s, ["POS"], pos.id) ?? plan.cashAccountByName(setting(s, pos.paymentMethod === "tunai" ? "pos_cash_account" : "pos_bank_account", pos.paymentMethod === "tunai" ? "Kas" : "Bank BCA"))
    : invoice ? originCashAccount(s, ["INV", "AR"], invoice.id) ?? plan.cashAccountByName("Kas") : null;
  if (paidPart > 0 && !cashAcc) cashAcc = plan.cashAccountByName("Kas");
  if (paidPart > 0 && !cashAcc) throw new Error("Rekening kas asal tidak ditemukan untuk refund");

  plan.journal(`Pembalikan ${input.label} (${plan.revId})`, [
    { code: "4101", debit: dpp },
    ...(ppn > 0 ? [{ code: "2102", debit: ppn }] : []),
    ...(receivablePart > 0 ? [{ code: "1201", kredit: receivablePart }] : []),
    ...(paidPart > 0 ? [{ code: plan.cashCode(cashAcc?.id ?? null), kredit: paidPart }] : []),
    ...(hpp > 0 ? [{ code: "1302", debit: hpp }, { code: "5101", kredit: hpp }] : []),
  ]);
  plan.note(`Omzet berkurang ${rp(dpp)}${ppn > 0 ? `, PPN Keluaran berkurang ${rp(ppn)}` : ""}`);
  if (receivablePart > 0) plan.note(`Piutang berkurang ${rp(receivablePart)}`);
  if (paidPart > 0 && cashAcc) plan.cash(cashAcc.id, -paidPart, `Refund void ${input.label}`, "pembalikan", plan.revId);

  // Dokumen asal berlabel BATAL, tetap terbaca.
  if (invoice) plan.add(db.update(schema.receivables).set({ status: "dibatalkan", paid: 0 }).where(eq(schema.receivables.id, invoice.id)));
  if (pos) plan.add(db.update(schema.posSales).set({ status: "dibatalkan" }).where(eq(schema.posSales.id, pos.id)));
  if (so) plan.add(db.update(schema.salesOrders).set({ status: "dibatalkan" }).where(eq(schema.salesOrders.id, so.id)));
  // Pembayaran asal ditandai sudah dibalik (tidak bisa dibatalkan dua kali).
  for (const t of s.cashTransactions) {
    const isOrigin = (pos && t.refType === "POS" && t.refId === pos.id) || (invoice && (t.refType === "INV" || t.refType === "AR") && t.refId === invoice.id);
    if (isOrigin && !t.reversedBy) {
      plan.add(db.update(schema.cashTransactions).set({ reversedBy: plan.revId }).where(eq(schema.cashTransactions.id, t.id)));
    }
  }
  // Faktur pajak dibatalkan.
  const taxRefs = [invoice?.id, pos?.id].filter(Boolean) as string[];
  for (const t of s.taxInvoices) {
    if (taxRefs.includes(t.invoiceId) && t.status === "terbit") {
      plan.add(db.update(schema.taxInvoices).set({ status: "dibatalkan" }).where(eq(schema.taxInvoices.id, t.id)));
      plan.note(`Faktur pajak ${t.nomor} dibatalkan (PPN ${rp(t.ppn)})`);
    }
  }
  // Member: poin didapat ditarik, poin ditukar kembali, total belanja berkurang.
  const customerId = pos?.customerId ?? invoice?.customerId ?? so?.customerId ?? "";
  const member = (pos?.memberId ? s.members.find((m: { id: string }) => m.id === pos.memberId) : null)
    ?? s.members.find((m: { customerId: string }) => m.customerId === customerId);
  if (member) {
    const earned = pos ? pos.pointsEarned : s.pointLedger
      .filter((p: { memberId: string; type: string; refId: string }) => p.memberId === member.id && p.type === "dapat" && (p.refId === invoice?.id || p.refId === so?.id))
      .reduce((a: number, p: { points: number }) => a + p.points, 0);
    const used = pos ? pos.pointsUsed : 0;
    plan.memberAdjust(member.id, -total, used - earned, "pembalikan", plan.revId, `Poin dibalik — void ${input.label}`);
  }
  // Voucher yang tertukar kembali (kuota pemakaian berkurang).
  if (pos) {
    for (const u of s.voucherUses.filter((x: { refType: string; refId: string }) => x.refType === "POS" && x.refId === pos.id)) {
      const v = s.vouchers.find((x: { id: number }) => x.id === u.voucherId);
      if (v) {
        plan.add(db.update(schema.vouchers).set({ usedCount: Math.max(0, v.usedCount - 1) }).where(eq(schema.vouchers.id, v.id)));
        plan.note(`Voucher ${v.code} kembali (potongan ${rp(u.amount)} dibatalkan)`);
      }
    }
  }
  plan.note("Target omzet & rapot berkurang tepat satu kali (dokumen BATAL keluar dari realisasi)");
  return { hpp, paidPart, receivablePart };
}

// ── Pembangun rencana per jenis ──────────────────────────────────────────

export type ReversalRequest = {
  kind: ReversalKind;
  refId: string;
  reason: string;
  actor: string;
  payload?: Record<string, unknown>;
  /** ID dokumen pembalik yang sudah ada (jalur approval) — dipakai ulang. */
  existingRevId?: string;
};

function nextRevId(s: Snap): string {
  let max = 0;
  for (const r of s.reversals) {
    const n = Number(String(r.id).replace("REV-", ""));
    if (Number.isFinite(n) && n > max) max = n;
  }
  return `REV-${String(max + 1).padStart(3, "0")}`;
}

export async function buildReversalPlan(req: ReversalRequest, db: Db = realDb): Promise<ReversalPlan> {
  const base: ReversalPlan = {
    ok: false, kind: req.kind, refType: "", refId: req.refId, amount: 0,
    summary: [], payload: req.payload ?? {}, queries: [], journalId: "",
  };
  if (!db) return { ...base, error: "Database belum terhubung" };
  if (!req.reason?.trim()) return { ...base, error: "Alasan pembalikan wajib diisi" };
  const s = await loadSnap(db);
  const today = todayJakarta();
  // Periode berjalan terkunci = tidak bisa posting pembalik hari ini.
  const period = today.slice(0, 7);
  if (s.periodClosings.some((p: { period: string; status: string }) => p.period === period && p.status === "terkunci")) {
    return { ...base, error: `Periode berjalan ${period} terkunci (tutup buku) — pembalikan menunggu periode dibuka Owner` };
  }
  // Anti dobel klik / dobel dokumen untuk pembalikan penuh.
  if (FULL_KINDS.has(req.kind)) {
    const dup = s.reversals.find((r: { id: string; kind: string; refId: string; status: string }) =>
      r.kind === req.kind && r.refId === req.refId && (r.status === "menunggu" || r.status === "selesai") && r.id !== req.existingRevId);
    if (dup) return { ...base, error: `Dokumen ini sudah ${dup.status === "menunggu" ? "menunggu approval pembalikan" : "dibatalkan"} (${dup.id}) — tidak bisa dua kali` };
  }
  const revId = req.existingRevId ?? nextRevId(s);
  const plan = new Plan(db, s, revId, today);
  const payload: Record<string, unknown> = { ...(req.payload ?? {}) };
  let refType = "";
  let amount = 0;
  try {
    switch (req.kind) {
      case "void_faktur_jual": {
        refType = "faktur_jual";
        const inv = s.receivables.find((r: { id: string }) => r.id === req.refId);
        if (!inv) throw new Error(`Faktur ${req.refId} tidak ditemukan`);
        if (inv.status === "dibatalkan") throw new Error(`Faktur ${inv.id} sudah BATAL`);
        const pos = s.posSales.find((p: { invoiceId: string; status: string }) => p.invoiceId === inv.id && p.status !== "dibatalkan");
        if (pos) throw new Error(`Faktur ${inv.id} lahir dari POS ${pos.id} — void lewat struk POS supaya kas/poin/voucher ikut berbalik`);
        const returned = returnedSales(s, { invoiceId: inv.id, salesOrderId: inv.salesOrderId });
        if (returned > 0) throw new Error(`Faktur ${inv.id} sudah ada retur selesai ${rp(returned)} — sisa dibalik lewat Retur, bukan void penuh`);
        const so = s.salesOrders.find((x: { id: string }) => x.id === inv.salesOrderId) ?? null;
        const items = so ? s.salesOrderItems.filter((i: { salesOrderId: string }) => i.salesOrderId === so.id) : [];
        const dpp = inv.dpp > 0 ? inv.dpp : inv.amount - inv.ppn;
        amount = inv.amount;
        Object.assign(payload, { snapshot: { amount: inv.amount, paid: inv.paid, dpp, ppn: inv.ppn, soId: so?.id ?? "" } });
        planSalesVoid(db, s, plan, { invoice: inv, so, items, dpp, ppn: inv.ppn, total: inv.amount, label: `faktur ${inv.id}` });
        break;
      }
      case "void_pos": {
        refType = "pos";
        const pos = s.posSales.find((p: { id: string }) => p.id === req.refId);
        if (!pos) throw new Error(`Penjualan POS ${req.refId} tidak ditemukan`);
        if (pos.status === "dibatalkan") throw new Error(`POS ${pos.id} sudah BATAL`);
        const returned = returnedSales(s, { posSaleId: pos.id, invoiceId: pos.invoiceId || undefined });
        if (returned > 0) throw new Error(`POS ${pos.id} sudah ada retur selesai ${rp(returned)} — sisa dibalik lewat Retur POS, bukan void penuh`);
        const items = s.posSaleItems.filter((i: { posSaleId: string }) => i.posSaleId === pos.id);
        const inv = pos.invoiceId ? s.receivables.find((r: { id: string }) => r.id === pos.invoiceId) ?? null : null;
        const so = pos.salesOrderId ? s.salesOrders.find((x: { id: string }) => x.id === pos.salesOrderId) ?? null : null;
        const dpp = pos.total - pos.ppn;
        amount = pos.total;
        Object.assign(payload, { snapshot: { total: pos.total, ppn: pos.ppn, paymentMethod: pos.paymentMethod, customerId: pos.customerId, pointsUsed: pos.pointsUsed, pointsEarned: pos.pointsEarned } });
        planSalesVoid(db, s, plan, { invoice: inv, pos, so, items, dpp, ppn: pos.ppn, total: pos.total, label: `POS ${pos.id}` });
        break;
      }
      case "batal_so": {
        refType = "sales_order";
        const so = s.salesOrders.find((x: { id: string }) => x.id === req.refId);
        if (!so) throw new Error(`Sales Order ${req.refId} tidak ditemukan`);
        if (so.status === "dibatalkan") throw new Error(`SO ${so.id} sudah BATAL`);
        const inv = s.receivables.find((r: { salesOrderId: string; status: string }) => r.salesOrderId === so.id && r.status !== "dibatalkan");
        const pos = s.posSales.find((p: { salesOrderId: string; status: string }) => p.salesOrderId === so.id && p.status !== "dibatalkan");
        amount = so.total;
        if (pos) {
          // SO lahir dari POS: batal SO = void POS (rantai kas/poin/voucher).
          const items = s.posSaleItems.filter((i: { posSaleId: string }) => i.posSaleId === pos.id);
          const posInv = pos.invoiceId ? s.receivables.find((r: { id: string }) => r.id === pos.invoiceId) ?? null : null;
          planSalesVoid(db, s, plan, { invoice: posInv, pos, so, items, dpp: pos.total - pos.ppn, ppn: pos.ppn, total: pos.total, label: `SO ${so.id} (POS ${pos.id})` });
          amount = pos.total;
        } else if (inv) {
          const returned = returnedSales(s, { invoiceId: inv.id, salesOrderId: so.id });
          if (returned > 0) throw new Error(`SO ${so.id} sudah ada retur selesai ${rp(returned)} — sisa dibalik lewat Retur, bukan batal penuh`);
          const items = s.salesOrderItems.filter((i: { salesOrderId: string }) => i.salesOrderId === so.id);
          const dpp = inv.dpp > 0 ? inv.dpp : inv.amount - inv.ppn;
          planSalesVoid(db, s, plan, { invoice: inv, so, items, dpp, ppn: inv.ppn, total: inv.amount, label: `SO ${so.id} (faktur ${inv.id})` });
          amount = inv.amount;
        } else {
          // Belum berfaktur: belum ada omzet/piutang/stok keluar. Bersihkan
          // pengiriman disiapkan + work order berjalan (antrean produksi).
          plan.add(db.update(schema.salesOrders).set({ status: "dibatalkan" }).where(eq(schema.salesOrders.id, so.id)));
          for (const d of s.deliveries.filter((x: { salesOrderId: string; status: string }) => x.salesOrderId === so.id && x.status !== "diterima" && x.status !== "dibatalkan")) {
            plan.add(db.update(schema.deliveries).set({ status: "dibatalkan" }).where(eq(schema.deliveries.id, d.id)));
            plan.note(`Pengiriman ${d.id} dibatalkan`);
          }
          for (const w of s.workOrders.filter((x: { salesOrderId: string; status: string }) => x.salesOrderId === so.id && x.status !== "selesai" && x.status !== "dibatalkan")) {
            plan.add(db.update(schema.workOrders).set({ status: "dibatalkan" }).where(eq(schema.workOrders.id, w.id)));
            plan.note(`Work order ${w.id} dibatalkan (antrean produksi dibersihkan)`);
          }
          plan.note(`SO ${so.id} BATAL sebelum faktur — belum ada omzet/piutang/stok yang perlu dibalik (reservasi stok tidak ada di ERP ini)`);
        }
        Object.assign(payload, { snapshot: { total: so.total, leadId: so.leadId ?? "", customerId: so.customerId } });
        break;
      }
      case "void_faktur_beli":
      case "batal_po": {
        const isPo = req.kind === "batal_po";
        refType = isPo ? "purchase_order" : "faktur_beli";
        const po = isPo
          ? s.purchaseOrders.find((x: { id: string }) => x.id === req.refId)
          : s.purchaseOrders.find((x: { id: string }) => x.id === s.payables.find((p: { id: string }) => p.id === req.refId)?.purchaseOrderId);
        const ap = isPo
          ? s.payables.find((p: { purchaseOrderId: string; status: string }) => p.purchaseOrderId === req.refId && p.status !== "dibatalkan")
          : s.payables.find((p: { id: string }) => p.id === req.refId);
        if (isPo && !po) throw new Error(`Purchase Order ${req.refId} tidak ditemukan`);
        if (!isPo && !ap) throw new Error(`Faktur pembelian ${req.refId} tidak ditemukan`);
        if (po?.status === "dibatalkan" && !ap) throw new Error(`PO ${po.id} sudah BATAL`);
        if (ap?.status === "dibatalkan") throw new Error(`Faktur pembelian ${ap.id} sudah BATAL`);
        if (!ap) {
          // PO belum diterima: belum ada stok/hutang.
          plan.add(db.update(schema.purchaseOrders).set({ status: "dibatalkan" }).where(eq(schema.purchaseOrders.id, po!.id)));
          amount = po!.total;
          plan.note(`PO ${po!.id} BATAL sebelum barang diterima — belum ada stok/hutang yang perlu dibalik`);
          break;
        }
        const returned = po ? returnedPurchase(s, po.id) : 0;
        if (returned > 0) throw new Error(`Sudah ada retur pembelian selesai ${rp(returned)} — sisa dibalik lewat Retur Pembelian, bukan void penuh`);
        const items = po ? s.purchaseOrderItems.filter((i: { purchaseOrderId: string }) => i.purchaseOrderId === po.id) : [];
        const dpp = po ? po.total : ap.amount;
        const ppn = Math.max(0, ap.amount - dpp);
        amount = ap.amount;
        // Barang keluar kembali ke supplier sebesar harga beli asal
        // (snapshot PO); rata-rata sisa = nilai sisa ÷ qty sisa.
        let persediaanKeluar = 0;
        let selisihPersediaan = 0;
        for (const it of items) {
          const out = plan.stockOut(it.productId, it.qty, "pembalikan", revId, `Void ${isPo ? `PO ${po!.id}` : `faktur beli ${ap.id}`} — barang kembali ke supplier`, "Gudang Utama", {
            valuation: "snapshot",
            totalCost: it.price * it.qty,
          });
          persediaanKeluar += out.totalCost;
          selisihPersediaan += out.difference;
        }
        if (items.length > 0) plan.note(`Stok keluar kembali ke supplier ${items.reduce((a: number, i: { qty: number }) => a + i.qty, 0)} unit, persediaan berkurang ${rp(persediaanKeluar)}${selisihPersediaan > 0 ? `, selisih di atas nilai tercatat ${rp(selisihPersediaan)} ke pendapatan lain-lain` : ""}`);
        const paidPart = Math.min(ap.paid, ap.amount);
        const payablePart = ap.amount - paidPart;
        let cashAcc = paidPart > 0 ? originCashAccount(s, ["AP"], ap.id) ?? plan.cashAccountByName("Kas") : null;
        if (paidPart > 0 && !cashAcc) throw new Error("Rekening kas asal tidak ditemukan untuk pengembalian supplier");
        plan.journal(`Pembalikan ${isPo ? `PO ${po!.id}` : `faktur pembelian ${ap.id}`} (${revId})`, [
          ...(payablePart > 0 ? [{ code: "2101", debit: payablePart }] : []),
          ...(paidPart > 0 ? [{ code: plan.cashCode(cashAcc?.id ?? null), debit: paidPart }] : []),
          ...(persediaanKeluar > 0 ? [{ code: "1301", kredit: persediaanKeluar }] : []),
          ...(selisihPersediaan > 0 ? [{ code: "4301", kredit: selisihPersediaan }] : []),
          ...(ppn > 0 ? [{ code: "1105", kredit: ppn }] : []),
        ]);
        plan.note(`Hutang supplier berkurang ${rp(payablePart)}${ppn > 0 ? `, PPN Masukan berkurang ${rp(ppn)}` : ""}`);
        if (paidPart > 0 && cashAcc) plan.cash(cashAcc.id, paidPart, `Pengembalian supplier — void ${ap.id}`, "pembalikan", revId);
        plan.add(db.update(schema.payables).set({ status: "dibatalkan", paid: 0 }).where(eq(schema.payables.id, ap.id)));
        if (po) plan.add(db.update(schema.purchaseOrders).set({ status: "dibatalkan" }).where(eq(schema.purchaseOrders.id, po.id)));
        for (const t of s.cashTransactions) {
          if (t.refType === "AP" && t.refId === ap.id && !t.reversedBy) {
            plan.add(db.update(schema.cashTransactions).set({ reversedBy: revId }).where(eq(schema.cashTransactions.id, t.id)));
          }
        }
        for (const t of s.taxInputs.filter((x: { purchaseOrderId: string }) => po && x.purchaseOrderId === po.id)) {
          plan.add(db.update(schema.taxInputs).set({ dpp: 0, ppn: 0 }).where(eq(schema.taxInputs.id, t.id)));
          plan.note(`PPN Masukan PO ${po!.id} dinolkan (${rp(t.ppn)})`);
        }
        Object.assign(payload, { snapshot: { amount: ap.amount, paid: ap.paid, dpp, ppn, poId: po?.id ?? "", persediaanKeluar, selisihPersediaan } });
        break;
      }
      case "batal_bayar_piutang":
      case "batal_bayar_hutang": {
        const isAr = req.kind === "batal_bayar_piutang";
        refType = isAr ? "faktur_jual" : "faktur_beli";
        const doc = isAr
          ? s.receivables.find((r: { id: string }) => r.id === req.refId)
          : s.payables.find((p: { id: string }) => p.id === req.refId);
        if (!doc) throw new Error(`${isAr ? "Faktur" : "Hutang"} ${req.refId} tidak ditemukan`);
        if (doc.status === "dibatalkan") throw new Error(`Dokumen ${doc.id} sudah BATAL`);
        const wantTxId = Number(payload.cashTxId ?? 0);
        const txs = s.cashTransactions
          .filter((t: { refType: string; refId: string; reversedBy: string; id: number }) =>
            (isAr ? (t.refType === "INV" || t.refType === "AR") : t.refType === "AP") && t.refId === doc.id && !t.reversedBy && (!wantTxId || t.id === wantTxId))
          .sort((a: { id: number }, b: { id: number }) => b.id - a.id);
        const tx = txs[0];
        if (!tx) throw new Error(`Tidak ada pembayaran ${doc.id} yang masih berlaku untuk dibatalkan`);
        if (tx.amount > doc.paid) throw new Error(`Pembayaran ${rp(tx.amount)} melebihi tercatat dibayar ${rp(doc.paid)} — data tidak konsisten, periksa dulu`);
        amount = tx.amount;
        const acc = s.cashAccounts.find((a: { id: number }) => a.id === tx.accountId);
        if (!acc) throw new Error("Rekening kas asal pembayaran tidak ditemukan");
        plan.journal(`Batal pembayaran ${doc.id} (${revId})`, isAr
          ? [{ code: "1201", debit: amount }, { code: plan.cashCode(acc.id), kredit: amount }]
          : [{ code: plan.cashCode(acc.id), debit: amount }, { code: "2101", kredit: amount }]);
        plan.cash(acc.id, isAr ? -amount : amount, `Batal pembayaran ${doc.id}`, "pembalikan", revId);
        const newPaid = doc.paid - amount;
        const returned = isAr
          ? returnedSales(s, { invoiceId: doc.id, salesOrderId: (doc as { salesOrderId?: string }).salesOrderId })
          : returnedPurchase(s, (doc as { purchaseOrderId?: string }).purchaseOrderId ?? "");
        const sisa = doc.amount - returned - newPaid;
        const table = isAr ? schema.receivables : schema.payables;
        plan.add(db.update(table).set({ paid: newPaid, status: sisa <= 0 ? "lunas" : "belum_lunas" }).where(eq(table.id, doc.id)));
        plan.add(db.update(schema.cashTransactions).set({ reversedBy: revId }).where(eq(schema.cashTransactions.id, tx.id)));
        plan.note(`${isAr ? "Piutang" : "Hutang"} ${doc.id} kembali ${rp(amount)}; sisa ${rp(Math.max(0, sisa))}, status ${sisa <= 0 ? "lunas" : "belum lunas"}`);
        Object.assign(payload, { cashTxId: tx.id, snapshot: { amount: doc.amount, paidBefore: doc.paid, accountName: acc.name } });
        break;
      }
      case "batal_payroll": {
        refType = "payroll";
        const run = s.payrollRuns.find((r: { id: string }) => r.id === req.refId);
        if (!run) throw new Error(`Payroll ${req.refId} tidak ditemukan`);
        if (run.status !== "dibayar") throw new Error(`Payroll ${run.id} belum dibayar (status ${run.status}) — tidak ada pembayaran untuk dibatalkan`);
        const lines = s.payrollLines.filter((l: { runId: string }) => l.runId === run.id);
        const totalBpjs = lines.reduce((a: number, l: { bpjs: number }) => a + l.bpjs, 0);
        const totalPph = lines.reduce((a: number, l: { pph21: number }) => a + l.pph21, 0);
        amount = run.totalGross;
        const acc = originCashAccount(s, ["payroll"], run.id) ?? plan.cashAccountByName("Kas");
        if (!acc) throw new Error("Rekening kas asal payroll tidak ditemukan");
        plan.journal(`Batal pembayaran gaji ${run.period} (${revId})`, [
          { code: plan.cashCode(acc.id), debit: run.totalNet },
          ...(totalPph > 0 ? [{ code: "2202", debit: totalPph }] : []),
          ...(totalBpjs > 0 ? [{ code: "2203", debit: totalBpjs }] : []),
          { code: "6101", kredit: run.totalGross },
        ]);
        plan.cash(acc.id, run.totalNet, `Batal gaji periode ${run.period}`, "pembalikan", revId);
        plan.add(db.update(schema.payrollRuns).set({ status: "disetujui" }).where(eq(schema.payrollRuns.id, run.id)));
        for (const t of s.cashTransactions) {
          if (t.refType === "payroll" && t.refId === run.id && !t.reversedBy) {
            plan.add(db.update(schema.cashTransactions).set({ reversedBy: revId }).where(eq(schema.cashTransactions.id, t.id)));
          }
        }
        plan.note(`Payroll ${run.id} kembali belum dibayar (disetujui); beban gaji berkurang ${rp(run.totalGross)}, kas kembali ${rp(run.totalNet)}`);
        Object.assign(payload, { snapshot: { period: run.period, totalGross: run.totalGross, totalNet: run.totalNet, totalBpjs, totalPph } });
        break;
      }
      case "koreksi_beban": {
        refType = "kas";
        const txId = Number(req.refId);
        const tx = s.cashTransactions.find((t: { id: number }) => t.id === txId);
        if (!tx) throw new Error(`Transaksi kas #${req.refId} tidak ditemukan`);
        if (tx.reversedBy) throw new Error(`Transaksi kas ini sudah dibalik (${tx.reversedBy})`);
        if (tx.type !== "keluar" || tx.refType !== "manual") {
          throw new Error("Hanya kas keluar manual (beban) yang dikoreksi dari sini — pembayaran piutang/hutang/payroll dibatalkan dari dokumennya");
        }
        amount = tx.amount;
        const acc = s.cashAccounts.find((a: { id: number }) => a.id === tx.accountId);
        if (!acc) throw new Error("Rekening kas asal tidak ditemukan");
        plan.journal(`Koreksi beban — ${tx.description || "kas keluar manual"} (${revId})`, [
          { code: plan.cashCode(acc.id), debit: amount },
          { code: "6701", kredit: amount },
        ]);
        plan.cash(acc.id, amount, `Koreksi beban: ${tx.description}`, "pembalikan", revId);
        plan.add(db.update(schema.cashTransactions).set({ reversedBy: revId }).where(eq(schema.cashTransactions.id, tx.id)));
        plan.note(`Beban lain-lain berkurang ${rp(amount)}; jurnal asal tetap terbaca, jurnal pembalik terhubung`);
        Object.assign(payload, { snapshot: { amount: tx.amount, description: tx.description, accountName: acc.name } });
        break;
      }
      case "koreksi_biaya_marketing": {
        refType = "aktivitas_marketing";
        const act = s.marketingActivities.find((a: { id: string }) => a.id === req.refId);
        if (!act) throw new Error(`Aktivitas ${req.refId} tidak ditemukan`);
        const newCost = Math.max(0, Math.round(Number(payload.newCost ?? NaN)));
        if (!Number.isFinite(newCost)) throw new Error("Isi biaya yang benar (Rp) untuk koreksi");
        if (newCost >= act.cost) throw new Error(`Biaya benar harus lebih kecil dari tercatat ${rp(act.cost)} — menaikkan biaya lewat edit aktivitas`);
        amount = act.cost - newCost;
        const channels = s.marketingActivityChannels.filter((c: { activityId: string }) => c.activityId === act.id);
        // Biaya per channel dikurangi proporsional snapshot; sisa pembulatan channel terakhir.
        let allocated = 0;
        channels.forEach((c: { id: number; cost: number; channel: string }, i: number) => {
          const target = i === channels.length - 1
            ? newCost - allocated
            : act.cost > 0 ? Math.round((newCost * c.cost) / act.cost) : 0;
          allocated += target;
          plan.add(db.update(schema.marketingActivityChannels).set({ cost: Math.max(0, target) }).where(eq(schema.marketingActivityChannels.id, c.id)));
          plan.note(`Biaya channel ${c.channel}: ${rp(c.cost)} → ${rp(Math.max(0, target))}`);
        });
        plan.add(db.update(schema.marketingActivities).set({ cost: newCost }).where(eq(schema.marketingActivities.id, act.id)));
        plan.note(`Biaya aktivitas ${act.id} ${rp(act.cost)} → ${rp(newCost)}; rapot campaign/ROAS ikut berkurang. Biaya aktivitas di ERP ini tidak menjurnal beban (hanya rapot), jadi tidak ada jurnal beban yang dibalik`);
        Object.assign(payload, { newCost, snapshot: { costBefore: act.cost, campaignId: act.campaignId ?? "" } });
        break;
      }
      case "lead_dibuka": {
        refType = "lead";
        const lead = s.leads.find((l: { id: string }) => l.id === req.refId);
        if (!lead) throw new Error(`Lead ${req.refId} tidak ditemukan`);
        if (lead.stage !== "menang") throw new Error(`Lead ${lead.id} tidak di tahap menang (sekarang ${lead.stage})`);
        const activeSo = s.salesOrders.find((x: { leadId: string; status: string }) => x.leadId === lead.id && x.status !== "dibatalkan");
        if (activeSo) throw new Error(`Lead ${lead.id} masih punya SO aktif ${activeSo.id} — batalkan SO dulu (rantainya membalik omzet/target), baru lead dibuka lagi`);
        const toStage = ["negosiasi", "kalah", "penawaran", "kualifikasi"].includes(String(payload.toStage)) ? String(payload.toStage) : "negosiasi";
        amount = lead.value;
        plan.add(db.update(schema.leads).set({ stage: toStage, lostReason: toStage === "kalah" ? req.reason : lead.lostReason }).where(eq(schema.leads.id, lead.id)));
        plan.note(`Lead ${lead.id} menang → ${toStage}; counter menang, omzet campaign & ROAS berkurang satu kali (${rp(lead.value)}). Target omzet sudah berkurang saat SO dibatalkan — tidak dikurangi dua kali`);
        Object.assign(payload, { toStage, snapshot: { value: lead.value, campaignId: lead.campaignId ?? "", customerId: lead.customerId ?? "" } });
        break;
      }
      case "retur_jual":
        ({ refType, amount } = planSalesReturn(db, s, plan, req.refId, payload));
        break;
      case "retur_beli":
        ({ refType, amount } = planPurchaseReturn(db, s, plan, req.refId, payload));
        break;
      default:
        throw new Error(`Jenis pembalikan tidak dikenal: ${req.kind}`);
    }
  } catch (e) {
    return { ...base, refType, error: e instanceof Error ? e.message : String(e) };
  }
  plan.finalize();
  return {
    ok: true, kind: req.kind, refType, refId: req.refId, amount,
    summary: plan.summary, payload: { ...payload, revId, summary: plan.summary },
    queries: plan.queries, journalId: plan.journalId,
  };
}

/**
 * Retur penjualan (diperbaiki dari executor lama):
 * - HPP/persediaan dibalik untuk barang baik (dulu tidak).
 * - Harga snapshot dokumen asal; refund gross termasuk porsi PPN asal
 *   (harga asal belum termasuk PPN — dulu salah hitung 11/111).
 * - Piutang amount TIDAK diubah: sisa = amount − dibayar − retur selesai,
 *   laporan mengurangi retur tepat satu kali (dulu dua kali).
 * - Kelebihan di atas sisa piutang = refund kas akun asal.
 * - Faktur pajak dikurangi proporsional / dibatalkan bila retur penuh.
 * - Poin didapat ditarik proporsional; voucher kembali bila retur penuh POS.
 * - Batas kumulatif qty terhadap dokumen asal (termasuk retur menunggu).
 */
function planSalesReturn(db: Db, s: Snap, plan: Plan, returnId: string, payload: Record<string, unknown>) {
  const ret = s.salesReturns.find((r: { id: string }) => r.id === returnId);
  if (!ret) throw new Error(`Retur ${returnId} tidak ditemukan`);
  if (ret.status === "selesai") throw new Error(`Retur ${returnId} sudah selesai`);
  if (ret.status === "ditolak") throw new Error(`Retur ${returnId} sudah ditolak`);
  const items = s.salesReturnItems.filter((i: { returnId: string }) => i.returnId === returnId);
  if (items.length === 0) throw new Error(`Retur ${returnId} tidak punya item`);

  const pos = ret.posSaleId ? s.posSales.find((p: { id: string }) => p.id === ret.posSaleId) : null;
  const so = ret.salesOrderId ? s.salesOrders.find((x: { id: string }) => x.id === ret.salesOrderId) : null;
  const inv = ret.invoiceId
    ? s.receivables.find((r: { id: string }) => r.id === ret.invoiceId)
    : so ? s.receivables.find((r: { salesOrderId: string; status: string }) => r.salesOrderId === so.id && r.status !== "dibatalkan") : null;
  if (pos?.status === "dibatalkan") throw new Error(`POS ${pos.id} sudah BATAL — retur tidak bisa dieksekusi`);
  if (inv?.status === "dibatalkan") throw new Error(`Faktur ${inv.id} sudah BATAL — retur tidak bisa dieksekusi`);

  const originItems = pos
    ? s.posSaleItems.filter((i: { posSaleId: string }) => i.posSaleId === pos.id)
    : so ? s.salesOrderItems.filter((i: { salesOrderId: string }) => i.salesOrderId === so.id) : [];
  if (originItems.length === 0) throw new Error("Dokumen asal retur tidak ditemukan");
  const already = returnedQtySales(s, { salesOrderId: so?.id, posSaleId: pos?.id }, returnId);
  // Snapshot harga asal + batas kumulatif.
  let itemsValue = 0;
  const priced = items.map((it: { productId: string; qty: number; condition: string }) => {
    const origin = originItems.find((o: { productId: string }) => o.productId === it.productId);
    if (!origin) throw new Error(`Produk ${it.productId} tidak ada di dokumen asal`);
    const used = already.get(it.productId) ?? 0;
    if (used + it.qty > origin.qty) {
      throw new Error(`Retur ${it.productId} melebihi asal: sudah diretur ${used}, diminta ${it.qty}, asal ${origin.qty}`);
    }
    itemsValue += origin.price * it.qty;
    return { ...it, price: origin.price };
  });
  // Proporsi DPP/PPN/diskon dokumen asal (snapshot).
  const originSubtotal = originItems.reduce((a: number, i: { price: number; qty: number }) => a + i.price * i.qty, 0);
  const originTotal = pos ? pos.total : inv ? inv.amount : so!.total;
  const originPpn = pos ? pos.ppn : inv ? inv.ppn : so!.ppn;
  const ratio = originSubtotal > 0 ? itemsValue / originSubtotal : 0;
  const gross = Math.min(originTotal, Math.round(originTotal * ratio));
  const ppnPart = Math.min(gross, Math.round(originPpn * ratio));
  const dppPart = gross - ppnPart;
  if (gross <= 0) throw new Error("Nilai refund retur 0");

  // Stok + HPP kembali hanya barang baik, sebesar snapshot HPP asal
  // (alokasi kumulatif agar retur berkali-kali persis total asal);
  // rusak dibebankan (HPP tetap). Rata-rata dihitung ulang dari nilai
  // snapshot yang masuk kembali.
  const delivery = so
    ? s.deliveries.find((d: { salesOrderId: string; status: string }) => d.salesOrderId === so.id && d.status === "diterima")
      ?? s.deliveries.find((d: { salesOrderId: string }) => d.salesOrderId === so.id)
    : null;
  const originRef = pos
    ? { refTypes: ["POS"], refId: pos.id }
    : delivery ? { refTypes: ["DO"], refId: delivery.id } : undefined;
  const alreadyGood = returnedGoodQtySales(s, { salesOrderId: so?.id, posSaleId: pos?.id }, returnId);
  const goodByProduct = new Map<string, number>();
  for (const it of priced) {
    if (it.condition !== "baik") continue;
    goodByProduct.set(it.productId, (goodByProduct.get(it.productId) ?? 0) + it.qty);
  }
  let hpp = 0;
  for (const [productId, goodQty] of goodByProduct) {
    const originLines = originItems.filter((o: OriginItem) => o.productId === productId);
    const originQty = originLines.reduce((a: number, o: OriginItem) => a + o.qty, 0);
    const originTotalCost = originLines.reduce((a: number, o: OriginItem) => a + originCostTotal(s, o, originRef), 0);
    const lineCost = cumulativeSnapshotCost({
      originQty,
      originTotalCost,
      alreadyReturnedQty: alreadyGood.get(productId) ?? 0,
      returnQty: goodQty,
    });
    hpp += lineCost;
    plan.stockIn(productId, goodQty, goodQty > 0 ? lineCost / goodQty : 0, "retur_jual", returnId, `Retur penjualan ${returnId}`, "Gudang Utama", { totalCost: lineCost });
  }
  const rusakQty = priced.filter((i: { condition: string }) => i.condition !== "baik").reduce((a: number, i: { qty: number }) => a + i.qty, 0);
  plan.note(`Stok kembali ${priced.filter((i: { condition: string }) => i.condition === "baik").reduce((a: number, i: { qty: number }) => a + i.qty, 0)} unit baik, HPP dibalik ${rp(hpp)}${rusakQty > 0 ? `; ${rusakQty} unit rusak tidak kembali ke stok/HPP` : ""}`);

  // Split piutang vs refund kas akun asal.
  const returnedBefore = returnedSales(s, { invoiceId: inv?.id, salesOrderId: so?.id, posSaleId: pos?.id });
  const sisaPiutang = inv ? Math.max(0, inv.amount - inv.paid - returnedBefore) : 0;
  const receivablePart = pos ? 0 : Math.min(gross, sisaPiutang);
  const cashPart = gross - receivablePart;
  let cashAcc = cashPart > 0
    ? (pos ? originCashAccount(s, ["POS"], pos.id) : inv ? originCashAccount(s, ["INV", "AR"], inv.id) : null)
      ?? plan.cashAccountByName(pos && pos.paymentMethod !== "tunai" ? setting(s, "pos_bank_account", "Bank BCA") : "Kas")
    : null;
  if (cashPart > 0 && !cashAcc) throw new Error("Rekening kas asal tidak ditemukan untuk refund");
  plan.journal(`Retur penjualan ${returnId} (${plan.revId})`, [
    { code: "4102", debit: dppPart },
    ...(ppnPart > 0 ? [{ code: "2102", debit: ppnPart }] : []),
    ...(receivablePart > 0 ? [{ code: "1201", kredit: receivablePart }] : []),
    ...(cashPart > 0 ? [{ code: plan.cashCode(cashAcc?.id ?? null), kredit: cashPart }] : []),
    ...(hpp > 0 ? [{ code: "1302", debit: hpp }, { code: "5101", kredit: hpp }] : []),
  ]);
  plan.note(`Omzet berkurang ${rp(dppPart)}${ppnPart > 0 ? `, PPN Keluaran berkurang ${rp(ppnPart)}` : ""}; refund ${rp(gross)}`);
  if (receivablePart > 0) plan.note(`Piutang berkurang ${rp(receivablePart)}`);
  if (cashPart > 0 && cashAcc) plan.cash(cashAcc.id, -cashPart, `Refund retur ${returnId}`, "retur_jual", returnId);

  // Status/sisa faktur ikut: amount tetap (snapshot), paid berkurang
  // sebesar refund kas, sisa dihitung amount − paid − retur selesai.
  if (inv) {
    const newPaid = Math.max(0, inv.paid - cashPart);
    const sisa = inv.amount - newPaid - returnedBefore - gross;
    plan.add(db.update(schema.receivables).set({ paid: newPaid, status: sisa <= 0 ? "lunas" : "belum_lunas" }).where(eq(schema.receivables.id, inv.id)));
    plan.note(`Faktur ${inv.id}: sisa ${rp(Math.max(0, sisa))} (${sisa <= 0 ? "lunas" : "belum lunas"}) — label RETUR`);
  }
  // Faktur pajak dikurangi proporsional; retur penuh = dibatalkan.
  const taxRefs = [inv?.id, pos?.id].filter(Boolean) as string[];
  for (const t of s.taxInvoices) {
    if (!taxRefs.includes(t.invoiceId) || t.status !== "terbit") continue;
    const newPpn = Math.max(0, t.ppn - ppnPart);
    const newDpp = Math.max(0, t.dpp - dppPart);
    if (newPpn <= 0 && returnedBefore + gross >= originTotal) {
      plan.add(db.update(schema.taxInvoices).set({ status: "dibatalkan", dpp: 0, ppn: 0, total: 0 }).where(eq(schema.taxInvoices.id, t.id)));
      plan.note(`Faktur pajak ${t.nomor} dibatalkan (retur penuh)`);
    } else {
      plan.add(db.update(schema.taxInvoices).set({ dpp: newDpp, ppn: newPpn, total: newDpp + newPpn }).where(eq(schema.taxInvoices.id, t.id)));
      plan.note(`Faktur pajak ${t.nomor} disesuaikan: DPP ${rp(newDpp)}, PPN ${rp(newPpn)}`);
    }
  }
  // Member: poin didapat ditarik proporsional refund; total belanja turun.
  const customerId = ret.customerId;
  const member = (pos?.memberId ? s.members.find((m: { id: string }) => m.id === pos.memberId) : null)
    ?? s.members.find((m: { customerId: string }) => m.customerId === customerId);
  const fullReturn = returnedBefore + gross >= originTotal;
  if (member) {
    const earnedTotal = pos ? pos.pointsEarned : s.pointLedger
      .filter((p: { memberId: string; type: string; refId: string }) => p.memberId === member.id && p.type === "dapat" && (p.refId === inv?.id || p.refId === so?.id))
      .reduce((a: number, p: { points: number }) => a + p.points, 0);
    const ptsBack = Math.min(member.pointsBalance, Math.round(earnedTotal * (originTotal > 0 ? gross / originTotal : 0)));
    const ptsUsedBack = fullReturn && pos ? pos.pointsUsed : 0;
    plan.memberAdjust(member.id, -gross, ptsUsedBack - ptsBack, "retur_jual", returnId, `Poin dibalik — retur ${returnId}`);
  }
  // Voucher tertukar kembali hanya bila retur penuh POS.
  if (pos && fullReturn) {
    for (const u of s.voucherUses.filter((x: { refType: string; refId: string }) => x.refType === "POS" && x.refId === pos.id)) {
      const v = s.vouchers.find((x: { id: number }) => x.id === u.voucherId);
      if (v) {
        plan.add(db.update(schema.vouchers).set({ usedCount: Math.max(0, v.usedCount - 1) }).where(eq(schema.vouchers.id, v.id)));
        plan.note(`Voucher ${v.code} kembali (retur penuh)`);
      }
    }
  }
  plan.add(db.update(schema.salesReturns).set({ status: "selesai", refundTotal: gross }).where(eq(schema.salesReturns.id, returnId)));
  plan.note("Target omzet & rapot campaign berkurang tepat satu kali lewat dokumen retur ini");
  Object.assign(payload, { snapshot: { gross, dppPart, ppnPart, hpp, receivablePart, cashPart, originTotal, posSaleId: pos?.id ?? "", soId: so?.id ?? "", invoiceId: inv?.id ?? "" } });
  return { refType: "retur_jual", amount: gross };
}

/**
 * Retur pembelian (diperbaiki): harga PO snapshot belum termasuk PPN,
 * PPN Masukan dibalik penuh 11% DPP kena pajak (dulu 11/111 kurang),
 * hutang amount tetap (sisa = amount − paid − retur), kelebihan bayar
 * kembali kas masuk akun asal (dulu hutang lunas tidak ada kas kembali),
 * jurnal = hutang berkurang persis (dulu tidak sama).
 */
function planPurchaseReturn(db: Db, s: Snap, plan: Plan, returnId: string, payload: Record<string, unknown>) {
  const ret = s.purchaseReturns.find((r: { id: string }) => r.id === returnId);
  if (!ret) throw new Error(`Retur ${returnId} tidak ditemukan`);
  if (ret.status === "selesai") throw new Error(`Retur ${returnId} sudah selesai`);
  if (ret.status === "ditolak") throw new Error(`Retur ${returnId} sudah ditolak`);
  const items = s.purchaseReturnItems.filter((i: { returnId: string }) => i.returnId === returnId);
  if (items.length === 0) throw new Error(`Retur ${returnId} tidak punya item`);
  const po = s.purchaseOrders.find((x: { id: string }) => x.id === ret.purchaseOrderId);
  if (!po) throw new Error(`PO ${ret.purchaseOrderId} tidak ditemukan`);
  if (po.status === "dibatalkan") throw new Error(`PO ${po.id} sudah BATAL — retur tidak bisa dieksekusi`);
  const ap = s.payables.find((p: { purchaseOrderId: string; status: string }) => p.purchaseOrderId === po.id && p.status !== "dibatalkan");
  const originItems = s.purchaseOrderItems.filter((i: { purchaseOrderId: string }) => i.purchaseOrderId === po.id);
  const already = returnedQtyPurchase(s, po.id, returnId);
  let dpp = 0;
  let taxableDpp = 0;
  const priced = items.map((it: { productId: string; qty: number }) => {
    const origin = originItems.find((o: { productId: string }) => o.productId === it.productId);
    if (!origin) throw new Error(`Produk ${it.productId} tidak ada di PO ${po.id}`);
    const used = already.get(it.productId) ?? 0;
    if (used + it.qty > origin.qty) {
      throw new Error(`Retur ${it.productId} melebihi asal: sudah diretur ${used}, diminta ${it.qty}, asal ${origin.qty}`);
    }
    dpp += origin.price * it.qty;
    const prod = s.products.find((p: { id: string }) => p.id === it.productId);
    if (!prod || prod.taxClass === "kena_ppn") taxableDpp += origin.price * it.qty;
    return { ...it, price: origin.price };
  });
  const pkp = setting(s, "pkp", "true") === "true";
  const ppn = pkp ? Math.round(taxableDpp * 0.11) : 0;
  const gross = dpp + ppn;
  if (gross <= 0) throw new Error("Nilai retur 0");

  // Keluar sebesar harga beli asal (snapshot PO); rata-rata sisa
  // dihitung ulang = nilai sisa ÷ qty sisa.
  let persediaanKeluar = 0;
  let selisihPersediaan = 0;
  const avgSisa: string[] = [];
  for (const it of priced) {
    const out = plan.stockOut(it.productId, it.qty, "retur_beli", returnId, `Retur pembelian ${returnId} (${po.id})`, "Gudang Utama", {
      valuation: "snapshot",
      totalCost: it.price * it.qty,
    });
    persediaanKeluar += out.totalCost;
    selisihPersediaan += out.difference;
    avgSisa.push(`${it.productId} rata-rata sisa ${rp(out.avgCostPrice)}/unit`);
  }
  plan.note(`Stok keluar ke supplier ${priced.reduce((a: number, i: { qty: number }) => a + i.qty, 0)} unit, persediaan berkurang ${rp(persediaanKeluar)}${selisihPersediaan > 0 ? `, selisih di atas nilai tercatat ${rp(selisihPersediaan)} ke pendapatan lain-lain` : ""}; ${avgSisa.join(", ")}`);

  const returnedBefore = returnedPurchase(s, po.id);
  const sisaHutang = ap ? Math.max(0, ap.amount - ap.paid - returnedBefore) : 0;
  const payablePart = Math.min(gross, sisaHutang);
  const cashPart = gross - payablePart;
  let cashAcc = cashPart > 0 ? (ap ? originCashAccount(s, ["AP"], ap.id) : null) ?? plan.cashAccountByName("Kas") : null;
  if (cashPart > 0 && !cashAcc) throw new Error("Rekening kas asal tidak ditemukan untuk pengembalian supplier");
  plan.journal(`Retur pembelian ${returnId} (${plan.revId})`, [
    ...(payablePart > 0 ? [{ code: "2101", debit: payablePart }] : []),
    ...(cashPart > 0 ? [{ code: plan.cashCode(cashAcc?.id ?? null), debit: cashPart }] : []),
    ...(persediaanKeluar > 0 ? [{ code: "1301", kredit: persediaanKeluar }] : []),
    ...(selisihPersediaan > 0 ? [{ code: "4301", kredit: selisihPersediaan }] : []),
    ...(ppn > 0 ? [{ code: "1105", kredit: ppn }] : []),
  ]);
  plan.note(`Hutang berkurang ${rp(payablePart)}${ppn > 0 ? `, PPN Masukan berkurang ${rp(ppn)}` : ""} — jurnal sama persis dengan hutang yang berkurang`);
  if (cashPart > 0 && cashAcc) plan.cash(cashAcc.id, cashPart, `Pengembalian supplier retur ${returnId}`, "retur_beli", returnId);
  if (ap) {
    const newPaid = Math.max(0, ap.paid - cashPart);
    const sisa = ap.amount - newPaid - returnedBefore - gross;
    plan.add(db.update(schema.payables).set({ paid: newPaid, status: sisa <= 0 ? "lunas" : "belum_lunas" }).where(eq(schema.payables.id, ap.id)));
    plan.note(`Hutang ${ap.id}: sisa ${rp(Math.max(0, sisa))} (${sisa <= 0 ? "lunas" : "belum lunas"}) — label RETUR`);
  }
  for (const t of s.taxInputs.filter((x: { purchaseOrderId: string }) => x.purchaseOrderId === po.id)) {
    plan.add(db.update(schema.taxInputs).set({
      dpp: Math.max(0, t.dpp - taxableDpp), ppn: Math.max(0, t.ppn - ppn),
    }).where(eq(schema.taxInputs.id, t.id)));
    plan.note(`PPN Masukan PO ${po.id} disesuaikan berkurang ${rp(ppn)}`);
  }
  plan.add(db.update(schema.purchaseReturns).set({ status: "selesai", total: gross }).where(eq(schema.purchaseReturns.id, returnId)));
  Object.assign(payload, { snapshot: { gross, dpp, ppn, payablePart, cashPart, poId: po.id, apId: ap?.id ?? "", persediaanKeluar, selisihPersediaan } });
  return { refType: "retur_beli", amount: gross };
}

// ── Eksekusi ─────────────────────────────────────────────────────────────

/** Jalankan rencana + dokumen pembalik + audit log dalam SATU batch atomik. */
export async function executeReversalPlan(
  plan: ReversalPlan,
  req: ReversalRequest,
  db: Db = realDb,
): Promise<{ ok: boolean; error?: string; revId?: string; journalId?: string; summary?: string[] }> {
  if (!db) return { ok: false, error: "Database belum terhubung" };
  if (!plan.ok) return { ok: false, error: plan.error ?? "Rencana pembalikan tidak valid" };
  const revId = String(plan.payload.revId ?? req.existingRevId ?? "");
  if (!revId) return { ok: false, error: "ID dokumen pembalik kosong" };
  const label = REVERSAL_LABEL[req.kind] ?? req.kind;
  const auditQuery = db.insert(schema.auditLogs).values({
    companyId: 1,
    actor: req.actor,
    actorRole: "",
    menu: "Pembalikan Transaksi",
    entity: req.refId,
    action: `${label} ${req.refId} — dokumen pembalik ${revId}`,
    note: `Alasan: ${req.reason.trim()}. Nilai dibalik ${rp(plan.amount)}. ${plan.summary.join("; ")}`,
    beforeValue: req.refId,
    afterValue: revId,
  });
  const revQuery = req.existingRevId
    ? db.update(schema.reversals).set({
        status: "selesai", decidedBy: req.actor, journalId: plan.journalId,
        amount: plan.amount, payload: plan.payload, executedAt: new Date(),
      }).where(eq(schema.reversals.id, revId))
    : db.insert(schema.reversals).values({
        id: revId, companyId: 1, kind: req.kind, refType: plan.refType, refId: req.refId,
        amount: plan.amount, reason: req.reason.trim(), status: "selesai",
        requestedBy: req.actor, decidedBy: req.actor, journalId: plan.journalId,
        payload: plan.payload, executedAt: new Date(),
      });
  try {
    const queries = [...plan.queries, revQuery, auditQuery];
    if (typeof db.batch === "function") {
      // Neon HTTP batch = satu transaksi atomik: gagal tengah, semua batal.
      await db.batch(queries);
    } else {
      for (const q of queries) await q;
    }
  } catch (e) {
    return { ok: false, error: `Pembalikan gagal dan dibatalkan seluruhnya: ${e instanceof Error ? e.message : String(e)}` };
  }
  return { ok: true, revId, journalId: plan.journalId, summary: plan.summary };
}

/** Ambang approval pembalikan besar (Pengaturan › Aturan & Ketentuan). */
export async function reversalApprovalThreshold(db: Db = realDb): Promise<number> {
  if (!db) return 1000000;
  const rows = await db.select().from(schema.companySettings).where(eq(schema.companySettings.key, "approval_pembalikan_amount"));
  const v = Number(rows[0]?.value ?? "1000000");
  return Number.isFinite(v) && v > 0 ? v : 1000000;
}

/**
 * Minta pembalikan: di bawah ambang langsung dieksekusi; di atas ambang
 * jadi dokumen menunggu + approval pola ERP (level 1 Manajer, level 2
 * Direktur/Owner di atas ambang retur L2). Retur selalu lewat approval
 * retur yang sudah ada (actions-retur), bukan jalur ini.
 */
export async function requestReversal(
  req: ReversalRequest,
  db: Db = realDb,
): Promise<{ ok: boolean; error?: string; revId?: string; pendingApproval?: boolean; summary?: string[]; amount?: number }> {
  const plan = await buildReversalPlan(req, db);
  if (!plan.ok) return { ok: false, error: plan.error };
  const threshold = await reversalApprovalThreshold(db);
  if (plan.amount < threshold) {
    const r = await executeReversalPlan(plan, req, db);
    return { ...r, amount: plan.amount };
  }
  const revId = String(plan.payload.revId);
  await db.insert(schema.reversals).values({
    id: revId, companyId: 1, kind: req.kind, refType: plan.refType, refId: req.refId,
    amount: plan.amount, reason: req.reason.trim(), status: "menunggu",
    requestedBy: req.actor, payload: plan.payload,
  });
  const { requestApproval } = await import("./approvals");
  await requestApproval({
    type: "pembalikan",
    refType: "pembalikan",
    refId: revId,
    title: `${REVERSAL_LABEL[req.kind] ?? req.kind} ${req.refId} (${revId})`,
    detail: `Alasan: ${req.reason.trim()}. Nilai ${rp(plan.amount)}. ${plan.summary.join("; ")}`,
    amount: plan.amount,
    payload: { revId, kind: req.kind, refId: req.refId, reason: req.reason, requestPayload: req.payload ?? {} },
    requestedBy: req.actor,
  });
  return { ok: true, revId, pendingApproval: true, summary: plan.summary, amount: plan.amount };
}

/** Eksekusi dokumen pembalik yang approval-nya disetujui penuh. */
export async function executeApprovedReversal(revId: string, actor: string, db: Db = realDb) {
  if (!db) return { ok: false, error: "Database belum terhubung" };
  const rows = await db.select().from(schema.reversals).where(eq(schema.reversals.id, revId));
  if (rows.length === 0) return { ok: false, error: `Dokumen pembalik ${revId} tidak ditemukan` };
  const rev = rows[0];
  if (rev.status === "selesai") return { ok: false, error: `${revId} sudah selesai` };
  if (rev.status === "ditolak") return { ok: false, error: `${revId} sudah ditolak` };
  const stored = (rev.payload ?? {}) as Record<string, unknown>;
  const req: ReversalRequest = {
    kind: rev.kind as ReversalKind,
    refId: rev.refId,
    reason: rev.reason,
    actor,
    payload: (stored.requestPayload as Record<string, unknown>) ?? stored,
    existingRevId: revId,
  };
  // Rencana dibangun ulang dari data terkini — batas kumulatif & status
  // dicek lagi saat eksekusi, bukan hanya saat diminta.
  const plan = await buildReversalPlan(req, db);
  if (!plan.ok) return { ok: false, error: plan.error };
  return executeReversalPlan(plan, req, db);
}

/** Approval ditolak: dokumen pembalik jadi ditolak, tidak nyangkut menunggu. */
export async function rejectReversal(revId: string, actor: string, db: Db = realDb) {
  if (!db) return;
  await db.update(schema.reversals).set({ status: "ditolak", decidedBy: actor }).where(eq(schema.reversals.id, revId));
}
