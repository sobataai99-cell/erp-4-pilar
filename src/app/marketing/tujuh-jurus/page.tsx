import { connection } from "next/server";
import Link from "next/link";
import {
  loadLeads,
  loadCustomers,
  loadSalesOrders,
  loadPosSales,
  loadQuotations,
  loadCampaigns,
  loadTargets,
  loadReceivables,
  loadSalesReturns,
  dateInJakarta,
  rp,
} from "@/lib/data";
import { getMemberData } from "@/app/actions-member";
import { computeTujuhJurus, previousPeriod } from "@/lib/tujuh-jurus";
import { loadPeriodClosings, periodLabel, isValidPeriod, MONTHS_ID } from "@/lib/periods";
import { Card, CardHeader, PageHeader, Stat, Badge, TableWrap, Th, Td } from "@/components/ui";

/** Baris corong: nama langkah, angka besar, keterangan kecil. */
function FunnelRow({ name, big, sub, muted = false }: { name: string; big: string; sub: string; muted?: boolean }) {
  return (
    <div className={`flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 px-5 py-3 ${muted ? "bg-slate-50/70" : ""}`}>
      <div>
        <p className="text-sm font-bold text-slate-900">{name}</p>
        <p className="text-xs text-slate-500">{sub}</p>
      </div>
      <p className="text-[clamp(1rem,5vw,1.5rem)] leading-tight font-bold break-words text-slate-900">{big}</p>
    </div>
  );
}

/** Hutang positif = kekurangan terbawa; negatif = tabungan kelebihan. */
function hutangText(v: number): string {
  if (v > 0) return `Hutang target ${rp(v)}`;
  if (v < 0) return `Tabungan ${rp(-v)}`;
  return "Tidak ada hutang";
}

type View = "bulan" | "tahun" | "pilih";

export default async function DistribusiTargetPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; periode?: string }>;
}) {
  await connection();
  const sp = await searchParams;
  const today = dateInJakarta(new Date());
  const currentPeriod = today.slice(0, 7);
  const view: View = sp.view === "tahun" || sp.view === "pilih" ? sp.view : "bulan";
  const period = view === "pilih" && sp.periode && isValidPeriod(sp.periode) ? sp.periode : currentPeriod;

  const [leads, customers, salesOrders, posSales, quotations, campaigns, targets, memberData, receivables, salesReturns, closings] =
    await Promise.all([
      loadLeads(),
      loadCustomers(),
      loadSalesOrders(),
      loadPosSales(),
      loadQuotations(),
      loadCampaigns(),
      loadTargets(),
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
    period,
    today,
  });
  const { summary } = d.pipeline;
  const t = d.target;

  const locked = new Set(closings.filter((c) => c.status === "terkunci").map((c) => c.period));
  const prevPeriod = previousPeriod(today);
  const prevNotClosed = !locked.has(prevPeriod);
  const selectedLocked = locked.has(period);

  const tabCls = (active: boolean) =>
    `rounded-xl px-3.5 py-2 text-sm font-semibold transition ${active ? "bg-blue-900 text-white" : "bg-white text-slate-700 ring-1 ring-inset ring-slate-300 hover:bg-slate-50"}`;

  // Pilihan bulan untuk filter "Pilih bulan": 24 bulan terakhir s.d. 6 bulan ke depan.
  const periodOptions: string[] = [];
  {
    const [cy, cm] = currentPeriod.split("-").map(Number);
    for (let offset = -23; offset <= 6; offset++) {
      const total = cy * 12 + (cm - 1) + offset;
      const yy = Math.floor(total / 12);
      const mm = (total % 12) + 1;
      periodOptions.push(`${yy}-${String(mm).padStart(2, "0")}`);
    }
  }

  return (
    <div>
      <PageHeader
        title="Distribusi Target Omzet"
        sub="Target omzet tahunan dipecah per bulan, dari pelanggan baru (New) dan pelanggan lama (Eksisting) — kerangka 7 Jurus Banjir Order (BRM 2.0). Realisasi dihitung dari tanggal faktur terbit dan struk POS, dikurangi retur selesai."
      />

      {/* ── Pengingat tutup buku ─────────────────────────────────────── */}
      {prevNotClosed && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3">
          <p className="text-sm font-semibold text-amber-900">
            {periodLabel(prevPeriod)} belum ditutup — angka bulan lalu masih bisa berubah bila ada input terlambat.
          </p>
          <Link href="/finansial/tutup-buku" className="text-sm font-bold text-amber-900 underline">
            Tutup buku →
          </Link>
        </div>
      )}

      {/* ── Filter: Bulan ini | Tahun ini | Pilih bulan ──────────────── */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Link href="/marketing/tujuh-jurus?view=bulan" className={tabCls(view === "bulan")}>
          Bulan ini
        </Link>
        <Link href="/marketing/tujuh-jurus?view=tahun" className={tabCls(view === "tahun")}>
          Tahun ini
        </Link>
        <Link href={`/marketing/tujuh-jurus?view=pilih&periode=${period}`} className={tabCls(view === "pilih")}>
          Pilih bulan
        </Link>
        {view === "pilih" && (
          <form method="get" action="/marketing/tujuh-jurus" className="flex items-center gap-2">
            <input type="hidden" name="view" value="pilih" />
            <select
              name="periode"
              defaultValue={period}
              aria-label="Pilih bulan"
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700"
            >
              {periodOptions.map((p) => (
                <option key={p} value={p}>
                  {periodLabel(p)}
                </option>
              ))}
            </select>
            <button type="submit" className="rounded-xl bg-blue-900 px-3.5 py-2 text-sm font-semibold text-white hover:bg-blue-950">
              Lihat
            </button>
          </form>
        )}
        <span className="ml-auto flex items-center gap-2 text-xs text-slate-500">
          {periodLabel(period)}:{" "}
          <Badge tone={selectedLocked ? "stone" : "emerald"}>{selectedLocked ? "Terkunci (sudah ditutup)" : "Terbuka"}</Badge>
          <Link href="/finansial/tutup-buku" className="font-semibold text-blue-800 hover:underline">
            Tutup Buku
          </Link>
        </span>
      </div>

      {view === "tahun" ? (
        <>
          {/* ── Ringkasan tahun berjalan ─────────────────────────────── */}
          <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat
              label={`Target tahunan ${t.year}`}
              value={t.yearTarget > 0 ? rp(t.yearTarget) : "Belum diisi"}
              sub={`New ${rp(t.yearTargetNew)} · Eksisting ${rp(t.yearTargetExisting)}`}
              variant="blue"
            />
            <Stat
              label="Realisasi kumulatif"
              value={rp(t.cumulativeActual)}
              sub={`Januari s.d. ${periodLabel(period)} · target kumulatif ${rp(t.cumulativeTarget)}`}
            />
            <Stat
              label="Pencapaian tahunan"
              value={t.yearPct === null ? "—" : `${t.yearPct}%`}
              sub={`Realisasi setahun ${rp(t.yearActual)} dari target ${rp(t.yearTarget)}`}
              variant="green"
            />
            <Stat
              label="Sisa target"
              value={rp(t.sisaTarget)}
              sub={
                t.sisaBulan > 0
                  ? `${t.sisaBulan} bulan tersisa · rata-rata ${rp(t.sisaBebanRataRata ?? 0)} per bulan`
                  : "Bulan terakhir tahun ini"
              }
              variant="orange"
            />
          </div>

          {/* ── Tabel 12 bulan target vs realisasi ───────────────────── */}
          <Card className="mb-4">
            <CardHeader
              title={`Target vs realisasi ${t.year}`}
              sub="Target per bulan diisi manual di Target & Laporan Penjualan; tahunan otomatis jumlahnya. Hutang = kekurangan kumulatif s.d. bulan sebelumnya."
            />
            <TableWrap>
              <table className="w-full min-w-[860px] border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/60">
                    <Th>Bulan</Th>
                    <Th>Target</Th>
                    <Th>Realisasi</Th>
                    <Th>New</Th>
                    <Th>Eksisting</Th>
                    <Th>Pencapaian</Th>
                    <Th>Hutang terbawa</Th>
                    <Th>Status</Th>
                  </tr>
                </thead>
                <tbody>
                  {t.months.map((m, i) => (
                    <tr key={m.period} className={`border-b border-slate-100 last:border-0 ${m.period === currentPeriod ? "bg-blue-50/60" : ""}`}>
                      <Td className="text-sm font-semibold">
                        {MONTHS_ID[i]} {t.year}
                        {m.period === currentPeriod && <span className="block text-xs font-normal text-blue-800">bulan berjalan</span>}
                      </Td>
                      <Td className="font-mono text-sm">{m.target > 0 ? rp(m.target) : "—"}</Td>
                      <Td className="font-mono text-sm">{rp(m.actual)}</Td>
                      <Td className="font-mono text-sm">{rp(m.actualNew)}</Td>
                      <Td className="font-mono text-sm">{rp(m.actualExisting)}</Td>
                      <Td>
                        {m.pct === null ? (
                          <span className="text-xs text-slate-500">tanpa target</span>
                        ) : (
                          <div className="flex items-center gap-2">
                            <div className="h-2 w-20 overflow-hidden rounded-full bg-slate-100">
                              <div
                                className={`h-full rounded-full ${m.pct >= 100 ? "bg-emerald-500" : m.pct >= 50 ? "bg-amber-500" : "bg-slate-400"}`}
                                style={{ width: `${Math.min(100, m.pct)}%` }}
                              />
                            </div>
                            <span className="text-xs font-semibold text-slate-700">{m.pct}%</span>
                          </div>
                        )}
                      </Td>
                      <Td className="font-mono text-sm">{m.hutangTotal === 0 ? "—" : rp(m.hutangTotal)}</Td>
                      <Td>
                        <Badge tone={locked.has(m.period) ? "stone" : "emerald"}>
                          {locked.has(m.period) ? "Terkunci" : "Terbuka"}
                        </Badge>
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
          </Card>
        </>
      ) : (
        <>
          {/* ── Kartu bulan terpilih ─────────────────────────────────── */}
          <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat
              label={`Omzet ${periodLabel(period)}`}
              value={rp(d.monthActual)}
              sub={`Faktur + POS · New ${rp(d.monthNewActual)} · Eksisting ${rp(d.monthExistingActual)}${d.monthRetailActual !== 0 ? ` · POS Retail ${rp(d.monthRetailActual)}` : ""}`}
              variant="blue"
            />
            <Stat
              label="Target New"
              value={d.splitFilled ? rp(d.targetNew) : "Belum dipecah"}
              sub={
                d.splitFilled
                  ? `Realisasi ${rp(d.monthNewActual)}${d.monthNewPct === null ? "" : ` (${d.monthNewPct}%)`} · ${hutangText(t.hutangNew)}`
                  : "Isi pembagiannya di Target & Laporan Penjualan"
              }
            />
            <Stat
              label="Target Eksisting"
              value={d.splitFilled ? rp(d.targetExisting) : "Belum dipecah"}
              sub={
                d.splitFilled
                  ? `Realisasi ${rp(d.monthExistingActual)}${d.monthExistingPct === null ? "" : ` (${d.monthExistingPct}%)`} · ${hutangText(t.hutangExisting)}`
                  : "Isi pembagiannya di Target & Laporan Penjualan"
              }
            />
            <Stat
              label="Pencapaian total"
              value={d.monthPct === null ? "—" : `${d.monthPct}%`}
              sub={
                d.monthPct === null
                  ? "Belum bisa dihitung tanpa target"
                  : `Realisasi ${rp(d.monthActual)} dari target ${rp(d.monthTarget)}${t.ritme ? ` · hari ke-${t.ritme.hariBerjalan} dari ${t.ritme.hariDalamBulan}, ritme ${t.ritme.pctRitme === null ? "—" : `${t.ritme.pctRitme}%`} dari pro-rata ${rp(t.ritme.targetProRata)}` : ""}`
              }
              variant="green"
            />
          </div>

          {/* ── Hutang target + beban bulan ini ──────────────────────── */}
          <Card className="mb-4">
            <CardHeader
              title={`Hutang target & beban ${periodLabel(period)}`}
              sub="Kekurangan bulan-bulan lalu dalam tahun berjalan terbawa sebagai hutang; kelebihan membayar hutang lebih dulu. Target bulanan tetap, tidak berubah."
            />
            <div className="grid gap-3 p-4 sm:p-5 lg:grid-cols-3">
              <Stat
                label="Hutang New"
                value={t.hutangNew === 0 ? "Rp 0" : rp(Math.abs(t.hutangNew))}
                sub={t.hutangNew > 0 ? `Kekurangan New s.d. bulan lalu · beban New bulan ini ${rp(t.bebanNew)}` : t.hutangNew < 0 ? `Tabungan New · beban New bulan ini ${rp(t.bebanNew)}` : `Beban New bulan ini ${rp(t.bebanNew)}`}
              />
              <Stat
                label="Hutang Eksisting"
                value={t.hutangExisting === 0 ? "Rp 0" : rp(Math.abs(t.hutangExisting))}
                sub={t.hutangExisting > 0 ? `Kekurangan Eksisting s.d. bulan lalu · beban Eksisting bulan ini ${rp(t.bebanExisting)}` : t.hutangExisting < 0 ? `Tabungan Eksisting · beban Eksisting bulan ini ${rp(t.bebanExisting)}` : `Beban Eksisting bulan ini ${rp(t.bebanExisting)}`}
              />
              <Stat
                label="Beban total bulan ini"
                value={rp(t.bebanTotal)}
                sub={`Target ${rp(d.monthTarget)} + ${hutangText(t.hutangTotal).toLowerCase()}`}
                variant="orange"
              />
            </div>
            {t.hutangCatatan && <p className="border-t border-slate-100 px-5 py-3 text-xs leading-relaxed text-amber-800">{t.hutangCatatan}</p>}
          </Card>

          {/* ── Ringkasan tahun berjalan (tampilan awal) ─────────────── */}
          {view === "bulan" && (
            <Card className="mb-4">
              <CardHeader
                title={`Tahun berjalan ${t.year}`}
                sub="Ringkasan setahun — rincian 12 bulan ada di filter Tahun ini."
                action={
                  <Link href="/marketing/tujuh-jurus?view=tahun" className="text-sm font-semibold text-blue-800 hover:underline">
                    Lihat tahun ini →
                  </Link>
                }
              />
              <div className="grid gap-3 p-4 sm:p-5 sm:grid-cols-2 lg:grid-cols-4">
                <Stat label="Target tahunan" value={t.yearTarget > 0 ? rp(t.yearTarget) : "Belum diisi"} sub={`New ${rp(t.yearTargetNew)} · Eksisting ${rp(t.yearTargetExisting)}`} />
                <Stat label="Realisasi kumulatif" value={rp(t.cumulativeActual)} sub={`s.d. ${periodLabel(period)} · target kumulatif ${rp(t.cumulativeTarget)}`} />
                <Stat label="Pencapaian kumulatif" value={t.cumulativePct === null ? "—" : `${t.cumulativePct}%`} sub={`Pencapaian tahunan ${t.yearPct === null ? "—" : `${t.yearPct}%`}`} variant="green" />
                <Stat
                  label="Sisa target"
                  value={rp(t.sisaTarget)}
                  sub={t.sisaBulan > 0 ? `${t.sisaBulan} bulan tersisa · rata-rata ${rp(t.sisaBebanRataRata ?? 0)} per bulan` : "Bulan terakhir tahun ini"}
                  variant="orange"
                />
              </div>
            </Card>
          )}
        </>
      )}

      {/* ── Double Funnel: New Customer / Eksisting Customer ──────────── */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="New Customer" sub="Dari lead masuk sampai menang — nilainya potensi, bukan uang masuk." />
          <div className="divide-y divide-slate-100">
            <FunnelRow
              name="Tahu — melihat iklan / konten"
              big="Belum ada data"
              sub="Angka jangkauan iklan adanya di platform iklan (Meta, TikTok, Google), belum tercatat di aplikasi. Dibahas nanti di Marketing."
              muted
            />
            <FunnelRow
              name="Tertarik — klik / bertanya"
              big="Belum ada data"
              sub="Klik dari iklan tidak tercatat; yang tercatat hanya orang yang sudah menghubungi (lead di bawah). Dibahas nanti di Marketing."
              muted
            />
            {d.newCustomer.steps.map((step) => (
              <div key={step.key}>
                {step.conversionFromPrev !== null && (
                  <div className="bg-blue-50/60 px-5 py-1.5 text-center text-xs font-semibold text-blue-900">
                    ↓ {step.conversionFromPrev}% lolos · {step.conversionNote}
                  </div>
                )}
                <FunnelRow
                  name={step.label}
                  big={`${step.count} orang`}
                  sub={
                    `Total potensi nilai ${rp(step.value)}` +
                    (step.breakdown ? ` · ${step.breakdown.map((b) => `${b.label}: ${b.count} orang ${rp(b.value)}`).join(" · ")}` : "")
                  }
                />
              </div>
            ))}
          </div>
          <p className="border-t border-slate-100 px-5 py-3 text-xs leading-relaxed text-slate-500">
            Langkah “Datang” (kunjungan ke toko/website tanpa bertanya) tidak tercatat — dibahas nanti di Marketing. Warm = tahap Prospek,
            Hot = Penawaran + Negosiasi. Nilai di corong ini adalah potensi (nilai lead); uang masuk baru tercatat saat faktur terbit
            (atau struk POS) — barang terkirim yang belum difakturkan belum dihitung sebagai penjualan.
          </p>
        </Card>

        <Card>
          <CardHeader title="Eksisting Customer" sub="Pelanggan lama — 3 strategi: Beli Lagi, Lebih Banyak, Referral." />
          <div className="divide-y divide-slate-100">
            <FunnelRow
              name="Pembeli — seumur hidup"
              big={`${d.eksisting.buyers} pelanggan`}
              sub={`Total pemasukan ${rp(d.eksisting.totalRevenue)} dari ${d.eksisting.totalOrders} transaksi (SO ${rp(d.eksisting.soRevenue)} · POS ${rp(d.eksisting.posRevenue)})`}
            />
            <FunnelRow
              name="Strategi 1 — Beli Lagi"
              big={d.eksisting.repeatRate === null ? "—" : `${d.eksisting.repeatRate}%`}
              sub={`${d.eksisting.repeatCustomers} dari ${d.eksisting.buyers} pelanggan sudah beli 2 kali atau lebih · omzet repeat ${rp(d.eksisting.repeatRevenue)}${d.eksisting.repeatRevenueShare === null ? "" : ` (${d.eksisting.repeatRevenueShare}% dari pemasukan)`}`}
            />
            <FunnelRow
              name="Strategi 2 — Lebih Banyak"
              big={d.eksisting.avgTransactionValue === null ? "—" : rp(d.eksisting.avgTransactionValue)}
              sub={`Rata-rata per transaksi · frekuensi ${d.eksisting.frequency === null ? "—" : `${d.eksisting.frequency}×`} per pelanggan · pemasukan ${d.eksisting.revenuePerCustomer === null ? "—" : rp(d.eksisting.revenuePerCustomer)} per pelanggan · ${d.eksisting.unitsPerTransaction === null ? "—" : `${d.eksisting.unitsPerTransaction} unit`} per transaksi`}
            />
            <FunnelRow
              name="Strategi 3 — Referral"
              big={`${d.referralLeads} lead`}
              sub={`Nilai ${rp(d.referralValue)} · ${d.referralShare === null ? "—" : `${d.referralShare}%`} dari semua lead`}
            />
            <FunnelRow
              name="Member — lapis pelanggan (bukan channel uang)"
              big={`${d.eksisting.memberBuyers} dari ${d.eksisting.buyers} pembeli adalah member`}
              sub={`Member terdaftar ${d.members.count} · ${d.members.totalPoints.toLocaleString("id-ID")} poin beredar · tier ${Object.entries(d.members.byTier).map(([tier, n]) => `${tier} ${n}`).join(" · ") || "—"}`}
            />
            <FunnelRow
              name="POS — Pelanggan Retail"
              big={rp(d.eksisting.retail.revenue)}
              sub={`${d.eksisting.retail.count} struk · bukan pelanggan, tidak dihitung sebagai orang`}
              muted
            />
          </div>
          <p className="border-t border-slate-100 px-5 py-3 text-xs leading-relaxed text-slate-500">
            New vs Eksisting ditentukan dari ID pelanggan seumur hidup: transaksi pertama seorang pelanggan = New, setelah itu Eksisting selamanya.
            Pemasukan seumur hidup bersih setelah retur selesai. “Siapa yang mereferensikan” belum tercatat — yang tercatat baru sumbernya (Referral).
          </p>
        </Card>
      </div>

      {/* ── Angka pendukung per jurus (BRM 2.0) ───────────────────────── */}
      <h2 className="mt-6 mb-3 text-base font-bold tracking-tight text-slate-900">Angka pendukung per jurus (BRM 2.0)</h2>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <Card>
          <CardHeader title="Jurus 1 · Distribution" sub="Produk mudah ditemukan & dibeli — di mana pelanggan menemukan kita?" />
          <div className="px-5 py-4">
            <p className="text-[clamp(1rem,5vw,1.875rem)] leading-tight font-bold break-words tracking-tight text-slate-900">{leads.length} lead</p>
            <p className="mt-0.5 text-xs text-slate-500">dari {d.perSource.filter((s) => s.leads > 0).length} kanal · {d.eksisting.totalOrders} order · {rp(d.eksisting.totalRevenue)}</p>
            <ul className="mt-3 space-y-1.5 text-sm">
              {d.perSource.map((s) => (
                <li key={s.source} className="flex items-center justify-between gap-2">
                  <span className="text-slate-700">{s.source}</span>
                  <span className="text-xs text-slate-500">
                    {s.leads} lead · {s.orders} order · {rp(s.orderValue)}
                    {s.orderShare !== null ? ` (${s.orderShare}%)` : ""}
                  </span>
                </li>
              ))}
            </ul>
            <Link href="/marketing/leads" className="mt-4 inline-block text-sm font-semibold text-blue-800 hover:underline">
              Lihat Lead &amp; Pipeline →
            </Link>
          </div>
        </Card>

        <Card>
          <CardHeader title="Jurus 2 · Brand Activation" sub="Brand dikenal, dipercaya, dan diingat." />
          <div className="px-5 py-4">
            <p className="text-[clamp(1rem,5vw,1.875rem)] leading-tight font-bold break-words tracking-tight text-slate-900">
              {d.activeCampaigns} campaign aktif
            </p>
            <p className="mt-0.5 text-xs text-slate-500">{campaigns.length} campaign tercatat</p>
            <ul className="mt-3 space-y-1.5 text-sm">
              {d.campaigns.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-2">
                  <span className="text-slate-700">
                    {c.name} <span className="text-xs text-slate-500">({c.channel})</span>
                  </span>
                  <span className="flex items-center gap-2">
                    <span className="text-xs text-slate-500">{c.leads} lead</span>
                    <Badge tone={c.status === "Aktif" ? "emerald" : "stone"}>{c.status}</Badge>
                  </span>
                </li>
              ))}
              {d.campaigns.length === 0 && <li className="text-sm text-slate-500">Belum ada campaign.</li>}
            </ul>
            <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-800">
              Jangkauan &amp; interaksi: Belum ada data — belum tercatat di aplikasi (angkanya ada di platform iklan).
            </p>
            <Link href="/marketing/campaigns" className="mt-4 inline-block text-sm font-semibold text-blue-800 hover:underline">
              Lihat Campaign &amp; Promosi →
            </Link>
          </div>
        </Card>

        <Card>
          <CardHeader title="Jurus 3 · Marketing Communication" sub="Pesan yang tepat ke orang yang tepat — berapa biaya per lead?" />
          <div className="px-5 py-4">
            <p className="text-[clamp(1rem,5vw,1.875rem)] leading-tight font-bold break-words tracking-tight text-slate-900">{rp(d.totalCampaignBudget)}</p>
            <p className="mt-0.5 text-xs text-slate-500">total budget {d.campaigns.length} campaign</p>
            <ul className="mt-3 space-y-1.5 text-sm">
              {d.campaigns.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-2">
                  <span className="text-slate-700">{c.name}</span>
                  <span className="text-xs text-slate-500">
                    {c.leads} lead · {c.costPerLead === null ? "biaya per lead belum bisa dihitung" : `${rp(c.costPerLead)} / lead`}
                  </span>
                </li>
              ))}
              {d.campaigns.length === 0 && <li className="text-sm text-slate-500">Belum ada campaign.</li>}
            </ul>
            <Link href="/marketing/campaigns" className="mt-4 inline-block text-sm font-semibold text-blue-800 hover:underline">
              Lihat Campaign &amp; Promosi →
            </Link>
          </div>
        </Card>

        <Card>
          <CardHeader title="Jurus 4 · Sales Optimization" sub="Tim sales terlatih, proses efektif — di tahap mana deal macet?" />
          <div className="px-5 py-4">
            <p className="text-[clamp(1rem,5vw,1.875rem)] leading-tight font-bold break-words tracking-tight text-slate-900">{rp(summary.pipelineValue)}</p>
            <p className="mt-0.5 text-xs text-slate-500">nilai pipeline · {summary.activeCount} lead aktif</p>
            <ul className="mt-3 space-y-1.5 text-sm">
              <li className="flex items-center justify-between gap-2">
                <span className="text-slate-700">Tingkat menang</span>
                <span className="text-xs text-slate-500">{summary.winRate === null ? "— (belum ada menang/kalah)" : `${summary.winRate}%`}</span>
              </li>
              <li className="flex items-center justify-between gap-2">
                <span className="text-slate-700">Nilai sudah menang</span>
                <span className="text-xs text-slate-500">{rp(summary.wonValue)} · {summary.wonCount} lead</span>
              </li>
              <li className="flex items-center justify-between gap-2">
                <span className="text-slate-700">Penjualan vs target {periodLabel(period)}</span>
                <span className="text-xs text-slate-500">
                  {d.monthTarget > 0 ? `${rp(d.monthActual)} dari ${rp(d.monthTarget)} (${d.monthPct}%)` : "Belum ada target bulan ini"}
                </span>
              </li>
            </ul>
            <Link href="/marketing/leads?view=pipeline" className="mt-4 inline-block text-sm font-semibold text-blue-800 hover:underline">
              Lihat Pipeline →
            </Link>
          </div>
        </Card>

        <Card>
          <CardHeader title="Jurus 5 · Retention" sub="Pelanggan puas, repeat order jadi kebiasaan." />
          <div className="px-5 py-4">
            <p className="text-[clamp(1rem,5vw,1.875rem)] leading-tight font-bold break-words tracking-tight text-slate-900">
              {d.eksisting.repeatRate === null ? "—" : `${d.eksisting.repeatRate}% pelanggan repeat`}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              {d.eksisting.repeatCustomers} dari {d.eksisting.buyers} pelanggan sudah beli 2 kali atau lebih
            </p>
            <ul className="mt-3 space-y-1.5 text-sm">
              <li className="flex items-center justify-between gap-2">
                <span className="text-slate-700">Member terdaftar</span>
                <span className="text-xs text-slate-500">{d.members.count} member</span>
              </li>
              <li className="flex items-center justify-between gap-2">
                <span className="text-slate-700">Total poin beredar</span>
                <span className="text-xs text-slate-500">{d.members.totalPoints.toLocaleString("id-ID")} poin</span>
              </li>
              <li className="flex items-center justify-between gap-2">
                <span className="text-slate-700">Tier member</span>
                <span className="text-xs text-slate-500">
                  {Object.entries(d.members.byTier).map(([tier, n]) => `${tier} ${n}`).join(" · ") || "—"}
                </span>
              </li>
            </ul>
            <Link href="/marketing/customers" className="mt-4 inline-block text-sm font-semibold text-blue-800 hover:underline">
              Lihat Customer &amp; After-Sales →
            </Link>
          </div>
        </Card>

        <Card>
          <CardHeader title="Jurus 6 · Increase Transaction" sub="Nilai transaksi naik, frekuensi transaksi naik." />
          <div className="px-5 py-4">
            <p className="text-[clamp(1rem,5vw,1.875rem)] leading-tight font-bold break-words tracking-tight text-slate-900">
              {d.eksisting.avgTransactionValue === null ? "—" : rp(d.eksisting.avgTransactionValue)}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">rata-rata nilai per transaksi</p>
            <ul className="mt-3 space-y-1.5 text-sm">
              <li className="flex items-center justify-between gap-2">
                <span className="text-slate-700">Frekuensi beli</span>
                <span className="text-xs text-slate-500">{d.eksisting.frequency === null ? "—" : `${d.eksisting.frequency}×`} per pelanggan</span>
              </li>
              <li className="flex items-center justify-between gap-2">
                <span className="text-slate-700">Pemasukan per pelanggan</span>
                <span className="text-xs text-slate-500">{d.eksisting.revenuePerCustomer === null ? "—" : rp(d.eksisting.revenuePerCustomer)}</span>
              </li>
              <li className="flex items-center justify-between gap-2">
                <span className="text-slate-700">Unit per transaksi</span>
                <span className="text-xs text-slate-500">{d.eksisting.unitsPerTransaction === null ? "—" : `${d.eksisting.unitsPerTransaction} unit`}</span>
              </li>
              <li className="flex items-center justify-between gap-2">
                <span className="text-slate-700">Voucher aktif</span>
                <span className="text-xs text-slate-500">{d.activeVouchers} voucher</span>
              </li>
            </ul>
            <Link href="/marketing/sales-orders" className="mt-4 inline-block text-sm font-semibold text-blue-800 hover:underline">
              Lihat Sales Order →
            </Link>
          </div>
        </Card>

        <Card>
          <CardHeader title="Jurus 7 · Recommendation" sub="Pelanggan merekomendasikan ke orang lain." />
          <div className="px-5 py-4">
            <p className="text-[clamp(1rem,5vw,1.875rem)] leading-tight font-bold break-words tracking-tight text-slate-900">{d.referralLeads} lead referral</p>
            <p className="mt-0.5 text-xs text-slate-500">
              Nilai {rp(d.referralValue)} · {d.referralShare === null ? "—" : `${d.referralShare}%`} dari semua lead
            </p>
            <p className="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-xs leading-relaxed text-slate-600">
              Data lama memakai sumber “Referensi” — dihitung sebagai referral. Siapa yang mereferensikan belum tercatat.
            </p>
            <Link href="/marketing/leads" className="mt-4 inline-block text-sm font-semibold text-blue-800 hover:underline">
              Lihat Lead &amp; Pipeline →
            </Link>
          </div>
        </Card>
      </div>

      <p className="mt-6 text-xs leading-relaxed text-slate-500">
        Cara membaca: realisasi dihitung dari tanggal faktur terbit (Sales Order yang sudah difakturkan, nilai = jumlah faktur) dan tanggal
        struk POS, dikurangi retur penjualan yang selesai pada bulan retur itu terjadi. Barang terkirim yang belum difakturkan belum dihitung;
        tanggal kirim rencana di SO tidak dipakai. SO yang dibuat dari POS dihitung sekali lewat POS. New vs Eksisting dari ID pelanggan seumur
        hidup — transaksi pertama = New, setelah itu Eksisting selamanya. Hutang target adalah kekurangan kumulatif tahun berjalan s.d. bulan
        lalu; target bulanan tetap dan hutang reset tiap Januari. “Belum ada data” berarti datanya memang belum tercatat — bukan nol.
      </p>
    </div>
  );
}
