"use server";

import { writeAudit } from "@/lib/audit";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import * as schema from "@/db/schema";
import {
  getPrice,
  findMemberByCustomer,
  awardPoints,
  redeemPoints,
  refreshMemberAfterSale,
  pointsFor,
  POINT_VALUE_RUPIAH,
  type MemberTier,
} from "@/lib/pricing";
import { issueStockFEFO, getBatches } from "@/lib/inventory";
import { calcPpn, issueTaxInvoice } from "@/lib/tax";
import { getSetting, isPkp } from "@/lib/settings";
import { requestApproval } from "@/lib/approvals";
import { postJournal, nextJournalId, nextDocId } from "@/lib/journal";
import { currentActor } from "@/lib/auth";
import { todayStr, RETAIL_CUSTOMER_ID } from "@/lib/data";
import { lockedPeriodError } from "@/lib/periods";
import { parseSalesSelection, loadSalesOptions, currentLoginSalesSelection, salesAssignmentLabel, type SalesOption } from "@/lib/sales";
import { avgToDb, effectiveAvg } from "@/lib/average-cost";

// ── Server Actions POS (Tahap 2, Paket 2 + Paket 4) ─────────────────────
// Kasir toko: buka/tutup shift, jual (member + voucher + poin + PPn),
// stok keluar FEFO, jurnal otomatis, faktur pajak, dan struk.

export type PaymentMethod = "tunai" | "transfer" | "qris" | "edc";

export type PosSaleInput = {
  items: { productId: string; qty: number }[];
  /** Pilihan dropdown Sales: ID karyawan sales / "__tanpa_sales__". Kosong ditolak. */
  salesSelection?: string;
  customerId?: string | null;
  paymentMethod: PaymentMethod;
  voucherCode?: string;
  pointsToUse?: number;
  cashReceived?: number;
  shiftId?: number | null;
  /** Channel wajib; POS default Offline/Toko. */
  channel?: string;
};

export type PosSaleResult =
  | { ok: true; posSaleId: string; total: number; change: number; pointsEarned: number; taxInvoiceNo: string | null }
  | { ok: false; error: string };

export type VoucherCheck =
  | { ok: true; code: string; name: string; type: "nominal" | "persen"; value: number; discount: number }
  | { ok: false; error: string };

export type SalePreview =
  | {
      ok: true;
      lines: { productId: string; productName: string; qty: number; unitPrice: number; source: string; subtotal: number }[];
      subtotal: number;
      voucherDiscount: number;
      voucherName: string | null;
      pointsDiscount: number;
      pointsUsed: number;
      discount: number;
      dpp: number;
      ppn: number;
      total: number;
      member: { id: string; tier: MemberTier; pointsBalance: number } | null;
    }
  | { ok: false; error: string };

async function logAudit(actor: string, action: string, note: string, extra?: { menu?: string; entity?: string; beforeValue?: string; afterValue?: string }) {
  await writeAudit({ actor, action, note, ...extra });
}

async function cashAccountId(name: string): Promise<number | null> {
  if (!db) return null;
  const rows = await db.select().from(schema.cashAccounts);
  return rows.find((a) => a.name === name)?.id ?? null;
}

async function bumpCashBalance(accountId: number, delta: number) {
  if (!db) return;
  const rows = await db.select().from(schema.cashAccounts);
  const acc = rows.find((a) => a.id === accountId);
  if (acc) {
    await db.update(schema.cashAccounts).set({ balance: acc.balance + delta }).where(eq(schema.cashAccounts.id, accountId));
  }
}

/** Kode akun COA dari nama akun kas/bank (pengaturan pos_cash_account / pos_bank_account). */
async function cashAccountCode(name: string, fallback: string): Promise<string> {
  if (!db) return fallback;
  try {
    const rows = await db.select().from(schema.chartOfAccounts);
    return rows.find((a) => a.name.toLowerCase() === name.toLowerCase())?.code ?? fallback;
  } catch {
    return fallback;
  }
}

function toInt(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? Math.floor(n) : fallback;
}

// ── Shift ───────────────────────────────────────────────────────────────

export async function openShift(openingCash: number): Promise<{ ok: boolean; shiftId?: number; error?: string }> {
  if (!db) return { ok: false, error: "Database belum terhubung" };
  const open = await db.select().from(schema.posShifts).where(eq(schema.posShifts.status, "buka"));
  if (open.length > 0) return { ok: false, error: "Masih ada shift yang buka. Tutup dulu shift sebelumnya." };
  const cashier = await currentActor();
  const rows = await db
    .insert(schema.posShifts)
    .values({ companyId: 1, cashier, openingCash: Math.max(0, toInt(openingCash)), status: "buka" })
    .returning({ id: schema.posShifts.id });
  revalidatePath("/marketing/pos");
  return { ok: true, shiftId: rows[0]?.id };
}

export async function closeShift(
  shiftId: number,
  countedCash: number,
): Promise<{ ok: boolean; expectedCash?: number; cashTotal?: number; difference?: number; error?: string }> {
  if (!db) return { ok: false, error: "Database belum terhubung" };
  const rows = await db.select().from(schema.posShifts).where(eq(schema.posShifts.id, shiftId));
  if (rows.length === 0) return { ok: false, error: "Shift tidak ditemukan" };
  const shift = rows[0];
  if (shift.status !== "buka") return { ok: false, error: "Shift ini sudah ditutup" };
  const sales = await db.select().from(schema.posSales).where(eq(schema.posSales.shiftId, shiftId));
  const cashTotal = sales.filter((s) => s.paymentMethod === "tunai").reduce((s, x) => s + x.total, 0);
  const expectedCash = shift.openingCash + cashTotal;
  const counted = toInt(countedCash);
  const difference = counted - expectedCash;
  await db
    .update(schema.posShifts)
    .set({ status: "tutup", countedCash: counted, expectedCash, difference, closedAt: new Date() })
    .where(eq(schema.posShifts.id, shiftId));
  await logAudit(await currentActor(), `Shift kasir ${shiftId} ditutup`, `Uang dihitung ${counted.toLocaleString("id-ID")}, sistem ${expectedCash.toLocaleString("id-ID")}, selisih ${difference.toLocaleString("id-ID")}.`);
  revalidatePath("/marketing/pos");
  return { ok: true, expectedCash, cashTotal, difference };
}

// ── Data untuk halaman kasir ────────────────────────────────────────────

export type PosCatalogProduct = { id: string; name: string; salePrice: number; barcode: string; stock: number };
export type PosMemberRow = { customerId: string; memberId: string; name: string; tier: MemberTier; pointsBalance: number; totalSpent: number };
export type PosShiftInfo = { id: number; cashier: string; openedAt: string; openingCash: number } | null;

export async function getPosData(): Promise<{
  hasDb: boolean;
  salesOptions: SalesOption[];
  defaultSalesSelection: string;
  products: PosCatalogProduct[];
  members: PosMemberRow[];
  customers: { id: string; name: string }[];
  qrisImage: string;
  shift: PosShiftInfo;
  cashTotal: number;
  salesCount: number;
}> {
  const empty = {
    hasDb: false,
    salesOptions: [] as SalesOption[],
    defaultSalesSelection: "",
    products: [] as PosCatalogProduct[],
    members: [] as PosMemberRow[],
    customers: [] as { id: string; name: string }[],
    qrisImage: "",
    shift: null as PosShiftInfo,
    cashTotal: 0,
    salesCount: 0,
  };
  if (!db) return empty;
  try {
    const [salesOptions, defaultSalesSelection, products, stockItems, customers, members, shifts, sales] = await Promise.all([
      loadSalesOptions(),
      currentLoginSalesSelection(),
      db.select().from(schema.products),
      db.select().from(schema.stockItems),
      db.select().from(schema.customers),
      db.select().from(schema.members),
      db.select().from(schema.posShifts),
      db.select().from(schema.posSales),
    ]);
    const stockByProduct = new Map<string, number>();
    for (const s of stockItems) stockByProduct.set(s.productId, (stockByProduct.get(s.productId) ?? 0) + s.qty);
    const openShift = shifts.filter((s) => s.status === "buka").sort((a, b) => b.id - a.id)[0];
    const shiftSales = openShift ? sales.filter((s) => s.shiftId === openShift.id) : [];
    const cashTotal = shiftSales.filter((s) => s.paymentMethod === "tunai").reduce((s, x) => s + x.total, 0);
    const nameByCustomer = new Map(customers.map((c) => [c.id, c.name]));
    return {
      hasDb: true,
      salesOptions,
      defaultSalesSelection,
      products: products
        .filter((p) => p.type === "barang_jadi")
        .map((p) => ({ id: p.id, name: p.name, salePrice: p.salePrice, barcode: p.barcode, stock: stockByProduct.get(p.id) ?? 0 }))
        .sort((a, b) => a.name.localeCompare(b.name)),
      members: members.map((m) => ({
        customerId: m.customerId,
        memberId: m.id,
        name: nameByCustomer.get(m.customerId) ?? m.customerId,
        tier: m.tier as MemberTier,
        pointsBalance: m.pointsBalance,
        totalSpent: m.totalSpent,
      })),
      customers: customers.map((c) => ({ id: c.id, name: c.name })),
      qrisImage: await getSetting("qris_image"),
      shift: openShift
        ? { id: openShift.id, cashier: openShift.cashier, openedAt: openShift.openedAt.toISOString(), openingCash: openShift.openingCash }
        : null,
      cashTotal,
      salesCount: shiftSales.length,
    };
  } catch {
    return empty;
  }
}

// ── Harga & voucher ─────────────────────────────────────────────────────

export async function getPosPrice(productId: string, customerId: string | null, qty: number) {
  return getPrice(productId, customerId, qty);
}

/** Cek voucher: aktif, belum kadaluarsa, kuota masih ada, subtotal cukup. */
export async function checkVoucher(code: string, subtotal: number): Promise<VoucherCheck> {
  if (!db) return { ok: false, error: "Database belum terhubung" };
  const clean = code.trim().toUpperCase();
  if (!clean) return { ok: false, error: "Isi dulu kode vouchernya" };
  const rows = await db.select().from(schema.vouchers);
  const v = rows.find((x) => x.code.toUpperCase() === clean);
  if (!v) return { ok: false, error: `Voucher ${clean} tidak ditemukan` };
  if (!v.active) return { ok: false, error: `Voucher ${clean} sedang tidak aktif` };
  if (v.expiresAt && v.expiresAt < todayStr()) return { ok: false, error: `Voucher ${clean} sudah kadaluarsa (${v.expiresAt})` };
  if (v.maxUses > 0 && v.usedCount >= v.maxUses) return { ok: false, error: `Voucher ${clean} sudah habis dipakai` };
  if (subtotal < v.minSpend) return { ok: false, error: `Minimal belanja ${v.minSpend.toLocaleString("id-ID")} untuk voucher ini` };
  const discount = v.type === "persen" ? Math.round((subtotal * v.value) / 100) : Math.min(v.value, subtotal);
  return { ok: true, code: v.code, name: v.name, type: v.type as "nominal" | "persen", value: v.value, discount };
}

// ── Hitung harga satu keranjang (dipakai pratinjau & penjualan) ─────────

type ComputedSale = {
  lines: { productId: string; productName: string; qty: number; unitPrice: number; costPrice: number; taxClass: "kena_ppn" | "non_ppn" | "bebas_ppn"; source: string; subtotal: number }[];
  subtotal: number;
  voucher: (typeof schema.vouchers.$inferSelect) | null;
  voucherDiscount: number;
  member: (typeof schema.members.$inferSelect) | null;
  pointsUsed: number;
  pointsDiscount: number;
  discount: number;
  dpp: number;
  ppn: number;
  total: number;
  belowHpp: { productId: string; productName: string; unitPrice: number; costPrice: number }[];
};

async function computeSale(input: PosSaleInput): Promise<ComputedSale | { error: string }> {
  if (!db) return { error: "Database belum terhubung" };
  const items = (input.items ?? []).filter((i) => i.productId && i.qty > 0);
  if (items.length === 0) return { error: "Keranjang masih kosong" };
  const products = await db.select().from(schema.products);
  const customerId = input.customerId || null;
  const member = customerId ? await findMemberByCustomer(customerId) : null;

  const lines: ComputedSale["lines"] = [];
  for (const it of items) {
    const p = products.find((x) => x.id === it.productId);
    if (!p) return { error: `Produk ${it.productId} tidak ditemukan` };
    const price = await getPrice(it.productId, customerId, it.qty);
    if (price.unitPrice <= 0) return { error: `Harga ${p.name} belum diisi` };
    lines.push({
      productId: p.id,
      productName: p.name,
      qty: it.qty,
      unitPrice: price.unitPrice,
      // HPP kasir memakai harga rata-rata berjalan, bukan master tetap.
      costPrice: effectiveAvg(p),
      taxClass: p.taxClass as ComputedSale["lines"][number]["taxClass"],
      source: price.source,
      subtotal: price.unitPrice * it.qty,
    });
  }
  const subtotal = lines.reduce((s, l) => s + l.subtotal, 0);

  // Voucher (dicek ulang di server — jangan percaya angka dari layar kasir).
  let voucher: ComputedSale["voucher"] = null;
  let voucherDiscount = 0;
  if (input.voucherCode?.trim()) {
    const check = await checkVoucher(input.voucherCode, subtotal);
    if (!check.ok) return { error: check.error };
    const rows = await db.select().from(schema.vouchers);
    voucher = rows.find((x) => x.code.toUpperCase() === input.voucherCode!.trim().toUpperCase()) ?? null;
    voucherDiscount = check.discount;
  }

  // Poin: 1 poin = Rp100; total potongan (voucher + poin) tidak boleh melebihi subtotal.
  let pointsUsed = 0;
  let pointsDiscount = 0;
  if (member && (input.pointsToUse ?? 0) > 0) {
    const maxBySubtotal = Math.floor((subtotal - voucherDiscount) / POINT_VALUE_RUPIAH);
    pointsUsed = Math.max(0, Math.min(toInt(input.pointsToUse), member.pointsBalance, maxBySubtotal));
    pointsDiscount = pointsUsed * POINT_VALUE_RUPIAH;
  }
  const discount = voucherDiscount + pointsDiscount;
  const pkp = await isPkp();
  const { dpp, ppn } = calcPpn(
    lines.map((l) => ({ price: l.unitPrice, qty: l.qty, taxClass: l.taxClass })),
    discount,
    pkp,
  );
  const total = subtotal - discount + ppn;
  const belowHpp = lines
    .filter((l) => l.unitPrice < l.costPrice)
    .map((l) => ({ productId: l.productId, productName: l.productName, unitPrice: l.unitPrice, costPrice: l.costPrice }));
  return { lines, subtotal, voucher, voucherDiscount, member, pointsUsed, pointsDiscount, discount, dpp, ppn, total, belowHpp };
}

/** Pratinjau total keranjang (dipakai layar kasir; penjualan menghitung ulang sendiri). */
export async function previewPosSale(input: PosSaleInput): Promise<SalePreview> {
  const c = await computeSale(input);
  if ("error" in c) return { ok: false, error: c.error };
  return {
    ok: true,
    lines: c.lines.map((l) => ({ productId: l.productId, productName: l.productName, qty: l.qty, unitPrice: l.unitPrice, source: l.source, subtotal: l.subtotal })),
    subtotal: c.subtotal,
    voucherDiscount: c.voucherDiscount,
    voucherName: c.voucher ? c.voucher.name : null,
    pointsDiscount: c.pointsDiscount,
    pointsUsed: c.pointsUsed,
    discount: c.discount,
    dpp: c.dpp,
    ppn: c.ppn,
    total: c.total,
    member: c.member ? { id: c.member.id, tier: c.member.tier as MemberTier, pointsBalance: c.member.pointsBalance } : null,
  };
}

// ── Penjualan POS ───────────────────────────────────────────────────────

export async function createPosSale(input: PosSaleInput): Promise<PosSaleResult> {
  if (!db) return { ok: false, error: "Database belum terhubung" };
  const today = todayStr();
  // Tutup buku: penjualan kasir bertanggal bulan terkunci ditolak.
  const lockError = await lockedPeriodError(today);
  if (lockError) return { ok: false, error: lockError };
  // Sales WAJIB dipilih (default UI = kasir login bila karyawan sales);
  // "Tanpa sales" eksplisit sah, kosong ditolak server.
  const sales = await parseSalesSelection(input.salesSelection ?? "");
  if (!sales.ok) return { ok: false, error: sales.error };
  const actor = await currentActor();

  // 1) Hitung harga + diskon + PPn (server, bukan dari layar kasir).
  const c = await computeSale(input);
  if ("error" in c) return { ok: false, error: c.error };

  // 2) Cek stok dulu (sebelum poin/voucher dipakai) — bila satu item kurang, batal semua.
  for (const l of c.lines) {
    const batches = await getBatches(l.productId);
    const available = batches.reduce((s, b) => s + b.qty, 0);
    if (available < l.qty) {
      return { ok: false, error: `Stok ${l.productName} tidak cukup (tersedia ${available}, diminta ${l.qty})` };
    }
  }

  // 3) Uang tunai harus cukup.
  const paymentMethod = input.paymentMethod;
  const cashReceived = paymentMethod === "tunai" ? toInt(input.cashReceived) : c.total;
  if (paymentMethod === "tunai" && cashReceived < c.total) {
    return { ok: false, error: `Uang diterima kurang ${((c.total - cashReceived)).toLocaleString("id-ID")}` };
  }
  const change = paymentMethod === "tunai" ? cashReceived - c.total : 0;

  // 4) Nomor dokumen.
  const posRows = await db.select({ id: schema.posSales.id }).from(schema.posSales);
  const posId = await nextDocId("POS", posRows.map((r) => r.id));
  const soRows = await db.select({ id: schema.salesOrders.id }).from(schema.salesOrders);
  const invRows = await db.select({ id: schema.receivables.id }).from(schema.receivables);
  const soId = await nextDocId("SO", soRows.map((r) => r.id));
  const invId = await nextDocId("INV", invRows.map((r) => r.id));
  // Semua transaksi harus ada ID pelanggannya: kasir tanpa pelanggan
  // tercatat atas "Pelanggan Retail" (ember, bukan orang).
  const customerId = input.customerId || RETAIL_CUSTOMER_ID;

  // 5) Pastikan kode akun jurnal tersedia sebelum ada yang ditulis.
  const cashName = paymentMethod === "tunai" ? await getSetting("pos_cash_account") : await getSetting("pos_bank_account");
  const cashCode = await cashAccountCode(cashName, paymentMethod === "tunai" ? "1101" : "1102");
  const coa = await db.select().from(schema.chartOfAccounts);
  for (const code of [cashCode, "4101", "2102", "5101", "1302"]) {
    if (!coa.some((a) => a.code === code)) return { ok: false, error: `Akun ${code} tidak ditemukan di COA — jurnal tidak bisa dibuat` };
  }

  // 6) Pakai poin (dulu) — bila stok ternyata gagal, poin dikembalikan.
  let pointsValue = 0;
  if (c.member && c.pointsUsed > 0) {
    pointsValue = await redeemPoints(c.member.id, c.pointsUsed, "POS", posId, `Tukar poin di kasir (${posId})`);
  }

  // 7) Kurangi stok (FEFO) memakai harga rata-rata terbaru; snapshot HPP
  // per baris ditangkap dari mutasinya agar jurnal + retur/void persis.
  const lineCosts: { unitCost: number; totalCost: number }[] = [];
  for (const l of c.lines) {
    const r = await issueStockFEFO({ productId: l.productId, qty: l.qty, refType: "POS", refId: posId, note: `Penjualan kasir ${posId}` });
    if (!r.ok) {
      if (c.member && c.pointsUsed > 0 && pointsValue > 0) {
        await awardPoints(c.member.id, c.pointsUsed, "POS", posId, `Poin dikembalikan — penjualan ${posId} batal (stok kurang)`);
      }
      return { ok: false, error: r.error ?? "Stok gagal dikurangi" };
    }
    lineCosts.push({ unitCost: r.unitCost ?? l.costPrice, totalCost: r.totalCost ?? 0 });
  }

  // 8) Jurnal otomatis (tunai → Kas, non-tunai → Bank; HPP + PPn Keluaran bila ada).
  const hpp = lineCosts.reduce((s, l) => s + l.totalCost, 0);
  const journalLines: { accountCode: string; debit?: number; kredit?: number }[] = [];
  if (c.total > 0) journalLines.push({ accountCode: cashCode, debit: c.total });
  if (c.dpp > 0) journalLines.push({ accountCode: "4101", kredit: c.dpp });
  if (c.ppn > 0) journalLines.push({ accountCode: "2102", kredit: c.ppn });
  if (hpp > 0) {
    journalLines.push({ accountCode: "5101", debit: hpp });
    journalLines.push({ accountCode: "1302", kredit: hpp });
  }
  if (journalLines.length > 0) {
    const jeId = await nextJournalId();
    const j = await postJournal({
      id: jeId,
      date: today,
      sourceType: "POS",
      sourceId: posId,
      description: `Penjualan kasir ${posId}${customerId ? ` (${customerId})` : ""}`,
      lines: journalLines,
    });
    if (!j.ok) return { ok: false, error: `Jurnal gagal: ${j.error}` };
  }

  // 9) Sales Order + faktur lunas (hanya bila ada pelanggan NYATA —
  // customerId wajib di SO). Pelanggan Retail tidak dibuatkan SO/faktur:
  // penjualan kasirnya tetap tercatat di pos_sales + jurnal + stok.
  let salesOrderId = "";
  let invoiceId = "";
  if (customerId !== RETAIL_CUSTOMER_ID) {
    salesOrderId = soId;
    invoiceId = invId;
    await db.insert(schema.salesOrders).values({
      id: soId,
      companyId: 1,
      customerId,
      quotationId: null,
      leadId: null,
      salesEmployeeId: sales.assignment.salesEmployeeId,
      salesNoSales: sales.assignment.salesNoSales,
      status: "selesai",
      total: c.total,
      deliveryDate: "",
      discountPct: c.subtotal > 0 ? Math.round((c.discount / c.subtotal) * 100) : 0,
      discountAmount: c.discount,
      dpp: c.dpp,
      ppn: c.ppn,
      channel: input.channel || "Offline/Toko",
    });
    for (const [i, l] of c.lines.entries()) {
      await db.insert(schema.salesOrderItems).values({
        salesOrderId: soId, productId: l.productId, qty: l.qty, price: l.unitPrice, subtotal: l.subtotal,
        costPrice: avgToDb(lineCosts[i].unitCost), costTotal: lineCosts[i].totalCost, costSnapshot: true,
      });
    }
    await db.insert(schema.receivables).values({
      id: invId,
      companyId: 1,
      customerId,
      salesOrderId: soId,
      amount: c.total,
      paid: c.total,
      dueDate: today,
      status: "lunas",
      dpp: c.dpp,
      ppn: c.ppn,
      invoiceDate: today,
    });
  }

  // 10) Catat penjualan POS + item.
  const openShifts = await db.select().from(schema.posShifts).where(eq(schema.posShifts.status, "buka"));
  const shiftId = input.shiftId ?? openShifts.sort((a, b) => b.id - a.id)[0]?.id ?? null;
  const pointsEarned = c.member ? pointsFor(c.total, c.member.tier as MemberTier) : 0;
  await db.insert(schema.posSales).values({
    id: posId,
    companyId: 1,
    shiftId,
    customerId,
    memberId: c.member?.id ?? null,
    subtotal: c.subtotal,
    discount: c.discount,
    pointsUsed: c.pointsUsed,
    pointsEarned,
    ppn: c.ppn,
    total: c.total,
    paymentMethod,
    cashReceived,
    changeAmount: change,
    salesOrderId,
    invoiceId,
    cashier: actor,
    salesEmployeeId: sales.assignment.salesEmployeeId,
    salesNoSales: sales.assignment.salesNoSales,
    channel: input.channel || "Offline/Toko",
  });
  for (const [i, l] of c.lines.entries()) {
    await db.insert(schema.posSaleItems).values({
      posSaleId: posId, productId: l.productId, qty: l.qty, price: l.unitPrice, subtotal: l.subtotal,
      costPrice: avgToDb(lineCosts[i].unitCost), costTotal: lineCosts[i].totalCost, costSnapshot: true,
    });
  }

  // 11) Voucher terpakai.
  if (c.voucher && c.voucherDiscount > 0) {
    await db.insert(schema.voucherUses).values({ companyId: 1, voucherId: c.voucher.id, refType: "POS", refId: posId, amount: c.voucherDiscount });
    await db.update(schema.vouchers).set({ usedCount: c.voucher.usedCount + 1 }).where(eq(schema.vouchers.id, c.voucher.id));
  }

  // 12) Poin didapat + naik tier bila total belanja melewati ambang.
  if (c.member) {
    if (pointsEarned > 0) await awardPoints(c.member.id, pointsEarned, "POS", posId, `Poin belanja ${posId}`);
    await refreshMemberAfterSale(c.member.id, c.total);
  }

  // 13) Kas / bank bertambah (saldo rekening + arus kas).
  const cashAccId = await cashAccountId(cashName);
  if (cashAccId && c.total > 0) {
    await db.insert(schema.cashTransactions).values({
      companyId: 1,
      accountId: cashAccId,
      type: "masuk",
      amount: c.total,
      description: `Penjualan kasir ${posId}`,
      refType: "POS",
      refId: posId,
    });
    await bumpCashBalance(cashAccId, c.total);
  }

  // 14) Faktur pajak (bila PPn > 0 dan perusahaan PKP).
  let taxInvoiceNo: string | null = null;
  if (c.ppn > 0) taxInvoiceNo = await issueTaxInvoice(invoiceId || posId, c.dpp, c.ppn, today);

  // 15) Jual di bawah HPP: tidak diblokir, hanya dicatat untuk review.
  if (c.belowHpp.length > 0) {
    const detail = c.belowHpp.map((b) => `${b.productName}: jual ${b.unitPrice.toLocaleString("id-ID")} < HPP rata-rata ${b.costPrice.toLocaleString("id-ID", { maximumFractionDigits: 2 })}`).join("; ");
    await requestApproval({
      type: "jual_dibawah_hpp",
      refType: "POS",
      refId: posId,
      title: `Jual di bawah HPP — ${posId}`,
      detail: `${detail}. Penjualan tetap jalan, perlu review.`,
      amount: c.total,
      payload: { items: c.belowHpp },
      requestedBy: actor,
    });
  }

  await logAudit("Marketing & Sales", `Penjualan kasir ${posId}`, `${c.total.toLocaleString("id-ID")} (${paymentMethod})${customerId ? ` — ${customerId}` : ""}, sales: ${salesAssignmentLabel(sales.assignment, sales.employeeName)}.`);
  revalidatePath("/marketing/pos");
  revalidatePath("/marketing/sales-orders");
  revalidatePath("/marketing/member");
  revalidatePath("/finansial/receivables");
  revalidatePath("/finansial/journals");
  revalidatePath("/finansial/cash");
  revalidatePath("/");
  return { ok: true, posSaleId: posId, total: c.total, change, pointsEarned, taxInvoiceNo };
}

// ── Struk ───────────────────────────────────────────────────────────────

export async function getPosSaleReceipt(posSaleId: string): Promise<
  | {
      ok: true;
      sale: {
        id: string;
        createdAt: string;
        cashier: string;
        salesName: string;
        customerName: string | null;
        subtotal: number;
        discount: number;
        ppn: number;
        total: number;
        paymentMethod: string;
        cashReceived: number;
        changeAmount: number;
        pointsUsed: number;
        pointsEarned: number;
        status: string;
      };
      items: { productName: string; qty: number; price: number; subtotal: number }[];
    }
  | { ok: false; error: string }
> {
  if (!db) return { ok: false, error: "Database belum terhubung" };
  const sales = await db.select().from(schema.posSales).where(eq(schema.posSales.id, posSaleId));
  if (sales.length === 0) return { ok: false, error: `Penjualan ${posSaleId} tidak ditemukan` };
  const s = sales[0];
  const [items, products, customers, employees] = await Promise.all([
    db.select().from(schema.posSaleItems).where(eq(schema.posSaleItems.posSaleId, posSaleId)),
    db.select().from(schema.products),
    db.select().from(schema.customers),
    db.select().from(schema.employees),
  ]);
  return {
    ok: true,
    sale: {
      id: s.id,
      createdAt: s.createdAt.toISOString(),
      cashier: s.cashier,
      salesName: salesAssignmentLabel(s, employees.find((e) => e.id === s.salesEmployeeId)?.name),
      customerName: s.customerId ? (customers.find((c) => c.id === s.customerId)?.name ?? s.customerId) : null,
      subtotal: s.subtotal,
      discount: s.discount,
      ppn: s.ppn,
      total: s.total,
      paymentMethod: s.paymentMethod,
      cashReceived: s.cashReceived,
      changeAmount: s.changeAmount,
      pointsUsed: s.pointsUsed,
      pointsEarned: s.pointsEarned,
      status: s.status ?? "selesai",
    },
    items: items.map((i) => ({
      productName: products.find((p) => p.id === i.productId)?.name ?? i.productId,
      qty: i.qty,
      price: i.price,
      subtotal: i.subtotal,
    })),
  };
}
