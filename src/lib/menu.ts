import type { PillarId } from "./catalog";

/** Peta modul → route. Satu modul = satu halaman kerja. Route lama dipertahankan. */
export const MODULE_ROUTES: Record<string, string> = {
  "Lead & Pipeline": "/marketing/leads",
  "OmniChat": "/marketing/omnichat",
  "Campaign & Promosi": "/marketing/campaigns",
  "Aktivitas Marketing": "/marketing/campaigns?tab=aktivitas",
  "Distribusi Target Omzet": "/sales/distribusi-target",
  "Pipeline & Follow-up": "/sales/pipeline",
  "Asset & Maintenance": "/aset",
  "Project Management": "/project",
  "Business Intelligence": "/bi",
  "Pipeline Penjualan": "/marketing/pipeline",
  "Quotation & Penawaran": "/marketing/quotations",
  "Sales Order & Kontrak": "/marketing/sales-orders",
  "Kasir POS": "/marketing/pos",
  "Customer & After-Sales": "/marketing/customers",
  "Member & Voucher": "/marketing/member",
  "Retur Penjualan": "/marketing/retur",
  "Target & Laporan Penjualan": "/marketing/targets",
  "Supplier & Purchasing": "/produksi/suppliers",
  "Retur Pembelian": "/produksi/retur-pembelian",
  "Master Produk & BOM": "/produksi/products",
  "Inventory & Gudang": "/produksi/stock",
  "Perencanaan Produksi": "/produksi/plans",
  "Work Order / SPK": "/produksi/work-orders",
  "Quality Control": "/produksi/qc",
  "Pengiriman & Distribusi": "/produksi/deliveries",
  "Chart of Accounts (COA)": "/finansial/coa",
  "Jurnal Umum & Double-Entry": "/finansial/journals",
  "Kas & Bank": "/finansial/cash",
  "Piutang Usaha (AR)": "/finansial/receivables",
  "Hutang Usaha (AP)": "/finansial/payables",
  "Budgeting & Kontrol Biaya": "/finansial/budgets",
  "Aset Tetap & Penyusutan": "/finansial/assets",
  "Laporan Keuangan": "/finansial/reports",
  "Pajak & Faktur Pajak": "/finansial/pajak",
  "Tutup Buku": "/finansial/tutup-buku",
  "Data Karyawan & Struktur Organisasi": "/hr/employees",
  "Rekrutmen & Onboarding": "/hr/recruitment",
  "Absensi, Shift & Cuti": "/hr/attendance",
  "Payroll & Kompensasi": "/hr/payroll",
  "KPI & Penilaian Kinerja": "/hr/kpi",
  "Training & Pengembangan": "/hr/training",
  "Kontrak, SOP & Administrasi HR": "/hr/contracts",
};

/** Urutan sub-menu yang tampil, termasuk dua entri sidebar bukan modul DB. */
export const MODULE_MENU_ORDER = [
  "Campaign & Promosi",
  "Aktivitas Marketing",
  "Lead & Pipeline",
  "OmniChat",
  "Pipeline & Follow-up",
  "Distribusi Target Omzet",
  "Quotation & Penawaran",
  "Sales Order & Kontrak",
  "Kasir POS",
  "Customer & After-Sales",
  "Member & Voucher",
  "Retur Penjualan",
  "Target & Laporan Penjualan",
  "Supplier & Purchasing",
  "Retur Pembelian",
  "Inventory & Gudang",
  "Master Produk & BOM",
  "Perencanaan Produksi",
  "Work Order / SPK",
  "Quality Control",
  "Pengiriman & Distribusi",
  "Chart of Accounts (COA)",
  "Jurnal Umum & Double-Entry",
  "Kas & Bank",
  "Piutang Usaha (AR)",
  "Hutang Usaha (AP)",
  "Budgeting & Kontrol Biaya",
  "Aset Tetap & Penyusutan",
  "Laporan Keuangan",
  "Pajak & Faktur Pajak",
  "Tutup Buku",
  "Data Karyawan & Struktur Organisasi",
  "Rekrutmen & Onboarding",
  "Absensi, Shift & Cuti",
  "Payroll & Kompensasi",
  "KPI & Penilaian Kinerja",
  "Training & Pengembangan",
  "Kontrak, SOP & Administrasi HR",
  "Asset & Maintenance",
  "Project Management",
  "Business Intelligence",
  "Pengguna",
] as const;

export function moduleMenuIndex(name: string): number {
  const index = MODULE_MENU_ORDER.indexOf(name as (typeof MODULE_MENU_ORDER)[number]);
  return index >= 0 ? index : MODULE_MENU_ORDER.length;
}

export const PILLAR_ROUTES: Record<PillarId, string> = {
  marketing: "/marketing",
  sales: "/sales",
  purchasing: "/purchasing",
  inventory: "/inventory",
  produksi: "/produksi",
  logistik: "/logistik",
  finansial: "/finansial",
  hr: "/hr",
  aset: "/aset",
  project: "/project",
  bi: "/bi",
};

/** Warna aksen tiap menu (dipakai di sidebar & kartu). */
export const PILLAR_STYLE: Record<PillarId, { dot: string; chip: string; bar: string }> = {
  marketing: { dot: "bg-rose-500", chip: "bg-rose-50 text-rose-700", bar: "bg-rose-500" },
  sales: { dot: "bg-sky-500", chip: "bg-sky-50 text-sky-700", bar: "bg-sky-500" },
  purchasing: { dot: "bg-orange-600", chip: "bg-orange-50 text-orange-700", bar: "bg-orange-600" },
  inventory: { dot: "bg-teal-600", chip: "bg-teal-50 text-teal-700", bar: "bg-teal-600" },
  produksi: { dot: "bg-amber-500", chip: "bg-amber-50 text-amber-700", bar: "bg-amber-500" },
  logistik: { dot: "bg-indigo-600", chip: "bg-indigo-50 text-indigo-700", bar: "bg-indigo-600" },
  finansial: { dot: "bg-emerald-500", chip: "bg-emerald-50 text-emerald-700", bar: "bg-emerald-500" },
  hr: { dot: "bg-violet-500", chip: "bg-violet-50 text-violet-700", bar: "bg-violet-500" },
  aset: { dot: "bg-cyan-700", chip: "bg-cyan-50 text-cyan-700", bar: "bg-cyan-700" },
  project: { dot: "bg-fuchsia-600", chip: "bg-fuchsia-50 text-fuchsia-700", bar: "bg-fuchsia-600" },
  bi: { dot: "bg-blue-700", chip: "bg-blue-50 text-blue-700", bar: "bg-blue-700" },
};

/**
 * Status buka/tutup menu berpanah (aturan tetap 2026-12-13):
 * - `undefined` = belum ada klik manual pada halaman ini → ikuti default
 *   pathname (menu yang memuat halaman aktif terbuka).
 * - `null` = pengguna menutup semua menu secara manual.
 * - MenuSectionId = pengguna membuka menu itu secara manual.
 * Klik manual selalu menang atas turunan pathname; Sidebar me-reset status
 * ke `undefined` setiap pathname berubah.
 * "pengaturan" adalah menu berpanah seperti pilar lain (aturan 2026-12-14),
 * bukan label bagian yang selalu terbuka.
 */
export type MenuSectionId = PillarId | "pengaturan";
export type PillarToggleState = MenuSectionId | null | undefined;

export function resolveOpenPillar(toggle: PillarToggleState, activePillar: MenuSectionId | null): MenuSectionId | null {
  return toggle === undefined ? activePillar : toggle;
}

export function toggleOpenPillar(currentOpen: MenuSectionId | null, pillar: MenuSectionId): MenuSectionId | null {
  return currentOpen === pillar ? null : pillar;
}
