import { db } from "@/db";
import * as schema from "@/db/schema";

/**
 * Mesin harga (Tahap 2, Paket 4).
 * Urutan: harga jual produk → harga member (per tier) → harga quantity.
 * Dipakai di Quotation, Sales Order, dan POS supaya harganya sama.
 *
 * Tier member (berdasar total belanja seumur hidup):
 *   Regular < Rp5jt · Silver ≥ Rp5jt · Gold ≥ Rp20jt · Platinum ≥ Rp50jt
 * Poin: 1 poin per Rp10.000 belanja; 1 poin = Rp100 saat ditukar.
 * Pengali poin per tier: Regular 1x, Silver 1,25x, Gold 1,5x, Platinum 2x.
 */

export type MemberTier = "Regular" | "Silver" | "Gold" | "Platinum";

export const TIER_THRESHOLDS: { tier: MemberTier; minSpent: number }[] = [
  { tier: "Platinum", minSpent: 50000000 },
  { tier: "Gold", minSpent: 20000000 },
  { tier: "Silver", minSpent: 5000000 },
  { tier: "Regular", minSpent: 0 },
];

export const TIER_MULTIPLIER: Record<MemberTier, number> = {
  Regular: 1,
  Silver: 1.25,
  Gold: 1.5,
  Platinum: 2,
};

export const POINTS_PER_RUPIAH = 10000; // 1 poin per Rp10.000
export const POINT_VALUE_RUPIAH = 100; // 1 poin = Rp100

export function calcTier(totalSpent: number): MemberTier {
  for (const t of TIER_THRESHOLDS) {
    if (totalSpent >= t.minSpent) return t.tier;
  }
  return "Regular";
}

/** Poin yang didapat dari belanja sebesar amount (rupiah) untuk tier tertentu. */
export function pointsFor(amount: number, tier: MemberTier): number {
  const base = Math.floor(amount / POINTS_PER_RUPIAH);
  return Math.floor(base * TIER_MULTIPLIER[tier]);
}

export type PriceBreakdown = {
  unitPrice: number;
  basePrice: number;
  memberPrice: number | null;
  qtyPrice: number | null;
  source: "harga_jual" | "harga_member" | "harga_quantity";
};

/**
 * Harga satuan satu produk untuk satu pelanggan & jumlah.
 * customerId boleh kosong (bukan member → harga jual / harga quantity).
 */
export async function getPrice(productId: string, customerId: string | null, qty: number): Promise<PriceBreakdown> {
  let basePrice = 0;
  let memberPrice: number | null = null;
  let qtyPrice: number | null = null;
  if (db) {
    try {
      const prods = await db.select().from(schema.products);
      basePrice = prods.find((p) => p.id === productId)?.salePrice ?? 0;
      if (customerId) {
        const members = await db.select().from(schema.members);
        const member = members.find((m) => m.customerId === customerId);
        if (member) {
          const mps = await db.select().from(schema.memberPrices);
          const row = mps.find((r) => r.productId === productId && r.tier === member.tier);
          if (row) memberPrice = row.price;
        }
      }
      const qps = await db.select().from(schema.qtyPrices);
      const applicable = qps
        .filter((r) => r.productId === productId && qty >= r.minQty)
        .sort((a, b) => b.minQty - a.minQty);
      if (applicable.length > 0) qtyPrice = applicable[0].price;
    } catch { /* fallback ke harga jual */ }
  }
  let unitPrice = basePrice;
  let source: PriceBreakdown["source"] = "harga_jual";
  if (memberPrice !== null && memberPrice < unitPrice) {
    unitPrice = memberPrice;
    source = "harga_member";
  }
  if (qtyPrice !== null && qtyPrice < unitPrice) {
    unitPrice = qtyPrice;
    source = "harga_quantity";
  }
  return { unitPrice, basePrice, memberPrice, qtyPrice, source };
}

/** Cari member dari customerId (null bila bukan member). */
export async function findMemberByCustomer(customerId: string) {
  if (!db) return null;
  try {
    const rows = await db.select().from(schema.members);
    return rows.find((m) => m.customerId === customerId) ?? null;
  } catch {
    return null;
  }
}

/** Tambah poin ke member + catat di buku poin. */
export async function awardPoints(memberId: string, points: number, refType: string, refId: string, note: string): Promise<void> {
  if (!db || points <= 0) return;
  const rows = await db.select().from(schema.members);
  const m = rows.find((x) => x.id === memberId);
  if (!m) return;
  await db.insert(schema.pointLedger).values({ companyId: 1, memberId, type: "dapat", points, refType, refId, note });
  const { eq } = await import("drizzle-orm");
  await db.update(schema.members).set({ pointsBalance: m.pointsBalance + points }).where(eq(schema.members.id, memberId));
}

/** Pakai poin member sebagai potongan (1 poin = Rp100). Kembalikan nilai potongan rupiah. */
export async function redeemPoints(memberId: string, points: number, refType: string, refId: string, note: string): Promise<number> {
  if (!db || points <= 0) return 0;
  const { eq } = await import("drizzle-orm");
  const rows = await db.select().from(schema.members);
  const m = rows.find((x) => x.id === memberId);
  if (!m) return 0;
  const usable = Math.min(points, m.pointsBalance);
  if (usable <= 0) return 0;
  await db.insert(schema.pointLedger).values({ companyId: 1, memberId, type: "pakai", points: usable, refType, refId, note });
  await db.update(schema.members).set({ pointsBalance: m.pointsBalance - usable }).where(eq(schema.members.id, memberId));
  return usable * POINT_VALUE_RUPIAH;
}

/** Perbarui total belanja + tier member setelah ada penjualan baru. */
export async function refreshMemberAfterSale(memberId: string, amount: number): Promise<void> {
  if (!db) return;
  const { eq } = await import("drizzle-orm");
  const rows = await db.select().from(schema.members);
  const m = rows.find((x) => x.id === memberId);
  if (!m) return;
  const totalSpent = m.totalSpent + amount;
  await db
    .update(schema.members)
    .set({ totalSpent, tier: calcTier(totalSpent) })
    .where(eq(schema.members.id, memberId));
}
