/**
 * Uji hitungan Pipeline Penjualan (lawan database asli + kasus sintetis).
 * Jalankan: npx tsx --env-file=.env.local scripts/test-pipeline.ts
 * Tidak mengubah data apa pun.
 */
import { config } from "dotenv";
config({ path: ".env.local" });
import { db } from "../src/db";
import { loadLeads, loadQuotations, loadSalesOrders, type Lead, type Quotation, type SalesOrder } from "../src/lib/data";
import { computePipeline } from "../src/lib/pipeline";

let passed = 0;
let failed = 0;
function check(name: string, ok: boolean, detail = "") {
  if (ok) {
    passed++;
    console.log(`  ✓ ${name}`);
  } else {
    failed++;
    console.log(`  ✗ ${name} ${detail}`);
  }
}

const mkLead = (over: Partial<Lead>): Lead => ({
  id: "LD-T01",
  name: "Uji",
  source: "WhatsApp",
  phone: "081200000001",
  contactHandle: "",
  email: "",
  address: "",
  notes: "",
  stage: "baru",
  value: 0,
  campaignId: "",
  customerId: "",
  salesEmployeeId: null,
  salesNoSales: false,
  referredByCustomerId: null,
  createdAt: "",
  category: "new",
  opportunitySource: "datang_sendiri",
  opportunityType: "order_baru",
  activityId: "",
  productId: "",
  verificationStatus: "terverifikasi",
  touchType: "non_personal",
  followUpDate: "",
  lostReason: "",
  ...over,
});
const mkQ = (over: Partial<Quotation>): Quotation => ({
  id: "Q-T01",
  customerId: "",
  customerName: "",
  leadId: "",
  salesEmployeeId: null,
  salesNoSales: false,
  status: "draft",
  validUntil: "",
  total: 0,
  notes: "",
  items: [],
  ...over,
});
const mkSo = (over: Partial<SalesOrder>): SalesOrder => ({
  id: "SO-T01",
  customerId: "",
  customerName: "",
  quotationId: "",
  leadId: "",
  salesEmployeeId: null,
  salesNoSales: false,
  status: "baru",
  total: 0,
  deliveryDate: "",
  createdAt: "",
  items: [],
  ...over,
});

async function main() {
  if (!db) throw new Error("DATABASE_URL belum diisi di .env.local — uji harus lawan database asli");

  // ── 1) Data contoh asli ────────────────────────────────────────────
  console.log("1) Hitungan dari database asli (lead contoh)");
  const [leads, quotations, salesOrders] = await Promise.all([loadLeads(), loadQuotations(), loadSalesOrders()]);
  const { summary, stages } = computePipeline(leads, quotations, salesOrders);
  const baruCount = leads.filter((l) => l.stage === "baru").length;
  check(`Baru: ${baruCount} orang`, stages.baru.count === baruCount, `dapat ${stages.baru.count}`);
  check("Baru: Rp67.500.000", stages.baru.value === 67500000, `dapat ${stages.baru.value}`);
  for (const s of ["kualifikasi", "penawaran", "negosiasi", "menang", "kalah"] as const) {
    check(`${s}: 0 orang Rp0`, stages[s].count === 0 && stages[s].value === 0, `dapat ${stages[s].count} orang Rp${stages[s].value}`);
  }
  check(`Lead aktif: ${leads.length}`, summary.activeCount === leads.length, `dapat ${summary.activeCount}`);
  check("Total nilai pipeline: Rp67.500.000", summary.pipelineValue === 67500000, `dapat ${summary.pipelineValue}`);
  check("Nilai sudah menang: Rp0", summary.wonValue === 0, `dapat ${summary.wonValue}`);
  check("Tingkat menang: - (belum ada menang/kalah)", summary.winRate === null, `dapat ${summary.winRate}`);
  check("Menang: 0 Sales Order", stages.menang.salesOrders === 0, `dapat ${stages.menang.salesOrders}`);
  check("Penawaran: 0 Quotation", stages.penawaran.quotations === 0, `dapat ${stages.penawaran.quotations}`);
  check("Negosiasi: 0 Quotation", stages.negosiasi.quotations === 0, `dapat ${stages.negosiasi.quotations}`);

  // ── 2) Tingkat menang ──────────────────────────────────────────────
  console.log("2) Tingkat menang (sintetis)");
  const r2 = computePipeline(
    [mkLead({ id: "A", stage: "menang", value: 100 }), mkLead({ id: "B", stage: "menang", value: 200 }), mkLead({ id: "C", stage: "kalah", value: 50 })],
    [],
    [],
  );
  check("2 menang 1 kalah → 67%", r2.summary.winRate === 67, `dapat ${r2.summary.winRate}`);
  check("Lead aktif 2 (kalah tidak dihitung)", r2.summary.activeCount === 2, `dapat ${r2.summary.activeCount}`);
  check("Total pipeline 300 (kalah tidak dihitung)", r2.summary.pipelineValue === 300, `dapat ${r2.summary.pipelineValue}`);
  const r2b = computePipeline([mkLead({ stage: "menang" }), mkLead({ stage: "kalah" })], [], []);
  check("1 menang 1 kalah → 50%", r2b.summary.winRate === 50, `dapat ${r2b.summary.winRate}`);
  const r2c = computePipeline([], [], []);
  check("Tidak ada lead → tingkat menang null", r2c.summary.winRate === null, `dapat ${r2c.summary.winRate}`);
  check("Tidak ada lead → semua 0", r2c.summary.activeCount === 0 && r2c.summary.pipelineValue === 0, "");

  // ── 3) Sales Order lewat lead → customer ───────────────────────────
  console.log("3) Sales Order kartu Menang (sintetis)");
  const r3 = computePipeline(
    [
      mkLead({ id: "W1", stage: "menang", customerId: "CUST-001" }),
      mkLead({ id: "W2", stage: "menang", customerId: "" }),
      mkLead({ id: "W3", stage: "baru", customerId: "CUST-001" }),
    ],
    [],
    [mkSo({ id: "SO-1", customerId: "CUST-001" }), mkSo({ id: "SO-2", customerId: "CUST-001" }), mkSo({ id: "SO-3", customerId: "CUST-003" })],
  );
  check("Menang: 2 SO (lead tanpa customer = 0, lead baru tidak dihitung)", r3.stages.menang.salesOrders === 2, `dapat ${r3.stages.menang.salesOrders}`);

  // ── 4) Quotation lewat leadId ──────────────────────────────────────
  console.log("4) Quotation kartu Penawaran & Negosiasi (sintetis)");
  const r4 = computePipeline(
    [mkLead({ id: "P1", stage: "penawaran" }), mkLead({ id: "N1", stage: "negosiasi" }), mkLead({ id: "B1", stage: "baru" })],
    [mkQ({ id: "Q1", leadId: "P1" }), mkQ({ id: "Q2", leadId: "P1" }), mkQ({ id: "Q3", leadId: "N1" }), mkQ({ id: "Q4", leadId: "B1" }), mkQ({ id: "Q5", leadId: "" })],
    [],
  );
  check("Penawaran: 2 Quotation", r4.stages.penawaran.quotations === 2, `dapat ${r4.stages.penawaran.quotations}`);
  check("Negosiasi: 1 Quotation", r4.stages.negosiasi.quotations === 1, `dapat ${r4.stages.negosiasi.quotations}`);
  check("Baru: 1 Quotation (tidak ditampilkan di kartu, tapi terhitung)", r4.stages.baru.quotations === 1, `dapat ${r4.stages.baru.quotations}`);

  console.log(`\n${passed} lolos, ${failed} gagal`);
  if (failed > 0) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
