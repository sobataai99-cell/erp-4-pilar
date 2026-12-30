"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { updateProductTax } from "@/app/actions-inventory";
import { Field, inputCls, SubmitButton } from "@/components/ui";

type TaxClass = "kena_ppn" | "non_ppn" | "bebas_ppn";
export type ProductTaxOption = {
  id: string;
  name: string;
  barcode: string;
  taxClass: TaxClass;
  isSerialized: boolean;
};

/**
 * Ubah barcode, klasifikasi pajak, dan penanda serialized satu produk.
 * Memilih produk langsung mengisi isian dari nilai tersimpan, supaya
 * menyimpan satu perubahan tidak menghapus barcode / mereset pajak dan
 * serialized produk itu (audit isian mati 2026-12-31: sebelumnya form
 * selalu mulai kosong + Kena PPn + Tidak untuk produk apa pun).
 */
export default function ProductTaxForm({ products }: { products: ProductTaxOption[] }) {
  const router = useRouter();
  const [productId, setProductId] = useState(products[0]?.id ?? "");
  const [barcode, setBarcode] = useState(products[0]?.barcode ?? "");
  const [taxClass, setTaxClass] = useState<TaxClass>(products[0]?.taxClass ?? "kena_ppn");
  const [isSerialized, setIsSerialized] = useState(products[0]?.isSerialized ? "ya" : "tidak");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  function pick(id: string) {
    setProductId(id);
    setMsg(null);
    const p = products.find((x) => x.id === id);
    if (p) {
      setBarcode(p.barcode ?? "");
      setTaxClass(p.taxClass ?? "kena_ppn");
      setIsSerialized(p.isSerialized ? "ya" : "tidak");
    }
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!productId) return;
    setBusy(true);
    setMsg(null);
    try {
      const r = await updateProductTax(productId, barcode, taxClass, isSerialized === "ya");
      setMsg({ ok: r.ok, text: r.ok ? `Produk ${productId} diperbarui.` : (r.error ?? "Gagal memperbarui produk.") });
      if (r.ok) router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-3 p-3 sm:grid-cols-2 lg:grid-cols-4">
      <Field label="Produk">
        <select name="productId" required value={productId} onChange={(e) => pick(e.target.value)} className={inputCls}>
          {products.map((p) => (
            <option key={p.id} value={p.id}>{p.name} ({p.id})</option>
          ))}
        </select>
      </Field>
      <Field label="Barcode" hint="Boleh kosong bila produk tidak punya barcode.">
        <input name="barcode" value={barcode} onChange={(e) => setBarcode(e.target.value)} className={inputCls} placeholder="Mis. 8991234567890" />
      </Field>
      <Field label="Klasifikasi pajak">
        <select name="taxClass" value={taxClass} onChange={(e) => setTaxClass(e.target.value as TaxClass)} className={inputCls}>
          <option value="kena_ppn">Kena PPn</option>
          <option value="non_ppn">Non PPn</option>
          <option value="bebas_ppn">Bebas PPn</option>
        </select>
      </Field>
      <Field label="Bernomor seri (serialized)">
        <select name="isSerialized" value={isSerialized} onChange={(e) => setIsSerialized(e.target.value)} className={inputCls}>
          <option value="tidak">Tidak</option>
          <option value="ya">Ya — satu unit satu nomor seri</option>
        </select>
      </Field>
      {msg && (
        <p className={`rounded-xl px-3 py-2 text-sm font-medium sm:col-span-2 lg:col-span-4 ${msg.ok ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`} role="alert">
          {msg.text}
        </p>
      )}
      <div className="sm:col-span-2 lg:col-span-4"><SubmitButton label={busy ? "Menyimpan…" : "Simpan perubahan"} /></div>
    </form>
  );
}
