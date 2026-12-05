import { connection } from "next/server";
import { loadLeads, rp } from "@/lib/data";
import { hasDb } from "@/db";
import { canManage } from "@/lib/rbac";
import { LEAD_STAGES, LEAD_SOURCES } from "@/lib/catalog";
import { createLead, updateLeadStage } from "@/app/actions";
import { Card, CardHeader, PageHeader, TableWrap, Th, Td, StatusBadge, Money, Empty, Field, inputCls, SubmitButton, NoDbNote, RowButton } from "@/components/ui";

async function changeStage(formData: FormData) {
  "use server";
  await updateLeadStage(String(formData.get("leadId")), String(formData.get("stage")));
}

export default async function LeadsPage() {
  await connection();
  const [leads, canEdit] = await Promise.all([loadLeads(), canManage("Leads & CRM")]);
  return (
    <div>
      <PageHeader title="Leads & CRM" sub="Calon pelanggan yang masuk dari semua sumber. Pindahkan tahapnya begitu ada kabar — dari baru sampai menang atau kalah." />
      {!hasDb && <NoDbNote />}
      <Card>
        <CardHeader title="Semua lead" sub={`${leads.length} lead tercatat.`} />
        <TableWrap>
          <table className="w-full min-w-[720px] border-collapse">
            <thead>
              <tr className="border-b border-stone-100 bg-stone-50/60">
                <Th>ID</Th><Th>Nama</Th><Th>Sumber</Th><Th>Tahap</Th><Th>Nilai</Th><Th>Catatan</Th>
                {canEdit && <Th>Aksi</Th>}
              </tr>
            </thead>
            <tbody>
              {leads.map((l) => (
                <tr key={l.id} className="border-b border-stone-100 last:border-0">
                  <Td className="font-mono text-xs">{l.id}</Td>
                  <Td className="font-semibold text-stone-900">{l.name}<br /><span className="font-normal text-xs text-stone-500">{l.phone} {l.email ? `· ${l.email}` : ""}</span></Td>
                  <Td>{l.source}</Td>
                  <Td><StatusBadge status={l.stage} /></Td>
                  <Td><Money value={l.value} /></Td>
                  <Td className="max-w-[220px] text-xs leading-relaxed">{l.notes}</Td>
                  {canEdit && (
                    <Td>
                      <form action={changeStage} className="flex gap-2">
                        <input type="hidden" name="leadId" value={l.id} />
                        <select name="stage" defaultValue={l.stage} className="rounded-lg border border-stone-200 px-2 py-1.5 text-xs" aria-label="Ubah tahap">
                          {LEAD_STAGES.map((s) => (
                            <option key={s} value={s}>{s}</option>
                          ))}
                        </select>
                        <RowButton label="Simpan" />
                      </form>
                    </Td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          {leads.length === 0 && <Empty text="Belum ada lead." />}
        </TableWrap>
      </Card>

      {canEdit && (
        <Card className="mt-4">
          <CardHeader title="Tambah lead baru" sub="Lead baru masuk ke tahap “baru” dan muncul di Pipeline." />
          <form action={createLead} className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Nama"><input name="name" required className={inputCls} placeholder="Nama calon pelanggan" /></Field>
            <Field label="No. WA / Telepon"><input name="phone" className={inputCls} placeholder="08xxxxxxxxxx" /></Field>
            <Field label="Email"><input name="email" type="email" className={inputCls} placeholder="email@contoh.id" /></Field>
            <Field label="Sumber">
              <select name="source" className={inputCls}>
                {LEAD_SOURCES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </Field>
            <Field label="Perkiraan nilai (Rp)"><input name="value" type="number" min="0" className={inputCls} placeholder="0" /></Field>
            <Field label="Catatan"><input name="notes" className={inputCls} placeholder="Mis. tanya harga meja, butuh 20 unit" /></Field>
            <div className="sm:col-span-2 lg:col-span-3"><SubmitButton label="Simpan lead" /></div>
          </form>
        </Card>
      )}
    </div>
  );
}
