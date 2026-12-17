/**
 * Uji paket master orang + identitas customer + referral (2026-12-16).
 * Jalankan: npx tsx --env-file=.env.local scripts/test-master-orang.ts
 * Membuat data uji unik lalu membersihkannya; audit log append-only tersisa.
 */
import { config } from "dotenv";
config({ path: ".env.local" });
import { eq, inArray } from "drizzle-orm";
import { db } from "../src/db";
import * as schema from "../src/db/schema";
import { createLead, createQuotation, createSalesOrder } from "../src/app/actions";
import { createPosSale } from "../src/app/actions-pos";
import { createMember } from "../src/app/actions-member";
import { parseSalesSelection, loadSalesOptions, NO_SALES_VALUE, salesAssignmentLabel } from "../src/lib/sales";
import { attachLeadToExistingCustomer } from "../src/lib/leads";
import { computeSalesReport } from "../src/lib/sales-report";
import type { Employee, PosSale, Receivable, SalesOrder, SalesReturnRow, SalesTarget } from "../src/lib/data";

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

async function callAction(fn: () => Promise<unknown>) {
  try {
    return await fn();
  } catch (e) {
    // revalidatePath di luar konteks request Next bisa melempar setelah
    // tulisan database berhasil; kebenaran diuji dari database.
    const msg = e instanceof Error ? e.message : String(e);
    if (!/revalidate|static generation|request store/i.test(msg)) throw e;
    return undefined;
  }
}

function leadForm(over: Record<string, string>): FormData {
  const f = new FormData();
  const base: Record<string, string> = {
    name: "Uji Master Orang",
    phone: "081900001601",
    contactHandle: "",
    email: "",
    address: "",
    source: "WhatsApp",
    salesEmployeeId: "KRY-005",
    campaignId: "__tanpa__",
    activityId: "AKT-UJI-MO",
    referredByCustomerId: "",
    value: "1000000",
    notes: "uji master orang",
    attachExistingCustomer: "1",
  };
  for (const [k, v] of Object.entries({ ...base, ...over })) f.set(k, v);
  return f;
}

async function main() {
  if (!db) throw new Error("DATABASE_URL belum diisi di .env.local");
  const decBefore = (await db.select().from(schema.salesTargets)).find(
    (t) => t.period === "2026-12" && t.targetScope === "perusahaan",
  );
  check("target perusahaan Des 2026 ada sebelum uji", !!decBefore, JSON.stringify(decBefore));
  const createdLeadIds: string[] = [];
  const createdCustomerIds: string[] = [];
  const createdQuotationIds: string[] = [];
  const createdSoIds: string[] = [];
  let tempEmployeeId = "";
  let tempTargetId = 0;

  try {
    console.log("1) Validasi Sales wajib + Tanpa sales");
    check("kosong ditolak", !(await parseSalesSelection("")).ok);
    const noSales = await parseSalesSelection(NO_SALES_VALUE);
    check("Tanpa sales sah + tercatat eksplisit", noSales.ok && noSales.assignment.salesNoSales && !noSales.assignment.salesEmployeeId);
    check("label Tanpa sales beda dari Belum tercatat",
      salesAssignmentLabel({ salesNoSales: true }) === "Tanpa sales" && salesAssignmentLabel({}) === "Belum tercatat");
    check("karyawan bukan sales ditolak", !(await parseSalesSelection("KRY-003")).ok);
    const options = await loadSalesOptions();
    check("dropdown hanya sales aktif (Agus KRY-005)", options.some((o) => o.id === "KRY-005") && options.every((o) => o.id !== "KRY-003"), JSON.stringify(options));

    // Karyawan sales nonaktif tidak boleh muncul / dipilih.
    tempEmployeeId = "KRY-UJI-SALES";
    await db.insert(schema.employees).values({
      id: tempEmployeeId, companyId: 1, name: "Uji Sales Nonaktif", position: "Sales", department: "Marketing",
      roleName: "Marketing & Sales", isSales: true, joinDate: "2026-12-16", status: "keluar",
      phone: "", email: "", salary: 0, leaveBalance: 0,
    });
    check("sales nonaktif ditolak server", !(await parseSalesSelection(tempEmployeeId)).ok);
    check("sales nonaktif tidak di dropdown", !(await loadSalesOptions()).some((o) => o.id === tempEmployeeId));

    // Aktivitas uji: lead Marketing wajib campaign + aktivitas live (2026-12-18).
    await db.insert(schema.marketingActivities).values({ id: "AKT-UJI-MO", companyId: 1, name: "Aktivitas Uji Master Orang", category: "Awareness & Brand Reminder", campaignId: null, channel: "WhatsApp", activityType: "Status WA", cost: 0, notes: "uji" }).onConflictDoNothing();
    const camp0 = (await db.select().from(schema.campaigns))[0];
    if (camp0) await db.insert(schema.marketingActivities).values({ id: "AKT-UJI-MO-C", companyId: 1, name: "Aktivitas Uji Campaign MO", category: "Campaign & Promosi", campaignId: camp0.id, channel: "WhatsApp", activityType: "Broadcast", cost: 0, notes: "uji" }).onConflictDoNothing();
    console.log("2) Lead: sales kosong ditolak; Tanpa sales + campaign + referral tersimpan");
    const leadsBefore = (await db.select().from(schema.leads)).length;
    await createLead(leadForm({ name: "Uji Tanpa Pilihan Sales", phone: "081900001602", salesEmployeeId: "" }));
    check("lead sales kosong tidak tersimpan", (await db.select().from(schema.leads)).length === leadsBefore);
    const campaigns = await db.select().from(schema.campaigns);
    await callAction(() => createLead(leadForm({
      name: "Uji Lead Tanpa Sales", phone: "081900001603", salesEmployeeId: NO_SALES_VALUE,
      campaignId: campaigns[0]?.id ?? "__tanpa__", activityId: campaigns[0] ? "AKT-UJI-MO-C" : "AKT-UJI-MO", referredByCustomerId: "CUST-001",
    })));
    const [leadNoSales] = await db.select().from(schema.leads).where(eq(schema.leads.name, "Uji Lead Tanpa Sales"));
    if (leadNoSales) createdLeadIds.push(leadNoSales.id);
    check("lead Tanpa sales tersimpan eksplisit", !!leadNoSales && leadNoSales.salesNoSales && !leadNoSales.salesEmployeeId, JSON.stringify(leadNoSales));
    check("campaign dropdown tersimpan", !!leadNoSales && leadNoSales.campaignId === (campaigns[0]?.id ?? null), `dapat ${leadNoSales?.campaignId}`);
    check("referral lead tersimpan", leadNoSales?.referredByCustomerId === "CUST-001", `dapat ${leadNoSales?.referredByCustomerId}`);

    console.log("3) Anti-dobel nomor WA customer lama");
    await callAction(() => createLead(leadForm({
      name: "Uji Order Ulang Ibu Sari", phone: "081234567890", attachExistingCustomer: "1",
    })));
    const [attached] = await db.select().from(schema.leads).where(eq(schema.leads.name, "Uji Order Ulang Ibu Sari"));
    if (attached) createdLeadIds.push(attached.id);
    check("lead nomor sama ditempel ke CUST-001", attached?.customerId === "CUST-001", `dapat ${attached?.customerId}`);
    await callAction(() => createLead(leadForm({
      name: "Uji Belum Tempel Ibu Sari", phone: "+62 812-3456-7890", attachExistingCustomer: "0", notes: "kebutuhan berbeda uji tempel",
    })));
    const [unattached] = await db.select().from(schema.leads).where(eq(schema.leads.name, "Uji Belum Tempel Ibu Sari"));
    if (unattached) createdLeadIds.push(unattached.id);
    check("identitas otomatis: kontak+nama mirip langsung menempel CUST-001", !!unattached && unattached.customerId === "CUST-001", JSON.stringify(unattached));
    const attachResult = unattached ? await attachLeadToExistingCustomer(unattached.id, "Uji") : { ok: false, message: "lead tidak ada" };
    const [afterAttach] = unattached
      ? await db.select().from(schema.leads).where(eq(schema.leads.id, unattached.id))
      : [];
    check("tombol tempel menghubungkan ke CUST-001", attachResult.ok && afterAttach?.customerId === "CUST-001", attachResult.message);

    console.log("4) Quotation menempel lead → SO melahirkan customer + member");
    await callAction(() => createLead(leadForm({
      name: "Uji Lead Jadi Customer", phone: "081900001604", referredByCustomerId: "CUST-002",
    })));
    const [leadDeal] = await db.select().from(schema.leads).where(eq(schema.leads.name, "Uji Lead Jadi Customer"));
    if (leadDeal) createdLeadIds.push(leadDeal.id);
    check("lead deal punya sales Agus", leadDeal?.salesEmployeeId === "KRY-005" && !leadDeal.customerId, JSON.stringify(leadDeal));
    const products = await db.select().from(schema.products);
    const product = products.find((p) => p.type === "barang_jadi");
    if (!leadDeal || !product) throw new Error("Lead uji / produk tidak tersedia");
    const qf = new FormData();
    qf.set("leadId", leadDeal.id);
    qf.set("customerId", "");
    qf.set("salesEmployeeId", "");
    qf.set("item0_product", product.id);
    qf.set("item0_qty", "1");
    qf.set("item0_price", String(product.salePrice));
    qf.set("validUntil", "2026-12-31");
    qf.set("notes", "uji quotation lead");
    qf.set("voucherCode", "");
    qf.set("pointsToUse", "0");
    await callAction(() => createQuotation(qf));
    const [quote] = await db.select().from(schema.quotations).where(eq(schema.quotations.leadId, leadDeal.id));
    if (quote) createdQuotationIds.push(quote.id);
    check("quotation menempel lead tanpa customer", !!quote && !quote.customerId && quote.leadId === leadDeal.id, JSON.stringify(quote));
    check("quotation mewarisi sales lead", quote?.salesEmployeeId === "KRY-005", `dapat ${quote?.salesEmployeeId}`);
    if (!quote) throw new Error("Quotation uji tidak tercipta");
    await db.update(schema.quotations).set({ status: "disetujui" }).where(eq(schema.quotations.id, quote.id));
    const soRejected = await createSalesOrder(quote.id, "");
    check("SO sales kosong ditolak server", !soRejected.ok, soRejected.message);
    const soResult = (await callAction(() => createSalesOrder(quote.id))) as { ok: boolean; salesOrderId?: string; customerId?: string } | undefined;
    const [so] = await db.select().from(schema.salesOrders).where(eq(schema.salesOrders.quotationId, quote.id));
    if (so) createdSoIds.push(so.id);
    if (so?.customerId) createdCustomerIds.push(so.customerId);
    check("SO mewarisi sales quotation", so?.salesEmployeeId === "KRY-005" && so.leadId === leadDeal.id, JSON.stringify(so));
    check("ID customer lahir saat SO", !!so?.customerId && so.customerId !== "CUST-001", `dapat ${so?.customerId} hasil ${JSON.stringify(soResult)}`);
    const [leadAfter] = await db.select().from(schema.leads).where(eq(schema.leads.id, leadDeal.id));
    check("lead menang + terhubung customer", leadAfter.stage === "menang" && leadAfter.customerId === so?.customerId, JSON.stringify(leadAfter));
    const [bornCustomer] = so?.customerId
      ? await db.select().from(schema.customers).where(eq(schema.customers.id, so.customerId))
      : [];
    check("referral terbawa ke customer baru", bornCustomer?.referredByCustomerId === "CUST-002", `dapat ${bornCustomer?.referredByCustomerId}`);
    if (!bornCustomer) throw new Error("Customer lahir tidak ditemukan");
    const memberResult = (await callAction(() => createMember(bornCustomer.id))) as { ok: boolean; error?: string } | undefined;
    const [member] = await db.select().from(schema.members).where(eq(schema.members.customerId, bornCustomer.id));
    check("member tinggal diaktifkan (Regular)", !!member && member.tier === "Regular", JSON.stringify(memberResult));
    const memberAgain = await createMember(bornCustomer.id);
    check("aktivasi member dobel ditolak", !memberAgain.ok, memberAgain.error);

    console.log("5) POS sales kosong ditolak sebelum efek samping");
    const posBefore = (await db.select().from(schema.posSales)).length;
    const posRejected = await createPosSale({
      items: [{ productId: product.id, qty: 1 }], salesSelection: "", customerId: null,
      paymentMethod: "tunai", cashReceived: 10000000, shiftId: null,
    });
    check("POS sales kosong ditolak", !posRejected.ok && (await db.select().from(schema.posSales)).length === posBefore, JSON.stringify(posRejected));

    console.log("6) Target per sales tidak menggandakan perusahaan + laporan per sales");
    const inserted = await db.insert(schema.salesTargets).values({
      companyId: 1, period: "2099-12", ownerName: "Agus Prasetyo", ownerEmployeeId: "KRY-005",
      targetScope: "sales", target: 3000000, targetNew: 1000000, targetExisting: 2000000,
    }).returning({ id: schema.salesTargets.id });
    tempTargetId = inserted[0].id;
    const decAfter = (await db.select().from(schema.salesTargets)).find(
      (t) => t.period === "2026-12" && t.targetScope === "perusahaan",
    );
    check("target perusahaan Des utuh", decAfter?.target === decBefore?.target && decAfter?.targetNew === decBefore?.targetNew && decAfter?.targetExisting === decBefore?.targetExisting);

    const employees: Employee[] = [{
      id: "KRY-005", name: "Agus Prasetyo", position: "Sales", department: "Marketing", roleName: "Marketing & Sales",
      isSales: true, joinDate: "", status: "aktif", phone: "", email: "", salary: 0, leaveBalance: 0,
    }];
    const targets: SalesTarget[] = [
      { id: 1, period: "2099-12", ownerName: "", ownerEmployeeId: null, targetScope: "perusahaan", target: 10000000, targetNew: 4000000, targetExisting: 6000000 },
      { id: tempTargetId, period: "2099-12", ownerName: "Agus Prasetyo", ownerEmployeeId: "KRY-005", targetScope: "sales", target: 3000000, targetNew: 1000000, targetExisting: 2000000 },
    ];
    const soSyn: SalesOrder[] = [
      { id: "SO-U1", customerId: "C1", customerName: "C1", quotationId: "", leadId: "", salesEmployeeId: "KRY-005", salesNoSales: false, status: "selesai", total: 2000000, deliveryDate: "", createdAt: "2099-12-01", items: [] },
      { id: "SO-U2", customerId: "C2", customerName: "C2", quotationId: "", leadId: "", salesEmployeeId: null, salesNoSales: true, status: "selesai", total: 500000, deliveryDate: "", createdAt: "2099-12-02", items: [] },
      { id: "SO-U3", customerId: "C3", customerName: "C3", quotationId: "", leadId: "", salesEmployeeId: null, salesNoSales: false, status: "selesai", total: 700000, deliveryDate: "", createdAt: "2099-12-03", items: [] },
      { id: "SO-UPOS", customerId: "C1", customerName: "C1", quotationId: "", leadId: "", salesEmployeeId: "KRY-005", salesNoSales: false, status: "selesai", total: 300000, deliveryDate: "", createdAt: "2099-12-04", items: [] },
    ];
    const receivables: Receivable[] = [
      { id: "INV-U1", customerId: "C1", customerName: "C1", salesOrderId: "SO-U1", amount: 2000000, paid: 0, dueDate: "", status: "belum_lunas", invoiceDate: "2099-12-05" },
      { id: "INV-U2", customerId: "C2", customerName: "C2", salesOrderId: "SO-U2", amount: 500000, paid: 0, dueDate: "", status: "belum_lunas", invoiceDate: "2099-12-06" },
      { id: "INV-U3", customerId: "C3", customerName: "C3", salesOrderId: "SO-U3", amount: 700000, paid: 0, dueDate: "", status: "belum_lunas", invoiceDate: "2099-12-07" },
      { id: "INV-UPOS", customerId: "C1", customerName: "C1", salesOrderId: "SO-UPOS", amount: 300000, paid: 300000, dueDate: "", status: "lunas", invoiceDate: "2099-12-08" },
    ];
    const posSales: PosSale[] = [{
      id: "POS-U1", customerId: "C1", memberId: null, total: 300000, createdAt: "2099-12-08",
      salesOrderId: "SO-UPOS", invoiceId: "INV-UPOS", salesEmployeeId: null, salesNoSales: true, units: 1,
    }];
    const returns: SalesReturnRow[] = [{
      id: "RET-U1", customerId: "C1", salesOrderId: "SO-U1", invoiceId: "INV-U1",
      refundTotal: 200000, status: "selesai", createdAt: "2099-12-09",
    }];
    const report = computeSalesReport({ year: 2099, targets, employees, salesOrders: soSyn, posSales, receivables, salesReturns: returns });
    const agus = report.find((r) => r.key === "KRY-005");
    const tanpa = report.find((r) => r.key === NO_SALES_VALUE);
    const belum = report.find((r) => r.key === "__belum__");
    check("realisasi Agus = faktur 2jt − retur 200rb (faktur POS dedup)", agus?.actual === 1800000 && agus.target === 3000000 && agus.pct === 60, JSON.stringify(agus));
    check("kelompok Tanpa sales = faktur 500rb + POS 300rb", tanpa?.actual === 800000, JSON.stringify(tanpa));
    check("kelompok Belum tercatat terpisah = 700rb", belum?.actual === 700000, JSON.stringify(belum));
  } finally {
    console.log("Cleanup data uji…");
    if (tempTargetId) await db.delete(schema.salesTargets).where(eq(schema.salesTargets.id, tempTargetId));
    if (createdSoIds.length) {
      await db.delete(schema.salesOrderItems).where(inArray(schema.salesOrderItems.salesOrderId, createdSoIds));
      await db.delete(schema.salesOrders).where(inArray(schema.salesOrders.id, createdSoIds));
    }
    if (createdQuotationIds.length) {
      await db.delete(schema.quotationItems).where(inArray(schema.quotationItems.quotationId, createdQuotationIds));
      await db.delete(schema.quotations).where(inArray(schema.quotations.id, createdQuotationIds));
    }
    if (createdCustomerIds.length) {
      await db.delete(schema.members).where(inArray(schema.members.customerId, createdCustomerIds));
    }
    if (createdLeadIds.length) {
      await db.delete(schema.leadTouches).where(inArray(schema.leadTouches.leadId, createdLeadIds));
      await db.delete(schema.leads).where(inArray(schema.leads.id, createdLeadIds));
    }
    await db.delete(schema.marketingActivities).where(inArray(schema.marketingActivities.id, ["AKT-UJI-MO", "AKT-UJI-MO-C"]));
    if (createdCustomerIds.length) await db.delete(schema.customers).where(inArray(schema.customers.id, createdCustomerIds));
    if (tempEmployeeId) await db.delete(schema.employees).where(eq(schema.employees.id, tempEmployeeId));
  }

  const decFinal = (await db.select().from(schema.salesTargets)).find(
    (t) => t.period === "2026-12" && t.targetScope === "perusahaan",
  );
  check("target Des tetap utuh sesudah cleanup", decFinal?.target === decBefore?.target && decFinal?.targetNew === decBefore?.targetNew && decFinal?.targetExisting === decBefore?.targetExisting);
  check("tidak ada lead uji tersisa", (await db.select().from(schema.leads).where(eq(schema.leads.notes, "uji master orang"))).length === 0);

  console.log(`\nHasil: ${passed} lolos, ${failed} gagal.`);
  if (failed > 0) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
