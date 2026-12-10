import { connection } from "next/server";
import { loadQuotations, loadCustomers, loadProducts } from "@/lib/data";
import { hasDb } from "@/db";
import { canManage } from "@/lib/rbac";
import { createQuotation, setQuotationStatus } from "@/app/actions";
import { Card, CardHeader, PageHeader, TableWrap, Th, Td, StatusBadge, Money, Empty, Field, inputCls, SubmitButton, NoDbNote, RowButton } from "@/components/ui";

async function setStatus(formData: FormData) {
  "use server";
  await setQuotationStatus(String(formData.get("quotationId")), String(formData.get("status")));
}

export default async function QuotationsPage() {
  await connection();
  const [quotes, customers, products, canEdit] = await Promise.all([
    loadQuotations(),
    loadCustomers(),
    loadProducts(),
    canManage("Quotation & Penawaran"),
  ]);
  return (
    <div>
      <PageHeader title="Quotation & Penawaran" sub="Surat penawaran harga ke calon pelanggan. Yang disetujui bisa langsung diubah jadi Sales Order." />
      {!hasDb && <NoDbNote />}
      <Card>
        <CardHeader title="Semua penawaran" sub={`${quotes.length} quotation tercatat.`} />
        <TableWrap>
          <table className="w-full min-w-[720px] border-collapse">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/60">
                <Th>ID</Th><Th>Pelanggan</Th><Th>Isi</Th><Th>Total</Th><Th>Status</Th>
                {canEdit && <Th>Aksi</Th>}
              </tr>
            </thead>
            <tbody>
              {quotes.map((q) => (
                <tr key={q.id} className="border-b border-slate-100 last:border-0">
                  <Td className="font-mono text-xs">{q.id}<br /><span className="text-slate-400">berlaku s/d {q.validUntil}</span></Td>
                  <Td className="font-semibold text-slate-900">{q.customerName}</Td>
                  <Td className="text-xs">{q.items.map((i) => `${i.qty}× ${i.productId}`).join(", ")}</Td>
                  <Td><Money value={q.total} /></Td>
                  <Td><StatusBadge status={q.status} /></Td>
                  {canEdit && (
                    <Td>
                      {q.status === "draft" && (
                        <form action={setStatus} className="flex gap-2">
                          <input type="hidden" name="quotationId" value={q.id} />
                          <input type="hidden" name="status" value="disetujui" />
                          <RowButton label="Setujui" tone="primary" />
                        </form>
                      )}
                      {q.status === "disetujui" && <span className="text-xs text-slate-400">Siap jadi SO →</span>}
                    </Td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          {quotes.length === 0 && <Empty text="Belum ada penawaran." />}
        </TableWrap>
      </Card>

      {canEdit && (
        <Card className="mt-4">
          <CardHeader title="Buat penawaran baru" sub="Satu item per penawaran di versi ini; harga total dihitung otomatis dari jumlah × harga satuan." />
          <form action={createQuotation} className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Pelanggan">
              <select name="customerId" required className={inputCls}>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </Field>
            <Field label="Produk">
              <select name="item0_product" required className={inputCls}>
                {products.filter((p) => p.type === "barang_jadi").map((p) => (
                  <option key={p.id} value={p.id}>{p.name} — Rp{p.salePrice.toLocaleString("id-ID")}</option>
                ))}
              </select>
            </Field>
            <Field label="Jumlah"><input name="item0_qty" type="number" min="1" defaultValue="1" required className={inputCls} /></Field>
            <Field label="Harga satuan (Rp)" hint="Kosongkan (0) untuk memakai harga jual produk."><input name="item0_price" type="number" min="0" className={inputCls} placeholder="Harga produk" /></Field>
            <Field label="Berlaku sampai"><input name="validUntil" type="date" className={inputCls} /></Field>
            <Field label="Catatan"><input name="notes" className={inputCls} placeholder="Mis. Termasuk ongkir" /></Field>
            <Field label="Kode voucher (opsional)" hint="Harga member & voucher dihitung saat quotation dibuat."><input name="voucherCode" className={inputCls} placeholder="Mis. LEBARAN10" /></Field>
            <Field label="Pakai poin (opsional)" hint="1 poin = Rp100. Harga member & voucher dihitung saat quotation dibuat."><input name="pointsToUse" type="number" min="0" defaultValue="0" className={inputCls} /></Field>
            <div className="sm:col-span-2 lg:col-span-3"><SubmitButton label="Simpan penawaran" /></div>
          </form>
        </Card>
      )}
    </div>
  );
}
