import { connection } from "next/server";
import { loadCashAccounts, loadCashTx } from "@/lib/data";
import { hasDb } from "@/db";
import { canManage } from "@/lib/rbac";
import { createCashTransaction } from "@/app/actions";
import { Card, CardHeader, PageHeader, TableWrap, Th, Td, Money, Empty, Field, inputCls, SubmitButton, NoDbNote } from "@/components/ui";

export default async function CashPage() {
  await connection();
  const [accounts, txs, canEdit] = await Promise.all([
    loadCashAccounts(),
    loadCashTx(),
    canManage("Kas & Bank"),
  ]);
  const sorted = [...txs].reverse();
  return (
    <div>
      <PageHeader title="Kas & Bank" sub="Uang tunai dan rekening bank. Setiap kas masuk/keluar tercatat di sini dan membentuk jurnal otomatis." />
      {!hasDb && <NoDbNote />}
      <div className="grid gap-3 sm:grid-cols-2">
        {accounts.map((a) => (
          <Card key={a.id} className="p-5">
            <p className="text-xs font-semibold tracking-wide text-stone-500 uppercase">{a.type === "kas" ? "Kas tunai" : "Bank"}</p>
            <p className="mt-1 text-lg font-bold tracking-tight text-stone-900">{a.name}</p>
            <p className="mt-1 font-mono text-xl font-bold text-emerald-700">{a.balance.toLocaleString("id-ID")}</p>
          </Card>
        ))}
      </div>
      <Card className="mt-4">
        <CardHeader title="Riwayat kas" sub={`${txs.length} transaksi tercatat.`} />
        <TableWrap>
          <table className="w-full min-w-[640px] border-collapse">
            <thead>
              <tr className="border-b border-stone-100 bg-stone-50/60">
                <Th>Referensi</Th><Th>Jenis</Th><Th>Jumlah</Th><Th>Keterangan</Th><Th>Rekening</Th>
              </tr>
            </thead>
            <tbody>
              {sorted.slice(0, 30).map((t, i) => (
                <tr key={`${t.refType}-${t.refId}-${i}`} className="border-b border-stone-100 last:border-0">
                  <Td className="font-mono text-xs">{t.refType} {t.refId}</Td>
                  <Td>{t.type === "masuk" ? <span className="font-semibold text-emerald-700">Masuk</span> : <span className="font-semibold text-rose-700">Keluar</span>}</Td>
                  <Td><Money value={t.amount} /></Td>
                  <Td className="text-xs">{t.description}</Td>
                  <Td className="text-xs">{t.accountName}</Td>
                </tr>
              ))}
            </tbody>
          </table>
          {txs.length === 0 && <Empty text="Belum ada transaksi kas." />}
        </TableWrap>
      </Card>
      {canEdit && (
        <Card className="mt-4">
          <CardHeader title="Catat kas masuk / keluar manual" sub="Masuk: Dr Kas / Cr Pendapatan lain-lain. Keluar: Dr Beban lain-lain / Cr Kas. Jurnal terbentuk otomatis." />
          <form action={createCashTransaction} className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Jenis">
              <select name="type" className={inputCls}>
                <option value="masuk">Kas masuk</option>
                <option value="keluar">Kas keluar</option>
              </select>
            </Field>
            <Field label="Rekening">
              <select name="accountName" className={inputCls}>
                {accounts.map((a) => (
                  <option key={a.id} value={a.name}>{a.name}</option>
                ))}
              </select>
            </Field>
            <Field label="Jumlah (Rp)"><input name="amount" type="number" min="1" required className={inputCls} placeholder="0" /></Field>
            <Field label="Keterangan"><input name="description" className={inputCls} placeholder="Mis. Penjualan tunai di toko" /></Field>
            <div className="sm:col-span-2 lg:col-span-4"><SubmitButton label="Simpan transaksi kas" /></div>
          </form>
        </Card>
      )}
    </div>
  );
}
