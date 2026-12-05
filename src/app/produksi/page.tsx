import { connection } from "next/server";
import Link from "next/link";
import { loadStock, loadWorkOrders, loadDeliveries, loadSuppliers, loadQc, loadModules } from "@/lib/data";
import { MODULE_ROUTES } from "@/lib/menu";
import { Card, CardHeader, PageHeader, Stat } from "@/components/ui";

export default async function ProduksiPage() {
  await connection();
  const [stock, wos, deliveries, suppliers, qc, modulesAll] = await Promise.all([
    loadStock(),
    loadWorkOrders(),
    loadDeliveries(),
    loadSuppliers(),
    loadQc(),
    loadModules(),
  ]);
  const lowStock = stock.filter((s) => s.qty <= s.minStock);
  const activeWo = wos.filter((w) => w.status === "berjalan" || w.status === "baru");
  const pendingDo = deliveries.filter((d) => d.status === "dikirim");
  const modules = modulesAll.filter((m) => m.pillar === "produksi" && m.enabled);

  return (
    <div>
      <PageHeader title="Produksi" sub="Dari rencana sampai barang jadi dan terkirim: produk & resep (BOM), stok, supplier, work order, QC, dan pengiriman." />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Work order aktif" value={String(activeWo.length)} sub={`${wos.length} total WO`} variant="blue" />
        <Stat label="Stok di bawah minimum" value={String(lowStock.length)} sub={`${stock.length} item stok`} variant="orange" />
        <Stat label="Pengiriman menunggu" value={String(pendingDo.length)} sub={`${deliveries.length} total pengiriman`} variant="cyan" />
        <Stat label="Supplier aktif" value={String(suppliers.length)} sub="Mitra bahan baku" variant="green" />
      </div>
      <Card className="mt-4">
        <CardHeader title="Modul Produksi" sub="Klik modul untuk membuka halaman kerjanya." />
        <div className="grid gap-3 p-5 sm:grid-cols-2">
          {modules.map((m) => (
            <Link key={m.id} href={MODULE_ROUTES[m.name] ?? "/produksi"} className="rounded-xl border border-slate-200 p-4 transition hover:border-blue-500 hover:shadow-[0_2px_10px_rgba(30,64,175,0.12)]">
              <p className="text-sm font-bold text-slate-900">{m.name}</p>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">{m.description}</p>
              <p className="mt-2 text-xs font-semibold text-blue-800">Buka modul →</p>
            </Link>
          ))}
        </div>
      </Card>
      <Card className="mt-4">
        <CardHeader title="Hasil QC terakhir" sub={`${qc.length} pemeriksaan tercatat.`} />
        <ul className="space-y-2 px-5 py-4 text-sm">
          {qc.slice(-5).reverse().map((q, i) => (
            <li key={`${q.workOrderId}-${i}`} className="flex items-center justify-between gap-2">
              <span className="text-slate-700">{q.workOrderId} — {q.notes || "Pemeriksaan QC"}</span>
              <span className="font-mono text-xs text-slate-500">Lolos {q.qtyPass} · Rework {q.qtyRework} · Reject {q.qtyReject}</span>
            </li>
          ))}
          {qc.length === 0 && <li className="py-3 text-center text-xs text-slate-400">Belum ada pemeriksaan QC.</li>}
        </ul>
      </Card>
    </div>
  );
}
