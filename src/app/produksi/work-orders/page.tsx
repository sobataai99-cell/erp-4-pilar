import { connection } from "next/server";
import { loadWorkOrders, loadProducts, loadSalesOrders } from "@/lib/data";
import { hasDb } from "@/db";
import { canManage } from "@/lib/rbac";
import { createWorkOrder, setWorkOrderStatus, finishWorkOrder } from "@/app/actions";
import { Card, CardHeader, PageHeader, TableWrap, Th, Td, StatusBadge, Empty, Field, inputCls, SubmitButton, NoDbNote, RowButton } from "@/components/ui";

async function setStatus(formData: FormData) {
  "use server";
  await setWorkOrderStatus(String(formData.get("woId")), String(formData.get("status")));
}

async function finish(formData: FormData) {
  "use server";
  await finishWorkOrder(String(formData.get("woId")), Number(formData.get("qtyDone")));
}

export default async function WorkOrdersPage() {
  await connection();
  const [wos, products, sos, canEdit] = await Promise.all([
    loadWorkOrders(),
    loadProducts(),
    loadSalesOrders(),
    canManage("Work Order / SPK"),
  ]);
  const openSos = sos.filter((s) => s.status === "baru" || s.status === "diproses");
  return (
    <div>
      <PageHeader title="Work Order / SPK" sub="Surat perintah kerja ke tim produksi. Selesaikan WO untuk memotong bahan sesuai resep (BOM), memasukkan barang jadi ke stok, dan mencatat jurnal otomatis." />
      {!hasDb && <NoDbNote />}
      <Card>
        <CardHeader title="Semua work order" sub={`${wos.length} WO tercatat.`} />
        <TableWrap>
          <table className="w-full min-w-[720px] border-collapse">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/60">
                <Th>ID</Th><Th>Produk</Th><Th>Target</Th><Th>Selesai</Th><Th>Status</Th>
                {canEdit && <Th>Aksi</Th>}
              </tr>
            </thead>
            <tbody>
              {wos.map((w) => (
                <tr key={w.id} className="border-b border-slate-100 last:border-0">
                  <Td className="font-mono text-xs">{w.id}<br /><span className="text-slate-400">SO {w.salesOrderId || "—"}</span></Td>
                  <Td className="font-semibold text-slate-900">{w.productName}</Td>
                  <Td className="font-mono">{w.qtyTarget}</Td>
                  <Td className="font-mono">{w.qtyDone}</Td>
                  <Td><StatusBadge status={w.status} /></Td>
                  {canEdit && (
                    <Td>
                      <div className="flex flex-wrap items-center gap-2">
                        {w.status === "baru" && (
                          <form action={setStatus}>
                            <input type="hidden" name="woId" value={w.id} />
                            <input type="hidden" name="status" value="berjalan" />
                            <RowButton label="Mulai" tone="primary" />
                          </form>
                        )}
                        {w.status === "berjalan" && (
                          <form action={finish} className="flex items-center gap-2">
                            <input type="hidden" name="woId" value={w.id} />
                            <input name="qtyDone" type="number" min="1" max={w.qtyTarget} defaultValue={w.qtyTarget} className="w-20 rounded-lg border border-slate-200 px-2 py-1.5 text-xs" aria-label="Jumlah selesai" />
                            <RowButton label="Selesaikan" tone="primary" />
                          </form>
                        )}
                      </div>
                    </Td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          {wos.length === 0 && <Empty text="Belum ada work order." />}
        </TableWrap>
      </Card>
      {canEdit && (
        <Card className="mt-4">
          <CardHeader title="Buat work order" sub="Nomor WO dibuat otomatis (WO-XXX). Membuat WO dari Sales Order otomatis mengubah SO jadi “diproses”. Bahan akan dipotong dari stok saat WO diselesaikan." />
          <form action={createWorkOrder} className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Sales Order">
              <select name="salesOrderId" required className={inputCls}>
                {openSos.map((s) => (
                  <option key={s.id} value={s.id}>{s.id} — {s.customerName} — Rp{s.total.toLocaleString("id-ID")}</option>
                ))}
              </select>
            </Field>
            <Field label="Produk">
              <select name="productId" required className={inputCls}>
                {products.filter((p) => p.type === "barang_jadi").map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </Field>
            <Field label="Jumlah target (pcs)"><input name="qtyTarget" type="number" min="1" defaultValue="1" required className={inputCls} /></Field>
            <Field label="Tenggat"><input name="dueDate" type="date" className={inputCls} /></Field>
            <div className="sm:col-span-2 lg:col-span-4"><SubmitButton label="Buat work order" /></div>
          </form>
        </Card>
      )}
    </div>
  );
}
