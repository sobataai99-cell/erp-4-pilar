import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
  unique,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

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
    enum: ["marketing", "sales", "purchasing", "inventory", "produksi", "logistik", "finansial", "hr", "aset", "project", "bi"],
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
  /** Nama akun / username di channel asal (IG/FB/TikTok/marketplace) — jalur kontak bila tidak ada nomor WA. */
  contactHandle: text("contact_handle").notNull().default(""),
  email: text("email").notNull().default(""),
  address: text("address").notNull().default(""),
  source: text("source").notNull().default(""),
  /** Customer/member yang mereferensikan pelanggan ini (strategi referral). */
  referredByCustomerId: text("referred_by_customer_id").references((): AnyPgColumn => customers.id),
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

/** Income stream: kantong pendapatan induk dari produk (satu produk satu stream). */
export const incomeStreams = pgTable("income_streams", {
  id: text("id").primaryKey(), // STR-UTAMA
  companyId: integer("company_id").notNull().references(() => companies.id),
  name: text("name").notNull(),
  /** template | custom | residual (residual bukan produk: pendapatan lain-lain). */
  kind: text("kind").notNull().default("custom"),
  active: boolean("active").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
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
  costPrice: integer("cost_price").notNull().default(0), // rupiah (HPP master/awal; acuan saldo awal & harga beli bawaan)
  /** Harga rata-rata tertimbang berjalan per unit (standar 2026-12-30).
   *  Dihitung ulang tiap pemasukan; HPP keluar memakai angka ini. */
  avgCostPrice: numeric("avg_cost_price", { precision: 18, scale: 4 }).notNull().default("0"),
  /** Nilai persediaan total produk ini (semua gudang), integer rupiah.
   *  Angka otoritas: avg_cost_price = inventory_value ÷ qty total. */
  inventoryValue: integer("inventory_value").notNull().default(0),
  /** Saldo awal rata-rata sudah ditetapkan (migrasi 0018 / gerakan pertama).
   *  Membedakan rata-rata sah Rp0 dari yang belum diinisialisasi. */
  avgCostInitialized: boolean("avg_cost_initialized").notNull().default(false),
  minStock: integer("min_stock").notNull().default(0),
  notes: text("notes").notNull().default(""),
  /** Kode barcode untuk pencarian cepat di kasir (POS). */
  barcode: text("barcode").notNull().default(""),
  /** Klasifikasi pajak: kena_ppn | non_ppn | bebas_ppn (default kena PPn). */
  taxClass: text("tax_class", { enum: ["kena_ppn", "non_ppn", "bebas_ppn"] })
    .notNull()
    .default("kena_ppn"),
  /** Produk bernomor seri (satu unit = satu nomor seri unik). */
  isSerialized: boolean("is_serialized").notNull().default(false),
  /** Income stream induk produk; null = Belum terkelompok. */
  incomeStreamId: text("income_stream_id").references(() => incomeStreams.id),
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

export const stockItems = pgTable(
  "stock_items",
  {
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
  },
  (t) => [unique("stock_items_company_product_warehouse_unique").on(t.companyId, t.productId, t.warehouse)],
);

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
  /** Batch yang dipakai/ditambah (FEFO). Null untuk mutasi lama. */
  batchId: integer("batch_id"),
  /** Gudang tempat mutasi terjadi. */
  warehouse: text("warehouse").notNull().default("Gudang Utama"),
  /** Snapshot harga pokok per unit mutasi ini (rata-rata saat keluar /
   *  harga masuk saat masuk). Dasar pembalikan persis nilai asal. */
  unitCost: numeric("unit_cost", { precision: 18, scale: 4 }).notNull().default("0"),
  /** Snapshot nilai pokok total mutasi ini (integer rupiah). */
  totalCost: integer("total_cost").notNull().default(0),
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
  /** Penanda master orang: karyawan ini boleh dipilih sebagai sales. */
  isSales: boolean("is_sales").notNull().default(false),
  /** Regu sales: online | offline | kosong (belum ditetapkan). */
  salesTeam: text("sales_team").notNull().default(""),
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

export const campaigns = pgTable("campaigns", {
  id: text("id").primaryKey(), // CMP-001
  companyId: integer("company_id")
    .notNull()
    .references(() => companies.id),
  name: text("name").notNull(),
  /** Jenis campaign (wajib di form): promo, akuisisi, reaktivasi, awareness, referral. */
  campaignType: text("campaign_type").notNull().default(""),
  channel: text("channel").notNull().default(""),
  budget: integer("budget").notNull().default(0),
  targetOmzet: integer("target_omzet").notNull().default(0),
  startDate: text("start_date").notNull().default(""),
  endDate: text("end_date").notNull().default(""),
  status: text("status").notNull().default("Aktif"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const leads = pgTable("leads", {
  id: text("id").primaryKey(), // LD-001
  companyId: integer("company_id")
    .notNull()
    .references(() => companies.id),
  name: text("name").notNull(),
  source: text("source").notNull().default(""),
  phone: text("phone").notNull().default(""),
  /** Nama akun / username di channel asal (IG/FB/TikTok/marketplace) — jalur kontak bila tidak ada nomor WA. */
  contactHandle: text("contact_handle").notNull().default(""),
  email: text("email").notNull().default(""),
  address: text("address").notNull().default(""),
  notes: text("notes").notNull().default(""),
  stage: text("stage", {
    enum: ["baru", "kualifikasi", "penawaran", "negosiasi", "menang", "kalah"],
  })
    .notNull()
    .default("baru"),
  value: integer("value").notNull().default(0), // estimasi nilai (rupiah)
  campaignId: text("campaign_id").references(() => campaigns.id),
  customerId: text("customer_id").references(() => customers.id), // terisi saat lead dijadikan customer
  /** Sales penanggung jawab. Null + salesNoSales=false = data lama belum tercatat. */
  salesEmployeeId: text("sales_employee_id").references(() => employees.id),
  /** Pilihan eksplisit "Tanpa sales" (berbeda dari data lama belum tercatat). */
  salesNoSales: boolean("sales_no_sales").notNull().default(false),
  referredByCustomerId: text("referred_by_customer_id").references(() => customers.id),
  /** Kategori sejak lahir: new | eksisting (label Lead New / Lead Eksisting). */
  category: text("category").notNull().default("new"),
  /** Sumber peluang: program_marketing | aktivitas_sales | datang_sendiri. */
  opportunitySource: text("opportunity_source").notNull().default("datang_sendiri"),
  /** Jenis peluang: order_baru | beli_lagi | beli_lebih_banyak | produk_lain | referral. */
  opportunityType: text("opportunity_type").notNull().default("order_baru"),
  /** Aktivitas marketing yang mengait lead ini (bila ada). */
  activityId: text("activity_id"),
  /** Sub-kegiatan spesifik pada channel (mis. Reels, Stories, Broadcast). */
  activitySubType: text("activity_sub_type").notNull().default(""),
  /** Produk yang diminati (kebutuhan) — pencarian master. */
  productId: text("product_id").references(() => products.id),
  /** Kunci kebutuhan ternormalisasi untuk aturan satu peluang aktif. */
  needKey: text("need_key").notNull().default(""),
  /** terverifikasi | perlu_verifikasi (identitas belum ketemu). */
  verificationStatus: text("verification_status").notNull().default("terverifikasi"),
  /** Cara sentuh: non_personal (Marketing) | personal (Sales sejak awal). */
  touchType: text("touch_type").notNull().default("non_personal"),
  handedOverAt: timestamp("handed_over_at"),
  followUpDate: text("follow_up_date").notNull().default(""),
  lostReason: text("lost_reason").notNull().default(""),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (t) => [check("leads_sales_assignment_check", sql`${t.salesEmployeeId} IS NULL OR ${t.salesNoSales} = false`)]);

export const salesTargets = pgTable("sales_targets", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id")
    .notNull()
    .references(() => companies.id),
  period: text("period").notNull(), // mis. 2026-11
  ownerName: text("owner_name").notNull().default(""),
  /** Pemilik target per sales; null untuk target perusahaan. */
  ownerEmployeeId: text("owner_employee_id").references(() => employees.id),
  /** perusahaan = target utama; sales = rincian target per sales (tidak menggandakan target perusahaan). */
  targetScope: text("target_scope").notNull().default("perusahaan"),
  target: integer("target").notNull().default(0),
  /** Pembagian target bulanan: pelanggan baru (0 = belum dipecah). */
  targetNew: integer("target_new").notNull().default(0),
  /** Pembagian target bulanan: pelanggan lama (0 = belum dipecah). */
  targetExisting: integer("target_existing").notNull().default(0),
  /** Regu untuk target_scope=regu: online | offline. */
  team: text("team").notNull().default(""),
});

export const quotations = pgTable("quotations", {
  id: text("id").primaryKey(), // Q-001
  companyId: integer("company_id")
    .notNull()
    .references(() => companies.id),
  /** Boleh kosong bila penawaran menempel ke lead; customer lahir saat order masuk. */
  customerId: text("customer_id").references(() => customers.id),
  leadId: text("lead_id").references(() => leads.id),
  salesEmployeeId: text("sales_employee_id").references(() => employees.id),
  salesNoSales: boolean("sales_no_sales").notNull().default(false),
  status: text("status", {
    enum: ["draft", "terkirim", "disetujui", "ditolak"],
  })
    .notNull()
    .default("draft"),
  validUntil: text("valid_until").notNull().default(""),
  total: integer("total").notNull().default(0),
  notes: text("notes").notNull().default(""),
  channel: text("channel").notNull().default(""),
  /** Diskon persen dari subtotal (butuh approval bila di atas ambang). */
  discountPct: integer("discount_pct").notNull().default(0),
  /** Nilai diskon (rupiah). */
  discountAmount: integer("discount_amount").notNull().default(0),
  /** DPP (subtotal - diskon) sebelum PPn. */
  dpp: integer("dpp").notNull().default(0),
  /** PPn 11% dari DPP kena pajak. */
  ppn: integer("ppn").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (t) => [check("quotations_sales_assignment_check", sql`${t.salesEmployeeId} IS NULL OR ${t.salesNoSales} = false`)]);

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
  quotationId: text("quotation_id").references(() => quotations.id),
  leadId: text("lead_id").references(() => leads.id),
  salesEmployeeId: text("sales_employee_id").references(() => employees.id),
  salesNoSales: boolean("sales_no_sales").notNull().default(false),
  status: text("status", {
    enum: ["baru", "diproses", "dikirim", "selesai", "dibatalkan"],
  })
    .notNull()
    .default("baru"),
  total: integer("total").notNull().default(0),
  deliveryDate: text("delivery_date").notNull().default(""),
  /** Channel order (dropdown manual selama API belum terhubung). */
  channel: text("channel").notNull().default(""),
  /** Diskon persen dari subtotal (diwarisi dari quotation). */
  discountPct: integer("discount_pct").notNull().default(0),
  /** Nilai diskon (rupiah). */
  discountAmount: integer("discount_amount").notNull().default(0),
  /** DPP (subtotal - diskon) sebelum PPn. */
  dpp: integer("dpp").notNull().default(0),
  /** PPn 11% dari DPP kena pajak. */
  ppn: integer("ppn").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (t) => [check("sales_orders_sales_assignment_check", sql`${t.salesEmployeeId} IS NULL OR ${t.salesNoSales} = false`)]);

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
  /** Snapshot HPP per unit saat barang benar-benar keluar (DO/POS),
   *  memakai harga rata-rata saat itu. Retur/void membalik angka ini. */
  costPrice: numeric("cost_price", { precision: 18, scale: 4 }).notNull().default("0"),
  /** Snapshot HPP total baris ini (integer rupiah). */
  costTotal: integer("cost_total").notNull().default(0),
  /** Snapshot HPP sudah ditetapkan (membedakan HPP sah Rp0 dari belum kirim). */
  costSnapshot: boolean("cost_snapshot").notNull().default(false),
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
    enum: ["disiapkan", "dikirim", "diterima", "dibatalkan"],
  })
    .notNull()
    .default("disiapkan"),
  deliveredAt: text("delivered_at").notNull().default(""),
  notes: text("notes").notNull().default(""),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// ── Finansial ──────────────────────────────────────────────────────────

export const chartOfAccounts = pgTable(
  "chart_of_accounts",
  {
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
  },
  (t) => [unique("chart_of_accounts_company_code_unique").on(t.companyId, t.code)],
);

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
  /** ID dokumen pembalik (REV-xxx) yang membatalkan transaksi kas ini; kosong = masih berlaku. */
  reversedBy: text("reversed_by").notNull().default(""),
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
  status: text("status", { enum: ["belum_lunas", "lunas", "dibatalkan"] })
    .notNull()
    .default("belum_lunas"),
  /** DPP faktur sebelum PPn. */
  dpp: integer("dpp").notNull().default(0),
  /** PPn 11% dari DPP kena pajak. */
  ppn: integer("ppn").notNull().default(0),
  /**
   * Tanggal faktur terbit (YYYY-MM-DD) — dasar realisasi target omzet
   * (keputusan 2026-12-15: transaksi dihitung dari tanggal faktur).
   * Beda dari created_at (waktu baris diinput); data lama di-backfill
   * dari tanggal kirim nyata DO (migrasi 0007).
   */
  invoiceDate: text("invoice_date").notNull().default(""),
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
  status: text("status", { enum: ["belum_lunas", "lunas", "dibatalkan"] })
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
  code: text("code").notNull().default(""),
  purchaseOrderId: text("purchase_order_id").notNull().default(""),
  supplierId: text("supplier_id").notNull().default(""),
  status: text("status").notNull().default("aktif"),
  accumulatedDepreciation: integer("accumulated_depreciation").notNull().default(0),
  location: text("location").notNull().default(""),
  custodianEmployeeId: text("custodian_employee_id").references(() => employees.id),
  lastDepreciationPeriod: text("last_depreciation_period").notNull().default(""),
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
  actorRole: text("actor_role").notNull().default(""),
  menu: text("menu").notNull().default(""),
  entity: text("entity").notNull().default(""),
  action: text("action").notNull(),
  note: text("note").notNull().default(""),
  beforeValue: text("before_value").notNull().default(""),
  afterValue: text("after_value").notNull().default(""),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// ── Tahap 2: Keamanan — pengguna & sesi ─────────────────────────────────

export const users = pgTable(
  "users",
  {
    id: serial("id").primaryKey(),
    companyId: integer("company_id")
      .notNull()
      .references(() => companies.id),
    name: text("name").notNull(),
    username: text("username").notNull(),
    email: text("email").notNull().default(""),
    /** Hash bcrypt dari kata sandi (tidak pernah simpan kata sandi mentah). */
    passwordHash: text("password_hash").notNull(),
    /** Role harus salah satu dari 8 role standar (lihat catalog.ts). */
    role: text("role").notNull().default("Staff / Umum"),
    /** Karyawan yang terhubung (boleh kosong). */
    employeeId: text("employee_id").references(() => employees.id),
    /** Rahasia TOTP (base32) untuk 2FA; kosong bila 2FA belum disiapkan. */
    totpSecret: text("totp_secret").notNull().default(""),
    totpEnabled: boolean("totp_enabled").notNull().default(false),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [unique("users_company_username_unique").on(t.companyId, t.username)],
);

export const sessions = pgTable("sessions", {
  /** Token acak (cookie httpOnly). */
  id: text("id").primaryKey(),
  companyId: integer("company_id")
    .notNull()
    .references(() => companies.id),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// ── Tahap 2: Pengaturan perusahaan (kunci-nilai) ────────────────────────

export const companySettings = pgTable(
  "company_settings",
  {
    id: serial("id").primaryKey(),
    companyId: integer("company_id")
      .notNull()
      .references(() => companies.id),
    key: text("key").notNull(),
    value: text("value").notNull().default(""),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [unique("company_settings_company_key_unique").on(t.companyId, t.key)],
);

// ── Tahap 2: Approval multi-level ───────────────────────────────────────

export const approvals = pgTable("approvals", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id")
    .notNull()
    .references(() => companies.id),
  /** Jenis: diskon_quotation | po_besar | jual_dibawah_hpp | retur | penyesuaian_stok */
  type: text("type").notNull(),
  refType: text("ref_type").notNull().default(""), // quotation | PO | SO | retur | stok
  refId: text("ref_id").notNull().default(""),
  title: text("title").notNull(),
  detail: text("detail").notNull().default(""),
  amount: integer("amount").notNull().default(0),
  /** Data tambahan untuk mengeksekusi setelah disetujui (JSON). */
  payload: jsonb("payload").notNull().default({}),
  requestedBy: text("requested_by").notNull().default(""),
  status: text("status", { enum: ["menunggu", "disetujui", "ditolak"] })
    .notNull()
    .default("menunggu"),
  /** Level yang dibutuhkan: 1 = Manajer, 2 = Direktur/Owner. */
  levelRequired: integer("level_required").notNull().default(1),
  /** Level tertinggi yang sudah menyetujui: 0, 1, atau 2. */
  levelApproved: integer("level_approved").notNull().default(0),
  decidedBy: text("decided_by").notNull().default(""),
  decidedAt: timestamp("decided_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// ── Tahap 2: Gudang, batch & nomor seri ─────────────────────────────────

export const warehouses = pgTable(
  "warehouses",
  {
    id: text("id").primaryKey(), // WH-001
    companyId: integer("company_id")
      .notNull()
      .references(() => companies.id),
    name: text("name").notNull(),
    location: text("location").notNull().default(""),
    isDefault: boolean("is_default").notNull().default(false),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [unique("warehouses_company_name_unique").on(t.companyId, t.name)],
);

/** Batch/lot stok: satu produk di satu gudang bisa punya banyak batch
 *  dengan tanggal kadaluarsa berbeda. Pengeluaran memakai FEFO. */
export const batches = pgTable(
  "batches",
  {
    id: serial("id").primaryKey(),
    companyId: integer("company_id")
      .notNull()
      .references(() => companies.id),
    productId: text("product_id")
      .notNull()
      .references(() => products.id),
    warehouse: text("warehouse").notNull().default("Gudang Utama"),
    batchNo: text("batch_no").notNull(),
    /** Tanggal kadaluarsa (YYYY-MM-DD); kosong bila tidak ada kadaluarsa. */
    expiryDate: text("expiry_date").notNull().default(""),
    qty: integer("qty").notNull().default(0),
    costPrice: integer("cost_price").notNull().default(0),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [unique("batches_company_product_warehouse_batch_unique").on(t.companyId, t.productId, t.warehouse, t.batchNo, t.expiryDate)],
);

/** Nomor seri per unit (untuk produk yang ditandai serialized). */
export const serialNumbers = pgTable(
  "serial_numbers",
  {
    id: serial("id").primaryKey(),
    companyId: integer("company_id")
      .notNull()
      .references(() => companies.id),
    productId: text("product_id")
      .notNull()
      .references(() => products.id),
    serialNo: text("serial_no").notNull(),
    batchId: integer("batch_id"),
    status: text("status", { enum: ["tersedia", "terjual", "rusak"] })
      .notNull()
      .default("tersedia"),
    refType: text("ref_type").notNull().default(""),
    refId: text("ref_id").notNull().default(""),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [unique("serial_numbers_company_serial_unique").on(t.companyId, t.serialNo)],
);

// ── Tahap 2: Member, poin & voucher (CRM) ───────────────────────────────

export const members = pgTable(
  "members",
  {
    id: text("id").primaryKey(), // MBR-001
    companyId: integer("company_id")
      .notNull()
      .references(() => companies.id),
    customerId: text("customer_id")
      .notNull()
      .references(() => customers.id),
    tier: text("tier", { enum: ["Regular", "Silver", "Gold", "Platinum"] })
      .notNull()
      .default("Regular"),
    /** Total belanja seumur hidup (rupiah) — dasar naik tier. */
    totalSpent: integer("total_spent").notNull().default(0),
    /** Saldo poin saat ini. */
    pointsBalance: integer("points_balance").notNull().default(0),
    joinedAt: timestamp("joined_at").defaultNow().notNull(),
  },
  (t) => [unique("members_company_customer_unique").on(t.companyId, t.customerId)],
);

export const pointLedger = pgTable("point_ledger", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id")
    .notNull()
    .references(() => companies.id),
  memberId: text("member_id")
    .notNull()
    .references(() => members.id),
  /** dapat = poin masuk, pakai = poin ditukar potongan. */
  type: text("type", { enum: ["dapat", "pakai"] }).notNull(),
  points: integer("points").notNull(),
  refType: text("ref_type").notNull().default(""), // POS | SO | manual
  refId: text("ref_id").notNull().default(""),
  note: text("note").notNull().default(""),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const vouchers = pgTable(
  "vouchers",
  {
    id: serial("id").primaryKey(),
    companyId: integer("company_id")
      .notNull()
      .references(() => companies.id),
    code: text("code").notNull(),
    name: text("name").notNull().default(""),
    /** nominal = potongan rupiah tetap, persen = potongan %. */
    type: text("type", { enum: ["nominal", "persen"] }).notNull().default("nominal"),
    value: integer("value").notNull().default(0),
    minSpend: integer("min_spend").notNull().default(0),
    expiresAt: text("expires_at").notNull().default(""), // YYYY-MM-DD
    maxUses: integer("max_uses").notNull().default(0), // 0 = tanpa batas
    usedCount: integer("used_count").notNull().default(0),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [unique("vouchers_company_code_unique").on(t.companyId, t.code)],
);

export const voucherUses = pgTable("voucher_uses", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id")
    .notNull()
    .references(() => companies.id),
  voucherId: integer("voucher_id")
    .notNull()
    .references(() => vouchers.id),
  refType: text("ref_type").notNull().default(""), // POS | SO
  refId: text("ref_id").notNull().default(""),
  amount: integer("amount").notNull().default(0), // nilai potongan yang dipakai
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

/** Harga khusus member per produk, per tier. */
export const memberPrices = pgTable(
  "member_prices",
  {
    id: serial("id").primaryKey(),
    companyId: integer("company_id")
      .notNull()
      .references(() => companies.id),
    productId: text("product_id")
      .notNull()
      .references(() => products.id),
    tier: text("tier", { enum: ["Regular", "Silver", "Gold", "Platinum"] }).notNull(),
    price: integer("price").notNull(),
  },
  (t) => [unique("member_prices_company_product_tier_unique").on(t.companyId, t.productId, t.tier)],
);

/** Harga quantity: beli ≥ minQty harganya lebih murah. */
export const qtyPrices = pgTable(
  "qty_prices",
  {
    id: serial("id").primaryKey(),
    companyId: integer("company_id")
      .notNull()
      .references(() => companies.id),
    productId: text("product_id")
      .notNull()
      .references(() => products.id),
    minQty: integer("min_qty").notNull(),
    price: integer("price").notNull(),
  },
  (t) => [unique("qty_prices_company_product_minqty_unique").on(t.companyId, t.productId, t.minQty)],
);

// ── Tahap 2: Kasir POS ──────────────────────────────────────────────────

export const posShifts = pgTable("pos_shifts", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id")
    .notNull()
    .references(() => companies.id),
  cashier: text("cashier").notNull().default(""),
  openedAt: timestamp("opened_at").defaultNow().notNull(),
  openingCash: integer("opening_cash").notNull().default(0),
  closedAt: timestamp("closed_at"),
  countedCash: integer("counted_cash"),
  expectedCash: integer("expected_cash"),
  difference: integer("difference"),
  status: text("status", { enum: ["buka", "tutup"] })
    .notNull()
    .default("buka"),
  note: text("note").notNull().default(""),
});

export const posSales = pgTable("pos_sales", {
  id: text("id").primaryKey(), // POS-001
  companyId: integer("company_id")
    .notNull()
    .references(() => companies.id),
  shiftId: integer("shift_id"),
  customerId: text("customer_id"),
  memberId: text("member_id"),
  subtotal: integer("subtotal").notNull().default(0),
  discount: integer("discount").notNull().default(0), // voucher + poin (rupiah)
  pointsUsed: integer("points_used").notNull().default(0),
  pointsEarned: integer("points_earned").notNull().default(0),
  ppn: integer("ppn").notNull().default(0),
  total: integer("total").notNull().default(0),
  paymentMethod: text("payment_method", { enum: ["tunai", "transfer", "qris", "edc"] })
    .notNull()
    .default("tunai"),
  cashReceived: integer("cash_received").notNull().default(0),
  changeAmount: integer("change_amount").notNull().default(0),
  salesOrderId: text("sales_order_id").notNull().default(""),
  invoiceId: text("invoice_id").notNull().default(""),
  cashier: text("cashier").notNull().default(""),
  salesEmployeeId: text("sales_employee_id").references(() => employees.id),
  salesNoSales: boolean("sales_no_sales").notNull().default(false),
  channel: text("channel").notNull().default("Offline/Toko"),
  /** selesai = berlaku; dibatalkan = void POS (dokumen pembalik REV-xxx). */
  status: text("status", { enum: ["selesai", "dibatalkan"] }).notNull().default("selesai"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (t) => [check("pos_sales_sales_assignment_check", sql`${t.salesEmployeeId} IS NULL OR ${t.salesNoSales} = false`)]);

export const posSaleItems = pgTable("pos_sale_items", {
  id: serial("id").primaryKey(),
  posSaleId: text("pos_sale_id")
    .notNull()
    .references(() => posSales.id),
  productId: text("product_id")
    .notNull()
    .references(() => products.id),
  qty: integer("qty").notNull(),
  price: integer("price").notNull(),
  subtotal: integer("subtotal").notNull(),
  /** Snapshot HPP per unit saat penjualan (harga rata-rata saat itu). */
  costPrice: numeric("cost_price", { precision: 18, scale: 4 }).notNull().default("0"),
  /** Snapshot HPP total baris ini (integer rupiah). */
  costTotal: integer("cost_total").notNull().default(0),
  /** Snapshot HPP sudah ditetapkan (membedakan HPP sah Rp0 dari data lama). */
  costSnapshot: boolean("cost_snapshot").notNull().default(false),
});

// ── Tahap 2: Retur ──────────────────────────────────────────────────────

export const salesReturns = pgTable("sales_returns", {
  id: text("id").primaryKey(), // RTJ-001
  companyId: integer("company_id")
    .notNull()
    .references(() => companies.id),
  salesOrderId: text("sales_order_id").notNull().default(""),
  /** Struk POS asal retur (termasuk Pelanggan Retail tanpa SO/faktur). */
  posSaleId: text("pos_sale_id").notNull().default(""),
  invoiceId: text("invoice_id").notNull().default(""),
  customerId: text("customer_id")
    .notNull()
    .references(() => customers.id),
  status: text("status", { enum: ["menunggu", "disetujui", "ditolak", "selesai"] })
    .notNull()
    .default("menunggu"),
  reason: text("reason").notNull().default(""),
  refundTotal: integer("refund_total").notNull().default(0),
  /** kredit = kurangi piutang, tunai = kembalikan uang tunai. */
  refundMethod: text("refund_method", { enum: ["kredit", "tunai"] })
    .notNull()
    .default("kredit"),
  requestedBy: text("requested_by").notNull().default(""),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const salesReturnItems = pgTable("sales_return_items", {
  id: serial("id").primaryKey(),
  returnId: text("return_id")
    .notNull()
    .references(() => salesReturns.id),
  productId: text("product_id")
    .notNull()
    .references(() => products.id),
  qty: integer("qty").notNull(),
  price: integer("price").notNull(),
  subtotal: integer("subtotal").notNull(),
  /** baik = kembali ke stok, rusak = dibebankan (tidak kembali ke stok). */
  condition: text("condition", { enum: ["baik", "rusak"] })
    .notNull()
    .default("baik"),
});

export const purchaseReturns = pgTable("purchase_returns", {
  id: text("id").primaryKey(), // RTB-001
  companyId: integer("company_id")
    .notNull()
    .references(() => companies.id),
  purchaseOrderId: text("purchase_order_id").notNull().default(""),
  supplierId: text("supplier_id")
    .notNull()
    .references(() => suppliers.id),
  status: text("status", { enum: ["menunggu", "disetujui", "ditolak", "selesai"] })
    .notNull()
    .default("menunggu"),
  reason: text("reason").notNull().default(""),
  total: integer("total").notNull().default(0),
  requestedBy: text("requested_by").notNull().default(""),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const purchaseReturnItems = pgTable("purchase_return_items", {
  id: serial("id").primaryKey(),
  returnId: text("return_id")
    .notNull()
    .references(() => purchaseReturns.id),
  productId: text("product_id")
    .notNull()
    .references(() => products.id),
  qty: integer("qty").notNull(),
  price: integer("price").notNull(),
  subtotal: integer("subtotal").notNull(),
});

// ── Tahap 2: Pajak ──────────────────────────────────────────────────────

export const taxInvoices = pgTable(
  "tax_invoices",
  {
    id: serial("id").primaryKey(),
    companyId: integer("company_id")
      .notNull()
      .references(() => companies.id),
    /** Faktur penjualan (receivables.id) yang mendasari. */
    invoiceId: text("invoice_id").notNull(),
    /** Nomor faktur pajak, mis. 010.000-26.00000001. */
    nomor: text("nomor").notNull(),
    dpp: integer("dpp").notNull().default(0),
    ppn: integer("ppn").notNull().default(0),
    total: integer("total").notNull().default(0),
    date: text("date").notNull().default(""),
    status: text("status", { enum: ["terbit", "dibatalkan"] })
      .notNull()
      .default("terbit"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [unique("tax_invoices_company_nomor_unique").on(t.companyId, t.nomor)],
);

/** PPn Masukan dari pembelian (per PO yang diterima). */
export const taxInputs = pgTable("tax_inputs", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id")
    .notNull()
    .references(() => companies.id),
  purchaseOrderId: text("purchase_order_id").notNull().default(""),
  dpp: integer("dpp").notNull().default(0),
  ppn: integer("ppn").notNull().default(0),
  date: text("date").notNull().default(""),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// ── Tutup Buku: status periode (cut-off manual, konsep 2026-12-15) ─────
// Bulan tetap terbuka sampai ditutup manual di Finansial → Tutup Buku.
// Bulan terkunci menolak transaksi/jurnal bertanggal bulan itu di server.
// Tidak ada kunci otomatis (admin bisa tidak real-time).
export const periodClosings = pgTable(
  "period_closings",
  {
    id: serial("id").primaryKey(),
    companyId: integer("company_id")
      .notNull()
      .references(() => companies.id),
    /** Periode "YYYY-MM". */
    period: text("period").notNull(),
    status: text("status", { enum: ["terbuka", "terkunci"] })
      .notNull()
      .default("terbuka"),
    closedBy: text("closed_by").notNull().default(""),
    closedAt: timestamp("closed_at"),
    reopenedBy: text("reopened_by").notNull().default(""),
    reopenedAt: timestamp("reopened_at"),
    /** Alasan buka kembali (wajib diisi Owner). */
    reopenReason: text("reopen_reason").notNull().default(""),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [unique("period_closings_company_period_unique").on(t.companyId, t.period)],
);


// ── Paket live 2026-12-17: stream, campaign, aktivitas, lead, handbook ──

export const streamTargets = pgTable("stream_targets", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull().references(() => companies.id),
  period: text("period").notNull(),
  streamId: text("stream_id").notNull().references(() => incomeStreams.id),
  targetNew: integer("target_new").notNull().default(0),
  targetExisting: integer("target_existing").notNull().default(0),
}, (t) => [unique("stream_targets_company_period_stream_unique").on(t.companyId, t.period, t.streamId)]);

/** Pendapatan lain-lain (residual sisa bahan): bukan produk, di luar kantong New/Eksisting. */
export const otherIncomeTransactions = pgTable("other_income_transactions", {
  id: text("id").primaryKey(),
  companyId: integer("company_id").notNull().references(() => companies.id),
  date: text("date").notNull(),
  description: text("description").notNull().default(""),
  amount: integer("amount").notNull().default(0),
  streamId: text("stream_id").references(() => incomeStreams.id),
  journalEntryId: text("journal_entry_id").notNull().default(""),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const campaignChannels = pgTable("campaign_channels", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull().references(() => companies.id),
  campaignId: text("campaign_id").notNull().references(() => campaigns.id),
  channel: text("channel").notNull(),
  /** Aktivitas di channel ini — diketik manual, tidak diisi otomatis. */
  activity: text("activity").notNull().default(""),
  budget: integer("budget").notNull().default(0),
  spent: integer("spent").notNull().default(0),
  targetLead: integer("target_lead").notNull().default(0),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (t) => [unique("campaign_channels_company_campaign_channel_unique").on(t.companyId, t.campaignId, t.channel)]);

export const activityTypes = pgTable("activity_types", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull().references(() => companies.id),
  channel: text("channel").notNull(),
  name: text("name").notNull(),
  active: boolean("active").notNull().default(true),
}, (t) => [unique("activity_types_company_channel_name_unique").on(t.companyId, t.channel, t.name)]);

export const marketingActivities = pgTable("marketing_activities", {
  id: text("id").primaryKey(), // AKT-001
  companyId: integer("company_id").notNull().references(() => companies.id),
  name: text("name").notNull(),
  category: text("category").notNull(),
  campaignId: text("campaign_id").references(() => campaigns.id),
  channel: text("channel").notNull(),
  activityType: text("activity_type").notNull().default(""),
  /** 0 = organik, terisi = berbayar (badge otomatis). */
  cost: integer("cost").notNull().default(0),
  notes: text("notes").notNull().default(""),
  /** Link konten aktivitas (opsional, pilot Amir 2026-12-31). */
  contentUrl: text("content_url").notNull().default(""),
  /** Thumbnail screenshot konten (data URL JPEG kecil) untuk daftar/dashboard. */
  screenshotThumb: text("screenshot_thumb").notNull().default(""),
  /** Screenshot konten versi jelas (data URL JPEG terkompres), dimuat saat thumbnail diklik. */
  screenshotData: text("screenshot_data").notNull().default(""),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

/** Relasi aktivitas–channel–jenis: satu aktivitas bisa banyak channel, tiap channel banyak jenis + biaya sendiri. */
export const marketingActivityChannels = pgTable("marketing_activity_channels", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull().references(() => companies.id),
  activityId: text("activity_id").notNull().references(() => marketingActivities.id),
  channel: text("channel").notNull(),
  /** Jenis aktivitas channel ini, dipisah koma (mis. "Reels, Stories, Feed"). */
  activityTypes: text("activity_types").notNull().default(""),
  cost: integer("cost").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (t) => [unique("marketing_activity_channels_company_activity_channel_unique").on(t.companyId, t.activityId, t.channel)]);

/** Report awareness mandiri per (aktivitas, channel, sub-kegiatan). */
export const marketingActivityAwareness = pgTable("marketing_activity_awareness", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull().references(() => companies.id),
  activityId: text("activity_id").notNull().references(() => marketingActivities.id, { onDelete: "cascade" }),
  channel: text("channel").notNull(),
  subActivity: text("sub_activity").notNull().default(""),
  views: integer("views").notNull().default(0),
  reach: integer("reach").notNull().default(0),
  interactions: integer("interactions").notNull().default(0),
  clicks: integer("clicks").notNull().default(0),
  cost: integer("cost").notNull().default(0),
  updatedDate: text("updated_date").notNull().default(""),
  notes: text("notes").notNull().default(""),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (t) => [unique("marketing_activity_awareness_unique").on(t.companyId, t.activityId, t.channel, t.subActivity)]);

/** Riwayat update awareness per sub-kegiatan untuk melacak tren harian. */
export const marketingActivityAwarenessLogs = pgTable("marketing_activity_awareness_logs", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull().references(() => companies.id),
  activityId: text("activity_id").notNull().references(() => marketingActivities.id, { onDelete: "cascade" }),
  channel: text("channel").notNull(),
  subActivity: text("sub_activity").notNull().default(""),
  views: integer("views").notNull().default(0),
  reach: integer("reach").notNull().default(0),
  interactions: integer("interactions").notNull().default(0),
  clicks: integer("clicks").notNull().default(0),
  cost: integer("cost").notNull().default(0),
  recordedDate: text("recorded_date").notNull().default(""),
  notes: text("notes").notNull().default(""),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const marketingLeadTargets = pgTable("marketing_lead_targets", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull().references(() => companies.id),
  period: text("period").notNull(),
  targetNew: integer("target_new").notNull().default(0),
  targetExisting: integer("target_existing").notNull().default(0),
}, (t) => [unique("marketing_lead_targets_company_period_unique").on(t.companyId, t.period)]);

/** Sentuhan tambahan pada lead yang sama (satu peluang aktif per orang per kebutuhan). */
export const leadTouches = pgTable("lead_touches", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull().references(() => companies.id),
  leadId: text("lead_id").notNull().references(() => leads.id, { onDelete: "cascade" }),
  channel: text("channel").notNull().default(""),
  campaignId: text("campaign_id").references(() => campaigns.id),
  activityId: text("activity_id").references(() => marketingActivities.id),
  activitySubType: text("activity_sub_type").notNull().default(""),
  note: text("note").notNull().default(""),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const assetMaintenance = pgTable("asset_maintenance", {
  id: text("id").primaryKey(),
  companyId: integer("company_id").notNull().references(() => companies.id),
  assetId: integer("asset_id").notNull().references(() => fixedAssets.id),
  date: text("date").notNull(),
  technicianEmployeeId: text("technician_employee_id").references(() => employees.id),
  description: text("description").notNull().default(""),
  cost: integer("cost").notNull().default(0),
  status: text("status").notNull().default("selesai"),
  journalEntryId: text("journal_entry_id").notNull().default(""),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const assetMaintenanceParts = pgTable("asset_maintenance_parts", {
  id: serial("id").primaryKey(),
  maintenanceId: text("maintenance_id").notNull().references(() => assetMaintenance.id),
  productId: text("product_id").notNull().references(() => products.id),
  qty: integer("qty").notNull().default(1),
  cost: integer("cost").notNull().default(0),
});

export const projects = pgTable("projects", {
  id: text("id").primaryKey(),
  companyId: integer("company_id").notNull().references(() => companies.id),
  name: text("name").notNull(),
  customerId: text("customer_id").references(() => customers.id),
  managerEmployeeId: text("manager_employee_id").references(() => employees.id),
  status: text("status").notNull().default("berjalan"),
  budget: integer("budget").notNull().default(0),
  startDate: text("start_date").notNull().default(""),
  endDate: text("end_date").notNull().default(""),
  notes: text("notes").notNull().default(""),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const projectTasks = pgTable("project_tasks", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull().references(() => companies.id),
  projectId: text("project_id").notNull().references(() => projects.id),
  title: text("title").notNull(),
  assigneeEmployeeId: text("assignee_employee_id").references(() => employees.id),
  status: text("status").notNull().default("belum"),
  dueDate: text("due_date").notNull().default(""),
  progress: integer("progress").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

/** Aktivasi selektif 14 modul handbook + paket Lite/Operasional/Lengkap/Custom. */
export const moduleActivations = pgTable("module_activations", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull().references(() => companies.id),
  moduleKey: text("module_key").notNull(),
  active: boolean("active").notNull().default(true),
}, (t) => [unique("module_activations_company_key_unique").on(t.companyId, t.moduleKey)]);


// ── Standar Pembalikan Transaksi (Amir, 2026-12-29) ─────────────────────
// Batal/void/retur/refund/koreksi = dokumen pembalik bertanggal baru
// terhubung dokumen asal, bukan hapus. Satu baris di sini per pembalikan;
// jurnal pembaliknya source_type='pembalikan', source_id=id baris ini.
export const reversals = pgTable(
  "reversals",
  {
    id: text("id").primaryKey(), // REV-001
    companyId: integer("company_id").notNull().references(() => companies.id),
    /** void_faktur_jual | void_faktur_beli | void_pos | batal_bayar_piutang |
     *  batal_bayar_hutang | batal_payroll | batal_so | batal_po |
     *  koreksi_beban | koreksi_biaya_marketing | lead_dibuka | retur_jual | retur_beli */
    kind: text("kind").notNull(),
    refType: text("ref_type").notNull().default(""),
    refId: text("ref_id").notNull().default(""),
    amount: integer("amount").notNull().default(0),
    reason: text("reason").notNull().default(""),
    status: text("status", { enum: ["menunggu", "disetujui", "ditolak", "selesai"] })
      .notNull()
      .default("menunggu"),
    requestedBy: text("requested_by").notNull().default(""),
    decidedBy: text("decided_by").notNull().default(""),
    journalId: text("journal_id").notNull().default(""),
    /** Snapshot nilai asal + ringkasan rantai yang dibalik (JSON). */
    payload: jsonb("payload").notNull().default({}),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    executedAt: timestamp("executed_at"),
  },
  (t) => [
    index("reversals_ref_idx").on(t.refType, t.refId),
    // Anti dobel: satu pembalikan penuh yang menunggu/selesai per dokumen asal.
    index("reversals_full_unique").on(t.kind, t.refId).where(
      sql`${t.status} IN ('menunggu','selesai') AND ${t.kind} IN ('void_faktur_jual','void_faktur_beli','void_pos','batal_payroll','batal_so','batal_po','koreksi_beban')`,
    ),
  ],
);
