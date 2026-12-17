/**
 * Uji restrukturisasi menu sidebar (keputusan pemilik 2026-12-13).
 * Jalankan: npx tsx --env-file=.env.local scripts/test-menu-sections.ts
 * Read-only terhadap database asli: katalog, baris modules, permissions,
 * dan loader tampilan harus konsisten; route/RBAC tidak berubah.
 */
import { config } from "dotenv";
config({ path: ".env.local" });
import { db } from "../src/db";
import * as schema from "../src/db/schema";
import { CATALOG_MODULES, CATALOG_ROLES, PILLARS, defaultLevel, type PillarId } from "../src/lib/catalog";
import { MODULE_MENU_ORDER, MODULE_ROUTES, PILLAR_ROUTES, PILLAR_STYLE, moduleMenuIndex, resolveOpenPillar, toggleOpenPillar } from "../src/lib/menu";
import { readFileSync } from "node:fs";
import { loadModules, loadPermissions, loadRoles } from "../src/lib/data";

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

const EXPECTED: Record<PillarId, string[]> = {
  marketing: ["Lead & Pipeline", "Pipeline Penjualan", "Campaign & Promosi"],
  sales: [
    "Quotation & Penawaran",
    "Sales Order & Kontrak",
    "Kasir POS",
    "Customer & After-Sales",
    "Member & Voucher",
    "Retur Penjualan",
    "Target & Laporan Penjualan",
    "Pipeline & Follow-up",
    "Distribusi Target Omzet",
  ],
  purchasing: ["Supplier & Purchasing", "Retur Pembelian"],
  inventory: ["Inventory & Gudang"],
  produksi: [
    "Master Produk & BOM",
    "Perencanaan Produksi",
    "Work Order / SPK",
    "Quality Control",
  ],
  logistik: ["Pengiriman & Distribusi"],
  finansial: [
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
  ],
  hr: [
    "Data Karyawan & Struktur Organisasi",
    "Rekrutmen & Onboarding",
    "Absensi, Shift & Cuti",
    "Payroll & Kompensasi",
    "KPI & Penilaian Kinerja",
    "Training & Pengembangan",
    "Kontrak, SOP & Administrasi HR",
  ],
  aset: ["Asset & Maintenance"],
  project: ["Project Management"],
  bi: ["Business Intelligence"],
};

const EXPECTED_VISIBLE_MENU = [
  "Campaign & Promosi",
  "Lead & Pipeline",
  "OmniChat",
  "Pipeline & Follow-up",
  "Distribusi Target Omzet",
  ...EXPECTED.sales.filter((n) => n !== "Pipeline & Follow-up" && n !== "Distribusi Target Omzet"),
  ...EXPECTED.purchasing,
  ...EXPECTED.inventory,
  ...EXPECTED.produksi,
  ...EXPECTED.logistik,
  ...EXPECTED.finansial,
  ...EXPECTED.hr,
  ...EXPECTED.aset,
  ...EXPECTED.project,
  ...EXPECTED.bi,
];

async function main() {
  if (!db) throw new Error("DATABASE_URL belum diisi di .env.local");

  console.log("1) Katalog + metadata menu");
  check(
    "urutan menu Marketing, Sales, Purchasing, Produksi, Finansial, HR",
    JSON.stringify(PILLARS.map((p) => p.id)) === JSON.stringify(["marketing", "sales", "purchasing", "produksi", "finansial", "inventory", "logistik", "hr", "aset", "project", "bi"]),
    PILLARS.map((p) => p.id).join(","),
  );
  check(
    "nama menu persis keputusan pemilik",
    JSON.stringify(PILLARS.map((p) => p.short)) === JSON.stringify(["Marketing", "Sales", "Purchasing", "Produksi", "Finansial", "Inventory", "Logistik", "HR", "Aset", "Project", "BI"]),
  );
  for (const pillar of PILLARS) {
    const names = CATALOG_MODULES.filter((m) => m.pillar === pillar.id).map((m) => m.name);
    check(`katalog ${pillar.short} persis`, JSON.stringify(names) === JSON.stringify(EXPECTED[pillar.id]), names.join(" | "));
  }
  check("Pipeline Penjualan tetap di katalog Marketing (tersembunyi dari sidebar)", CATALOG_MODULES.some((m) => (m.name as string) === "Pipeline Penjualan"));
  check(
    "urutan sub-menu tampil persis (OmniChat + Distribusi bukan modul DB)",
    JSON.stringify(MODULE_MENU_ORDER.filter((name) => name !== "Pengguna")) === JSON.stringify(EXPECTED_VISIBLE_MENU),
    MODULE_MENU_ORDER.join(" | "),
  );
  check(
    "route modul lama tidak berubah",
    MODULE_ROUTES["Lead & Pipeline"] === "/marketing/leads" &&
      MODULE_ROUTES["Kasir POS"] === "/marketing/pos" &&
      MODULE_ROUTES["Supplier & Purchasing"] === "/produksi/suppliers" &&
      MODULE_ROUTES["Retur Pembelian"] === "/produksi/retur-pembelian",
  );
  check(
    "route arahan enam menu",
    PILLAR_ROUTES.marketing === "/marketing" &&
      PILLAR_ROUTES.sales === "/sales" &&
      PILLAR_ROUTES.purchasing === "/purchasing" &&
      PILLAR_ROUTES.produksi === "/produksi" &&
      PILLAR_ROUTES.finansial === "/finansial" &&
      PILLAR_ROUTES.hr === "/hr",
  );
  check(
    "warna Sales dan Purchasing berbeda dari menu lain",
    new Set(PILLARS.map((p) => PILLAR_STYLE[p.id].dot)).size === PILLARS.length,
    PILLARS.map((p) => `${p.id}:${PILLAR_STYLE[p.id].dot}`).join(", "),
  );

  console.log("2) Hak akses default tidak berubah oleh pengelompokan baru");
  const level = (role: string, name: string) => {
    const mod = CATALOG_MODULES.find((m) => m.name === name);
    return mod ? defaultLevel(role, mod.pillar, mod.name) : "missing";
  };
  check(
    "Marketing & Sales mengelola Marketing + Sales, bukan Purchasing",
    [...EXPECTED.marketing, ...EXPECTED.sales].every((name) => level("Marketing & Sales", name) === "kelola") &&
      EXPECTED.purchasing.every((name) => level("Marketing & Sales", name) === "none"),
  );
  check(
    "Produksi & Gudang mengelola Purchasing + Produksi",
    [...EXPECTED.purchasing, ...EXPECTED.produksi].every((name) => level("Produksi & Gudang", name) === "kelola") &&
      EXPECTED.marketing.every((name) => level("Produksi & Gudang", name) === "none"),
  );
  check(
    "HRD tidak mendapat Marketing/Sales/Purchasing/Produksi/Finansial",
    [...EXPECTED.marketing, ...EXPECTED.sales, ...EXPECTED.purchasing, ...EXPECTED.produksi, ...EXPECTED.finansial].every(
      (name) => level("HRD", name) === "none",
    ) && EXPECTED.hr.every((name) => level("HRD", name) === "kelola"),
  );
  check(
    "Owner mendapat akses semua modul katalog",
    CATALOG_MODULES.every((m) => defaultLevel("Owner", m.pillar, m.name) !== "none"),
  );
  check(
    "akses silang lama tetap (Inventory/Pengiriman/Piutang untuk Marketing & Sales; SO untuk Produksi & Gudang)",
    level("Marketing & Sales", "Inventory & Gudang") === "lihat" &&
      level("Marketing & Sales", "Pengiriman & Distribusi") === "lihat" &&
      level("Marketing & Sales", "Piutang Usaha (AR)") === "lihat" &&
      level("Produksi & Gudang", "Sales Order & Kontrak") === "lihat",
  );

  console.log("2b) Toggle menu berpanah (aturan tetap 2026-12-13)");
  check("default pathname: menu aktif terbuka", resolveOpenPillar(undefined, "marketing") === "marketing");
  check(
    "klik menu aktif menutupnya (manual menang atas pathname)",
    toggleOpenPillar("marketing", "marketing") === null && resolveOpenPillar(null, "marketing") === null,
  );
  check(
    "klik menu tertutup membukanya",
    toggleOpenPillar(null, "sales") === "sales" && resolveOpenPillar("sales", "marketing") === "sales",
  );
  check(
    "pindah halaman reset ke default menu aktif baru",
    resolveOpenPillar(undefined, "purchasing") === "purchasing",
  );
  const sidebarSource = readFileSync("src/components/Sidebar.tsx", "utf8");
  check(
    "Sidebar tidak menurunkan status buka murni dari pathname",
    !sidebarSource.includes("pillarOf(pathname) ??") && sidebarSource.includes("resolveOpenPillar(pillarToggle, activePillar)"),
  );
  check(
    "Sidebar reset toggle saat pathname berubah",
    sidebarSource.includes("useEffect(() => {") && sidebarSource.includes("setPillarToggle(undefined);") && sidebarSource.includes("}, [pathname]);"),
  );
  check(
    "seluruh baris menu adalah tombol toggle berpanah",
    sidebarSource.includes("aria-expanded={isOpen}") && sidebarSource.includes('{isOpen ? "▾" : "▸"}'),
  );
  check(
    "Ringkasan item pertama sub-menu tiap pilar",
    sidebarSource.indexOf("Ringkasan") >= 0 && sidebarSource.indexOf("Ringkasan") < sidebarSource.indexOf("{subs.map((m) => ("),
  );

  console.log("3) Baris modules + permissions di database");
  const [moduleRows, roleRows, permissionRows] = await Promise.all([
    db.select().from(schema.modules),
    db.select().from(schema.roles),
    db.select().from(schema.permissions),
  ]);
  const catalogByName = new Map(CATALOG_MODULES.map((m) => [m.name, m]));
  const wrongRows = moduleRows.filter((row) => {
    const catalog = catalogByName.get(row.name);
    if (catalog) return row.pillar !== catalog.pillar || row.sortOrder !== moduleMenuIndex(row.name);
    return row.name !== "Pengguna" || row.pillar !== "hr" || row.sortOrder !== moduleMenuIndex(row.name);
  });
  check("semua baris modules (termasuk duplikat lama) sesuai katalog/menu", wrongRows.length === 0, JSON.stringify(wrongRows.slice(0, 5)));
  check(
    "tidak ada modul katalog yang hilang dari database",
    CATALOG_MODULES.every((m) => moduleRows.some((row) => row.name === m.name)) && moduleRows.some((row) => row.name === "Pengguna"),
  );

  const moduleNameById = new Map(moduleRows.map((m) => [m.id, m.name]));
  const roleNameById = new Map(roleRows.map((r) => [r.id, r.name]));
  const permissionGroups = new Map<string, Set<string>>();
  for (const permission of permissionRows) {
    const key = `${roleNameById.get(permission.roleId)}|${moduleNameById.get(permission.moduleId)}`;
    const levels = permissionGroups.get(key) ?? new Set<string>();
    levels.add(permission.level);
    permissionGroups.set(key, levels);
  }
  const expectedPermissionGroups = CATALOG_ROLES.length * (CATALOG_MODULES.length + 1); // + Pengguna
  check(
    `matriks lengkap ${expectedPermissionGroups} pasangan role-modul unik`,
    permissionGroups.size === expectedPermissionGroups,
    `dapat ${permissionGroups.size}`,
  );
  check(
    "permission baris duplikat konsisten (tidak ada level bertabrakan)",
    [...permissionGroups.values()].every((levels) => levels.size === 1),
  );

  console.log("4) Loader tampilan unik + terurut");
  const [loadedModules, loadedRoles, loadedPermissions] = await Promise.all([loadModules(), loadRoles(), loadPermissions()]);
  check(
    "loadModules unik: 41 katalog + Pengguna, urutan menu",
    loadedModules.length === CATALOG_MODULES.length + 1 &&
      JSON.stringify(loadedModules.map((m) => m.name)) ===
        JSON.stringify([...CATALOG_MODULES.map((m) => m.name), "Pengguna"].sort((a, b) => moduleMenuIndex(a) - moduleMenuIndex(b))),
    loadedModules.map((m) => m.name).join(" | "),
  );
  check("loadRoles unik 8 role", loadedRoles.length === CATALOG_ROLES.length, `dapat ${loadedRoles.length}`);
  check(
    `loadPermissions unik ${expectedPermissionGroups} pasangan`,
    loadedPermissions.length === expectedPermissionGroups,
    `dapat ${loadedPermissions.length}`,
  );

  console.log(`\nHasil: ${passed} lolos, ${failed} gagal.`);
  if (failed > 0) process.exit(1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
