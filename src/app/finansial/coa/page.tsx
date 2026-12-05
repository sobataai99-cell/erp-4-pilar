import { connection } from "next/server";
import { loadCoa, accountBalances, loadJournals } from "@/lib/data";
import { hasDb } from "@/db";
import { canManage } from "@/lib/rbac";
import { COA_GROUPS } from "@/lib/coa";
import { createAccount } from "@/app/actions";
import { Card, CardHeader, PageHeader, TableWrap, Th, Td, Money, Empty, Field, inputCls, SubmitButton, NoDbNote } from "@/components/ui";

export default async function CoaPage() {
  await connection();
  const [coa, journals, canEdit] = await Promise.all([
    loadCoa(),
    loadJournals(),
    canManage("Chart of Accounts (COA)"),
  ]);
  const balances = new Map(accountBalances(journals).map((a) => [a.code, a.balance]));
  return (
    <div>
      <PageHeader title="Chart of Accounts (COA)" sub="Daftar akun resmi perusahaan — seperti laci-laci berlabel di lemari arsip keuangan. 1xxxx Aset, 2xxxx Kewajiban, 3xxxx Modal, 4xxxx Pendapatan, 5xxxx HPP, 6xxxx Beban, 7xxxx Beban/Pendapatan lain." />
      {!hasDb && <NoDbNote />}
      {COA_GROUPS.map((g) => {
        const accounts = coa.filter((a) => a.groupCode === g.code);
        if (accounts.length === 0) return null;
        return (
          <Card key={g.code} className="mb-4">
            <CardHeader title={`${g.code} — ${g.name}`} sub={`Saldo normal ${g.normal}. Contoh: ${g.examples.join(", ")}.`} />
            <TableWrap>
              <table className="w-full min-w-[560px] border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/60">
                    <Th>Kode</Th><Th>Nama akun</Th><Th>Saldo normal</Th><Th>Saldo saat ini</Th>
                  </tr>
                </thead>
                <tbody>
                  {accounts.map((a) => (
                    <tr key={a.id} className="border-b border-slate-100 last:border-0">
                      <Td className="font-mono text-sm font-semibold">{a.code}</Td>
                      <Td className="font-semibold text-slate-900">{a.name}</Td>
                      <Td className="capitalize">{a.normal}</Td>
                      <Td><Money value={balances.get(a.code) ?? 0} /></Td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
          </Card>
        );
      })}
      {coa.length === 0 && <Card><Empty text="Belum ada akun." /></Card>}
      {canEdit && (
        <Card>
          <CardHeader title="Tambah akun baru" sub="Kode 4 angka mengikuti kelompoknya (mis. 1102 untuk Kas kecil)." />
          <form action={createAccount} className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Kode akun"><input name="code" required pattern="[0-9]{4}" className={inputCls} placeholder="1102" /></Field>
            <Field label="Nama akun"><input name="name" required className={inputCls} placeholder="Kas Kecil" /></Field>
            <Field label="Kelompok">
              <select name="groupId" className={inputCls}>
                {COA_GROUPS.map((g) => (
                  <option key={g.code} value={g.code}>{g.code} — {g.name}</option>
                ))}
              </select>
            </Field>
            <Field label="Saldo normal">
              <select name="normalBalance" className={inputCls}>
                <option value="debit">Debit</option>
                <option value="kredit">Kredit</option>
              </select>
            </Field>
            <div className="sm:col-span-2 lg:col-span-4"><SubmitButton label="Simpan akun" /></div>
          </form>
        </Card>
      )}
    </div>
  );
}
