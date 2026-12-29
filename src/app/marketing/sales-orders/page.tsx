import { connection } from "next/server";
import { loadSalesOrders, loadQuotations, loadEmployees } from "@/lib/data";
import { SalesSelect } from "@/components/SalesSelect";
import { loadSalesOptions, salesAssignmentLabel, salesSelectionValue } from "@/lib/sales";
import { hasDb } from "@/db";
import { canManage } from "@/lib/rbac";
import { createSalesOrder, setSalesOrderStatus } from "@/app/actions";
import { Card, CardHeader, PageHeader, TableWrap, Th, Td, StatusBadge, Money, Empty, Field, inputCls, SubmitButton, NoDbNote, RowButton } from "@/components/ui";
import { ReversalButton, ReversalLabel } from "@/components/ReversalButton";

async function setStatus(formData: FormData) {
  "use server";
  await setSalesOrderStatus(String(formData.get("salesOrderId")), String(formData.get("status")));
}

async function fromQuotation(formData: FormData) {
  "use server";
  await createSalesOrder(String(formData.get("quotationId")), String(formData.get("salesEmployeeId") ?? ""));
}

export default async function SalesOrdersPage() {
  await connection();
  const [sos, quotes, canEdit, employees, salesOptions] = await Promise.all([
    loadSalesOrders(),
    loadQuotations(),
    canManage("Sales Order & Kontrak"),
    loadEmployees(),
    loadSalesOptions(),
  ]);
  const employeeById = new Map(employees.map((e) => [e.id, e]));
  const approved = quotes.filter((q) => q.status === "disetujui");
  return (
    <div>
      <PageHeader title="Sales Order & Kontrak" sub="Pesanan yang sudah pasti. Sales wajib dipilih — mewarisi dari lead/quotation, bisa diganti termasuk “Tanpa sales”. Quotation dari lead melahirkan ID customer saat SO dibuat." />
      {!hasDb && <NoDbNote />}
      {canEdit && approved.length > 0 && (
        <Card className="mb-3">
          <CardHeader title="Buat Sales Order dari penawaran yang disetujui" sub="Nomor SO dibuat otomatis (SO-XXX). Sales terisi dari lead/quotation dan bisa diganti sebelum dibuat." />
          <div className="divide-y divide-slate-100">
            {approved.map((q) => (
              <form key={q.id} action={fromQuotation} className="flex flex-wrap items-end gap-3 p-3">
                <input type="hidden" name="quotationId" value={q.id} />
                <div className="min-w-[220px] flex-1">
                  <div className="text-sm font-semibold text-slate-900">{q.id} — {q.customerName}</div>
                  <div className="text-xs text-slate-500">
                    Rp{q.total.toLocaleString("id-ID")}
                    {q.leadId ? ` · Lead ${q.leadId}` : ""}
                    {q.customerId ? ` · Customer ${q.customerId}` : " · customer lahir saat SO dibuat"}
                  </div>
                </div>
                <Field label="Sales *">
                  <SalesSelect options={salesOptions} defaultValue={salesSelectionValue(q)} className={inputCls} />
                </Field>
                <SubmitButton label="Buat Sales Order" />
              </form>
            ))}
          </div>
        </Card>
      )}
      <Card>
        <CardHeader title="Semua sales order" sub={`${sos.length} pesanan tercatat.`} />
        <TableWrap>
          <table className="w-full min-w-[900px] border-collapse">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/60">
                <Th>ID</Th><Th>Customer</Th><Th>Sales</Th><Th>Asal</Th><Th>Tanggal kirim</Th><Th>Total</Th><Th>Status</Th>
                {canEdit && <Th>Aksi</Th>}
              </tr>
            </thead>
            <tbody>
              {sos.map((so) => (
                <tr key={so.id} className="border-b border-slate-100 last:border-0">
                  <Td className="font-mono text-xs">{so.id}</Td>
                  <Td className="font-semibold text-slate-900">{so.customerName}<br /><span className="font-normal text-xs text-slate-500">{so.customerId}</span></Td>
                  <Td className="whitespace-nowrap text-xs">{salesAssignmentLabel(so, so.salesEmployeeId ? employeeById.get(so.salesEmployeeId)?.name : null)}</Td>
                  <Td className="text-xs">{so.quotationId ? `Quotation ${so.quotationId}` : "Tanpa quotation"}{so.leadId ? <><br />Lead {so.leadId}</> : null}</Td>
                  <Td>{so.deliveryDate || "—"}</Td>
                  <Td><Money value={so.total} /></Td>
                  <Td><StatusBadge status={so.status} /><ReversalLabel status={so.status} /></Td>
                  {canEdit && (
                    <Td>
                      <div className="flex flex-wrap gap-2">
                      {so.status === "baru" && (
                        <form action={setStatus} className="flex gap-2">
                          <input type="hidden" name="salesOrderId" value={so.id} />
                          <input type="hidden" name="status" value="diproses" />
                          <RowButton label="Proses →" tone="primary" />
                        </form>
                      )}
                      {so.status !== "dibatalkan" && (
                        <ReversalButton kind="batal_so" refId={so.id} label="Batalkan" title={`Batalkan Sales Order ${so.id}`} />
                      )}
                      </div>
                    </Td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          {sos.length === 0 && <Empty text="Belum ada sales order." />}
        </TableWrap>
      </Card>

    </div>
  );
}
