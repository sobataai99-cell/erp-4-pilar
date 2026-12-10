import { connection } from "next/server";
import { redirect } from "next/navigation";
import { rp, fmtDate, todayStr } from "@/lib/data";
import { hasDb, db } from "@/db";
import * as schema from "@/db/schema";
import { canManage } from "@/lib/rbac";
import { taxSummary } from "@/lib/tax";
import { isPkp } from "@/lib/settings";
import { cancelTaxInvoice } from "@/app/actions-tax";
import { Card, CardHeader, PageHeader, TableWrap, Th, Td, Money, Empty, Field, inputCls, SubmitButton, NoDbNote, Stat, StatusBadge, RowButton, Badge } from "@/components/ui";

type SearchParams = { periode?: string; pesan?: string; detail?: string };

async function loadTax(period: string) {
  if (!db) return { invoices: [], inputs: [] };
  try {
    const invoices = (await db.select().from(schema.taxInvoices))
      .filter((t) => t.date.startsWith(period))
      .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
    const inputs = (await db.select().from(schema.taxInputs))
      .filter((t) => t.date.startsWith(period))
      .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
    return { invoices, inputs };
  } catch {
    return { invoices: [], inputs: [] };
  }
}

async function submitCancelTaxInvoice(formData: FormData) {
  "use server";
  const id = Number(formData.get("id") ?? 0);
  const periode = String(formData.get("periode") ?? "");
  const r = await cancelTaxInvoice(id);
  if (r.ok) redirect(`/finansial/pajak?periode=${periode}&pesan=ok&detail=${encodeURIComponent("Faktur pajak dibatalkan.")}`);
  redirect(`/finansial/pajak?periode=${periode}&pesan=gagal&detail=${encodeURIComponent(r.error ?? "Gagal membatalkan faktur.")}`);
}

export default async function PajakPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await connection();
  const params = await searchParams;
  const periode = /^\d{4}-\d{2}$/.test(params.periode ?? "") ? params.periode! : todayStr().slice(0, 7);
  const [summary, { invoices, inputs }, pkp, canEdit] = await Promise.all([
    taxSummary(periode),
    loadTax(periode),
    isPkp(),
    canManage("Pajak & Faktur Pajak"),
  ]);
  return (
    <div>
      <PageHeader
        title="Pajak & Faktur Pajak"
        sub="PPn Keluaran dari faktur penjualan, PPn Masukan dari pembelian, dan faktur pajak yang sudah terbit. Faktur pajak yang dibatalkan tidak lagi dihitung dalam rekap."
        action={
          <a
            href={`/finansial/pajak/export?periode=${periode}`}
            className="rounded-xl bg-blue-800 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-900"
          >
            Ekspor CSV
          </a>
        }
      />
      {!hasDb && <NoDbNote />}
      {params.pesan === "ok" && (
        <div className="mb-5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{params.detail ?? "Berhasil."}</div>
      )}
      {params.pesan === "gagal" && (
        <div className="mb-5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{params.detail ?? "Gagal."}</div>
      )}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <form method="get" className="flex flex-wrap items-end gap-3">
          <Field label="Periode">
            <input name="periode" type="month" required defaultValue={periode} className={inputCls} />
          </Field>
          <SubmitButton label="Tampilkan" />
        </form>
        {pkp ? <Badge tone="emerald">PKP aktif — PPn 11% dipungut</Badge> : <Badge tone="amber">Bukan PKP — PPn tidak dipungut</Badge>}
      </div>

      <div className="mb-4 grid gap-4 sm:grid-cols-3">
        <Stat label="PPn Keluaran" value={rp(summary.keluaran)} sub={`Faktur pajak terbit periode ${periode}`} variant="blue" />
        <Stat label="PPn Masukan" value={rp(summary.masukan)} sub="PPn dari pembelian periode ini" variant="green" />
        <Stat label="PPn harus dibayar" value={rp(summary.bayar)} sub="Keluaran − masukan (bila positif)" variant={summary.bayar > 0 ? "red" : "green"} />
      </div>

      <Card>
        <CardHeader title="Faktur pajak" sub={`${invoices.length} faktur pada periode ${periode}.`} />
        <TableWrap>
          <table className="w-full min-w-[720px] border-collapse">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/60">
                <Th>Nomor faktur pajak</Th><Th>Tanggal</Th><Th>DPP</Th><Th>PPn</Th><Th>Total</Th><Th>Status</Th>{canEdit && <Th>Aksi</Th>}
              </tr>
            </thead>
            <tbody>
              {invoices.map((t) => (
                <tr key={t.id} className="border-b border-slate-100 last:border-0">
                  <Td className="font-mono text-xs font-semibold text-slate-900">{t.nomor}<br /><span className="font-normal text-slate-400">Faktur {t.invoiceId}</span></Td>
                  <Td>{fmtDate(t.date)}</Td>
                  <Td><Money value={t.dpp} /></Td>
                  <Td><Money value={t.ppn} /></Td>
                  <Td><Money value={t.total} /></Td>
                  <Td><StatusBadge status={t.status === "terbit" ? "disetujui" : "dibatalkan"} /> <span className="text-xs text-slate-500">{t.status}</span></Td>
                  {canEdit && (
                    <Td>
                      {t.status === "terbit" && (
                        <form action={submitCancelTaxInvoice}>
                          <input type="hidden" name="id" value={t.id} />
                          <input type="hidden" name="periode" value={periode} />
                          <RowButton label="Batalkan" tone="danger" />
                        </form>
                      )}
                    </Td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          {invoices.length === 0 && <Empty text="Belum ada faktur pajak pada periode ini." />}
        </TableWrap>
      </Card>

      <Card className="mt-4">
        <CardHeader title="PPn Masukan (pembelian)" sub={`${inputs.length} catatan pada periode ${periode}.`} />
        <TableWrap>
          <table className="w-full min-w-[560px] border-collapse">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/60">
                <Th>Purchase Order</Th><Th>Tanggal</Th><Th>DPP</Th><Th>PPn</Th>
              </tr>
            </thead>
            <tbody>
              {inputs.map((t) => (
                <tr key={t.id} className="border-b border-slate-100 last:border-0">
                  <Td className="font-mono text-xs">{t.purchaseOrderId || "-"}</Td>
                  <Td>{fmtDate(t.date)}</Td>
                  <Td><Money value={t.dpp} /></Td>
                  <Td><Money value={t.ppn} /></Td>
                </tr>
              ))}
            </tbody>
          </table>
          {inputs.length === 0 && <Empty text="Belum ada PPn Masukan pada periode ini." />}
        </TableWrap>
      </Card>
    </div>
  );
}
