import { connection } from "next/server";
import { loadStock, loadStockMoves, loadProducts } from "@/lib/data";
import { hasDb } from "@/db";
import { canManage } from "@/lib/rbac";
import { adjustStockAction } from "@/app/actions";
import { Card, CardHeader, PageHeader, TableWrap, Th, Td, Empty, Field, inputCls, SubmitButton, NoDbNote, Badge } from "@/components/ui";

export default async function StockPage() {
  await connection();
  const [stock, moves, products, canEdit] = await Promise.all([
    loadStock(),
    loadStockMoves(),
    loadProducts(),
    canManage("Inventory & Gudang"),
  ]);
  return (
    <div>
      <PageHeader title="Inventory & Gudang" sub="Stok bahan dan barang jadi per gudang. Stok tidak pernah diubah manual sembarangan — setiap perubahan tercatat sebagai mutasi (masuk/keluar)." />
      {!hasDb && <NoDbNote />}
      <Card>
        <CardHeader title="Stok saat ini" sub={`${stock.length} item tercatat.`} />
        <TableWrap>
          <table className="w-full min-w-[640px] border-collapse">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/60">
                <Th>Produk</Th><Th>Gudang</Th><Th>Stok</Th><Th>Minimum</Th><Th>Status</Th>
              </tr>
            </thead>
            <tbody>
              {stock.map((s) => (
                <tr key={`${s.productId}-${s.warehouse}`} className="border-b border-slate-100 last:border-0">
                  <Td className="font-semibold text-slate-900">{s.productName}<br /><span className="font-normal text-xs text-slate-500">{s.unit}</span></Td>
                  <Td>{s.warehouse}</Td>
                  <Td className="font-mono font-semibold">{s.qty}</Td>
                  <Td className="font-mono text-slate-500">{s.minStock}</Td>
                  <Td>{s.qty <= s.minStock ? <Badge tone="amber">Stok kritis — pesan lagi</Badge> : <Badge tone="emerald">Aman</Badge>}</Td>
                </tr>
              ))}
            </tbody>
          </table>
          {stock.length === 0 && <Empty text="Belum ada stok." />}
        </TableWrap>
      </Card>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Mutasi terakhir" sub="Riwayat masuk/keluar stok." />
          <ul className="space-y-2 px-5 py-4 text-sm">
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
            <form action={adjustStockAction} className="space-y-4 p-5">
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
    </div>
  );
}
