import { connection } from "next/server";
import Link from "next/link";
import { loadProducts, loadStock } from "@/lib/data";
import { hasDb } from "@/db";
import { Card, CardHeader, PageHeader, Stat, TableWrap, Th, Td, Empty, NoDbNote } from "@/components/ui";

export default async function InventoryPage() {
  await connection();
  const [stock, products] = await Promise.all([loadStock(), loadProducts()]);
  const low = stock.filter((s) => {
    const p = products.find((x) => x.id === s.productId);
    return p && s.qty <= p.minStock;
  });
  return (
    <div>
      <PageHeader title="Inventory & Gudang" sub="Stok bahan dan barang jadi per gudang, batch FEFO, dan kartu stok." />
      {!hasDb && <NoDbNote />}
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Stat label="Baris stok" value={String(stock.length)} sub="produk × gudang" />
        <Stat label="Stok menipis" value={String(low.length)} sub="di bawah stok minimum" />
        <Stat label="Total unit" value={String(stock.reduce((s, x) => s + x.qty, 0))} sub="semua gudang" />
      </div>
      <Card>
        <CardHeader title="Ringkasan stok" sub="Detail batch, transfer gudang, dan penyesuaian di halaman stok." action={<Link href="/produksi/stock" className="rounded-xl bg-blue-800 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-900">Buka Inventory & Gudang</Link>} />
        <TableWrap>
          <table className="w-full min-w-[560px] border-collapse">
            <thead><tr className="border-b border-slate-100 bg-slate-50/60"><Th>Produk</Th><Th>Gudang</Th><Th>Stok</Th><Th>Minimum</Th></tr></thead>
            <tbody>
              {stock.slice(0, 50).map((s, i) => {
                const p = products.find((x) => x.id === s.productId);
                return (
                  <tr key={i} className="border-b border-slate-100 last:border-0">
                    <Td className="font-semibold text-slate-900">{p?.name ?? s.productId} <span className="text-xs font-normal text-slate-400">{s.productId}</span></Td>
                    <Td>{s.warehouse}</Td>
                    <Td className={p && s.qty <= p.minStock ? "font-bold text-rose-700" : ""}>{s.qty} {p?.unit ?? ""}</Td>
                    <Td>{p?.minStock ?? "—"}</Td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {stock.length === 0 && <Empty text="Belum ada stok tercatat." />}
        </TableWrap>
      </Card>
    </div>
  );
}
