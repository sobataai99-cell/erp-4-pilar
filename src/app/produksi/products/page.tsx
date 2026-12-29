import { connection } from "next/server";
import { redirect } from "next/navigation";
import { loadProducts, loadBom, loadIncomeStreams } from "@/lib/data";
import { hasDb } from "@/db";
import { canManage } from "@/lib/rbac";
import { createProduct } from "@/app/actions";
import { updateProductTax } from "@/app/actions-inventory";
import { Card, CardHeader, PageHeader, TableWrap, Th, Td, Money, Empty, Field, inputCls, SubmitButton, NoDbNote, Badge } from "@/components/ui";

type TaxClass = "kena_ppn" | "non_ppn" | "bebas_ppn";

async function submitProductTax(formData: FormData) {
  "use server";
  const productId = String(formData.get("productId") ?? "");
  const barcode = String(formData.get("barcode") ?? "");
  const taxClass = String(formData.get("taxClass") ?? "kena_ppn") as TaxClass;
  const isSerialized = String(formData.get("isSerialized") ?? "tidak") === "ya";
  const r = await updateProductTax(productId, barcode, taxClass, isSerialized);
  if (r.ok) redirect(`/produksi/products?pesan=ok&detail=${encodeURIComponent(`Produk ${productId} diperbarui.`)}`);
  redirect(`/produksi/products?pesan=gagal&detail=${encodeURIComponent(r.error ?? "Gagal memperbarui produk.")}`);
}

const TAX_LABEL: Record<TaxClass, string> = { kena_ppn: "Kena PPn", non_ppn: "Non PPn", bebas_ppn: "Bebas PPn" };

export default async function ProductsPage({ searchParams }: { searchParams: Promise<{ pesan?: string; detail?: string }> }) {
  await connection();
  const params = await searchParams;
  const [products, bom, canEdit, streams] = await Promise.all([loadProducts(), loadBom(), canManage("Master Produk & BOM"), loadIncomeStreams()]);
  type EnrichedProduct = (typeof products)[number] & { barcode: string; taxClass: TaxClass; isSerialized: boolean };
  const enriched = products as EnrichedProduct[];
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
      {params.pesan === "ok" && (
        <div className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{params.detail ?? "Berhasil."}</div>
      )}
      {params.pesan === "gagal" && (
        <div className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{params.detail ?? "Gagal."}</div>
      )}
      <Card>
        <CardHeader title="Produk jadi & bahan baku" sub={`${products.length} produk tercatat.`} />
        <TableWrap>
          <table className="w-full min-w-[760px] border-collapse">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/60">
                <Th>Kode</Th><Th>Nama</Th><Th>Jenis</Th><Th>Harga jual</Th><Th>HPP rata-rata</Th><Th>Barcode</Th><Th>Klasifikasi pajak</Th><Th>Serialized</Th><Th>Resep (BOM)</Th>
              </tr>
            </thead>
            <tbody>
              {enriched.map((p) => (
                <tr key={p.id} className="border-b border-slate-100 last:border-0">
                  <Td className="font-mono text-xs">{p.id}</Td>
                  <Td className="font-semibold text-slate-900">{p.name}<br /><span className="font-normal text-xs text-slate-500">{p.unit}</span></Td>
                  <Td>{p.type === "barang_jadi" ? "Barang jadi" : p.type === "bahan" ? "Bahan baku" : "Jasa"}</Td>
                  <Td><Money value={p.salePrice} /></Td>
                  <Td><Money value={Math.round(p.avgCostPrice ?? p.costPrice)} /><br /><span className="text-xs text-slate-500">master Rp{p.costPrice.toLocaleString("id-ID")}</span></Td>
                  <Td className="font-mono text-xs">{p.barcode || "—"}</Td>
                  <Td>{TAX_LABEL[p.taxClass] ?? "Kena PPn"}</Td>
                  <Td>{p.isSerialized ? <Badge tone="sky">Ya — bernomor seri</Badge> : <span className="text-slate-400">Tidak</span>}</Td>
                  <Td className="text-xs leading-relaxed">
                    {(bomByProduct.get(p.id) ?? []).map((b) => {
                      const mat = materials.find((m) => m.id === b.materialId);
                      return <div key={`${b.productId}-${b.materialId}`}>{b.qty} {mat?.unit ?? ""} {mat?.name ?? b.materialId}</div>;
                    })}
                    {(bomByProduct.get(p.id) ?? []).length === 0 && <span className="text-slate-400">—</span>}
                  </Td>
                </tr>
              ))}
            </tbody>
          </table>
          {products.length === 0 && <Empty text="Belum ada produk." />}
        </TableWrap>
      </Card>
      {canEdit && hasDb && (
        <Card className="mt-3">
          <CardHeader title="Ubah barcode, pajak & nomor seri" sub="Barcode dipakai pencarian cepat di kasir (POS). Klasifikasi pajak menentukan PPn di faktur. Produk serialized memakai satu nomor seri per unit." />
          <form action={submitProductTax} className="grid gap-3 p-3 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Produk">
              <select name="productId" required className={inputCls}>
                {enriched.map((p) => (
                  <option key={p.id} value={p.id}>{p.name} ({p.id})</option>
                ))}
              </select>
            </Field>
            <Field label="Barcode" hint="Boleh kosong bila produk tidak punya barcode."><input name="barcode" className={inputCls} placeholder="Mis. 8991234567890" /></Field>
            <Field label="Klasifikasi pajak">
              <select name="taxClass" className={inputCls}>
                <option value="kena_ppn">Kena PPn</option>
                <option value="non_ppn">Non PPn</option>
                <option value="bebas_ppn">Bebas PPn</option>
              </select>
            </Field>
            <Field label="Bernomor seri (serialized)">
              <select name="isSerialized" className={inputCls}>
                <option value="tidak">Tidak</option>
                <option value="ya">Ya — satu unit satu nomor seri</option>
              </select>
            </Field>
            <div className="sm:col-span-2 lg:col-span-4"><SubmitButton label="Simpan perubahan" /></div>
          </form>
        </Card>
      )}
      {canEdit && (
        <Card className="mt-3">
          <CardHeader title="Tambah produk" sub="BOM (resep) produk baru ditambahkan lewat data master perusahaan." />
          <form action={createProduct} className="grid gap-3 p-3 sm:grid-cols-2 lg:grid-cols-3">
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
            <Field label="Income Stream">
              <select name="incomeStreamId" defaultValue="" className={inputCls}>
                <option value="">Belum terkelompok</option>
                {streams.filter((x) => x.active && x.kind !== "residual").map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
              </select>
            </Field>
            <Field label="HPP awal / master (Rp)" hint="Rata-rata berjalan dihitung otomatis dari pembelian/produksi."><input name="costPrice" type="number" min="0" className={inputCls} placeholder="0" /></Field>
            <div className="sm:col-span-2 lg:col-span-3"><SubmitButton label="Simpan produk" /></div>
          </form>
        </Card>
      )}
    </div>
  );
}
