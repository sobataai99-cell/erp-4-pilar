import { connection } from "next/server";
import { loadBudgets, loadCoa, loadJournals } from "@/lib/data";
import { hasDb } from "@/db";
import { canManage } from "@/lib/rbac";
import { createBudget } from "@/app/actions";
import { Card, CardHeader, PageHeader, TableWrap, Th, Td, Money, Empty, Field, inputCls, SubmitButton, NoDbNote } from "@/components/ui";

export default async function BudgetsPage() {
  await connection();
  const [budgets, coa, journals, canEdit] = await Promise.all([
    loadBudgets(),
    loadCoa(),
    loadJournals(),
    canManage("Budgeting & Kontrol Biaya"),
  ]);
  // Realisasi = jumlah debit jurnal untuk akun itu di periode yang sama.
  const actual = (accountCode: string, period: string) => {
    let sum = 0;
    for (const j of journals) {
      if (!j.date.startsWith(period)) continue;
      for (const l of j.lines) if (l.accountCode === accountCode) sum += l.debit;
    }
    return sum;
  };
  return (
    <div>
      <PageHeader title="Budgeting & Kontrol Biaya" sub="Anggaran per akun per periode dibandingkan dengan realisasi dari jurnal. Kalau realisasi melewati anggaran, tandanya biaya perlu dikontrol." />
      {!hasDb && <NoDbNote />}
      <Card>
        <CardHeader title="Anggaran vs realisasi" sub={`${budgets.length} anggaran tercatat.`} />
        <TableWrap>
          <table className="w-full min-w-[640px] border-collapse">
            <thead>
              <tr className="border-b border-stone-100 bg-stone-50/60">
                <Th>Periode</Th><Th>Akun</Th><Th>Anggaran</Th><Th>Realisasi</Th><Th>Sisa / Lebih</Th>
              </tr>
            </thead>
            <tbody>
              {budgets.map((b) => {
                const act = actual(b.accountCode, b.period);
                const diff = b.amount - act;
                return (
                  <tr key={`${b.period}-${b.accountCode}`} className="border-b border-stone-100 last:border-0">
                    <Td className="font-mono text-sm">{b.period}</Td>
                    <Td className="font-semibold text-stone-900">{b.accountCode} — {b.accountName}</Td>
                    <Td><Money value={b.amount} /></Td>
                    <Td><Money value={act} /></Td>
                    <Td><Money value={diff} className={diff < 0 ? "font-bold text-rose-700" : "text-emerald-700"} /></Td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {budgets.length === 0 && <Empty text="Belum ada anggaran." />}
        </TableWrap>
      </Card>
      {canEdit && (
        <Card className="mt-4">
          <CardHeader title="Tambah anggaran" sub="Anggaran per akun (mis. beban pemasaran) per bulan." />
          <form action={createBudget} className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Periode (YYYY-MM)"><input name="period" required pattern="[0-9]{4}-[0-9]{2}" className={inputCls} placeholder="2026-12" /></Field>
            <Field label="Akun">
              <select name="accountCode" required className={inputCls}>
                {coa.filter((a) => a.groupCode === "6xxxx").map((a) => (
                  <option key={a.id} value={a.code}>{a.code} — {a.name}</option>
                ))}
              </select>
            </Field>
            <Field label="Anggaran (Rp)"><input name="amount" type="number" min="0" required className={inputCls} placeholder="0" /></Field>
            <div className="sm:col-span-2 lg:col-span-3"><SubmitButton label="Simpan anggaran" /></div>
          </form>
        </Card>
      )}
    </div>
  );
}
