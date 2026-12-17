"use server";

import { writeAudit } from "@/lib/audit";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { nextDocId } from "@/lib/journal";
import { currentActor } from "@/lib/auth";
import type { MemberTier } from "@/lib/pricing";

// ── Server Actions Member, Poin & Voucher (Tahap 2, Paket 4) ────────────

function num(v: FormDataEntryValue | null, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? Math.floor(n) : fallback;
}

function str(v: FormDataEntryValue | null): string {
  return typeof v === "string" ? v.trim() : "";
}

async function logAudit(actor: string, action: string, note: string, extra?: { menu?: string; entity?: string; beforeValue?: string; afterValue?: string }) {
  await writeAudit({ actor, action, note, ...extra });
}

const TIERS: MemberTier[] = ["Regular", "Silver", "Gold", "Platinum"];

// ── Data untuk halaman Member ───────────────────────────────────────────

export type MemberPageData = {
  hasDb: boolean;
  members: { id: string; customerId: string; name: string; tier: MemberTier; totalSpent: number; pointsBalance: number; joinedAt: string; referredByName: string; broughtCount: number }[];
  ledger: { id: number; memberName: string; type: string; points: number; refType: string; refId: string; note: string; createdAt: string }[];
  vouchers: { id: number; code: string; name: string; type: string; value: number; minSpend: number; expiresAt: string; maxUses: number; usedCount: number; active: boolean }[];
  memberPrices: { id: number; productId: string; productName: string; tier: MemberTier; price: number }[];
  qtyPrices: { id: number; productId: string; productName: string; minQty: number; price: number }[];
  nonMembers: { id: string; name: string }[];
  products: { id: string; name: string; salePrice: number }[];
};

export async function getMemberData(): Promise<MemberPageData> {
  const empty: MemberPageData = {
    hasDb: false,
    members: [],
    ledger: [],
    vouchers: [],
    memberPrices: [],
    qtyPrices: [],
    nonMembers: [],
    products: [],
  };
  if (!db) return empty;
  try {
    const [members, ledger, vouchers, memberPrices, qtyPrices, customers, products, leads] = await Promise.all([
      db.select().from(schema.members),
      db.select().from(schema.pointLedger),
      db.select().from(schema.vouchers),
      db.select().from(schema.memberPrices),
      db.select().from(schema.qtyPrices),
      db.select().from(schema.customers),
      db.select().from(schema.products),
      db.select().from(schema.leads),
    ]);
    const nameByCustomer = new Map(customers.map((c) => [c.id, c.name]));
    const nameByMember = new Map(members.map((m) => [m.id, nameByCustomer.get(m.customerId) ?? m.customerId]));
    const nameByProduct = new Map(products.map((p) => [p.id, p.name]));
    const memberCustomerIds = new Set(members.map((m) => m.customerId));
    return {
      hasDb: true,
      members: members
        .sort((a, b) => b.totalSpent - a.totalSpent)
        .map((m) => ({
          id: m.id,
          customerId: m.customerId,
          name: nameByCustomer.get(m.customerId) ?? m.customerId,
          tier: m.tier as MemberTier,
          totalSpent: m.totalSpent,
          pointsBalance: m.pointsBalance,
          joinedAt: m.joinedAt.toISOString().slice(0, 10),
          referredByName: (() => {
            const cust = customers.find((c) => c.id === m.customerId);
            const ref = cust?.referredByCustomerId ? customers.find((c) => c.id === cust.referredByCustomerId) : undefined;
            return ref ? `${ref.name} (${ref.id})` : "";
          })(),
          broughtCount:
            customers.filter((c) => c.referredByCustomerId === m.customerId).length +
            leads.filter((l) => l.referredByCustomerId === m.customerId).length,
        })),
      ledger: ledger
        .sort((a, b) => b.id - a.id)
        .slice(0, 100)
        .map((l) => ({
          id: l.id,
          memberName: nameByMember.get(l.memberId) ?? l.memberId,
          type: l.type,
          points: l.points,
          refType: l.refType,
          refId: l.refId,
          note: l.note,
          createdAt: l.createdAt.toISOString().slice(0, 10),
        })),
      vouchers: vouchers
        .sort((a, b) => b.id - a.id)
        .map((v) => ({
          id: v.id,
          code: v.code,
          name: v.name,
          type: v.type,
          value: v.value,
          minSpend: v.minSpend,
          expiresAt: v.expiresAt,
          maxUses: v.maxUses,
          usedCount: v.usedCount,
          active: v.active,
        })),
      memberPrices: memberPrices
        .sort((a, b) => a.productId.localeCompare(b.productId) || a.tier.localeCompare(b.tier))
        .map((r) => ({ id: r.id, productId: r.productId, productName: nameByProduct.get(r.productId) ?? r.productId, tier: r.tier as MemberTier, price: r.price })),
      qtyPrices: qtyPrices
        .sort((a, b) => a.productId.localeCompare(b.productId) || a.minQty - b.minQty)
        .map((r) => ({ id: r.id, productId: r.productId, productName: nameByProduct.get(r.productId) ?? r.productId, minQty: r.minQty, price: r.price })),
      nonMembers: customers.filter((c) => c.id !== "CUST-RETAIL" && !memberCustomerIds.has(c.id)).map((c) => ({ id: c.id, name: c.name })),
      products: products.map((p) => ({ id: p.id, name: p.name, salePrice: p.salePrice })),
    };
  } catch {
    return empty;
  }
}

// ── Member ──────────────────────────────────────────────────────────────

/** Aktifkan member untuk customer (semua customer berpotensi member; tier awal Regular). */
export async function createMember(customerId: string): Promise<{ ok: boolean; error?: string }> {
  if (!db) return { ok: false, error: "Database belum terhubung" };
  const id = String(customerId).trim();
  if (!id) return { ok: false, error: "Pilih dulu pelanggannya" };
  const existing = await db.select().from(schema.members);
  if (id === "CUST-RETAIL") return { ok: false, error: "Pelanggan Retail adalah ember transaksi tanpa nama, tidak bisa jadi member" };
  if (existing.some((m) => m.customerId === id)) return { ok: false, error: "Member customer ini sudah aktif" };
  const customers = await db.select().from(schema.customers);
  if (!customers.some((c) => c.id === id)) return { ok: false, error: "Pelanggan tidak ditemukan" };
  const rows = await db.select({ id: schema.members.id }).from(schema.members);
  const memberId = await nextDocId("MBR", rows.map((r) => r.id));
  await db.insert(schema.members).values({ id: memberId, companyId: 1, customerId: id, tier: "Regular", totalSpent: 0, pointsBalance: 0 });
  await logAudit(await currentActor(), `Member ${memberId} diaktifkan`, `Customer ${id} diaktifkan sebagai member Regular.`);
  revalidatePath("/marketing/member");
  revalidatePath("/marketing/customers");
  revalidatePath("/marketing/pos");
  return { ok: true };
}

/** Versi form dari createMember (dipakai tombol di halaman Customer & Member). */
export async function createMemberForm(formData: FormData): Promise<void> {
  await createMember(String(formData.get("customerId") ?? ""));
  return;
}

// ── Voucher ─────────────────────────────────────────────────────────────

export async function createVoucher(formData: FormData): Promise<void> {
  if (!db) return;
  const code = str(formData.get("code")).toUpperCase();
  if (!code) return;
  const existing = await db.select().from(schema.vouchers);
  if (existing.some((v) => v.code.toUpperCase() === code)) return;
  await db.insert(schema.vouchers).values({
    companyId: 1,
    code,
    name: str(formData.get("name")) || code,
    type: (str(formData.get("type")) || "nominal") as "nominal" | "persen",
    value: Math.max(0, num(formData.get("value"))),
    minSpend: Math.max(0, num(formData.get("minSpend"))),
    expiresAt: str(formData.get("expiresAt")),
    maxUses: Math.max(0, num(formData.get("maxUses"))),
    usedCount: 0,
    active: true,
  });
  await logAudit(await currentActor(), `Voucher ${code} dibuat`, `Jenis ${str(formData.get("type")) || "nominal"}, nilai ${num(formData.get("value"))}.`);
  revalidatePath("/marketing/member");
  return;
}

export async function toggleVoucher(formData: FormData): Promise<void> {
  if (!db) return;
  const id = num(formData.get("voucherId"));
  const active = str(formData.get("active")) === "true";
  if (!id) return;
  await db.update(schema.vouchers).set({ active }).where(eq(schema.vouchers.id, id));
  revalidatePath("/marketing/member");
  return;
}

// ── Harga member & harga quantity ───────────────────────────────────────

export async function setMemberPrice(formData: FormData): Promise<void> {
  if (!db) return;
  const productId = str(formData.get("productId"));
  const tier = str(formData.get("tier")) as MemberTier;
  const price = Math.max(0, num(formData.get("price")));
  if (!productId || !TIERS.includes(tier) || price <= 0) return;
  const rows = await db.select().from(schema.memberPrices);
  const existing = rows.find((r) => r.productId === productId && r.tier === tier);
  if (existing) {
    await db.update(schema.memberPrices).set({ price }).where(eq(schema.memberPrices.id, existing.id));
  } else {
    await db.insert(schema.memberPrices).values({ companyId: 1, productId, tier, price });
  }
  revalidatePath("/marketing/member");
  revalidatePath("/marketing/pos");
  return;
}

export async function setQtyPrice(formData: FormData): Promise<void> {
  if (!db) return;
  const productId = str(formData.get("productId"));
  const minQty = Math.max(1, num(formData.get("minQty"), 1));
  const price = Math.max(0, num(formData.get("price")));
  if (!productId || price <= 0) return;
  const rows = await db.select().from(schema.qtyPrices);
  const existing = rows.find((r) => r.productId === productId && r.minQty === minQty);
  if (existing) {
    await db.update(schema.qtyPrices).set({ price }).where(eq(schema.qtyPrices.id, existing.id));
  } else {
    await db.insert(schema.qtyPrices).values({ companyId: 1, productId, minQty, price });
  }
  revalidatePath("/marketing/member");
  revalidatePath("/marketing/pos");
  return;
}

/** Hapus satu harga member (dipakai dari daftar harga). */
export async function deleteMemberPrice(formData: FormData): Promise<void> {
  if (!db) return;
  const id = num(formData.get("id"));
  if (!id) return;
  await db.delete(schema.memberPrices).where(eq(schema.memberPrices.id, id));
  revalidatePath("/marketing/member");
  return;
}

/** Hapus satu harga quantity (dipakai dari daftar harga). */
export async function deleteQtyPrice(formData: FormData): Promise<void> {
  if (!db) return;
  const id = num(formData.get("id"));
  if (!id) return;
  await db.delete(schema.qtyPrices).where(eq(schema.qtyPrices.id, id));
  revalidatePath("/marketing/member");
  return;
}
