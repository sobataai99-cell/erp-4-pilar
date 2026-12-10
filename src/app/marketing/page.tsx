import { connection } from "next/server";
import Link from "next/link";
import { loadLeads, loadQuotations, loadSalesOrders, loadCustomers, loadCampaigns, loadModules, rp } from "@/lib/data";
import { MODULE_ROUTES } from "@/lib/menu";
import { Card, CardHeader, PageHeader, Stat } from "@/components/ui";

export default async function MarketingPage() {
  await connection();
  const [leads, quotes, sos, customers, campaigns, modulesAll] = await Promise.all([
    loadLeads(),
    loadQuotations(),
    loadSalesOrders(),
    loadCustomers(),
    loadCampaigns(),
    loadModules(),
  ]);
  const menang = leads.filter((l) => l.stage === "menang");
  const pipelineValue = leads.filter((l) => l.stage !== "menang" && l.stage !== "kalah").reduce((s, l) => s + l.value, 0);
  // Modul "Pipeline Penjualan" sudah digabung ke Lead & Pipeline (tampilan
  // Pipeline) — disembunyikan dari daftar modul di sini, seperti di sidebar.
  const modules = modulesAll.filter((m) => m.pillar === "marketing" && m.enabled && m.name !== "Pipeline Penjualan");

  return (
    <div>
      <PageHeader title="Marketing" sub="Dari kenalan sampai jadi pelanggan: lead, penawaran, pesanan, dan kampanye — semuanya tercatat dan terhubung ke Produksi & Finansial." />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Leads aktif" value={String(leads.length)} sub={`${menang.length} sudah menang`} variant="blue" />
        <Stat label="Nilai pipeline" value={rp(pipelineValue)} sub="Lead yang masih berjalan" variant="green" />
        <Stat label="Quotation" value={String(quotes.length)} sub={`${quotes.filter((q) => q.status === "disetujui").length} disetujui`} variant="orange" />
        <Stat label="Sales order" value={rp(sos.reduce((s, o) => s + o.total, 0))} sub={`${sos.length} pesanan`} variant="purple" />
      </div>
      <Card className="mt-4">
        <CardHeader title="Modul Marketing" sub="Klik modul untuk membuka halaman kerjanya." />
        <div className="grid gap-3 p-5 sm:grid-cols-2">
          {modules.map((m) => (
            <Link key={m.id} href={MODULE_ROUTES[m.name] ?? "/marketing"} className="rounded-xl border border-slate-200 p-4 transition hover:border-blue-500 hover:shadow-[0_2px_10px_rgba(30,64,175,0.12)]">
              <p className="text-sm font-bold text-slate-900">{m.name}</p>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">{m.description}</p>
              <p className="mt-2 text-xs font-semibold text-blue-800">Buka modul →</p>
            </Link>
          ))}
        </div>
      </Card>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Campaign berjalan" sub={`${campaigns.length} campaign tercatat.`} />
          <ul className="space-y-2 px-5 py-4 text-sm">
            {campaigns.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-2">
                <span className="text-slate-700">{c.name}</span>
                <span className="font-mono text-xs text-slate-500">{rp(c.budget)}</span>
              </li>
            ))}
          </ul>
        </Card>
        <Card>
          <CardHeader title="Pelanggan" sub={`${customers.length} pelanggan tercatat.`} />
          <ul className="space-y-2 px-5 py-4 text-sm">
            {customers.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-2">
                <span className="text-slate-700">{c.name}</span>
                <span className="text-xs text-slate-500">{c.source || "—"}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}
