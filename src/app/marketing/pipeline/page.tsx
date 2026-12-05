import { connection } from "next/server";
import Link from "next/link";
import { loadLeads, rp } from "@/lib/data";
import { LEAD_STAGES } from "@/lib/catalog";
import { PageHeader } from "@/components/ui";

const STAGE_TONE: Record<string, string> = {
  baru: "border-slate-300",
  kualifikasi: "border-sky-400",
  penawaran: "border-amber-400",
  negosiasi: "border-violet-400",
  menang: "border-emerald-500",
  kalah: "border-rose-400",
};

export default async function PipelinePage() {
  await connection();
  const leads = await loadLeads();
  return (
    <div>
      <PageHeader title="Pipeline Penjualan" sub="Papan tahap penjualan: setiap lead duduk di satu kolom. Pindahkan tahapnya dari halaman Leads & CRM." />
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {LEAD_STAGES.map((stage) => {
          const items = leads.filter((l) => l.stage === stage);
          const total = items.reduce((s, l) => s + l.value, 0);
          return (
            <div key={stage} className={`rounded-2xl border-t-4 bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)] ${STAGE_TONE[stage]}`}>
              <div className="flex items-baseline justify-between">
                <h2 className="text-sm font-bold tracking-wide text-slate-900 capitalize">{stage}</h2>
                <span className="text-xs font-semibold text-slate-500">{items.length} lead</span>
              </div>
              <p className="mt-0.5 font-mono text-xs text-slate-500">{rp(total)}</p>
              <ul className="mt-3 space-y-2">
                {items.map((l) => (
                  <li key={l.id} className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                    <Link href="/marketing/leads" className="text-sm font-semibold text-slate-900 hover:underline">
                      {l.name}
                    </Link>
                    <p className="mt-0.5 text-xs text-slate-500">{l.source} · {l.id}</p>
                    <p className="mt-1 font-mono text-xs font-semibold text-slate-700">{rp(l.value)}</p>
                  </li>
                ))}
                {items.length === 0 && <li className="py-3 text-center text-xs text-slate-400">Tidak ada lead di tahap ini.</li>}
              </ul>
            </div>
          );
        })}
      </div>
    </div>
  );
}
