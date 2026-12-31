"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { rp } from "@/lib/data";
import { getPosSaleReceipt } from "@/app/actions-pos";
import { PageHeader } from "@/components/ui";
import { ReversalButton } from "@/components/ReversalButton";

type Receipt = Awaited<ReturnType<typeof getPosSaleReceipt>>;

const PAYMENT_LABEL: Record<string, string> = {
  tunai: "Tunai",
  transfer: "Transfer",
  qris: "QRIS",
  edc: "EDC / Kartu",
};

export default function StrukPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [data, setData] = useState<Receipt | null>(null);

  useEffect(() => {
    getPosSaleReceipt(id).then(setData);
  }, [id]);

  return (
    <div>
      <PageHeader
        title="Struk Penjualan"
        sub={`Struk ${id} — PT Meubel Sari Jaya.`}
        action={
          <Link href="/marketing/pos" className="rounded-xl bg-white px-4 py-2 text-sm font-semibold text-slate-700 ring-1 ring-inset ring-slate-200 hover:bg-slate-50">
            ← Kembali ke Kasir
          </Link>
        }
      />

      <style>{`
        @media print {
          body * { visibility: hidden; }
          #struk, #struk * { visibility: visible; }
          #struk { position: absolute; left: 0; top: 0; width: 100%; }
          .no-print { display: none !important; }
        }
      `}</style>

      {!data ? (
        <p className="py-10 text-center text-sm text-slate-400">Memuat struk…</p>
      ) : !data.ok ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{data.error}</div>
      ) : (
        <>
          <div className="no-print mb-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="rounded-xl bg-blue-800 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-900"
            >
              Cetak Struk
            </button>
            <button
              type="button"
              title="Pilih “Simpan sebagai PDF” pada dialog yang muncul"
              onClick={() => {
                const judulAsli = document.title;
                document.title = `Struk-${id.replace(/[^a-zA-Z0-9-_]+/g, "-")}`;
                window.addEventListener("afterprint", () => { document.title = judulAsli; }, { once: true });
                window.print();
              }}
              className="rounded-xl bg-blue-800 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-900"
            >
              Jadikan PDF
            </button>
            {data.sale.status === "dibatalkan" ? (
              <span className="rounded bg-rose-600 px-2 py-1 text-xs font-bold text-white">BATAL — penjualan ini sudah di-void</span>
            ) : (
              <>
                <ReversalButton kind="void_pos" refId={data.sale.id} label="Void penjualan" title={`Void penjualan POS ${data.sale.id}`} />
                <Link href={`/marketing/retur?pos=${data.sale.id}`} className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-700 hover:bg-amber-100">
                  Retur sebagian
                </Link>
              </>
            )}
          </div>

          <div id="struk" className="mx-auto w-full max-w-[340px] rounded-xl border border-slate-200 bg-white px-5 py-6 font-mono text-sm text-slate-900 shadow-[0_1px_3px_rgba(15,23,42,0.08)]">
            <div className="text-center">
              <p className="text-base font-bold">PT Meubel Sari Jaya</p>
              <p className="text-xs text-slate-500">Toko Meubel & Furnitur</p>
              <p className="mt-1 text-xs text-slate-500">Struk {data.sale.id}</p>
              <p className="text-xs text-slate-500">
                {new Date(data.sale.createdAt).toLocaleString("id-ID", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}
              </p>
              <p className="text-xs text-slate-500">Kasir: {data.sale.cashier} · Sales: {data.sale.salesName}</p>
              {data.sale.customerName && <p className="text-xs text-slate-500">Pelanggan: {data.sale.customerName}</p>}
            </div>

            <hr className="my-3 border-dashed border-slate-300" />

            <ul className="space-y-2">
              {data.items.map((it, i) => (
                <li key={i}>
                  <p className="flex justify-between">
                    <span>{it.productName}</span>
                    <span>{rp(it.subtotal)}</span>
                  </p>
                  <p className="text-xs text-slate-500">
                    {it.qty} × {rp(it.price)}
                  </p>
                </li>
              ))}
            </ul>

            <hr className="my-3 border-dashed border-slate-300" />

            <div className="space-y-1">
              <p className="flex justify-between"><span>Subtotal</span><span>{rp(data.sale.subtotal)}</span></p>
              {data.sale.discount > 0 && (
                <p className="flex justify-between"><span>Diskon</span><span>−{rp(data.sale.discount)}</span></p>
              )}
              <p className="flex justify-between"><span>PPn 11%</span><span>{rp(data.sale.ppn)}</span></p>
              <p className="flex justify-between text-base font-bold"><span>Total</span><span>{rp(data.sale.total)}</span></p>
            </div>

            <hr className="my-3 border-dashed border-slate-300" />

            <div className="space-y-1">
              <p className="flex justify-between"><span>Cara bayar</span><span>{PAYMENT_LABEL[data.sale.paymentMethod] ?? data.sale.paymentMethod}</span></p>
              {data.sale.paymentMethod === "tunai" && (
                <>
                  <p className="flex justify-between"><span>Tunai</span><span>{rp(data.sale.cashReceived)}</span></p>
                  <p className="flex justify-between"><span>Kembalian</span><span>{rp(data.sale.changeAmount)}</span></p>
                </>
              )}
              {data.sale.pointsUsed > 0 && (
                <p className="flex justify-between"><span>Poin dipakai</span><span>{data.sale.pointsUsed.toLocaleString("id-ID")} poin</span></p>
              )}
              {data.sale.pointsEarned > 0 && (
                <p className="flex justify-between"><span>Poin didapat</span><span>{data.sale.pointsEarned.toLocaleString("id-ID")} poin</span></p>
              )}
            </div>

            <hr className="my-3 border-dashed border-slate-300" />

            <p className="text-center text-xs">Terima kasih sudah berbelanja.</p>
            <p className="text-center text-xs text-slate-500">Barang yang sudah dibeli tidak dapat ditukar.</p>
          </div>
        </>
      )}
    </div>
  );
}
