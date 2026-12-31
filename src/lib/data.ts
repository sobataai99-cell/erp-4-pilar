import seed from "@/db/seed.json";
import { asc, desc } from "drizzle-orm";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { CATALOG_MODULES, CATALOG_ROLES, defaultLevel, type Level, type PillarId } from "./catalog";
import { moduleMenuIndex } from "./menu";
import { COA_SEED } from "./coa";
import { ensureAwarenessSchema } from "./awareness";
import { effectiveAvg } from "./average-cost";

/**
 * Lapisan data ERP 4 Pilar.
 * Semua halaman membaca lewat loader di sini: bila DATABASE_URL terisi,
 * data dibaca dari Neon; kalau tidak, dipakai data seed (seed.json) supaya
 * `npm run build` tetap berhasil dan aplikasi bisa dilihat tanpa database.
 * Bila database tidak bisa dijangkau, kembali ke data seed agar halaman
 * tetap tampil (pola yang sama seperti SuperTim).
 */

// ── Format ──────────────────────────────────────────────────────────────

export function rp(n: number): string {
  const s = Math.abs(n).toLocaleString("id-ID");
  return n < 0 ? `-Rp ${s}` : `Rp ${s}`;
}

export function fmtDate(d: string): string {
  if (!d) return "-";
  const m = d.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return d;
  return `${Number(m[3])} ${["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"][Number(m[2]) - 1]} ${m[1]}`;
}

export function todayStr(): string {
  return new Date().toISOString().slice(0, 10);
}

/** Tanggal (YYYY-MM-DD) dari timestamp, dalam zona Asia/Jakarta. */
export function dateInJakarta(d: Date | string): string {
  const dt = d instanceof Date ? d : new Date(d);
  if (Number.isNaN(dt.getTime())) return "";
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).format(dt);
}

// ── Tipe tampilan (sama untuk mode database dan mode seed) ─────────────

export type Company = { id: number; name: string; industry: string; stage: string; notes: string };
export type ModuleRow = { id: number; pillar: PillarId; name: string; description: string; workflow: string[]; outputs: string; isStandard: boolean; enabled: boolean; sortOrder: number };
export type RoleRow = { id: number; name: string; description: string; isStandard: boolean; sortOrder: number };
export type PermissionRow = { roleName: string; moduleName: string; level: Level };
export type Customer = { id: string; name: string; contact: string; phone: string; contactHandle: string; email: string; address: string; source: string; referredByCustomerId: string | null; notes: string; createdAt?: string };
export type Supplier = { id: string; name: string; contact: string; phone: string; email: string; address: string; leadTimeDays: number; notes: string };
export type Product = { id: string; name: string; type: "barang_jadi" | "bahan" | "jasa"; unit: string; salePrice: number; costPrice: number; avgCostPrice?: number; inventoryValue?: number; minStock: number; notes: string; incomeStreamId?: string | null };
export type BomRow = { productId: string; materialId: string; qty: number };
export type StockRow = { productId: string; productName: string; type: string; unit: string; qty: number; minStock: number; costPrice: number; avgCostPrice: number; warehouse: string };
export type StockMove = { productId: string; type: "masuk" | "keluar"; qty: number; refType: string; refId: string; note: string };
export type Employee = { id: string; name: string; position: string; department: string; roleName: string; isSales: boolean; salesTeam?: string; joinDate: string; status: string; phone: string; email: string; salary: number; leaveBalance: number };
export type Lead = { id: string; name: string; source: string; phone: string; contactHandle: string; email: string; address: string; notes: string; stage: string; value: number; campaignId: string; customerId: string; salesEmployeeId: string | null; salesNoSales: boolean; referredByCustomerId: string | null; createdAt: string; category: string; opportunitySource: string; opportunityType: string; activityId: string; activitySubType?: string; productId: string; verificationStatus: string; touchType: string; followUpDate: string; lostReason: string; touchCount?: number };

/** Kunci sortir daftar lead. "tanggal" = createdAt (tanggal lead dibuat). */
export type LeadSortKey = "id" | "nama" | "sumber" | "tahap" | "nilai" | "tanggal";
export type SortDir = "asc" | "desc";
export type Campaign = { id: string; name: string; campaignType?: string; channel: string; budget: number; targetOmzet: number; startDate: string; endDate: string; status: string };
export type SalesTarget = { id: number; period: string; ownerName: string; ownerEmployeeId?: string | null; targetScope?: string; team?: string; target: number; targetNew: number; targetExisting: number };
export type DocItem = { productId: string; productName: string; qty: number; price: number; subtotal: number };
export type Quotation = { id: string; customerId: string; customerName: string; leadId: string; salesEmployeeId: string | null; salesNoSales: boolean; status: string; validUntil: string; total: number; notes: string; channel?: string; items: DocItem[] };
export type SalesOrder = { id: string; customerId: string; customerName: string; quotationId: string; leadId: string; salesEmployeeId: string | null; salesNoSales: boolean; status: string; total: number; deliveryDate: string; channel?: string; createdAt: string; items: DocItem[] };
/** Penjualan kasir (POS). customerId boleh kosong di baris lama — dihitung sebagai Pelanggan Retail. */
export type PosSale = { id: string; customerId: string | null; memberId: string | null; total: number; createdAt: string; salesOrderId: string; invoiceId?: string; salesEmployeeId: string | null; salesNoSales: boolean; channel?: string; items?: DocItem[]; units: number; /** selesai | dibatalkan (void POS — keluar dari realisasi) */ status?: string };

/** Pelanggan generik penampung penjualan kasir tanpa nama pelanggan — ember, BUKAN orang. */
export const RETAIL_CUSTOMER_ID = "CUST-RETAIL";
export type PurchaseOrder = { id: string; supplierId: string; supplierName: string; status: string; total: number; dueDate: string; items: DocItem[] };
export type ProductionPlan = { id: string; productId: string; productName: string; qty: number; week: string; status: string };
export type WorkOrder = { id: string; salesOrderId: string; productId: string; productName: string; qtyTarget: number; qtyDone: number; status: string; dueDate: string };
export type QcRow = { workOrderId: string; qtyPass: number; qtyRework: number; qtyReject: number; notes: string };
export type Delivery = { id: string; salesOrderId: string; customerName: string; status: string; deliveredAt: string; notes: string };
export type CoaRow = { id: number; code: string; name: string; groupCode: string; groupName: string; normal: "debit" | "kredit"; isActive: boolean };
export type JournalLineView = { accountCode: string; accountName: string; debit: number; kredit: number };
export type JournalView = { id: string; date: string; sourceType: string; sourceId: string; description: string; status: string; lines: JournalLineView[] };
export type CashAccount = { id: number; name: string; type: string; balance: number };
export type CashTx = { id?: number; accountName: string; type: "masuk" | "keluar"; amount: number; description: string; refType: string; refId: string; /** REV-xxx pembalik transaksi ini; kosong = masih berlaku */ reversedBy?: string };
export type Receivable = { id: string; customerId: string; customerName: string; salesOrderId: string; amount: number; paid: number; dueDate: string; status: string; /** Tanggal faktur terbit (YYYY-MM-DD) — dasar realisasi target omzet. */ invoiceDate: string; /** Waktu baris dibuat (cadangan bila invoiceDate kosong). */ createdAt?: string; /** Total retur selesai; sisa = amount − paid − returnedAmount (amount snapshot asal, tidak diubah retur) */ returnedAmount?: number };
/** Retur penjualan selesai — mengurangi realisasi bulan retur terjadi. */
export type SalesReturnRow = { id: string; customerId: string; salesOrderId: string; posSaleId?: string; invoiceId: string; refundTotal: number; status: string; createdAt: string };
export type Payable = { id: string; supplierId: string; supplierName: string; purchaseOrderId: string; amount: number; paid: number; dueDate: string; status: string; returnedAmount?: number };
/** Dokumen pembalik REV-xxx (Standar Pembalikan Transaksi). */
export type ReversalRow = { id: string; kind: string; refType: string; refId: string; amount: number; reason: string; status: string; requestedBy: string; decidedBy: string; journalId: string; createdAt: string };
export type BudgetRow = { period: string; accountCode: string; accountName: string; amount: number };
export type FixedAsset = { id?: number; name: string; purchaseDate: string; cost: number; usefulLifeMonths: number; bookValue: number; code?: string; purchaseOrderId?: string; supplierId?: string; status?: string; accumulatedDepreciation?: number; location?: string; custodianEmployeeId?: string | null; lastDepreciationPeriod?: string };
export type JobOpening = { id: string; title: string; department: string; status: string; applicantsCount: number };
export type AttendanceRow = { id: number; employeeId: string; employeeName: string; date: string; status: string; note: string };
export type LeaveRow = { id: number; employeeId: string; employeeName: string; startDate: string; endDate: string; days: number; reason: string; status: string };
export type PayrollRun = { id: string; period: string; status: string; totalGross: number; totalNet: number };
export type PayrollLine = { runId: string; employeeId: string; employeeName: string; gross: number; bpjs: number; pph21: number; net: number };
export type KpiRow = { employeeId: string; employeeName: string; period: string; indicator: string; target: number; actual: number; score: number };
export type TrainingRow = { employeeId: string; employeeName: string; title: string; date: string; cost: number; status: string };
export type AuditRow = { id?: number; actor: string; actorRole?: string; menu?: string; entity?: string; action: string; note: string; beforeValue?: string; afterValue?: string; createdAt?: string };
export type IncomeStream = { id: string; name: string; kind: string; active: boolean; sortOrder: number };
export type StreamTarget = { id: number; period: string; streamId: string; targetNew: number; targetExisting: number };
export type CampaignChannel = { id: number; campaignId: string; channel: string; activity: string; budget: number; spent: number; targetLead: number; active: boolean };
export type MarketingActivityChannel = { channel: string; types: string[]; cost: number };
export type MarketingActivity = { id: string; name: string; category: string; campaignId: string; channel: string; activityType: string; cost: number; notes: string; createdAt: string; channels: MarketingActivityChannel[]; contentUrl: string; screenshotThumb: string };
export type ActivityType = { id: number; channel: string; name: string; active: boolean };
export type LeadTouch = { id: number; leadId: string; channel: string; campaignId: string; activityId: string; note: string; createdAt: string };
export type OtherIncome = { id: string; date: string; description: string; amount: number; streamId: string; journalEntryId: string };
export type AssetMaintenance = { id: string; assetId: number; date: string; technicianEmployeeId: string; description: string; cost: number; status: string; parts: { productId: string; qty: number; cost: number }[] };
export type Project = { id: string; name: string; customerId: string; managerEmployeeId: string; status: string; budget: number; startDate: string; endDate: string; notes: string };
export type ProjectTask = { id: number; projectId: string; title: string; assigneeEmployeeId: string; status: string; dueDate: string; progress: number };
export type ModuleActivation = { moduleKey: string; active: boolean };

// ── Seed (mode tanpa database) ──────────────────────────────────────────

type SeedJson = typeof seed;
const S = seed as SeedJson;

function seedProducts(): Product[] {
  // Mode seed: rata-rata awal = HPP master.
  return S.products.map((p) => ({ ...p, avgCostPrice: p.costPrice, type: p.type as Product["type"] }));
}
function productName(id: string): string {
  return S.products.find((p) => p.id === id)?.name ?? id;
}
function customerName(id: string): string {
  return S.customers.find((c) => c.id === id)?.name ?? id;
}
function supplierName(id: string): string {
  return S.suppliers.find((s) => s.id === id)?.name ?? id;
}
function employeeName(id: string): string {
  return S.employees.find((e) => e.id === id)?.name ?? id;
}
function accountName(code: string): string {
  return COA_SEED.find((a) => a.code === code)?.name ?? code;
}
function docItems(items: { productId: string; qty: number; price: number }[]): DocItem[] {
  return items.map((it) => ({ productId: it.productId, productName: productName(it.productId), qty: it.qty, price: it.price, subtotal: it.qty * it.price }));
}

// ── Loader: database bila ada, seed bila tidak ─────────────────────────

export async function loadCompany(): Promise<Company> {
  if (db) {
    try {
      const rows = await db.select().from(schema.companies);
      if (rows.length > 0) return rows[0] as Company;
    } catch { /* jatuh ke seed */ }
  }
  return { id: 1, name: S.company.name, industry: S.company.industry, stage: S.company.stage, notes: S.company.notes };
}

export async function loadModules(): Promise<ModuleRow[]> {
  if (db) {
    try {
      const rows = await db.select().from(schema.modules);
      if (rows.length > 0) {
        // Database lama menyimpan sebagian modul standar dua kali (insiden
        // seed ganda). Identitas RBAC tetap per id/nama dan tidak diubah di
        // sini; tampilan hanya memakai satu baris per nama, terurut mengikuti
        // menu. Pengelompokan modul standar mengikuti katalog terbaru supaya
        // halaman arahan/matriks konsisten sebelum/sesudah baris DB diperbarui.
        const catalogByName = new Map(CATALOG_MODULES.map((m) => [m.name, m]));
        const seen = new Set<string>();
        return [...rows]
          .sort((a, b) => moduleMenuIndex(a.name) - moduleMenuIndex(b.name) || a.sortOrder - b.sortOrder || a.id - b.id)
          .filter((r) => {
            if (seen.has(r.name)) return false;
            seen.add(r.name);
            return true;
          })
          .map((r) => {
            const catalog = catalogByName.get(r.name);
            return {
              id: r.id,
              pillar: catalog?.pillar ?? (r.pillar as PillarId),
              name: r.name,
              description: r.description,
              workflow: (r.workflow as string[]) ?? [],
              outputs: r.outputs,
              isStandard: r.isStandard,
              enabled: r.enabled,
              sortOrder: moduleMenuIndex(r.name),
            };
          });
      }
    } catch { /* seed */ }
  }
  return CATALOG_MODULES.map((m) => ({ id: moduleMenuIndex(m.name) + 1, pillar: m.pillar, name: m.name, description: m.description, workflow: m.workflow, outputs: m.outputs, isStandard: true, enabled: true, sortOrder: moduleMenuIndex(m.name) }));
}

export async function loadRoles(): Promise<RoleRow[]> {
  if (db) {
    try {
      const rows = await db.select().from(schema.roles);
      if (rows.length > 0) {
        const seen = new Set<string>();
        return [...rows]
          .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id)
          .filter((r) => {
            if (seen.has(r.name)) return false;
            seen.add(r.name);
            return true;
          })
          .map((r) => ({ id: r.id, name: r.name, description: r.description, isStandard: r.isStandard, sortOrder: r.sortOrder }));
      }
    } catch { /* seed */ }
  }
  return CATALOG_ROLES.map((r, i) => ({ id: i + 1, name: r.name, description: r.description, isStandard: true, sortOrder: i }));
}

export async function loadPermissions(): Promise<PermissionRow[]> {
  if (db) {
    try {
      const roles = await db.select().from(schema.roles);
      const modules = await db.select().from(schema.modules);
      const perms = await db.select().from(schema.permissions);
      if (perms.length > 0) {
        const seen = new Set<string>();
        return perms
          .map((p) => ({
            roleName: roles.find((r) => r.id === p.roleId)?.name ?? "?",
            moduleName: modules.find((m) => m.id === p.moduleId)?.name ?? "?",
            level: p.level as Level,
          }))
          .filter((p) => {
            const key = `${p.roleName}\u0000${p.moduleName}`;
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
          });
      }
    } catch { /* seed */ }
  }
  const out: PermissionRow[] = [];
  for (const r of CATALOG_ROLES)
    for (const m of CATALOG_MODULES) out.push({ roleName: r.name, moduleName: m.name, level: defaultLevel(r.name, m.pillar, m.name) });
  return out;
}

export async function loadCustomers(): Promise<Customer[]> {
  if (db) {
    try {
      const rows = await db.select().from(schema.customers);
      if (rows.length > 0)
        return rows.map((r) => ({
          ...r,
          contactHandle: r.contactHandle ?? "",
          referredByCustomerId: r.referredByCustomerId ?? null,
          createdAt: r.createdAt instanceof Date ? r.createdAt.toISOString() : String(r.createdAt ?? ""),
        }));
    } catch { /* seed */ }
  }
  return (S.customers as Customer[]).map((c) => ({
    ...c,
    contactHandle: (c as { contactHandle?: string }).contactHandle ?? "",
    referredByCustomerId: c.referredByCustomerId ?? null,
  }));
}

export async function loadSuppliers(): Promise<Supplier[]> {
  if (db) {
    try {
      const rows = await db.select().from(schema.suppliers);
      if (rows.length > 0) return rows as Supplier[];
    } catch { /* seed */ }
  }
  return S.suppliers as Supplier[];
}

export async function loadProducts(): Promise<Product[]> {
  if (db) {
    try {
      const rows = await db.select().from(schema.products);
      if (rows.length > 0)
        return rows.map((r) => ({
          ...r,
          avgCostPrice: effectiveAvg(r),
          inventoryValue: r.inventoryValue ?? 0,
          type: r.type as Product["type"],
        }));
    } catch { /* seed */ }
  }
  return seedProducts();
}

export async function loadBom(): Promise<BomRow[]> {
  if (db) {
    try {
      const rows = await db.select().from(schema.billOfMaterials);
      if (rows.length > 0) return rows.map((r) => ({ productId: r.productId, materialId: r.materialId, qty: r.qty }));
    } catch { /* seed */ }
  }
  return S.bom as BomRow[];
}

export async function loadStock(): Promise<StockRow[]> {
  const products = await loadProducts();
  const byId = new Map(products.map((p) => [p.id, p]));
  if (db) {
    try {
      const rows = await db.select().from(schema.stockItems);
      if (rows.length > 0)
        return rows.map((r) => {
          const p = byId.get(r.productId);
          return { productId: r.productId, productName: p?.name ?? r.productId, type: p?.type ?? "", unit: p?.unit ?? "pcs", qty: r.qty, minStock: p?.minStock ?? 0, costPrice: p?.costPrice ?? 0, avgCostPrice: p?.avgCostPrice ?? 0, warehouse: r.warehouse };
        });
    } catch { /* seed */ }
  }
  return S.stock.map((s) => {
    const p = byId.get(s.productId);
    return { productId: s.productId, productName: p?.name ?? s.productId, type: p?.type ?? "", unit: p?.unit ?? "pcs", qty: s.qty, minStock: p?.minStock ?? 0, costPrice: p?.costPrice ?? 0, avgCostPrice: p?.avgCostPrice ?? 0, warehouse: s.warehouse };
  });
}

export async function loadStockMoves(): Promise<StockMove[]> {
  if (db) {
    try {
      const rows = await db.select().from(schema.stockMoves);
      if (rows.length > 0) return rows.map((r) => ({ productId: r.productId, type: r.type as "masuk" | "keluar", qty: r.qty, refType: r.refType, refId: r.refId, note: r.note }));
    } catch { /* seed */ }
  }
  return S.stockMoves as StockMove[];
}

export async function loadEmployees(): Promise<Employee[]> {
  if (db) {
    try {
      const rows = await db.select().from(schema.employees);
      if (rows.length > 0) return rows.map((r) => ({ ...r, isSales: r.isSales ?? false, salesTeam: r.salesTeam ?? "" })) as Employee[];
    } catch { /* seed */ }
  }
  return (S.employees as Employee[]).map((e) => ({
    ...e,
    isSales: e.isSales ?? (e.position.toLowerCase().includes("sales") || e.roleName === "Marketing & Sales"),
  }));
}

const LEAD_SORT_COLUMNS = {
  id: schema.leads.id,
  nama: schema.leads.name,
  sumber: schema.leads.source,
  tahap: schema.leads.stage,
  nilai: schema.leads.value,
  tanggal: schema.leads.createdAt,
} as const;

function toLeadRow(row: typeof schema.leads.$inferSelect): Lead {
  return {
    id: row.id,
    name: row.name,
    source: row.source,
    phone: row.phone,
    contactHandle: row.contactHandle ?? "",
    email: row.email,
    address: row.address,
    notes: row.notes,
    stage: row.stage,
    value: row.value,
    campaignId: row.campaignId ?? "",
    customerId: row.customerId ?? "",
    salesEmployeeId: row.salesEmployeeId ?? null,
    salesNoSales: row.salesNoSales ?? false,
    referredByCustomerId: row.referredByCustomerId ?? null,
    createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : String(row.createdAt ?? ""),
    category: row.category ?? (row.customerId && row.customerId !== "CUST-RETAIL" ? "eksisting" : "new"),
    opportunitySource: row.opportunitySource ?? "datang_sendiri",
    opportunityType: row.opportunityType ?? "order_baru",
    activityId: row.activityId ?? "",
    activitySubType: row.activitySubType ?? "",
    productId: row.productId ?? "",
    verificationStatus: row.verificationStatus ?? "terverifikasi",
    touchType: row.touchType ?? "non_personal",
    followUpDate: row.followUpDate ?? "",
    lostReason: row.lostReason ?? "",
  };
}

/** Urutkan lead di memori dengan aturan yang sama seperti ORDER BY di database (dipakai mode seed). */
function sortLeads(leads: Lead[], sort: LeadSortKey, dir: SortDir): Lead[] {
  const m = dir === "asc" ? 1 : -1;
  const str = (a: string, b: string) => a.localeCompare(b, "id");
  return [...leads].sort((a, b) => {
    let c = 0;
    if (sort === "nilai") c = a.value - b.value;
    else if (sort === "tanggal") c = str(a.createdAt, b.createdAt);
    else if (sort === "nama") c = str(a.name, b.name);
    else if (sort === "sumber") c = str(a.source, b.source);
    else if (sort === "tahap") c = str(a.stage, b.stage);
    else c = str(a.id, b.id);
    return c * m || str(a.id, b.id);
  });
}

/**
 * Muat lead dengan sortir DI SERVER (ORDER BY di query) — bukan hanya
 * baris yang tampil di halaman. Default: tanggal terbaru dulu
 * (createdAt menurun). Kunci kedua id supaya urutan stabil bila nilainya sama.
 */
export async function loadLeads(opts?: { sort?: LeadSortKey; dir?: SortDir }): Promise<Lead[]> {
  const sort = opts?.sort ?? "tanggal";
  const dir = opts?.dir ?? "desc";
  if (db) {
    try {
      await ensureAwarenessSchema();
      const col = LEAD_SORT_COLUMNS[sort];
      const rows = await db
        .select()
        .from(schema.leads)
        .orderBy(dir === "asc" ? asc(col) : desc(col), asc(schema.leads.id));
      if (rows.length > 0) return rows.map(toLeadRow);
    } catch { /* seed */ }
  }
  const seed = (S.leads as (Omit<Lead, "createdAt" | "contactHandle" | "salesEmployeeId" | "salesNoSales" | "referredByCustomerId"> & { createdAt?: string; contactHandle?: string; salesEmployeeId?: string | null; salesNoSales?: boolean; referredByCustomerId?: string | null })[]).map((l) => ({
    ...l,
    contactHandle: l.contactHandle ?? "",
    salesEmployeeId: l.salesEmployeeId ?? null,
    salesNoSales: l.salesNoSales ?? false,
    referredByCustomerId: l.referredByCustomerId ?? null,
    createdAt: l.createdAt ?? "",
    category: l.customerId ? "eksisting" : "new",
    opportunitySource: l.campaignId ? "program_marketing" : "datang_sendiri",
    opportunityType: l.customerId ? "beli_lagi" : "order_baru",
    activityId: "",
    productId: "",
    verificationStatus: "terverifikasi",
    touchType: "non_personal",
    followUpDate: "",
    lostReason: "",
  }));
  return sortLeads(seed, sort, dir);
}

export async function loadCampaigns(): Promise<Campaign[]> {
  if (db) {
    try {
      const rows = await db.select().from(schema.campaigns);
      if (rows.length > 0) return rows.map((r) => ({ ...r, targetOmzet: r.targetOmzet ?? 0 })) as Campaign[];
    } catch { /* seed */ }
  }
  return (S.campaigns as Campaign[]).map((c) => ({ ...c, targetOmzet: c.targetOmzet ?? 0 }));
}

export async function loadTargets(): Promise<SalesTarget[]> {
  if (db) {
    try {
      const rows = await db.select().from(schema.salesTargets);
      if (rows.length > 0)
        return rows.map((r) => ({ id: r.id, period: r.period, ownerName: r.ownerName, ownerEmployeeId: r.ownerEmployeeId ?? null, targetScope: r.targetScope ?? "perusahaan", team: r.team ?? "", target: r.target, targetNew: r.targetNew, targetExisting: r.targetExisting }));
    } catch { /* seed */ }
  }
  return (S.salesTargets as (Omit<SalesTarget, "id" | "targetNew" | "targetExisting"> & { targetNew?: number; targetExisting?: number })[]).map((t, i) => ({
    id: i + 1,
    period: t.period,
    ownerName: t.ownerName,
    ownerEmployeeId: null,
    targetScope: "perusahaan",
    target: t.target,
    targetNew: t.targetNew ?? 0,
    targetExisting: t.targetExisting ?? 0,
  }));
}

/** Penjualan kasir. Mode seed: belum ada penjualan POS contoh → []. */
export async function loadPosSales(): Promise<PosSale[]> {
  if (db) {
    try {
      const [sales, items] = await Promise.all([db.select().from(schema.posSales), db.select().from(schema.posSaleItems)]);
      if (sales.length > 0) {
        const unitsBySale = new Map<string, number>();
        for (const it of items) unitsBySale.set(it.posSaleId, (unitsBySale.get(it.posSaleId) ?? 0) + it.qty);
        return sales.map((s) => ({
          id: s.id,
          customerId: s.customerId,
          memberId: s.memberId,
          total: s.total,
          createdAt: s.createdAt instanceof Date ? s.createdAt.toISOString().slice(0, 10) : String(s.createdAt).slice(0, 10),
          salesOrderId: s.salesOrderId,
          invoiceId: s.invoiceId,
          salesEmployeeId: s.salesEmployeeId ?? null,
          salesNoSales: s.salesNoSales ?? false,
          channel: s.channel ?? "Offline/Toko",
          status: s.status ?? "selesai",
          items: items.filter((i) => i.posSaleId === s.id).map((i) => ({ productId: i.productId, productName: productName(i.productId), qty: i.qty, price: i.price, subtotal: i.subtotal })),
          units: unitsBySale.get(s.id) ?? 0,
        }));
      }
    } catch { /* seed */ }
  }
  return [];
}

export async function loadQuotations(): Promise<Quotation[]> {
  if (db) {
    try {
      const qs = await db.select().from(schema.quotations);
      if (qs.length > 0) {
        const [items, customers, leads] = await Promise.all([
          db.select().from(schema.quotationItems),
          db.select().from(schema.customers),
          db.select().from(schema.leads),
        ]);
        const customerNames = new Map(customers.map((c) => [c.id, c.name]));
        const leadNames = new Map(leads.map((l) => [l.id, l.name]));
        return qs.map((q) => ({
          id: q.id,
          customerId: q.customerId ?? "",
          customerName: q.customerId ? (customerNames.get(q.customerId) ?? q.customerId) : q.leadId ? `${leadNames.get(q.leadId) ?? q.leadId} (lead ${q.leadId})` : "—",
          leadId: q.leadId ?? "",
          salesEmployeeId: q.salesEmployeeId ?? null,
          salesNoSales: q.salesNoSales ?? false,
          status: q.status,
          validUntil: q.validUntil,
          total: q.total,
          notes: q.notes,
          channel: q.channel ?? "",
          items: items.filter((i) => i.quotationId === q.id).map((i) => ({ productId: i.productId, productName: productName(i.productId), qty: i.qty, price: i.price, subtotal: i.subtotal })),
        }));
      }
    } catch { /* seed */ }
  }
  return S.quotations.map((q) => ({ id: q.id, customerId: q.customerId, customerName: customerName(q.customerId), leadId: q.leadId, salesEmployeeId: null, salesNoSales: false, status: q.status, validUntil: q.validUntil, total: q.total, notes: q.notes, items: docItems(q.items) }));
}

export async function loadSalesOrders(): Promise<SalesOrder[]> {
  if (db) {
    try {
      const sos = await db.select().from(schema.salesOrders);
      if (sos.length > 0) {
        const items = await db.select().from(schema.salesOrderItems);
        return sos.map((so) => ({
          id: so.id,
          customerId: so.customerId,
          customerName: customerName(so.customerId),
          quotationId: so.quotationId ?? "",
          leadId: so.leadId ?? "",
          salesEmployeeId: so.salesEmployeeId ?? null,
          salesNoSales: so.salesNoSales ?? false,
          status: so.status,
          total: so.total,
          deliveryDate: so.deliveryDate,
          channel: so.channel ?? "",
          createdAt: so.createdAt instanceof Date ? so.createdAt.toISOString().slice(0, 10) : String(so.createdAt).slice(0, 10),
          items: items.filter((i) => i.salesOrderId === so.id).map((i) => ({ productId: i.productId, productName: productName(i.productId), qty: i.qty, price: i.price, subtotal: i.subtotal })),
        }));
      }
    } catch { /* seed */ }
  }
  return S.salesOrders.map((so) => ({ id: so.id, customerId: so.customerId, customerName: customerName(so.customerId), quotationId: so.quotationId, leadId: "", salesEmployeeId: null, salesNoSales: false, status: so.status, total: so.total, deliveryDate: so.deliveryDate, createdAt: "", items: docItems(so.items) }));
}

export async function loadPurchaseOrders(): Promise<PurchaseOrder[]> {
  if (db) {
    try {
      const pos = await db.select().from(schema.purchaseOrders);
      if (pos.length > 0) {
        const items = await db.select().from(schema.purchaseOrderItems);
        return pos.map((po) => ({
          id: po.id,
          supplierId: po.supplierId,
          supplierName: supplierName(po.supplierId),
          status: po.status,
          total: po.total,
          dueDate: po.dueDate,
          items: items.filter((i) => i.purchaseOrderId === po.id).map((i) => ({ productId: i.productId, productName: productName(i.productId), qty: i.qty, price: i.price, subtotal: i.subtotal })),
        }));
      }
    } catch { /* seed */ }
  }
  return S.purchaseOrders.map((po) => ({ id: po.id, supplierId: po.supplierId, supplierName: supplierName(po.supplierId), status: po.status, total: po.total, dueDate: po.dueDate, items: docItems(po.items) }));
}

export async function loadPlans(): Promise<ProductionPlan[]> {
  if (db) {
    try {
      const rows = await db.select().from(schema.productionPlans);
      if (rows.length > 0) return rows.map((r) => ({ id: r.id, productId: r.productId, productName: productName(r.productId), qty: r.qty, week: r.week, status: r.status }));
    } catch { /* seed */ }
  }
  return S.productionPlans.map((p) => ({ ...p, productName: productName(p.productId) }));
}

export async function loadWorkOrders(): Promise<WorkOrder[]> {
  if (db) {
    try {
      const rows = await db.select().from(schema.workOrders);
      if (rows.length > 0) return rows.map((r) => ({ id: r.id, salesOrderId: r.salesOrderId, productId: r.productId, productName: productName(r.productId), qtyTarget: r.qtyTarget, qtyDone: r.qtyDone, status: r.status, dueDate: r.dueDate }));
    } catch { /* seed */ }
  }
  return S.workOrders.map((w) => ({ ...w, productName: productName(w.productId) }));
}

export async function loadQc(): Promise<QcRow[]> {
  if (db) {
    try {
      const rows = await db.select().from(schema.qcChecks);
      if (rows.length > 0) return rows.map((r) => ({ workOrderId: r.workOrderId, qtyPass: r.qtyPass, qtyRework: r.qtyRework, qtyReject: r.qtyReject, notes: r.notes }));
    } catch { /* seed */ }
  }
  return S.qcChecks as QcRow[];
}

export async function loadDeliveries(): Promise<Delivery[]> {
  const sos = await loadSalesOrders();
  const soCustomer = new Map(sos.map((s) => [s.id, s.customerName]));
  if (db) {
    try {
      const rows = await db.select().from(schema.deliveries);
      if (rows.length > 0) return rows.map((r) => ({ id: r.id, salesOrderId: r.salesOrderId, customerName: soCustomer.get(r.salesOrderId) ?? "", status: r.status, deliveredAt: r.deliveredAt, notes: r.notes }));
    } catch { /* seed */ }
  }
  return S.deliveries.map((d) => ({ ...d, customerName: soCustomer.get(d.salesOrderId) ?? "" }));
}

export async function loadCoa(): Promise<CoaRow[]> {
  if (db) {
    try {
      const rows = await db.select().from(schema.chartOfAccounts);
      if (rows.length > 0)
        return rows.map((r) => ({ id: r.id, code: r.code, name: r.name, groupCode: r.groupCode, groupName: r.groupName, normal: r.normal as "debit" | "kredit", isActive: r.isActive }));
    } catch { /* seed */ }
  }
  return COA_SEED.map((a, i) => ({ id: i + 1, code: a.code, name: a.name, groupCode: a.groupCode, groupName: a.groupName, normal: a.normal, isActive: true }));
}

export async function loadJournals(): Promise<JournalView[]> {
  if (db) {
    try {
      const entries = await db.select().from(schema.journalEntries);
      if (entries.length > 0) {
        const lines = await db.select().from(schema.journalLines);
        const accounts = await db.select().from(schema.chartOfAccounts);
        const byId = new Map(accounts.map((a) => [a.id, a]));
        return entries.map((e) => ({
          id: e.id,
          date: e.date,
          sourceType: e.sourceType,
          sourceId: e.sourceId,
          description: e.description,
          status: e.status,
          lines: lines.filter((l) => l.entryId === e.id).map((l) => {
            const a = byId.get(l.accountId);
            return { accountCode: a?.code ?? "?", accountName: a?.name ?? "?", debit: l.debit, kredit: l.kredit };
          }),
        }));
      }
    } catch { /* seed */ }
  }
  return S.journals.map((j) => ({
    id: j.id,
    date: j.date,
    sourceType: j.sourceType,
    sourceId: j.sourceId,
    description: j.description,
    status: "posted",
    lines: j.lines.map((l) => ({ accountCode: l.account, accountName: accountName(l.account), debit: l.debit, kredit: l.kredit })),
  }));
}

export async function loadCashAccounts(): Promise<CashAccount[]> {
  if (db) {
    try {
      const rows = await db.select().from(schema.cashAccounts);
      if (rows.length > 0) return rows.map((r) => ({ id: r.id, name: r.name, type: r.type, balance: r.balance }));
    } catch { /* seed */ }
  }
  return S.cashAccounts.map((c, i) => ({ id: i + 1, name: c.name, type: c.type, balance: c.balance }));
}

export async function loadCashTx(): Promise<CashTx[]> {
  if (db) {
    try {
      const rows = await db.select().from(schema.cashTransactions);
      const accounts = await db.select().from(schema.cashAccounts);
      if (rows.length > 0)
        return rows.map((r) => ({ id: r.id, accountName: accounts.find((a) => a.id === r.accountId)?.name ?? "", type: r.type as "masuk" | "keluar", amount: r.amount, description: r.description, refType: r.refType, refId: r.refId, reversedBy: r.reversedBy ?? "" }));
    } catch { /* seed */ }
  }
  return S.cashTransactions as CashTx[];
}

export async function loadReceivables(): Promise<Receivable[]> {
  if (db) {
    try {
      const [rows, rets] = await Promise.all([db.select().from(schema.receivables), db.select().from(schema.salesReturns)]);
      if (rows.length > 0) return rows.map((r) => ({
        id: r.id, customerId: r.customerId, customerName: customerName(r.customerId), salesOrderId: r.salesOrderId,
        amount: r.amount, paid: r.paid, dueDate: r.dueDate, status: r.status, invoiceDate: r.invoiceDate || "",
        createdAt: r.createdAt instanceof Date ? r.createdAt.toISOString().slice(0, 10) : String(r.createdAt ?? "").slice(0, 10),
        returnedAmount: rets.filter((x) => x.status === "selesai" && (x.invoiceId === r.id || (r.salesOrderId && x.salesOrderId === r.salesOrderId && !x.posSaleId))).reduce((a, x) => a + x.refundTotal, 0),
      }));
    } catch { /* seed */ }
  }
  // Seed: tanggal faktur = tanggal kirim nyata DO-nya (sama seperti backfill migrasi 0007).
  const doDateBySo = new Map(S.deliveries.map((d) => [d.salesOrderId, d.deliveredAt]));
  return S.receivables.map((r) => ({ ...r, customerName: customerName(r.customerId), invoiceDate: doDateBySo.get(r.salesOrderId) ?? "" }));
}

/** Retur penjualan (semua status; hitungan target memakai yang "selesai"). */
export async function loadSalesReturns(): Promise<SalesReturnRow[]> {
  if (db) {
    try {
      const rows = await db.select().from(schema.salesReturns);
      return rows.map((r) => ({
        id: r.id,
        customerId: r.customerId,
        salesOrderId: r.salesOrderId,
        posSaleId: r.posSaleId ?? "",
        invoiceId: r.invoiceId,
        refundTotal: r.refundTotal,
        status: r.status,
        createdAt: r.createdAt instanceof Date ? dateInJakarta(r.createdAt) : String(r.createdAt ?? "").slice(0, 10),
      }));
    } catch { /* seed */ }
  }
  return [];
}

export async function loadPayables(): Promise<Payable[]> {
  if (db) {
    try {
      const [rows, rets] = await Promise.all([db.select().from(schema.payables), db.select().from(schema.purchaseReturns)]);
      if (rows.length > 0) return rows.map((r) => ({
        id: r.id, supplierId: r.supplierId, supplierName: supplierName(r.supplierId), purchaseOrderId: r.purchaseOrderId,
        amount: r.amount, paid: r.paid, dueDate: r.dueDate, status: r.status,
        returnedAmount: rets.filter((x) => x.status === "selesai" && x.purchaseOrderId === r.purchaseOrderId).reduce((a, x) => a + x.total, 0),
      }));
    } catch { /* seed */ }
  }
  return S.payables.map((p) => ({ ...p, supplierName: supplierName(p.supplierId) }));
}

/** Dokumen pembalik REV-xxx, terbaru dulu (history asal + pembalik). */
export async function loadReversals(): Promise<ReversalRow[]> {
  if (!db) return [];
  try {
    const rows = await db.select().from(schema.reversals);
    return rows
      .sort((a, b) => b.id.localeCompare(a.id))
      .map((r) => ({
        id: r.id, kind: r.kind, refType: r.refType, refId: r.refId, amount: r.amount,
        reason: r.reason, status: r.status, requestedBy: r.requestedBy, decidedBy: r.decidedBy,
        journalId: r.journalId,
        createdAt: r.createdAt instanceof Date ? dateInJakarta(r.createdAt) : String(r.createdAt ?? "").slice(0, 10),
      }));
  } catch { return []; }
}

/** Nilai retur selesai per lead (lewat SO asal) — rapot campaign berkurang satu kali. */
export async function loadReturnValueByLead(): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  if (!db) return out;
  try {
    const [rets, sos] = await Promise.all([db.select().from(schema.salesReturns), db.select().from(schema.salesOrders)]);
    const leadBySo = new Map(sos.filter((x) => x.leadId).map((x) => [x.id, x.leadId as string]));
    for (const r of rets) {
      if (r.status !== "selesai" || !r.salesOrderId) continue;
      const leadId = leadBySo.get(r.salesOrderId);
      if (leadId) out.set(leadId, (out.get(leadId) ?? 0) + r.refundTotal);
    }
  } catch { /* kosong */ }
  return out;
}

export async function loadBudgets(): Promise<BudgetRow[]> {
  if (db) {
    try {
      const rows = await db.select().from(schema.budgets);
      const accounts = await db.select().from(schema.chartOfAccounts);
      if (rows.length > 0)
        return rows.map((r) => ({ period: r.period, accountCode: accounts.find((a) => a.id === r.accountId)?.code ?? "", accountName: accounts.find((a) => a.id === r.accountId)?.name ?? "", amount: r.amount }));
    } catch { /* seed */ }
  }
  return S.budgets.map((b) => ({ period: b.period, accountCode: b.accountCode, accountName: accountName(b.accountCode), amount: b.amount }));
}

export async function loadAssets(): Promise<FixedAsset[]> {
  if (db) {
    try {
      const rows = await db.select().from(schema.fixedAssets);
      if (rows.length > 0) return rows.map((r) => ({ id: r.id, name: r.name, purchaseDate: r.purchaseDate, cost: r.cost, usefulLifeMonths: r.usefulLifeMonths, bookValue: r.bookValue, code: r.code ?? "", purchaseOrderId: r.purchaseOrderId ?? "", supplierId: r.supplierId ?? "", status: r.status ?? "aktif", accumulatedDepreciation: r.accumulatedDepreciation ?? 0, location: r.location ?? "", custodianEmployeeId: r.custodianEmployeeId ?? null, lastDepreciationPeriod: r.lastDepreciationPeriod ?? "" }));
    } catch { /* seed */ }
  }
  return S.fixedAssets as FixedAsset[];
}

export async function loadOpenings(): Promise<JobOpening[]> {
  if (db) {
    try {
      const rows = await db.select().from(schema.jobOpenings);
      if (rows.length > 0) return rows.map((r) => ({ id: r.id, title: r.title, department: r.department, status: r.status, applicantsCount: r.applicantsCount }));
    } catch { /* seed */ }
  }
  return S.jobOpenings as JobOpening[];
}

export async function loadAttendance(): Promise<AttendanceRow[]> {
  if (db) {
    try {
      const rows = await db.select().from(schema.attendance);
      if (rows.length > 0) return rows.map((r) => ({ id: r.id, employeeId: r.employeeId, employeeName: employeeName(r.employeeId), date: r.date, status: r.status, note: r.note }));
    } catch { /* seed */ }
  }
  return S.attendance.map((a, i) => ({ id: i + 1, ...a, employeeName: employeeName(a.employeeId) }));
}

export async function loadLeave(): Promise<LeaveRow[]> {
  if (db) {
    try {
      const rows = await db.select().from(schema.leaveRequests);
      if (rows.length > 0) return rows.map((r) => ({ id: r.id, employeeId: r.employeeId, employeeName: employeeName(r.employeeId), startDate: r.startDate, endDate: r.endDate, days: r.days, reason: r.reason, status: r.status }));
    } catch { /* seed */ }
  }
  return S.leaveRequests.map((l, i) => ({ id: i + 1, ...l, employeeName: employeeName(l.employeeId) }));
}

export async function loadPayrollRuns(): Promise<PayrollRun[]> {
  if (db) {
    try {
      const rows = await db.select().from(schema.payrollRuns);
      if (rows.length > 0) return rows.map((r) => ({ id: r.id, period: r.period, status: r.status, totalGross: r.totalGross, totalNet: r.totalNet }));
    } catch { /* seed */ }
  }
  return S.payrollRuns as PayrollRun[];
}

export async function loadPayrollLines(): Promise<PayrollLine[]> {
  if (db) {
    try {
      const rows = await db.select().from(schema.payrollLines);
      if (rows.length > 0) return rows.map((r) => ({ runId: r.runId, employeeId: r.employeeId, employeeName: employeeName(r.employeeId), gross: r.gross, bpjs: r.bpjs, pph21: r.pph21, net: r.net }));
    } catch { /* seed */ }
  }
  return S.payrollLines.map((l) => ({ ...l, employeeName: employeeName(l.employeeId) }));
}

export async function loadKpi(): Promise<KpiRow[]> {
  if (db) {
    try {
      const rows = await db.select().from(schema.kpiScores);
      if (rows.length > 0) return rows.map((r) => ({ employeeId: r.employeeId, employeeName: employeeName(r.employeeId), period: r.period, indicator: r.indicator, target: r.target, actual: r.actual, score: r.score }));
    } catch { /* seed */ }
  }
  return S.kpiScores.map((k) => ({ ...k, employeeName: employeeName(k.employeeId) }));
}

export async function loadTrainings(): Promise<TrainingRow[]> {
  if (db) {
    try {
      const rows = await db.select().from(schema.trainings);
      if (rows.length > 0) return rows.map((r) => ({ employeeId: r.employeeId, employeeName: employeeName(r.employeeId), title: r.title, date: r.date, cost: r.cost, status: r.status }));
    } catch { /* seed */ }
  }
  return S.trainings.map((t) => ({ ...t, employeeName: employeeName(t.employeeId) }));
}

export async function loadAudit(): Promise<AuditRow[]> {
  if (db) {
    try {
      const rows = await db.select().from(schema.auditLogs);
      if (rows.length > 0) return rows.map((r) => ({ id: r.id, actor: r.actor, actorRole: r.actorRole ?? "", menu: r.menu ?? "", entity: r.entity ?? "", action: r.action, note: r.note, beforeValue: r.beforeValue ?? "", afterValue: r.afterValue ?? "", createdAt: r.createdAt instanceof Date ? r.createdAt.toISOString() : String(r.createdAt ?? "") }));
    } catch { /* seed */ }
  }
  return S.auditLogs as AuditRow[];
}


export const DEFAULT_STREAMS: IncomeStream[] = [
  { id: "STR-UTAMA", name: "Produk Utama", kind: "template", active: true, sortOrder: 1 },
  { id: "STR-SAMPINGAN", name: "Produk Sampingan", kind: "template", active: true, sortOrder: 2 },
  { id: "STR-BRAND-LAIN", name: "Brand Lain yang Baru", kind: "template", active: true, sortOrder: 3 },
  { id: "STR-RESIDUAL", name: "Residual / Pendapatan Lain-lain", kind: "residual", active: false, sortOrder: 4 },
];
export async function loadIncomeStreams(): Promise<IncomeStream[]> {
  if (db) { try { const rows = await db.select().from(schema.incomeStreams); if (rows.length) return rows.sort((a,b)=>a.sortOrder-b.sortOrder); } catch {} }
  return DEFAULT_STREAMS;
}
export async function loadStreamTargets(): Promise<StreamTarget[]> {
  if (db) { try { return await db.select().from(schema.streamTargets); } catch {} }
  return [];
}
export async function loadCampaignChannels(): Promise<CampaignChannel[]> {
  if (db) { try { return await db.select().from(schema.campaignChannels); } catch {} }
  return [];
}
export async function loadMarketingActivities(): Promise<MarketingActivity[]> {
  if (db) { try {
    const [rows, channelRows] = await Promise.all([
      // Screenshot versi jelas sengaja tidak ikut dimuat di daftar/
      // dashboard (hanya thumbnail ringan); versi jelas dimuat
      // terpisah lewat /api/aktivitas-screenshot/[id] saat diklik.
      db.select({
        id: schema.marketingActivities.id,
        name: schema.marketingActivities.name,
        category: schema.marketingActivities.category,
        campaignId: schema.marketingActivities.campaignId,
        channel: schema.marketingActivities.channel,
        activityType: schema.marketingActivities.activityType,
        cost: schema.marketingActivities.cost,
        notes: schema.marketingActivities.notes,
        contentUrl: schema.marketingActivities.contentUrl,
        screenshotThumb: schema.marketingActivities.screenshotThumb,
        createdAt: schema.marketingActivities.createdAt,
      }).from(schema.marketingActivities),
      db.select().from(schema.marketingActivityChannels).catch(() => []),
    ]);
    return rows.map((r) => {
      const mine = channelRows.filter((c) => c.activityId === r.id);
      const channels: MarketingActivityChannel[] = mine.length
        ? mine.map((c) => ({ channel: c.channel, types: c.activityTypes.split(",").map((t) => t.trim()).filter(Boolean), cost: c.cost }))
        : [{ channel: r.channel, types: r.activityType ? [r.activityType] : [], cost: r.cost }];
      return { id: r.id, name: r.name, category: r.category, campaignId: r.campaignId ?? "", channel: channels.map((c) => c.channel).join(", "), activityType: channels.flatMap((c) => c.types).join(", "), cost: channels.reduce((sum, c) => sum + c.cost, 0), notes: r.notes, createdAt: r.createdAt instanceof Date ? r.createdAt.toISOString() : String(r.createdAt ?? ""), channels, contentUrl: r.contentUrl ?? "", screenshotThumb: r.screenshotThumb ?? "" };
    });
  } catch {} }
  return [];
}
export async function loadActivityTypes(): Promise<ActivityType[]> {
  if (db) { try { const rows = await db.select().from(schema.activityTypes); if (rows.length) return rows; } catch {} }
  return [];
}
export async function loadLeadTouches(): Promise<LeadTouch[]> {
  if (db) { try { const rows = await db.select().from(schema.leadTouches); return rows.map(r=>({id:r.id,leadId:r.leadId,channel:r.channel,campaignId:r.campaignId??"",activityId:r.activityId??"",note:r.note,createdAt:r.createdAt instanceof Date?r.createdAt.toISOString():String(r.createdAt??"")})); } catch {} }
  return [];
}
export async function loadMarketingLeadTargets(): Promise<{period:string;targetNew:number;targetExisting:number}[]> {
  if (db) { try { return await db.select().from(schema.marketingLeadTargets); } catch {} }
  return [];
}
export async function loadOtherIncome(): Promise<OtherIncome[]> {
  if (db) { try { const rows=await db.select().from(schema.otherIncomeTransactions); return rows.map(r=>({id:r.id,date:r.date,description:r.description,amount:r.amount,streamId:r.streamId??"",journalEntryId:r.journalEntryId})); } catch {} }
  return [];
}
export async function loadAssetMaintenance(): Promise<AssetMaintenance[]> {
  if (db) { try { const [rows,parts]=await Promise.all([db.select().from(schema.assetMaintenance),db.select().from(schema.assetMaintenanceParts)]);
    return rows.map(r=>({id:r.id,assetId:r.assetId,date:r.date,technicianEmployeeId:r.technicianEmployeeId??"",description:r.description,cost:r.cost,status:r.status,parts:parts.filter(x=>x.maintenanceId===r.id).map(x=>({productId:x.productId,qty:x.qty,cost:x.cost}))})); } catch {} }
  return [];
}
export async function loadProjects(): Promise<Project[]> {
  if (db) { try { const rows=await db.select().from(schema.projects); return rows.map(r=>({id:r.id,name:r.name,customerId:r.customerId??"",managerEmployeeId:r.managerEmployeeId??"",status:r.status,budget:r.budget,startDate:r.startDate,endDate:r.endDate,notes:r.notes})); } catch {} }
  return [];
}
export async function loadProjectTasks(): Promise<ProjectTask[]> {
  if (db) { try { const rows=await db.select().from(schema.projectTasks); return rows.map(r=>({id:r.id,projectId:r.projectId,title:r.title,assigneeEmployeeId:r.assigneeEmployeeId??"",status:r.status,dueDate:r.dueDate,progress:r.progress})); } catch {} }
  return [];
}
export async function loadModuleActivations(): Promise<ModuleActivation[]> {
  if (db) { try { const rows=await db.select().from(schema.moduleActivations); if(rows.length) return rows.map(r=>({moduleKey:r.moduleKey,active:r.active})); } catch {} }
  return [];
}

// ── Laporan keuangan (dihitung dari jurnal — bukan input manual) ───────

export type AccountBalance = { code: string; name: string; groupCode: string; groupName: string; normal: "debit" | "kredit"; balance: number };

export function accountBalances(journals: JournalView[]): AccountBalance[] {
  const map = new Map<string, AccountBalance>();
  for (const a of COA_SEED) {
    map.set(a.code, { code: a.code, name: a.name, groupCode: a.groupCode, groupName: a.groupName, normal: a.normal, balance: 0 });
  }
  for (const j of journals) {
    for (const l of j.lines) {
      const acc = map.get(l.accountCode);
      if (!acc) continue;
      // Saldo = sisi normal dikurangi sisi lawan.
      acc.balance += acc.normal === "debit" ? l.debit - l.kredit : l.kredit - l.debit;
    }
  }
  return [...map.values()];
}

export function profitLoss(journals: JournalView[]) {
  const bal = accountBalances(journals);
  const sum = (prefix: string) => bal.filter((a) => a.groupCode === prefix).reduce((s, a) => s + a.balance, 0);
  const pendapatan = sum("4xxxx") + bal.filter((a) => a.groupCode === "7xxxx" && a.normal === "kredit").reduce((s, a) => s + a.balance, 0);
  const hpp = sum("5xxxx");
  const beban = sum("6xxxx") + bal.filter((a) => a.groupCode === "7xxxx" && a.normal === "debit").reduce((s, a) => s + a.balance, 0);
  const labaKotor = pendapatan - hpp;
  const labaBersih = labaKotor - beban;
  return { pendapatan, hpp, labaKotor, beban, labaBersih, byGroup: bal };
}

export function balanceSheet(journals: JournalView[]) {
  const bal = accountBalances(journals);
  const sum = (prefix: string) => bal.filter((a) => a.groupCode === prefix).reduce((s, a) => s + a.balance, 0);
  const pl = profitLoss(journals);
  // Aset: akun normal kredit di kelompok 1xxxx adalah kontra-aset
  // (Akumulasi Penyusutan 1502) — mengurangi aset, bukan menambah.
  const aset = bal
    .filter((a) => a.groupCode === "1xxxx")
    .reduce((s, a) => s + (a.normal === "debit" ? a.balance : -a.balance), 0);
  const kewajiban = sum("2xxxx");
  const ekuitas = sum("3xxxx") + pl.labaBersih;
  return { aset, kewajiban, ekuitas, labaBerjalan: pl.labaBersih, balanced: aset === kewajiban + ekuitas, byGroup: bal };
}

/** Umur tunggakan (hari lewat jatuh tempo); negatif = belum jatuh tempo. */
export function daysOverdue(dueDate: string): number {
  if (!dueDate) return 0;
  const due = new Date(`${dueDate}T00:00:00`);
  const now = new Date();
  return Math.floor((now.getTime() - due.getTime()) / 86400000);
}
