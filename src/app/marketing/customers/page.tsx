import { connection } from "next/server";
import { loadCustomers, loadSalesOrders } from "@/lib/data";
import { hasDb } from "@/db";
import { canManage } from "@/lib/rbac";
import { createCustomer } from "@/app/actions";
import { getMemberData, createMemberForm } from "@/app/actions-member";
import { Card, CardHeader, PageHeader, TableWrap, Th, Td, Money, Empty, Field, inputCls, SubmitButton, NoDbNote, Badge, RowButton } from "@/components/ui";

export default async function CustomersPage() {
  await connection();
  const [customers, sos, canEdit, memberData] = await Promise.all([
    loadCustomers(),
    loadSalesOrders(),
    canManage("Customer & After-Sales"),
    getMemberData(),
  ]);
  const memberByCustomer = new Map(memberData.members.map((m) => [m.customerId, m]));
  const totalByCustomer = new Map<string, number>();
  for (const so of sos) totalByCustomer.set(so.customerId, (totalByCustomer.get(so.customerId) ?? 0) + so.total);
  return (
    <div>
      <PageHeader title="Customer & After-Sales" sub="Data pelanggan dan riwayat pembeliannya. Pelanggan adalah data master — dipakai di quotation, sales order, dan piutang." />
      {!hasDb && <NoDbNote />}
      <Card>
        <CardHeader title="Semua pelanggan" sub={`${customers.length} pelanggan tercatat.`} />
        <TableWrap>
          <table className="w-full min-w-[640px] border-collapse">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/60">
                <Th>ID</Th><Th>Nama</Th><Th>Sumber</Th><Th>Kontak</Th><Th>Total pembelian</Th><Th>Member</Th>
                {canEdit && <Th>Aksi</Th>}
              </tr>
            </thead>
            <tbody>
              {customers.map((c) => {
                const m = memberByCustomer.get(c.id);
                return (
                <tr key={c.id} className="border-b border-slate-100 last:border-0">
                  <Td className="font-mono text-xs">{c.id}</Td>
                  <Td className="font-semibold text-slate-900">{c.name}<br /><span className="font-normal text-xs text-slate-500">{c.address}</span></Td>
                  <Td>{c.source || "—"}</Td>
                  <Td className="text-xs">{c.phone}<br />{c.email}</Td>
                  <Td><Money value={totalByCustomer.get(c.id) ?? 0} /></Td>
                  <Td>
                    {m ? (
                      <><Badge tone={m.tier === "Gold" ? "amber" : m.tier === "Platinum" ? "violet" : m.tier === "Silver" ? "sky" : "stone"}>{m.tier}</Badge><br /><span className="text-xs text-slate-500">{m.pointsBalance.toLocaleString("id-ID")} poin</span></>
                    ) : (
                      <span className="text-xs text-slate-400">Bukan member</span>
                    )}
                  </Td>
                  {canEdit && (
                    <Td>
                      {!m && (
                        <form action={createMemberForm}>
                          <input type="hidden" name="customerId" value={c.id} />
                          <RowButton label="Jadikan Member" tone="primary" />
                        </form>
                      )}
                    </Td>
                  )}
                </tr>
                );
              })}
            </tbody>
          </table>
          {customers.length === 0 && <Empty text="Belum ada pelanggan." />}
        </TableWrap>
      </Card>
      {canEdit && (
        <Card className="mt-4">
          <CardHeader title="Tambah pelanggan" sub="Pelanggan baru langsung bisa dipakai di penawaran." />
          <form action={createCustomer} className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Nama"><input name="name" required className={inputCls} placeholder="Nama / perusahaan" /></Field>
            <Field label="Kontak (nama orang)"><input name="contact" className={inputCls} placeholder="Nama penanggung jawab" /></Field>
            <Field label="No. WA / Telepon"><input name="phone" className={inputCls} placeholder="08xxxxxxxxxx" /></Field>
            <Field label="Email"><input name="email" type="email" className={inputCls} placeholder="email@contoh.id" /></Field>
            <Field label="Sumber"><input name="source" className={inputCls} placeholder="WhatsApp / Referral / Pameran" /></Field>
            <Field label="Alamat"><input name="address" className={inputCls} placeholder="Alamat lengkap" /></Field>
            <div className="sm:col-span-2 lg:col-span-3"><SubmitButton label="Simpan pelanggan" /></div>
          </form>
        </Card>
      )}
    </div>
  );
}
