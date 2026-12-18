import { connection } from "next/server";
import { loadSuppliers, loadPurchaseOrders, loadModules, rp } from "@/lib/data";
import { MODULE_ROUTES } from "@/lib/menu";
import ModuleCards from "@/components/ModuleCards";
import { Card, CardHeader, PageHeader, Stat } from "@/components/ui";
import { PhoneLink } from "@/components/ContactLinks";

export default async function PurchasingPage() {
  await connection();
  const [suppliers, purchaseOrders, modulesAll] = await Promise.all([loadSuppliers(), loadPurchaseOrders(), loadModules()]);
  const openOrders = purchaseOrders.filter((po) => po.status !== "diterima" && po.status !== "selesai");
  const modules = modulesAll
    .filter((m) => m.pillar === "purchasing" && m.enabled)
    .map((m) => ({ id: m.id, name: m.name, description: m.description, href: MODULE_ROUTES[m.name] ?? "/purchasing" }));

  return (
    <div>
      <PageHeader title="Purchasing" sub="Memastikan bahan tersedia dari supplier: database supplier, purchase order, penerimaan barang, dan retur pembelian." />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Supplier aktif" value={String(suppliers.length)} sub="Mitra bahan baku" variant="green" />
        <Stat label="Purchase order" value={String(purchaseOrders.length)} sub={`${openOrders.length} belum diterima/selesai`} variant="blue" />
        <Stat label="Nilai PO" value={rp(purchaseOrders.reduce((s, po) => s + po.total, 0))} sub="Total semua PO tercatat" variant="orange" />
        <Stat label="PO terbuka" value={rp(openOrders.reduce((s, po) => s + po.total, 0))} sub="Nilai yang masih berjalan" variant="purple" />
      </div>
      <ModuleCards title="Modul Purchasing" modules={modules} />
      <Card className="mt-3">
        <CardHeader title="Supplier" sub={`${suppliers.length} supplier tercatat.`} />
        <ul className="space-y-2 px-3 py-2.5 text-sm">
          {suppliers.map((s) => (
            <li key={s.id} className="flex items-center justify-between gap-2">
              <span className="font-semibold text-slate-900">{s.name}</span>
              <span className="flex items-center gap-2 text-xs text-slate-500">{s.contact || (!s.phone ? "—" : null)}{s.phone ? <PhoneLink phone={s.phone} /> : null}</span>
            </li>
          ))}
          {suppliers.length === 0 && <li className="py-3 text-center text-xs text-slate-400">Belum ada supplier.</li>}
        </ul>
      </Card>
    </div>
  );
}
