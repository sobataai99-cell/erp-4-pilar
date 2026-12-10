import { connection } from "next/server";
import Link from "next/link";
import { loadLeads, loadQuotations, loadSalesOrders, rp } from "@/lib/data";
import { hasDb } from "@/db";
import { LEAD_STAGES } from "@/lib/catalog";
import { computePipeline, type StageKey } from "@/lib/pipeline";
import { Card, CardHeader, PageHeader, TableWrap, Th, Td, Money, Empty, Stat, NoDbNote } from "@/components/ui";

const STAGE_LABEL: Record<string, string> = {
  baru: "Baru",
  kualifikasi: "Kualifikasi",
  penawaran: "Penawaran",
  negosiasi: "Negosiasi",
  menang: "Menang",
  kalah: "Kalah",
};

const STAGE_TONE: Record<string, string> = {
  baru: "border-slate-300",
  kualifikasi: "border-sky-400",
  penawaran: "border-amber-400",
  negosiasi: "border-violet-400",
  menang: "border-emerald-500",
  kalah: "border-rose-400",
};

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

type SearchParams = { tahap?: string; page?: string };

export default async function PipelinePage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await connection();
  const params = await searchParams;
  const [leads, quotations, salesOrders] = await Promise.all([loadLeads(), loadQuotations(), loadSalesOrders()]);
  const { summary, stages } = computePipeline(leads, quotations, salesOrders);

  const tahapRaw = params.tahap ?? "baru";
  const tahap: StageKey = (LEAD_STAGES as readonly string[]).includes(tahapRaw) ? (tahapRaw as StageKey) : "baru";

  // ── Detail tahap yang dipilih ─────────────────────────────────────────
  const items = leads.filter((l) => l.stage === tahap);
  const perPage = 50;
  const totalPages = Math.max(1, Math.ceil(items.length / perPage));
  const pageRaw = Number(params.page ?? 1);
  const page = Number.isFinite(pageRaw) ? Math.min(Math.max(1, pageRaw), totalPages) : 1;
  const shown = items.slice((page - 1) * perPage, page * perPage);
  const from = items.length === 0 ? 0 : (page - 1) * perPage + 1;
  const to = Math.min(page * perPage, items.length);
  const href = (t: string, p: number) => {
    const qs = new URLSearchParams();
    if (t !== "baru") qs.set("tahap", t);
    if (p !== 1) qs.set("page", String(p));
    const s = qs.toString();
    return s ? `/marketing/pipeline?${s}` : "/marketing/pipeline";
  };

  return (
    <div>
      <PageHeader title="Pipeline Penjualan" sub="Ringkasan per tahap — klik kartu untuk melihat detail lead-nya. Pindah tahap tetap dari halaman Leads & CRM." />
      {!hasDb && <NoDbNote />}

      {/* ── Baris ringkasan ─────────────────────────────────────────── */}
      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Lead aktif" value={`${summary.activeCount} lead`} sub="Belum kalah" variant="blue" />
        <Stat label="Total nilai pipeline" value={rp(summary.pipelineValue)} sub="Baru s.d. Negosiasi + Menang" />
        <Stat label="Nilai sudah menang" value={rp(summary.wonValue)} sub={`${summary.wonCount} lead menang`} variant="green" />
        <Stat
          label="Tingkat menang"
          value={summary.winRate === null ? "-" : `${summary.winRate}%`}
          sub={`${summary.wonCount} menang · ${summary.lostCount} kalah`}
          variant="purple"
        />
      </div>

      {/* ── Dashboard makro: 6 kartu tahap ─────────────────────────── */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        {LEAD_STAGES.map((stage) => {
          const st = stages[stage];
          const selected = stage === tahap;
          return (
            <Link
              key={stage}
              href={href(stage, 1)}
              aria-current={selected ? "true" : undefined}
              className={`rounded-2xl border-t-4 bg-white p-4 text-left shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition hover:shadow-md ${STAGE_TONE[stage]} ${
                selected ? "bg-blue-50/70 ring-2 ring-blue-800 ring-inset" : ""
              }`}
            >
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-sm font-bold tracking-wide text-slate-900">{STAGE_LABEL[stage]}</h2>
                {selected && (
                  <span className="rounded-full bg-blue-800 px-2 py-0.5 text-[11px] font-semibold text-white">Dipilih</span>
                )}
              </div>
              {/* Angka mengecil otomatis di HP (clamp), jadi tidak keluar dari kartu. */}
              <p className="mt-1 text-[clamp(1rem,5vw,1.875rem)] leading-tight font-bold break-words tracking-tight text-slate-900">
                {st.count} orang
              </p>
              <p className="mt-0.5 font-mono text-sm font-semibold text-slate-700">{rp(st.value)}</p>
              {stage === "menang" && (
                <p className="mt-1 text-xs text-slate-500">{st.salesOrders} Sales Order</p>
              )}
              {(stage === "penawaran" || stage === "negosiasi") && (
                <p className="mt-1 text-xs text-slate-500">{st.quotations} Quotation</p>
              )}
            </Link>
          );
        })}
      </div>
      <p className="mt-3 text-xs text-slate-500">Klik kartu tahap untuk melihat detailnya.</p>

      {/* ── Detail tahap yang dipilih ──────────────────────────────── */}
      <Card className="mt-4">
        <CardHeader
          title={`Detail lead — ${STAGE_LABEL[tahap]}`}
          sub={`${items.length} lead pada tahap ini — menampilkan ${from}–${to}.`}
        />
        <TableWrap>
          <table className="w-full min-w-[640px] border-collapse">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/60">
                <Th>Nama</Th>
                <Th>Sumber</Th>
                <Th>Nilai</Th>
                <Th>Telepon</Th>
                <Th>Aksi</Th>
              </tr>
            </thead>
            <tbody>
              {shown.map((l) => (
                <tr key={l.id} className="border-b border-slate-100 last:border-0">
                  <Td className="font-semibold text-slate-900">
                    {l.name}
                    <br />
                    <span className="font-mono text-xs font-normal text-slate-500">{l.id}</span>
                  </Td>
                  <Td>{l.source}</Td>
                  <Td>
                    <Money value={l.value} />
                  </Td>
                  <Td>{l.phone || "-"}</Td>
                  <Td>
                    <Link
                      href={`/marketing/leads?tahap=${tahap}`}
                      className="inline-block rounded-lg bg-blue-800 px-3 py-1.5 text-xs font-semibold whitespace-nowrap text-white hover:bg-blue-900"
                    >
                      Lihat
                    </Link>
                  </Td>
                </tr>
              ))}
            </tbody>
          </table>
          {shown.length === 0 && <Empty text="Belum ada lead pada tahap ini." />}
        </TableWrap>
        {items.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 py-4">
            <span className="text-xs text-slate-500">
              Menampilkan {from}–{to} dari {items.length} lead · {perPage} per halaman
            </span>
            <div className="flex items-center gap-1.5">
              <a
                href={href(tahap, page - 1)}
                aria-disabled={page <= 1}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold ring-1 ring-inset ring-slate-200 ${
                  page <= 1 ? "pointer-events-none text-slate-300" : "bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                Sebelumnya
              </a>
              {pageList(page, totalPages).map((p, i) =>
                p === "…" ? (
                  <span key={`e${i}`} className="px-1 text-xs text-slate-400">
                    …
                  </span>
                ) : (
                  <a
                    key={p}
                    href={href(tahap, p)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold ring-1 ring-inset ${
                      p === page ? "bg-blue-800 text-white ring-blue-800" : "bg-white text-slate-700 ring-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    {p}
                  </a>
                ),
              )}
              <a
                href={href(tahap, page + 1)}
                aria-disabled={page >= totalPages}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold ring-1 ring-inset ring-slate-200 ${
                  page >= totalPages ? "pointer-events-none text-slate-300" : "bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                Berikutnya
              </a>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
