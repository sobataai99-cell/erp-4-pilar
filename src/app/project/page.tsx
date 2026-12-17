import { connection } from "next/server";
import { loadCustomers, loadEmployees, loadProjects, loadProjectTasks } from "@/lib/data";
import { hasDb } from "@/db";
import { canManage } from "@/lib/rbac";
import { createProject, createProjectTask, updateProjectTask } from "@/app/actions-live";
import { MasterSearch } from "@/components/MasterSearch";
import { Card, CardHeader, PageHeader, Stat, TableWrap, Th, Td, Money, Empty, Field, inputCls, SubmitButton, NoDbNote, RowButton } from "@/components/ui";

export default async function ProjectPage() {
  await connection();
  const [projects, tasks, customers, employees, canEdit] = await Promise.all([
    loadProjects(), loadProjectTasks(), loadCustomers(), loadEmployees(), canManage("Project Management"),
  ]);
  const customerById = new Map(customers.map((c) => [c.id, c]));
  const employeeById = new Map(employees.map((e) => [e.id, e]));
  const progressOf = (projectId: string) => {
    const mine = tasks.filter((t) => t.projectId === projectId);
    return mine.length ? Math.round(mine.reduce((s, t) => s + t.progress, 0) / mine.length) : 0;
  };
  return (
    <div>
      <PageHeader title="Project Management" sub="Proyek customer/internal, tugas, penanggung jawab, dan progres." />
      {!hasDb && <NoDbNote />}
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Stat label="Total proyek" value={String(projects.length)} />
        <Stat label="Berjalan" value={String(projects.filter((p) => p.status === "berjalan").length)} />
        <Stat label="Tugas selesai" value={`${tasks.filter((t) => t.status === "selesai").length}/${tasks.length}`} />
      </div>
      {canEdit && (
        <Card className="mb-4">
          <CardHeader title="Tambah proyek" />
          <form action={createProject} className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Nama proyek *"><input name="name" required className={inputCls} /></Field>
            <Field label="Customer" hint="Ketik sebagian nama/ID untuk mencari.">
              <MasterSearch name="customerId" placeholder="Ketik nama / ID customer…" options={customers.filter((c) => c.id !== "CUST-RETAIL").map((c) => ({ id: c.id, label: c.name, hint: c.phone }))} />
            </Field>
            <Field label="Penanggung jawab">
              <select name="managerEmployeeId" defaultValue="" className={inputCls}>
                <option value="">— belum ditentukan —</option>
                {employees.filter((e) => e.status === "aktif").map((e) => <option key={e.id} value={e.id}>{e.name} ({e.id})</option>)}
              </select>
            </Field>
            <Field label="Anggaran (Rp)"><input name="budget" type="number" min="0" className={inputCls} placeholder="0" /></Field>
            <Field label="Tanggal mulai"><input name="startDate" type="date" className={inputCls} /></Field>
            <Field label="Tanggal selesai"><input name="endDate" type="date" className={inputCls} /></Field>
            <Field label="Catatan"><input name="notes" className={inputCls} /></Field>
            <div className="flex items-end"><SubmitButton label="Simpan proyek" /></div>
          </form>
        </Card>
      )}
      <Card className="mb-4">
        <CardHeader title="Daftar proyek" />
        <TableWrap>
          <table className="w-full min-w-[760px] border-collapse">
            <thead><tr className="border-b border-slate-100 bg-slate-50/60"><Th>Proyek</Th><Th>Customer</Th><Th>Penanggung jawab</Th><Th>Periode</Th><Th>Anggaran</Th><Th>Progres</Th><Th>Status</Th></tr></thead>
            <tbody>
              {projects.map((p) => (
                <tr key={p.id} className="border-b border-slate-100 last:border-0">
                  <Td className="font-semibold text-slate-900">{p.name}<span className="block text-xs font-normal text-slate-400">{p.id}</span></Td>
                  <Td className="text-xs">{p.customerId ? customerById.get(p.customerId)?.name ?? p.customerId : "Internal"}</Td>
                  <Td className="text-xs">{p.managerEmployeeId ? employeeById.get(p.managerEmployeeId)?.name ?? p.managerEmployeeId : "—"}</Td>
                  <Td className="text-xs">{p.startDate} s/d {p.endDate}</Td>
                  <Td><Money value={p.budget} /></Td>
                  <Td>{progressOf(p.id)}%</Td>
                  <Td>{p.status}</Td>
                </tr>
              ))}
            </tbody>
          </table>
          {projects.length === 0 && <Empty text="Belum ada proyek." />}
        </TableWrap>
      </Card>
      {canEdit && projects.length > 0 && (
        <Card className="mb-4">
          <CardHeader title="Tambah tugas" />
          <form action={createProjectTask} className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Proyek *">
              <select name="projectId" required defaultValue="" className={inputCls}>
                <option value="" disabled>Pilih proyek…</option>
                {projects.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.id})</option>)}
              </select>
            </Field>
            <Field label="Tugas *"><input name="title" required className={inputCls} /></Field>
            <Field label="Dikerjakan oleh">
              <select name="assigneeEmployeeId" defaultValue="" className={inputCls}>
                <option value="">— belum ditentukan —</option>
                {employees.filter((e) => e.status === "aktif").map((e) => <option key={e.id} value={e.id}>{e.name} ({e.id})</option>)}
              </select>
            </Field>
            <Field label="Tenggat"><input name="dueDate" type="date" className={inputCls} /></Field>
            <div className="sm:col-span-2 lg:col-span-4"><SubmitButton label="Simpan tugas" /></div>
          </form>
        </Card>
      )}
      <Card>
        <CardHeader title="Tugas proyek" />
        <TableWrap>
          <table className="w-full min-w-[700px] border-collapse">
            <thead><tr className="border-b border-slate-100 bg-slate-50/60"><Th>Tugas</Th><Th>Proyek</Th><Th>Dikerjakan oleh</Th><Th>Tenggat</Th><Th>Progres</Th><Th>Status</Th>{canEdit && <Th>Ubah</Th>}</tr></thead>
            <tbody>
              {tasks.map((t) => (
                <tr key={t.id} className="border-b border-slate-100 last:border-0">
                  <Td className="font-semibold text-slate-900">{t.title}</Td>
                  <Td className="text-xs">{projects.find((p) => p.id === t.projectId)?.name ?? t.projectId}</Td>
                  <Td className="text-xs">{t.assigneeEmployeeId ? employeeById.get(t.assigneeEmployeeId)?.name ?? t.assigneeEmployeeId : "—"}</Td>
                  <Td>{t.dueDate || "—"}</Td><Td>{t.progress}%</Td><Td>{t.status}</Td>
                  {canEdit && (
                    <Td>
                      <form action={updateProjectTask} className="flex flex-wrap items-center gap-1.5">
                        <input type="hidden" name="id" value={t.id} />
                        <select name="status" defaultValue={t.status} className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs" aria-label="Status tugas">
                          <option value="belum">Belum</option><option value="berjalan">Berjalan</option><option value="selesai">Selesai</option>
                        </select>
                        <input name="progress" type="number" min="0" max="100" defaultValue={t.progress} className="w-20 rounded-lg border border-slate-200 px-2 py-1.5 text-xs" aria-label="Progres persen" />
                        <RowButton label="Simpan" />
                      </form>
                    </Td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          {tasks.length === 0 && <Empty text="Belum ada tugas." />}
        </TableWrap>
      </Card>
    </div>
  );
}
