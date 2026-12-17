import { connection } from "next/server";
import { loadEmployees, loadAttendance, loadLeave, loadPayrollRuns, loadOpenings, loadModules, rp } from "@/lib/data";
import { MODULE_ROUTES } from "@/lib/menu";
import ModuleCards from "@/components/ModuleCards";
import { Card, CardHeader, PageHeader, Stat } from "@/components/ui";

export default async function HrPage() {
  await connection();
  const [employees, attendance, leave, payroll, jobs, modulesAll] = await Promise.all([
    loadEmployees(),
    loadAttendance(),
    loadLeave(),
    loadPayrollRuns(),
    loadOpenings(),
    loadModules(),
  ]);
  const latestDate = attendance.map((a) => a.date).sort().at(-1) ?? "";
  const hadir = attendance.filter((a) => a.date === latestDate && (a.status === "hadir" || a.status === "terlambat"));
  const latestPayroll = payroll[0];
  const modules = modulesAll.filter((m) => m.pillar === "hr" && m.enabled && m.name !== "Pengguna");

  return (
    <div>
      <PageHeader title="HR (SDM)" sub="Mengurus orang: data karyawan, rekrutmen, absensi & cuti, gaji, penilaian kinerja, dan pelatihan." />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Karyawan aktif" value={String(employees.filter((e) => e.status === "aktif").length)} sub={`${employees.length} total karyawan`} variant="blue" />
        <Stat label={`Kehadiran ${latestDate}`} value={`${hadir.length}/${attendance.filter((a) => a.date === latestDate).length}`} sub="Hadir hari terakhir tercatat" variant="cyan" />
        <Stat label="Cuti menunggu" value={String(leave.filter((l) => l.status === "menunggu").length)} sub={`${leave.length} pengajuan total`} variant="orange" />
        <Stat label="Gaji terakhir" value={latestPayroll ? rp(latestPayroll.totalNet) : "—"} sub={latestPayroll ? `Periode ${latestPayroll.period} — ${latestPayroll.status}` : "Belum ada payroll"} variant="green" />
      </div>
      <ModuleCards
        title="Modul HR"
        modules={modules.map((m) => ({ id: m.id, name: m.name, description: m.description, href: MODULE_ROUTES[m.name] ?? "/hr" }))}
      />
      <Card className="mt-3">
        <CardHeader title="Lowongan terbuka" sub={`${jobs.filter((j) => j.status === "buka").length} lowongan sedang dibuka.`} />
        <ul className="space-y-2 px-3 py-2.5 text-sm">
          {jobs.map((j) => (
            <li key={j.id} className="flex items-center justify-between gap-2">
              <span className="text-slate-700">{j.title} — {j.department}</span>
              <span className="text-xs text-slate-500">{j.applicantsCount} pelamar · {j.status}</span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
