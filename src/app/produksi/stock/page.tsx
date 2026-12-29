import { connection } from "next/server";
import { redirect } from "next/navigation";
import { loadStock, loadStockMoves, loadProducts, fmtDate } from "@/lib/data";
import { hasDb, db } from "@/db";
import * as schema from "@/db/schema";
import { canManage } from "@/lib/rbac";
import { adjustStockAction } from "@/app/actions";
import { transferStockAction } from "@/app/actions-inventory";
import { getBatches, expiringBatches } from "@/lib/inventory";
import { Card, CardHeader, PageHeader, TableWrap, Th, Td, Empty, Field, inputCls, SubmitButton, NoDbNote, Badge } from "@/components/ui";
import { AutoSelect } from "@/components/AutoFilter";

type SearchParams = { gudang?: string; pesan?: string; detail?: string };

async function loadWarehouses(): Promise<string[]> {
  if (!db) return ["Gudang Utama", "Gudang Bahan"];
  try {
    const rows = await db.select().from(schema.warehouses);
    if (rows.length > 0) return rows.map((w) => w.name);
  } catch {
    /* fallback */
  }
  return ["Gudang Utama", "Gudang Bahan"];
}

async function loadSerials() {
  if (!db) return [];
  try {
    const rows = await db.select().from(schema.serialNumbers);
    const prods = await db.select().from(schema.products);
    return rows
      .filter((s) => prods.find((p) => p.id === s.productId)?.isSerialized)
      .sort((a, b) => a.id - b.id)
      .map((s) => ({
        ...s,
        productName: prods.find((p) => p.id === s.productId)?.name ?? s.productId,
      }));
  } catch {
    return [];
  }
}

async function submitTransfer(formData: FormData) {
  "use server";
  const productId = String(formData.get("productId") ?? "");
  const qty = Number(formData.get("qty") ?? 0);
  const fromWarehouse = String(formData.get("fromWarehouse") ?? "");
  const toWarehouse = String(formData.get("toWarehouse") ?? "");
  const r = await transferStockAction(productId, qty, fromWarehouse, toWarehouse);
  if (r.ok) redirect(`/produksi/stock?pesan=ok&detail=${encodeURIComponent(`Stok ${qty} unit ${productId} dipindah dari ${fromWarehouse} ke ${toWarehouse}.`)}`);
  redirect(`/produksi/stock?pesan=gagal&detail=${encodeURIComponent(r.error ?? "Gagal memindah stok.")}`);
}

export default async function StockPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await connection();
  const params = await searchParams;
  const [stock, moves, products, canEdit, warehouses, expiring, serials] = await Promise.all([
    loadStock(),
    loadStockMoves(),
    loadProducts(),
    canManage("Inventory & Gudang"),
    loadWarehouses(),
    expiringBatches(30),
    loadSerials(),
  ]);
  const gudangFilter = params.gudang && params.gudang !== "semua" ? params.gudang : "";
  const shown = gudangFilter ? stock.filter((s) => s.warehouse === gudangFilter) : stock;
  // Batch per produk (untuk baris yang ditampilkan).
  const batchesByKey = new Map<string, Awaited<ReturnType<typeof getBatches>>>();
  for (const s of shown) {
    batchesByKey.set(`${s.productId}|${s.warehouse}`, await getBatches(s.productId, s.warehouse));
  }
  const serializedProducts = products.filter((p) => (p as { isSerialized?: boolean }).isSerialized);
  return (
    <div>
      <PageHeader title="Inventory & Gudang" sub="Stok bahan dan barang jadi per gudang. Stok tidak pernah diubah manual sembarangan — setiap perubahan tercatat sebagai mutasi (masuk/keluar)." />
      {!hasDb && <NoDbNote />}
      {params.pesan === "ok" && (
        <div className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{params.detail ?? "Berhasil."}</div>
      )}
      {params.pesan === "gagal" && (
        <div className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{params.detail ?? "Gagal."}</div>
      )}

      {expiring.length > 0 && (
        <Card className="mb-3 border-amber-200">
          <CardHeader title="Segera kadaluarsa (< 30 hari)" sub="Batch di bawah ini mendekati tanggal kadaluarsa — pakai dulu (FEFO sudah mengambil batch terdekat kadaluarsanya)." />
          <ul className="space-y-2 px-3 py-2.5 text-sm">
            {expiring.map((b) => (
              <li key={b.id} className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-slate-700">
                  <span className="font-semibold text-slate-900">{b.productName}</span> — batch <span className="font-mono text-xs">{b.batchNo}</span> ({b.warehouse}), kadaluarsa {fmtDate(b.expiryDate)} — {b.qty} unit
                </span>
                {b.daysLeft < 0 ? (
                  <Badge tone="rose">Sudah kadaluarsa {Math.abs(b.daysLeft)} hari lalu</Badge>
                ) : b.daysLeft <= 7 ? (
                  <Badge tone="rose">{b.daysLeft} hari lagi</Badge>
                ) : (
                  <Badge tone="amber">{b.daysLeft} hari lagi</Badge>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card>
        <CardHeader
          title="Stok saat ini"
          sub={`${shown.length} item tercatat${gudangFilter ? ` di ${gudangFilter}` : " di semua gudang"}.`}
          action={
            <form method="get" className="flex items-center gap-2">
              <AutoSelect name="gudang" defaultValue={params.gudang ?? "semua"} className={inputCls} ariaLabel="Filter gudang">
                <option value="semua">Semua gudang</option>
                {warehouses.map((w) => (
                  <option key={w} value={w}>{w}</option>
                ))}
              </AutoSelect>
            </form>
          }
        />
        <TableWrap>
          <table className="w-full min-w-[640px] border-collapse">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/60">
                <Th>Produk</Th><Th>Gudang</Th><Th>Stok</Th><Th>Minimum</Th><Th>Status</Th>
              </tr>
            </thead>
            <tbody>
              {shown.map((s) => {
                const batches = batchesByKey.get(`${s.productId}|${s.warehouse}`) ?? [];
                return [
                  <tr key={`${s.productId}-${s.warehouse}`} className="border-b border-slate-100">
                    <Td className="font-semibold text-slate-900">{s.productName}<br /><span className="font-normal text-xs text-slate-500">{s.unit} · rata-rata Rp{Math.round(s.avgCostPrice).toLocaleString("id-ID")}/unit</span></Td>
                    <Td>{s.warehouse}</Td>
                    <Td className="font-mono font-semibold">{s.qty}</Td>
                    <Td className="font-mono text-slate-500">{s.minStock}</Td>
                    <Td>{s.qty <= s.minStock ? <Badge tone="amber">Stok kritis — pesan lagi</Badge> : <Badge tone="emerald">Aman</Badge>}</Td>
                  </tr>,
                  <tr key={`${s.productId}-${s.warehouse}-batch`} className="border-b border-slate-100 bg-slate-50/40 last:border-0">
                    <td colSpan={5} className="px-4 py-2 text-xs text-slate-600">
                      {batches.length === 0 ? (
                        <span className="text-slate-400">Belum ada batch tercatat untuk produk ini di gudang ini.</span>
                      ) : (
                        batches.map((b) => (
                          <span key={b.id} className="mr-3 inline-block">
                            Batch <span className="font-mono font-semibold">{b.batchNo}</span>
                            {b.expiryDate ? ` — kadaluarsa ${fmtDate(b.expiryDate)}` : " — tanpa kadaluarsa"} — {b.qty} unit
                          </span>
                        ))
                      )}
                    </td>
                  </tr>,
                ];
              })}
            </tbody>
          </table>
          {shown.length === 0 && <Empty text="Belum ada stok untuk filter ini." />}
        </TableWrap>
      </Card>

      {serializedProducts.length > 0 && (
        <Card className="mt-3">
          <CardHeader title="Nomor seri (produk serialized)" sub="Satu unit = satu nomor seri. Nomor yang sudah terjual tercatat referensi penjualannya." />
          <TableWrap>
            <table className="w-full min-w-[520px] border-collapse">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/60">
                  <Th>Produk</Th><Th>Nomor seri</Th><Th>Status</Th><Th>Referensi</Th>
                </tr>
              </thead>
              <tbody>
                {serials.map((s) => (
                  <tr key={s.id} className="border-b border-slate-100 last:border-0">
                    <Td className="font-semibold text-slate-900">{s.productName}</Td>
                    <Td className="font-mono text-xs">{s.serialNo}</Td>
                    <Td>
                      {s.status === "tersedia" ? <Badge tone="emerald">Tersedia</Badge> : s.status === "terjual" ? <Badge tone="stone">Terjual</Badge> : <Badge tone="rose">Rusak</Badge>}
                    </Td>
                    <Td className="text-xs">{s.refType ? `${s.refType} ${s.refId}` : "—"}</Td>
                  </tr>
                ))}
              </tbody>
            </table>
            {serials.length === 0 && <Empty text="Belum ada nomor seri tercatat untuk produk serialized." />}
          </TableWrap>
        </Card>
      )}

      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        <Card>
          <CardHeader title="Mutasi terakhir" sub="Riwayat masuk/keluar stok." />
          <ul className="space-y-2 px-3 py-2.5 text-sm">
            {moves.slice(-8).reverse().map((m, i) => (
              <li key={`${m.productId}-${m.refType}-${m.refId}-${i}`} className="flex items-center justify-between gap-2">
                <span className="text-slate-700">{products.find((p) => p.id === m.productId)?.name ?? m.productId} — {m.note} ({m.refType} {m.refId})</span>
                <span className={`font-mono text-xs font-semibold ${m.type === "masuk" ? "text-emerald-700" : "text-rose-700"}`}>
                  {m.type === "masuk" ? "+" : "-"}{m.qty}
                </span>
              </li>
            ))}
            {moves.length === 0 && <li className="py-3 text-center text-xs text-slate-400">Belum ada mutasi.</li>}
          </ul>
        </Card>
        {canEdit && (
          <Card>
            <CardHeader title="Penyesuaian stok" sub="Untuk opname / koreksi. Alasan wajib ditulis agar tercatat di mutasi." />
            <form action={adjustStockAction} className="space-y-4 p-3">
              <Field label="Produk">
                <select name="productId" required className={inputCls}>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </Field>
              <Field label="Perubahan jumlah" hint="Angka positif = tambah stok, negatif = kurangi stok.">
                <input name="qtyChange" type="number" required className={inputCls} placeholder="Mis. 10 atau -5" />
              </Field>
              <Field label="Alasan"><input name="reason" required className={inputCls} placeholder="Mis. Opname 5 Des 2026" /></Field>
              <SubmitButton label="Simpan penyesuaian" />
            </form>
          </Card>
        )}
      </div>

      {canEdit && hasDb && (
        <Card className="mt-3">
          <CardHeader title="Transfer stok antar gudang" sub="Stok diambil dari gudang asal memakai FEFO (batch terdekat kadaluarsa dulu) dan masuk ke gudang tujuan dengan nomor batch yang sama." />
          <form action={submitTransfer} className="grid gap-3 p-3 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Produk">
              <select name="productId" required className={inputCls}>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </Field>
            <Field label="Gudang asal">
              <select name="fromWarehouse" required className={inputCls}>
                {warehouses.map((w) => (
                  <option key={w} value={w}>{w}</option>
                ))}
              </select>
            </Field>
            <Field label="Gudang tujuan">
              <select name="toWarehouse" required className={inputCls}>
                {warehouses.map((w) => (
                  <option key={w} value={w}>{w}</option>
                ))}
              </select>
            </Field>
            <Field label="Jumlah"><input name="qty" type="number" min="1" required className={inputCls} placeholder="0" /></Field>
            <div className="sm:col-span-2 lg:col-span-4"><SubmitButton label="Pindah stok" /></div>
          </form>
        </Card>
      )}
    </div>
  );
}
