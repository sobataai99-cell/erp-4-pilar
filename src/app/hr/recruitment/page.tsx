import { connection } from "next/server";
import { loadOpenings } from "@/lib/data";
import { hasDb } from "@/db";
import { canManage } from "@/lib/rbac";
import { createJobOpening } from "@/app/actions";
import { Card, CardHeader, PageHeader, TableWrap, Th, Td, StatusBadge, Empty, Field, inputCls, SubmitButton, NoDbNote } from "@/components/ui";

export default async function RecruitmentPage() {
  await connection();
  const [jobs, canEdit] = await Promise.all([loadOpenings(), canManage("Rekrutmen & Onboarding")]);
  return (
    <div>
      <PageHeader title="Rekrutmen & Onboarding" sub="Lowongan yang sedang dibuka dan jumlah pelamarnya. Kandidat yang diterima masuk ke Data Karyawan." />
      {!hasDb && <NoDbNote />}
      <Card>
        <CardHeader title="Lowongan" sub={`${jobs.length} lowongan tercatat.`} />
        <TableWrap>
          <table className="w-full min-w-[560px] border-collapse">
            <thead>
              <tr className="border-b border-stone-100 bg-stone-50/60">
                <Th>ID</Th><Th>Posisi</Th><Th>Departemen</Th><Th>Pelamar</Th><Th>Status</Th>
              </tr>
            </thead>
            <tbody>
              {jobs.map((j) => (
                <tr key={j.id} className="border-b border-stone-100 last:border-0">
                  <Td className="font-mono text-xs">{j.id}</Td>
                  <Td className="font-semibold text-stone-900">{j.title}</Td>
                  <Td>{j.department}</Td>
                  <Td className="font-mono">{j.applicantsCount}</Td>
                  <Td><StatusBadge status={j.status} /></Td>
                </tr>
              ))}
            </tbody>
          </table>
          {jobs.length === 0 && <Empty text="Belum ada lowongan." />}
        </TableWrap>
      </Card>
      {canEdit && (
        <Card className="mt-4">
          <CardHeader title="Buka lowongan baru" sub="Lowongan baru langsung berstatus “buka”." />
          <form action={createJobOpening} className="grid gap-4 p-5 sm:grid-cols-2">
            <Field label="Posisi"><input name="title" required className={inputCls} placeholder="Mis. Operator Produksi" /></Field>
            <Field label="Departemen"><input name="department" className={inputCls} placeholder="Produksi / Marketing / Finance / HR" /></Field>
            <div className="sm:col-span-2"><SubmitButton label="Buka lowongan" /></div>
          </form>
        </Card>
      )}
      <p className="mt-4 text-xs leading-relaxed text-stone-500">
        Untuk proses screening pelamar yang lengkap (form lamaran, tes WA, wawancara), gunakan web app khusus SuperTim — modul ini mencatat lowongannya saja.
      </p>
    </div>
  );
}
