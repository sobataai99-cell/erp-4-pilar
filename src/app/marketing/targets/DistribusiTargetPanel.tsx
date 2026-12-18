import {
  loadEmployees, loadIncomeStreams, loadPosSales, loadProducts,
  loadReceivables, loadSalesOrders, loadSalesReturns, loadStreamTargets, loadTargets,
  dateInJakarta, rp,
} from "@/lib/data";
import { hasDb } from "@/db";
import { canManage } from "@/lib/rbac";
import { isValidPeriod, periodLabel } from "@/lib/periods";
import { channelReport, realizationLines, streamReport, teamReport } from "@/lib/income-stream";
import {
  saveIncomeStream, saveStreamTarget, saveTeamTarget, setEmployeeTeam, setProductStream,
} from "@/app/actions-live";
import { Card, CardHeader, Stat, TableWrap, Th, Td, Money, Empty, Field, inputCls, SubmitButton, NoDbNote, RowButton } from "@/components/ui";

async function streamTargetAction(formData: FormData) {
  "use server";
  await saveStreamTarget(formData);
}

function pct(part: number, whole: number): string {
  return whole > 0 ? `${Math.round((part / whole) * 100)}%` : "—";
}
function hutang(v: number): string {
  if (v > 0) return `hutang ${rp(v)}`;
  if (v < 0) return `tabungan ${rp(-v)}`;
  return "tanpa hutang";
}

export default async function DistribusiTargetPanel({
  periode,
  customer,
}: {
  periode?: string;
  customer?: string;
}) {
  const period = periode && isValidPeriod(periode) ? periode : dateInJakarta(new Date()).slice(0, 7);
  const customerFilter = ["eksisting", "new", "retail"].includes(customer ?? "") ? customer! : "semua";
  const [streams, streamTargets, products, orders, receivables, posSales, returns, targets, employees, canEditTarget, canEditDist] =
    await Promise.all([
      loadIncomeStreams(),
      loadStreamTargets(),
      loadProducts(),
      loadSalesOrders(),
      loadReceivables(),
      loadPosSales(),
      loadSalesReturns(),
      loadTargets(),
      loadEmployees(),
      canManage("Target & Laporan Penjualan"),
      canManage("Distribusi Target Omzet"),
    ]);
  const canEdit = canEditTarget || canEditDist;
  const companyTarget = targets.find((t) => t.period === period && (t.targetScope ?? "perusahaan") === "perusahaan");
  const lines = realizationLines({ products, salesOrders: orders, receivables, posSales, salesReturns: returns });
  const report = streamReport({ period, streams, streamTargets, lines, companyTarget });
  const teams = teamReport({ period, lines, employees, targets });
  const channels = channelReport(period, lines);
  const actualNew = report.rows.reduce((s, r) => s + r.actualNew, 0);
  const actualEks = report.rows.reduce((s, r) => s + r.actualExisting, 0);
  const actualRetail = report.rows.reduce((s, r) => s + r.actualRetail, 0);

  return (
    <div>
      {!hasDb && <NoDbNote />}
      <form method="get" className="mb-3 flex flex-wrap items-end gap-3">
        <input type="hidden" name="tab" value="distribusi" />
        <Field label={`Periode (${periodLabel(period)})`}>
          <input name="periode" type="month" defaultValue={period} className={inputCls} />
        </Field>
        <Field label="Customer">
          <select name="customer" defaultValue={customerFilter} className={inputCls}>
            <option value="semua">Semua (All)</option>
            <option value="eksisting">Eksisting</option>
            <option value="new">New</option>
            <option value="retail">Retail tanpa ID</option>
          </select>
        </Field>
        <SubmitButton label="Tampilkan" />
      </form>

      <div className="mb-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Target perusahaan" value={rp((companyTarget?.targetNew ?? 0) + (companyTarget?.targetExisting ?? 0))} sub={`New ${rp(companyTarget?.targetNew ?? 0)} · Eksisting ${rp(companyTarget?.targetExisting ?? 0)}`} variant="blue" />
        <Stat label="Realisasi New" value={rp(actualNew)} sub={`capaian ${pct(actualNew, companyTarget?.targetNew ?? 0)}`} variant="cyan" />
        <Stat label="Realisasi Eksisting" value={rp(actualEks)} sub={`capaian ${pct(actualEks, companyTarget?.targetExisting ?? 0)}`} variant="green" />
        <Stat label="Retail tanpa ID" value={rp(actualRetail)} sub="kantong laporan sendiri" variant="purple" />
      </div>

      <Card className="mb-3">
        <CardHeader title="Income Stream × New / Eksisting" sub={`Belum terdistribusi: New ${rp(report.undistributedNew)} · Eksisting ${rp(report.undistributedExisting)}.`} />
        <TableWrap>
          <table className="w-full min-w-[980px] border-collapse">
            <thead><tr className="border-b border-slate-100 bg-slate-50/60">
              <Th>Income Stream</Th><Th>Target New</Th><Th>Realisasi New</Th><Th>Target Eksisting</Th><Th>Realisasi Eksisting</Th><Th>Retail</Th><Th>Hutang terbawa</Th>
              {canEdit && <Th>Atur target stream</Th>}
            </tr></thead>
            <tbody>
              {report.rows.filter((r) => customerFilter === "semua" || (customerFilter === "new" ? r.actualNew !== 0 || r.targetNew > 0 : customerFilter === "eksisting" ? r.actualExisting !== 0 || r.targetExisting > 0 : r.actualRetail !== 0)).map((r) => (
                <tr key={r.streamId} className="border-b border-slate-100 last:border-0">
                  <Td className="font-semibold text-slate-900">{r.name}{!r.active ? " (nonaktif)" : ""}<span className="block text-xs font-normal text-slate-400">{r.streamId}</span></Td>
                  <Td><Money value={r.targetNew} /></Td>
                  <Td><Money value={r.actualNew} /><span className="block text-xs text-slate-500">{pct(r.actualNew, r.targetNew)}</span></Td>
                  <Td><Money value={r.targetExisting} /></Td>
                  <Td><Money value={r.actualExisting} /><span className="block text-xs text-slate-500">{pct(r.actualExisting, r.targetExisting)}</span></Td>
                  <Td><Money value={r.actualRetail} /></Td>
                  <Td className="text-xs">New: {hutang(r.hutangNew)}<span className="block">Eksisting: {hutang(r.hutangExisting)}</span></Td>
                  {canEdit && (
                    <Td>
                      {r.streamId !== "BELUM" ? (
                        <form action={streamTargetAction} className="flex flex-wrap items-center gap-1.5">
                          <input type="hidden" name="period" value={period} />
                          <input type="hidden" name="streamId" value={r.streamId} />
                          <input name="targetNew" type="number" min="0" defaultValue={r.targetNew} className="w-28 rounded-lg border border-slate-200 px-2 py-1.5 text-xs" aria-label="Target New stream" />
                          <input name="targetExisting" type="number" min="0" defaultValue={r.targetExisting} className="w-28 rounded-lg border border-slate-200 px-2 py-1.5 text-xs" aria-label="Target Eksisting stream" />
                          <RowButton label="Simpan" />
                        </form>
                      ) : <span className="text-xs text-slate-400">Petakan produk ke stream</span>}
                    </Td>
                  )}
                </tr>
              ))}
              <tr className="bg-slate-50 font-semibold">
                <Td>Total omzet</Td>
                <Td><Money value={companyTarget?.targetNew ?? 0} /></Td><Td><Money value={actualNew} /></Td>
                <Td><Money value={companyTarget?.targetExisting ?? 0} /></Td><Td><Money value={actualEks} /></Td>
                <Td><Money value={actualRetail} /></Td><Td>—</Td>{canEdit && <Td>—</Td>}
              </tr>
            </tbody>
          </table>
        </TableWrap>
      </Card>

      <div className="grid gap-3 lg:grid-cols-2">
        <Card>
          <CardHeader title="Target per Regu Sales" sub="Pecahan dari target perusahaan, tidak menggandakan total." />
          <TableWrap>
            <table className="w-full min-w-[520px] border-collapse">
              <thead><tr className="border-b border-slate-100 bg-slate-50/60"><Th>Regu</Th><Th>Target</Th><Th>Realisasi</Th>{canEdit && <Th>Atur</Th>}</tr></thead>
              <tbody>
                {teams.map((t) => (
                  <tr key={t.team} className="border-b border-slate-100 last:border-0">
                    <Td className="font-semibold text-slate-900">{t.label}</Td>
                    <Td className="text-xs">New <Money value={t.targetNew} /><span className="block">Eksisting <Money value={t.targetExisting} /></span></Td>
                    <Td className="text-xs">New <Money value={t.actualNew} /><span className="block">Eksisting <Money value={t.actualExisting} /> · Retail <Money value={t.actualRetail} /></span></Td>
                    {canEdit && (
                      <Td>
                        {t.team !== "tanpa_sales" ? (
                          <form action={saveTeamTarget} className="flex flex-wrap items-center gap-1.5">
                            <input type="hidden" name="period" value={period} />
                            <input type="hidden" name="team" value={t.team} />
                            <input name="targetNew" type="number" min="0" defaultValue={t.targetNew} className="w-24 rounded-lg border border-slate-200 px-2 py-1.5 text-xs" aria-label="Target New regu" />
                            <input name="targetExisting" type="number" min="0" defaultValue={t.targetExisting} className="w-24 rounded-lg border border-slate-200 px-2 py-1.5 text-xs" aria-label="Target Eksisting regu" />
                            <RowButton label="Simpan" />
                          </form>
                        ) : "—"}
                      </Td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
          {canEdit && (
            <div className="space-y-2 border-t border-slate-100 p-3">
              <p className="text-sm font-bold text-slate-900">Anggota regu</p>
              {employees.filter((e) => e.status === "aktif").map((e) => (
                <form key={e.id} action={setEmployeeTeam} className="flex flex-wrap items-center gap-2 text-sm">
                  <input type="hidden" name="employeeId" value={e.id} />
                  <span className="min-w-44 flex-1">{e.name} <span className="text-xs text-slate-400">{e.id}{e.isSales ? " · sales" : ""}</span></span>
                  <select name="salesTeam" defaultValue={e.salesTeam ?? ""} className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs" aria-label={`Regu ${e.name}`}>
                    <option value="">— bukan regu sales —</option>
                    <option value="online">Regu Online</option>
                    <option value="offline">Regu Offline</option>
                  </select>
                  <RowButton label="Simpan" />
                </form>
              ))}
            </div>
          )}
        </Card>

        <Card>
          <CardHeader title="Realisasi per Channel" sub="Channel irisan melintang; API otomatis bila terhubung nanti." />
          <TableWrap>
            <table className="w-full min-w-[460px] border-collapse">
              <thead><tr className="border-b border-slate-100 bg-slate-50/60"><Th>Channel</Th><Th>New</Th><Th>Eksisting</Th><Th>Retail</Th><Th>Total</Th></tr></thead>
              <tbody>
                {channels.map((c) => (
                  <tr key={c.channel} className="border-b border-slate-100 last:border-0">
                    <Td className="font-semibold text-slate-900">{c.channel}</Td>
                    <Td><Money value={c.new} /></Td><Td><Money value={c.eksisting} /></Td><Td><Money value={c.retail} /></Td><Td><Money value={c.total} /></Td>
                  </tr>
                ))}
              </tbody>
            </table>
            {channels.length === 0 && <Empty text="Belum ada realisasi pada periode ini." />}
          </TableWrap>
        </Card>
      </div>

      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        <Card>
          <CardHeader title="Master Income Stream" sub="Template bisa diganti nama, ditambah custom, diaktifkan/nonaktifkan." />
          <div className="space-y-3 p-3">
            {streams.map((s) => (
              <form key={s.id} action={saveIncomeStream} className="flex flex-wrap items-center gap-2">
                <input type="hidden" name="id" value={s.id} />
                <input type="hidden" name="kind" value={s.kind} />
                <input name="name" defaultValue={s.name} className={`${inputCls} flex-1`} aria-label={`Nama stream ${s.id}`} />
                <label className="flex items-center gap-2 text-xs text-slate-600">
                  <input type="checkbox" name="active" value="1" defaultChecked={s.active} className="h-4 w-4" /> Aktif
                </label>
                {canEdit && <RowButton label="Simpan" />}
              </form>
            ))}
            {canEdit && (
              <form action={saveIncomeStream} className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                <input name="name" required className={`${inputCls} flex-1`} placeholder="Stream custom baru" />
                <input type="hidden" name="kind" value="custom" />
                <input type="hidden" name="active" value="1" />
                <RowButton label="Tambah stream" tone="primary" />
              </form>
            )}
          </div>
        </Card>

        <Card>
          <CardHeader title="Produk → Income Stream" sub="Satu produk menunjuk tepat satu stream." />
          <div className="max-h-96 space-y-2 overflow-auto p-3">
            {products.map((p) => (
              <form key={p.id} action={setProductStream} className="flex flex-wrap items-center gap-2 text-sm">
                <input type="hidden" name="productId" value={p.id} />
                <span className="min-w-44 flex-1">{p.name} <span className="text-xs text-slate-400">{p.id}</span></span>
                <select name="incomeStreamId" defaultValue={p.incomeStreamId ?? ""} className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs" aria-label={`Stream ${p.name}`}>
                  <option value="">Belum terkelompok</option>
                  {streams.filter((s) => s.active && s.kind !== "residual").map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
                {canEdit && <RowButton label="Simpan" />}
              </form>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
