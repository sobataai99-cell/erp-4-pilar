import { connection } from "next/server";
import { loadProducts, loadBom } from "@/lib/data";
import { hasDb } from "@/db";
import { canManage } from "@/lib/rbac";
import { createProduct } from "@/app/actions";
import { Card, CardHeader, PageHeader, TableWrap, Th, Td, Money, Empty, Field, inputCls, SubmitButton, NoDbNote } from "@/components/ui";

export default async function ProductsPage() {
  await connection();
  const [products, bom, canEdit] = await Promise.all([loadProducts(), loadBom(), canManage("Master Produk & BOM")]);
  const bomByProduct = new Map<string, typeof bom>();
  for (const b of bom) {
    const list = bomByProduct.get(b.productId) ?? [];
    list.push(b);
    bomByProduct.set(b.productId, list);
  }
  const materials = products.filter((p) => p.type === "bahan");
  return (
    <div>
      <PageHeader title="Master Produk & BOM" sub="Daftar produk jadi dan bahan baku, beserta resepnya (BOM): 1 meja = 4 kaki + 1 papan atas + 12 sekrup + cat." />
      {!hasDb && <NoDbNote />}
      <Card>
        <CardHeader title="Produk jadi & bahan baku" sub={`${products.length} produk tercatat.`} />
        <TableWrap>
          <table className="w-full min-w-[640px] border-collapse">
            <thead>
              <tr className="border-b border-stone-100 bg-stone-50/60">
                <Th>Kode</Th><Th>Nama</Th><Th>Jenis</Th><Th>Harga jual</Th><Th>HPP</Th><Th>Resep (BOM)</Th>
              </tr>
            </thead>
            <tbody>
              {products.map((p) => (
                <tr key={p.id} className="border-b border-stone-100 last:border-0">
                  <Td className="font-mono text-xs">{p.id}</Td>
                  <Td className="font-semibold text-stone-900">{p.name}<br /><span className="font-normal text-xs text-stone-500">{p.unit}</span></Td>
                  <Td>{p.type === "barang_jadi" ? "Barang jadi" : p.type === "bahan" ? "Bahan baku" : "Jasa"}</Td>
                  <Td><Money value={p.salePrice} /></Td>
                  <Td><Money value={p.costPrice} /></Td>
                  <Td className="text-xs leading-relaxed">
                    {(bomByProduct.get(p.id) ?? []).map((b) => {
                      const mat = materials.find((m) => m.id === b.materialId);
                      return <div key={`${b.productId}-${b.materialId}`}>{b.qty} {mat?.unit ?? ""} {mat?.name ?? b.materialId}</div>;
                    })}
                    {(bomByProduct.get(p.id) ?? []).length === 0 && <span className="text-stone-400">—</span>}
                  </Td>
                </tr>
              ))}
            </tbody>
          </table>
          {products.length === 0 && <Empty text="Belum ada produk." />}
        </TableWrap>
      </Card>
      {canEdit && (
        <Card className="mt-4">
          <CardHeader title="Tambah produk" sub="BOM (resep) produk baru ditambahkan lewat data master perusahaan." />
          <form action={createProduct} className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Kode produk" hint="Mis. PRD-MEJA-02 — huruf besar, tanpa spasi."><input name="id" required className={inputCls} placeholder="PRD-..." /></Field>
            <Field label="Nama produk"><input name="name" required className={inputCls} placeholder="Mis. Meja Kayu" /></Field>
            <Field label="Jenis">
              <select name="type" className={inputCls}>
                <option value="barang_jadi">Barang jadi</option>
                <option value="bahan">Bahan baku</option>
                <option value="jasa">Jasa</option>
              </select>
            </Field>
            <Field label="Satuan"><input name="unit" className={inputCls} placeholder="pcs / rim / liter" defaultValue="pcs" /></Field>
            <Field label="Harga jual (Rp)"><input name="salePrice" type="number" min="0" className={inputCls} placeholder="0" /></Field>
            <Field label="HPP / harga pokok (Rp)"><input name="costPrice" type="number" min="0" className={inputCls} placeholder="0" /></Field>
            <div className="sm:col-span-2 lg:col-span-3"><SubmitButton label="Simpan produk" /></div>
          </form>
        </Card>
      )}
    </div>
  );
}
