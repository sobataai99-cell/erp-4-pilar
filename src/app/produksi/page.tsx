import { connection } from "next/server";
import { loadStock, loadWorkOrders, loadDeliveries, loadQc, loadModules } from "@/lib/data";
import { MODULE_ROUTES } from "@/lib/menu";
import ModuleCards from "@/components/ModuleCards";
import { Card, CardHeader, PageHeader, Stat } from "@/components/ui";

export default async function ProduksiPage() {
  await connection();
  const [stock, wos, deliveries, qc, modulesAll] = await Promise.all([
    loadStock(),
    loadWorkOrders(),
    loadDeliveries(),
    loadQc(),
    loadModules(),
  ]);
  const lowStock = stock.filter((s) => s.qty <= s.minStock);
  const activeWo = wos.filter((w) => w.status === "berjalan" || w.status === "baru");
  const pendingDo = deliveries.filter((d) => d.status === "dikirim");
  const modules = modulesAll
    .filter((m) => m.pillar === "produksi" && m.enabled)
    .map((m) => ({ id: m.id, name: m.name, description: m.description, href: MODULE_ROUTES[m.name] ?? "/produksi" }));

  return (
    <div>
      <PageHeader title="Produksi" sub="Dari rencana sampai barang jadi dan terkirim: produk & resep (BOM), stok, perencanaan, work order, QC, dan pengiriman." />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Work order aktif" value={String(activeWo.length)} sub={`${wos.length} total WO`} variant="blue" />
        <Stat label="Stok di bawah minimum" value={String(lowStock.length)} sub={`${stock.length} item stok`} variant="orange" />
        <Stat label="Pengiriman menunggu" value={String(pendingDo.length)} sub={`${deliveries.length} total pengiriman`} variant="cyan" />
        <Stat label="Pemeriksaan QC" value={String(qc.length)} sub="Hasil QC tercatat" variant="green" />
      </div>
      <ModuleCards title="Modul Produksi" modules={modules} />
      <Card className="mt-3">
        <CardHeader title="Hasil QC terakhir" sub={`${qc.length} pemeriksaan tercatat.`} />
        <ul className="space-y-2 px-3 py-2.5 text-sm">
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
