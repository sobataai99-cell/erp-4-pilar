import { connection } from "next/server";
import { redirect } from "next/navigation";
import { loadPurchaseOrders, loadSuppliers, rp, fmtDate } from "@/lib/data";
import { hasDb, db } from "@/db";
import * as schema from "@/db/schema";
import { canManage } from "@/lib/rbac";
import { createPurchaseReturn } from "@/app/actions-retur";
import { Card, CardHeader, PageHeader, TableWrap, Th, Td, Money, Empty, Field, inputCls, SubmitButton, NoDbNote, StatusBadge, Badge } from "@/components/ui";

type SearchParams = { po?: string; pesan?: string; detail?: string };

async function loadReturns() {
  if (!db) return [];
  try {
    const rets = await db.select().from(schema.purchaseReturns);
    const items = await db.select().from(schema.purchaseReturnItems);
    const suppliers = await loadSuppliers();
    return rets
      .sort((a, b) => b.id.localeCompare(a.id))
      .map((r) => ({
        ...r,
        supplierName: suppliers.find((s) => s.id === r.supplierId)?.name ?? r.supplierId,
        itemCount: items.filter((i) => i.returnId === r.id).reduce((s, i) => s + i.qty, 0),
        items: items.filter((i) => i.returnId === r.id),
      }));
  } catch {
    return [];
  }
}

async function submitPurchaseReturn(formData: FormData) {
  "use server";
  const poId = String(formData.get("purchaseOrderId") ?? "");
  const items: { productId: string; qty: number; price: number }[] = [];
  for (let i = 0; i < 50; i++) {
    const productId = formData.get(`item${i}_product`);
    if (productId == null) break;
    const qty = Number(formData.get(`item${i}_qty`) ?? 0);
    const price = Number(formData.get(`item${i}_price`) ?? 0);
    if (qty > 0) items.push({ productId: String(productId), qty, price });
  }
  const reason = String(formData.get("reason") ?? "").trim();
  const r = await createPurchaseReturn({ purchaseOrderId: poId, items, reason: reason || "Retur pembelian" });
  if (r.ok) redirect(`/produksi/retur-pembelian?pesan=ok&detail=${encodeURIComponent(`Retur ${r.id} dibuat — menunggu persetujuan Manajer/Direktur.`)}`);
  redirect(`/produksi/retur-pembelian?pesan=gagal&detail=${encodeURIComponent(r.error ?? "Gagal membuat retur.")}`);
}

export default async function ReturPembelianPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await connection();
  const params = await searchParams;
  const [orders, returns, canEdit] = await Promise.all([loadPurchaseOrders(), loadReturns(), canManage("Retur Pembelian")]);
  const selectedPo = orders.find((o) => o.id === params.po);
  const menunggu = returns.filter((r) => r.status === "menunggu").length;
  return (
    <div>
      <PageHeader
        title="Retur Pembelian"
        sub="Bahan/barang yang dikembalikan ke supplier. Retur dibuat di sini, lalu menunggu persetujuan Manajer/Direktur — stok dan hutang baru berubah setelah disetujui."
      />
      {!hasDb && <NoDbNote />}
      {params.pesan === "ok" && (
        <div className="mb-5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{params.detail ?? "Retur dibuat."}</div>
      )}
      {params.pesan === "gagal" && (
        <div className="mb-5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{params.detail ?? "Gagal membuat retur."}</div>
      )}

      {canEdit && hasDb && (
        <Card className="mb-4">
          <CardHeader title="Buat retur pembelian" sub="Pilih Purchase Order dulu, lalu isi jumlah barang yang dikembalikan ke supplier." />
          <form method="get" className="flex flex-wrap items-end gap-4 px-5 pt-4">
            <Field label="Purchase Order">
              <select name="po" required defaultValue={params.po ?? ""} className={inputCls}>
                <option value="" disabled>— Pilih PO —</option>
                {orders.map((o) => (
                  <option key={o.id} value={o.id}>{o.id} — {o.supplierName} — {rp(o.total)} ({o.status})</option>
                ))}
              </select>
            </Field>
            <SubmitButton label="Tampilkan item" />
          </form>
          {selectedPo && (
            <form action={submitPurchaseReturn} className="space-y-4 p-5">
              <input type="hidden" name="purchaseOrderId" value={selectedPo.id} />
              <p className="text-sm text-slate-600">
                {selectedPo.id} — {selectedPo.supplierName} — total {rp(selectedPo.total)}. Isi jumlah retur (tidak boleh melebihi jumlah di PO).
              </p>
              <TableWrap>
                <table className="w-full min-w-[520px] border-collapse">
                  <thead>
                    <tr className="border-b border-slate-100 bg-slate-50/60">
                      <Th>Produk</Th><Th>Harga</Th><Th>Jumlah di PO</Th><Th>Jumlah diretur</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedPo.items.map((it, i) => (
                      <tr key={it.productId} className="border-b border-slate-100 last:border-0">
                        <Td className="font-semibold text-slate-900">{it.productName}</Td>
                        <Td><Money value={it.price} /></Td>
                        <Td className="font-mono">{it.qty}</Td>
                        <Td>
                          <input type="hidden" name={`item${i}_product`} value={it.productId} />
                          <input type="hidden" name={`item${i}_price`} value={it.price} />
                          <input name={`item${i}_qty`} type="number" min="0" max={it.qty} defaultValue={0} className={inputCls} />
                        </Td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableWrap>
              <Field label="Alasan retur"><input name="reason" required className={inputCls} placeholder="Mis. Kayu retak, tidak sesuai pesanan" /></Field>
              <SubmitButton label="Kirim retur untuk persetujuan" />
            </form>
          )}
        </Card>
      )}

      <Card>
        <CardHeader title="Daftar retur pembelian" sub={`${returns.length} retur — ${menunggu} menunggu persetujuan.`} />
        <TableWrap>
          <table className="w-full min-w-[680px] border-collapse">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/60">
                <Th>ID</Th><Th>PO / Supplier</Th><Th>Barang</Th><Th>Nilai</Th><Th>Status</Th><Th>Diminta oleh</Th>
              </tr>
            </thead>
            <tbody>
              {returns.map((r) => (
                <tr key={r.id} className="border-b border-slate-100 last:border-0">
                  <Td className="font-mono text-xs">{r.id}<br /><span className="text-slate-400">{r.createdAt ? fmtDate(r.createdAt.toISOString().slice(0, 10)) : ""}</span></Td>
                  <Td className="font-semibold text-slate-900">{r.purchaseOrderId}<br /><span className="font-normal text-xs text-slate-500">{r.supplierName}</span><br /><span className="font-normal text-xs text-slate-400">{r.reason}</span></Td>
                  <Td>{r.itemCount} unit<br />{r.items.map((i) => <span key={i.id} className="block text-xs text-slate-500">{i.productId} × {i.qty}</span>)}</Td>
                  <Td><Money value={r.total} /></Td>
                  <Td>
                    <StatusBadge status={r.status} />
                    {r.status === "menunggu" && <div className="mt-1"><Badge tone="amber">Menunggu persetujuan Manajer/Direktur</Badge></div>}
                  </Td>
                  <Td className="text-xs">{r.requestedBy || "-"}</Td>
                </tr>
              ))}
            </tbody>
          </table>
          {returns.length === 0 && <Empty text="Belum ada retur pembelian." />}
        </TableWrap>
      </Card>
    </div>
  );
}
