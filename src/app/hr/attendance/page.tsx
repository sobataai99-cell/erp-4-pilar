import { connection } from "next/server";
import { loadAttendance, loadLeave, loadEmployees } from "@/lib/data";
import { hasDb } from "@/db";
import { canManage } from "@/lib/rbac";
import { recordAttendance, createLeaveRequest, setLeaveStatus } from "@/app/actions";
import { Card, CardHeader, PageHeader, TableWrap, Th, Td, StatusBadge, Empty, Field, inputCls, SubmitButton, NoDbNote, RowButton } from "@/components/ui";

async function approveLeave(formData: FormData) {
  "use server";
  await setLeaveStatus(Number(formData.get("leaveId")), String(formData.get("status")));
}

export default async function AttendancePage() {
  await connection();
  const [attendance, leave, employees, canEdit] = await Promise.all([
    loadAttendance(),
    loadLeave(),
    loadEmployees(),
    canManage("Absensi, Shift & Cuti"),
  ]);
  const sorted = [...attendance].sort((a, b) => b.date.localeCompare(a.date));
  const pending = leave.filter((l) => l.status === "menunggu");
  return (
    <div>
      <PageHeader title="Absensi, Shift & Cuti" sub="Kehadiran harian dan pengajuan cuti. Cuti yang disetujui otomatis mengurangi sisa cuti karyawan." />
      {!hasDb && <NoDbNote />}
      <div className="grid gap-3 lg:grid-cols-2">
        <Card>
          <CardHeader title="Absensi terakhir" sub={`${attendance.length} catatan kehadiran.`} />
          <TableWrap>
            <table className="w-full min-w-[420px] border-collapse">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/60">
                  <Th>Tanggal</Th><Th>Karyawan</Th><Th>Status</Th>
                </tr>
              </thead>
              <tbody>
                {sorted.slice(0, 12).map((a) => (
                  <tr key={a.id} className="border-b border-slate-100 last:border-0">
                    <Td className="font-mono text-xs">{a.date}</Td>
                    <Td className="font-semibold text-slate-900">{employees.find((e) => e.id === a.employeeId)?.name ?? a.employeeId}</Td>
                    <Td><StatusBadge status={a.status} /></Td>
                  </tr>
                ))}
              </tbody>
            </table>
            {attendance.length === 0 && <Empty text="Belum ada catatan absensi." />}
          </TableWrap>
        </Card>
        <div className="space-y-4">
          {canEdit && (
            <Card>
              <CardHeader title="Catat absensi" sub="Satu baris per karyawan per hari." />
              <form action={recordAttendance} className="grid gap-3 p-3 sm:grid-cols-2">
                <Field label="Karyawan">
                  <select name="employeeId" required className={inputCls}>
                    {employees.map((e) => (
                      <option key={e.id} value={e.id}>{e.name}</option>
                    ))}
                  </select>
                </Field>
                <Field label="Tanggal"><input name="date" type="date" className={inputCls} /></Field>
                <Field label="Status">
                  <select name="status" className={inputCls}>
                    <option value="hadir">Hadir</option>
                    <option value="terlambat">Terlambat</option>
                    <option value="izin">Izin</option>
                    <option value="sakit">Sakit</option>
                    <option value="cuti">Cuti</option>
                  </select>
                </Field>
                <Field label="Catatan"><input name="note" className={inputCls} placeholder="Mis. Datang 08.15" /></Field>
                <div className="sm:col-span-2"><SubmitButton label="Simpan absensi" /></div>
              </form>
            </Card>
          )}
          <Card>
            <CardHeader title="Pengajuan cuti" sub={`${pending.length} menunggu persetujuan.`} />
            <ul className="space-y-3 px-3 py-2.5 text-sm">
              {leave.map((l) => (
                <li key={l.id} className="flex items-start justify-between gap-3 rounded-xl border border-slate-100 p-3">
                  <div>
                    <p className="font-semibold text-slate-900">{employees.find((e) => e.id === l.employeeId)?.name ?? l.employeeId}</p>
                    <p className="text-xs text-slate-500">{l.startDate} s/d {l.endDate} · {l.days} hari · {l.reason}</p>
                    <p className="mt-1"><StatusBadge status={l.status} /></p>
                  </div>
                  {canEdit && l.status === "menunggu" && (
                    <div className="flex gap-2">
                      <form action={approveLeave}>
                        <input type="hidden" name="leaveId" value={l.id} />
                        <input type="hidden" name="status" value="disetujui" />
                        <RowButton label="Setujui" tone="primary" />
                      </form>
                      <form action={approveLeave}>
                        <input type="hidden" name="leaveId" value={l.id} />
                        <input type="hidden" name="status" value="ditolak" />
                        <RowButton label="Tolak" tone="danger" />
                      </form>
                    </div>
                  )}
                </li>
              ))}
              {leave.length === 0 && <li className="py-3 text-center text-xs text-slate-400">Belum ada pengajuan cuti.</li>}
            </ul>
            {canEdit && (
              <form action={createLeaveRequest} className="grid gap-3 border-t border-slate-100 p-3 sm:grid-cols-2">
                <Field label="Karyawan">
                  <select name="employeeId" required className={inputCls}>
                    {employees.map((e) => (
                      <option key={e.id} value={e.id}>{e.name} — sisa {e.leaveBalance} hari</option>
                    ))}
                  </select>
                </Field>
                <Field label="Alasan"><input name="reason" className={inputCls} placeholder="Mis. Liburan keluarga" /></Field>
                <Field label="Mulai"><input name="startDate" type="date" required className={inputCls} /></Field>
                <Field label="Selesai"><input name="endDate" type="date" required className={inputCls} /></Field>
                <div className="sm:col-span-2"><SubmitButton label="Ajukan cuti" /></div>
              </form>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
