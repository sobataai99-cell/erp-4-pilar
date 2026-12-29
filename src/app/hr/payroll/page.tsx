import { connection } from "next/server";
import { loadPayrollRuns, loadPayrollLines, loadEmployees } from "@/lib/data";
import { hasDb } from "@/db";
import { canManage } from "@/lib/rbac";
import { createPayrollRun, setPayrollStatus, payPayrollRun } from "@/app/actions";
import { Card, CardHeader, PageHeader, TableWrap, Th, Td, StatusBadge, Money, Empty, Field, inputCls, SubmitButton, NoDbNote, RowButton } from "@/components/ui";
import { ReversalButton } from "@/components/ReversalButton";

async function setStatus(formData: FormData) {
  "use server";
  await setPayrollStatus(String(formData.get("runId")), String(formData.get("status")));
}

async function pay(formData: FormData) {
  "use server";
  await payPayrollRun(String(formData.get("runId")));
}

export default async function PayrollPage() {
  await connection();
  const [runs, lines, employees, canEdit] = await Promise.all([
    loadPayrollRuns(),
    loadPayrollLines(),
    loadEmployees(),
    canManage("Payroll & Kompensasi"),
  ]);
  return (
    <div>
      <PageHeader title="Payroll & Kompensasi" sub="Gaji bulanan: dihitung dari gaji pokok, dipotong BPJS 4% dan PPh 21 5%. Saat dibayar, jurnal gaji terbentuk otomatis (Dr Beban gaji / Cr Kas + Cr PPh 21 + Cr BPJS)." />
      {!hasDb && <NoDbNote />}
      <Card>
        <CardHeader title="Periode gaji" sub={`${runs.length} periode tercatat.`} />
        <TableWrap>
          <table className="w-full min-w-[640px] border-collapse">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/60">
                <Th>ID</Th><Th>Periode</Th><Th>Bruto</Th><Th>Netto dibayar</Th><Th>Status</Th>
                {canEdit && <Th>Aksi</Th>}
              </tr>
            </thead>
            <tbody>
              {runs.map((r) => (
                <tr key={r.id} className="border-b border-slate-100 last:border-0">
                  <Td className="font-mono text-xs">{r.id}</Td>
                  <Td className="font-mono text-sm">{r.period}</Td>
                  <Td><Money value={r.totalGross} /></Td>
                  <Td><Money value={r.totalNet} /></Td>
                  <Td><StatusBadge status={r.status} /></Td>
                  {canEdit && (
                    <Td>
                      <div className="flex gap-2">
                        {r.status === "draft" && (
                          <form action={setStatus}>
                            <input type="hidden" name="runId" value={r.id} />
                            <input type="hidden" name="status" value="disetujui" />
                            <RowButton label="Setujui" />
                          </form>
                        )}
                        {r.status === "disetujui" && (
                          <form action={pay}>
                            <input type="hidden" name="runId" value={r.id} />
                            <RowButton label="Bayar gaji" tone="primary" />
                          </form>
                        )}
                        {r.status === "dibayar" && (
                          <ReversalButton kind="batal_payroll" refId={r.id} label="Batalkan pembayaran" title={`Batal pembayaran payroll ${r.id}`} />
                        )}
                      </div>
                    </Td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          {runs.length === 0 && <Empty text="Belum ada periode gaji." />}
        </TableWrap>
      </Card>

      {runs.length > 0 && (
        <Card className="mt-3">
          <CardHeader title={`Rincian gaji — ${runs[0].period}`} sub="Periode terakhir. BPJS 4%, PPh 21 5% dari gaji pokok." />
          <TableWrap>
            <table className="w-full min-w-[560px] border-collapse">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/60">
                  <Th>Karyawan</Th><Th>Bruto</Th><Th>BPJS (4%)</Th><Th>PPh 21 (5%)</Th><Th>Netto</Th>
                </tr>
              </thead>
              <tbody>
                {lines.filter((l) => l.runId === runs[0].id).map((l) => (
                  <tr key={`${l.runId}-${l.employeeId}`} className="border-b border-slate-100 last:border-0">
                    <Td className="font-semibold text-slate-900">{employees.find((e) => e.id === l.employeeId)?.name ?? l.employeeId}</Td>
                    <Td><Money value={l.gross} /></Td>
                    <Td><Money value={l.bpjs} /></Td>
                    <Td><Money value={l.pph21} /></Td>
                    <Td><Money value={l.net} className="font-bold" /></Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        </Card>
      )}

      {canEdit && (
        <Card className="mt-3">
          <CardHeader title="Buat periode gaji baru" sub="Dihitung otomatis dari semua karyawan aktif. Periode format YYYY-MM." />
          <form action={createPayrollRun} className="flex flex-wrap items-end gap-3 p-3">
            <Field label="Periode"><input name="period" required pattern="[0-9]{4}-[0-9]{2}" className={inputCls} placeholder="2026-12" /></Field>
            <SubmitButton label="Buat payroll" />
          </form>
        </Card>
      )}
    </div>
  );
}
