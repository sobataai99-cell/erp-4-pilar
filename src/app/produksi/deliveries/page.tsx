import { connection } from "next/server";
import { redirect } from "next/navigation";
import { loadDeliveries, loadSalesOrders } from "@/lib/data";
import { hasDb } from "@/db";
import { canManage } from "@/lib/rbac";
import { createDelivery, confirmDelivery } from "@/app/actions";
import { Card, CardHeader, PageHeader, TableWrap, Th, Td, StatusBadge, Empty, Field, inputCls, SubmitButton, NoDbNote, RowButton } from "@/components/ui";

async function create(formData: FormData) {
  "use server";
  await createDelivery(String(formData.get("salesOrderId")));
}

async function confirm(formData: FormData) {
  "use server";
  const r = await confirmDelivery(String(formData.get("deliveryId")));
  redirect(`/produksi/deliveries?pesan=${r.ok ? "ok" : "gagal"}&detail=${encodeURIComponent(r.message)}`);
}

export default async function DeliveriesPage({ searchParams }: { searchParams: Promise<{ pesan?: string; detail?: string }> }) {
  await connection();
  const params = await searchParams;
  const [deliveries, sos, canEdit] = await Promise.all([
    loadDeliveries(),
    loadSalesOrders(),
    canManage("Pengiriman & Distribusi"),
  ]);
  const openSos = sos.filter((s) => s.status === "diproses" || s.status === "baru");
  return (
    <div>
      <PageHeader title="Pengiriman & Distribusi" sub="Antar barang ke pelanggan. Saat pelanggan menerima, stok berkurang, faktur + piutang terbit, dan jurnal penjualan & HPP terbentuk otomatis — Sales Order ikut selesai." />
      {!hasDb && <NoDbNote />}
      {params.pesan === "ok" && (
        <div className="mb-5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{params.detail ?? "Berhasil."}</div>
      )}
      {params.pesan === "gagal" && (
        <div className="mb-5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{params.detail ?? "Gagal."}</div>
      )}
      <Card>
        <CardHeader title="Semua pengiriman" sub={`${deliveries.length} pengiriman tercatat.`} />
        <TableWrap>
          <table className="w-full min-w-[680px] border-collapse">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/60">
                <Th>ID</Th><Th>Sales Order</Th><Th>Pelanggan</Th><Th>Diterima</Th><Th>Status</Th><Th>Catatan</Th>
                {canEdit && <Th>Aksi</Th>}
              </tr>
            </thead>
            <tbody>
              {deliveries.map((d) => (
                <tr key={d.id} className="border-b border-slate-100 last:border-0">
                  <Td className="font-mono text-xs">{d.id}</Td>
                  <Td className="font-mono text-xs">{d.salesOrderId}</Td>
                  <Td className="font-semibold text-slate-900">{d.customerName}</Td>
                  <Td className="text-xs">{d.deliveredAt || "—"}</Td>
                  <Td><StatusBadge status={d.status} /></Td>
                  <Td className="max-w-[220px] text-xs leading-relaxed">{d.notes}</Td>
                  {canEdit && (
                    <Td>
                      {d.status !== "diterima" && (
                        <form action={confirm}>
                          <input type="hidden" name="deliveryId" value={d.id} />
                          <RowButton label="Diterima pelanggan" tone="primary" />
                        </form>
                      )}
                    </Td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          {deliveries.length === 0 && <Empty text="Belum ada pengiriman." />}
        </TableWrap>
      </Card>
      {canEdit && (
        <Card className="mt-4">
          <CardHeader title="Buat pengiriman" sub="Pilih sales order yang sedang diproses. Isi pengiriman mengikuti item di SO." />
          <form action={create} className="flex flex-wrap items-end gap-4 p-5">
            <Field label="Sales Order">
              <select name="salesOrderId" required className={inputCls}>
                {openSos.map((s) => (
                  <option key={s.id} value={s.id}>{s.id} — {s.customerName} — Rp{s.total.toLocaleString("id-ID")}</option>
                ))}
              </select>
            </Field>
            <SubmitButton label="Buat pengiriman" />
          </form>
        </Card>
      )}
    </div>
  );
}
