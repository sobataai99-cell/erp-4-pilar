import { connection } from "next/server";
import { loadCashAccounts, loadReceivables, loadPayables, loadJournals, loadCoa, profitLoss, balanceSheet, loadModules } from "@/lib/data";
import { MODULE_ROUTES } from "@/lib/menu";
import { CLOSING_CHECKLIST } from "@/lib/catalog";
import ModuleCards from "@/components/ModuleCards";
import { Card, CardHeader, PageHeader, Stat } from "@/components/ui";

export default async function FinansialPage() {
  await connection();
  const [cash, ar, ap, journals, catalogModules] = await Promise.all([
    loadCashAccounts(),
    loadReceivables(),
    loadPayables(),
    loadJournals(),
    loadModules(),
  ]);
  const pl = profitLoss(journals);
  const bs = balanceSheet(journals);
  const piutang = ar.filter((r) => r.status === "belum_lunas").reduce((s, r) => s + Math.max(0, r.amount - r.paid - (r.returnedAmount ?? 0)), 0);
  const hutang = ap.filter((p) => p.status === "belum_lunas").reduce((s, p) => s + Math.max(0, p.amount - p.paid - (p.returnedAmount ?? 0)), 0);
  const modules = catalogModules.filter((m) => m.pillar === "finansial" && m.enabled);
  const selisih = bs.aset - bs.kewajiban - bs.ekuitas;

  return (
    <div>
      <PageHeader title="Finansial & Akuntansi" sub="Uang dan pencatatan resmi perusahaan: kas & bank, piutang, hutang, jurnal double-entry (debit = kredit), dan laporan keuangan." />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Kas & bank" value={cash.reduce((s, c) => s + c.balance, 0).toLocaleString("id-ID")} sub={`${cash.length} rekening`} variant="green" />
        <Stat label="Laba bersih" value={pl.labaBersih.toLocaleString("id-ID")} sub={`Pendapatan ${pl.pendapatan.toLocaleString("id-ID")}`} variant="purple" />
        <Stat label="Piutang belum lunas" value={piutang.toLocaleString("id-ID")} sub="Uang pelanggan yang belum masuk" variant="orange" />
        <Stat label="Hutang belum lunas" value={hutang.toLocaleString("id-ID")} sub="Kewajiban ke supplier" variant="red" />
      </div>
      <ModuleCards
        title="Modul Finansial"
        modules={modules.map((m) => ({ id: m.id, name: m.name, description: m.description, href: MODULE_ROUTES[m.name] ?? "/finansial" }))}
      />
      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        <Card>
          <CardHeader title="Neraca singkat" sub={`Total aset ${bs.aset.toLocaleString("id-ID")} — harus sama dengan kewajiban + modal.`} />
          <ul className="space-y-2 px-3 py-2.5 text-sm">
            <li className="flex justify-between"><span className="text-slate-600">Total aset</span><span className="font-mono font-semibold">{bs.aset.toLocaleString("id-ID")}</span></li>
            <li className="flex justify-between"><span className="text-slate-600">Kewajiban</span><span className="font-mono">{bs.kewajiban.toLocaleString("id-ID")}</span></li>
            <li className="flex justify-between"><span className="text-slate-600">Ekuitas (modal + laba)</span><span className="font-mono">{bs.ekuitas.toLocaleString("id-ID")}</span></li>
            <li className="flex justify-between border-t border-slate-100 pt-2"><span className="font-semibold text-slate-700">Selisih (harus 0)</span><span className={`font-mono font-bold ${selisih === 0 ? "text-emerald-700" : "text-rose-700"}`}>{selisih.toLocaleString("id-ID")}</span></li>
          </ul>
        </Card>
        <Card>
          <CardHeader title="Checklist tutup buku" sub="Tata cara menutup periode agar laporan bisa dipakai." />
          <ol className="space-y-2 px-3 py-2.5 text-sm">
            {CLOSING_CHECKLIST.map((c, i) => (
              <li key={c} className="flex gap-2 text-slate-700">
                <span className="font-mono text-xs text-slate-400">{String(i + 1).padStart(2, "0")}</span>
                <span>{c}</span>
              </li>
            ))}
          </ol>
        </Card>
      </div>
    </div>
  );
}
