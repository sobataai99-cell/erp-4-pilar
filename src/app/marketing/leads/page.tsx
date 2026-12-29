import { connection } from "next/server";
import { redirect } from "next/navigation";
import Link from "next/link";
import { loadLeads, loadQuotations, loadSalesOrders, loadCustomers, loadCampaigns, loadEmployees, loadLeadTouches, loadMarketingActivities, loadProducts, dateInJakarta, fmtDate, rp, type LeadSortKey, type SortDir } from "@/lib/data";
import { hasDb } from "@/db";
import { canManage } from "@/lib/rbac";
import { LEAD_STAGES, LEAD_SOURCES, OPPORTUNITY_SOURCES, OPPORTUNITY_TYPES, labelOf, stageLabel } from "@/lib/catalog";
import { createLead, updateLeadStage, convertLeadToCustomer, attachLeadToExistingCustomer, updateLeadSubActivity } from "@/app/actions";
import { SalesSelect } from "@/components/SalesSelect";
import { NO_SALES_VALUE, loadSalesOptions, currentLoginSalesSelection, salesAssignmentLabel } from "@/lib/sales";
import { normalizePhone } from "@/lib/leads";
import { getMemberData } from "@/app/actions-member";
import { ContactLinks } from "@/components/ContactLinks";
import { parseTimeFilter, leadInTimeFilter } from "@/components/TimeFilterFields";
import { TimeFilterPanel } from "@/components/TimeFilterPanel";
import { AutoSearchInput, AutoSelect } from "@/components/AutoFilter";
import { MasterSearch } from "@/components/MasterSearch";
import { verifyLead } from "@/app/actions-live";
import StageSelect from "./StageSelect";
import { ReversalButton } from "@/components/ReversalButton";
import { LeadForm } from "./LeadForm";
import PipelineView from "./PipelineView";
import { Card, CardHeader, PageHeader, Stat, TableWrap, Th, Td, StatusBadge, Money, Empty, Field, inputCls, NoDbNote, RowButton, stickyTopCls, filterBarCls, stickyStatsCls, resetBtnCls } from "@/components/ui";
import { computePipeline } from "@/lib/pipeline";

type SearchParams = { q?: string; waktu?: string; periode?: string; sumber?: string; tahap?: string; sales?: string; kategori?: string; verifikasi?: string; regu?: string; page?: string; perPage?: string; pesan?: string; detail?: string; view?: string; sort?: string; dir?: string };

async function changeStage(formData: FormData) {
  "use server";
  await updateLeadStage(String(formData.get("leadId")), String(formData.get("stage")));
}

async function convertLead(formData: FormData) {
  "use server";
  const r = await convertLeadToCustomer(String(formData.get("leadId")));
  const params = new URLSearchParams();
  const q = String(formData.get("q") ?? "");
  const sumber = String(formData.get("sumber") ?? "semua");
  const tahap = String(formData.get("tahap") ?? "semua");
  const sales = String(formData.get("sales") ?? "semua");
  const page = String(formData.get("page") ?? "1");
  const perPage = String(formData.get("perPage") ?? "50");
  const waktu = String(formData.get("waktu") ?? "semua");
  const periode = String(formData.get("periode") ?? "");
  const sort = String(formData.get("sort") ?? "tanggal");
  const dir = String(formData.get("dir") ?? "desc");
  if (q) params.set("q", q);
  if (sumber !== "semua") params.set("sumber", sumber);
  if (tahap !== "semua") params.set("tahap", tahap);
  if (sales !== "semua") params.set("sales", sales);
  if (waktu === "periode" && periode) { params.set("waktu", waktu); params.set("periode", periode); }
  if (page !== "1") params.set("page", page);
  if (perPage !== "50") params.set("perPage", perPage);
  if (sort !== "tanggal") params.set("sort", sort);
  if (dir !== "desc") params.set("dir", dir);
  params.set("pesan", r.ok ? "ok" : "gagal");
  params.set("detail", r.message);
  redirect(`/marketing/leads?${params.toString()}`);
}

async function attachLead(formData: FormData) {
  "use server";
  const r = await attachLeadToExistingCustomer(String(formData.get("leadId")));
  const params = new URLSearchParams();
  params.set("pesan", r.ok ? "ok" : "gagal");
  params.set("detail", r.message);
  redirect(`/marketing/leads?${params.toString()}`);
}

/** Nomor halaman yang ditampilkan (dengan … bila banyak). */
function pageList(current: number, total: number): (number | "…")[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const pages = new Set<number>([1, 2, total - 1, total, current - 1, current, current + 1]);
  const sorted = [...pages].filter((p) => p >= 1 && p <= total).sort((a, b) => a - b);
  const out: (number | "…")[] = [];
  for (let i = 0; i < sorted.length; i++) {
    if (i > 0 && sorted[i] - sorted[i - 1] > 1) out.push("…");
    out.push(sorted[i]);
  }
  return out;
}

/** Judul kolom yang bisa di-sort: panah bawah (↓) = A–Z, panah atas (↑) = Z–A. Kolom lain menampilkan ↕ redup. */
function SortTh({ label, k, sort, dir, href }: { label: string; k: LeadSortKey; sort: LeadSortKey; dir: SortDir; href: string }) {
  const active = sort === k;
  return (
    <Th>
      <Link href={href} title={`Urutkan berdasarkan ${label}`} className={active ? "font-bold text-slate-700" : "hover:text-slate-700"}>
        {label}{" "}
        <span aria-hidden="true" className={active ? "text-blue-800" : "text-slate-300"}>
          {active ? (dir === "asc" ? "↓" : "↑") : "↕"}
        </span>
      </Link>
    </Th>
  );
}

/**
 * Kontak di bawah nama, compact: logo kecil saja di depan
 * username/nomor WA (komponen bersama ContactLinks, aturan logo
 * kontak semua menu 2026-12-18), tanpa detail alamat.
 */
function ContactLines({ lead }: { lead: { source: string; phone: string; contactHandle: string; email: string; address: string; customerId: string } }) {
  return (
    <>
      <span className="mt-0.5 block">
        <ContactLinks source={lead.source} phone={lead.phone} contactHandle={lead.contactHandle} />
      </span>
      {lead.customerId ? (
        <span className="mt-0.5 block text-[11px] font-semibold text-emerald-700">Customer {lead.customerId}</span>
      ) : null}
    </>
  );
}

export default async function LeadsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await connection();
  const params = await searchParams;
  // Dua tampilan atas data yang sama: Daftar (default) dan Pipeline.
  const view = params.view === "pipeline" ? "pipeline" : "daftar";
  // Sortir: panah bawah = A–Z (naik), panah atas = Z–A (turun).
  // Default: tanggal terbaru dulu. Sortir di server (ORDER BY di loadLeads).
  const SORT_KEYS: LeadSortKey[] = ["id", "nama", "sumber", "tahap", "nilai", "tanggal"];
  const sort: LeadSortKey = SORT_KEYS.includes(params.sort as LeadSortKey) ? (params.sort as LeadSortKey) : "tanggal";
  const dir: SortDir = params.dir === "asc" ? "asc" : "desc";
  const [allLeads, canEdit, customers, campaigns, employees, members, salesOptions, defaultSales, touches, activities, products] = await Promise.all([
    loadLeads(view === "daftar" ? { sort, dir } : undefined),
    canManage("Lead & Pipeline"),
    loadCustomers(),
    loadCampaigns(),
    loadEmployees(),
    getMemberData().then((d) => d.members),
    loadSalesOptions(),
    currentLoginSalesSelection(),
    loadLeadTouches(),
    loadMarketingActivities(),
    loadProducts(),
  ]);
  const touchCount = new Map<string, number>();
  for (const t of touches) touchCount.set(t.leadId, (touchCount.get(t.leadId) ?? 0) + 1);
  const productById = new Map(products.map((x) => [x.id, x]));
  const activityById = new Map(activities.map((x) => [x.id, x]));
  const customerById = new Map(customers.map((c) => [c.id, c]));
  const campaignById = new Map(campaigns.map((c) => [c.id, c]));
  const employeeById = new Map(employees.map((e) => [e.id, e]));
  const memberCustomerIds = new Set(members.map((m) => m.customerId));
  const customerByPhone = new Map<string, (typeof customers)[number]>();
  for (const c of customers) {
    const norm = normalizePhone(c.phone);
    if (norm && !customerByPhone.has(norm)) customerByPhone.set(norm, c);
  }
  // Data tambahan hanya dibutuhkan tampilan Pipeline.
  const [quotations, salesOrders] = view === "pipeline"
    ? await Promise.all([loadQuotations(), loadSalesOrders()])
    : [[], []];

  // ── Filter ────────────────────────────────────────────────────────────
  const q = (params.q ?? "").trim();
  const timeFilter = parseTimeFilter(params);
  const sumber = params.sumber && params.sumber !== "semua" ? params.sumber : "semua";
  const tahap = params.tahap && params.tahap !== "semua" ? params.tahap : "semua";
  const salesFilter = params.sales && params.sales !== "semua" ? params.sales : "semua";
  const kategori = params.kategori && params.kategori !== "semua" ? params.kategori : "semua";
  const verifikasi = params.verifikasi && params.verifikasi !== "semua" ? params.verifikasi : "semua";
  const regu = params.regu && params.regu !== "semua" ? params.regu : "semua";
  const perPageParam = params.perPage ?? "50";
  const perPageNum = Number(perPageParam);
  const perPage: number | "all" =
    perPageParam === "all" ? "all" : [25, 50, 100, 500, 1000].includes(perPageNum) ? perPageNum : 50;
  const filtered = allLeads.filter((l) => {
    if (q) {
      const hay = `${l.name} ${l.phone} ${l.contactHandle} ${l.email ?? ""} ${l.address ?? ""}`.toLowerCase();
      if (!hay.includes(q.toLowerCase())) return false;
    }
    if (!leadInTimeFilter(l.createdAt, timeFilter)) return false;
    if (sumber !== "semua" && l.source !== sumber) return false;
    if (tahap !== "semua" && l.stage !== tahap) return false;
    if (salesFilter === NO_SALES_VALUE && !l.salesNoSales) return false;
    if (salesFilter === "__belum__" && (l.salesNoSales || l.salesEmployeeId)) return false;
    if (salesFilter !== "semua" && salesFilter !== NO_SALES_VALUE && salesFilter !== "__belum__" && l.salesEmployeeId !== salesFilter) return false;
    if (kategori !== "semua" && l.category !== kategori) return false;
    if (verifikasi !== "semua" && l.verificationStatus !== verifikasi) return false;
    if (regu === "tanpa_sales" && !l.salesNoSales) return false;
    if ((regu === "online" || regu === "offline") && employeeById.get(l.salesEmployeeId ?? "")?.salesTeam !== regu) return false;
    return true;
  });

  // ── Pagination (tetap 50/halaman default; "Semua data" tampilkan semua tanpa pagination) ──
  const totalPages = perPage === "all" ? 1 : Math.max(1, Math.ceil(filtered.length / perPage));
  const pageRaw = Number(params.page ?? 1);
  const page = perPage === "all" ? 1 : Number.isFinite(pageRaw) ? Math.min(Math.max(1, pageRaw), totalPages) : 1;
  const shown = perPage === "all" ? filtered : filtered.slice((page - 1) * perPage, page * perPage);
  const from = filtered.length === 0 ? 0 : perPage === "all" ? 1 : (page - 1) * perPage + 1;
  const to = perPage === "all" ? filtered.length : Math.min(page * perPage, filtered.length);
  const href = (p: number) => {
    const qs = new URLSearchParams();
    if (q) qs.set("q", q);
    if (sumber !== "semua") qs.set("sumber", sumber);
    if (tahap !== "semua") qs.set("tahap", tahap);
    if (salesFilter !== "semua") qs.set("sales", salesFilter);
    if (timeFilter.waktu === "periode") { qs.set("waktu", "periode"); qs.set("periode", timeFilter.periode); }
    if (perPage !== 50) qs.set("perPage", String(perPage));
    if (sort !== "tanggal") qs.set("sort", sort);
    if (dir !== "desc") qs.set("dir", dir);
    if (p !== 1) qs.set("page", String(p));
    const s = qs.toString();
    return s ? `/marketing/leads?${s}` : "/marketing/leads";
  };

  /** Tautan judul kolom: klik = urutkan kolom itu (klik pertama A–Z, klik lagi Z–A). Pindah halaman di-reset. */
  const sortHref = (key: LeadSortKey) => {
    const qs = new URLSearchParams();
    if (q) qs.set("q", q);
    if (sumber !== "semua") qs.set("sumber", sumber);
    if (tahap !== "semua") qs.set("tahap", tahap);
    if (salesFilter !== "semua") qs.set("sales", salesFilter);
    if (timeFilter.waktu === "periode") { qs.set("waktu", "periode"); qs.set("periode", timeFilter.periode); }
    if (perPage !== 50) qs.set("perPage", String(perPage));
    qs.set("sort", key);
    qs.set("dir", sort === key && dir === "asc" ? "desc" : "asc");
    return `/marketing/leads?${qs.toString()}`;
  };

  // Ringkasan tab Pipeline untuk statistik di kepala sticky (hitungan
  // yang sama dengan PipelineView, bukan ditulis ulang).
  const pipelineLeads = allLeads.filter((l) => {
    if (!leadInTimeFilter(l.createdAt, timeFilter)) return false;
    if (q && !`${l.name} ${l.phone} ${l.contactHandle} ${l.email ?? ""} ${l.address ?? ""}`.toLowerCase().includes(q.toLowerCase())) return false;
    return true;
  });
  const pipelineSummary = view === "pipeline" ? computePipeline(pipelineLeads, quotations, salesOrders).summary : null;

  return (
    <div>
      <div className={stickyTopCls}>
      <PageHeader title="Lead & Pipeline" sub="Lead New dan Lead Eksisting dari semua channel. Sapaan tanpa permintaan bukan lead." />
      {/* ── Tab Daftar / Pipeline ─────────────────────────────────────── */}
      <div className="mb-2 flex gap-2" role="tablist" aria-label="Tampilan Lead & Pipeline">
        <Link
          href={`/marketing/leads${(() => { const qs = new URLSearchParams(); if (q) qs.set("q", q); if (timeFilter.waktu === "periode") { qs.set("waktu", "periode"); qs.set("periode", timeFilter.periode); } const t = qs.toString(); return t ? `?${t}` : ""; })()}`}
          role="tab"
          aria-selected={view === "daftar"}
          className={`rounded-xl px-3 py-1.5 text-xs font-semibold ring-1 ring-inset sm:px-4 sm:py-2 sm:text-sm ${
            view === "daftar" ? "bg-blue-800 text-white ring-blue-800" : "bg-white text-slate-700 ring-slate-200 hover:bg-slate-50"
          }`}
        >
          Daftar
        </Link>
        <Link
          href={`/marketing/leads?view=pipeline${q ? `&q=${encodeURIComponent(q)}` : ""}${timeFilter.waktu === "periode" ? `&waktu=periode&periode=${timeFilter.periode}` : ""}`}
          role="tab"
          aria-selected={view === "pipeline"}
          className={`rounded-xl px-3 py-1.5 text-xs font-semibold ring-1 ring-inset sm:px-4 sm:py-2 sm:text-sm ${
            view === "pipeline" ? "bg-blue-800 text-white ring-blue-800" : "bg-white text-slate-700 ring-slate-200 hover:bg-slate-50"
          }`}
        >
          Pipeline
        </Link>
      </div>

      {view === "daftar" && (<>
        <form method="get" className={filterBarCls}>
          <Field label="Cari">
            <AutoSearchInput name="q" defaultValue={q} className={inputCls} placeholder="Nama / telepon / username / email / alamat" />
          </Field>
          <TimeFilterPanel filter={timeFilter} />
          <Field label="Channel Asal">
            <AutoSelect name="sumber" defaultValue={sumber} className={inputCls}>
              <option value="semua">Semua channel asal</option>
              {LEAD_SOURCES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </AutoSelect>
          </Field>
          <Field label="Tahap">
            <AutoSelect name="tahap" defaultValue={tahap} className={inputCls}>
              <option value="semua">Semua tahap</option>
              {LEAD_STAGES.map((s) => (
                <option key={s} value={s}>{stageLabel(s)}</option>
              ))}
            </AutoSelect>
          </Field>
          <Field label="Sales">
            <AutoSelect name="sales" defaultValue={salesFilter} className={inputCls}>
              <option value="semua">Semua sales</option>
              {salesOptions.map((o) => (
                <option key={o.id} value={o.id}>{o.name}</option>
              ))}
              <option value={NO_SALES_VALUE}>Tanpa sales</option>
              <option value="__belum__">Belum tercatat (data lama)</option>
            </AutoSelect>
          </Field>
          <Field label="Kategori">
            <AutoSelect name="kategori" defaultValue={kategori} className={inputCls}>
              <option value="semua">Semua (All)</option>
              <option value="new">Lead New</option>
              <option value="eksisting">Lead Eksisting</option>
            </AutoSelect>
          </Field>
          <Field label="Verifikasi">
            <AutoSelect name="verifikasi" defaultValue={verifikasi} className={inputCls}>
              <option value="semua">Semua (All)</option>
              <option value="terverifikasi">Terverifikasi</option>
              <option value="perlu_verifikasi">Perlu Verifikasi</option>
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
          <Field label="Tampil per halaman">
            <AutoSelect name="perPage" defaultValue={String(perPage)} className={inputCls}>
              <option value="25">25 data</option>
              <option value="50">50 data</option>
              <option value="100">100 data</option>
              <option value="500">500 data</option>
              <option value="1000">1000 data</option>
              <option value="all">Semua data</option>
            </AutoSelect>
          </Field>
          <input type="hidden" name="sort" value={sort} />
          <input type="hidden" name="dir" value={dir} />
          <a href="/marketing/leads" className={resetBtnCls}>Reset</a>
        </form>
      </>)}
      {view === "pipeline" && pipelineSummary && (<>
        <form method="get" className={filterBarCls}>
          <input type="hidden" name="view" value="pipeline" />
          {params.tahap && params.tahap !== "baru" && <input type="hidden" name="tahap" value={params.tahap} />}
          <Field label="Cari">
            <AutoSearchInput name="q" defaultValue={q} className={inputCls} placeholder="Nama / telepon / username / email / alamat" />
          </Field>
          <TimeFilterPanel filter={timeFilter} />
          <a href="/marketing/leads?view=pipeline" className={resetBtnCls}>Reset</a>
        </form>
        <div className={`${stickyStatsCls} lg:grid-cols-4`}>
          <Stat label="Lead aktif" value={`${pipelineSummary.activeCount} lead`} sub="Belum kalah" variant="blue" />
          <Stat label="Total nilai pipeline" value={rp(pipelineSummary.pipelineValue)} sub="Baru s.d. Negosiasi + Menang" />
          <Stat label="Nilai sudah menang" value={rp(pipelineSummary.wonValue)} sub={`${pipelineSummary.wonCount} lead menang`} variant="green" />
          <Stat label="Tingkat menang" value={pipelineSummary.winRate === null ? "-" : `${pipelineSummary.winRate}%`} sub={`${pipelineSummary.wonCount} menang · ${pipelineSummary.lostCount} kalah`} variant="purple" />
        </div>
      </>)}
      </div>

      {!hasDb && <NoDbNote />}
      {params.pesan === "ok" && (
        <div className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{params.detail ?? "Berhasil."}</div>
      )}
      {params.pesan === "gagal" && (
        <div className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{params.detail ?? "Gagal."}</div>
      )}

      {view === "daftar" ? (
        <>
      {canEdit && (
        <Card className="mb-3">
          <CardHeader title="Tambah Lead — asal-usul wajib jelas" />
          <LeadForm
            action={createLead}
            sources={LEAD_SOURCES}
            customers={customers.filter((c) => c.id !== "CUST-RETAIL").map((c) => ({ id: c.id, name: c.name, phone: c.phone, contactHandle: c.contactHandle }))}
            activities={activities
              .filter((a) => !a.campaignId || campaigns.some((c) => c.id === a.campaignId && !/dihentikan|selesai|nonaktif/i.test(c.status ?? "")))
              .map((a) => ({
                id: a.id,
                name: a.name,
                campaignId: a.campaignId,
                campaignName: campaignById.get(a.campaignId)?.name ?? "",
                channel: a.channel,
                channels: a.channels?.map((c) => ({ channel: c.channel, types: c.types })),
              }))}
            salesOptions={salesOptions}
            defaultSales={defaultSales || NO_SALES_VALUE}
            productOptions={products.map((x) => ({ id: x.id, label: x.name, hint: rp(x.salePrice) }))}
            referrerOptions={customers.filter((c) => c.id !== "CUST-RETAIL").map((c) => ({ id: c.id, label: c.name, hint: memberCustomerIds.has(c.id) ? "member" : c.phone }))}
          />
        </Card>
      )}

      {allLeads.some((l) => l.verificationStatus === "perlu_verifikasi") && (
        <Card className="mb-3">
          <CardHeader title="Antrean Perlu Verifikasi" sub="Identitas belum ketemu — belum dihitung target/KPI/rapot dan belum diserahkan ke Sales." />
          <div className="space-y-3 p-3">
            {allLeads.filter((l) => l.verificationStatus === "perlu_verifikasi").map((l) => (
              <div key={l.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-200 bg-amber-50/60 p-3">
                <div className="min-w-48 flex-1">
                  <p className="font-bold text-slate-900">{l.name} <span className="text-xs font-normal text-slate-400">{l.id} · {l.source}</span></p>
                  <ContactLines lead={l} />
                </div>
                {canEdit && (
                  <>
                    <form action={verifyLead}>
                      <input type="hidden" name="leadId" value={l.id} />
                      <input type="hidden" name="mode" value="new" />
                      <RowButton label="Ini Lead New" tone="primary" />
                    </form>
                    <form action={verifyLead} className="flex items-center gap-2">
                      <input type="hidden" name="leadId" value={l.id} />
                      <input type="hidden" name="mode" value="customer" />
                      <span className="w-64"><MasterSearch name="customerId" placeholder="Ketik customer lama…" options={customers.filter((c) => c.id !== "CUST-RETAIL").map((c) => ({ id: c.id, label: c.name, hint: c.phone }))} /></span>
                      <RowButton label="Tempel customer lama" />
                    </form>
                  </>
                )}
              </div>
            ))}
          </div>
        </Card>
      )}
      <Card>
        <CardHeader title="Daftar lead" sub={`${filtered.length} lead cocok${allLeads.length !== filtered.length ? ` dari ${allLeads.length} lead tercatat` : " tercatat"} — menampilkan ${from}–${to}.`} />
        <TableWrap>
          <table className="w-full min-w-[980px] border-collapse">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/60">
                <SortTh label="ID" k="id" sort={sort} dir={dir} href={sortHref("id")} />
                <SortTh label="Nama" k="nama" sort={sort} dir={dir} href={sortHref("nama")} />
                <SortTh label="Tanggal" k="tanggal" sort={sort} dir={dir} href={sortHref("tanggal")} />
                <SortTh label="Channel Asal" k="sumber" sort={sort} dir={dir} href={sortHref("sumber")} />
                <SortTh label="Nilai" k="nilai" sort={sort} dir={dir} href={sortHref("nilai")} />
                <Th>Sales</Th>
                <Th>Campaign / Referral</Th>
                <Th>Catatan</Th>
                <Th>Tahap / Aksi</Th>
              </tr>
            </thead>
            <tbody>
              {shown.map((l) => (
                <tr key={l.id} className="border-b border-slate-100 last:border-0">
                  <Td className="font-mono text-xs">{l.id}</Td>
                  <Td className="font-semibold text-slate-900">
                    {l.name}{" "}
                    <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ring-1 ring-inset ${l.category === "eksisting" ? "bg-orange-500 text-white ring-orange-600" : "bg-blue-600 text-white ring-blue-700"}`}>{l.category === "eksisting" ? "Exg" : "New"}</span>
                    {l.verificationStatus === "perlu_verifikasi" && <span className="ml-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-inset ring-amber-200">Perlu Verifikasi</span>}
                    <ContactLines lead={l} />
                    {!l.customerId && normalizePhone(l.phone) && customerByPhone.has(normalizePhone(l.phone)) && (
                      <>
                        <br />
                        <span className="mt-1 inline-block rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-inset ring-amber-200">
                          Sudah customer {customerByPhone.get(normalizePhone(l.phone))?.id} — nomor WA sama
                        </span>
                      </>
                    )}
                  </Td>
                  <Td className="whitespace-nowrap">{l.createdAt ? fmtDate(dateInJakarta(l.createdAt)) : "—"}</Td>
                  <Td>{l.source}</Td>
                  <Td><Money value={l.value} /></Td>
                  <Td className="whitespace-nowrap text-xs">
                    {l.salesNoSales ? (
                      <span className="font-semibold text-slate-700">Tanpa sales</span>
                    ) : l.salesEmployeeId ? (
                      <>{employeeById.get(l.salesEmployeeId)?.name ?? l.salesEmployeeId}<br /><span className="text-slate-400">{l.salesEmployeeId}</span></>
                    ) : (
                      <span className="text-slate-400">Belum tercatat</span>
                    )}
                  </Td>
                  <Td className="max-w-[220px] text-xs leading-relaxed">
                    <>{labelOf(OPPORTUNITY_SOURCES, l.opportunitySource)} · {labelOf(OPPORTUNITY_TYPES, l.opportunityType)}<br /></>
                    {l.productId ? <>Produk: {productById.get(l.productId)?.name ?? l.productId}<br /></> : null}
                    {l.activityId ? (
                      <>
                        Aktivitas: {activityById.get(l.activityId)?.name ?? l.activityId}
                        {l.activitySubType ? ` (${l.activitySubType})` : ""}
                        <br />
                        {canEdit && !l.activitySubType && (() => {
                          const act = activityById.get(l.activityId);
                          const subOpts = act?.channels?.find((c) => c.channel === l.source)?.types ?? [];
                          if (subOpts.length === 0) return null;
                          return (
                            <form action={updateLeadSubActivity} className="my-1 flex items-center gap-1">
                              <input type="hidden" name="leadId" value={l.id} />
                              <select name="activitySubType" defaultValue="" className="rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[11px]">
                                <option value="" disabled hidden>Pilih sub-kegiatan…</option>
                                {subOpts.map((t) => <option key={t} value={t}>{t}</option>)}
                              </select>
                              <button type="submit" className="rounded bg-blue-700 px-1.5 py-0.5 text-[10px] font-semibold text-white hover:bg-blue-800">
                                Simpan
                              </button>
                            </form>
                          );
                        })()}
                      </>
                    ) : null}
                    {(touchCount.get(l.id) ?? 0) > 1 ? <>{touchCount.get(l.id)} sentuhan tercatat<br /></> : null}
                    {l.campaignId ? <>Campaign: {campaignById.get(l.campaignId)?.name ?? l.campaignId}<br /></> : null}
                    {l.referredByCustomerId ? <>Direferensikan oleh: {customerById.get(l.referredByCustomerId)?.name ?? l.referredByCustomerId} ({l.referredByCustomerId})</> : null}
                    {!l.campaignId && !l.referredByCustomerId ? <span className="text-slate-400">—</span> : null}
                  </Td>
                  <Td className="max-w-[220px] text-xs leading-relaxed">{l.notes}</Td>
                  <Td>
                      <div className="flex flex-col items-start gap-1">
                        {canEdit ? <StageSelect leadId={l.id} stage={l.stage} stages={LEAD_STAGES} onChangeStage={changeStage} /> : <StatusBadge status={l.stage} />}
                        {canEdit && l.stage === "menang" && (
                          <ReversalButton
                            kind="lead_dibuka"
                            refId={l.id}
                            label="Buka lagi"
                            title={`Lead menang ${l.id} dibuka lagi`}
                            extraField={{ name: "toStage", label: "Pindah ke tahap", type: "select", options: [{ value: "negosiasi", label: "Negosiasi" }, { value: "kalah", label: "Kalah" }] }}
                            tone="neutral"
                          />
                        )}
                        {canEdit && !l.customerId && normalizePhone(l.phone) && customerByPhone.has(normalizePhone(l.phone)) && (
                          <form action={attachLead}>
                            <input type="hidden" name="leadId" value={l.id} />
                            <RowButton label={`Tempel ke ${customerByPhone.get(normalizePhone(l.phone))?.id}`} tone="primary" />
                          </form>
                        )}
                        {canEdit && l.stage === "menang" && !l.customerId && (
                          <form action={convertLead}>
                            <input type="hidden" name="leadId" value={l.id} />
                            <input type="hidden" name="q" value={q} />
                            <input type="hidden" name="sumber" value={sumber} />
                            <input type="hidden" name="tahap" value={tahap} />
                            <input type="hidden" name="sales" value={salesFilter} />
                            <input type="hidden" name="waktu" value={timeFilter.waktu} />
                            <input type="hidden" name="periode" value={timeFilter.periode} />
                            <input type="hidden" name="page" value={String(page)} />
                            <input type="hidden" name="perPage" value={String(perPage)} />
                            <input type="hidden" name="sort" value={sort} />
                            <input type="hidden" name="dir" value={dir} />
                            <RowButton label="Jadikan Customer" tone="primary" />
                          </form>
                        )}
                      </div>
                  </Td>
                </tr>
              ))}
            </tbody>
          </table>
          {shown.length === 0 && <Empty text={filtered.length === 0 && allLeads.length > 0 ? "Tidak ada lead yang cocok dengan filter." : "Belum ada lead."} />}
        </TableWrap>
        {filtered.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-3 py-2.5">
            <span className="text-xs text-slate-500">Menampilkan {from}–{to} dari {filtered.length} lead · {perPage === "all" ? "Semua data" : `${perPage} per halaman`}</span>
            {perPage !== "all" && (
            <div className="flex items-center gap-1.5">
              <a href={href(page - 1)} aria-disabled={page <= 1} className={`rounded-lg px-3 py-1.5 text-xs font-semibold ring-1 ring-inset ring-slate-200 ${page <= 1 ? "pointer-events-none text-slate-300" : "bg-white text-slate-700 hover:bg-slate-50"}`}>Sebelumnya</a>
              {pageList(page, totalPages).map((p, i) =>
                p === "…" ? (
                  <span key={`e${i}`} className="px-1 text-xs text-slate-400">…</span>
                ) : (
                  <a key={p} href={href(p)} className={`rounded-lg px-3 py-1.5 text-xs font-semibold ring-1 ring-inset ${p === page ? "bg-blue-800 text-white ring-blue-800" : "bg-white text-slate-700 ring-slate-200 hover:bg-slate-50"}`}>{p}</a>
                ),
              )}
              <a href={href(page + 1)} aria-disabled={page >= totalPages} className={`rounded-lg px-3 py-1.5 text-xs font-semibold ring-1 ring-inset ring-slate-200 ${page >= totalPages ? "pointer-events-none text-slate-300" : "bg-white text-slate-700 hover:bg-slate-50"}`}>Berikutnya</a>
            </div>
            )}
          </div>
        )}
      </Card>
        </>
      ) : (
        <PipelineView
          hideTop
          leads={pipelineLeads}
          q={q}
          timeFilter={timeFilter}
          quotations={quotations}
          salesOrders={salesOrders}
          tahapRaw={params.tahap ?? "baru"}
          pageRaw={params.page ?? "1"}
        />
      )}
    </div>
  );
}
