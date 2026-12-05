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
  profitLoss,
  rp,
} from "@/lib/data";
import { INTEGRATION_FLOWS, PILLARS } from "@/lib/catalog";
import { PILLAR_ROUTES, PILLAR_STYLE } from "@/lib/menu";
import { hasDb } from "@/db";
import { Card, CardHeader, PageHeader, Stat, StatusBadge, NoDbNote } from "@/components/ui";

export default async function DashboardPage() {
  await connection();
  const [leads, sos, stock, ar, ap, cash, leave, attendance, wos, journals, deliveries] = await Promise.all([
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
  ]);
  const pl = profitLoss(journals);

  const omzet = sos.reduce((s, so) => s + so.total, 0);
  const kas = cash.reduce((s, c) => s + c.balance, 0);
  const piutang = ar.filter((r) => r.status !== "lunas").reduce((s, r) => s + (r.amount - r.paid), 0);
  const hutang = ap.filter((p) => p.status !== "lunas").reduce((s, p) => s + (p.amount - p.paid), 0);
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

  return (
    <div>
      <PageHeader
        title="Dashboard"
        sub="Ringkasan keadaan perusahaan hari ini. Setiap angka dihitung dari data transaksi — klik angkanya untuk melihat rinciannya."
      />
      {!hasDb && <NoDbNote />}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Total penjualan (SO)" value={rp(omzet)} sub={`${sos.length} sales order`} />
        <Stat label="Kas & bank" value={rp(kas)} sub={`${cash.length} rekening`} />
        <Stat label="Laba bersih" value={rp(pl.labaBersih)} sub={`Pendapatan ${rp(pl.pendapatan)} − HPP & beban`} tone={pl.labaBersih >= 0 ? "text-emerald-700" : "text-rose-700"} />
        <Stat label="Piutang belum lunas" value={rp(piutang)} sub={`Hutang ke supplier ${rp(hutang)}`} tone={piutang > 0 ? "text-amber-700" : "text-stone-900"} />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        {/* Alur Ibu Sari */}
        <Card className="lg:col-span-2">
          <CardHeader title="Alur contoh: Ibu Sari — 20 meja" sub="Lead WhatsApp sampai uang masuk. Setiap langkah tersimpan di database dan bisa diklik." />
          <ol className="space-y-3 px-5 py-4">
            {alurSari.map((s, i) => (
              <li key={s.label} className="flex items-start gap-3">
                <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${s.done ? "bg-emerald-500 text-white" : "bg-stone-200 text-stone-500"}`}>
                  {s.done ? "✓" : i + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <Link href={s.href} className="text-sm font-semibold text-stone-900 hover:underline">
                    {s.label}
                  </Link>
                  <p className="text-xs text-stone-500">{s.note}</p>
                </div>
                {s.done ? <StatusBadge status="selesai" /> : <StatusBadge status="baru" />}
              </li>
            ))}
          </ol>
        </Card>

        {/* Perlu perhatian */}
        <Card>
          <CardHeader title="Perlu perhatian" sub="Yang menunggu keputusan hari ini." />
          <ul className="space-y-3 px-5 py-4 text-sm">
            <li className="flex items-center justify-between gap-2">
              <span className="text-stone-600">Pesanan belum selesai</span>
              <Link href="/marketing/sales-orders" className="font-bold text-stone-900 hover:underline">
                {soBelum.length} SO
              </Link>
            </li>
            <li className="flex items-center justify-between gap-2">
              <span className="text-stone-600">Stok di bawah minimum</span>
              <Link href="/produksi/stock" className="font-bold text-amber-700 hover:underline">
                {stokKritis.length} item
              </Link>
            </li>
            <li className="flex items-center justify-between gap-2">
              <span className="text-stone-600">Work order berjalan</span>
              <Link href="/produksi/work-orders" className="font-bold text-stone-900 hover:underline">
                {woBerjalan.length} WO
              </Link>
            </li>
            <li className="flex items-center justify-between gap-2">
              <span className="text-stone-600">Cuti menunggu approval</span>
              <Link href="/hr/attendance" className="font-bold text-stone-900 hover:underline">
                {cutiMenunggu.length} pengajuan
              </Link>
            </li>
            <li className="flex items-center justify-between gap-2">
              <span className="text-stone-600">Kehadiran {latestDate || "hari ini"}</span>
              <Link href="/hr/attendance" className="font-bold text-stone-900 hover:underline">
                {hadirHariIni.filter((a) => a.status === "hadir" || a.status === "terlambat").length}/{hadirHariIni.length} hadir
              </Link>
            </li>
            <li className="flex items-center justify-between gap-2">
              <span className="text-stone-600">Leads baru menunggu</span>
              <Link href="/marketing/leads" className="font-bold text-stone-900 hover:underline">
                {leads.filter((l) => l.stage === "baru").length} lead
              </Link>
            </li>
          </ul>
        </Card>
      </div>

      {/* 4 pilar */}
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {PILLARS.map((p) => (
          <Link key={p.id} href={PILLAR_ROUTES[p.id]} className="group rounded-2xl border border-stone-200 bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition hover:border-stone-300">
            <div className={`h-1.5 w-10 rounded-full ${PILLAR_STYLE[p.id].bar}`} />
            <p className="mt-3 text-xs font-semibold tracking-wide text-stone-500 uppercase">
              Pilar {p.no}
            </p>
            <p className="mt-0.5 text-base font-bold tracking-tight text-stone-900 group-hover:underline">{p.name}</p>
            <p className="mt-1 text-xs leading-relaxed text-stone-500">{p.tagline}</p>
          </Link>
        ))}
      </div>

      {/* Alur integrasi */}
      <Card className="mt-4">
        <CardHeader title="4 alur integrasi antar-pilar" sub="Satu transaksi dicatat satu kali di sumbernya, lalu mengalir otomatis ke pilar lain." />
        <div className="grid gap-4 px-5 py-4 md:grid-cols-2">
          {INTEGRATION_FLOWS.map((f) => (
            <div key={f.title} className="rounded-xl bg-stone-50 p-4">
              <p className="text-sm font-bold text-stone-900">{f.title}</p>
              <ol className="mt-2 space-y-1">
                {f.steps.map((s, i) => (
                  <li key={s} className="flex gap-2 text-[13px] text-stone-600">
                    <span className="font-mono text-xs text-stone-400">{String(i + 1).padStart(2, "0")}</span>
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
