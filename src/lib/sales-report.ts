import type { Employee, PosSale, Receivable, SalesOrder, SalesReturnRow, SalesTarget } from "@/lib/data";
import { NO_SALES_VALUE, salesAssignmentLabel, type SalesAssignment } from "@/lib/sales";

/**
 * Realisasi per sales (keputusan 2026-12-16): faktur SO + struk POS
 * berdasarkan kolom sales, didedup (faktur POS dihitung lewat struk),
 * retur selesai mengurangi kelompok sales asal. "Tanpa sales" eksplisit
 * dan data lama "Belum tercatat" adalah kelompok tersendiri.
 */
export type SalesReportRow = {
  key: string;
  label: string;
  target: number;
  targetNew: number;
  targetExisting: number;
  actual: number;
  pct: number | null;
  transactions: number;
};

function groupKey(a: Partial<SalesAssignment>): string {
  if (a.salesNoSales) return NO_SALES_VALUE;
  if (a.salesEmployeeId) return a.salesEmployeeId;
  return "__belum__";
}

function datePeriod(date: string): string {
  return (date ?? "").slice(0, 7);
}

export function computeSalesReport(input: {
  year: number;
  targets: SalesTarget[];
  employees: Employee[];
  salesOrders: SalesOrder[];
  posSales: PosSale[];
  receivables: Receivable[];
  salesReturns: SalesReturnRow[];
}): SalesReportRow[] {
  const yearPrefix = `${input.year}-`;
  const employeeById = new Map(input.employees.map((e) => [e.id, e]));
  const rows = new Map<string, SalesReportRow>();
  const ensure = (key: string, assignment?: Partial<SalesAssignment>): SalesReportRow => {
    const existing = rows.get(key);
    if (existing) return existing;
    const label =
      key === NO_SALES_VALUE
        ? "Tanpa sales"
        : key === "__belum__"
          ? "Belum tercatat (data lama)"
          : (employeeById.get(key)?.name ?? salesAssignmentLabel(assignment, key));
    const row: SalesReportRow = {
      key,
      label,
      target: 0,
      targetNew: 0,
      targetExisting: 0,
      actual: 0,
      pct: null,
      transactions: 0,
    };
    rows.set(key, row);
    return row;
  };

  // Semua karyawan sales aktif tampil walau belum ada target/realisasi.
  for (const e of input.employees) {
    if (e.status === "aktif" && e.isSales) ensure(e.id, { salesEmployeeId: e.id, salesNoSales: false });
  }
  ensure(NO_SALES_VALUE, { salesNoSales: true });
  ensure("__belum__", {});

  for (const t of input.targets) {
    if (t.targetScope !== "sales" || !t.ownerEmployeeId || !t.period.startsWith(yearPrefix)) continue;
    const row = ensure(t.ownerEmployeeId, { salesEmployeeId: t.ownerEmployeeId, salesNoSales: false });
    row.target += t.target;
    row.targetNew += t.targetNew;
    row.targetExisting += t.targetExisting;
  }

  const soById = new Map(input.salesOrders.map((so) => [so.id, so]));
  const posLinkedSoIds = new Set(input.posSales.map((p) => p.salesOrderId).filter(Boolean));
  const posByInvoice = new Map(input.posSales.filter((p) => p.invoiceId).map((p) => [p.invoiceId as string, p]));

  // Faktur SO (bukan faktur POS) berdasarkan sales di SO.
  for (const r of input.receivables) {
    if (r.status === "dibatalkan") continue; // void faktur: keluar realisasi satu kali
    if (!r.salesOrderId || posLinkedSoIds.has(r.salesOrderId)) continue;
    const period = datePeriod(r.invoiceDate || r.createdAt || "");
    if (!period.startsWith(yearPrefix)) continue;
    const so = soById.get(r.salesOrderId);
    const assignment: Partial<SalesAssignment> = so ?? {};
    const row = ensure(groupKey(assignment), assignment);
    row.actual += r.amount;
    row.transactions += 1;
  }
  // Struk POS berdasarkan sales di pos_sales.
  for (const p of input.posSales) {
    if (p.status === "dibatalkan") continue; // void POS
    const period = datePeriod(p.createdAt);
    if (!period.startsWith(yearPrefix)) continue;
    const row = ensure(groupKey(p), p);
    row.actual += p.total;
    row.transactions += 1;
  }
  // Retur selesai mengurangi kelompok sales transaksi asal.
  for (const r of input.salesReturns) {
    if (r.status !== "selesai" || r.refundTotal <= 0) continue;
    const period = datePeriod(r.createdAt);
    if (!period.startsWith(yearPrefix)) continue;
    const pos = (r.invoiceId ? posByInvoice.get(r.invoiceId) : undefined) ?? (r.posSaleId ? input.posSales.find((x) => x.id === r.posSaleId) : undefined);
    const so = r.salesOrderId ? soById.get(r.salesOrderId) : undefined;
    const assignment: Partial<SalesAssignment> = pos ?? so ?? {};
    const row = ensure(groupKey(assignment), assignment);
    row.actual -= r.refundTotal;
  }

  const out = [...rows.values()];
  for (const row of out) {
    row.pct = row.target > 0 ? Math.round((row.actual / row.target) * 100) : null;
  }
  const rank = (key: string) => (key === NO_SALES_VALUE ? 1 : key === "__belum__" ? 2 : 0);
  return out.sort((a, b) => rank(a.key) - rank(b.key) || a.label.localeCompare(b.label, "id"));
}
