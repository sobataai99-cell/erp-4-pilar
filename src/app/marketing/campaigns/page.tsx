import { connection } from "next/server";
import { loadCampaigns, loadCustomers, loadSalesOrders } from "@/lib/data";
import { hasDb } from "@/db";
import { canManage } from "@/lib/rbac";
import { createCampaign, createCustomer } from "@/app/actions";
import { Card, CardHeader, PageHeader, TableWrap, Th, Td, Money, Empty, Field, inputCls, SubmitButton, NoDbNote } from "@/components/ui";

export default async function CampaignsPage() {
  await connection();
  const [campaigns, canEdit] = await Promise.all([loadCampaigns(), canManage("Campaign & Promosi")]);
  return (
    <div>
      <PageHeader title="Campaign & Promosi" sub="Program promosi dan iklan: nama, periode, dan anggaran. Biaya campaign tercatat di anggaran Finansial." />
      {!hasDb && <NoDbNote />}
      <Card>
        <CardHeader title="Semua campaign" sub={`${campaigns.length} campaign tercatat.`} />
        <TableWrap>
          <table className="w-full min-w-[640px] border-collapse">
            <thead>
              <tr className="border-b border-stone-100 bg-stone-50/60">
                <Th>ID</Th><Th>Nama</Th><Th>Periode</Th><Th>Anggaran</Th>
              </tr>
            </thead>
            <tbody>
              {campaigns.map((c) => (
                <tr key={c.id} className="border-b border-stone-100 last:border-0">
                  <Td className="font-mono text-xs">{c.id}</Td>
                  <Td className="font-semibold text-stone-900">{c.name}<br /><span className="font-normal text-xs text-stone-500">{c.channel}</span></Td>
                  <Td className="text-xs">{c.startDate} s/d {c.endDate}</Td>
                  <Td><Money value={c.budget} /></Td>
                </tr>
              ))}
            </tbody>
          </table>
          {campaigns.length === 0 && <Empty text="Belum ada campaign." />}
        </TableWrap>
      </Card>
      {canEdit && (
        <Card className="mt-4">
          <CardHeader title="Tambah campaign" sub="Anggaran campaign dipakai sebagai acuan di modul Budgeting." />
          <form action={createCampaign} className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Nama campaign"><input name="name" required className={inputCls} placeholder="Mis. Pameran Furnitur Des 2026" /></Field>
            <Field label="Kanal"><input name="channel" className={inputCls} placeholder="Instagram / Pameran / WhatsApp" /></Field>
            <Field label="Tanggal mulai"><input name="startDate" type="date" className={inputCls} /></Field>
            <Field label="Tanggal selesai"><input name="endDate" type="date" className={inputCls} /></Field>
            <Field label="Anggaran (Rp)"><input name="budget" type="number" min="0" className={inputCls} placeholder="0" /></Field>
            <div className="sm:col-span-2 lg:col-span-4"><SubmitButton label="Simpan campaign" /></div>
          </form>
        </Card>
      )}
    </div>
  );
}
