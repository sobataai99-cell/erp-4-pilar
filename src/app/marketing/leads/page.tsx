import { connection } from "next/server";
import { redirect } from "next/navigation";
import Link from "next/link";
import { loadLeads, loadQuotations, loadSalesOrders, loadCustomers, loadCampaigns, loadEmployees, loadLeadTouches, loadMarketingActivities, loadProducts, dateInJakarta, fmtDate, rp, type LeadSortKey, type SortDir } from "@/lib/data";
import { hasDb } from "@/db";
import { canManage } from "@/lib/rbac";
import { LEAD_STAGES, LEAD_SOURCES, OPPORTUNITY_SOURCES, OPPORTUNITY_TYPES, labelOf, stageLabel } from "@/lib/catalog";
import { createLead, updateLeadStage, convertLeadToCustomer, attachLeadToExistingCustomer } from "@/app/actions";
import { SalesSelect } from "@/components/SalesSelect";
import { NO_SALES_VALUE, loadSalesOptions, currentLoginSalesSelection, salesAssignmentLabel } from "@/lib/sales";
import { normalizePhone } from "@/lib/leads";
import { getMemberData } from "@/app/actions-member";
import { contactButtons } from "@/lib/kontak";
import { MasterSearch } from "@/components/MasterSearch";
import { verifyLead } from "@/app/actions-live";
import StageSelect from "./StageSelect";
import PipelineView from "./PipelineView";
import { Card, CardHeader, PageHeader, TableWrap, Th, Td, StatusBadge, Money, Empty, Field, inputCls, SubmitButton, NoDbNote, RowButton } from "@/components/ui";

type SearchParams = { q?: string; sumber?: string; tahap?: string; sales?: string; kategori?: string; verifikasi?: string; regu?: string; page?: string; perPage?: string; pesan?: string; detail?: string; view?: string; sort?: string; dir?: string };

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
  const sort = String(formData.get("sort") ?? "tanggal");
  const dir = String(formData.get("dir") ?? "desc");
  if (q) params.set("q", q);
  if (sumber !== "semua") params.set("sumber", sumber);
  if (tahap !== "semua") params.set("tahap", tahap);
  if (sales !== "semua") params.set("sales", sales);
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

/** Info kontak di bawah nama — BISA DIKLIK (aturan pemilik 2026-12-11):
 * nomor HP → tautan WhatsApp, email → mailto:, username IG/FB/TikTok →
 * tautan profil; nama akun marketplace + nomor rumah/kantor tampil sebagai
 * teks (tidak ada tautan baku). Tidak ada kolom Kontak sendiri. */
function ContactLines({ lead }: { lead: { source: string; phone: string; contactHandle: string; email: string; address: string; customerId: string } }) {
  const buttons = contactButtons(lead);
  return (
    <>
      {buttons.length > 0 && (
        <span className="mt-1 flex flex-wrap gap-1.5">
          {buttons.map((b) => b.href ? (
            <a key={b.key} href={b.href} target="_blank" rel="noopener noreferrer" className="rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-800 ring-1 ring-inset ring-blue-200 hover:bg-blue-100">{b.label}</a>
          ) : (
            <span key={b.key} className="rounded-full bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-600 ring-1 ring-inset ring-slate-200">{b.label}</span>
          ))}
        </span>
      )}
      {lead.address ? (<><br /><span className="font-normal text-xs text-slate-500">{lead.address}</span></>) : null}
      {lead.customerId ? (
        <><br /><span className="mt-1 inline-block rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200">Customer {lead.customerId}</span></>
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
    if (perPage !== 50) qs.set("perPage", String(perPage));
    qs.set("sort", key);
    qs.set("dir", sort === key && dir === "asc" ? "desc" : "asc");
    return `/marketing/leads?${qs.toString()}`;
  };

  return (
    <div>
      <PageHeader title="Lead & Pipeline" sub="Lead New dan Lead Eksisting dari semua channel. Sapaan tanpa permintaan bukan lead." />
      {!hasDb && <NoDbNote />}
      {params.pesan === "ok" && (
        <div className="mb-5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{params.detail ?? "Berhasil."}</div>
      )}
      {params.pesan === "gagal" && (
        <div className="mb-5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{params.detail ?? "Gagal."}</div>
      )}

      {/* ── Tab Daftar / Pipeline ─────────────────────────────────────── */}
      <div className="mb-4 flex gap-2" role="tablist" aria-label="Tampilan Lead & Pipeline">
        <Link
          href="/marketing/leads"
          role="tab"
          aria-selected={view === "daftar"}
          className={`rounded-xl px-4 py-2 text-sm font-semibold ring-1 ring-inset ${
            view === "daftar" ? "bg-blue-800 text-white ring-blue-800" : "bg-white text-slate-700 ring-slate-200 hover:bg-slate-50"
          }`}
        >
          Daftar
        </Link>
        <Link
          href="/marketing/leads?view=pipeline"
          role="tab"
          aria-selected={view === "pipeline"}
          className={`rounded-xl px-4 py-2 text-sm font-semibold ring-1 ring-inset ${
            view === "pipeline" ? "bg-blue-800 text-white ring-blue-800" : "bg-white text-slate-700 ring-slate-200 hover:bg-slate-50"
          }`}
        >
          Pipeline
        </Link>
      </div>

      {view === "daftar" ? (
        <>
      {canEdit && (
        <Card className="mb-4">
          <CardHeader title="Tambah Lead" sub="Nama, Sumber/Channel, dan minimal satu jalur kontak wajib. Sales terisi Tanpa sales bila tidak diubah." />
          <form action={createLead} className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Nama *"><input name="name" required className={inputCls} placeholder="Nama calon pelanggan" /></Field>
            <Field label="Kategori Lead">
              <select name="category" defaultValue="new" className={inputCls}>
                <option value="new">Lead New (orang baru)</option>
                <option value="eksisting">Lead Eksisting (customer lama)</option>
              </select>
            </Field>
            <Field label="Customer lama (untuk Lead Eksisting)" hint="Ketik sebagian nama/ID/nomor untuk mencari.">
              <MasterSearch name="customerId" placeholder="Ketik nama / ID / nomor customer…" options={customers.filter((c) => c.id !== "CUST-RETAIL").map((c) => ({ id: c.id, label: c.name, hint: [c.phone, c.contactHandle].filter(Boolean).join(" · ") }))} />
            </Field>
            <Field label="Sumber peluang">
              <select name="opportunitySource" defaultValue="program_marketing" className={inputCls}>
                {OPPORTUNITY_SOURCES.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
              </select>
            </Field>
            <Field label="Jenis peluang">
              <select name="opportunityType" defaultValue="order_baru" className={inputCls}>
                {OPPORTUNITY_TYPES.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
              </select>
            </Field>
            <Field label="Cara menyentuh">
              <select name="touchType" defaultValue="non_personal" className={inputCls}>
                <option value="non_personal">Non-personal / program (Marketing — Tertarik)</option>
                <option value="personal">Personal langsung (Sales — Prospek)</option>
              </select>
            </Field>
            <Field label="Produk diminati" hint="Ketik sebagian nama/SKU untuk mencari.">
              <MasterSearch name="productId" placeholder="Ketik nama / SKU produk…" options={products.map((x) => ({ id: x.id, label: x.name, hint: rp(x.salePrice) }))} />
            </Field>
            <Field label="Aktivitas Marketing">
              <select name="activityId" defaultValue="" className={inputCls}>
                <option value="">— tanpa aktivitas —</option>
                {activities.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.channel})</option>)}
              </select>
            </Field>
            <label className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
              <input name="verificationStatus" value="perlu_verifikasi" type="checkbox" className="mt-1 h-4 w-4" />
              <span><strong>Identitas belum ketemu</strong> — masuk antrean Perlu Verifikasi, belum dihitung target/KPI.</span>
            </label>
            <Field label="No. WA / Telepon"><input name="phone" className={inputCls} placeholder="08xxxxxxxxxx" /></Field>
            <Field label="Nama akun / username" hint="Wajib bila tidak ada nomor WA — isi sesuai sumber: username IG/FB/TikTok, atau nama akun marketplace."><input name="contactHandle" className={inputCls} placeholder="Mis. @toko.kita atau nama akun Shopee" /></Field>
            <Field label="Email"><input name="email" type="email" className={inputCls} placeholder="email@contoh.id" /></Field>
            <Field label="Alamat"><input name="address" className={inputCls} placeholder="Jl. Contoh No. 1, Kota" /></Field>
            <Field label="Sumber / Channel *">
              <select name="source" required defaultValue="" className={inputCls}>
                <option value="" disabled>Pilih sumber…</option>
                {LEAD_SOURCES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </Field>
            <Field label="Sales penanggung jawab *" hint="Wajib dipilih. “Tanpa sales” hanya bila memang ditangani owner langsung / walk-in tanpa sales.">
              <SalesSelect options={salesOptions} defaultValue={defaultSales || NO_SALES_VALUE} className={inputCls} />
            </Field>
            <Field label="Campaign">
              <select name="campaignId" defaultValue="" className={inputCls}>
                <option value="">— tanpa campaign —</option>
                {campaigns.map((c) => (
                  <option key={c.id} value={c.id}>{c.name} ({c.id})</option>
                ))}
              </select>
            </Field>
            <Field label="Direferensikan oleh" hint="Ketik sebagian nama/ID untuk mencari.">
              <MasterSearch name="referredByCustomerId" placeholder="Ketik nama / ID customer…" options={customers.filter((c) => c.id !== "CUST-RETAIL").map((c) => ({ id: c.id, label: c.name, hint: memberCustomerIds.has(c.id) ? "member" : c.phone }))} />
            </Field>
            <Field label="Perkiraan nilai (Rp)"><input name="value" type="number" min="0" className={inputCls} placeholder="0" /></Field>
            <Field label="Catatan"><input name="notes" className={inputCls} placeholder="Mis. tanya harga meja, butuh 20 unit" /></Field>
            <label className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 sm:col-span-2 lg:col-span-3">
              <input name="attachExistingCustomer" value="1" type="checkbox" defaultChecked className="mt-1 h-4 w-4" />
              <span><strong>Anti-dobel:</strong> bila nomor WA sama dengan customer lama, tempel lead ini ke customer itu sebagai order ulang (bukan lead lepas).</span>
            </label>
            <div className="sm:col-span-2 lg:col-span-3"><SubmitButton label="Simpan lead" /></div>
          </form>
        </Card>
      )}

      {allLeads.some((l) => l.verificationStatus === "perlu_verifikasi") && (
        <Card className="mb-4">
          <CardHeader title="Antrean Perlu Verifikasi" sub="Identitas belum ketemu — belum dihitung target/KPI/rapot dan belum diserahkan ke Sales." />
          <div className="space-y-3 p-5">
            {allLeads.filter((l) => l.verificationStatus === "perlu_verifikasi").map((l) => (
              <div key={l.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50/60 p-3">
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
        <form method="get" className="flex flex-wrap items-end gap-3 border-b border-slate-100 px-5 py-4">
          <Field label="Cari">
            <input name="q" defaultValue={q} className={inputCls} placeholder="Nama / telepon / username / email / alamat" />
          </Field>
          <Field label="Sumber">
            <select name="sumber" defaultValue={sumber} className={inputCls}>
              <option value="semua">Semua sumber</option>
              {LEAD_SOURCES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </Field>
          <Field label="Tahap">
            <select name="tahap" defaultValue={tahap} className={inputCls}>
              <option value="semua">Semua tahap</option>
              {LEAD_STAGES.map((s) => (
                <option key={s} value={s}>{stageLabel(s)}</option>
              ))}
            </select>
          </Field>
          <Field label="Sales">
            <select name="sales" defaultValue={salesFilter} className={inputCls}>
              <option value="semua">Semua sales</option>
              {salesOptions.map((o) => (
                <option key={o.id} value={o.id}>{o.name}</option>
              ))}
              <option value={NO_SALES_VALUE}>Tanpa sales</option>
              <option value="__belum__">Belum tercatat (data lama)</option>
            </select>
          </Field>
          <Field label="Kategori">
            <select name="kategori" defaultValue={kategori} className={inputCls}>
              <option value="semua">Semua (All)</option>
              <option value="new">Lead New</option>
              <option value="eksisting">Lead Eksisting</option>
            </select>
          </Field>
          <Field label="Verifikasi">
            <select name="verifikasi" defaultValue={verifikasi} className={inputCls}>
              <option value="semua">Semua (All)</option>
              <option value="terverifikasi">Terverifikasi</option>
              <option value="perlu_verifikasi">Perlu Verifikasi</option>
            </select>
          </Field>
          <Field label="Regu sales">
            <select name="regu" defaultValue={regu} className={inputCls}>
              <option value="semua">Semua (All)</option>
              <option value="online">Online</option>
              <option value="offline">Offline</option>
              <option value="tanpa_sales">Tanpa sales</option>
            </select>
          </Field>
          <Field label="Tampil per halaman">
            <select name="perPage" defaultValue={String(perPage)} className={inputCls}>
              <option value="25">25 data</option>
              <option value="50">50 data</option>
              <option value="100">100 data</option>
              <option value="500">500 data</option>
              <option value="1000">1000 data</option>
              <option value="all">Semua data</option>
            </select>
          </Field>
          <input type="hidden" name="sort" value={sort} />
          <input type="hidden" name="dir" value={dir} />
          <div className="flex gap-2">
            <SubmitButton label="Filter" />
            <a href="/marketing/leads" className="rounded-xl bg-white px-4 py-2 text-sm font-semibold text-slate-700 ring-1 ring-inset ring-slate-200 hover:bg-slate-50">Reset</a>
          </div>
        </form>
        <TableWrap>
          <table className="w-full min-w-[1080px] border-collapse">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/60">
                <SortTh label="ID" k="id" sort={sort} dir={dir} href={sortHref("id")} />
                <SortTh label="Nama" k="nama" sort={sort} dir={dir} href={sortHref("nama")} />
                <SortTh label="Tanggal" k="tanggal" sort={sort} dir={dir} href={sortHref("tanggal")} />
                <SortTh label="Sumber" k="sumber" sort={sort} dir={dir} href={sortHref("sumber")} />
                <SortTh label="Tahap" k="tahap" sort={sort} dir={dir} href={sortHref("tahap")} />
                <SortTh label="Nilai" k="nilai" sort={sort} dir={dir} href={sortHref("nilai")} />
                <Th>Sales</Th>
                <Th>Campaign / Referral</Th>
                <Th>Catatan</Th>
                {canEdit && <Th>Aksi</Th>}
              </tr>
            </thead>
            <tbody>
              {shown.map((l) => (
                <tr key={l.id} className="border-b border-slate-100 last:border-0">
                  <Td className="font-mono text-xs">{l.id}</Td>
                  <Td className="font-semibold text-slate-900">
                    {l.name}{" "}
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${l.category === "eksisting" ? "bg-violet-50 text-violet-700 ring-violet-200" : "bg-sky-50 text-sky-700 ring-sky-200"}`}>{l.category === "eksisting" ? "Lead Eksisting" : "Lead New"}</span>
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
                  <Td><StatusBadge status={l.stage} /></Td>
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
                    {l.activityId ? <>Aktivitas: {activityById.get(l.activityId)?.name ?? l.activityId}<br /></> : null}
                    {(touchCount.get(l.id) ?? 0) > 1 ? <>{touchCount.get(l.id)} sentuhan tercatat<br /></> : null}
                    {l.campaignId ? <>Campaign: {campaignById.get(l.campaignId)?.name ?? l.campaignId}<br /></> : null}
                    {l.referredByCustomerId ? <>Direferensikan oleh: {customerById.get(l.referredByCustomerId)?.name ?? l.referredByCustomerId} ({l.referredByCustomerId})</> : null}
                    {!l.campaignId && !l.referredByCustomerId ? <span className="text-slate-400">—</span> : null}
                  </Td>
                  <Td className="max-w-[220px] text-xs leading-relaxed">{l.notes}</Td>
                  {canEdit && (
                    <Td>
                      <div className="flex flex-col items-start gap-2">
                        <StageSelect leadId={l.id} stage={l.stage} stages={LEAD_STAGES} onChangeStage={changeStage} />
                        {!l.customerId && normalizePhone(l.phone) && customerByPhone.has(normalizePhone(l.phone)) && (
                          <form action={attachLead}>
                            <input type="hidden" name="leadId" value={l.id} />
                            <RowButton label={`Tempel ke ${customerByPhone.get(normalizePhone(l.phone))?.id}`} tone="primary" />
                          </form>
                        )}
                        {l.stage === "menang" && !l.customerId && (
                          <form action={convertLead}>
                            <input type="hidden" name="leadId" value={l.id} />
                            <input type="hidden" name="q" value={q} />
                            <input type="hidden" name="sumber" value={sumber} />
                            <input type="hidden" name="tahap" value={tahap} />
                            <input type="hidden" name="sales" value={salesFilter} />
                            <input type="hidden" name="page" value={String(page)} />
                            <input type="hidden" name="perPage" value={String(perPage)} />
                            <input type="hidden" name="sort" value={sort} />
                            <input type="hidden" name="dir" value={dir} />
                            <RowButton label="Jadikan Customer" tone="primary" />
                          </form>
                        )}
                      </div>
                    </Td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          {shown.length === 0 && <Empty text={filtered.length === 0 && allLeads.length > 0 ? "Tidak ada lead yang cocok dengan filter." : "Belum ada lead."} />}
        </TableWrap>
        {filtered.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 py-4">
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
          leads={allLeads}
          quotations={quotations}
          salesOrders={salesOrders}
          tahapRaw={params.tahap ?? "baru"}
          pageRaw={params.page ?? "1"}
        />
      )}
    </div>
  );
}
