import { connection } from "next/server";
import { loadSalesOrders, loadQuotations } from "@/lib/data";
import { hasDb } from "@/db";
import { canManage } from "@/lib/rbac";
import { createSalesOrder, setSalesOrderStatus } from "@/app/actions";
import { Card, CardHeader, PageHeader, TableWrap, Th, Td, StatusBadge, Money, Empty, Field, inputCls, SubmitButton, NoDbNote, RowButton } from "@/components/ui";

async function setStatus(formData: FormData) {
  "use server";
  await setSalesOrderStatus(String(formData.get("salesOrderId")), String(formData.get("status")));
}

async function fromQuotation(formData: FormData) {
  "use server";
  await createSalesOrder(String(formData.get("quotationId")));
}

export default async function SalesOrdersPage() {
  await connection();
  const [sos, quotes, canEdit] = await Promise.all([
    loadSalesOrders(),
    loadQuotations(),
    canManage("Sales Order & Kontrak"),
  ]);
  const approved = quotes.filter((q) => q.status === "disetujui");
  return (
    <div>
      <PageHeader title="Sales Order & Kontrak" sub="Pesanan yang sudah pasti dari pelanggan. Dari sini Produksi membuat Work Order, lalu pengiriman dan penagihan." />
      {!hasDb && <NoDbNote />}
      <Card>
        <CardHeader title="Semua sales order" sub={`${sos.length} pesanan tercatat.`} />
        <TableWrap>
          <table className="w-full min-w-[720px] border-collapse">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/60">
                <Th>ID</Th><Th>Pelanggan</Th><Th>Tanggal</Th><Th>Total</Th><Th>Status</Th>
                {canEdit && <Th>Aksi</Th>}
              </tr>
            </thead>
            <tbody>
              {sos.map((so) => (
                <tr key={so.id} className="border-b border-slate-100 last:border-0">
                  <Td className="font-mono text-xs">{so.id}</Td>
                  <Td className="font-semibold text-slate-900">{so.customerName}</Td>
                  <Td>{so.deliveryDate || "—"}</Td>
                  <Td><Money value={so.total} /></Td>
                  <Td><StatusBadge status={so.status} /></Td>
                  {canEdit && (
                    <Td>
                      {so.status === "baru" && (
                        <form action={setStatus} className="flex gap-2">
                          <input type="hidden" name="salesOrderId" value={so.id} />
                          <input type="hidden" name="status" value="diproses" />
                          <RowButton label="Proses →" tone="primary" />
                        </form>
                      )}
                    </Td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          {sos.length === 0 && <Empty text="Belum ada sales order." />}
        </TableWrap>
      </Card>

      {canEdit && approved.length > 0 && (
        <Card className="mt-4">
          <CardHeader title="Buat Sales Order dari penawaran yang disetujui" sub="Nomor SO dibuat otomatis (SO-XXX)." />
          <form action={fromQuotation} className="flex flex-wrap items-end gap-4 p-5">
            <Field label="Penawaran yang disetujui">
              <select name="quotationId" required className={inputCls}>
                {approved.map((q) => (
                  <option key={q.id} value={q.id}>{q.id} — {q.customerId} — Rp{q.total.toLocaleString("id-ID")}</option>
                ))}
              </select>
            </Field>
            <SubmitButton label="Buat Sales Order" />
          </form>
        </Card>
      )}
    </div>
  );
}
