import { connection } from "next/server";
import { loadReceivables } from "@/lib/data";
import { hasDb } from "@/db";
import { canManage } from "@/lib/rbac";
import { recordReceivablePayment } from "@/app/actions";
import { Card, CardHeader, PageHeader, TableWrap, Th, Td, StatusBadge, Money, Empty, Field, inputCls, SubmitButton, NoDbNote } from "@/components/ui";
import { ReversalButton, ReversalLabel } from "@/components/ReversalButton";

export default async function ReceivablesPage() {
  await connection();
  const [invoices, canEdit] = await Promise.all([loadReceivables(), canManage("Piutang Usaha (AR)")]);
  const open = invoices.filter((r) => r.status === "belum_lunas");
  const sisa = (r: (typeof invoices)[number]) => Math.max(0, r.amount - r.paid - (r.returnedAmount ?? 0));
  return (
    <div>
      <PageHeader title="Piutang Usaha (AR)" sub="Tagihan ke pelanggan yang belum dibayar. Faktur terbit otomatis saat pengiriman diterima pelanggan; pembayaran di sini membentuk jurnal Dr Kas / Cr Piutang." />
      {!hasDb && <NoDbNote />}
      <Card>
        <CardHeader title="Semua faktur" sub={`${invoices.length} faktur — ${open.length} belum lunas.`} />
        <TableWrap>
          <table className="w-full min-w-[680px] border-collapse">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/60">
                <Th>ID</Th><Th>Pelanggan</Th><Th>Jatuh tempo</Th><Th>Jumlah</Th><Th>Sudah dibayar</Th><Th>Sisa</Th><Th>Status</Th>{canEdit && <Th>Aksi</Th>}
              </tr>
            </thead>
            <tbody>
              {invoices.map((r) => (
                <tr key={r.id} className="border-b border-slate-100 last:border-0">
                  <Td className="font-mono text-xs">{r.id}<br /><span className="text-slate-400">{r.salesOrderId}</span></Td>
                  <Td className="font-semibold text-slate-900">{r.customerName}</Td>
                  <Td className="text-xs">{r.dueDate}</Td>
                  <Td><Money value={r.amount} /></Td>
                  <Td><Money value={r.paid} /></Td>
                  <Td><Money value={sisa(r)} className={sisa(r) > 0 ? "font-bold text-amber-700" : ""} /></Td>
                  <Td><StatusBadge status={r.status} /><ReversalLabel status={r.status} returnedAmount={r.returnedAmount} /></Td>
                  {canEdit && (
                    <Td>
                      {r.status !== "dibatalkan" && (
                        <div className="flex flex-wrap gap-2">
                          <ReversalButton kind="void_faktur_jual" refId={r.id} label="Void faktur" title={`Void faktur penjualan ${r.id}`} />
                          {r.paid > 0 && <ReversalButton kind="batal_bayar_piutang" refId={r.id} label="Batal pembayaran" title={`Batal pembayaran piutang ${r.id}`} tone="neutral" />}
                        </div>
                      )}
                    </Td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          {invoices.length === 0 && <Empty text="Belum ada faktur." />}
        </TableWrap>
      </Card>
      {canEdit && open.length > 0 && (
        <Card className="mt-3">
          <CardHeader title="Catat pembayaran pelanggan" sub="Pembayaran masuk ke Kas dan mengurangi piutang." />
          <form action={recordReceivablePayment} className="flex flex-wrap items-end gap-3 p-3">
            <Field label="Faktur">
              <select name="invoiceId" required className={inputCls}>
                {open.map((r) => (
                  <option key={r.id} value={r.id}>{r.id} — {r.customerId} — sisa Rp{sisa(r).toLocaleString("id-ID")}</option>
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
