import { connection } from "next/server";
import { loadEmployees } from "@/lib/data";
import { hasDb } from "@/db";
import { canManage } from "@/lib/rbac";
import { createEmployee, setEmployeeSales } from "@/app/actions";
import { Card, CardHeader, PageHeader, TableWrap, Th, Td, StatusBadge, Money, Empty, Field, inputCls, SubmitButton, NoDbNote } from "@/components/ui";
import { PhoneLink } from "@/components/ContactLinks";

export default async function EmployeesPage() {
  await connection();
  const [employees, canEdit] = await Promise.all([
    loadEmployees(),
    canManage("Data Karyawan & Struktur Organisasi"),
  ]);
  return (
    <div>
      <PageHeader title="Data Karyawan & Struktur Organisasi" sub="Data master karyawan: jabatan, departemen, role sistem, penanda sales, tanggal masuk, gaji pokok, dan sisa cuti. Karyawan bertanda Sales muncul di dropdown Sales lead, sales order, dan POS." />
      {!hasDb && <NoDbNote />}
      {canEdit && (
        <Card className="mb-3">
          <CardHeader title="Tambah karyawan" sub="Karyawan baru mendapat jatah cuti 12 hari per tahun." />
          <form action={createEmployee} className="grid gap-3 p-3 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Nama lengkap"><input name="name" required className={inputCls} placeholder="Nama karyawan" /></Field>
            <Field label="Jabatan"><input name="position" required className={inputCls} placeholder="Mis. Operator Produksi" /></Field>
            <Field label="Departemen"><input name="department" className={inputCls} placeholder="Produksi / Marketing / Finance / HR" /></Field>
            <Field label="Role sistem">
              <select name="roleName" className={inputCls}>
                {["Owner", "Direktur", "Manajer", "Finance & Akuntansi", "HRD", "Marketing & Sales", "Produksi & Gudang", "Staff/Umum"].map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
            </Field>
            <Field label="Tanggal masuk"><input name="joinDate" type="date" className={inputCls} /></Field>
            <Field label="Gaji pokok (Rp)"><input name="salary" type="number" min="0" className={inputCls} placeholder="0" /></Field>
            <Field label="Telepon"><input name="phone" className={inputCls} placeholder="08xxxxxxxxxx" /></Field>
            <Field label="Email"><input name="email" type="email" className={inputCls} placeholder="email@contoh.id" /></Field>
            <label className="flex items-start gap-2 rounded-xl bg-slate-50 p-3 text-sm text-slate-700">
              <input name="isSales" value="1" type="checkbox" className="mt-1 h-4 w-4" />
              <span><strong>Bisa jadi sales</strong><br /><span className="text-xs text-slate-500">Muncul di dropdown Sales lead, sales order, POS, dan target per sales.</span></span>
            </label>
            <div className="sm:col-span-2 lg:col-span-3"><SubmitButton label="Simpan karyawan" /></div>
          </form>
        </Card>
      )}
      <Card>
        <CardHeader title="Semua karyawan" sub={`${employees.length} karyawan tercatat.`} />
        <TableWrap>
          <table className="w-full min-w-[760px] border-collapse">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/60">
                <Th>ID</Th><Th>Nama</Th><Th>Jabatan</Th><Th>Departemen</Th><Th>Role sistem</Th><Th>Sales</Th><Th>Gaji pokok</Th><Th>Sisa cuti</Th><Th>Status</Th>
              </tr>
            </thead>
            <tbody>
              {employees.map((e) => (
                <tr key={e.id} className="border-b border-slate-100 last:border-0">
                  <Td className="font-mono text-xs">{e.id}<br /><span className="text-slate-400">masuk {e.joinDate}</span></Td>
                  <Td className="font-semibold text-slate-900">{e.name}{e.phone ? <span className="mt-0.5 block"><PhoneLink phone={e.phone} /></span> : null}</Td>
                  <Td>{e.position}</Td>
                  <Td>{e.department}</Td>
                  <Td className="text-xs">{e.roleName}</Td>
                  <Td>
                    {e.salesTeam ? <span className="block text-xs text-slate-500">Regu {e.salesTeam === "online" ? "Online" : "Offline"}</span> : null}
                    {e.isSales ? (
                      <span className="inline-flex rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">Sales</span>
                    ) : (
                      <span className="text-xs text-slate-400">Bukan sales</span>
                    )}
                    {canEdit && (
                      <form action={setEmployeeSales.bind(null, e.id, !e.isSales)} className="mt-1">
                        <button type="submit" className="text-xs font-semibold text-[#1d2a8f] hover:underline">
                          {e.isSales ? "Lepas tanda sales" : "Tandai sebagai sales"}
                        </button>
                      </form>
                    )}
                  </Td>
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
    </div>
  );
}
