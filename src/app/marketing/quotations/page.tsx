import { connection } from "next/server";
import { loadQuotations, loadCustomers, loadProducts, loadLeads, loadEmployees } from "@/lib/data";
import { CHANNELS, stageLabel } from "@/lib/catalog";
import { SalesSelect } from "@/components/SalesSelect";
import { loadSalesOptions, currentLoginSalesSelection, salesAssignmentLabel } from "@/lib/sales";
import { hasDb } from "@/db";
import { canManage } from "@/lib/rbac";
import { createQuotation, setQuotationStatus } from "@/app/actions";
import { Card, CardHeader, PageHeader, TableWrap, Th, Td, StatusBadge, Money, Empty, Field, inputCls, SubmitButton, NoDbNote, RowButton } from "@/components/ui";

async function setStatus(formData: FormData) {
  "use server";
  await setQuotationStatus(String(formData.get("quotationId")), String(formData.get("status")));
}

export default async function QuotationsPage({ searchParams }: { searchParams: Promise<{ lead?: string }> }) {
  const sp = await searchParams;
  await connection();
  const [quotes, customers, products, canEdit, leads, employees, salesOptions, defaultSales] = await Promise.all([
    loadQuotations(),
    loadCustomers(),
    loadProducts(),
    canManage("Quotation & Penawaran"),
    loadLeads(),
    loadEmployees(),
    loadSalesOptions(),
    currentLoginSalesSelection(),
  ]);
  const employeeById = new Map(employees.map((e) => [e.id, e]));
  const leadById = new Map(leads.map((l) => [l.id, l]));
  return (
    <div>
      <PageHeader title="Quotation & Penawaran" sub="Penawaran boleh menempel ke lead dulu — ID customer baru lahir saat deal menjadi Sales Order. Sales mengikuti penanggung jawab lead." />
      {!hasDb && <NoDbNote />}
      {canEdit && (
        <Card className="mb-4">
          <CardHeader title="Buat penawaran baru" sub="Pilih lead ATAU customer (lead yang sudah terhubung customer otomatis memakai customer-nya). Satu item per penawaran di versi ini." />
          <form action={createQuotation} className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Lead (calon pelanggan)" hint="Bila lead dipilih, customer boleh dikosongkan dan sales mengikuti lead.">
              <select name="leadId" defaultValue={sp.lead ?? ""} className={inputCls}>
                <option value="">— tanpa lead / langsung customer —</option>
                {leads.map((l) => (
                  <option key={l.id} value={l.id}>{l.name} ({l.id}) · {stageLabel(l.stage)} · Sales: {salesAssignmentLabel(l, l.salesEmployeeId ? employeeById.get(l.salesEmployeeId)?.name : null)}{l.customerId ? ` · Customer ${l.customerId}` : ""}</option>
                ))}
              </select>
            </Field>
            <Field label="Customer" hint="Kosongkan bila penawaran menempel ke lead yang belum jadi customer.">
              <select name="customerId" defaultValue="" className={inputCls}>
                <option value="">— belum customer / ikut lead —</option>
                {customers.filter((c) => c.id !== "CUST-RETAIL").map((c) => (
                  <option key={c.id} value={c.id}>{c.name} ({c.id})</option>
                ))}
              </select>
            </Field>
            <Field label="Sales" hint="Wajib bila tanpa lead atau lead lama belum tercatat sales-nya. Bila lead sudah punya sales/Tanpa sales, pilihan ini diabaikan.">
              <SalesSelect options={salesOptions} defaultValue={defaultSales} required={false} className={inputCls} />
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
            <Field label="Channel" hint="Kosongkan untuk mewarisi channel lead.">
              <select name="channel" defaultValue="" className={inputCls}>
                <option value="">— ikuti lead —</option>
                {CHANNELS.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </Field>
            <Field label="Berlaku sampai"><input name="validUntil" type="date" className={inputCls} /></Field>
            <Field label="Catatan"><input name="notes" className={inputCls} placeholder="Mis. Termasuk ongkir" /></Field>
            <Field label="Kode voucher (opsional)" hint="Harga member & voucher dihitung saat quotation dibuat."><input name="voucherCode" className={inputCls} placeholder="Mis. LEBARAN10" /></Field>
            <Field label="Pakai poin (opsional)" hint="1 poin = Rp100. Harga member & voucher dihitung saat quotation dibuat."><input name="pointsToUse" type="number" min="0" defaultValue="0" className={inputCls} /></Field>
            <div className="sm:col-span-2 lg:col-span-3"><SubmitButton label="Simpan penawaran" /></div>
          </form>
        </Card>
      )}
      <Card>
        <CardHeader title="Semua penawaran" sub={`${quotes.length} quotation tercatat.`} />
        <TableWrap>
          <table className="w-full min-w-[900px] border-collapse">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/60">
                <Th>ID</Th><Th>Lead / Customer</Th><Th>Sales</Th><Th>Isi</Th><Th>Total</Th><Th>Status</Th>
                {canEdit && <Th>Aksi</Th>}
              </tr>
            </thead>
            <tbody>
              {quotes.map((q) => (
                <tr key={q.id} className="border-b border-slate-100 last:border-0">
                  <Td className="font-mono text-xs">{q.id}<br /><span className="text-slate-400">berlaku s/d {q.validUntil}</span></Td>
                  <Td className="font-semibold text-slate-900">
                    {q.customerName}
                    <br /><span className="font-normal text-xs text-slate-500">
                      {q.leadId ? `Lead ${q.leadId}${leadById.get(q.leadId) ? ` · ${stageLabel(leadById.get(q.leadId)!.stage)}` : ""}` : "Tanpa lead"}
                      {q.customerId ? ` · Customer ${q.customerId}` : " · customer belum lahir"}
                    </span>
                  </Td>
                  <Td className="whitespace-nowrap text-xs">{salesAssignmentLabel(q, q.salesEmployeeId ? employeeById.get(q.salesEmployeeId)?.name : null)}</Td>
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

    </div>
  );
}
