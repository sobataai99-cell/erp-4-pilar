import { connection } from "next/server";
import { loadKpi, loadEmployees } from "@/lib/data";
import { Card, CardHeader, PageHeader, TableWrap, Th, Td, Empty } from "@/components/ui";

export default async function KpiPage() {
  await connection();
  const [scores, employees] = await Promise.all([loadKpi(), loadEmployees()]);
  return (
    <div>
      <PageHeader title="KPI & Penilaian Kinerja" sub="Skor kinerja karyawan per periode. Skor 0–100: ≥85 Sangat Baik, 70–84 Baik, 50–69 Cukup, di bawah 50 Perlu pembinaan." />
      <Card>
        <CardHeader title="Skor KPI" sub={`${scores.length} penilaian tercatat.`} />
        <TableWrap>
          <table className="w-full min-w-[560px] border-collapse">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/60">
                <Th>Karyawan</Th><Th>Periode</Th><Th>Skor</Th><Th>Predikat</Th>
              </tr>
            </thead>
            <tbody>
              {scores.map((k) => {
                const predikat = k.score >= 85 ? "Sangat Baik" : k.score >= 70 ? "Baik" : k.score >= 50 ? "Cukup" : "Perlu Pembinaan";
                const tone = k.score >= 85 ? "text-emerald-700" : k.score >= 70 ? "text-slate-900" : k.score >= 50 ? "text-amber-700" : "text-rose-700";
                return (
                  <tr key={`${k.employeeId}-${k.period}-${k.indicator}`} className="border-b border-slate-100 last:border-0">
                    <Td className="font-semibold text-slate-900">{employees.find((e) => e.id === k.employeeId)?.name ?? k.employeeId}</Td>
                    <Td className="font-mono text-sm">{k.period}</Td>
                    <Td className={`font-mono text-base font-bold ${tone}`}>{k.score}</Td>
                    <Td className={tone}>{predikat}</Td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {scores.length === 0 && <Empty text="Belum ada penilaian KPI." />}
        </TableWrap>
      </Card>
    </div>
  );
}
