import { connection } from "next/server";
import Link from "next/link";
import { loadLeads, loadCustomers, loadSalesOrders, loadQuotations, loadCampaigns, loadTargets, rp } from "@/lib/data";
import { getMemberData } from "@/app/actions-member";
import { computeTujuhJurus } from "@/lib/tujuh-jurus";
import { Card, CardHeader, PageHeader, Stat, Badge } from "@/components/ui";

const STAGE_LABEL: Record<string, string> = {
  baru: "Baru",
  kualifikasi: "Kualifikasi",
  penawaran: "Penawaran",
  negosiasi: "Negosiasi",
  menang: "Membeli (Menang)",
};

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

export default async function TujuhJurusPage() {
  await connection();
  const [leads, customers, salesOrders, quotations, campaigns, targets, memberData] = await Promise.all([
    loadLeads(),
    loadCustomers(),
    loadSalesOrders(),
    loadQuotations(),
    loadCampaigns(),
    loadTargets(),
    getMemberData(),
  ]);
  const d = computeTujuhJurus({
    leads,
    customers,
    salesOrders,
    quotations,
    campaigns,
    targets,
    members: memberData.members,
    vouchers: memberData.vouchers,
  });
  const { summary } = d.pipeline;

  return (
    <div>
      <PageHeader
        title="7 Jurus Banjir Order"
        sub="Corong ganda ala BRM 2.0: Jurus 1–4 mendatangkan pelanggan baru, Jurus 5–7 memaksimalkan pelanggan lama. Semua angka dihitung dari data yang sudah ada di aplikasi — yang belum ada datanya ditulis terus terang “Belum ada data”, bukan angka karangan."
      />

      {/* ── Realita vs Target bulan berjalan ─────────────────────────── */}
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <Stat label={`Omzet ${periodLabel(d.period)}`} value={rp(d.monthActual)} sub="Sales Order menurut tanggal kirim" variant="blue" />
        <Stat
          label={`Target ${periodLabel(d.period)}`}
          value={d.monthTarget > 0 ? rp(d.monthTarget) : "Belum ada target"}
          sub={d.monthTarget > 0 ? "Target penjualan bulan ini" : "Belum ada target penjualan bulan ini"}
        />
        <Stat
          label="Pencapaian"
          value={d.monthPct === null ? "—" : `${d.monthPct}%`}
          sub={d.monthPct === null ? "Belum bisa dihitung tanpa target" : `Realisasi ${rp(d.monthActual)} dari target ${rp(d.monthTarget)}`}
          variant="green"
        />
      </div>

      {/* ── Double Funnel ───────────────────────────────────────────── */}
      <div className="grid gap-4 lg:grid-cols-2">
        {/* Corong atas — akuisisi */}
        <Card>
          <CardHeader title="Corong atas — Pelanggan baru (Jurus 1–4)" sub="Dari orang yang tahu sampai yang membeli pertama kali." />
          <div className="divide-y divide-slate-100">
            <FunnelRow
              name="Tahu — melihat iklan / konten"
              big="Belum ada data"
              sub="Angka jangkauan iklan adanya di platform iklan (Meta, TikTok, Google), belum tercatat di aplikasi."
              muted
            />
            <FunnelRow
              name="Tertarik — klik / bertanya"
              big="Belum ada data"
              sub="Klik dari iklan tidak tercatat; yang tercatat hanya orang yang sudah menghubungi (lead Baru di bawah)."
              muted
            />
            {d.akuisisi.map((step, i) => (
              <div key={step.stage}>
                {i > 0 && (
                  <div className="bg-blue-50/60 px-5 py-1.5 text-center text-xs font-semibold text-blue-900">
                    ↓ {step.conversionFromPrev === null ? "—" : `${step.conversionFromPrev}% lolos`} · {step.conversionNote}
                  </div>
                )}
                <FunnelRow name={STAGE_LABEL[step.stage]} big={`${step.count} orang`} sub={`Total nilai ${rp(step.value)}`} />
              </div>
            ))}
          </div>
          <p className="border-t border-slate-100 px-5 py-3 text-xs leading-relaxed text-slate-500">
            Langkah “Datang” (kunjungan ke toko/website tanpa bertanya) tidak tercatat — yang tercatat hanya yang sudah menghubungi dan jadi lead.
          </p>
        </Card>

        {/* Corong bawah — retensi */}
        <Card>
          <CardHeader title="Corong bawah — Pelanggan lama (Jurus 5–7)" sub="Dari pembeli pertama sampai yang merekomendasikan." />
          <div className="divide-y divide-slate-100">
            <FunnelRow
              name="Membeli — pembelian pertama"
              big={`${d.retensi.buyers} pelanggan`}
              sub={`Total pemasukan ${rp(d.retensi.totalRevenue)} dari ${d.retensi.totalOrders} Sales Order`}
            />
            <FunnelRow
              name="Kembali — beli berulang"
              big={d.retensi.repeatRate === null ? "—" : `${d.retensi.repeatRate}%`}
              sub={`${d.retensi.repeatCustomers} dari ${d.retensi.buyers} pelanggan sudah beli 2 kali atau lebih`}
            />
            <FunnelRow
              name="Beli Lebih Banyak — nilai & frekuensi naik"
              big={d.retensi.avgTransactionValue === null ? "—" : rp(d.retensi.avgTransactionValue)}
              sub={`Rata-rata per transaksi · frekuensi ${d.retensi.frequency === null ? "—" : `${d.retensi.frequency}×`} per pelanggan · pemasukan ${d.retensi.revenuePerCustomer === null ? "—" : rp(d.retensi.revenuePerCustomer)} per pelanggan · ${d.retensi.repeatRevenueShare === null ? "—" : `${d.retensi.repeatRevenueShare}%`} pemasukan dari pelanggan repeat`}
            />
            <FunnelRow
              name="Merekomendasikan — lead dari referral"
              big={`${d.referralLeads} lead`}
              sub={`Nilai ${rp(d.referralValue)} · ${d.referralShare === null ? "—" : `${d.referralShare}%`} dari semua lead`}
            />
          </div>
          <p className="border-t border-slate-100 px-5 py-3 text-xs leading-relaxed text-slate-500">
            “Siapa yang mereferensikan” belum tercatat — yang tercatat baru sumbernya (Referral). Program referral (kode + reward) belum ada.
          </p>
        </Card>
      </div>

      {/* ── Tujuh kartu jurus ───────────────────────────────────────── */}
      <h2 className="mt-6 mb-3 text-base font-bold tracking-tight text-slate-900">Tujuh Jurus — angka masing-masing</h2>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {/* Jurus 1 — Distribution */}
        <Card>
          <CardHeader title="Jurus 1 · Distribution" sub="Produk mudah ditemukan & dibeli — di mana pelanggan menemukan kita?" />
          <div className="px-5 py-4">
            <p className="text-[clamp(1rem,5vw,1.875rem)] leading-tight font-bold break-words tracking-tight text-slate-900">{leads.length} lead</p>
            <p className="mt-0.5 text-xs text-slate-500">dari {d.perSource.filter((s) => s.leads > 0).length} kanal · {d.retensi.totalOrders} order · {rp(d.retensi.totalRevenue)}</p>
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
              {d.retensi.repeatRate === null ? "—" : `${d.retensi.repeatRate}% pelanggan repeat`}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              {d.retensi.repeatCustomers} dari {d.retensi.buyers} pelanggan sudah beli 2 kali atau lebih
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
              {d.retensi.avgTransactionValue === null ? "—" : rp(d.retensi.avgTransactionValue)}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">rata-rata nilai per transaksi</p>
            <ul className="mt-3 space-y-1.5 text-sm">
              <li className="flex items-center justify-between gap-2">
                <span className="text-slate-700">Frekuensi beli</span>
                <span className="text-xs text-slate-500">{d.retensi.frequency === null ? "—" : `${d.retensi.frequency}×`} per pelanggan</span>
              </li>
              <li className="flex items-center justify-between gap-2">
                <span className="text-slate-700">Pemasukan per pelanggan</span>
                <span className="text-xs text-slate-500">{d.retensi.revenuePerCustomer === null ? "—" : rp(d.retensi.revenuePerCustomer)}</span>
              </li>
              <li className="flex items-center justify-between gap-2">
                <span className="text-slate-700">Unit per transaksi</span>
                <span className="text-xs text-slate-500">{d.retensi.unitsPerTransaction === null ? "—" : `${d.retensi.unitsPerTransaction} unit`}</span>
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
        Cara membaca: omzet dihitung dari Sales Order menurut tanggal kirim (sama seperti halaman Target &amp; Laporan Penjualan), jadi angka di sini cocok
        dengan angka di sana. “Belum ada data” berarti datanya memang belum tercatat di aplikasi — bukan nol. Langkah Tahu/Tertarik baru terisi bila hasil
        campaign (jangkauan, klik, biaya) dicatat atau disambungkan lewat API.
      </p>
    </div>
  );
}
