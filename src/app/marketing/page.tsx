import { connection } from "next/server";
import { loadLeads, loadCampaigns, loadModules, rp } from "@/lib/data";
import { MODULE_ROUTES, moduleMenuIndex } from "@/lib/menu";
import ModuleCards, { type ModuleCard } from "@/components/ModuleCards";
import { Card, CardHeader, PageHeader, Stat } from "@/components/ui";

export default async function MarketingPage() {
  await connection();
  const [leads, campaigns, modulesAll] = await Promise.all([loadLeads(), loadCampaigns(), loadModules()]);
  const menang = leads.filter((l) => l.stage === "menang");
  const pipelineValue = leads.filter((l) => l.stage !== "menang" && l.stage !== "kalah").reduce((s, l) => s + l.value, 0);
  // Modul "Pipeline Penjualan" sudah digabung ke Lead & Pipeline (tampilan
  // Pipeline) — disembunyikan dari daftar modul di sini, seperti di sidebar.
  // OmniChat bukan modul database; Distribusi Target Omzet ada di menu Sales.
  const dbModules = modulesAll.filter((m) => m.pillar === "marketing" && m.enabled && m.name !== "Pipeline Penjualan");
  const leadEnabled = dbModules.some((m) => m.name === "Lead & Pipeline");
  const modules: ModuleCard[] = [
    ...dbModules.map((m) => ({ id: m.id, name: m.name, description: m.description, href: MODULE_ROUTES[m.name] ?? "/marketing" })),
    ...(leadEnabled
      ? [
          {
            id: "omnichat",
            name: "OmniChat",
            description: "Satu halaman percakapan WhatsApp, Instagram, Facebook, TikTok, Shopee, dan Tokopedia dari lead yang sudah tercatat.",
            href: MODULE_ROUTES["OmniChat"],
          },
        ]
      : []),
  ].sort((a, b) => moduleMenuIndex(a.name) - moduleMenuIndex(b.name));

  return (
    <div>
      <PageHeader title="Marketing" sub="Campaign, lead New/Eksisting, dan percakapan semua channel." />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Leads aktif" value={String(leads.length)} sub={`${menang.length} sudah menang`} variant="blue" />
        <Stat label="Nilai pipeline" value={rp(pipelineValue)} sub="Lead yang masih berjalan" variant="green" />
        <Stat label="Campaign" value={String(campaigns.length)} sub={`${campaigns.filter((c) => c.status.toLowerCase() === "aktif").length} sedang aktif`} variant="orange" />
        <Stat label="Budget campaign" value={rp(campaigns.reduce((s, c) => s + c.budget, 0))} sub="Total semua campaign" variant="purple" />
      </div>
      <ModuleCards title="Modul Marketing" modules={modules} />
      <Card className="mt-3">
        <CardHeader title="Campaign berjalan" sub={`${campaigns.length} campaign tercatat.`} />
        <ul className="space-y-2 px-3 py-2.5 text-sm">
          {campaigns.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-2">
              <span className="text-slate-700">{c.name}</span>
              <span className="font-mono text-xs text-slate-500">{rp(c.budget)}</span>
            </li>
          ))}
          {campaigns.length === 0 && <li className="py-3 text-center text-xs text-slate-400">Belum ada campaign.</li>}
        </ul>
      </Card>
    </div>
  );
}
