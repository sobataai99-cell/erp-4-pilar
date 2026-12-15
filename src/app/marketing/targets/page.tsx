import { connection } from "next/server";
import Link from "next/link";
import {
  loadTargets,
  loadLeads,
  loadCustomers,
  loadSalesOrders,
  loadPosSales,
  loadQuotations,
  loadCampaigns,
  loadReceivables,
  loadSalesReturns,
  dateInJakarta,
  rp,
} from "@/lib/data";
import { getMemberData } from "@/app/actions-member";
import { computeTujuhJurus } from "@/lib/tujuh-jurus";
import { canManage } from "@/lib/rbac";
import { MONTHS_ID, yearPeriods } from "@/lib/periods";
import { Card, CardHeader, PageHeader, TableWrap, Th, Td, Empty } from "@/components/ui";
import YearTargetForm, { type YearTargetRow } from "./YearTargetForm";

export default async function TargetsPage({
  searchParams,
}: {
  searchParams: Promise<{ tahun?: string }>;
}) {
  await connection();
  const sp = await searchParams;
  const today = dateInJakarta(new Date());
  const yearParam = Number(sp.tahun);
  const year = Number.isInteger(yearParam) && yearParam >= 2000 && yearParam <= 2100 ? yearParam : Number(today.slice(0, 4));

  const [targets, leads, customers, salesOrders, posSales, quotations, campaigns, memberData, receivables, salesReturns, canEdit] =
    await Promise.all([
      loadTargets(),
      loadLeads(),
      loadCustomers(),
      loadSalesOrders(),
      loadPosSales(),
      loadQuotations(),
      loadCampaigns(),
      getMemberData(),
      loadReceivables(),
      loadSalesReturns(),
      canManage("Target & Laporan Penjualan"),
    ]);

  // Realisasi per bulan dari hitungan yang sama dengan Distribusi Target
  // Omzet (tanggal faktur + struk POS − retur selesai).
  const d = computeTujuhJurus({
    leads,
    customers,
    salesOrders,
    posSales,
    quotations,
    campaigns,
    targets,
    members: memberData.members,
    vouchers: memberData.vouchers,
    receivables,
    salesReturns,
    period: `${year}-12`,
    today,
  });
  const months = d.target.months;

  const gridRows: YearTargetRow[] = yearPeriods(year).map((period) => {
    const rows = targets.filter((t) => t.period === period);
    return {
      period,
      targetNew: rows.reduce((s, t) => s + t.targetNew, 0),
      targetExisting: rows.reduce((s, t) => s + t.targetExisting, 0),
      target: rows.reduce((s, t) => s + t.target, 0),
    };
  });

  return (
    <div>
      <PageHeader
        title="Target & Laporan Penjualan"
        sub="Target omzet disusun per bulan (New + Eksisting, diisi manual); target tahunan otomatis jumlahnya. Realisasi dihitung dari tanggal faktur terbit dan struk POS, dikurangi retur selesai."
      />
      {canEdit ? (
        <YearTargetForm key={year} year={year} rows={gridRows} />
      ) : (
        <div className="mb-4 flex items-center gap-2 text-sm font-semibold">
          <Link href={`/marketing/targets?tahun=${year - 1}`} className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-slate-700 hover:bg-slate-50">
            ← {year - 1}
          </Link>
          <span className="rounded-lg bg-blue-900 px-2.5 py-1 text-white">{year}</span>
          <Link href={`/marketing/targets?tahun=${year + 1}`} className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-slate-700 hover:bg-slate-50">
            {year + 1} →
          </Link>
          <span className="text-xs font-normal text-slate-500">Role Anda hanya melihat target.</span>
        </div>
      )}
      <Card>
        <CardHeader
          title={`Target vs realisasi ${year}`}
          sub={`Tahunan ${rp(d.target.yearTarget)} (New ${rp(d.target.yearTargetNew)} + Eksisting ${rp(d.target.yearTargetExisting)}) · realisasi ${rp(d.target.yearActual)}${d.target.yearPct === null ? "" : ` (${d.target.yearPct}%)`}`}
        />
        <TableWrap>
          <table className="w-full min-w-[820px] border-collapse">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/60">
                <Th>Bulan</Th>
                <Th>Target</Th>
                <Th>Target New</Th>
                <Th>Target Eksisting</Th>
                <Th>Realisasi</Th>
                <Th>Pencapaian</Th>
              </tr>
            </thead>
            <tbody>
              {months.map((m, i) => {
                const pct = m.pct ?? 0;
                return (
                  <tr key={m.period} className="border-b border-slate-100 last:border-0">
                    <Td className="text-sm font-semibold">
                      {MONTHS_ID[i]} {year}
                    </Td>
                    <Td className="font-mono text-sm">{m.target > 0 ? rp(m.target) : "—"}</Td>
                    <Td className="font-mono text-sm">{m.splitFilled ? rp(m.targetNew) : "Belum dipecah"}</Td>
                    <Td className="font-mono text-sm">{m.splitFilled ? rp(m.targetExisting) : "Belum dipecah"}</Td>
                    <Td className="font-mono text-sm">{rp(m.actual)}</Td>
                    <Td>
                      {m.pct === null ? (
                        <span className="text-xs text-slate-500">tanpa target</span>
                      ) : (
                        <div className="flex items-center gap-2">
                          <div className="h-2 w-24 overflow-hidden rounded-full bg-slate-100">
                            <div
                              className={`h-full rounded-full ${pct >= 100 ? "bg-emerald-500" : pct >= 50 ? "bg-amber-500" : "bg-slate-400"}`}
                              style={{ width: `${Math.min(100, pct)}%` }}
                            />
                          </div>
                          <span className="text-xs font-semibold text-slate-700">{pct}%</span>
                        </div>
                      )}
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {targets.length === 0 && <Empty text="Belum ada target penjualan." />}
        </TableWrap>
      </Card>
      <p className="mt-4 text-xs leading-relaxed text-slate-500">
        Kekurangan bulan lalu tercatat sebagai hutang target di{" "}
        <Link href="/marketing/tujuh-jurus" className="font-semibold text-blue-800 hover:underline">
          Distribusi Target Omzet
        </Link>
        . Bulan yang sudah ditutup di Finansial → Tutup Buku tidak menerima transaksi bertanggal bulan itu lagi.
      </p>
    </div>
  );
}
