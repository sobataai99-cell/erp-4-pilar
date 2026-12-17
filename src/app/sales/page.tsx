import { connection } from "next/server";
import { loadQuotations, loadSalesOrders, loadCustomers, loadModules, rp } from "@/lib/data";
import { MODULE_ROUTES } from "@/lib/menu";
import { getMemberData } from "@/app/actions-member";
import ModuleCards from "@/components/ModuleCards";
import { Card, CardHeader, PageHeader, Stat } from "@/components/ui";

export default async function SalesPage() {
  await connection();
  const [quotes, sos, customers, memberData, modulesAll] = await Promise.all([
    loadQuotations(),
    loadSalesOrders(),
    loadCustomers(),
    getMemberData(),
    loadModules(),
  ]);
  const modules = modulesAll
    .filter((m) => m.pillar === "sales" && m.enabled)
    .map((m) => ({ id: m.id, name: m.name, description: m.description, href: MODULE_ROUTES[m.name] ?? "/sales" }));

  return (
    <div>
      <PageHeader title="Sales" sub="Menutup penjualan dan merawat pelanggan: penawaran, sales order, kasir POS, customer, member, retur, dan target penjualan." />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Quotation" value={String(quotes.length)} sub={`${quotes.filter((q) => q.status === "disetujui").length} disetujui`} variant="orange" />
        <Stat label="Sales order" value={rp(sos.reduce((s, o) => s + o.total, 0))} sub={`${sos.length} pesanan`} variant="purple" />
        <Stat label="Pelanggan" value={String(customers.length)} sub="Database customer tercatat" variant="blue" />
        <Stat label="Member" value={String(memberData.members.length)} sub={`${memberData.members.reduce((s, m) => s + m.pointsBalance, 0).toLocaleString("id-ID")} poin beredar`} variant="green" />
      </div>
      <ModuleCards title="Modul Sales" modules={modules} />
      <Card className="mt-3">
        <CardHeader title="Pelanggan" sub={`${customers.length} pelanggan tercatat.`} />
        <ul className="space-y-2 px-3 py-2.5 text-sm">
          {customers.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-2">
              <span className="text-slate-700">{c.name}</span>
              <span className="text-xs text-slate-500">{c.source || "—"}</span>
            </li>
          ))}
          {customers.length === 0 && <li className="py-3 text-center text-xs text-slate-400">Belum ada pelanggan.</li>}
        </ul>
      </Card>
    </div>
  );
}
