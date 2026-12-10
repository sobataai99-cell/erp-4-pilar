import { LEAD_STAGES } from "./catalog";
import type { Lead, Quotation, SalesOrder } from "./data";

export type StageKey = (typeof LEAD_STAGES)[number];

export interface StageStat {
  stage: StageKey;
  count: number;
  value: number;
  /** Jumlah quotation yang menunjuk lead di tahap ini (ditampilkan di kartu Penawaran & Negosiasi). */
  quotations: number;
  /** Jumlah Sales Order milik customer dari lead yang menang (ditampilkan di kartu Menang). */
  salesOrders: number;
}

export interface PipelineSummary {
  /** Lead yang belum kalah (tahap Baru s.d. Negosiasi + Menang). */
  activeCount: number;
  /** Total nilai tahap Baru s.d. Negosiasi + Menang (semua kecuali Kalah). */
  pipelineValue: number;
  wonValue: number;
  wonCount: number;
  lostCount: number;
  /** Tingkat menang dalam persen (dibulatkan); null bila belum ada yang menang/kalah. */
  winRate: number | null;
}

/**
 * Hitung ringkasan + statistik per tahap dari data mentah.
 * Murni fungsi (tanpa database) supaya bisa diuji langsung.
 *
 * - Sales Order dihitung lewat tautan lead → customer → sales order:
 *   tiap lead menang yang sudah ditautkan ke customer menyumbang jumlah
 *   SO milik customer itu; lead menang yang belum ditautkan menyumbang 0.
 * - Quotation dihitung lewat quotations.leadId yang menunjuk lead di tahap itu.
 */
export function computePipeline(
  leads: Lead[],
  quotations: Quotation[],
  salesOrders: SalesOrder[],
): { summary: PipelineSummary; stages: Record<StageKey, StageStat> } {
  const stages = {} as Record<StageKey, StageStat>;
  for (const stage of LEAD_STAGES) {
    const items = leads.filter((l) => l.stage === stage);
    const value = items.reduce((s, l) => s + l.value, 0);
    const ids = new Set(items.map((l) => l.id));
    const quotationCount = quotations.filter((q) => q.leadId && ids.has(q.leadId)).length;
    let soCount = 0;
    if (stage === "menang") {
      for (const l of items) {
        if (!l.customerId) continue;
        soCount += salesOrders.filter((so) => so.customerId === l.customerId).length;
      }
    }
    stages[stage] = { stage, count: items.length, value, quotations: quotationCount, salesOrders: soCount };
  }

  const active = leads.filter((l) => l.stage !== "kalah");
  const won = stages.menang;
  const lost = stages.kalah;
  const decided = won.count + lost.count;
  const summary: PipelineSummary = {
    activeCount: active.length,
    pipelineValue: active.reduce((s, l) => s + l.value, 0),
    wonValue: won.value,
    wonCount: won.count,
    lostCount: lost.count,
    winRate: decided === 0 ? null : Math.round((won.count / decided) * 100),
  };
  return { summary, stages };
}
