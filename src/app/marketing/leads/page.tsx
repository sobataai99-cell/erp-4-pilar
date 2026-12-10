import { connection } from "next/server";
import { redirect } from "next/navigation";
import Link from "next/link";
import { loadLeads, loadQuotations, loadSalesOrders } from "@/lib/data";
import { hasDb } from "@/db";
import { canManage } from "@/lib/rbac";
import { LEAD_STAGES, LEAD_SOURCES } from "@/lib/catalog";
import { createLead, updateLeadStage, convertLeadToCustomer } from "@/app/actions";
import PipelineView from "./PipelineView";
import { Card, CardHeader, PageHeader, TableWrap, Th, Td, StatusBadge, Money, Empty, Field, inputCls, SubmitButton, NoDbNote, RowButton } from "@/components/ui";

type SearchParams = { q?: string; sumber?: string; tahap?: string; page?: string; perPage?: string; pesan?: string; detail?: string; view?: string };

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
  const page = String(formData.get("page") ?? "1");
  const perPage = String(formData.get("perPage") ?? "50");
  if (q) params.set("q", q);
  if (sumber !== "semua") params.set("sumber", sumber);
  if (tahap !== "semua") params.set("tahap", tahap);
  if (page !== "1") params.set("page", page);
  if (perPage !== "50") params.set("perPage", perPage);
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

export default async function LeadsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await connection();
  const params = await searchParams;
  // Dua tampilan atas data yang sama: Daftar (default) dan Pipeline.
  const view = params.view === "pipeline" ? "pipeline" : "daftar";
  const [allLeads, canEdit] = await Promise.all([loadLeads(), canManage("Lead & Pipeline")]);
  // Data tambahan hanya dibutuhkan tampilan Pipeline.
  const [quotations, salesOrders] = view === "pipeline"
    ? await Promise.all([loadQuotations(), loadSalesOrders()])
    : [[], []];

  // ── Filter ────────────────────────────────────────────────────────────
  const q = (params.q ?? "").trim();
  const sumber = params.sumber && params.sumber !== "semua" ? params.sumber : "semua";
  const tahap = params.tahap && params.tahap !== "semua" ? params.tahap : "semua";
  const perPageRaw = Number(params.perPage ?? 50);
  const perPage = [25, 50, 100].includes(perPageRaw) ? perPageRaw : 50;
  const filtered = allLeads.filter((l) => {
    if (q) {
      const hay = `${l.name} ${l.phone} ${l.email ?? ""} ${l.address ?? ""}`.toLowerCase();
      if (!hay.includes(q.toLowerCase())) return false;
    }
    if (sumber !== "semua" && l.source !== sumber) return false;
    if (tahap !== "semua" && l.stage !== tahap) return false;
    return true;
  });

  // ── Pagination ────────────────────────────────────────────────────────
  const totalPages = Math.max(1, Math.ceil(filtered.length / perPage));
  const pageRaw = Number(params.page ?? 1);
  const page = Number.isFinite(pageRaw) ? Math.min(Math.max(1, pageRaw), totalPages) : 1;
  const shown = filtered.slice((page - 1) * perPage, page * perPage);
  const from = filtered.length === 0 ? 0 : (page - 1) * perPage + 1;
  const to = Math.min(page * perPage, filtered.length);
  const href = (p: number) => {
    const qs = new URLSearchParams();
    if (q) qs.set("q", q);
    if (sumber !== "semua") qs.set("sumber", sumber);
    if (tahap !== "semua") qs.set("tahap", tahap);
    if (perPage !== 50) qs.set("perPage", String(perPage));
    if (p !== 1) qs.set("page", String(p));
    const s = qs.toString();
    return s ? `/marketing/leads?${s}` : "/marketing/leads";
  };

  return (
    <div>
      <PageHeader title="Lead & Pipeline" sub="Calon pelanggan yang masuk dari semua sumber. Isi data selengkap mungkin sejak awal — begitu tahapnya “menang”, lead bisa langsung dijadikan customer tanpa input ulang." />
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
          <CardHeader title="Tambah lead baru" sub="Nama, No. WA / Telepon, dan Sumber wajib — sisanya boleh kosong. Lead baru masuk ke tahap “baru” dan muncul di Pipeline." />
          <form action={createLead} className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Nama *"><input name="name" required className={inputCls} placeholder="Nama calon pelanggan" /></Field>
            <Field label="No. WA / Telepon *"><input name="phone" required className={inputCls} placeholder="08xxxxxxxxxx" /></Field>
            <Field label="Email"><input name="email" type="email" className={inputCls} placeholder="email@contoh.id" /></Field>
            <Field label="Alamat"><input name="address" className={inputCls} placeholder="Jl. Contoh No. 1, Kota" /></Field>
            <Field label="Sumber *">
              <select name="source" required defaultValue="" className={inputCls}>
                <option value="" disabled>Pilih sumber…</option>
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

      <Card>
        <CardHeader title="Daftar lead" sub={`${filtered.length} lead cocok${allLeads.length !== filtered.length ? ` dari ${allLeads.length} lead tercatat` : " tercatat"} — menampilkan ${from}–${to}.`} />
        <form method="get" className="flex flex-wrap items-end gap-3 border-b border-slate-100 px-5 py-4">
          <Field label="Cari">
            <input name="q" defaultValue={q} className={inputCls} placeholder="Nama / telepon / email / alamat" />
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
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </Field>
          <Field label="Tampil per halaman">
            <select name="perPage" defaultValue={String(perPage)} className={inputCls}>
              <option value="25">25 data</option>
              <option value="50">50 data</option>
              <option value="100">100 data</option>
            </select>
          </Field>
          <div className="flex gap-2">
            <SubmitButton label="Filter" />
            <a href="/marketing/leads" className="rounded-xl bg-white px-4 py-2 text-sm font-semibold text-slate-700 ring-1 ring-inset ring-slate-200 hover:bg-slate-50">Reset</a>
          </div>
        </form>
        <TableWrap>
          <table className="w-full min-w-[720px] border-collapse">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/60">
                <Th>ID</Th><Th>Nama</Th><Th>Sumber</Th><Th>Tahap</Th><Th>Nilai</Th><Th>Catatan</Th>
                {canEdit && <Th>Aksi</Th>}
              </tr>
            </thead>
            <tbody>
              {shown.map((l) => (
                <tr key={l.id} className="border-b border-slate-100 last:border-0">
                  <Td className="font-mono text-xs">{l.id}</Td>
                  <Td className="font-semibold text-slate-900">
                    {l.name}
                    <br /><span className="font-normal text-xs text-slate-500">{l.phone}{l.email ? ` · ${l.email}` : ""}</span>
                    {l.address ? <><br /><span className="font-normal text-xs text-slate-500">{l.address}</span></> : null}
                    {l.customerId ? <><br /><span className="mt-1 inline-block rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200">Customer {l.customerId}</span></> : null}
                  </Td>
                  <Td>{l.source}</Td>
                  <Td><StatusBadge status={l.stage} /></Td>
                  <Td><Money value={l.value} /></Td>
                  <Td className="max-w-[220px] text-xs leading-relaxed">{l.notes}</Td>
                  {canEdit && (
                    <Td>
                      <div className="flex flex-col items-start gap-2">
                        <form action={changeStage} className="flex gap-2">
                          <input type="hidden" name="leadId" value={l.id} />
                          <select name="stage" defaultValue={l.stage} className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs" aria-label="Ubah tahap">
                            {LEAD_STAGES.map((s) => (
                              <option key={s} value={s}>{s}</option>
                            ))}
                          </select>
                          <RowButton label="Simpan" />
                        </form>
                        {l.stage === "menang" && !l.customerId && (
                          <form action={convertLead}>
                            <input type="hidden" name="leadId" value={l.id} />
                            <input type="hidden" name="q" value={q} />
                            <input type="hidden" name="sumber" value={sumber} />
                            <input type="hidden" name="tahap" value={tahap} />
                            <input type="hidden" name="page" value={String(page)} />
                            <input type="hidden" name="perPage" value={String(perPage)} />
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
            <span className="text-xs text-slate-500">Menampilkan {from}–{to} dari {filtered.length} lead · {perPage} per halaman</span>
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
