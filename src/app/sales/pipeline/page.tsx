import { connection } from "next/server";
import Link from "next/link";
import { loadCustomers, loadEmployees, loadLeadTouches, loadLeads, loadProducts, loadSalesOrders, rp, todayStr } from "@/lib/data";
import { hasDb } from "@/db";
import { canManage } from "@/lib/rbac";
import { LEAD_SOURCES, LEAD_STAGES, OPPORTUNITY_TYPES, labelOf, stageLabel } from "@/lib/catalog";
import { createLead, updateLeadStage } from "@/app/actions";
import { updateLeadFollowUp } from "@/app/actions-live";
import { SalesSelect } from "@/components/SalesSelect";
import { MasterSearch } from "@/components/MasterSearch";
import { NO_SALES_VALUE, loadSalesOptions, currentLoginSalesSelection, salesAssignmentLabel } from "@/lib/sales";
import { ContactLinks } from "@/components/ContactLinks";
import { parseTimeFilter, leadInTimeFilter } from "@/components/TimeFilterFields";
import { TimeFilterPanel } from "@/components/TimeFilterPanel";
import { AutoSearchInput, AutoSelect } from "@/components/AutoFilter";
import StageSelect from "@/app/marketing/leads/StageSelect";
import { ResetForm } from "@/components/ResetForm";
import { Card, CardHeader, PageHeader, Stat, TableWrap, Th, Td, Money, Empty, Field, inputCls, SubmitButton, NoDbNote, RowButton, stickyTopCls, filterBarCls, stickyStatsCls } from "@/components/ui";

async function changeStage(formData: FormData) {
  "use server";
  await updateLeadStage(String(formData.get("leadId")), String(formData.get("stage")));
}

export default async function SalesPipelinePage({ searchParams }: { searchParams: Promise<{ q?: string; waktu?: string; periode?: string; kategori?: string; regu?: string }> }) {
  await connection();
  const params = await searchParams;
  const q = (params.q ?? "").trim();
  const timeFilter = parseTimeFilter(params);
  const kategori = params.kategori === "new" || params.kategori === "eksisting" ? params.kategori : "semua";
  const regu = ["online", "offline", "tanpa_sales"].includes(params.regu ?? "") ? params.regu! : "semua";
  const [leads, customers, employees, touches, products, orders, salesOptions, defaultSales, canEdit] = await Promise.all([
    loadLeads(), loadCustomers(), loadEmployees(), loadLeadTouches(), loadProducts(), loadSalesOrders(),
    loadSalesOptions(), currentLoginSalesSelection(), canManage("Pipeline & Follow-up"),
  ]);
  const employeeById = new Map(employees.map((e) => [e.id, e]));
  const customerById = new Map(customers.map((c) => [c.id, c]));
  const productById = new Map(products.map((p) => [p.id, p]));
  const touchCount = new Map<string, number>();
  for (const t of touches) touchCount.set(t.leadId, (touchCount.get(t.leadId) ?? 0) + 1);
  const verified = leads.filter((l) => {
    if (l.verificationStatus === "perlu_verifikasi") return false;
    if (!leadInTimeFilter(l.createdAt, timeFilter)) return false;
    if (q) {
      const hay = `${l.name} ${l.phone} ${l.contactHandle} ${l.email ?? ""} ${l.address ?? ""}`.toLowerCase();
      if (!hay.includes(q.toLowerCase())) return false;
    }
    return true;
  });
  const handover = verified.filter((l) => l.stage === "baru" && l.touchType !== "personal");
  const salesStages = LEAD_STAGES.filter((s) => s !== "baru");
  const filtered = verified.filter((l) => {
    if (l.stage === "baru") return false;
    if (kategori !== "semua" && l.category !== kategori) return false;
    if (regu === "tanpa_sales" && !l.salesNoSales) return false;
    if ((regu === "online" || regu === "offline") && employeeById.get(l.salesEmployeeId ?? "")?.salesTeam !== regu) return false;
    return true;
  });
  const active = filtered.filter((l) => !["menang", "kalah"].includes(l.stage));
  const today = todayStr();
  const dueFollowUp = active.filter((l) => l.followUpDate && l.followUpDate <= today);
  const historyOf = (customerId: string) => {
    const mine = orders.filter((o) => o.customerId === customerId);
    const total = mine.reduce((s, o) => s + o.total, 0);
    return { count: mine.length, total, aov: mine.length ? Math.round(total / mine.length) : 0 };
  };

  return (
    <div>
      <div className={stickyTopCls}>
      <PageHeader title="Pipeline & Follow-up" sub="Penggarapan lead oleh Sales — data yang sama dengan Lead & Pipeline di Marketing." />
      <div className={`${stickyStatsCls} mb-2 lg:grid-cols-4`}>
        <Stat label="Antrian serah terima" value={String(handover.length)} sub="tahap Tertarik dari Marketing" />
        <Stat label="Pipeline aktif" value={String(active.length)} sub={`New ${active.filter((l) => l.category !== "eksisting").length} · Eksisting ${active.filter((l) => l.category === "eksisting").length}`} />
        <Stat label="Follow-up jatuh tempo" value={String(dueFollowUp.length)} sub="jadwal hari ini / lewat" />
        <Stat label="Menang" value={String(filtered.filter((l) => l.stage === "menang").length)} sub="semua kategori terfilter" />
      </div>
        <form method="get" className={filterBarCls}>
          <Field label="Cari">
            <AutoSearchInput name="q" defaultValue={q} className={inputCls} placeholder="Nama / telepon / username / email / alamat" />
          </Field>
          <TimeFilterPanel filter={timeFilter} />
          <Field label="Kategori">
            <AutoSelect name="kategori" defaultValue={kategori} className={inputCls}>
              <option value="semua">Semua (All)</option>
              <option value="new">Lead New</option>
              <option value="eksisting">Lead Eksisting</option>
            </AutoSelect>
          </Field>
          <Field label="Regu sales">
            <AutoSelect name="regu" defaultValue={regu} className={inputCls}>
              <option value="semua">Semua (All)</option>
              <option value="online">Online</option>
              <option value="offline">Offline</option>
              <option value="tanpa_sales">Tanpa sales</option>
            </AutoSelect>
          </Field>
          <div className="flex gap-2">
            <a href="/sales/pipeline" className="rounded-xl bg-white px-4 py-2 text-sm font-semibold text-slate-700 ring-1 ring-inset ring-slate-200 hover:bg-slate-50">Reset</a>
          </div>
        </form>
      </div>
      {!hasDb && <NoDbNote />}

      {canEdit && (
        <Card className="mb-3">
          <CardHeader title="Tambah Lead Eksisting (kontak personal Sales)" sub="Lahir sebagai Prospek, sumber peluang Aktivitas Sales." />
          <ResetForm action={createLead} className="grid gap-3 p-3 sm:grid-cols-2 lg:grid-cols-3">
            <input type="hidden" name="category" value="eksisting" />
            <input type="hidden" name="touchType" value="personal" />
            <input type="hidden" name="opportunitySource" value="aktivitas_sales" />
            <input type="hidden" name="attachExistingCustomer" value="1" />
            <Field label="Customer lama *" hint="Ketik sebagian nama/ID/nomor untuk mencari.">
              <MasterSearch name="customerId" required placeholder="Ketik nama / ID / nomor customer…" options={customers.filter((c) => c.id !== "CUST-RETAIL").map((c) => ({ id: c.id, label: c.name, hint: [c.phone, `${historyOf(c.id).count} order`, `AOV ${rp(historyOf(c.id).aov)}`].filter(Boolean).join(" · ") }))} />
            </Field>
            <Field label="Nama kontak *"><input name="name" required className={inputCls} placeholder="Nama customer / PIC" /></Field>
            <Field label="No. WA / Telepon"><input name="phone" className={inputCls} placeholder="08xxxxxxxxxx" /></Field>
            <Field label="Nama akun / username"><input name="contactHandle" className={inputCls} /></Field>
            <Field label="Channel Asal *">
              <select name="source" required defaultValue="WhatsApp" className={inputCls}>
                {LEAD_SOURCES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </Field>
            <Field label="Jenis peluang">
              <select name="opportunityType" defaultValue="beli_lagi" className={inputCls}>
                {OPPORTUNITY_TYPES.filter((o) => o.id !== "order_baru").map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
              </select>
            </Field>
            <Field label="Produk diminati" hint="Ketik sebagian nama/SKU untuk mencari.">
              <MasterSearch name="productId" placeholder="Ketik nama / SKU produk…" options={products.map((p) => ({ id: p.id, label: p.name, hint: rp(p.salePrice) }))} />
            </Field>
            <Field label="Sales penanggung jawab *">
              <SalesSelect options={salesOptions} defaultValue={defaultSales || NO_SALES_VALUE} className={inputCls} />
            </Field>
            <Field label="Perkiraan nilai (Rp)"><input name="value" type="number" min="0" className={inputCls} placeholder="0" /></Field>
            <Field label="Jadwal follow-up"><input name="followUpDate" type="date" className={inputCls} /></Field>
            <Field label="Catatan kebutuhan"><input name="notes" className={inputCls} placeholder="Mis. butuh meja lagi 10 unit" /></Field>
            <div className="sm:col-span-2 lg:col-span-3"><SubmitButton label="Simpan Lead Eksisting" /></div>
          </ResetForm>
        </Card>
      )}

      {canEdit && (
        <Card className="mb-3">
          <CardHeader title="Tambah Lead New (kontak personal Sales)" sub="Orang baru hasil canvassing/WA personal Sales — lahir sebagai Prospek, sumber peluang Aktivitas Sales, tidak menempel campaign/aktivitas Marketing." />
          <ResetForm action={createLead} className="grid gap-3 p-3 sm:grid-cols-2 lg:grid-cols-3">
            <input type="hidden" name="touchType" value="personal" />
            <input type="hidden" name="opportunitySource" value="aktivitas_sales" />
            <Field label="Nama *"><input name="name" required className={inputCls} placeholder="Nama calon pelanggan baru" /></Field>
            <Field label="No. WA / Telepon"><input name="phone" className={inputCls} placeholder="08xxxxxxxxxx" /></Field>
            <Field label="Nama akun / username" hint="Nomor WA atau username wajib salah satu."><input name="contactHandle" className={inputCls} /></Field>
            <Field label="Channel Asal *">
              <select name="source" required defaultValue="WhatsApp" className={inputCls}>
                {LEAD_SOURCES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </Field>
            <Field label="Produk diminati" hint="Ketik sebagian nama/SKU untuk mencari.">
              <MasterSearch name="productId" placeholder="Ketik nama / SKU produk…" options={products.map((p) => ({ id: p.id, label: p.name, hint: rp(p.salePrice) }))} />
            </Field>
            <Field label="Sales penanggung jawab *">
              <SalesSelect options={salesOptions} defaultValue={defaultSales || NO_SALES_VALUE} className={inputCls} />
            </Field>
            <Field label="Perkiraan nilai (Rp)"><input name="value" type="number" min="0" className={inputCls} placeholder="0" /></Field>
            <Field label="Jadwal follow-up"><input name="followUpDate" type="date" className={inputCls} /></Field>
            <Field label="Catatan kebutuhan"><input name="notes" className={inputCls} placeholder="Mis. hasil canvassing, butuh meja 10 unit" /></Field>
            <div className="sm:col-span-2 lg:col-span-3"><SubmitButton label="Simpan Lead New personal" /></div>
          </ResetForm>
        </Card>
      )}

      {handover.length > 0 && (
        <Card className="mb-3">
          <CardHeader
            title={`Antrian Serah Terima — Tahap Tertarik (${handover.length})`}
            sub="Belum masuk Pipeline Sales. Saring kebutuhan lalu naikkan ke Prospek untuk mulai digarap Sales."
          />
          <div className="grid grid-cols-1 gap-2.5 p-3 md:grid-cols-2 lg:grid-cols-3">
            {handover.map((l) => (
              <div key={l.id} className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 text-xs">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-bold text-slate-900">
                        {l.name} <span className="font-normal text-slate-400">{l.id}</span>
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {l.source} · {l.category === "eksisting" ? "Lead Eksisting" : "Lead New"}
                        {l.value > 0 ? ` · ${rp(l.value)}` : ""}
                      </p>
                    </div>
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                      Tertarik
                    </span>
                  </div>
                  {l.notes && <p className="mt-1.5 text-[11px] text-slate-600">{l.notes}</p>}
                </div>
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-2">
                  <ContactLinks source={l.source} phone={l.phone} contactHandle={l.contactHandle} />
                  {canEdit && (
                    <form action={changeStage}>
                      <input type="hidden" name="leadId" value={l.id} />
                      <input type="hidden" name="stage" value="kualifikasi" />
                      <button
                        type="submit"
                        className="rounded-lg bg-blue-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-blue-800"
                      >
                        Terima → Prospek
                      </button>
                    </form>
                  )}
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      <Card>
        <CardHeader title="Pipeline Sales" sub="Prospek sampai Menang/Kalah; perubahan tahap tercermin di Marketing." />
        <div className="flex flex-wrap gap-2 border-b border-slate-100 px-5 py-3">
          {salesStages.map((stage) => (
            <span key={stage} className="rounded-full bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-700 ring-1 ring-inset ring-slate-200">
              {stageLabel(stage)}: {filtered.filter((l) => l.stage === stage).length}
            </span>
          ))}
        </div>
        <TableWrap>
          <table className="w-full min-w-[980px] border-collapse">
            <thead><tr className="border-b border-slate-100 bg-slate-50/60">
              <Th>Lead</Th><Th>Kategori / Jenis</Th><Th>Channel Asal</Th><Th>Nilai</Th><Th>Sales / Regu</Th><Th>Follow-up</Th><Th>Tahap</Th><Th>Aksi</Th>
            </tr></thead>
            <tbody>
              {filtered.map((l) => {
                const hist = l.customerId ? historyOf(l.customerId) : null;
                return (
                  <tr key={l.id} className="border-b border-slate-100 last:border-0">
                    <Td className="font-semibold text-slate-900">
                      {l.name} <span className="text-xs font-normal text-slate-400">{l.id}</span>
                      <span className="mt-1 block"><ContactLinks source={l.source} phone={l.phone} contactHandle={l.contactHandle} /></span>
                      {l.customerId && <span className="block text-xs font-normal text-slate-500">{customerById.get(l.customerId)?.name ?? l.customerId} ({l.customerId}){hist ? ` · ${hist.count} order · AOV ${rp(hist.aov)}` : ""}</span>}
                      {(touchCount.get(l.id) ?? 0) > 1 && <span className="block text-xs font-normal text-slate-500">{touchCount.get(l.id)} sentuhan tercatat</span>}
                    </Td>
                    <Td className="text-xs">{l.category === "eksisting" ? "Lead Eksisting" : "Lead New"}<span className="block text-slate-500">{labelOf(OPPORTUNITY_TYPES, l.opportunityType)}{l.productId ? ` · ${productById.get(l.productId)?.name ?? l.productId}` : ""}</span></Td>
                    <Td>{l.source}</Td>
                    <Td><Money value={l.value} /></Td>
                    <Td className="text-xs">{salesAssignmentLabel(l, employeeById.get(l.salesEmployeeId ?? "")?.name)}<span className="block text-slate-500">{employeeById.get(l.salesEmployeeId ?? "")?.salesTeam || "—"}</span></Td>
                    <Td className="text-xs">
                      {l.followUpDate ? <span className={l.followUpDate <= today && !["menang", "kalah"].includes(l.stage) ? "font-bold text-rose-700" : ""}>{l.followUpDate}</span> : "—"}
                      {l.lostReason && <span className="block text-slate-500">Alasan kalah: {l.lostReason}</span>}
                    </Td>
                    <Td>{canEdit ? <StageSelect leadId={l.id} stage={l.stage} stages={LEAD_STAGES} onChangeStage={changeStage} /> : stageLabel(l.stage)}</Td>
                    <Td>
                      <div className="flex flex-col items-start gap-2">
                        <Link href={`/marketing/quotations?lead=${l.id}`} className="rounded-lg bg-blue-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-900">Buat Quotation</Link>
                        {canEdit && (
                          <form action={updateLeadFollowUp} className="flex flex-wrap items-center gap-1.5">
                            <input type="hidden" name="leadId" value={l.id} />
                            <input name="followUpDate" type="date" defaultValue={l.followUpDate} className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs" aria-label="Jadwal follow-up" />
                            <input name="lostReason" defaultValue={l.lostReason} placeholder="Alasan kalah" className="w-28 rounded-lg border border-slate-200 px-2 py-1.5 text-xs" aria-label="Alasan kalah" />
                            <RowButton label="Simpan" />
                          </form>
                        )}
                      </div>
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {filtered.length === 0 && <Empty text="Belum ada lead pada filter ini." />}
        </TableWrap>
      </Card>
    </div>
  );
}
