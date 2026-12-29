import { connection } from "next/server";
import { loadCashAccounts, loadCashTx, loadOtherIncome, todayStr } from "@/lib/data";
import { hasDb } from "@/db";
import { canManage } from "@/lib/rbac";
import { createCashTransaction } from "@/app/actions";
import { createOtherIncome } from "@/app/actions-live";
import { Card, CardHeader, PageHeader, TableWrap, Th, Td, Money, Empty, Field, inputCls, SubmitButton, NoDbNote } from "@/components/ui";
import { ReversalButton } from "@/components/ReversalButton";

async function otherIncomeAction(formData: FormData) {
  "use server";
  await createOtherIncome(formData);
}

export default async function CashPage() {
  await connection();
  const [accounts, txs, otherIncome, canEdit] = await Promise.all([
    loadCashAccounts(),
    loadCashTx(),
    loadOtherIncome(),
    canManage("Kas & Bank"),
  ]);
  const sorted = [...txs].reverse();
  const sortedOther = [...otherIncome].reverse();
  return (
    <div>
      <PageHeader title="Kas & Bank" sub="Uang tunai dan rekening bank. Setiap kas masuk/keluar tercatat di sini dan membentuk jurnal otomatis." />
      {!hasDb && <NoDbNote />}
      <div className="grid gap-3 sm:grid-cols-2">
        {accounts.map((a) => (
          <Card key={a.id} className="p-3">
            <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">{a.type === "kas" ? "Kas tunai" : "Bank"}</p>
            <p className="mt-1 text-lg font-bold tracking-tight text-slate-900">{a.name}</p>
            <p className="mt-1 font-mono text-xl font-bold text-emerald-700">{a.balance.toLocaleString("id-ID")}</p>
          </Card>
        ))}
      </div>
      <Card className="mt-3">
        <CardHeader title="Riwayat kas" sub={`${txs.length} transaksi tercatat.`} />
        <TableWrap>
          <table className="w-full min-w-[640px] border-collapse">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/60">
                <Th>Referensi</Th><Th>Jenis</Th><Th>Jumlah</Th><Th>Keterangan</Th><Th>Rekening</Th>{canEdit && <Th>Aksi</Th>}
              </tr>
            </thead>
            <tbody>
              {sorted.slice(0, 30).map((t, i) => (
                <tr key={`${t.refType}-${t.refId}-${i}`} className="border-b border-slate-100 last:border-0">
                  <Td className="font-mono text-xs">{t.refType} {t.refId}</Td>
                  <Td>{t.type === "masuk" ? <span className="font-semibold text-emerald-700">Masuk</span> : <span className="font-semibold text-rose-700">Keluar</span>}</Td>
                  <Td><Money value={t.amount} /></Td>
                  <Td className="text-xs">{t.description}</Td>
                  <Td className="text-xs">{t.accountName}</Td>
                  {canEdit && (
                    <Td>
                      {t.type === "keluar" && t.refType === "manual" && t.id != null && !t.reversedBy && (
                        <ReversalButton kind="koreksi_beban" refId={String(t.id)} label="Koreksi beban" title="Koreksi beban / kas keluar manual" tone="neutral" />
                      )}
                      {t.reversedBy && <span className="rounded bg-rose-600 px-1.5 py-0.5 text-[10px] font-bold text-white">BATAL {t.reversedBy}</span>}
                    </Td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          {txs.length === 0 && <Empty text="Belum ada transaksi kas." />}
        </TableWrap>
      </Card>
      {canEdit && (
        <Card className="mt-3">
          <CardHeader title="Catat kas masuk / keluar manual" sub="Masuk: Dr Kas / Cr Pendapatan lain-lain. Keluar: Dr Beban lain-lain / Cr Kas. Jurnal terbentuk otomatis." />
          <form action={createCashTransaction} className="grid gap-3 p-3 sm:grid-cols-2 lg:grid-cols-4">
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
      <Card className="mt-3">
        <CardHeader
          title="Pendapatan Lain-lain / Residual (Non-Penjualan)"
          sub="Pemasukan di luar penjualan utama (mis. jual sisa potongan kayu, sewa, dll.) — di luar omzet Sales & membentuk jurnal otomatis."
        />
        {canEdit && (
          <form action={otherIncomeAction} className="grid gap-3 border-b border-slate-100 p-3 sm:grid-cols-4">
            <Field label="Keterangan pendapatan lain-lain">
              <input name="description" required className={inputCls} placeholder="Mis. jual sisa potongan kayu" />
            </Field>
            <Field label="Tanggal">
              <input name="date" type="date" defaultValue={todayStr()} className={inputCls} />
            </Field>
            <Field label="Jumlah (Rp)">
              <input name="amount" type="number" min="1" required className={inputCls} placeholder="0" />
            </Field>
            <div className="flex items-end"><SubmitButton label="Catat + jurnal" /></div>
          </form>
        )}
        <TableWrap>
          <table className="w-full min-w-[540px] border-collapse">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/60">
                <Th>ID</Th><Th>Tanggal</Th><Th>Keterangan</Th><Th>Jumlah</Th><Th>Jurnal</Th>
              </tr>
            </thead>
            <tbody>
              {sortedOther.slice(0, 20).map((o) => (
                <tr key={o.id} className="border-b border-slate-100 last:border-0">
                  <Td className="font-mono text-xs">{o.id}</Td>
                  <Td className="text-xs">{o.date}</Td>
                  <Td className="text-xs">{o.description}</Td>
                  <Td><Money value={o.amount} /></Td>
                  <Td className="font-mono text-xs text-slate-500">{o.journalEntryId || "—"}</Td>
                </tr>
              ))}
            </tbody>
          </table>
          {otherIncome.length === 0 && <Empty text="Belum ada pendapatan lain-lain tercatat." />}
        </TableWrap>
      </Card>
    </div>
  );
}
