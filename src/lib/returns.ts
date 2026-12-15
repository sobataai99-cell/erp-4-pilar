import { eq } from "drizzle-orm";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { postJournal, nextJournalId } from "./journal";
import { receiveStock, issueStockFEFO, getBatches } from "./inventory";
import { isPkp } from "./settings";
import { calcTier, pointsFor, type MemberTier } from "./pricing";
import { todayStr } from "./data";
import { lockedPeriodError } from "./periods";
import type { ApprovalRow } from "./approvals";

/**
 * Executor retur (Tahap 2, Paket 3).
 * Dipanggil oleh actions-auth saat approval retur disetujui — eksekusi
 * TIDAK terjadi saat retur dibuat, hanya setelah disetujui.
 *
 * PPn: harga jual di faktur sudah termasuk PPn, jadi PPn yang dibalik
 * dihitung dari nilai refund: ppn = round(nilai × 11/111), dan hanya
 * untuk bagian refund dari barang kena PPn (lihat taxClass produk)
 * serta hanya bila perusahaan PKP. Bila PPn 0, jurnalnya tanpa baris PPn.
 */

export type ReturnResult = { ok: boolean; error?: string };

async function logAudit(actor: string, action: string, note: string): Promise<void> {
  if (!db) return;
  try {
    await db.insert(schema.auditLogs).values({ companyId: 1, actor, action, note });
  } catch {
    /* audit tidak boleh menggagalkan eksekusi utama */
  }
}

/** PPn yang terkandung dalam nilai refund (harga sudah termasuk PPn). */
function ppnFromGross(gross: number, pkp: boolean): number {
  if (!pkp || gross <= 0) return 0;
  return Math.round((gross * 11) / 111);
}

/** Bagian nilai refund yang berasal dari barang kena PPn. */
async function taxableRefund(items: { productId: string; price: number; qty: number }[]): Promise<number> {
  if (!db) return items.reduce((s, i) => s + i.price * i.qty, 0);
  const prods = await db.select().from(schema.products);
  let sum = 0;
  for (const it of items) {
    const p = prods.find((x) => x.id === it.productId);
    if (!p || p.taxClass === "kena_ppn") sum += it.price * it.qty;
  }
  return sum;
}

async function cashAccountId(name: string): Promise<number | null> {
  if (!db) return null;
  const rows = await db.select().from(schema.cashAccounts);
  return rows.find((a) => a.name === name)?.id ?? null;
}

/**
 * Eksekusi retur penjualan yang sudah disetujui.
 * Barang kondisi "baik" kembali ke Gudang Utama (batch = id retur);
 * barang "rusak" tidak kembali ke stok. Jurnal pembalik, piutang
 * dikurangi, total belanja member dikurangi (tier dihitung ulang) dan
 * poin yang didapat dari penjualan itu dibalik sebanding refund.
 */
export async function executeSalesReturn(returnId: string, actor: string): Promise<ReturnResult> {
  if (!db) return { ok: false, error: "Database belum terhubung" };
  // Tutup buku: retur dieksekusi hari ini — bulan terkunci menolak.
  const lockError = await lockedPeriodError(todayStr());
  if (lockError) return { ok: false, error: lockError };
  const rets = await db.select().from(schema.salesReturns).where(eq(schema.salesReturns.id, returnId));
  if (rets.length === 0) return { ok: false, error: `Retur ${returnId} tidak ditemukan` };
  const ret = rets[0];
  if (ret.status === "selesai") return { ok: false, error: `Retur ${returnId} sudah selesai` };
  if (ret.status === "ditolak") return { ok: false, error: `Retur ${returnId} sudah ditolak` };
  const items = await db.select().from(schema.salesReturnItems).where(eq(schema.salesReturnItems.returnId, returnId));
  if (items.length === 0) return { ok: false, error: `Retur ${returnId} tidak punya item` };
  const refundTotal = ret.refundTotal;
  if (refundTotal <= 0) return { ok: false, error: "Nilai refund retur 0" };

  // 1) Barang kondisi baik kembali ke stok (Gudang Utama, batch retur).
  const prods = await db.select().from(schema.products);
  for (const it of items) {
    if (it.condition !== "baik") continue; // rusak: tidak kembali ke stok
    const costPrice = prods.find((p) => p.id === it.productId)?.costPrice ?? 0;
    const r = await receiveStock({
      productId: it.productId,
      qty: it.qty,
      warehouse: "Gudang Utama",
      batchNo: returnId,
      costPrice,
      refType: "retur_jual",
      refId: returnId,
      note: `Retur penjualan ${returnId} (${ret.salesOrderId})`,
    });
    if (!r.ok) return { ok: false, error: r.error ?? "Gagal mengembalikan stok" };
  }

  // 2) Jurnal pembalik: Dr Retur Penjualan + Dr PPn Keluaran / Cr Piutang (kredit) atau Kas (tunai).
  const pkp = await isPkp();
  const ppn = ppnFromGross(await taxableRefund(items), pkp);
  const jeId = await nextJournalId();
  const j = await postJournal({
    id: jeId,
    date: todayStr(),
    sourceType: "retur_jual",
    sourceId: returnId,
    description: `Retur penjualan ${returnId} (${ret.salesOrderId})`,
    lines: [
      { accountCode: "4102", debit: refundTotal - ppn },
      ...(ppn > 0 ? [{ accountCode: "2102", debit: ppn }] : []),
      ret.refundMethod === "tunai"
        ? { accountCode: "1101", kredit: refundTotal }
        : { accountCode: "1201", kredit: refundTotal },
    ],
  });
  if (!j.ok) return { ok: false, error: j.error ?? "Jurnal retur gagal" };

  // Uang tunai kembali: kurangi saldo Kas + catat arus kas keluar.
  if (ret.refundMethod === "tunai") {
    try {
      const kasId = await cashAccountId("Kas");
      if (kasId) {
        const rows = await db.select().from(schema.cashAccounts);
        const acc = rows.find((a) => a.id === kasId);
        if (acc) {
          await db.insert(schema.cashTransactions).values({ companyId: 1, accountId: kasId, type: "keluar", amount: refundTotal, description: `Refund retur ${returnId}`, refType: "retur_jual", refId: returnId });
          await db.update(schema.cashAccounts).set({ balance: acc.balance - refundTotal }).where(eq(schema.cashAccounts.id, kasId));
        }
      }
    } catch {
      /* saldo kas bersifat pelengkap; jurnal sudah tercatat */
    }
  }

  // 3) Kurangi piutang faktur asal (cari lewat invoiceId, lalu salesOrderId).
  try {
    const invs = await db.select().from(schema.receivables);
    const inv = invs.find((r) => (ret.invoiceId && r.id === ret.invoiceId) || (ret.salesOrderId && r.salesOrderId === ret.salesOrderId));
    if (inv) {
      const newAmount = Math.max(0, inv.amount - refundTotal);
      const newPaid = inv.status === "lunas" ? Math.max(0, inv.paid - refundTotal) : inv.paid;
      await db
        .update(schema.receivables)
        .set({ amount: newAmount, paid: newPaid, status: newPaid >= newAmount ? "lunas" : "belum_lunas" })
        .where(eq(schema.receivables.id, inv.id));
    }
  } catch {
    /* piutang bersifat pelengkap */
  }

  // 4) Kurangi total belanja member (bila pelanggan adalah member) +
  // hitung ulang tier, DAN balik poin yang dulu didapat dari penjualan
  // itu (F4, 2026-12-11): poin dibalik sebanding refund, memakai tier
  // member sebelum retur, dibatasi saldo poin yang ada.
  try {
    const members = await db.select().from(schema.members);
    const member = members.find((m) => m.customerId === ret.customerId);
    if (member) {
      const totalSpent = Math.max(0, member.totalSpent - refundTotal);
      const ptsBack = Math.min(member.pointsBalance, pointsFor(refundTotal, member.tier as MemberTier));
      if (ptsBack > 0) {
        await db.insert(schema.pointLedger).values({ companyId: 1, memberId: member.id, type: "pakai", points: ptsBack, refType: "retur_jual", refId: returnId, note: `Poin dibalik — retur ${returnId} (${ret.salesOrderId})` });
      }
      await db
        .update(schema.members)
        .set({ totalSpent, tier: calcTier(totalSpent), pointsBalance: member.pointsBalance - ptsBack })
        .where(eq(schema.members.id, member.id));
    }
  } catch {
    /* member bersifat pelengkap */
  }

  await db.update(schema.salesReturns).set({ status: "selesai" }).where(eq(schema.salesReturns.id, returnId));
  await logAudit(actor, `Retur penjualan ${returnId} selesai`, `Refund ${refundTotal.toLocaleString("id-ID")} (${ret.refundMethod}); jurnal ${jeId}.`);
  return { ok: true };
}

/**
 * Eksekusi retur pembelian yang sudah disetujui.
 * Barang keluar dari stok (FEFO, Gudang Utama) kembali ke supplier.
 * Jurnal: Dr Hutang Usaha / Cr Persediaan + Cr PPn Masukan.
 */
export async function executePurchaseReturn(returnId: string, actor: string): Promise<ReturnResult> {
  if (!db) return { ok: false, error: "Database belum terhubung" };
  const lockError = await lockedPeriodError(todayStr());
  if (lockError) return { ok: false, error: lockError };
  const rets = await db.select().from(schema.purchaseReturns).where(eq(schema.purchaseReturns.id, returnId));
  if (rets.length === 0) return { ok: false, error: `Retur ${returnId} tidak ditemukan` };
  const ret = rets[0];
  if (ret.status === "selesai") return { ok: false, error: `Retur ${returnId} sudah selesai` };
  if (ret.status === "ditolak") return { ok: false, error: `Retur ${returnId} sudah ditolak` };
  const items = await db.select().from(schema.purchaseReturnItems).where(eq(schema.purchaseReturnItems.returnId, returnId));
  if (items.length === 0) return { ok: false, error: `Retur ${returnId} tidak punya item` };
  const total = ret.total;
  if (total <= 0) return { ok: false, error: "Nilai retur 0" };

  // Cek stok dulu semuanya sebelum ada barang yang dikeluarkan.
  for (const it of items) {
    const batches = await getBatches(it.productId, "Gudang Utama");
    const available = batches.reduce((s, b) => s + b.qty, 0);
    if (available < it.qty) {
      return { ok: false, error: `Stok ${it.productId} di Gudang Utama tidak cukup untuk retur (tersedia ${available}, diminta ${it.qty})` };
    }
  }
  for (const it of items) {
    const r = await issueStockFEFO({
      productId: it.productId,
      qty: it.qty,
      warehouse: "Gudang Utama",
      refType: "retur_beli",
      refId: returnId,
      note: `Retur pembelian ${returnId} (${ret.purchaseOrderId})`,
    });
    if (!r.ok) return { ok: false, error: r.error ?? "Gagal mengeluarkan stok retur" };
  }

  // Jurnal: Dr Hutang Usaha (total + PPn) / Cr Persediaan (total) + Cr PPn Masukan (PPn).
  const pkp = await isPkp();
  const ppn = ppnFromGross(await taxableRefund(items), pkp);
  const jeId = await nextJournalId();
  const j = await postJournal({
    id: jeId,
    date: todayStr(),
    sourceType: "retur_beli",
    sourceId: returnId,
    description: `Retur pembelian ${returnId} (${ret.purchaseOrderId})`,
    lines: [
      { accountCode: "2101", debit: total + ppn },
      { accountCode: "1301", kredit: total },
      ...(ppn > 0 ? [{ accountCode: "1105", kredit: ppn }] : []),
    ],
  });
  if (!j.ok) return { ok: false, error: j.error ?? "Jurnal retur gagal" };

  // Kurangi hutang ke supplier (cari lewat purchaseOrderId).
  try {
    const aps = await db.select().from(schema.payables);
    const ap = aps.find((p) => p.purchaseOrderId === ret.purchaseOrderId);
    if (ap) {
      const newAmount = Math.max(0, ap.amount - total);
      const newPaid = ap.status === "lunas" ? Math.max(0, ap.paid - total) : ap.paid;
      await db
        .update(schema.payables)
        .set({ amount: newAmount, paid: newPaid, status: newPaid >= newAmount ? "lunas" : "belum_lunas" })
        .where(eq(schema.payables.id, ap.id));
    }
  } catch {
    /* hutang bersifat pelengkap */
  }

  await db.update(schema.purchaseReturns).set({ status: "selesai" }).where(eq(schema.purchaseReturns.id, returnId));
  await logAudit(actor, `Retur pembelian ${returnId} selesai`, `Nilai ${total.toLocaleString("id-ID")}; jurnal ${jeId}.`);
  return { ok: true };
}

/**
 * Dispatcher untuk actions-auth (Paket 1): dipanggil dengan baris approval
 * yang baru disetujui penuh. Payload approval berisi {returnId, kind}.
 * Mengarahkan ke executeSalesReturn / executePurchaseReturn.
 */
export async function executeApprovedReturn(approval: ApprovalRow): Promise<ReturnResult> {
  const payload = (approval.payload ?? {}) as { returnId?: string; kind?: string };
  const returnId = typeof payload.returnId === "string" && payload.returnId ? payload.returnId : approval.refId;
  const actor = approval.decidedBy || "Sistem";
  if (payload.kind === "purchase") return executePurchaseReturn(returnId, actor);
  return executeSalesReturn(returnId, actor);
}

/** Alias nama lain dispatcher (dipakai bila pemanggil memakai nama ini). */
export const executeReturn = executeApprovedReturn;
