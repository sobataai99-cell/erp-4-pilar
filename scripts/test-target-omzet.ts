/**
 * Uji Target Omzet Tahunan + Bulanan Berjalan (konsep terkunci 2026-12-15).
 * Jalankan: npx tsx --env-file=.env.local scripts/test-target-omzet.ts
 *
 * 1) Contoh angka dokumen konsep: target kumulatif Jan–Mar Rp75jt,
 *    realisasi Rp63jt → hutang Rp12jt; April target Rp25jt realisasi
 *    Rp30jt → sisa hutang Rp7jt. Per kantong New/Eksisting terpisah.
 * 2) Realisasi tanggal faktur: terkirim belum difaktur tidak dihitung;
 *    faktur bulan berikutnya masuk bulan faktur.
 * 3) Retur selesai mengurangi bulan retur terjadi; retur menunggu tidak.
 * 4) Tahun berjalan: target tahunan = jumlah 12 bulan, kumulatif, sisa
 *    target + rata-rata sisa bulan, ritme bulan berjalan.
 * 5) Tutup bulan (database asli, periode uji 2020-01): role lain ditolak,
 *    Finance boleh menutup, jurnal bertanggal bulan terkunci ditolak,
 *    buka kembali hanya Owner + wajib alasan. Baris uji dihapus sesudahnya
 *    (jejak audit log dibiarkan, append-only).
 */
import { config } from "dotenv";
config({ path: ".env.local" });
import { eq } from "drizzle-orm";
import { db } from "../src/db";
import * as schema from "../src/db/schema";
import { computeTujuhJurus } from "../src/lib/tujuh-jurus";
import { closePeriod, reopenPeriod, lockedPeriodError, isPeriodLocked } from "../src/lib/periods";
import { postJournal } from "../src/lib/journal";
import type { Customer, Receivable, SalesOrder, SalesReturnRow, SalesTarget } from "../src/lib/data";

let passed = 0;
let failed = 0;
function check(name: string, ok: boolean, detail = "") {
  if (ok) {
    passed++;
    console.log(`  ✓ ${name}`);
  } else {
    failed++;
    console.log(`  ✗ ${name} ${detail}`);
  }
}

const empty = {
  leads: [],
  quotations: [],
  campaigns: [],
  members: [],
  vouchers: [],
  posSales: [],
};

function cust(id: string): Customer {
  return { id, name: id, contact: "", phone: "", contactHandle: "", email: "", address: "", source: "WhatsApp", referredByCustomerId: null, notes: "" };
}
function so(id: string, customerId: string, total: number): SalesOrder {
  return { id, customerId, customerName: customerId, quotationId: "", leadId: "", salesEmployeeId: null, salesNoSales: false, status: "selesai", total, deliveryDate: "", createdAt: "", items: [{ productId: "P1", productName: "X", qty: 1, price: total, subtotal: total }] };
}
function inv(id: string, customerId: string, soId: string, amount: number, invoiceDate: string): Receivable {
  return { id, customerId, customerName: customerId, salesOrderId: soId, amount, paid: 0, dueDate: "", status: "belum_lunas", invoiceDate };
}
function tgt(period: string, targetNew: number, targetExisting: number): SalesTarget {
  return { id: 0, period, ownerName: "", target: targetNew + targetExisting, targetNew, targetExisting };
}

async function main() {
  console.log("1) Contoh dokumen konsep — hutang target per kantong");
  // Target Jan–Apr: 25jt/bulan (New 10 + Eksisting 15).
  // Realisasi Jan–Mar total 63jt: New 24jt (hutang New 6jt), Eksisting 39jt (hutang Eks 6jt).
  // April realisasi 30jt: New 13jt, Eksisting 17jt → sisa hutang 7jt (New 3 + Eks 4).
  // Pelanggan: N1/N2/N3 baru di Jan/Feb/Mar (New), E1 lama (faktur pertama Des 2025).
  const customers = [cust("N1"), cust("N2"), cust("N3"), cust("N4"), cust("E1")];
  const salesOrders = [
    so("SO-E0", "E1", 1000000),
    so("SO-N1", "N1", 8000000), so("SO-N2", "N2", 8000000), so("SO-N3", "N3", 8000000), so("SO-N4", "N4", 13000000),
    so("SO-E1", "E1", 13000000), so("SO-E2", "E1", 13000000), so("SO-E3", "E1", 13000000), so("SO-E4", "E1", 17000000),
  ];
  const receivables = [
    inv("INV-E0", "E1", "SO-E0", 1000000, "2025-12-10"),
    inv("INV-N1", "N1", "SO-N1", 8000000, "2026-01-10"),
    inv("INV-N2", "N2", "SO-N2", 8000000, "2026-02-10"),
    inv("INV-N3", "N3", "SO-N3", 8000000, "2026-03-10"),
    inv("INV-N4", "N4", "SO-N4", 13000000, "2026-04-10"),
    inv("INV-E1", "E1", "SO-E1", 13000000, "2026-01-15"),
    inv("INV-E2", "E1", "SO-E2", 13000000, "2026-02-15"),
    inv("INV-E3", "E1", "SO-E3", 13000000, "2026-03-15"),
    inv("INV-E4", "E1", "SO-E4", 17000000, "2026-04-15"),
  ];
  const targets = [tgt("2026-01", 10000000, 15000000), tgt("2026-02", 10000000, 15000000), tgt("2026-03", 10000000, 15000000), tgt("2026-04", 10000000, 15000000), tgt("2026-05", 10000000, 15000000)];
  const base = { ...empty, customers, salesOrders, receivables, targets };

  const apr = computeTujuhJurus({ ...base, period: "2026-04", today: "2026-04-15" });
  check("hutang April total Rp12.000.000 (target kum. 75jt − realisasi 63jt)", apr.target.hutangTotal === 12000000, `dapat ${apr.target.hutangTotal}`);
  check("hutang New Rp6.000.000, Eksisting Rp6.000.000", apr.target.hutangNew === 6000000 && apr.target.hutangExisting === 6000000, `dapat ${apr.target.hutangNew}/${apr.target.hutangExisting}`);
  check("beban April Rp37.000.000 (target 25jt + hutang 12jt)", apr.target.bebanTotal === 37000000, `dapat ${apr.target.bebanTotal}`);
  check("beban New Rp16.000.000, Eksisting Rp21.000.000", apr.target.bebanNew === 16000000 && apr.target.bebanExisting === 21000000, `dapat ${apr.target.bebanNew}/${apr.target.bebanExisting}`);
  check("realisasi April Rp30.000.000 (New 13 + Eks 17)", apr.monthActual === 30000000 && apr.monthNewActual === 13000000 && apr.monthExistingActual === 17000000, `dapat ${apr.monthActual}/${apr.monthNewActual}/${apr.monthExistingActual}`);

  const may = computeTujuhJurus({ ...base, period: "2026-05", today: "2026-05-01" });
  check("sisa hutang Mei Rp7.000.000 (kelebihan April membayar hutang)", may.target.hutangTotal === 7000000, `dapat ${may.target.hutangTotal}`);
  check("sisa hutang New Rp3.000.000, Eksisting Rp4.000.000", may.target.hutangNew === 3000000 && may.target.hutangExisting === 4000000, `dapat ${may.target.hutangNew}/${may.target.hutangExisting}`);

  const jan = computeTujuhJurus({ ...base, period: "2026-01", today: "2026-01-31" });
  check("hutang Januari Rp0 (reset tiap Januari)", jan.target.hutangTotal === 0 && jan.target.hutangNew === 0, `dapat ${jan.target.hutangTotal}`);

  console.log("2) Tahun berjalan — tahunan otomatis, kumulatif, sisa, ritme");
  check("target tahunan = jumlah 12 bulan (5 × 25jt = 125jt)", apr.target.yearTarget === 125000000 && apr.target.yearTargetNew === 50000000 && apr.target.yearTargetExisting === 75000000, `dapat ${apr.target.yearTarget}/${apr.target.yearTargetNew}/${apr.target.yearTargetExisting}`);
  check("kumulatif s.d. April: target 100jt, realisasi 93jt, 93%", apr.target.cumulativeTarget === 100000000 && apr.target.cumulativeActual === 93000000 && apr.target.cumulativePct === 93, `dapat ${apr.target.cumulativeTarget}/${apr.target.cumulativeActual}/${apr.target.cumulativePct}`);
  check("sisa target 32jt, sisa 8 bulan, rata-rata 4jt/bulan", apr.target.sisaTarget === 32000000 && apr.target.sisaBulan === 8 && apr.target.sisaBebanRataRata === 4000000, `dapat ${apr.target.sisaTarget}/${apr.target.sisaBulan}/${apr.target.sisaBebanRataRata}`);
  check("tabel 12 bulan lengkap", apr.target.months.length === 12 && apr.target.months[3].period === "2026-04" && apr.target.months[3].hutangTotal === 12000000);
  check("ritme April hari ke-15/30: pro-rata 12,5jt, ritme 240%", apr.target.ritme?.hariBerjalan === 15 && apr.target.ritme?.hariDalamBulan === 30 && apr.target.ritme?.targetProRata === 12500000 && apr.target.ritme?.pctRitme === 240, JSON.stringify(apr.target.ritme));
  const aprPast = computeTujuhJurus({ ...base, period: "2026-04", today: "2026-06-01" });
  check("ritme hanya untuk bulan berjalan (bulan lalu = null)", aprPast.target.ritme === null);

  console.log("3) Tanggal faktur menentukan bulan");
  const invDate = computeTujuhJurus({
    ...empty,
    customers: [cust("C1")],
    salesOrders: [so("SO-A", "C1", 10000000), so("SO-B", "C1", 20000000)],
    // SO-A terkirim Desember, faktur terbit Januari → masuk Januari.
    // SO-B terkirim Desember, belum difakturkan → tidak dihitung.
    receivables: [inv("INV-A", "C1", "SO-A", 10000000, "2027-01-03")],
    targets: [tgt("2026-12", 5000000, 5000000), tgt("2027-01", 5000000, 5000000)],
    period: "2026-12",
    today: "2026-12-31",
  });
  check("Desember Rp0 (faktur belum terbit di Desember)", invDate.monthActual === 0, `dapat ${invDate.monthActual}`);
  const invJan = computeTujuhJurus({
    ...empty,
    customers: [cust("C1")],
    salesOrders: [so("SO-A", "C1", 10000000), so("SO-B", "C1", 20000000)],
    receivables: [inv("INV-A", "C1", "SO-A", 10000000, "2027-01-03")],
    targets: [tgt("2027-01", 5000000, 5000000)],
    period: "2027-01",
    today: "2027-01-31",
  });
  check("Januari Rp10.000.000 New (faktur pertama C1)", invJan.monthActual === 10000000 && invJan.monthNewActual === 10000000, `dapat ${invJan.monthActual}/${invJan.monthNewActual}`);

  console.log("4) Retur mengurangi bulan retur terjadi");
  const returns: SalesReturnRow[] = [
    { id: "RTJ-1", customerId: "E1", salesOrderId: "SO-E1", invoiceId: "INV-E1", refundTotal: 3000000, status: "selesai", createdAt: "2026-04-20" },
    { id: "RTJ-2", customerId: "E1", salesOrderId: "SO-E2", invoiceId: "INV-E2", refundTotal: 9000000, status: "menunggu", createdAt: "2026-04-21" },
  ];
  const withRetur = computeTujuhJurus({ ...base, salesReturns: returns, period: "2026-04", today: "2026-04-30" });
  check("realisasi April 27jt (30 − retur selesai 3; retur menunggu diabaikan)", withRetur.monthActual === 27000000 && withRetur.monthExistingActual === 14000000, `dapat ${withRetur.monthActual}/${withRetur.monthExistingActual}`);
  const mayRetur = computeTujuhJurus({ ...base, salesReturns: returns, period: "2026-05", today: "2026-05-01" });
  check("hutang Mei naik jadi 10jt karena retur April", mayRetur.target.hutangTotal === 10000000, `dapat ${mayRetur.target.hutangTotal}`);

  console.log("5) Tutup bulan — database asli, periode uji 2020-01");
  if (!db) throw new Error("DATABASE_URL belum diisi di .env.local");
  const PERIOD = "2020-01";
  await db.delete(schema.periodClosings).where(eq(schema.periodClosings.period, PERIOD));
  try {
    const denied = await closePeriod({ period: PERIOD, actor: "Uji", role: "Marketing & Sales" });
    check("Marketing & Sales ditolak menutup bulan", denied.ok === false, denied.message);
    const denied2 = await closePeriod({ period: PERIOD, actor: "Uji", role: "Direktur" });
    check("Direktur ditolak menutup bulan (hanya Owner/Finance)", denied2.ok === false, denied2.message);
    const closed = await closePeriod({ period: PERIOD, actor: "Uji Finance", role: "Finance & Akuntansi", finalNote: "uji" });
    check("Finance boleh menutup bulan", closed.ok === true, closed.message);
    check("periode terkunci terbaca", (await isPeriodLocked(PERIOD)) === true);
    const lockErr = await lockedPeriodError("2020-01-15");
    check("transaksi bertanggal bulan terkunci ditolak dengan pesan jelas", lockErr !== null && lockErr.includes("Januari 2020"), String(lockErr));
    check("tanggal bulan lain tidak ditolak", (await lockedPeriodError("2020-02-15")) === null);
    const journal = await postJournal({
      id: "JE-UJI-TUTUP",
      date: "2020-01-15",
      sourceType: "manual",
      sourceId: "",
      description: "Jurnal uji tutup buku — harus ditolak",
      lines: [
        { accountCode: "1101", debit: 1000 },
        { accountCode: "4101", kredit: 1000 },
      ],
    });
    check("jurnal manual bertanggal bulan terkunci ditolak server", journal.ok === false && (journal.error ?? "").includes("terkunci"), journal.error ?? "");
    const again = await closePeriod({ period: PERIOD, actor: "Uji", role: "Owner" });
    check("menutup bulan yang sudah terkunci ditolak", again.ok === false, again.message);
    const reopenDenied = await reopenPeriod({ period: PERIOD, actor: "Uji Finance", role: "Finance & Akuntansi", reason: "salah input" });
    check("Finance ditolak membuka kembali (hanya Owner)", reopenDenied.ok === false, reopenDenied.message);
    const reopenNoReason = await reopenPeriod({ period: PERIOD, actor: "Uji Owner", role: "Owner", reason: "  " });
    check("buka kembali tanpa alasan ditolak", reopenNoReason.ok === false, reopenNoReason.message);
    const reopened = await reopenPeriod({ period: PERIOD, actor: "Uji Owner", role: "Owner", reason: "uji tutup buku" });
    check("Owner + alasan boleh membuka kembali", reopened.ok === true, reopened.message);
    check("periode terbuka lagi", (await isPeriodLocked(PERIOD)) === false);
    const audit = await db.select().from(schema.auditLogs);
    const notes = audit.filter((a) => a.action.includes(PERIOD)).map((a) => a.action);
    check("audit log mencatat tutup + buka kembali", notes.some((a) => a.includes("ditutup")) && notes.some((a) => a.includes("dibuka kembali")), notes.join(" | "));
  } finally {
    await db.delete(schema.periodClosings).where(eq(schema.periodClosings.period, PERIOD));
    const left = await db.select().from(schema.periodClosings).where(eq(schema.periodClosings.period, PERIOD));
    check("cleanup: tidak ada periode uji tersisa", left.length === 0);
  }

  console.log(`\nHasil: ${passed} lolos, ${failed} gagal.`);
  if (failed > 0) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
