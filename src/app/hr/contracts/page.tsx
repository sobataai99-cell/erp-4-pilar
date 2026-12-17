import { connection } from "next/server";
import { loadEmployees, loadLeave } from "@/lib/data";
import { Card, CardHeader, PageHeader, TableWrap, Th, Td, Empty } from "@/components/ui";

export default async function ContractsPage() {
  await connection();
  const [employees, leave] = await Promise.all([loadEmployees(), loadLeave()]);
  return (
    <div>
      <PageHeader title="Kontrak, SOP & Administrasi HR" sub="Ringkasan administrasi tiap karyawan: status kontrak, tanggal masuk, sisa cuti, dan pengajuan cuti yang masih berjalan." />
      <Card>
        <CardHeader title="Administrasi karyawan" sub={`${employees.length} karyawan tercatat.`} />
        <TableWrap>
          <table className="w-full min-w-[640px] border-collapse">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/60">
                <Th>Karyawan</Th><Th>Jabatan</Th><Th>Tanggal masuk</Th><Th>Status</Th><Th>Sisa cuti</Th><Th>Cuti menunggu</Th>
              </tr>
            </thead>
            <tbody>
              {employees.map((e) => {
                const pending = leave.filter((l) => l.employeeId === e.id && l.status === "menunggu").length;
                return (
                  <tr key={e.id} className="border-b border-slate-100 last:border-0">
                    <Td className="font-semibold text-slate-900">{e.name}<br /><span className="font-normal text-xs text-slate-500">{e.id}</span></Td>
                    <Td>{e.position}</Td>
                    <Td className="text-xs">{e.joinDate}</Td>
                    <Td className="capitalize">{e.status}</Td>
                    <Td className="font-mono">{e.leaveBalance} hari</Td>
                    <Td className="font-mono">{pending}</Td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {employees.length === 0 && <Empty text="Belum ada karyawan." />}
        </TableWrap>
      </Card>
      <Card className="mt-3">
        <CardHeader title="SOP yang berlaku" sub="Dokumen prosedur perusahaan disimpan sebagai data master." />
        <ul className="space-y-2 px-3 py-2.5 text-sm text-slate-700">
          <li>• SOP Produksi — alur Work Order, QC, dan pengiriman (lihat modul Produksi).</li>
          <li>• SOP Keuangan — semua transaksi lewat jurnal double-entry, tutup buku tiap akhir bulan.</li>
          <li>• SOP HR — cuti 12 hari/tahun, gaji dibayar tiap akhir bulan, penilaian KPI tiap kuartal.</li>
          <li>• SOP Marketing — lead dibalas maksimal 1×24 jam, penawaran berlaku 14 hari.</li>
        </ul>
      </Card>
    </div>
  );
}
