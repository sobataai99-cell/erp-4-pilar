import { connection } from "next/server";
import { loadTargets, loadSalesOrders, rp } from "@/lib/data";
import { canManage } from "@/lib/rbac";
import { Card, CardHeader, PageHeader, TableWrap, Th, Td, Empty } from "@/components/ui";
import TargetSplitForm from "./TargetSplitForm";

export default async function TargetsPage() {
  await connection();
  const [targets, sos, canEdit] = await Promise.all([loadTargets(), loadSalesOrders(), canManage("Target & Laporan Penjualan")]);
  const actualByPeriod = new Map<string, number>();
  for (const so of sos) {
    const period = (so.deliveryDate || "").slice(0, 7);
    if (period) actualByPeriod.set(period, (actualByPeriod.get(period) ?? 0) + so.total);
  }
  return (
    <div>
      <PageHeader title="Target & Laporan Penjualan" sub="Target penjualan per periode dibandingkan dengan realisasi sales order di periode yang sama." />
      {canEdit && <TargetSplitForm targets={targets} />}
      <Card>
        <CardHeader title="Target vs realisasi" sub={`${targets.length} target tercatat.`} />
        <TableWrap>
          <table className="w-full min-w-[760px] border-collapse">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/60">
                <Th>Periode</Th><Th>Target</Th><Th>Target New</Th><Th>Target Eksisting</Th><Th>Realisasi (SO)</Th><Th>Pencapaian</Th>
              </tr>
            </thead>
            <tbody>
              {targets.map((t) => {
                const actual = actualByPeriod.get(t.period) ?? 0;
                const pct = t.target > 0 ? Math.round((actual / t.target) * 100) : 0;
                const split = t.targetNew + t.targetExisting > 0;
                return (
                  <tr key={t.id} className="border-b border-slate-100 last:border-0">
                    <Td className="font-mono text-sm">{t.period}</Td>
                    <Td className="font-mono text-sm">{rp(t.target)}</Td>
                    <Td className="font-mono text-sm">{split ? rp(t.targetNew) : "Belum dipecah"}</Td>
                    <Td className="font-mono text-sm">{split ? rp(t.targetExisting) : "Belum dipecah"}</Td>
                    <Td className="font-mono text-sm">{rp(actual)}</Td>
                    <Td>
                      <div className="flex items-center gap-2">
                        <div className="h-2 w-24 overflow-hidden rounded-full bg-slate-100">
                          <div className={`h-full rounded-full ${pct >= 100 ? "bg-emerald-500" : pct >= 50 ? "bg-amber-500" : "bg-slate-400"}`} style={{ width: `${Math.min(100, pct)}%` }} />
                        </div>
                        <span className="text-xs font-semibold text-slate-700">{pct}%</span>
                      </div>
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
        Target dibuat dari data master dan dihitung otomatis dari sales order. Untuk menambah target periode baru, hubungi Owner — target dikelola lewat data master perusahaan.
        Realisasi di sini dihitung dari Sales Order saja; omzet kasir (POS) tampil di Distribusi Target Omzet.
      </p>
    </div>
  );
}
