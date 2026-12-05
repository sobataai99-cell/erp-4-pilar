import { connection } from "next/server";
import { loadJournals, loadCoa } from "@/lib/data";
import { hasDb } from "@/db";
import { canManage } from "@/lib/rbac";
import { createManualJournal } from "@/app/actions";
import { Card, CardHeader, PageHeader, TableWrap, Th, Td, Money, Empty, Field, inputCls, SubmitButton, NoDbNote } from "@/components/ui";

export default async function JournalsPage() {
  await connection();
  const [journals, coa, canEdit] = await Promise.all([
    loadJournals(),
    loadCoa(),
    canManage("Jurnal Umum & Double-Entry"),
  ]);
  const nameOf = (code: string) => coa.find((a) => a.code === code)?.name ?? code;
  const sorted = [...journals].sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  return (
    <div>
      <PageHeader title="Jurnal Umum & Double-Entry" sub="Buku harian resmi perusahaan. Setiap transaksi dicatat dua sisi: debit dan kredit harus sama besar. Jurnal dari penjualan, pembelian, produksi, dan gaji terbentuk otomatis — di sini bisa ditambah jurnal manual." />
      {!hasDb && <NoDbNote />}
      <Card>
        <CardHeader title="Semua jurnal" sub={`${journals.length} jurnal tercatat. Semua seimbang (debit = kredit).`} />
        <TableWrap>
          <table className="w-full min-w-[720px] border-collapse">
            <thead>
              <tr className="border-b border-stone-100 bg-stone-50/60">
                <Th>ID</Th><Th>Tanggal</Th><Th>Keterangan</Th><Th>Akun — Debit</Th><Th>Akun — Kredit</Th><Th>Total</Th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((j) => (
                <tr key={j.id} className="border-b border-stone-100 last:border-0">
                  <Td className="font-mono text-xs">{j.id}<br /><span className="text-stone-400">{j.sourceType}</span></Td>
                  <Td className="text-xs whitespace-nowrap">{j.date}</Td>
                  <Td className="max-w-[220px] text-xs leading-relaxed">{j.description}</Td>
                  <Td className="text-xs leading-relaxed">
                    {j.lines.filter((l) => l.debit > 0).map((l, i) => (
                      <div key={`${l.accountCode}-${i}`}>{l.accountCode} {nameOf(l.accountCode)} — <span className="font-mono">{l.debit.toLocaleString("id-ID")}</span></div>
                    ))}
                  </Td>
                  <Td className="text-xs leading-relaxed">
                    {j.lines.filter((l) => l.kredit > 0).map((l, i) => (
                      <div key={`${l.accountCode}-${i}`}>{l.accountCode} {nameOf(l.accountCode)} — <span className="font-mono">{l.kredit.toLocaleString("id-ID")}</span></div>
                    ))}
                  </Td>
                  <Td><Money value={j.lines.reduce((s, l) => s + l.debit, 0)} /></Td>
                </tr>
              ))}
            </tbody>
          </table>
          {journals.length === 0 && <Empty text="Belum ada jurnal." />}
        </TableWrap>
      </Card>

      {canEdit && (
        <Card className="mt-4">
          <CardHeader title="Jurnal manual" sub="Isi minimal 2 baris akun. Total debit harus sama dengan total kredit — kalau tidak sama, sistem menolak." />
          <form action={createManualJournal} className="space-y-4 p-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Tanggal"><input name="date" type="date" className={inputCls} /></Field>
              <Field label="Keterangan"><input name="description" required className={inputCls} placeholder="Mis. Koreksi pencatatan" /></Field>
            </div>
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="grid gap-3 rounded-xl bg-stone-50 p-3 sm:grid-cols-3">
                <Field label={`Baris ${i + 1} — Akun`}>
                  <select name={`line${i}_account`} className={inputCls}>
                    <option value="">— pilih akun —</option>
                    {coa.map((a) => (
                      <option key={a.id} value={a.code}>{a.code} — {a.name}</option>
                    ))}
                  </select>
                </Field>
                <Field label="Debit (Rp)"><input name={`line${i}_debit`} type="number" min="0" className={inputCls} placeholder="0" /></Field>
                <Field label="Kredit (Rp)"><input name={`line${i}_kredit`} type="number" min="0" className={inputCls} placeholder="0" /></Field>
              </div>
            ))}
            <SubmitButton label="Simpan jurnal" />
          </form>
        </Card>
      )}
    </div>
  );
}
