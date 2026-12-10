import { connection } from "next/server";
import Link from "next/link";
import { loadLeads, loadCustomers, loadSalesOrders, loadPosSales, loadQuotations, loadCampaigns, loadTargets, loadDeliveries, loadReceivables, rp } from "@/lib/data";
import { getMemberData } from "@/app/actions-member";
import { computeTujuhJurus } from "@/lib/tujuh-jurus";
import { Card, CardHeader, PageHeader, Stat, Badge } from "@/components/ui";

const MONTHS_ID = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];

function periodLabel(period: string): string {
  const [y, m] = period.split("-");
  const idx = Number(m) - 1;
  return MONTHS_ID[idx] ? `${MONTHS_ID[idx]} ${y}` : period;
}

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

export default async function DistribusiTargetPage() {
  await connection();
  const [leads, customers, salesOrders, posSales, quotations, campaigns, targets, memberData, deliveries, receivables] = await Promise.all([
    loadLeads(),
    loadCustomers(),
    loadSalesOrders(),
    loadPosSales(),
    loadQuotations(),
    loadCampaigns(),
    loadTargets(),
    getMemberData(),
    loadDeliveries(),
    loadReceivables(),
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
    deliveries,
    receivables,
  });
  const { summary } = d.pipeline;

  return (
    <div>
      <PageHeader
        title="Distribusi Target Omzet"
        sub="Distribusi target omzet dari pelanggan baru (New Customer) dan pelanggan lama (Eksisting Customer) — kerangka 7 Jurus Banjir Order (BRM 2.0). Semua angka dihitung dari data yang sudah ada di aplikasi — yang belum ada datanya ditulis terus terang “Belum ada data”, bukan angka karangan."
      />

      {/* ── Realita vs Target bulan berjalan (dipecah New / Eksisting) ─── */}
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label={`Omzet ${periodLabel(d.period)}`}
          value={rp(d.monthActual)}
          sub={`Sales Order + POS · New ${rp(d.monthNewActual)} · Eksisting ${rp(d.monthExistingActual)}${d.monthRetailActual > 0 ? ` · POS Retail ${rp(d.monthRetailActual)}` : ""}`}
          variant="blue"
        />
        <Stat
          label="Target New"
          value={d.splitFilled ? rp(d.targetNew) : "Belum dipecah"}
          sub={
            d.splitFilled
              ? `Realisasi ${rp(d.monthNewActual)}${d.monthNewPct === null ? "" : ` (${d.monthNewPct}%)`}`
              : "Isi pembagiannya di Target & Laporan Penjualan"
          }
        />
        <Stat
          label="Target Eksisting"
          value={d.splitFilled ? rp(d.targetExisting) : "Belum dipecah"}
          sub={
            d.splitFilled
              ? `Realisasi ${rp(d.monthExistingActual)}${d.monthExistingPct === null ? "" : ` (${d.monthExistingPct}%)`}`
              : "Isi pembagiannya di Target & Laporan Penjualan"
          }
        />
        <Stat
          label="Pencapaian total"
          value={d.monthPct === null ? "—" : `${d.monthPct}%`}
          sub={d.monthPct === null ? "Belum bisa dihitung tanpa target" : `Realisasi ${rp(d.monthActual)} dari target ${rp(d.monthTarget)}`}
          variant="green"
        />
      </div>

      {/* ── Double Funnel: New Customer / Eksisting Customer ──────────── */}
      <div className="grid gap-4 lg:grid-cols-2">
        {/* Corong atas — New Customer, ala pipeline */}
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
            Langkah “Datang” (kunjungan ke toko/website tanpa bertanya) tidak tercatat — dibahas nanti di Marketing. Warm = tahap Kualifikasi,
            Hot = Penawaran + Negosiasi. Nilai di corong ini adalah potensi (nilai lead); uang masuk baru tercatat saat barang sudah dikirim
            dan/atau faktur sudah terbit — pesanan yang masih “baru” belum dihitung sebagai penjualan.
          </p>
        </Card>

        {/* Corong bawah — Eksisting Customer, per 3 strategi */}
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
              sub={`Member terdaftar ${d.members.count} · ${d.members.totalPoints.toLocaleString("id-ID")} poin beredar · tier ${Object.entries(d.members.byTier).map(([t, n]) => `${t} ${n}`).join(" · ") || "—"}`}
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
            Periode bulan hanya jendela laporan target bulanan. “Siapa yang mereferensikan” belum tercatat — yang tercatat baru sumbernya (Referral).
          </p>
        </Card>
      </div>

      {/* ── Angka pendukung per jurus (BRM 2.0) ───────────────────────── */}
      <h2 className="mt-6 mb-3 text-base font-bold tracking-tight text-slate-900">Angka pendukung per jurus (BRM 2.0)</h2>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {/* Jurus 1 — Distribution */}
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

        {/* Jurus 2 — Brand Activation */}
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

        {/* Jurus 3 — Marketing Communication */}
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

        {/* Jurus 4 — Sales Optimization */}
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
                <span className="text-slate-700">Penjualan vs target bulan ini</span>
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

        {/* Jurus 5 — Retention */}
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
                  {Object.entries(d.members.byTier).map(([t, n]) => `${t} ${n}`).join(" · ") || "—"}
                </span>
              </li>
            </ul>
            <Link href="/marketing/customers" className="mt-4 inline-block text-sm font-semibold text-blue-800 hover:underline">
              Lihat Customer &amp; After-Sales →
            </Link>
          </div>
        </Card>

        {/* Jurus 6 — Increase Transaction */}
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

        {/* Jurus 7 — Recommendation */}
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
        Cara membaca: omzet dihitung dari penjualan yang sudah nyata — Sales Order yang sudah terkirim (ada surat jalan dengan tanggal kirim
        nyata) dan/atau sudah tertagih (ada faktur), ditambah penjualan POS (menurut tanggal dibuat); tanggal kirim yang direncanakan di SO
        tidak dipakai, dan SO yang belum dikirim maupun belum difakturkan tidak dihitung. SO yang dibuat dari POS dihitung sekali lewat POS,
        bukan dua kali. New vs Eksisting ditentukan dari ID pelanggan seumur hidup — transaksi pertama = New, setelah itu Eksisting selamanya.
        “Belum ada data” berarti datanya memang belum tercatat di aplikasi — bukan nol. Langkah Tahu/Tertarik/Datang dibahas nanti di Marketing.
      </p>
    </div>
  );
}
