import { connection } from "next/server";
import { loadEmployees } from "@/lib/data";
import { hasDb } from "@/db";
import { canManage } from "@/lib/rbac";
import { createEmployee } from "@/app/actions";
import { Card, CardHeader, PageHeader, TableWrap, Th, Td, StatusBadge, Money, Empty, Field, inputCls, SubmitButton, NoDbNote } from "@/components/ui";

export default async function EmployeesPage() {
  await connection();
  const [employees, canEdit] = await Promise.all([
    loadEmployees(),
    canManage("Data Karyawan & Struktur Organisasi"),
  ]);
  return (
    <div>
      <PageHeader title="Data Karyawan & Struktur Organisasi" sub="Data master karyawan: jabatan, departemen, role sistem, tanggal masuk, gaji pokok, dan sisa cuti." />
      {!hasDb && <NoDbNote />}
      <Card>
        <CardHeader title="Semua karyawan" sub={`${employees.length} karyawan tercatat.`} />
        <TableWrap>
          <table className="w-full min-w-[760px] border-collapse">
            <thead>
              <tr className="border-b border-stone-100 bg-stone-50/60">
                <Th>ID</Th><Th>Nama</Th><Th>Jabatan</Th><Th>Departemen</Th><Th>Role sistem</Th><Th>Gaji pokok</Th><Th>Sisa cuti</Th><Th>Status</Th>
              </tr>
            </thead>
            <tbody>
              {employees.map((e) => (
                <tr key={e.id} className="border-b border-stone-100 last:border-0">
                  <Td className="font-mono text-xs">{e.id}<br /><span className="text-stone-400">masuk {e.joinDate}</span></Td>
                  <Td className="font-semibold text-stone-900">{e.name}<br /><span className="font-normal text-xs text-stone-500">{e.phone}</span></Td>
                  <Td>{e.position}</Td>
                  <Td>{e.department}</Td>
                  <Td className="text-xs">{e.roleName}</Td>
                  <Td><Money value={e.salary} /></Td>
                  <Td className="font-mono">{e.leaveBalance} hari</Td>
                  <Td><StatusBadge status={e.status} /></Td>
                </tr>
              ))}
            </tbody>
          </table>
          {employees.length === 0 && <Empty text="Belum ada karyawan." />}
        </TableWrap>
      </Card>
      {canEdit && (
        <Card className="mt-4">
          <CardHeader title="Tambah karyawan" sub="Karyawan baru mendapat jatah cuti 12 hari per tahun." />
          <form action={createEmployee} className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Nama lengkap"><input name="name" required className={inputCls} placeholder="Nama karyawan" /></Field>
            <Field label="Jabatan"><input name="position" required className={inputCls} placeholder="Mis. Operator Produksi" /></Field>
            <Field label="Departemen"><input name="department" className={inputCls} placeholder="Produksi / Marketing / Finance / HR" /></Field>
            <Field label="Role sistem">
              <select name="roleName" className={inputCls}>
                {["Owner", "Direktur", "Manajer Produksi", "Manajer Marketing", "Finance / Akuntan", "HRD", "Staff Gudang", "Staff / Umum"].map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
            </Field>
            <Field label="Tanggal masuk"><input name="joinDate" type="date" className={inputCls} /></Field>
            <Field label="Gaji pokok (Rp)"><input name="salary" type="number" min="0" className={inputCls} placeholder="0" /></Field>
            <Field label="Telepon"><input name="phone" className={inputCls} placeholder="08xxxxxxxxxx" /></Field>
            <Field label="Email"><input name="email" type="email" className={inputCls} placeholder="email@contoh.id" /></Field>
            <div className="sm:col-span-2 lg:col-span-3"><SubmitButton label="Simpan karyawan" /></div>
          </form>
        </Card>
      )}
    </div>
  );
}
