import { connection } from "next/server";
import { loadPayables, loadSuppliers } from "@/lib/data";
import { hasDb } from "@/db";
import { canManage } from "@/lib/rbac";
import { recordPayablePayment } from "@/app/actions";
import { Card, CardHeader, PageHeader, TableWrap, Th, Td, StatusBadge, Money, Empty, Field, inputCls, SubmitButton, NoDbNote } from "@/components/ui";
import { ReversalButton, ReversalLabel } from "@/components/ReversalButton";

export default async function PayablesPage() {
  await connection();
  const [aps, suppliers, canEdit] = await Promise.all([
    loadPayables(),
    loadSuppliers(),
    canManage("Hutang Usaha (AP)"),
  ]);
  const open = aps.filter((p) => p.status === "belum_lunas");
  const sisa = (p: (typeof aps)[number]) => Math.max(0, p.amount - p.paid - (p.returnedAmount ?? 0));
  return (
    <div>
      <PageHeader title="Hutang Usaha (AP)" sub="Kewajiban ke supplier yang belum dibayar. Hutang terbentuk otomatis saat barang PO diterima; pembayaran di sini membentuk jurnal Dr Hutang / Cr Kas." />
      {!hasDb && <NoDbNote />}
      <Card>
        <CardHeader title="Semua hutang" sub={`${aps.length} hutang — ${open.length} belum lunas.`} />
        <TableWrap>
          <table className="w-full min-w-[680px] border-collapse">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/60">
                <Th>ID</Th><Th>Supplier</Th><Th>Jatuh tempo</Th><Th>Jumlah</Th><Th>Sudah dibayar</Th><Th>Sisa</Th><Th>Status</Th>{canEdit && <Th>Aksi</Th>}
              </tr>
            </thead>
            <tbody>
              {aps.map((p) => (
                <tr key={p.id} className="border-b border-slate-100 last:border-0">
                  <Td className="font-mono text-xs">{p.id}<br /><span className="text-slate-400">{p.purchaseOrderId}</span></Td>
                  <Td className="font-semibold text-slate-900">{suppliers.find((s) => s.id === p.supplierId)?.name ?? p.supplierId}</Td>
                  <Td className="text-xs">{p.dueDate}</Td>
                  <Td><Money value={p.amount} /></Td>
                  <Td><Money value={p.paid} /></Td>
                  <Td><Money value={sisa(p)} className={sisa(p) > 0 ? "font-bold text-amber-700" : ""} /></Td>
                  <Td><StatusBadge status={p.status} /><ReversalLabel status={p.status} returnedAmount={p.returnedAmount} /></Td>
                  {canEdit && (
                    <Td>
                      {p.status !== "dibatalkan" && (
                        <div className="flex flex-wrap gap-2">
                          <ReversalButton kind="void_faktur_beli" refId={p.id} label="Void faktur" title={`Void faktur pembelian ${p.id}`} />
                          {p.paid > 0 && <ReversalButton kind="batal_bayar_hutang" refId={p.id} label="Batal pembayaran" title={`Batal pembayaran hutang ${p.id}`} tone="neutral" />}
                        </div>
                      )}
                    </Td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          {aps.length === 0 && <Empty text="Belum ada hutang." />}
        </TableWrap>
      </Card>
      {canEdit && open.length > 0 && (
        <Card className="mt-3">
          <CardHeader title="Bayar hutang ke supplier" sub="Pembayaran keluar dari Kas dan mengurangi hutang." />
          <form action={recordPayablePayment} className="flex flex-wrap items-end gap-3 p-3">
            <Field label="Hutang">
              <select name="payableId" required className={inputCls}>
                {open.map((p) => (
                  <option key={p.id} value={p.id}>{p.id} — {suppliers.find((s) => s.id === p.supplierId)?.name ?? p.supplierId} — sisa Rp{sisa(p).toLocaleString("id-ID")}</option>
                ))}
              </select>
            </Field>
            <Field label="Jumlah dibayar (Rp)"><input name="amount" type="number" min="1" required className={inputCls} placeholder="0" /></Field>
            <SubmitButton label="Simpan pembayaran" />
          </form>
        </Card>
      )}
    </div>
  );
}
