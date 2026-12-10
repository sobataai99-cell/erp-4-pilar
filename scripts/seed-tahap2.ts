/**
 * Seed Tahap 2 ERP 4 Pilar (login, member, voucher, batch, gudang).
 * Jalankan SETELAH migrasi 0001 diterapkan:
 *   npx tsx --env-file=.env.local scripts/seed-tahap2.ts
 * Idempotent: semua insert dicek dulu / memakai onConflictDoNothing.
 *
 * Akun contoh (password awal: Rancang123 — WAJIB diganti setelah login
 * pertama; tercatat juga di DEPLOY_CHECKLIST.md):
 *   hartono / Owner        (Hartono Wijaya, KRY-001)
 *   andi    / Manajer      (Andi Wijaya, KRY-002)
 *   dewi    / Finance      (Dewi Lestari, KRY-003)
 *   rina    / HRD          (Rina Marlina, KRY-004)
 *   agus    / Marketing    (Agus Prasetyo, KRY-005)
 *   joko    / Produksi     (Joko Susilo, KRY-006)
 */
import { config } from "dotenv";
config({ path: ".env.local" });
import { eq } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { db } from "../src/db";
import * as schema from "../src/db/schema";
import { calcTier, pointsFor, TIER_MULTIPLIER } from "../src/lib/pricing";
import { SETTING_DEFAULTS } from "../src/lib/settings";

const COMPANY_ID = 1;
const INITIAL_PASSWORD = "Rancang123";

const USERS = [
  { username: "hartono", name: "Hartono Wijaya", email: "hartono@meubelsarijaya.id", role: "Owner", employeeId: "KRY-001" },
  { username: "andi", name: "Andi Wijaya", email: "andi@meubelsarijaya.id", role: "Manajer", employeeId: "KRY-002" },
  { username: "dewi", name: "Dewi Lestari", email: "dewi@meubelsarijaya.id", role: "Finance", employeeId: "KRY-003" },
  { username: "rina", name: "Rina Marlina", email: "rina@meubelsarijaya.id", role: "HRD", employeeId: "KRY-004" },
  { username: "agus", name: "Agus Prasetyo", email: "agus@meubelsarijaya.id", role: "Marketing", employeeId: "KRY-005" },
  { username: "joko", name: "Joko Susilo", email: "joko@meubelsarijaya.id", role: "Produksi", employeeId: "KRY-006" },
];

async function main() {
  if (!db) throw new Error("DATABASE_URL belum diisi di .env.local");

  // ── 1) Pengguna login ──────────────────────────────────────────────
  const passwordHash = await bcrypt.hash(INITIAL_PASSWORD, 10);
  for (const u of USERS) {
    await db
      .insert(schema.users)
      .values({ companyId: COMPANY_ID, ...u, passwordHash, totpEnabled: false, totpSecret: "", active: true })
      .onConflictDoNothing();
  }
  console.log("users: 6 akun contoh (password awal Rancang123)");

  // ── 2) Pengaturan perusahaan (default) ─────────────────────────────
  for (const [key, value] of Object.entries(SETTING_DEFAULTS)) {
    await db.insert(schema.companySettings).values({ companyId: COMPANY_ID, key, value }).onConflictDoNothing();
  }
  console.log("company_settings: default terisi (PKP aktif, ambang approval, nomor faktur pajak)");

  // ── 3) Gudang ──────────────────────────────────────────────────────
  await db
    .insert(schema.warehouses)
    .values({ id: "WH-001", companyId: COMPANY_ID, name: "Gudang Utama", location: "Kantor pusat", isDefault: true })
    .onConflictDoNothing();
  await db
    .insert(schema.warehouses)
    .values({ id: "WH-002", companyId: COMPANY_ID, name: "Gudang Bahan", location: "Gudang bahan baku", isDefault: false })
    .onConflictDoNothing();
  console.log("warehouses: Gudang Utama + Gudang Bahan");

  // ── 4) Produk: barcode + klasifikasi pajak + serialized ────────────
  const products = await db.select().from(schema.products);
  for (let i = 0; i < products.length; i++) {
    const p = products[i];
    await db
      .update(schema.products)
      .set({
        barcode: `89900000000${i + 1}`,
        taxClass: "kena_ppn",
        isSerialized: p.id === "PRD-MEJA-01",
      })
      .where(eq(schema.products.id, p.id));
  }
  console.log("products: barcode + taxClass + Meja Kayu ditandai serialized");

  // ── 5) Member dari pelanggan yang sudah ada ────────────────────────
  const customers = await db.select().from(schema.customers);
  const salesOrders = await db.select().from(schema.salesOrders);
  for (const c of customers) {
    const totalSpent = salesOrders
      .filter((s) => s.customerId === c.id && s.status !== "dibatalkan")
      .reduce((sum, s) => sum + s.total, 0);
    const tier = calcTier(totalSpent);
    const existing = await db.select().from(schema.members);
    const member = existing.find((m) => m.customerId === c.id);
    if (member) {
      await db.update(schema.members).set({ totalSpent, tier }).where(eq(schema.members.id, member.id));
      continue;
    }
    const inserted = await db
      .insert(schema.members)
      .values({ id: `MBR-${c.id.slice(-3)}`, companyId: COMPANY_ID, customerId: c.id, tier, totalSpent, pointsBalance: 0 })
      .returning({ id: schema.members.id });
    const memberId = inserted[0].id;
    // Poin dari SO lama (1 poin / Rp10.000 × pengali tier).
    const pts = pointsFor(totalSpent, tier);
    if (pts > 0) {
      await db.insert(schema.pointLedger).values({
        companyId: COMPANY_ID,
        memberId,
        type: "dapat",
        points: pts,
        refType: "seed",
        refId: "tahap2",
        note: `Poin awal dari total belanja Rp${totalSpent.toLocaleString("id-ID")} (tier ${tier}, pengali ${TIER_MULTIPLIER[tier]}x)`,
      });
      await db.update(schema.members).set({ pointsBalance: pts }).where(eq(schema.members.id, memberId));
    }
    console.log(`member: ${c.name} — ${tier}, total belanja Rp${totalSpent.toLocaleString("id-ID")}, poin ${pts}`);
  }

  // ── 6) Voucher contoh ──────────────────────────────────────────────
  const vouchers = [
    { code: "LEBARAN10", name: "Diskon Lebaran 10%", type: "persen" as const, value: 10, minSpend: 500000, expiresAt: "2026-12-31", maxUses: 50 },
    { code: "HEMAT50", name: "Potongan Rp50.000", type: "nominal" as const, value: 50000, minSpend: 1000000, expiresAt: "2026-12-31", maxUses: 100 },
    { code: "MEMBERBARU", name: "Member Baru Rp25.000", type: "nominal" as const, value: 25000, minSpend: 250000, expiresAt: "2027-06-30", maxUses: 200 },
  ];
  for (const v of vouchers) {
    await db.insert(schema.vouchers).values({ companyId: COMPANY_ID, ...v, usedCount: 0, active: true }).onConflictDoNothing();
  }
  console.log("vouchers: LEBARAN10, HEMAT50, MEMBERBARU");

  // ── 7) Harga member & harga quantity (produk jadi) ─────────────────
  const sellable = products.filter((p) => p.salePrice > 0);
  for (const p of sellable) {
    const discounts: { tier: "Silver" | "Gold" | "Platinum"; pct: number }[] = [
      { tier: "Silver", pct: 0.05 },
      { tier: "Gold", pct: 0.1 },
      { tier: "Platinum", pct: 0.15 },
    ];
    for (const d of discounts) {
      await db
        .insert(schema.memberPrices)
        .values({ companyId: COMPANY_ID, productId: p.id, tier: d.tier, price: Math.round(p.salePrice * (1 - d.pct)) })
        .onConflictDoNothing();
    }
    for (const q of [{ minQty: 10, pct: 0.05 }, { minQty: 50, pct: 0.1 }]) {
      await db
        .insert(schema.qtyPrices)
        .values({ companyId: COMPANY_ID, productId: p.id, minQty: q.minQty, price: Math.round(p.salePrice * (1 - q.pct)) })
        .onConflictDoNothing();
    }
  }
  console.log("member_prices + qty_prices: harga member & quantity untuk produk jadi");

  // ── 8) Batch dari stok yang sudah ada (FEFO) ───────────────────────
  // Catatan: daftar batch dibaca ulang per item — jangan pakai snapshot
  // lama, karena insert di dalam loop tidak terlihat di snapshot itu.
  const stockItems = await db.select().from(schema.stockItems);
  for (const item of stockItems) {
    if (item.qty <= 0) continue;
    const currentBatches = await db.select().from(schema.batches);
    const hasBatch = currentBatches.some((b) => b.productId === item.productId && b.warehouse === item.warehouse);
    if (hasBatch) continue;
    if (item.productId === "PRD-CAT-01") {
      // Cat Kayu: 2 batch — yang dekat kadaluarsa keluar dulu (demo FEFO).
      const half = Math.floor(item.qty / 2);
      await db.insert(schema.batches).values({
        companyId: COMPANY_ID, productId: item.productId, warehouse: item.warehouse,
        batchNo: "B-CAT-2026-001", expiryDate: "2026-12-20", qty: half || item.qty, costPrice: 40000,
      });
      if (item.qty - half > 0) {
        await db.insert(schema.batches).values({
          companyId: COMPANY_ID, productId: item.productId, warehouse: item.warehouse,
          batchNo: "B-CAT-2026-002", expiryDate: "2027-03-01", qty: item.qty - half, costPrice: 40000,
        });
      }
    } else {
      await db.insert(schema.batches).values({
        companyId: COMPANY_ID, productId: item.productId, warehouse: item.warehouse,
        batchNo: "B-AWAL-2026", expiryDate: "", qty: item.qty, costPrice: 0,
      });
    }
  }
  console.log("batches: stok lama dipindah ke batch (Cat Kayu 2 batch, satu akan kadaluarsa <30 hari)");

  // ── 9) Nomor seri Meja Kayu (sebanyak stok yang tersedia, maks 5) ──
  const mejaStock = stockItems.find((i) => i.productId === "PRD-MEJA-01");
  const serialCount = Math.min(5, mejaStock?.qty ?? 0);
  const serials = await db.select().from(schema.serialNumbers);
  const mejaBatches = await db.select().from(schema.batches);
  const mejaBatchId = mejaBatches.find((b) => b.productId === "PRD-MEJA-01")?.id ?? null;
  for (let i = 1; i <= serialCount; i++) {
    const serialNo = `SN-MEJA-${String(i).padStart(3, "0")}`;
    if (serials.some((s) => s.serialNo === serialNo)) continue;
    await db.insert(schema.serialNumbers).values({
      companyId: COMPANY_ID, productId: "PRD-MEJA-01", serialNo, batchId: mejaBatchId, status: "tersedia",
    });
  }
  console.log(`serial_numbers: ${serialCount} nomor seri Meja Kayu`);

  console.log("SEED TAHAP 2 SELESAI");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
