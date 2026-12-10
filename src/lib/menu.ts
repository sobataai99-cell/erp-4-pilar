import type { PillarId } from "./catalog";

/** Peta modul → route. Satu modul = satu halaman kerja. */
export const MODULE_ROUTES: Record<string, string> = {
  "Lead & Pipeline": "/marketing/leads",
  "Distribusi Target Omzet": "/marketing/tujuh-jurus",
  "OmniChat": "/marketing/omnichat",
  "Pipeline Penjualan": "/marketing/pipeline",
  "Quotation & Penawaran": "/marketing/quotations",
  "Sales Order & Kontrak": "/marketing/sales-orders",
  "Campaign & Promosi": "/marketing/campaigns",
  "Customer & After-Sales": "/marketing/customers",
  "Target & Laporan Penjualan": "/marketing/targets",
  "Kasir POS": "/marketing/pos",
  "Retur Penjualan": "/marketing/retur",
  "Member & Voucher": "/marketing/member",
  "Master Produk & BOM": "/produksi/products",
  "Inventory & Gudang": "/produksi/stock",
  "Supplier & Purchasing": "/produksi/suppliers",
  "Perencanaan Produksi": "/produksi/plans",
  "Work Order / SPK": "/produksi/work-orders",
  "Quality Control": "/produksi/qc",
  "Pengiriman & Distribusi": "/produksi/deliveries",
  "Retur Pembelian": "/produksi/retur-pembelian",
  "Chart of Accounts (COA)": "/finansial/coa",
  "Jurnal Umum & Double-Entry": "/finansial/journals",
  "Kas & Bank": "/finansial/cash",
  "Piutang Usaha (AR)": "/finansial/receivables",
  "Hutang Usaha (AP)": "/finansial/payables",
  "Budgeting & Kontrol Biaya": "/finansial/budgets",
  "Aset Tetap & Penyusutan": "/finansial/assets",
  "Laporan Keuangan": "/finansial/reports",
  "Pajak & Faktur Pajak": "/finansial/pajak",
  "Data Karyawan & Struktur Organisasi": "/hr/employees",
  "Rekrutmen & Onboarding": "/hr/recruitment",
  "Absensi, Shift & Cuti": "/hr/attendance",
  "Payroll & Kompensasi": "/hr/payroll",
  "KPI & Penilaian Kinerja": "/hr/kpi",
  "Training & Pengembangan": "/hr/training",
  "Kontrak, SOP & Administrasi HR": "/hr/contracts",
};

export const PILLAR_ROUTES: Record<PillarId, string> = {
  marketing: "/marketing",
  produksi: "/produksi",
  finansial: "/finansial",
  hr: "/hr",
};

/** Warna aksen tiap pilar (dipakai di sidebar & kartu). */
export const PILLAR_STYLE: Record<PillarId, { dot: string; chip: string; bar: string }> = {
  marketing: { dot: "bg-rose-500", chip: "bg-rose-50 text-rose-700", bar: "bg-rose-500" },
  produksi: { dot: "bg-amber-500", chip: "bg-amber-50 text-amber-700", bar: "bg-amber-500" },
  finansial: { dot: "bg-emerald-500", chip: "bg-emerald-50 text-emerald-700", bar: "bg-emerald-500" },
  hr: { dot: "bg-violet-500", chip: "bg-violet-50 text-violet-700", bar: "bg-violet-500" },
};
