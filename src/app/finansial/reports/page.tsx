import { connection } from "next/server";
import { loadJournals, loadCashTx, loadCoa, profitLoss, balanceSheet, accountBalances, rp } from "@/lib/data";
import { Card, CardHeader, PageHeader, TableWrap, Th, Td, Money, Empty } from "@/components/ui";

export default async function ReportsPage() {
  await connection();
  const [journals, cashTxs] = await Promise.all([loadJournals(), loadCashTx(), loadCoa()]);
  const pl = profitLoss(journals);
  const bs = balanceSheet(journals);
  const balances = accountBalances(journals);
  const selisih = bs.aset - bs.kewajiban - bs.ekuitas;
  const cashIn = cashTxs.filter((t) => t.type === "masuk").reduce((s, t) => s + t.amount, 0);
  const cashOut = cashTxs.filter((t) => t.type === "keluar").reduce((s, t) => s + t.amount, 0);

  const row = (label: string, value: number, bold = false) => (
    <tr className={`border-b border-slate-100 last:border-0 ${bold ? "font-bold" : ""}`}>
      <Td>{label}</Td>
      <Td className="text-right"><Money value={value} /></Td>
    </tr>
  );

  return (
    <div>
      <PageHeader title="Laporan Keuangan" sub="Tiga laporan utama, semuanya dihitung langsung dari jurnal — bukan angka yang diketik manual. Periode laporan: semua transaksi yang tercatat." />
      <div className="grid gap-3 lg:grid-cols-2">
        <Card>
          <CardHeader title="Laba Rugi" sub="Pendapatan − HPP − beban = laba bersih." />
          <TableWrap>
            <table className="w-full border-collapse">
              <tbody>
                {row("Pendapatan", pl.pendapatan)}
                {row("Harga Pokok Penjualan (HPP)", -pl.hpp)}
                {row("Laba kotor", pl.labaKotor, true)}
                {row("Beban operasional & lain-lain", -pl.beban)}
                {row("Laba bersih", pl.labaBersih, true)}
              </tbody>
            </table>
          </TableWrap>
          <p className="border-t border-slate-100 px-5 py-3 text-xs leading-relaxed text-slate-500">
            Rincian beban per akun ada di Neraca Saldo di bawah — kelompok 6xxxx (beban operasional)
            dan 7xxxx (beban lain). Pendapatan kelompok 4xxxx.
          </p>
        </Card>
        <Card>
          <CardHeader title="Neraca" sub="Aset = Kewajiban + Modal. Selisih harus 0." />
          <TableWrap>
            <table className="w-full border-collapse">
              <tbody>
                {row("Total aset", bs.aset, true)}
                {row("Total kewajiban", bs.kewajiban)}
                {row("Total ekuitas (modal + laba)", bs.ekuitas)}
                {row("Selisih (harus 0)", selisih, true)}
              </tbody>
            </table>
          </TableWrap>
          <div className="border-t border-slate-100 px-3 py-2.5">
            <p className="text-sm font-bold text-slate-900">Arus Kas</p>
            <ul className="mt-2 space-y-1 text-sm">
              <li className="flex justify-between"><span className="text-slate-600">Kas masuk</span><span className="font-mono">{rp(cashIn)}</span></li>
              <li className="flex justify-between"><span className="text-slate-600">Kas keluar</span><span className="font-mono">{rp(cashOut)}</span></li>
              <li className="flex justify-between border-t border-slate-100 pt-1 font-bold"><span>Kas bersih</span><span className="font-mono">{rp(cashIn - cashOut)}</span></li>
            </ul>
          </div>
        </Card>
      </div>
      <Card className="mt-3">
        <CardHeader title="Neraca saldo (trial balance)" sub="Saldo tiap akun dari jurnal. Total debit harus sama dengan total kredit." />
        <TableWrap>
          <table className="w-full min-w-[560px] border-collapse">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/60">
                <Th>Kode</Th><Th>Nama akun</Th><Th>Kelompok</Th><Th>Debit</Th><Th>Kredit</Th>
              </tr>
            </thead>
            <tbody>
              {balances.filter((a) => a.balance !== 0).map((a) => (
                <tr key={a.code} className="border-b border-slate-100 last:border-0">
                  <Td className="font-mono text-sm">{a.code}</Td>
                  <Td className="font-semibold text-slate-900">{a.name}</Td>
                  <Td className="text-xs text-slate-500">{a.groupName}</Td>
                  <Td className="font-mono">{a.normal === "debit" ? rp(Math.abs(a.balance)) : "—"}</Td>
                  <Td className="font-mono">{a.normal === "kredit" ? rp(Math.abs(a.balance)) : "—"}</Td>
                </tr>
              ))}
            </tbody>
          </table>
          {balances.filter((a) => a.balance !== 0).length === 0 && <Empty text="Belum ada saldo akun." />}
        </TableWrap>
      </Card>
    </div>
  );
}
