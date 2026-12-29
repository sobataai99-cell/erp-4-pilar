import type {
  Employee, IncomeStream, OtherIncome, PosSale, Product, Receivable,
  SalesOrder, SalesReturnRow, SalesTarget, StreamTarget,
} from "./data";
import { RETAIL_CUSTOMER_ID } from "./data";

export type StreamBucket = "new" | "eksisting" | "retail";
export type StreamRealization = {
  streamId: string; name: string; active: boolean;
  targetNew: number; targetExisting: number;
  actualNew: number; actualExisting: number; actualRetail: number;
  hutangNew: number; hutangExisting: number;
};

type TxnLine = {
  date: string; customerId: string; streamId: string; amount: number;
  channel: string; salesEmployeeId: string | null; salesNoSales: boolean;
};

/** Baris realisasi per item: SO dari tanggal faktur, POS dari tanggal struk. */
export function realizationLines(input: {
  products: Product[]; salesOrders: SalesOrder[]; receivables: Receivable[];
  posSales: PosSale[]; salesReturns: SalesReturnRow[];
}): TxnLine[] {
  const streamOf = new Map(input.products.map((p) => [p.id, p.incomeStreamId || "BELUM"]));
  const posSoIds = new Set(input.posSales.map((s) => s.salesOrderId).filter(Boolean));
  const soById = new Map(input.salesOrders.map((s) => [s.id, s]));
  const lines: TxnLine[] = [];
  for (const inv of input.receivables) {
    if (inv.status === "dibatalkan") continue;
    if (posSoIds.has(inv.salesOrderId)) continue;
    const so = soById.get(inv.salesOrderId);
    if (!so) continue;
    const date = inv.invoiceDate || inv.createdAt || "";
    if (!date) continue;
    const itemTotal = so.items.reduce((s, i) => s + i.subtotal, 0);
    if (itemTotal <= 0) {
      lines.push({ date, customerId: inv.customerId, streamId: "BELUM", amount: inv.amount, channel: so.channel || "Lainnya", salesEmployeeId: so.salesEmployeeId, salesNoSales: so.salesNoSales });
      continue;
    }
    for (const item of so.items) {
      lines.push({
        date, customerId: inv.customerId,
        streamId: streamOf.get(item.productId) ?? "BELUM",
        amount: Math.round((inv.amount * item.subtotal) / itemTotal),
        channel: so.channel || "Lainnya",
        salesEmployeeId: so.salesEmployeeId, salesNoSales: so.salesNoSales,
      });
    }
  }
  for (const sale of input.posSales) {
    if (sale.status === "dibatalkan") continue;
    const items = sale.items ?? [];
    const itemTotal = items.reduce((s, i) => s + i.subtotal, 0);
    if (itemTotal <= 0) {
      lines.push({ date: sale.createdAt, customerId: sale.customerId ?? RETAIL_CUSTOMER_ID, streamId: "BELUM", amount: sale.total, channel: sale.channel || "Offline/Toko", salesEmployeeId: sale.salesEmployeeId, salesNoSales: sale.salesNoSales });
      continue;
    }
    for (const item of items) {
      lines.push({
        date: sale.createdAt, customerId: sale.customerId ?? RETAIL_CUSTOMER_ID,
        streamId: streamOf.get(item.productId) ?? "BELUM",
        amount: Math.round((sale.total * item.subtotal) / itemTotal),
        channel: sale.channel || "Offline/Toko",
        salesEmployeeId: sale.salesEmployeeId, salesNoSales: sale.salesNoSales,
      });
    }
  }
  for (const ret of input.salesReturns.filter((r) => r.status === "selesai")) {
    const so = soById.get(ret.salesOrderId);
    const streamId = so?.items[0] ? streamOf.get(so.items[0].productId) ?? "BELUM" : "BELUM";
    lines.push({
      date: ret.createdAt, customerId: ret.customerId, streamId, amount: -ret.refundTotal,
      channel: so?.channel || "Lainnya",
      salesEmployeeId: so?.salesEmployeeId ?? null, salesNoSales: so?.salesNoSales ?? false,
    });
  }
  return lines.sort((a, b) => a.date.localeCompare(b.date));
}

/** Kantong per customer: transaksi pertama seumur hidup = New, berikutnya Eksisting; Retail sendiri. */
export function bucketOf(lines: TxnLine[]): Map<TxnLine, StreamBucket> {
  const seen = new Set<string>();
  const out = new Map<TxnLine, StreamBucket>();
  // Tanggal transaksi pertama per customer menentukan kantong bulan itu.
  const firstMonth = new Map<string, string>();
  for (const l of lines) {
    if (l.amount <= 0 || l.customerId === RETAIL_CUSTOMER_ID || !l.customerId) continue;
    const m = l.date.slice(0, 7);
    if (!firstMonth.has(l.customerId) || m < firstMonth.get(l.customerId)!) firstMonth.set(l.customerId, m);
  }
  for (const l of lines) {
    if (!l.customerId || l.customerId === RETAIL_CUSTOMER_ID) out.set(l, "retail");
    else out.set(l, firstMonth.get(l.customerId) === l.date.slice(0, 7) && !seen.has(`${l.customerId}:eksisting`) ? "new" : "eksisting");
    if (l.customerId && firstMonth.get(l.customerId) !== l.date.slice(0, 7)) seen.add(`${l.customerId}:eksisting`);
  }
  return out;
}

export function streamReport(input: {
  period: string; streams: IncomeStream[]; streamTargets: StreamTarget[];
  lines: TxnLine[]; companyTarget?: SalesTarget;
}): { rows: StreamRealization[]; undistributedNew: number; undistributedExisting: number; totalActual: number } {
  const buckets = bucketOf(input.lines);
  const year = input.period.slice(0, 4);
  const active = input.streams.filter((s) => s.kind !== "residual");
  const ids = [...active.map((s) => s.id), "BELUM"];
  const rows: StreamRealization[] = ids.map((id) => {
    const stream = active.find((s) => s.id === id);
    const target = input.streamTargets.find((t) => t.period === input.period && t.streamId === id);
    const mine = input.lines.filter((l) => l.streamId === id && l.date.slice(0, 7) === input.period);
    const sumBucket = (b: StreamBucket) => mine.filter((l) => buckets.get(l) === b).reduce((s, l) => s + l.amount, 0);
    // Hutang: kekurangan kumulatif Jan s.d. bulan lalu tahun berjalan.
    let hutangNew = 0, hutangExisting = 0;
    for (const t of input.streamTargets.filter((x) => x.streamId === id && x.period.startsWith(year) && x.period < input.period)) {
      const monthLines = input.lines.filter((l) => l.streamId === id && l.date.slice(0, 7) === t.period);
      hutangNew += t.targetNew - monthLines.filter((l) => buckets.get(l) === "new").reduce((s, l) => s + l.amount, 0);
      hutangExisting += t.targetExisting - monthLines.filter((l) => buckets.get(l) === "eksisting").reduce((s, l) => s + l.amount, 0);
    }
    return {
      streamId: id, name: id === "BELUM" ? "Belum terkelompok" : stream?.name ?? id,
      active: stream?.active ?? true,
      targetNew: target?.targetNew ?? 0, targetExisting: target?.targetExisting ?? 0,
      actualNew: sumBucket("new"), actualExisting: sumBucket("eksisting"), actualRetail: sumBucket("retail"),
      hutangNew, hutangExisting,
    };
  });
  const distributedNew = rows.reduce((s, r) => s + r.targetNew, 0);
  const distributedEks = rows.reduce((s, r) => s + r.targetExisting, 0);
  return {
    rows,
    undistributedNew: (input.companyTarget?.targetNew ?? 0) - distributedNew,
    undistributedExisting: (input.companyTarget?.targetExisting ?? 0) - distributedEks,
    totalActual: rows.reduce((s, r) => s + r.actualNew + r.actualExisting + r.actualRetail, 0),
  };
}

export function teamReport(input: {
  period: string; lines: TxnLine[]; employees: Employee[]; targets: SalesTarget[];
}) {
  const buckets = bucketOf(input.lines);
  const teamOf = new Map(input.employees.map((e) => [e.id, e.salesTeam ?? ""]));
  return (["online", "offline", "tanpa_sales"] as const).map((team) => {
    const mine = input.lines.filter((l) => {
      if (l.date.slice(0, 7) !== input.period) return false;
      if (team === "tanpa_sales") return l.salesNoSales || !l.salesEmployeeId;
      return teamOf.get(l.salesEmployeeId ?? "") === team;
    });
    const target = input.targets.find((t) => t.period === input.period && t.targetScope === "regu" && t.team === team);
    return {
      team,
      label: team === "online" ? "Regu Online" : team === "offline" ? "Regu Offline" : "Tanpa sales",
      targetNew: target?.targetNew ?? 0, targetExisting: target?.targetExisting ?? 0,
      actualNew: mine.filter((l) => buckets.get(l) === "new").reduce((s, l) => s + l.amount, 0),
      actualExisting: mine.filter((l) => buckets.get(l) === "eksisting").reduce((s, l) => s + l.amount, 0),
      actualRetail: mine.filter((l) => buckets.get(l) === "retail").reduce((s, l) => s + l.amount, 0),
    };
  });
}

export function channelReport(period: string, lines: TxnLine[]) {
  const buckets = bucketOf(lines);
  const map = new Map<string, { channel: string; new: number; eksisting: number; retail: number; total: number }>();
  for (const l of lines.filter((x) => x.date.slice(0, 7) === period)) {
    const row = map.get(l.channel) ?? { channel: l.channel, new: 0, eksisting: 0, retail: 0, total: 0 };
    row[buckets.get(l) === "new" ? "new" : buckets.get(l) === "eksisting" ? "eksisting" : "retail"] += l.amount;
    row.total += l.amount;
    map.set(l.channel, row);
  }
  return [...map.values()].sort((a, b) => b.total - a.total);
}

export function residualTotal(period: string, otherIncome: OtherIncome[]): number {
  return otherIncome.filter((o) => o.date.slice(0, 7) === period).reduce((s, o) => s + o.amount, 0);
}
