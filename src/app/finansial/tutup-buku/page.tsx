import { connection } from "next/server";
import Link from "next/link";
import {
  loadTargets,
  loadLeads,
  loadCustomers,
  loadSalesOrders,
  loadPosSales,
  loadQuotations,
  loadCampaigns,
  loadReceivables,
  loadSalesReturns,
  dateInJakarta,
  fmtDate,
  rp,
} from "@/lib/data";
import { getMemberData } from "@/app/actions-member";
import { computeTujuhJurus, previousPeriod } from "@/lib/tujuh-jurus";
import { loadPeriodClosings, periodLabel } from "@/lib/periods";
import { getSessionUser } from "@/lib/auth";
import { Card, CardHeader, PageHeader, Stat } from "@/components/ui";
import TutupBukuClient, { type TutupBukuRow } from "./TutupBukuClient";

export default async function TutupBukuPage({
  searchParams,
}: {
  searchParams: Promise<{ tahun?: string }>;
}) {
  await connection();
  const sp = await searchParams;
  const today = dateInJakarta(new Date());
  const currentPeriod = today.slice(0, 7);
  const yearParam = Number(sp.tahun);
  const year = Number.isInteger(yearParam) && yearParam >= 2000 && yearParam <= 2100 ? yearParam : Number(today.slice(0, 4));

  const [user, targets, leads, customers, salesOrders, posSales, quotations, campaigns, memberData, receivables, salesReturns, closings] =
    await Promise.all([
      getSessionUser(),
      loadTargets(),
      loadLeads(),
      loadCustomers(),
      loadSalesOrders(),
      loadPosSales(),
      loadQuotations(),
      loadCampaigns(),
      getMemberData(),
      loadReceivables(),
      loadSalesReturns(),
      loadPeriodClosings(),
    ]);

  const d = computeTujuhJurus({
    leads,
    customers,
    salesOrders,
    posSales,
    quotations,
    campaigns,
    targets,
    members: memberData.members,
    vouchers: memberData.vouchers,
    receivables,
    salesReturns,
    period: `${year}-12`,
    today,
  });
  const closingByPeriod = new Map(closings.map((c) => [c.period, c]));
  const prevPeriod = previousPeriod(today);
  const prevNotClosed = closingByPeriod.get(prevPeriod)?.status !== "terkunci";
  const lockedCount = d.target.months.filter((m) => closingByPeriod.get(m.period)?.status === "terkunci").length;

  const rows: TutupBukuRow[] = d.target.months.map((m) => {
    const c = closingByPeriod.get(m.period);
    return {
      period: m.period,
      label: periodLabel(m.period),
      targetText: m.target > 0 ? rp(m.target) : "belum diisi",
      actualText: rp(m.actual),
      pctText: m.pct === null ? "" : `${m.pct}%`,
      status: c?.status ?? "terbuka",
      closedBy: c?.closedBy ?? "",
      closedAtText: c?.closedAt ? fmtDate(dateInJakarta(c.closedAt)) : "",
      reopenedBy: c?.reopenedBy ?? "",
      reopenReason: c?.reopenReason ?? "",
      isCurrent: m.period === currentPeriod,
    };
  });

  const role = user?.role ?? "";
  const canClose = role === "Owner" || role === "Finance & Akuntansi";
  const canReopen = role === "Owner";

  return (
    <div>
      <PageHeader
        title="Tutup Buku"
        sub="Cut-off manual per bulan: bulan tetap terbuka sampai ditutup Owner/Finance — tidak ada kunci otomatis, supaya admin yang input belakangan tetap bisa masuk. Bulan terkunci menolak transaksi dan jurnal bertanggal bulan itu."
      />

      {prevNotClosed && (
        <div className="mb-4 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3">
          <p className="text-sm font-semibold text-amber-900">
            {periodLabel(prevPeriod)} belum ditutup — angka bulan lalu masih bisa berubah bila ada input terlambat.
          </p>
        </div>
      )}

      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Bulan berjalan" value={periodLabel(currentPeriod)} sub={closingByPeriod.get(currentPeriod)?.status === "terkunci" ? "Sudah terkunci" : "Masih terbuka"} variant="blue" />
        <Stat label={`Bulan terkunci ${year}`} value={`${lockedCount} dari 12`} sub="Sisanya masih terbuka" />
        <Stat label="Yang boleh menutup" value="Owner · Finance" sub="Dengan layar konfirmasi angka final" />
        <Stat label="Buka kembali" value="Hanya Owner" sub="Wajib alasan, tercatat di audit log" variant="orange" />
      </div>

      <Card>
        <CardHeader
          title={`Status periode ${year}`}
          sub="Satu pintu untuk akuntansi dan target omzet — jurnal dan realisasi berhenti di titik yang sama."
          action={
            <div className="flex items-center gap-2 text-sm font-semibold">
              <Link href={`/finansial/tutup-buku?tahun=${year - 1}`} className="rounded-lg border border-slate-300 px-2.5 py-1 text-slate-700 hover:bg-slate-50">
                ← {year - 1}
              </Link>
              <span className="rounded-lg bg-blue-900 px-2.5 py-1 text-white">{year}</span>
              <Link href={`/finansial/tutup-buku?tahun=${year + 1}`} className="rounded-lg border border-slate-300 px-2.5 py-1 text-slate-700 hover:bg-slate-50">
                {year + 1} →
              </Link>
            </div>
          }
        />
        <TutupBukuClient rows={rows} canClose={canClose} canReopen={canReopen} />
      </Card>

      {!canClose && (
        <p className="mt-4 text-xs leading-relaxed text-slate-500">
          Role Anda ({role || "-"}) hanya melihat status periode. Menutup bulan dilakukan Owner atau Finance &amp; Akuntansi.
        </p>
      )}
      <p className="mt-4 text-xs leading-relaxed text-slate-500">
        Transaksi yang diinput terlambat tetap masuk ke bulan tanggal transaksinya selama bulan itu belum ditutup. Setelah ditutup,
        penerbitan faktur, penjualan POS, jurnal manual, dan retur bertanggal bulan itu ditolak di server dengan pesan jelas.
      </p>
    </div>
  );
}
