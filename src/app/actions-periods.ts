"use server";

import { revalidatePath } from "next/cache";
import { currentActor, getSessionUser } from "@/lib/auth";
import { closePeriod, reopenPeriod, periodLabel, type PeriodActionResult } from "@/lib/periods";
import { loadTargets, loadSalesOrders, loadPosSales, loadReceivables, loadSalesReturns, loadLeads, loadCustomers, loadQuotations, loadCampaigns, rp, dateInJakarta } from "@/lib/data";
import { getMemberData } from "@/app/actions-member";
import { computeTujuhJurus } from "@/lib/tujuh-jurus";

// ── Server Actions Tutup Buku (cut-off manual per bulan) ────────────────
// Menutup: Owner / Finance & Akuntansi, dengan angka final bulan itu
// dicatat ke audit log. Membuka kembali: hanya Owner + wajib alasan.

function revalidateAll() {
  revalidatePath("/finansial/tutup-buku");
  revalidatePath("/sales/distribusi-target");
  revalidatePath("/finansial");
  revalidatePath("/");
}

/** Angka final satu bulan (target vs realisasi) untuk konfirmasi + audit. */
async function finalNote(period: string): Promise<string> {
  const [leads, customers, salesOrders, posSales, quotations, campaigns, targets, memberData, receivables, salesReturns] =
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
    today: dateInJakarta(new Date()),
  });
  return `target ${periodLabel(period)} ${rp(d.monthTarget)}, realisasi ${rp(d.monthActual)}${d.monthPct === null ? "" : ` (${d.monthPct}%)`} — New ${rp(d.monthNewActual)}, Eksisting ${rp(d.monthExistingActual)}, POS Retail ${rp(d.monthRetailActual)}.`;
}

export async function closePeriodAction(period: string): Promise<PeriodActionResult> {
  const user = await getSessionUser();
  if (!user) return { ok: false, message: "Belum login" };
  const note = await finalNote(period).catch(() => "");
  const r = await closePeriod({ period, actor: await currentActor(), role: user.role, finalNote: note });
  if (r.ok) revalidateAll();
  return r;
}

export async function reopenPeriodAction(period: string, reason: string): Promise<PeriodActionResult> {
  const user = await getSessionUser();
  if (!user) return { ok: false, message: "Belum login" };
  const r = await reopenPeriod({ period, actor: await currentActor(), role: user.role, reason });
  if (r.ok) revalidateAll();
  return r;
}
