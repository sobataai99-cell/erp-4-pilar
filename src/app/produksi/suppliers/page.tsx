import { connection } from "next/server";
import { loadSuppliers, loadPurchaseOrders, loadProducts } from "@/lib/data";
import { hasDb } from "@/db";
import { canManage } from "@/lib/rbac";
import { createSupplier, createPurchaseOrder, receivePurchaseOrder } from "@/app/actions";
import { Card, CardHeader, PageHeader, TableWrap, Th, Td, StatusBadge, Money, Empty, Field, inputCls, SubmitButton, NoDbNote, RowButton } from "@/components/ui";
import { PhoneLink } from "@/components/ContactLinks";
import { ReversalButton, ReversalLabel } from "@/components/ReversalButton";

async function receive(formData: FormData) {
  "use server";
  await receivePurchaseOrder(String(formData.get("poId")));
}

export default async function SuppliersPage() {
  await connection();
  const [suppliers, pos, products, canEdit] = await Promise.all([
    loadSuppliers(),
    loadPurchaseOrders(),
    loadProducts(),
    canManage("Supplier & Purchasing"),
  ]);
  const nameOf = (id: string) => products.find((p) => p.id === id)?.name ?? id;
  const materials = products.filter((p) => p.type === "bahan");
  return (
    <div>
      <PageHeader title="Supplier & Purchasing" sub="Pemasok bahan baku dan pesanan pembelian (PO). Barang diterima → stok bertambah, hutang ke supplier dan jurnal otomatis terbentuk." />
      {!hasDb && <NoDbNote />}
      <div className="grid gap-3 lg:grid-cols-2">
        <Card>
          <CardHeader title="Supplier" sub={`${suppliers.length} supplier tercatat.`} />
          <ul className="space-y-2 px-3 py-2.5 text-sm">
            {suppliers.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-900">{s.name}</span>
                <span className="flex items-center gap-2 text-xs text-slate-500">{s.contact}{s.phone ? <PhoneLink phone={s.phone} /> : null}</span>
              </li>
            ))}
            {suppliers.length === 0 && <li className="py-3 text-center text-xs text-slate-400">Belum ada supplier.</li>}
          </ul>
          {canEdit && (
            <form action={createSupplier} className="grid gap-3 border-t border-slate-100 p-3 sm:grid-cols-2">
              <Field label="Nama supplier"><input name="name" required className={inputCls} placeholder="Nama toko / perusahaan" /></Field>
              <Field label="Kontak"><input name="contact" className={inputCls} placeholder="Nama orang" /></Field>
              <Field label="Telepon"><input name="phone" className={inputCls} placeholder="08xxxxxxxxxx" /></Field>
              <Field label="Email"><input name="email" type="email" className={inputCls} placeholder="email@contoh.id" /></Field>
              <Field label="Alamat"><input name="address" className={inputCls} placeholder="Alamat supplier" /></Field>
              <Field label="Waktu kirim (hari)"><input name="leadTimeDays" type="number" min="0" className={inputCls} placeholder="0" /></Field>
              <Field label="Catatan"><input name="notes" className={inputCls} placeholder="Catatan supplier" /></Field>
              <div className="sm:col-span-2"><SubmitButton label="Simpan supplier" /></div>
            </form>
          )}
        </Card>

        <Card>
          <CardHeader title="Buat Purchase Order" sub="Pesan bahan ke supplier. Satu item per PO di versi ini." />
          {canEdit ? (
            <form action={createPurchaseOrder} className="grid gap-3 p-3 sm:grid-cols-2">
              <Field label="Supplier">
                <select name="supplierId" required className={inputCls}>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              </Field>
              <Field label="Bahan">
                <select name="item0_product" required className={inputCls}>
                  {materials.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </Field>
              <Field label="Jumlah"><input name="item0_qty" type="number" min="1" defaultValue="1" required className={inputCls} /></Field>
              <Field label="Harga satuan (Rp)"><input name="item0_price" type="number" min="0" className={inputCls} placeholder="0" /></Field>
              <Field label="Jatuh tempo bayar"><input name="dueDate" type="date" className={inputCls} /></Field>
              <div className="sm:col-span-2"><SubmitButton label="Buat PO" /></div>
            </form>
          ) : (
            <p className="p-3 text-sm text-slate-500">Role Anda hanya bisa melihat. Minta role dengan hak Kelola untuk membuat PO.</p>
          )}
        </Card>
      </div>

      <Card className="mt-3">
        <CardHeader title="Purchase Order" sub={`${pos.length} PO tercatat.`} />
        <TableWrap>
          <table className="w-full min-w-[680px] border-collapse">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/60">
                <Th>ID</Th><Th>Supplier</Th><Th>Barang</Th><Th>Total</Th><Th>Status</Th>
                {canEdit && <Th>Aksi</Th>}
              </tr>
            </thead>
            <tbody>
              {pos.map((po) => (
                <tr key={po.id} className="border-b border-slate-100 last:border-0">
                  <Td className="font-mono text-xs">{po.id}<br /><span className="text-slate-400">jatuh tempo {po.dueDate || "—"}</span></Td>
                  <Td className="font-semibold text-slate-900">{po.supplierName}</Td>
                  <Td className="text-xs">{po.items.map((i) => `${i.qty}× ${nameOf(i.productId)}`).join(", ")}</Td>
                  <Td><Money value={po.total} /></Td>
                  <Td><StatusBadge status={po.status} /><ReversalLabel status={po.status} /></Td>
                  {canEdit && (
                    <Td>
                      <div className="flex flex-wrap gap-2">
                      {po.status === "draft" && (
                        <form action={receive}>
                          <input type="hidden" name="poId" value={po.id} />
                          <RowButton label="Terima barang" tone="primary" />
                        </form>
                      )}
                      {po.status !== "dibatalkan" && (
                        <ReversalButton kind="batal_po" refId={po.id} label="Batalkan" title={`Batalkan Purchase Order ${po.id}`} />
                      )}
                      </div>
                    </Td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          {pos.length === 0 && <Empty text="Belum ada purchase order." />}
        </TableWrap>
      </Card>
    </div>
  );
}
