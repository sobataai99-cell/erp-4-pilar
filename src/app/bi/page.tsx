import { connection } from "next/server";
import {
  loadCampaignChannels, loadEmployees, loadIncomeStreams, loadLeads, loadMarketingActivities,
  loadOtherIncome, loadPosSales, loadProducts, loadReceivables, loadSalesOrders,
  loadSalesReturns, loadStreamTargets, loadTargets, dateInJakarta, rp,
} from "@/lib/data";
import { hasDb } from "@/db";
import { channelReport, realizationLines, residualTotal, streamReport, teamReport } from "@/lib/income-stream";
import { Card, CardHeader, PageHeader, Stat, TableWrap, Th, Td, Money, Empty, NoDbNote } from "@/components/ui";

export default async function BiPage() {
  await connection();
  const period = dateInJakarta(new Date()).slice(0, 7);
  const [leads, channels, activities, streams, streamTargets, products, orders, receivables, posSales, returns, targets, employees, otherIncome] = await Promise.all([
    loadLeads(), loadCampaignChannels(), loadMarketingActivities(), loadIncomeStreams(), loadStreamTargets(),
    loadProducts(), loadSalesOrders(), loadReceivables(), loadPosSales(), loadSalesReturns(), loadTargets(),
    loadEmployees(), loadOtherIncome(),
  ]);
  const companyTarget = targets.find((t) => t.period === period && (t.targetScope ?? "perusahaan") === "perusahaan");
  const lines = realizationLines({ products, salesOrders: orders, receivables, posSales, salesReturns: returns });
  const report = streamReport({ period, streams, streamTargets, lines, companyTarget });
  const teams = teamReport({ period, lines, employees, targets });
  const channelRows = channelReport(period, lines);
  void leads; void channels; void activities; // KPI Marketing vs Sales disembunyikan sementara (2026-12-17), hitungan tetap di marketing-report.
  const actualNew = report.rows.reduce((s, r) => s + r.actualNew, 0);
  const actualEks = report.rows.reduce((s, r) => s + r.actualExisting, 0);
  const actualRetail = report.rows.reduce((s, r) => s + r.actualRetail, 0);
  return (
    <div>
      <PageHeader title="Business Intelligence" sub={`Ringkasan lintas menu periode ${period} dari data yang sama.`} />
      {!hasDb && <NoDbNote />}
      <div className="mb-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Omzet New" value={rp(actualNew)} sub={`target ${rp(companyTarget?.targetNew ?? 0)}`} />
        <Stat label="Omzet Eksisting" value={rp(actualEks)} sub={`target ${rp(companyTarget?.targetExisting ?? 0)}`} />
        <Stat label="Retail tanpa ID" value={rp(actualRetail)} />
        <Stat label="Residual lain-lain" value={rp(residualTotal(period, otherIncome))} sub="di luar omzet" />
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <Card>
          <CardHeader title="Per Income Stream" />
          <TableWrap>
            <table className="w-full min-w-[440px] border-collapse">
              <thead><tr className="border-b border-slate-100 bg-slate-50/60"><Th>Stream</Th><Th>New</Th><Th>Eksisting</Th><Th>Retail</Th></tr></thead>
              <tbody>
                {report.rows.map((r) => (
                  <tr key={r.streamId} className="border-b border-slate-100 last:border-0">
                    <Td className="font-semibold text-slate-900">{r.name}</Td>
                    <Td><Money value={r.actualNew} /></Td><Td><Money value={r.actualExisting} /></Td><Td><Money value={r.actualRetail} /></Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        </Card>
        <Card>
          <CardHeader title="Per Channel" />
          <TableWrap>
            <table className="w-full min-w-[440px] border-collapse">
              <thead><tr className="border-b border-slate-100 bg-slate-50/60"><Th>Channel</Th><Th>New</Th><Th>Eksisting</Th><Th>Total</Th></tr></thead>
              <tbody>
                {channelRows.map((c) => (
                  <tr key={c.channel} className="border-b border-slate-100 last:border-0">
                    <Td className="font-semibold text-slate-900">{c.channel}</Td>
                    <Td><Money value={c.new} /></Td><Td><Money value={c.eksisting} /></Td><Td><Money value={c.total} /></Td>
                  </tr>
                ))}
              </tbody>
            </table>
            {channelRows.length === 0 && <Empty text="Belum ada realisasi periode ini." />}
          </TableWrap>
        </Card>
        <Card>
          <CardHeader title="Per Regu Sales" />
          <TableWrap>
            <table className="w-full min-w-[440px] border-collapse">
              <thead><tr className="border-b border-slate-100 bg-slate-50/60"><Th>Regu</Th><Th>New</Th><Th>Eksisting</Th><Th>Retail</Th></tr></thead>
              <tbody>
                {teams.map((t) => (
                  <tr key={t.team} className="border-b border-slate-100 last:border-0">
                    <Td className="font-semibold text-slate-900">{t.label}</Td>
                    <Td><Money value={t.actualNew} /></Td><Td><Money value={t.actualExisting} /></Td><Td><Money value={t.actualRetail} /></Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        </Card>
      </div>
    </div>
  );
}
