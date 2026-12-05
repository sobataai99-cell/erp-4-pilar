import { connection } from "next/server";
import Link from "next/link";
import { loadEmployees, loadAttendance, loadLeave, loadPayrollRuns, loadOpenings, loadModules, rp } from "@/lib/data";
import { MODULE_ROUTES } from "@/lib/menu";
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
  const modules = modulesAll.filter((m) => m.pillar === "hr" && m.enabled);

  return (
    <div>
      <PageHeader title="HR (SDM)" sub="Mengurus orang: data karyawan, rekrutmen, absensi & cuti, gaji, penilaian kinerja, dan pelatihan." />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Karyawan aktif" value={String(employees.filter((e) => e.status === "aktif").length)} sub={`${employees.length} total karyawan`} variant="blue" />
        <Stat label={`Kehadiran ${latestDate}`} value={`${hadir.length}/${attendance.filter((a) => a.date === latestDate).length}`} sub="Hadir hari terakhir tercatat" variant="cyan" />
        <Stat label="Cuti menunggu" value={String(leave.filter((l) => l.status === "menunggu").length)} sub={`${leave.length} pengajuan total`} variant="orange" />
        <Stat label="Gaji terakhir" value={latestPayroll ? rp(latestPayroll.totalNet) : "—"} sub={latestPayroll ? `Periode ${latestPayroll.period} — ${latestPayroll.status}` : "Belum ada payroll"} variant="green" />
      </div>
      <Card className="mt-4">
        <CardHeader title="Modul HR" sub="Klik modul untuk membuka halaman kerjanya." />
        <div className="grid gap-3 p-5 sm:grid-cols-2">
          {modules.map((m) => (
            <Link key={m.id} href={MODULE_ROUTES[m.name] ?? "/hr"} className="rounded-xl border border-slate-200 p-4 transition hover:border-blue-500 hover:shadow-[0_2px_10px_rgba(30,64,175,0.12)]">
              <p className="text-sm font-bold text-slate-900">{m.name}</p>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">{m.description}</p>
              <p className="mt-2 text-xs font-semibold text-blue-800">Buka modul →</p>
            </Link>
          ))}
        </div>
      </Card>
      <Card className="mt-4">
        <CardHeader title="Lowongan terbuka" sub={`${jobs.filter((j) => j.status === "buka").length} lowongan sedang dibuka.`} />
        <ul className="space-y-2 px-5 py-4 text-sm">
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
