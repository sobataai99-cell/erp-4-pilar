import { connection } from "next/server";
import { loadTrainings, loadEmployees } from "@/lib/data";
import { hasDb } from "@/db";
import { canManage } from "@/lib/rbac";
import { createTraining } from "@/app/actions";
import { Card, CardHeader, PageHeader, TableWrap, Th, Td, StatusBadge, Money, Empty, Field, inputCls, SubmitButton, NoDbNote } from "@/components/ui";

export default async function TrainingPage() {
  await connection();
  const [trainings, employees, canEdit] = await Promise.all([
    loadTrainings(),
    loadEmployees(),
    canManage("Training & Pengembangan"),
  ]);
  return (
    <div>
      <PageHeader title="Training & Pengembangan" sub="Pelatihan karyawan: siapa, pelatihan apa, kapan, dan biayanya. Biaya pelatihan masuk ke beban perusahaan." />
      {!hasDb && <NoDbNote />}
      <Card>
        <CardHeader title="Semua pelatihan" sub={`${trainings.length} pelatihan tercatat.`} />
        <TableWrap>
          <table className="w-full min-w-[600px] border-collapse">
            <thead>
              <tr className="border-b border-stone-100 bg-stone-50/60">
                <Th>Karyawan</Th><Th>Pelatihan</Th><Th>Tanggal</Th><Th>Biaya</Th><Th>Status</Th>
              </tr>
            </thead>
            <tbody>
              {trainings.map((t) => (
                <tr key={`${t.employeeId}-${t.title}-${t.date}`} className="border-b border-stone-100 last:border-0">
                  <Td className="font-semibold text-stone-900">{employees.find((e) => e.id === t.employeeId)?.name ?? t.employeeId}</Td>
                  <Td>{t.title}</Td>
                  <Td className="text-xs">{t.date}</Td>
                  <Td><Money value={t.cost} /></Td>
                  <Td><StatusBadge status={t.status} /></Td>
                </tr>
              ))}
            </tbody>
          </table>
          {trainings.length === 0 && <Empty text="Belum ada pelatihan." />}
        </TableWrap>
      </Card>
      {canEdit && (
        <Card className="mt-4">
          <CardHeader title="Jadwalkan pelatihan" sub="Pelatihan baru berstatus “rencana”." />
          <form action={createTraining} className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Karyawan">
              <select name="employeeId" required className={inputCls}>
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>{e.name}</option>
                ))}
              </select>
            </Field>
            <Field label="Judul pelatihan"><input name="title" required className={inputCls} placeholder="Mis. Pelatihan Finishing Kayu" /></Field>
            <Field label="Tanggal"><input name="date" type="date" className={inputCls} /></Field>
            <Field label="Biaya (Rp)"><input name="cost" type="number" min="0" className={inputCls} placeholder="0" /></Field>
            <div className="sm:col-span-2 lg:col-span-4"><SubmitButton label="Simpan pelatihan" /></div>
          </form>
        </Card>
      )}
    </div>
  );
}
