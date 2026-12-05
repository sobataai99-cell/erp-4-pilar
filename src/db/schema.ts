import {
  boolean,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  unique,
} from "drizzle-orm/pg-core";

/**
 * ERP 4 Pilar — skema Postgres (Neon, region Singapore).
 * Satu perusahaan contoh (company_id = 1) untuk produk awal; semua tabel
 * membawa company_id supaya data tiap klien tidak tercampur (multi-tenant).
 *
 * Uang disimpan sebagai integer rupiah. Jumlah barang sebagai integer.
 * Jurnal memakai double-entry: tiap journal_entries harus seimbang
 * (total debit = total kredit di journal_lines).
 */

// ── Kerangka (dari konfigurator lama, tambah company_id) ────────────────

export const companies = pgTable("companies", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  industry: text("industry").notNull().default(""),
  stage: text("stage").notNull().default(""),
  notes: text("notes").notNull().default(""),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const modules = pgTable("modules", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id")
    .notNull()
    .references(() => companies.id),
  pillar: text("pillar", {
    enum: ["marketing", "produksi", "finansial", "hr"],
  }).notNull(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  /** Langkah-langkah workflow modul, urut. */
  workflow: jsonb("workflow").notNull().default([]),
  /** Apa yang diserahkan modul ini ke pilar lain saat selesai. */
  outputs: text("outputs").notNull().default(""),
  isStandard: boolean("is_standard").notNull().default(true),
  enabled: boolean("enabled").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const roles = pgTable("roles", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id")
    .notNull()
    .references(() => companies.id),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  isStandard: boolean("is_standard").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const permissions = pgTable(
  "permissions",
  {
    id: serial("id").primaryKey(),
    companyId: integer("company_id")
      .notNull()
      .references(() => companies.id),
    roleId: integer("role_id")
      .notNull()
      .references(() => roles.id),
    moduleId: integer("module_id")
      .notNull()
      .references(() => modules.id),
    level: text("level", {
      enum: ["none", "lihat", "kelola", "approve", "penuh"],
    })
      .notNull()
      .default("none"),
  },
  (t) => [unique("permissions_company_role_module_unique").on(t.companyId, t.roleId, t.moduleId)],
);

// ── Master data ─────────────────────────────────────────────────────────

export const customers = pgTable("customers", {
  id: text("id").primaryKey(), // CUST-001
  companyId: integer("company_id")
    .notNull()
    .references(() => companies.id),
  name: text("name").notNull(),
  contact: text("contact").notNull().default(""),
  phone: text("phone").notNull().default(""),
  email: text("email").notNull().default(""),
  address: text("address").notNull().default(""),
  source: text("source").notNull().default(""),
  notes: text("notes").notNull().default(""),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const suppliers = pgTable("suppliers", {
  id: text("id").primaryKey(), // SUP-001
  companyId: integer("company_id")
    .notNull()
    .references(() => companies.id),
  name: text("name").notNull(),
  contact: text("contact").notNull().default(""),
  phone: text("phone").notNull().default(""),
  email: text("email").notNull().default(""),
  address: text("address").notNull().default(""),
  leadTimeDays: integer("lead_time_days").notNull().default(0),
  notes: text("notes").notNull().default(""),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

/** Produk jadi, bahan baku, dan jasa. Satu daftar induk dipakai semua pilar. */
export const products = pgTable("products", {
  id: text("id").primaryKey(), // PRD-MEJA-01
  companyId: integer("company_id")
    .notNull()
    .references(() => companies.id),
  name: text("name").notNull(),
  type: text("type", { enum: ["barang_jadi", "bahan", "jasa"] }).notNull(),
  unit: text("unit").notNull().default("pcs"),
  salePrice: integer("sale_price").notNull().default(0), // rupiah
  costPrice: integer("cost_price").notNull().default(0), // rupiah (HPP standar / harga beli)
  minStock: integer("min_stock").notNull().default(0),
  notes: text("notes").notNull().default(""),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

/** BOM / resep: 1 produk jadi → bahan + takaran per unit. */
export const billOfMaterials = pgTable("bill_of_materials", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id")
    .notNull()
    .references(() => companies.id),
  productId: text("product_id")
    .notNull()
    .references(() => products.id),
  materialId: text("material_id")
    .notNull()
    .references(() => products.id),
  qty: integer("qty").notNull(),
});

export const stockItems = pgTable("stock_items", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id")
    .notNull()
    .references(() => companies.id),
  productId: text("product_id")
    .notNull()
    .references(() => products.id),
  warehouse: text("warehouse").notNull().default("Gudang Utama"),
  qty: integer("qty").notNull().default(0),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const stockMoves = pgTable("stock_moves", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id")
    .notNull()
    .references(() => companies.id),
  productId: text("product_id")
    .notNull()
    .references(() => products.id),
  type: text("type", { enum: ["masuk", "keluar"] }).notNull(),
  qty: integer("qty").notNull(),
  refType: text("ref_type").notNull().default(""), // PO | WO | DO | opname
  refId: text("ref_id").notNull().default(""),
  note: text("note").notNull().default(""),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const employees = pgTable("employees", {
  id: text("id").primaryKey(), // KRY-001
  companyId: integer("company_id")
    .notNull()
    .references(() => companies.id),
  name: text("name").notNull(),
  position: text("position").notNull().default(""),
  department: text("department").notNull().default(""),
  roleName: text("role_name").notNull().default("Staff / Umum"),
  joinDate: text("join_date").notNull().default(""),
  status: text("status", { enum: ["aktif", "cuti", "keluar"] })
    .notNull()
    .default("aktif"),
  phone: text("phone").notNull().default(""),
  email: text("email").notNull().default(""),
  salary: integer("salary").notNull().default(0), // gaji pokok per bulan (rupiah)
  leaveBalance: integer("leave_balance").notNull().default(12),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// ── Marketing ───────────────────────────────────────────────────────────

export const leads = pgTable("leads", {
  id: text("id").primaryKey(), // LD-001
  companyId: integer("company_id")
    .notNull()
    .references(() => companies.id),
  name: text("name").notNull(),
  source: text("source").notNull().default(""),
  phone: text("phone").notNull().default(""),
  email: text("email").notNull().default(""),
  notes: text("notes").notNull().default(""),
  stage: text("stage", {
    enum: ["baru", "kualifikasi", "penawaran", "negosiasi", "menang", "kalah"],
  })
    .notNull()
    .default("baru"),
  value: integer("value").notNull().default(0), // estimasi nilai (rupiah)
  campaignId: text("campaign_id").notNull().default(""),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const campaigns = pgTable("campaigns", {
  id: text("id").primaryKey(), // CMP-001
  companyId: integer("company_id")
    .notNull()
    .references(() => companies.id),
  name: text("name").notNull(),
  channel: text("channel").notNull().default(""),
  budget: integer("budget").notNull().default(0),
  startDate: text("start_date").notNull().default(""),
  endDate: text("end_date").notNull().default(""),
  status: text("status").notNull().default("Aktif"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const salesTargets = pgTable("sales_targets", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id")
    .notNull()
    .references(() => companies.id),
  period: text("period").notNull(), // mis. 2026-11
  ownerName: text("owner_name").notNull().default(""),
  target: integer("target").notNull().default(0),
});

export const quotations = pgTable("quotations", {
  id: text("id").primaryKey(), // Q-001
  companyId: integer("company_id")
    .notNull()
    .references(() => companies.id),
  customerId: text("customer_id")
    .notNull()
    .references(() => customers.id),
  leadId: text("lead_id").notNull().default(""),
  status: text("status", {
    enum: ["draft", "terkirim", "disetujui", "ditolak"],
  })
    .notNull()
    .default("draft"),
  validUntil: text("valid_until").notNull().default(""),
  total: integer("total").notNull().default(0),
  notes: text("notes").notNull().default(""),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const quotationItems = pgTable("quotation_items", {
  id: serial("id").primaryKey(),
  quotationId: text("quotation_id")
    .notNull()
    .references(() => quotations.id),
  productId: text("product_id")
    .notNull()
    .references(() => products.id),
  qty: integer("qty").notNull(),
  price: integer("price").notNull(),
  subtotal: integer("subtotal").notNull(),
});

export const salesOrders = pgTable("sales_orders", {
  id: text("id").primaryKey(), // SO-001
  companyId: integer("company_id")
    .notNull()
    .references(() => companies.id),
  customerId: text("customer_id")
    .notNull()
    .references(() => customers.id),
  quotationId: text("quotation_id").notNull().default(""),
  status: text("status", {
    enum: ["baru", "diproses", "dikirim", "selesai", "dibatalkan"],
  })
    .notNull()
    .default("baru"),
  total: integer("total").notNull().default(0),
  deliveryDate: text("delivery_date").notNull().default(""),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const salesOrderItems = pgTable("sales_order_items", {
  id: serial("id").primaryKey(),
  salesOrderId: text("sales_order_id")
    .notNull()
    .references(() => salesOrders.id),
  productId: text("product_id")
    .notNull()
    .references(() => products.id),
  qty: integer("qty").notNull(),
  price: integer("price").notNull(),
  subtotal: integer("subtotal").notNull(),
});

// ── Produksi ────────────────────────────────────────────────────────────

export const purchaseOrders = pgTable("purchase_orders", {
  id: text("id").primaryKey(), // PO-001
  companyId: integer("company_id")
    .notNull()
    .references(() => companies.id),
  supplierId: text("supplier_id")
    .notNull()
    .references(() => suppliers.id),
  status: text("status", {
    enum: ["draft", "disetujui", "diterima", "dibatalkan"],
  })
    .notNull()
    .default("draft"),
  total: integer("total").notNull().default(0),
  dueDate: text("due_date").notNull().default(""),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const purchaseOrderItems = pgTable("purchase_order_items", {
  id: serial("id").primaryKey(),
  purchaseOrderId: text("purchase_order_id")
    .notNull()
    .references(() => purchaseOrders.id),
  productId: text("product_id")
    .notNull()
    .references(() => products.id),
  qty: integer("qty").notNull(),
  price: integer("price").notNull(),
  subtotal: integer("subtotal").notNull(),
});

export const productionPlans = pgTable("production_plans", {
  id: text("id").primaryKey(), // PP-001
  companyId: integer("company_id")
    .notNull()
    .references(() => companies.id),
  productId: text("product_id")
    .notNull()
    .references(() => products.id),
  qty: integer("qty").notNull(),
  week: text("week").notNull().default(""),
  status: text("status", { enum: ["rencana", "dijadwalkan", "selesai"] })
    .notNull()
    .default("rencana"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const workOrders = pgTable("work_orders", {
  id: text("id").primaryKey(), // WO-001
  companyId: integer("company_id")
    .notNull()
    .references(() => companies.id),
  salesOrderId: text("sales_order_id").notNull().default(""),
  productId: text("product_id")
    .notNull()
    .references(() => products.id),
  qtyTarget: integer("qty_target").notNull(),
  qtyDone: integer("qty_done").notNull().default(0),
  status: text("status", {
    enum: ["baru", "berjalan", "selesai", "dibatalkan"],
  })
    .notNull()
    .default("baru"),
  dueDate: text("due_date").notNull().default(""),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const qcChecks = pgTable("qc_checks", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id")
    .notNull()
    .references(() => companies.id),
  workOrderId: text("work_order_id")
    .notNull()
    .references(() => workOrders.id),
  qtyPass: integer("qty_pass").notNull().default(0),
  qtyRework: integer("qty_rework").notNull().default(0),
  qtyReject: integer("qty_reject").notNull().default(0),
  notes: text("notes").notNull().default(""),
  checkedAt: timestamp("checked_at").defaultNow().notNull(),
});

export const deliveries = pgTable("deliveries", {
  id: text("id").primaryKey(), // DO-001
  companyId: integer("company_id")
    .notNull()
    .references(() => companies.id),
  salesOrderId: text("sales_order_id")
    .notNull()
    .references(() => salesOrders.id),
  status: text("status", {
    enum: ["disiapkan", "dikirim", "diterima"],
  })
    .notNull()
    .default("disiapkan"),
  deliveredAt: text("delivered_at").notNull().default(""),
  notes: text("notes").notNull().default(""),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// ── Finansial ──────────────────────────────────────────────────────────

export const chartOfAccounts = pgTable("chart_of_accounts", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id")
    .notNull()
    .references(() => companies.id),
  code: text("code").notNull(), // mis. 1101
  name: text("name").notNull(),
  groupCode: text("group_code").notNull(), // 1xxxx..7xxxx
  groupName: text("group_name").notNull(),
  normal: text("normal", { enum: ["debit", "kredit"] }).notNull(),
  isActive: boolean("is_active").notNull().default(true),
});

export const journalEntries = pgTable("journal_entries", {
  id: text("id").primaryKey(), // JE-001
  companyId: integer("company_id")
    .notNull()
    .references(() => companies.id),
  date: text("date").notNull(), // YYYY-MM-DD
  sourceType: text("source_type").notNull().default(""), // SO | PO | payroll | manual | ...
  sourceId: text("source_id").notNull().default(""),
  description: text("description").notNull(),
  status: text("status", { enum: ["draft", "posted"] })
    .notNull()
    .default("posted"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const journalLines = pgTable("journal_lines", {
  id: serial("id").primaryKey(),
  entryId: text("entry_id")
    .notNull()
    .references(() => journalEntries.id),
  accountId: integer("account_id")
    .notNull()
    .references(() => chartOfAccounts.id),
  debit: integer("debit").notNull().default(0),
  kredit: integer("kredit").notNull().default(0),
});

export const cashAccounts = pgTable("cash_accounts", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id")
    .notNull()
    .references(() => companies.id),
  name: text("name").notNull(), // Kas / Bank BCA
  type: text("type", { enum: ["kas", "bank"] }).notNull(),
  balance: integer("balance").notNull().default(0),
});

export const cashTransactions = pgTable("cash_transactions", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id")
    .notNull()
    .references(() => companies.id),
  accountId: integer("account_id")
    .notNull()
    .references(() => cashAccounts.id),
  type: text("type", { enum: ["masuk", "keluar"] }).notNull(),
  amount: integer("amount").notNull(),
  description: text("description").notNull().default(""),
  refType: text("ref_type").notNull().default(""),
  refId: text("ref_id").notNull().default(""),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const receivables = pgTable("receivables", {
  id: text("id").primaryKey(), // INV-001
  companyId: integer("company_id")
    .notNull()
    .references(() => companies.id),
  customerId: text("customer_id")
    .notNull()
    .references(() => customers.id),
  salesOrderId: text("sales_order_id").notNull().default(""),
  amount: integer("amount").notNull(),
  paid: integer("paid").notNull().default(0),
  dueDate: text("due_date").notNull().default(""),
  status: text("status", { enum: ["belum_lunas", "lunas"] })
    .notNull()
    .default("belum_lunas"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const payables = pgTable("payables", {
  id: text("id").primaryKey(), // AP-001
  companyId: integer("company_id")
    .notNull()
    .references(() => companies.id),
  supplierId: text("supplier_id")
    .notNull()
    .references(() => suppliers.id),
  purchaseOrderId: text("purchase_order_id").notNull().default(""),
  amount: integer("amount").notNull(),
  paid: integer("paid").notNull().default(0),
  dueDate: text("due_date").notNull().default(""),
  status: text("status", { enum: ["belum_lunas", "lunas"] })
    .notNull()
    .default("belum_lunas"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const budgets = pgTable("budgets", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id")
    .notNull()
    .references(() => companies.id),
  period: text("period").notNull(), // 2026-11
  accountId: integer("account_id")
    .notNull()
    .references(() => chartOfAccounts.id),
  amount: integer("amount").notNull(),
});

export const fixedAssets = pgTable("fixed_assets", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id")
    .notNull()
    .references(() => companies.id),
  name: text("name").notNull(),
  purchaseDate: text("purchase_date").notNull().default(""),
  cost: integer("cost").notNull().default(0),
  usefulLifeMonths: integer("useful_life_months").notNull().default(0),
  bookValue: integer("book_value").notNull().default(0),
});

// ── HR ──────────────────────────────────────────────────────────────────

export const jobOpenings = pgTable("job_openings", {
  id: text("id").primaryKey(), // LOW-001
  companyId: integer("company_id")
    .notNull()
    .references(() => companies.id),
  title: text("title").notNull(),
  department: text("department").notNull().default(""),
  status: text("status", { enum: ["buka", "tutup"] })
    .notNull()
    .default("buka"),
  applicantsCount: integer("applicants_count").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const attendance = pgTable("attendance", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id")
    .notNull()
    .references(() => companies.id),
  employeeId: text("employee_id")
    .notNull()
    .references(() => employees.id),
  date: text("date").notNull(), // YYYY-MM-DD
  status: text("status", {
    enum: ["hadir", "terlambat", "izin", "sakit", "cuti"],
  })
    .notNull()
    .default("hadir"),
  note: text("note").notNull().default(""),
});

export const leaveRequests = pgTable("leave_requests", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id")
    .notNull()
    .references(() => companies.id),
  employeeId: text("employee_id")
    .notNull()
    .references(() => employees.id),
  startDate: text("start_date").notNull(),
  endDate: text("end_date").notNull(),
  days: integer("days").notNull(),
  reason: text("reason").notNull().default(""),
  status: text("status", {
    enum: ["menunggu", "disetujui", "ditolak"],
  })
    .notNull()
    .default("menunggu"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const payrollRuns = pgTable("payroll_runs", {
  id: text("id").primaryKey(), // PY-2026-11
  companyId: integer("company_id")
    .notNull()
    .references(() => companies.id),
  period: text("period").notNull(), // 2026-11
  status: text("status", { enum: ["draft", "disetujui", "dibayar"] })
    .notNull()
    .default("draft"),
  totalGross: integer("total_gross").notNull().default(0),
  totalNet: integer("total_net").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const payrollLines = pgTable("payroll_lines", {
  id: serial("id").primaryKey(),
  runId: text("run_id")
    .notNull()
    .references(() => payrollRuns.id),
  employeeId: text("employee_id")
    .notNull()
    .references(() => employees.id),
  gross: integer("gross").notNull(),
  bpjs: integer("bpjs").notNull().default(0),
  pph21: integer("pph21").notNull().default(0),
  net: integer("net").notNull(),
});

export const kpiScores = pgTable("kpi_scores", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id")
    .notNull()
    .references(() => companies.id),
  employeeId: text("employee_id")
    .notNull()
    .references(() => employees.id),
  period: text("period").notNull(),
  indicator: text("indicator").notNull(),
  target: integer("target").notNull(),
  actual: integer("actual").notNull(),
  score: integer("score").notNull().default(0), // 0-100
});

export const trainings = pgTable("trainings", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id")
    .notNull()
    .references(() => companies.id),
  employeeId: text("employee_id")
    .notNull()
    .references(() => employees.id),
  title: text("title").notNull(),
  date: text("date").notNull().default(""),
  cost: integer("cost").notNull().default(0),
  status: text("status", { enum: ["rencana", "selesai"] })
    .notNull()
    .default("rencana"),
});

// ── Audit ───────────────────────────────────────────────────────────────

export const auditLogs = pgTable("audit_logs", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id")
    .notNull()
    .references(() => companies.id),
  actor: text("actor").notNull().default(""),
  action: text("action").notNull(),
  note: text("note").notNull().default(""),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
