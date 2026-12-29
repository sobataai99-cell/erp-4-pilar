import { connection } from "next/server";
import Link from "next/link";
import {
  loadLeads,
  loadSalesOrders,
  loadStock,
  loadReceivables,
  loadPayables,
  loadCashAccounts,
  loadLeave,
  loadAttendance,
  loadWorkOrders,
  loadJournals,
  loadDeliveries,
  loadCustomers,
  profitLoss,
  rp,
} from "@/lib/data";
import { INTEGRATION_FLOWS, PILLARS } from "@/lib/catalog";
import { PILLAR_ROUTES, PILLAR_STYLE } from "@/lib/menu";
import { loadPeriodClosings, periodLabel, addMonths } from "@/lib/periods";
import { dateInJakarta } from "@/lib/data";
import { hasDb } from "@/db";
import { Card, CardHeader, PageHeader, Stat, StatusBadge, NoDbNote } from "@/components/ui";

export default async function DashboardPage() {
  await connection();
  const [leads, sos, stock, ar, ap, cash, leave, attendance, wos, journals, deliveries, closings, customers] = await Promise.all([
    loadLeads(),
    loadSalesOrders(),
    loadStock(),
    loadReceivables(),
    loadPayables(),
    loadCashAccounts(),
    loadLeave(),
    loadAttendance(),
    loadWorkOrders(),
    loadJournals(),
    loadDeliveries(),
    loadPeriodClosings(),
    loadCustomers(),
  ]);
  const prevPeriod = addMonths(dateInJakarta(new Date()).slice(0, 7), -1);
  const prevNotClosed = closings.find((c) => c.period === prevPeriod)?.status !== "terkunci";
  const pl = profitLoss(journals);

  const omzet = sos.filter((so) => so.status !== "dibatalkan").reduce((s, so) => s + so.total, 0);
  const kas = cash.reduce((s, c) => s + c.balance, 0);
  const piutang = ar.filter((r) => r.status === "belum_lunas").reduce((s, r) => s + Math.max(0, r.amount - r.paid - (r.returnedAmount ?? 0)), 0);
  const hutang = ap.filter((p) => p.status === "belum_lunas").reduce((s, p) => s + Math.max(0, p.amount - p.paid - (p.returnedAmount ?? 0)), 0);
  const stokKritis = stock.filter((s) => s.qty <= s.minStock);
  const soBelum = sos.filter((so) => so.status === "baru" || so.status === "diproses" || so.status === "dikirim");
  const cutiMenunggu = leave.filter((l) => l.status === "menunggu");
  const latestDate = attendance.map((a) => a.date).sort().at(-1) ?? "";
  const hadirHariIni = attendance.filter((a) => a.date === latestDate);
  const woBerjalan = wos.filter((w) => w.status === "berjalan" || w.status === "baru");

  // Alur contoh Ibu Sari — dibaca dari data nyata, bukan teks statis.
  const sariLead = leads.find((l) => l.id === "LD-001");
  const sariSo = sos.find((s) => s.id === "SO-001");
  const sariWo = wos.find((w) => w.id === "WO-001");
  const sariDo = deliveries.find((d) => d.id === "DO-001");
  const sariInv = ar.find((r) => r.id === "INV-001");
  const alurSari: { label: string; done: boolean; note: string; href: string }[] = [
    { label: "Lead masuk (WhatsApp)", done: !!sariLead, note: sariLead ? `${sariLead.name} — ${rp(sariLead.value)}` : "Belum ada", href: "/marketing/leads" },
    { label: "Quotation disetujui", done: true, note: "Q-001 — 20 meja", href: "/marketing/quotations" },
    { label: "Sales Order terbit", done: !!sariSo, note: sariSo ? `${sariSo.id} — ${rp(sariSo.total)}` : "Belum ada", href: "/marketing/sales-orders" },
    { label: "Work Order selesai", done: sariWo?.status === "selesai", note: sariWo ? `${sariWo.qtyDone}/${sariWo.qtyTarget} meja` : "Belum ada", href: "/produksi/work-orders" },
    { label: "QC: 19 lolos, 1 rework", done: true, note: "1 meja kaki kurang rapat", href: "/produksi/qc" },
    { label: "Delivery diterima", done: sariDo?.status === "diterima", note: sariDo ? "DO-001 — 19 meja" : "Belum ada", href: "/produksi/deliveries" },
    { label: "Faktur & pembayaran lunas", done: sariInv?.status === "lunas", note: sariInv ? `${rp(sariInv.amount)} — lunas` : "Belum lunas", href: "/finansial/receivables" },
  ];


  // Dashboard Customer Journey: dua kolom New Customer biru /
  // Eksisting Customer hijau (arah desain contoh Amir 2026-12-17).
  const verifiedLeads = leads.filter((l) => l.verificationStatus !== "perlu_verifikasi");
  const journeyOf = (category: string) => {
    const mine = verifiedLeads.filter((l) => (category === "eksisting" ? l.category === "eksisting" : l.category !== "eksisting"));
    return [
      { label: "Tertarik", icon: "◎", value: mine.filter((l) => l.stage === "baru").length },
      { label: "Prospek", icon: "◉", value: mine.filter((l) => l.stage === "kualifikasi").length },
      { label: "Penawaran & Negosiasi", icon: "⬢", value: mine.filter((l) => l.stage === "penawaran" || l.stage === "negosiasi").length },
      { label: "Menang", icon: "★", value: mine.filter((l) => l.stage === "menang").length },
    ];
  };
  const journeyColumns = [
    { title: "New Customer", head: "bg-gradient-to-r from-[#2563eb] to-[#1e3a8a]", card: "bg-gradient-to-br from-[#3b82f6] to-[#1d4ed8]", rows: journeyOf("new"), foot: `${verifiedLeads.filter((l) => l.category !== "eksisting").length} lead New tercatat` },
    { title: "Eksisting Customer", head: "bg-gradient-to-r from-[#16a34a] to-[#14532d]", card: "bg-gradient-to-br from-[#22c55e] to-[#15803d]", rows: journeyOf("eksisting"), foot: `${verifiedLeads.filter((l) => l.category === "eksisting").length} lead Eksisting · ${customers.filter((c) => c.id !== "CUST-RETAIL").length} pelanggan` },
  ];

  return (
    <div>
      <PageHeader
        title="Dashboard"
        sub="Ringkasan keadaan perusahaan hari ini. Setiap angka dihitung dari data transaksi — klik angkanya untuk melihat rinciannya."
      />
      {!hasDb && <NoDbNote />}
      {prevNotClosed && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3">
          <p className="text-sm font-semibold text-amber-900">
            {periodLabel(prevPeriod)} belum ditutup — angka bulan lalu masih bisa berubah bila ada input terlambat.
          </p>
          <Link href="/finansial/tutup-buku" className="text-sm font-bold text-amber-900 underline">
            Tutup buku →
          </Link>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Total penjualan (SO)" value={rp(omzet)} sub={`${sos.length} sales order`} variant="blue" />
        <Stat label="Kas & bank" value={rp(kas)} sub={`${cash.length} rekening`} variant="green" />
        <Stat label="Laba bersih" value={rp(pl.labaBersih)} sub={`Pendapatan ${rp(pl.pendapatan)} − HPP & beban`} variant="purple" />
        <Stat label="Piutang belum lunas" value={rp(piutang)} sub={`Hutang ke supplier ${rp(hutang)}`} variant="orange" />
      </div>


      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        {journeyColumns.map((col) => (
          <section key={col.title} className="overflow-hidden rounded-xl border border-slate-300 bg-white shadow-[0_2px_8px_rgba(15,23,42,0.12)]">
            <div className={`px-4 py-2.5 text-white ${col.head}`}>
              <h2 className="text-sm font-bold tracking-tight">{col.title}</h2>
              <p className="text-xs text-white/85">{col.foot}</p>
            </div>
            <div className="grid grid-cols-2 gap-2 p-3">
              {col.rows.map((r) => (
                <Link key={r.label} href="/marketing/leads" className={`flex items-center justify-between gap-2 rounded-xl p-4 sm:p-5 text-white shadow-[0_4px_14px_rgba(15,23,42,0.25)] ${col.card}`}>
                  <span>
                    <span aria-hidden="true" className="block text-base leading-none">{r.icon}</span>
                    <span className="mt-1 block text-[11px] font-semibold tracking-wide text-white/85 uppercase">{r.label}</span>
                  </span>
                  <span className="text-[clamp(1rem,5vw,1.875rem)] leading-tight font-bold break-words">{r.value}</span>
                </Link>
              ))}
            </div>
          </section>
        ))}
      </div>

      <div className="mt-3 grid gap-3 lg:grid-cols-3">
        {/* Alur Ibu Sari */}
        <Card className="lg:col-span-2">
          <CardHeader title="Alur contoh: Ibu Sari — 20 meja" sub="Lead WhatsApp sampai uang masuk. Setiap langkah tersimpan di database dan bisa diklik." />
          <ol className="space-y-3 px-3 py-2.5">
            {alurSari.map((s, i) => (
              <li key={s.label} className="flex items-start gap-3">
                <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${s.done ? "bg-emerald-500 text-white" : "bg-slate-200 text-slate-500"}`}>
                  {s.done ? "✓" : i + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <Link href={s.href} className="text-sm font-semibold text-slate-900 hover:underline">
                    {s.label}
                  </Link>
                  <p className="text-xs text-slate-500">{s.note}</p>
                </div>
                {s.done ? <StatusBadge status="selesai" /> : <StatusBadge status="baru" />}
              </li>
            ))}
          </ol>
        </Card>

        {/* Perlu perhatian */}
        <Card>
          <CardHeader title="Perlu perhatian" sub="Yang menunggu keputusan hari ini." />
          <ul className="space-y-3 px-3 py-2.5 text-sm">
            <li className="flex items-center justify-between gap-2">
              <span className="text-slate-600">Pesanan belum selesai</span>
              <Link href="/marketing/sales-orders" className="font-bold text-blue-800 hover:underline">
                {soBelum.length} SO
              </Link>
            </li>
            <li className="flex items-center justify-between gap-2">
              <span className="text-slate-600">Stok di bawah minimum</span>
              <Link href="/produksi/stock" className="font-bold text-amber-700 hover:underline">
                {stokKritis.length} item
              </Link>
            </li>
            <li className="flex items-center justify-between gap-2">
              <span className="text-slate-600">Work order berjalan</span>
              <Link href="/produksi/work-orders" className="font-bold text-blue-800 hover:underline">
                {woBerjalan.length} WO
              </Link>
            </li>
            <li className="flex items-center justify-between gap-2">
              <span className="text-slate-600">Cuti menunggu approval</span>
              <Link href="/hr/attendance" className="font-bold text-blue-800 hover:underline">
                {cutiMenunggu.length} pengajuan
              </Link>
            </li>
            <li className="flex items-center justify-between gap-2">
              <span className="text-slate-600">Kehadiran {latestDate || "hari ini"}</span>
              <Link href="/hr/attendance" className="font-bold text-blue-800 hover:underline">
                {hadirHariIni.filter((a) => a.status === "hadir" || a.status === "terlambat").length}/{hadirHariIni.length} hadir
              </Link>
            </li>
            <li className="flex items-center justify-between gap-2">
              <span className="text-slate-600">Leads baru menunggu</span>
              <Link href="/marketing/leads" className="font-bold text-blue-800 hover:underline">
                {leads.filter((l) => l.stage === "baru").length} lead
              </Link>
            </li>
          </ul>
        </Card>
      </div>

      {/* Enam menu utama */}
      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {PILLARS.map((p) => (
          <Link key={p.id} href={PILLAR_ROUTES[p.id]} className="group rounded-xl border border-slate-200 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.08)] transition hover:border-blue-500">
            <div className={`h-1.5 w-10 rounded-full ${PILLAR_STYLE[p.id].bar}`} />
            <p className="mt-3 text-xs font-semibold tracking-wide text-slate-500 uppercase">
              Menu {p.no}
            </p>
            <p className="mt-0.5 text-base font-bold tracking-tight text-slate-900 group-hover:underline">{p.name}</p>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">{p.tagline}</p>
          </Link>
        ))}
      </div>

      {/* Alur integrasi */}
      <Card className="mt-3">
        <CardHeader title="4 alur integrasi antar-menu" sub="Satu transaksi dicatat satu kali di sumbernya, lalu mengalir otomatis ke menu lain." />
        <div className="grid gap-3 px-3 py-2.5 md:grid-cols-2">
          {INTEGRATION_FLOWS.map((f) => (
            <div key={f.title} className="rounded-xl bg-blue-100/70 p-4">
              <p className="text-sm font-bold text-slate-900">{f.title}</p>
              <ol className="mt-2 space-y-1">
                {f.steps.map((s, i) => (
                  <li key={s} className="flex gap-2 text-[13px] text-slate-600">
                    <span className="font-mono text-xs text-slate-400">{String(i + 1).padStart(2, "0")}</span>
                    <span>{s}</span>
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
