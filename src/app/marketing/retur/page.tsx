import { connection } from "next/server";
import { redirect } from "next/navigation";
import { loadSalesOrders, loadCustomers, rp, fmtDate } from "@/lib/data";
import { hasDb, db } from "@/db";
import { eq } from "drizzle-orm";
import * as schema from "@/db/schema";
import { canManage } from "@/lib/rbac";
import { createSalesReturn } from "@/app/actions-retur";
import { Card, CardHeader, PageHeader, TableWrap, Th, Td, Money, Empty, Field, inputCls, SubmitButton, NoDbNote, StatusBadge, Badge } from "@/components/ui";

type SearchParams = { so?: string; pos?: string; pesan?: string; detail?: string };

async function loadReturns() {
  if (!db) return [];
  try {
    const rets = await db.select().from(schema.salesReturns);
    const items = await db.select().from(schema.salesReturnItems);
    const customers = await loadCustomers();
    return rets
      .sort((a, b) => b.id.localeCompare(a.id))
      .map((r) => ({
        ...r,
        customerName: customers.find((c) => c.id === r.customerId)?.name ?? r.customerId,
        itemCount: items.filter((i) => i.returnId === r.id).reduce((s, i) => s + i.qty, 0),
        items: items.filter((i) => i.returnId === r.id),
      }));
  } catch {
    return [];
  }
}

async function submitSalesReturn(formData: FormData) {
  "use server";
  const soId = String(formData.get("salesOrderId") ?? "");
  const items: { productId: string; qty: number; price: number; condition: "baik" | "rusak" }[] = [];
  for (let i = 0; i < 50; i++) {
    const productId = formData.get(`item${i}_product`);
    if (productId == null) break;
    const qty = Number(formData.get(`item${i}_qty`) ?? 0);
    const price = Number(formData.get(`item${i}_price`) ?? 0);
    const condition = String(formData.get(`item${i}_condition`) ?? "baik") === "rusak" ? "rusak" : "baik";
    if (qty > 0) items.push({ productId: String(productId), qty, price, condition });
  }
  const reason = String(formData.get("reason") ?? "").trim();
  const refundMethod = String(formData.get("refundMethod") ?? "kredit") === "tunai" ? "tunai" : "kredit";
  const posId = String(formData.get("posSaleId") ?? "");
  const r = await createSalesReturn(posId
    ? { posSaleId: posId, items, reason: reason || "Retur penjualan POS", refundMethod: "tunai" }
    : { salesOrderId: soId, items, reason: reason || "Retur penjualan", refundMethod });
  if (r.ok) redirect(`/marketing/retur?pesan=ok&detail=${encodeURIComponent(`Retur ${r.id} dibuat — menunggu persetujuan Manajer/Direktur.`)}`);
  redirect(`/marketing/retur?pesan=gagal&detail=${encodeURIComponent(r.error ?? "Gagal membuat retur.")}`);
}

export default async function ReturPenjualanPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await connection();
  const params = await searchParams;
  const [orders, returns, canEdit] = await Promise.all([loadSalesOrders(), loadReturns(), canManage("Retur Penjualan")]);
  const selectedSo = orders.find((o) => o.id === params.so);
  // Retur struk POS (termasuk Pelanggan Retail tanpa SO/faktur) via ?pos=POS-xxx.
  let selectedPos: { id: string; total: number; customerId: string; items: { productId: string; productName: string; qty: number; price: number }[] } | null = null;
  if (params.pos && db) {
    try {
      const [sale] = await db.select().from(schema.posSales).where(eq(schema.posSales.id, params.pos));
      if (sale) {
        const [posItems, products] = await Promise.all([
          db.select().from(schema.posSaleItems).where(eq(schema.posSaleItems.posSaleId, sale.id)),
          db.select().from(schema.products),
        ]);
        selectedPos = {
          id: sale.id, total: sale.total, customerId: sale.customerId ?? "",
          items: posItems.map((i) => ({ productId: i.productId, productName: products.find((x) => x.id === i.productId)?.name ?? i.productId, qty: i.qty, price: i.price })),
        };
      }
    } catch { selectedPos = null; }
  }
  const menunggu = returns.filter((r) => r.status === "menunggu").length;
  return (
    <div>
      <PageHeader
        title="Retur Penjualan"
        sub="Barang yang dikembalikan pelanggan. Retur dibuat di sini, lalu menunggu persetujuan Manajer/Direktur — stok, jurnal, dan piutang baru berubah setelah disetujui."
      />
      {!hasDb && <NoDbNote />}
      {params.pesan === "ok" && (
        <div className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{params.detail ?? "Retur dibuat."}</div>
      )}
      {params.pesan === "gagal" && (
        <div className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{params.detail ?? "Gagal membuat retur."}</div>
      )}

      {canEdit && hasDb && (
        <Card className="mb-3">
          <CardHeader title="Buat retur penjualan" sub="Pilih Sales Order dulu, lalu isi jumlah barang yang dikembalikan." />
          <form method="get" className="flex flex-wrap items-end gap-3 px-3 pt-3">
            <Field label="Sales Order">
              <select name="so" required defaultValue={params.so ?? ""} className={inputCls}>
                <option value="" disabled>— Pilih SO —</option>
                {orders.map((o) => (
                  <option key={o.id} value={o.id}>{o.id} — {o.customerName} — {rp(o.total)} ({o.status})</option>
                ))}
              </select>
            </Field>
            <SubmitButton label="Tampilkan item" />
          </form>
          {selectedSo && (
            <form action={submitSalesReturn} className="space-y-4 p-3">
              <input type="hidden" name="salesOrderId" value={selectedSo.id} />
              <p className="text-sm text-slate-600">
                {selectedSo.id} — {selectedSo.customerName} — total {rp(selectedSo.total)}. Isi jumlah retur (tidak boleh melebihi jumlah di SO).
              </p>
              <TableWrap>
                <table className="w-full min-w-[520px] border-collapse">
                  <thead>
                    <tr className="border-b border-slate-100 bg-slate-50/60">
                      <Th>Produk</Th><Th>Harga</Th><Th>Jumlah di SO</Th><Th>Jumlah diretur</Th><Th>Kondisi</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedSo.items.map((it, i) => (
                      <tr key={it.productId} className="border-b border-slate-100 last:border-0">
                        <Td className="font-semibold text-slate-900">{it.productName}</Td>
                        <Td><Money value={it.price} /></Td>
                        <Td className="font-mono">{it.qty}</Td>
                        <Td>
                          <input type="hidden" name={`item${i}_product`} value={it.productId} />
                          <input type="hidden" name={`item${i}_price`} value={it.price} />
                          <input name={`item${i}_qty`} type="number" min="0" max={it.qty} defaultValue={0} className={inputCls} />
                        </Td>
                        <Td>
                          <select name={`item${i}_condition`} className={inputCls}>
                            <option value="baik">Baik — kembali ke stok</option>
                            <option value="rusak">Rusak — tidak kembali ke stok</option>
                          </select>
                        </Td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableWrap>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Alasan retur"><input name="reason" required className={inputCls} placeholder="Mis. Meja cacat, kaki goyang" /></Field>
                <Field label="Cara refund" hint="Kredit = kurangi piutang pelanggan. Tunai = kembalikan uang tunai.">
                  <select name="refundMethod" className={inputCls}>
                    <option value="kredit">Kredit (kurangi piutang)</option>
                    <option value="tunai">Tunai (kembalikan uang)</option>
                  </select>
                </Field>
              </div>
              <SubmitButton label="Kirim retur untuk persetujuan" />
            </form>
          )}
          {selectedPos && (
            <form action={submitSalesReturn} className="space-y-4 p-3">
              <input type="hidden" name="posSaleId" value={selectedPos.id} />
              <p className="text-sm text-slate-600">
                Retur struk POS {selectedPos.id} — {selectedPos.customerId || "Pelanggan Retail"} — total {rp(selectedPos.total)}.
                Refund kembali ke akun asal pembayaran kasir. Isi jumlah retur (kumulatif tidak boleh melebihi struk).
              </p>
              <TableWrap>
                <table className="w-full min-w-[520px] border-collapse">
                  <thead>
                    <tr className="border-b border-slate-100 bg-slate-50/60">
                      <Th>Produk</Th><Th>Harga</Th><Th>Jumlah di struk</Th><Th>Jumlah diretur</Th><Th>Kondisi</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedPos.items.map((it, i) => (
                      <tr key={it.productId} className="border-b border-slate-100 last:border-0">
                        <Td className="font-semibold text-slate-900">{it.productName}</Td>
                        <Td><Money value={it.price} /></Td>
                        <Td className="font-mono">{it.qty}</Td>
                        <Td>
                          <input type="hidden" name={`item${i}_product`} value={it.productId} />
                          <input type="hidden" name={`item${i}_price`} value={it.price} />
                          <input name={`item${i}_qty`} type="number" min="0" max={it.qty} defaultValue={0} className={inputCls} />
                        </Td>
                        <Td>
                          <select name={`item${i}_condition`} className={inputCls}>
                            <option value="baik">Baik — kembali ke stok</option>
                            <option value="rusak">Rusak — tidak kembali ke stok</option>
                          </select>
                        </Td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableWrap>
              <Field label="Alasan retur"><input name="reason" required className={inputCls} placeholder="Mis. Barang cacat, salah ambil" /></Field>
              <SubmitButton label="Kirim retur POS untuk persetujuan" />
            </form>
          )}
        </Card>
      )}

      <Card>
        <CardHeader title="Daftar retur penjualan" sub={`${returns.length} retur — ${menunggu} menunggu persetujuan.`} />
        <TableWrap>
          <table className="w-full min-w-[680px] border-collapse">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/60">
                <Th>ID</Th><Th>SO / Pelanggan</Th><Th>Barang</Th><Th>Refund</Th><Th>Cara</Th><Th>Status</Th><Th>Diminta oleh</Th>
              </tr>
            </thead>
            <tbody>
              {returns.map((r) => (
                <tr key={r.id} className="border-b border-slate-100 last:border-0">
                  <Td className="font-mono text-xs">{r.id}<br /><span className="text-slate-400">{r.createdAt ? fmtDate(new Date(r.createdAt).toISOString().slice(0, 10)) : ""}</span></Td>
                  <Td className="font-semibold text-slate-900">{r.posSaleId ? `POS ${r.posSaleId}` : r.salesOrderId}{r.status === "selesai" && <span className="ml-1 rounded bg-amber-500 px-1.5 py-0.5 text-[10px] font-bold text-white">RETUR</span>}<br /><span className="font-normal text-xs text-slate-500">{r.customerName}</span><br /><span className="font-normal text-xs text-slate-400">{r.reason}</span></Td>
                  <Td>{r.itemCount} unit<br />{r.items.map((i) => <span key={i.id} className="block text-xs text-slate-500">{i.productId} × {i.qty} ({i.condition})</span>)}</Td>
                  <Td><Money value={r.refundTotal} /></Td>
                  <Td>{r.refundMethod === "tunai" ? "Tunai" : "Kredit"}</Td>
                  <Td>
                    <StatusBadge status={r.status} />
                    {r.status === "menunggu" && <div className="mt-1"><Badge tone="amber">Menunggu persetujuan Manajer/Direktur</Badge></div>}
                  </Td>
                  <Td className="text-xs">{r.requestedBy || "-"}</Td>
                </tr>
              ))}
            </tbody>
          </table>
          {returns.length === 0 && <Empty text="Belum ada retur penjualan." />}
        </TableWrap>
      </Card>
    </div>
  );
}
