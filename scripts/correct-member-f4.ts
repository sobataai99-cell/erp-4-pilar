/**
 * Koreksi member F4 (2026-12-11) — SEKALI PAKAI, idempotent (aman diulang).
 * Jalankan:  npx tsx --env-file=.env.local scripts/correct-member-f4.ts
 *
 * Latar: penjualan SO dulu TIDAK memperbarui member/poin/tier (hanya POS
 * yang melakukannya), dan data contoh member dihitung dari TOTAL SO —
 * padahal yang benar adalah dari FAKTUR yang sudah terbit.
 *   MBR-001: totalSpent Rp17.000.000 (total SO-001) → Rp16.150.000
 *     (faktur INV-001, 19 meja); poin 2125 → 2018.
 *   MBR-002: totalSpent Rp4.500.000 (SO-002/SO-005) → Rp0 (belum ada
 *     faktur); poin 450 → 0.
 *   MBR-003: tetap Rp25.500.000 / Gold / 3825 (INV-002 sudah benar).
 *
 * Cara hitung (per member, dari data yang sudah difakturkan):
 *   totalSpent baru = jumlah faktur SO (bukan SO dari POS — itu sudah
 *     dihitung lewat penjualan POS) + total penjualan POS member itu.
 *   tier baru = calcTier(totalSpent baru).
 *   poin SO baru = pointsFor(nilai faktur, tier baru) per faktur —
 *     konvensi yang sama dengan seed (pengali tier member).
 *   Baris ledger "seed tahap2" (poin awal dari total SO) diganti dengan
 *   baris "SO" per faktur; baris POS dan baris "pakai" (penukaran poin)
 *   TIDAK disentuh. Saldo poin = jumlah dapat − jumlah pakai.
 * Setiap member yang berubah dicatat di audit log.
 */
import { config } from "dotenv";
config({ path: ".env.local" });
import { eq } from "drizzle-orm";
import { db } from "../src/db";
import * as schema from "../src/db/schema";
import { calcTier, pointsFor } from "../src/lib/pricing";

async function main() {
  if (!db) throw new Error("DATABASE_URL belum diisi di .env.local");
  const members = await db.select().from(schema.members);
  const receivables = await db.select().from(schema.receivables);
  const posSales = await db.select().from(schema.posSales);
  const ledger = await db.select().from(schema.pointLedger);

  const posSoIds = new Set(posSales.map((p) => p.salesOrderId).filter((id) => id));
  let changed = 0;

  for (const m of members) {
    // Faktur SO (bukan dari POS) milik pelanggan ini.
    const invs = receivables.filter((r) => r.customerId === m.customerId && r.salesOrderId && !posSoIds.has(r.salesOrderId));
    const soTotal = invs.reduce((s, r) => s + r.amount, 0);
    const posTotal = posSales.filter((p) => p.memberId === m.id).reduce((s, p) => s + p.total, 0);
    const newTotalSpent = soTotal + posTotal;
    const newTier = calcTier(newTotalSpent);

    // Bangun ulang baris poin SO: hapus baris seed lama (refType "seed",
    // refId "tahap2" — poin awal dari total SO) + baris SO lama untuk
    // faktur ini, lalu sisipkan yang benar per faktur.
    const seedRows = ledger.filter((l) => l.memberId === m.id && l.refType === "seed");
    for (const row of seedRows) {
      await db.delete(schema.pointLedger).where(eq(schema.pointLedger.id, row.id));
    }
    for (const inv of invs) {
      const old = ledger.filter((l) => l.memberId === m.id && l.refType === "SO" && l.refId === inv.id);
      for (const row of old) {
        await db.delete(schema.pointLedger).where(eq(schema.pointLedger.id, row.id));
      }
      const pts = pointsFor(inv.amount, newTier);
      if (pts > 0) {
        await db.insert(schema.pointLedger).values({
          companyId: 1,
          memberId: m.id,
          type: "dapat",
          points: pts,
          refType: "SO",
          refId: inv.id,
          note: `Poin belanja ${inv.id} — koreksi F4 2026-12-11: dihitung dari faktur Rp${inv.amount.toLocaleString("id-ID")} (tier ${newTier}), bukan total SO`,
        });
      }
    }

    // Saldo poin = dapat − pakai (setelah perbaikan).
    const rowsNow = await db.select().from(schema.pointLedger).where(eq(schema.pointLedger.memberId, m.id));
    const newBalance = rowsNow.reduce((s, l) => s + (l.type === "dapat" ? l.points : -l.points), 0);

    if (m.totalSpent !== newTotalSpent || m.tier !== newTier || m.pointsBalance !== newBalance) {
      const before = `totalSpent Rp${m.totalSpent.toLocaleString("id-ID")}, tier ${m.tier}, poin ${m.pointsBalance}`;
      const after = `totalSpent Rp${newTotalSpent.toLocaleString("id-ID")}, tier ${newTier}, poin ${newBalance}`;
      await db
        .update(schema.members)
        .set({ totalSpent: newTotalSpent, tier: newTier, pointsBalance: newBalance })
        .where(eq(schema.members.id, m.id));
      await db.insert(schema.auditLogs).values({
        companyId: 1,
        actor: "Sistem (koreksi F4)",
        action: `Koreksi member ${m.id}`,
        note: `${before} → ${after} (dihitung dari faktur yang sudah terbit + POS).`,
      });
      console.log(`  ${m.id}: ${before} → ${after}`);
      changed++;
    } else {
      console.log(`  ${m.id}: sudah benar (totalSpent Rp${newTotalSpent.toLocaleString("id-ID")}, ${newTier}, ${newBalance} poin)`);
    }
  }
  console.log(`\nSelesai: ${changed} member diperbaiki dari ${members.length}.`);
}

main().then(() => process.exit(0)).catch((e) => {
  console.error(e);
  process.exit(1);
});
