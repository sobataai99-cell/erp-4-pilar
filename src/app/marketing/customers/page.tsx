import { connection } from "next/server";
import { loadCustomers, loadSalesOrders, loadLeads, loadCampaigns, loadEmployees, fmtDate, dateInJakarta } from "@/lib/data";
import { LEAD_SOURCES, stageLabel } from "@/lib/catalog";
import { salesAssignmentLabel } from "@/lib/sales";
import { normalizePhone } from "@/lib/leads";
import { hasDb } from "@/db";
import { canManage } from "@/lib/rbac";
import { createCustomer, updateCustomer } from "@/app/actions";
import { getMemberData, createMemberForm } from "@/app/actions-member";
import { Card, CardHeader, PageHeader, TableWrap, Th, Td, Money, Empty, Field, inputCls, SubmitButton, NoDbNote, Badge, RowButton } from "@/components/ui";
import { ContactLinks } from "@/components/ContactLinks";
import { AutoSelect } from "@/components/AutoFilter";

export default async function CustomersPage({ searchParams }: { searchParams: Promise<{ pesan?: string; detail?: string; kategori?: string }> }) {
  await connection();
  const params = await searchParams;
  const [customers, sos, canEdit, memberData, leads, campaigns, employees] = await Promise.all([
    loadCustomers(),
    loadSalesOrders(),
    canManage("Customer & After-Sales"),
    getMemberData(),
    loadLeads(),
    loadCampaigns(),
    loadEmployees(),
  ]);
  const customerById = new Map(customers.map((c) => [c.id, c]));
  const campaignById = new Map(campaigns.map((c) => [c.id, c]));
  const employeeById = new Map(employees.map((e) => [e.id, e]));
  const leadsByCustomer = new Map<string, typeof leads>();
  for (const l of leads) {
    if (!l.customerId) continue;
    const list = leadsByCustomer.get(l.customerId) ?? [];
    list.push(l);
    leadsByCustomer.set(l.customerId, list);
  }
  const broughtCustomers = new Map<string, typeof customers>();
  for (const c of customers) {
    if (!c.referredByCustomerId) continue;
    const list = broughtCustomers.get(c.referredByCustomerId) ?? [];
    list.push(c);
    broughtCustomers.set(c.referredByCustomerId, list);
  }
  const broughtLeads = new Map<string, typeof leads>();
  for (const l of leads) {
    if (!l.referredByCustomerId) continue;
    const list = broughtLeads.get(l.referredByCustomerId) ?? [];
    list.push(l);
    broughtLeads.set(l.referredByCustomerId, list);
  }
  const memberByCustomer = new Map(memberData.members.map((m) => [m.customerId, m]));
  const kategoriCustomer = ["eksisting", "new", "retail"].includes(params.kategori ?? "") ? params.kategori! : "semua";
  const orderedCustomerIds = new Set(sos.map((so) => so.customerId));
  const shownCustomers = customers.filter((c) => {
    if (kategoriCustomer === "retail") return c.id === "CUST-RETAIL";
    if (kategoriCustomer === "eksisting") return c.id !== "CUST-RETAIL" && orderedCustomerIds.has(c.id);
    if (kategoriCustomer === "new") return c.id !== "CUST-RETAIL" && !orderedCustomerIds.has(c.id);
    return true;
  });
  const totalByCustomer = new Map<string, number>();
  for (const so of sos) totalByCustomer.set(so.customerId, (totalByCustomer.get(so.customerId) ?? 0) + so.total);
  return (
    <div>
      <PageHeader title="Customer & After-Sales" sub="Satu wajah, dua catatan: customer lahir saat lead menang/order masuk, riwayat lead-nya tetap tampil di sini. Semua customer berpotensi member — tinggal diaktifkan. Lengkapi data pelanggan DI SINI." />
      {!hasDb && <NoDbNote />}
      {params.pesan === "ok" && (
        <div className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{params.detail ?? "Berhasil."}</div>
      )}
      {params.pesan === "gagal" && (
        <div className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{params.detail ?? "Gagal."}</div>
      )}
      {canEdit && (
        <Card className="mb-3">
          <CardHeader title="Tambah pelanggan" sub="Pelanggan baru langsung bisa dipakai di penawaran." />
          <form action={createCustomer} className="grid gap-3 p-3 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Nama"><input name="name" required className={inputCls} placeholder="Nama / perusahaan" /></Field>
            <Field label="Kontak (nama orang)"><input name="contact" className={inputCls} placeholder="Nama penanggung jawab" /></Field>
            <Field label="No. WA / Telepon"><input name="phone" className={inputCls} placeholder="08xxxxxxxxxx" /></Field>
            <Field label="Nama akun / username"><input name="contactHandle" className={inputCls} placeholder="username / nama akun" /></Field>
            <Field label="Email"><input name="email" type="email" className={inputCls} placeholder="email@contoh.id" /></Field>
            <Field label="Sumber">
              <select name="source" defaultValue="" className={inputCls}>
                <option value="">— pilih sumber —</option>
                {LEAD_SOURCES.map((src) => (
                  <option key={src} value={src}>{src}</option>
                ))}
              </select>
            </Field>
            <Field label="Direferensikan oleh">
              <select name="referredByCustomerId" defaultValue="" className={inputCls}>
                <option value="">— bukan referral —</option>
                {customers.filter((c) => c.id !== "CUST-RETAIL").map((c) => (
                  <option key={c.id} value={c.id}>{c.name} ({c.id}){memberByCustomer.has(c.id) ? " · member" : ""}</option>
                ))}
              </select>
            </Field>
            <Field label="Alamat"><input name="address" className={inputCls} placeholder="Alamat lengkap" /></Field>
            <Field label="Catatan"><input name="notes" className={inputCls} placeholder="Catatan pelanggan" /></Field>
            <div className="sm:col-span-2 lg:col-span-3"><SubmitButton label="Simpan pelanggan" /></div>
          </form>
        </Card>
      )}
      <Card>
        <CardHeader title="Semua pelanggan" sub={`${shownCustomers.length} pelanggan tampil dari ${customers.length} tercatat.`} />
        <form method="get" className="flex flex-wrap items-end gap-2 border-b border-slate-100 px-3 py-2">
          <Field label="Kategori customer">
            <AutoSelect name="kategori" defaultValue={kategoriCustomer} className={inputCls}>
              <option value="semua">Semua (All)</option>
              <option value="eksisting">Eksisting</option>
              <option value="new">New</option>
              <option value="retail">Retail tanpa ID</option>
            </AutoSelect>
          </Field>
        </form>
        <TableWrap>
          <table className="w-full min-w-[1120px] border-collapse">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/60">
                <Th>ID</Th><Th>Nama</Th><Th>Sumber</Th><Th>Kontak</Th><Th>Asal lead</Th><Th>Referral</Th><Th>Total pembelian</Th><Th>Member</Th>
                {canEdit && <Th>Aksi</Th>}
              </tr>
            </thead>
            <tbody>
              {shownCustomers.map((c) => {
                const m = memberByCustomer.get(c.id);
                const originLeads = leadsByCustomer.get(c.id) ?? [];
                const phoneLead = originLeads.length === 0 && normalizePhone(c.phone)
                  ? leads.find((l) => !l.customerId && normalizePhone(l.phone) === normalizePhone(c.phone))
                  : undefined;
                const referrer = c.referredByCustomerId ? customerById.get(c.referredByCustomerId) : undefined;
                const broughtC = broughtCustomers.get(c.id) ?? [];
                const broughtL = broughtLeads.get(c.id) ?? [];
                return (
                <tr key={c.id} className="border-b border-slate-100 last:border-0">
                  <Td className="font-mono text-xs">{c.id}</Td>
                  <Td className="font-semibold text-slate-900">{c.name}<br /><span className="font-normal text-xs text-slate-500">{c.address}</span></Td>
                  <Td>{c.source || "—"}</Td>
                  <Td className="text-xs">
                    {c.phone || c.email || c.contactHandle ? (
                      <ContactLinks source={c.source} phone={c.phone} contactHandle={c.contactHandle} email={c.email} className="flex flex-col items-start gap-1" />
                    ) : "—"}
                  </Td>
                  <Td className="max-w-[260px] text-xs leading-relaxed">
                    {originLeads.length > 0 ? originLeads.map((l) => (
                      <div key={l.id}>
                        <strong>{l.id}</strong> · {l.source}
                        {l.campaignId ? <> · Campaign {campaignById.get(l.campaignId)?.name ?? l.campaignId}</> : null}
                        <br />Masuk {l.createdAt ? fmtDate(dateInJakarta(l.createdAt)) : "—"} · tahap {stageLabel(l.stage)}
                        <br />Sales: {salesAssignmentLabel(l, l.salesEmployeeId ? employeeById.get(l.salesEmployeeId)?.name : null)}
                      </div>
                    )) : phoneLead ? (
                      <span className="text-amber-700">Lead {phoneLead.id} nomor WA sama, belum ditempel</span>
                    ) : (
                      <span className="text-slate-400">Bukan dari lead tercatat</span>
                    )}
                  </Td>
                  <Td className="max-w-[260px] text-xs leading-relaxed">
                    {referrer ? <>Direferensikan oleh<br /><strong>{referrer.name}</strong> ({referrer.id})<br /></> : null}
                    {broughtC.length + broughtL.length > 0 ? (
                      <>Membawa {broughtC.length} customer + {broughtL.length} lead:
                        {broughtC.map((x) => <div key={x.id}>• {x.name} ({x.id})</div>)}
                        {broughtL.map((x) => <div key={x.id}>• Lead {x.name} ({x.id})</div>)}
                      </>
                    ) : !referrer ? <span className="text-slate-400">—</span> : null}
                  </Td>
                  <Td><Money value={totalByCustomer.get(c.id) ?? 0} /></Td>
                  <Td>
                    {m ? (
                      <><Badge tone={m.tier === "Gold" ? "amber" : m.tier === "Platinum" ? "violet" : m.tier === "Silver" ? "sky" : "stone"}>{m.tier}</Badge><br /><span className="text-xs text-slate-500">{m.pointsBalance.toLocaleString("id-ID")} poin</span></>
                    ) : c.id === "CUST-RETAIL" ? (
                      <span className="text-xs text-slate-400">Ember retail</span>
                    ) : (
                      <span className="text-xs text-slate-500">Belum aktif<br />berpotensi member</span>
                    )}
                  </Td>
                  {canEdit && (
                    <Td>
                      <div className="flex flex-col items-start gap-2">
                        <details className="w-full min-w-[210px] rounded-lg border border-slate-200 px-2 py-1.5">
                          <summary className="cursor-pointer text-xs font-semibold text-blue-800">Ubah</summary>
                          <form action={updateCustomer} className="mt-2 flex flex-col gap-1.5">
                            <input type="hidden" name="customerId" value={c.id} />
                            <label className="text-[11px] font-semibold text-slate-500">
                              Nama *
                              <input name="name" required defaultValue={c.name} className="mt-0.5 w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs font-normal" />
                            </label>
                            <label className="text-[11px] font-semibold text-slate-500">
                              Kontak (nama orang)
                              <input name="contact" defaultValue={c.contact} className="mt-0.5 w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs font-normal" />
                            </label>
                            <label className="text-[11px] font-semibold text-slate-500">
                              No. WA / Telepon
                              <input name="phone" defaultValue={c.phone} className="mt-0.5 w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs font-normal" placeholder="08xxxxxxxxxx" />
                            </label>
                            <label className="text-[11px] font-semibold text-slate-500">
                              Nama akun / username
                              <input name="contactHandle" defaultValue={c.contactHandle} className="mt-0.5 w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs font-normal" placeholder="username / nama akun" />
                            </label>
                            <label className="text-[11px] font-semibold text-slate-500">
                              Email
                              <input name="email" type="email" defaultValue={c.email} className="mt-0.5 w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs font-normal" />
                            </label>
                            <label className="text-[11px] font-semibold text-slate-500">
                              Alamat
                              <input name="address" defaultValue={c.address} className="mt-0.5 w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs font-normal" />
                            </label>
                            <label className="text-[11px] font-semibold text-slate-500">
                              Sumber
                              <select name="source" defaultValue={c.source} className="mt-0.5 w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs font-normal">
                                <option value="">— pilih sumber —</option>
                                {c.source && !LEAD_SOURCES.includes(c.source) && <option value={c.source}>{c.source} (data lama)</option>}
                                {LEAD_SOURCES.map((src) => (
                                  <option key={src} value={src}>{src}</option>
                                ))}
                              </select>
                            </label>
                            <label className="text-[11px] font-semibold text-slate-500">
                              Direferensikan oleh
                              <select name="referredByCustomerId" defaultValue={c.referredByCustomerId ?? ""} className="mt-0.5 w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs font-normal">
                                <option value="">— bukan referral —</option>
                                {customers.filter((x) => x.id !== c.id && x.id !== "CUST-RETAIL").map((x) => (
                                  <option key={x.id} value={x.id}>{x.name} ({x.id}){memberByCustomer.has(x.id) ? " · member" : ""}</option>
                                ))}
                              </select>
                            </label>
                            <label className="text-[11px] font-semibold text-slate-500">
                              Catatan
                              <input name="notes" defaultValue={c.notes} className="mt-0.5 w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs font-normal" placeholder="Catatan pelanggan" />
                            </label>
                            <p className="text-[11px] leading-snug text-slate-400">Minimal satu jalur kontak harus terisi — nomor WA, email, atau nama akun.</p>
                            <div><RowButton label="Simpan perubahan" /></div>
                          </form>
                        </details>
                        {!m && c.id !== "CUST-RETAIL" && (
                          <form action={createMemberForm}>
                            <input type="hidden" name="customerId" value={c.id} />
                            <RowButton label="Aktifkan Member" tone="primary" />
                          </form>
                        )}
                      </div>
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
    </div>
  );
}
