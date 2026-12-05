import { connection } from "next/server";
import { loadQc, loadWorkOrders } from "@/lib/data";
import { hasDb } from "@/db";
import { canManage } from "@/lib/rbac";
import { recordQc } from "@/app/actions";
import { Card, CardHeader, PageHeader, TableWrap, Th, Td, Empty, Field, inputCls, SubmitButton, NoDbNote } from "@/components/ui";

export default async function QcPage() {
  await connection();
  const [qc, wos, canEdit] = await Promise.all([loadQc(), loadWorkOrders(), canManage("Quality Control")]);
  return (
    <div>
      <PageHeader title="Quality Control" sub="Pemeriksaan hasil produksi sebelum dikirim. Yang lolos tetap di stok barang jadi; yang rework pindah ke WIP (diperbaiki); yang reject dibebankan ke perusahaan — jurnal otomatis terbentuk." />
      {!hasDb && <NoDbNote />}
      <Card>
        <CardHeader title="Hasil pemeriksaan" sub={`${qc.length} pemeriksaan tercatat.`} />
        <TableWrap>
          <table className="w-full min-w-[680px] border-collapse">
            <thead>
              <tr className="border-b border-stone-100 bg-stone-50/60">
                <Th>Work Order</Th><Th>Lolos</Th><Th>Rework</Th><Th>Reject</Th><Th>Catatan</Th>
              </tr>
            </thead>
            <tbody>
              {qc.map((q, i) => (
                <tr key={`${q.workOrderId}-${i}`} className="border-b border-stone-100 last:border-0">
                  <Td className="font-mono text-xs">{q.workOrderId}</Td>
                  <Td className="font-mono font-semibold text-emerald-700">{q.qtyPass}</Td>
                  <Td className="font-mono font-semibold text-amber-700">{q.qtyRework}</Td>
                  <Td className="font-mono font-semibold text-rose-700">{q.qtyReject}</Td>
                  <Td className="max-w-[240px] text-xs leading-relaxed">{q.notes}</Td>
                </tr>
              ))}
            </tbody>
          </table>
          {qc.length === 0 && <Empty text="Belum ada pemeriksaan QC." />}
        </TableWrap>
      </Card>
      {canEdit && (
        <Card className="mt-4">
          <CardHeader title="Catat hasil QC" sub="Jumlah lolos + rework + reject tidak boleh melebihi jumlah yang diproduksi di WO." />
          <form action={recordQc} className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Work Order">
              <select name="workOrderId" required className={inputCls}>
                {wos.map((w) => (
                  <option key={w.id} value={w.id}>{w.id} — {w.productName} — {w.qtyDone} selesai</option>
                ))}
              </select>
            </Field>
            <Field label="Jumlah lolos"><input name="qtyPass" type="number" min="0" defaultValue="0" required className={inputCls} /></Field>
            <Field label="Jumlah rework"><input name="qtyRework" type="number" min="0" defaultValue="0" required className={inputCls} /></Field>
            <Field label="Jumlah reject"><input name="qtyReject" type="number" min="0" defaultValue="0" required className={inputCls} /></Field>
            <Field label="Catatan"><input name="notes" className={inputCls} placeholder="Mis. 1 meja kaki kurang rapat" /></Field>
            <div className="sm:col-span-2 lg:col-span-3"><SubmitButton label="Simpan hasil QC" /></div>
          </form>
        </Card>
      )}
    </div>
  );
}
