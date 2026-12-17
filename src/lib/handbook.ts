/** 14 modul handbook + paket aktivasi selektif (keputusan Amir 2026-12-16/17). */
export type HandbookModule = {
  key: string;
  name: string;
  menu: string;
  dependsOn: string[];
  lite: boolean;
  operasional: boolean;
};

export const HANDBOOK_MODULES: HandbookModule[] = [
  { key: "executive_dashboard", name: "Executive Dashboard", menu: "Dashboard", dependsOn: [], lite: true, operasional: true },
  { key: "marketing", name: "Marketing", menu: "Marketing", dependsOn: [], lite: true, operasional: true },
  { key: "sales_crm", name: "Sales & CRM", menu: "Sales", dependsOn: ["marketing", "inventory", "finansial"], lite: true, operasional: true },
  { key: "purchasing", name: "Purchasing", menu: "Purchasing", dependsOn: ["inventory"], lite: false, operasional: true },
  { key: "inventory", name: "Inventory & Warehouse", menu: "Inventory", dependsOn: [], lite: false, operasional: true },
  { key: "produksi", name: "Produksi", menu: "Produksi", dependsOn: ["inventory"], lite: false, operasional: true },
  { key: "qc", name: "Quality Control", menu: "Produksi", dependsOn: ["produksi"], lite: false, operasional: true },
  { key: "logistik", name: "Logistik & Pengiriman", menu: "Logistik", dependsOn: ["sales_crm", "inventory"], lite: false, operasional: true },
  { key: "finansial", name: "Finansial & Accounting", menu: "Finansial", dependsOn: [], lite: true, operasional: true },
  { key: "hr", name: "HR & General Affair", menu: "HR", dependsOn: [], lite: false, operasional: true },
  { key: "asset_maintenance", name: "Asset & Maintenance", menu: "Aset", dependsOn: ["purchasing", "inventory", "hr", "finansial"], lite: false, operasional: false },
  { key: "project_management", name: "Project Management", menu: "Project", dependsOn: ["hr"], lite: false, operasional: false },
  { key: "business_intelligence", name: "Business Intelligence", menu: "BI", dependsOn: ["finansial"], lite: false, operasional: false },
  { key: "pengaturan", name: "Pengaturan", menu: "Pengaturan", dependsOn: [], lite: true, operasional: true },
];

export const MODULE_PACKAGES = [
  { id: "lite", label: "Lite", name: "Lite", description: "Modul inti penjualan, stok, keuangan dasar, HR dasar." },
  { id: "operasional", label: "Operasional", name: "Operasional", description: "Lite + produksi, QC, logistik, aset, BI." },
  { id: "lengkap", label: "Lengkap", name: "Lengkap", description: "Semua 14 modul termasuk Project Management." },
  { id: "custom", label: "Custom", name: "Custom", description: "Centang modul satu per satu sesuai kebutuhan customer." },
] as const;

export function packageKeys(pkg: string): string[] {
  if (pkg === "lengkap") return HANDBOOK_MODULES.map((m) => m.key);
  if (pkg === "operasional") return HANDBOOK_MODULES.filter((m) => m.operasional).map((m) => m.key);
  if (pkg === "lite") return HANDBOOK_MODULES.filter((m) => m.lite).map((m) => m.key);
  return [];
}

/** Tutup ketergantungan: modul aktif menarik modul yang dibutuhkannya. */
export function withDependencies(keys: Iterable<string>): Set<string> {
  const out = new Set(keys);
  let changed = true;
  while (changed) {
    changed = false;
    for (const m of HANDBOOK_MODULES) {
      if (!out.has(m.key)) continue;
      for (const d of m.dependsOn) {
        if (!out.has(d)) { out.add(d); changed = true; }
      }
    }
  }
  out.add("pengaturan");
  return out;
}

/** Peta menu sidebar → modul handbook (untuk menyembunyikan menu nonaktif). */
export const MENU_TO_MODULE: Record<string, string> = {
  marketing: "marketing",
  sales: "sales_crm",
  purchasing: "purchasing",
  inventory: "inventory",
  produksi: "produksi",
  logistik: "logistik",
  finansial: "finansial",
  hr: "hr",
  aset: "asset_maintenance",
  project: "project_management",
  bi: "business_intelligence",
};
