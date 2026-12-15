/**
 * Uji HTTP restrukturisasi menu sidebar lawan server lokal + database asli.
 * Server harus sudah jalan, mis.: npm run build && npx next start -p 3101
 * Jalankan: BASE_URL=http://localhost:3101 npx tsx --env-file=.env.local scripts/test-menu-sections-http.ts
 * Membuat 4 sesi login uji (Owner, agus, joko, rina), lalu menghapusnya.
 * Tidak membuat data bisnis uji.
 */
import { config } from "dotenv";
config({ path: ".env.local" });
import { eq } from "drizzle-orm";
import { randomBytes } from "node:crypto";
import { db } from "../src/db";
import * as schema from "../src/db/schema";

const BASE = process.env.BASE_URL ?? "http://localhost:3100";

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

const EXPECTED_OWNER: [string, string][] = [
  ["marketing", "Lead & Pipeline"],
  ["marketing", "OmniChat"],
  ["marketing", "Campaign & Promosi"],
  ["marketing", "Distribusi Target Omzet"],
  ["sales", "Quotation & Penawaran"],
  ["sales", "Sales Order & Kontrak"],
  ["sales", "Kasir POS"],
  ["sales", "Customer & After-Sales"],
  ["sales", "Member & Voucher"],
  ["sales", "Retur Penjualan"],
  ["sales", "Target & Laporan Penjualan"],
  ["purchasing", "Supplier & Purchasing"],
  ["purchasing", "Retur Pembelian"],
  ["produksi", "Master Produk & BOM"],
  ["produksi", "Inventory & Gudang"],
  ["produksi", "Perencanaan Produksi"],
  ["produksi", "Work Order / SPK"],
  ["produksi", "Quality Control"],
  ["produksi", "Pengiriman & Distribusi"],
  ["finansial", "Chart of Accounts (COA)"],
  ["finansial", "Jurnal Umum & Double-Entry"],
  ["finansial", "Kas & Bank"],
  ["finansial", "Piutang Usaha (AR)"],
  ["finansial", "Hutang Usaha (AP)"],
  ["finansial", "Budgeting & Kontrol Biaya"],
  ["finansial", "Aset Tetap & Penyusutan"],
  ["finansial", "Laporan Keuangan"],
  ["finansial", "Pajak & Faktur Pajak"],
  ["finansial", "Tutup Buku"],
  ["hr", "Data Karyawan & Struktur Organisasi"],
  ["hr", "Rekrutmen & Onboarding"],
  ["hr", "Absensi, Shift & Cuti"],
  ["hr", "Payroll & Kompensasi"],
  ["hr", "KPI & Penilaian Kinerja"],
  ["hr", "Training & Pengembangan"],
  ["hr", "Kontrak, SOP & Administrasi HR"],
];

const EXPECTED_AGUS: [string, string][] = [
  ...EXPECTED_OWNER.slice(0, 11),
  ["produksi", "Inventory & Gudang"],
  ["produksi", "Pengiriman & Distribusi"],
  ["finansial", "Piutang Usaha (AR)"],
];

const EXPECTED_JOKO: [string, string][] = [
  ["sales", "Sales Order & Kontrak"],
  ...EXPECTED_OWNER.slice(11, 19),
];

const EXPECTED_RINA: [string, string][] = EXPECTED_OWNER.slice(29);

function decode(html: string): string {
  return html
    .replace(/<!-- -->/g, "")
    .replace(/\\u0026/g, "&")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"');
}

/** Modul sidebar dari payload React Server Components (props Sidebar). */
function sidebarModules(html: string): [string, string][] {
  const text = decode(html).replace(/\\"/g, '"');
  const found: [string, string][] = [];
  const re = /"pillar":"(marketing|sales|purchasing|produksi|finansial|hr)","name":"([^"]+)","href":"([^"]+)"/g;
  for (const match of text.matchAll(re)) {
    const item: [string, string] = [match[1], match[2]];
    if (!found.some(([pillar, name]) => pillar === item[0] && name === item[1])) found.push(item);
  }
  return found;
}

function moduleCards(html: string): string[] {
  const text = decode(html);
  return [...text.matchAll(/<p class="text-sm font-bold text-slate-900">([^<]+)<\/p>/g)].map((m) => m[1]);
}

async function get(path: string, cookie?: string) {
  const res = await fetch(`${BASE}${path}`, {
    headers: cookie ? { cookie } : {},
    redirect: "manual",
  });
  const text = res.status >= 300 && res.status < 400 ? "" : await res.text();
  return { status: res.status, location: res.headers.get("location"), text };
}

async function makeSession(username: string): Promise<string> {
  if (!db) throw new Error("DATABASE_URL belum diisi di .env.local");
  const [user] = await db.select().from(schema.users).where(eq(schema.users.username, username));
  if (!user) throw new Error(`pengguna ${username} tidak ditemukan`);
  const token = randomBytes(32).toString("hex");
  await db.insert(schema.sessions).values({
    id: token,
    companyId: 1,
    userId: user.id,
    expiresAt: new Date(Date.now() + 60 * 60 * 1000),
  });
  return token;
}

async function main() {
  if (!db) throw new Error("DATABASE_URL belum diisi di .env.local");
  const users = await db.select().from(schema.users);
  const owner = users.find((u) => u.role === "Owner" && u.active) ?? users.find((u) => u.role === "Owner");
  if (!owner) throw new Error("pengguna Owner tidak ditemukan");

  const sessions = {
    owner: await makeSession(owner.username),
    agus: await makeSession("agus"),
    joko: await makeSession("joko"),
    rina: await makeSession("rina"),
  };
  const cookie = (token: string) => `erp-session=${token}`;

  try {
    console.log("1) Route arahan + route lama tanpa login");
    for (const path of ["/sales", "/purchasing", "/marketing/leads", "/produksi/suppliers", "/produksi/retur-pembelian"]) {
      const res = await get(path);
      check(`${path} tanpa login redirect ke /login`, res.status === 307 && (res.location ?? "").includes("/login"), `status ${res.status} → ${res.location}`);
    }

    console.log("2) Sidebar Owner — enam menu, sub-menu persis");
    const dashboard = await get("/", cookie(sessions.owner));
    check("dashboard Owner 200", dashboard.status === 200, `status ${dashboard.status}`);
    const ownerModules = sidebarModules(dashboard.text);
    check(
      "sidebar Owner persis pembagian baru",
      JSON.stringify(ownerModules) === JSON.stringify(EXPECTED_OWNER),
      ownerModules.map(([p, n]) => `${p}:${n}`).join(" | "),
    );
    check("Pipeline Penjualan tetap tersembunyi", !ownerModules.some(([, name]) => name === "Pipeline Penjualan"));

    console.log("3) Visibilitas per role");
    const agus = await get("/", cookie(sessions.agus));
    const agusModules = sidebarModules(agus.text);
    check(
      "agus (Marketing & Sales): Marketing + Sales, tanpa Purchasing",
      JSON.stringify(agusModules) === JSON.stringify(EXPECTED_AGUS),
      agusModules.map(([p, n]) => `${p}:${n}`).join(" | "),
    );
    const joko = await get("/", cookie(sessions.joko));
    const jokoModules = sidebarModules(joko.text);
    check(
      "joko (Produksi & Gudang): Purchasing + Produksi (+ SO lihat), tanpa Marketing",
      JSON.stringify(jokoModules) === JSON.stringify(EXPECTED_JOKO),
      jokoModules.map(([p, n]) => `${p}:${n}`).join(" | "),
    );
    const rina = await get("/", cookie(sessions.rina));
    const rinaModules = sidebarModules(rina.text);
    check(
      "rina (HRD): hanya HR, tanpa Marketing/Sales/Purchasing",
      JSON.stringify(rinaModules) === JSON.stringify(EXPECTED_RINA),
      rinaModules.map(([p, n]) => `${p}:${n}`).join(" | "),
    );

    console.log("4) Kartu Dashboard");
    const dashboardText = decode(dashboard.text);
    const dashboardCards = [
      ...dashboardText.matchAll(
        /<a class="group rounded-2xl[^"]*" href="([^"]+)">[\s\S]*?<p class="mt-3 text-xs font-semibold tracking-wide text-slate-500 uppercase">Menu \d+<\/p><p class="mt-0\.5 text-base font-bold tracking-tight text-slate-900 group-hover:underline">([^<]+)<\/p>/g,
      ),
    ];
    const cardHrefs = dashboardCards.map((m) => m[1]);
    const cardNames = dashboardCards.map((m) => m[2]);
    check(
      "enam kartu menu berurutan",
      JSON.stringify(cardNames) === JSON.stringify(["Marketing", "Sales", "Purchasing", "Produksi", "Finansial", "HR"]),
      cardNames.join(" | "),
    );
    check(
      "kartu menaut ke halaman arahan masing-masing",
      JSON.stringify(cardHrefs) === JSON.stringify(["/marketing", "/sales", "/purchasing", "/produksi", "/finansial", "/hr"]),
      cardHrefs.join(" | "),
    );

    console.log("4b) Toggle default + Ringkasan");
    check(
      "dashboard: semua menu tertutup sebagai default (tidak ada menu aktif)",
      // 6 menu pilar + menu Pengaturan (berpanah sejak 2026-12-14).
      (dashboardText.match(/aria-expanded="false"/g) ?? []).length === 7 &&
        !(dashboardText.match(/aria-expanded="true"/g) ?? []).length &&
        !dashboardText.includes(">Ringkasan</a>"),
    );
    const leadsPage = await get("/marketing/leads", cookie(sessions.owner));
    const leadsText = decode(leadsPage.text);
    check(
      "halaman Lead: Marketing terbuka default + Ringkasan ke /marketing",
      leadsPage.status === 200 &&
        (leadsText.match(/aria-expanded="true"/g) ?? []).length === 1 &&
        leadsText.includes('href="/marketing"') &&
        leadsText.includes(">Ringkasan</a>") &&
        leadsText.indexOf(">Ringkasan</a>") < leadsText.indexOf(">Lead & Pipeline</span>"),
    );
    const suppliersPage = await get("/produksi/suppliers", cookie(sessions.owner));
    const suppliersText = decode(suppliersPage.text);
    check(
      "halaman Supplier (route lama /produksi): Purchasing terbuka default + Ringkasan ke /purchasing",
      suppliersPage.status === 200 &&
        (suppliersText.match(/aria-expanded="true"/g) ?? []).length === 1 &&
        suppliersText.includes('href="/purchasing"') &&
        suppliersText.includes(">Ringkasan</a>") &&
        suppliersText.indexOf(">Ringkasan</a>") < suppliersText.indexOf(">Supplier & Purchasing</span>"),
    );

    console.log("5) Halaman arahan");
    const landings: [string, string[]][] = [
      ["/marketing", ["Lead & Pipeline", "OmniChat", "Campaign & Promosi", "Distribusi Target Omzet"]],
      ["/sales", EXPECTED_OWNER.slice(4, 11).map(([, name]) => name)],
      ["/purchasing", ["Supplier & Purchasing", "Retur Pembelian"]],
      ["/produksi", EXPECTED_OWNER.slice(13, 19).map(([, name]) => name)],
      ["/finansial", EXPECTED_OWNER.slice(19, 29).map(([, name]) => name)],
      ["/hr", EXPECTED_OWNER.slice(29).map(([, name]) => name)],
    ];
    for (const [path, expected] of landings) {
      const res = await get(path, cookie(sessions.owner));
      const cards = moduleCards(res.text);
      check(`${path} 200 + kartu modul persis`, res.status === 200 && JSON.stringify(cards) === JSON.stringify(expected), `status ${res.status}; ${cards.join(" | ")}`);
      const landingText = decode(res.text);
      check(
        `${path}: menu aktif terbuka default + Ringkasan item pertama`,
        (landingText.match(/aria-expanded="true"/g) ?? []).length === 1 &&
          landingText.includes(`href="${path}"`) &&
          landingText.includes(">Ringkasan</a>") &&
          landingText.indexOf(">Ringkasan</a>") < landingText.indexOf(`>${expected[0]}</span>`),
      );
    }

    console.log("6) Matriks hak akses");
    const access = await get("/pengaturan/hak-akses", cookie(sessions.owner));
    const accessText = decode(access.text);
    const rows = [...accessText.matchAll(/<td class="px-4 py-3 align-top text-sm text-slate-700 font-semibold text-slate-900">([^<]+)<br\/><span class="font-normal text-xs text-slate-500">([^<]+)<\/span>/g)].map(
      (m) => [m[1], m[2]] as [string, string],
    );
    const expectedRows: [string, string][] = [
      ["Lead & Pipeline", "Marketing"],
      ["Pipeline Penjualan", "Marketing"],
      ["Campaign & Promosi", "Marketing"],
      ...EXPECTED_OWNER.slice(4, 11).map(([, name]) => [name, "Sales"] as [string, string]),
      ...EXPECTED_OWNER.slice(11, 13).map(([, name]) => [name, "Purchasing"] as [string, string]),
      ...EXPECTED_OWNER.slice(13, 19).map(([, name]) => [name, "Produksi"] as [string, string]),
      ...EXPECTED_OWNER.slice(19, 29).map(([, name]) => [name, "Finansial"] as [string, string]),
      ...EXPECTED_OWNER.slice(29).map(([, name]) => [name, "HR"] as [string, string]),
      ["Pengguna", "HR"],
    ];
    check("matriks 200", access.status === 200, `status ${access.status}`);
    check(
      "matriks lengkap 36 modul unik dengan label menu baru (termasuk Tutup Buku)",
      JSON.stringify(rows) === JSON.stringify(expectedRows),
      rows.map(([name, section]) => `${section}:${name}`).join(" | "),
    );
    check(
      "form tambah modul menawarkan enam menu",
      ["marketing", "sales", "purchasing", "produksi", "finansial", "hr"].every((value) => accessText.includes(`<option value="${value}">`)),
    );

    console.log("7) Route lama semua sub-menu tetap jalan");
    const oldRoutes = [
      "/marketing/leads",
      "/marketing/omnichat",
      "/marketing/campaigns",
      "/marketing/tujuh-jurus",
      "/marketing/quotations",
      "/marketing/sales-orders",
      "/marketing/pos",
      "/marketing/customers",
      "/marketing/member",
      "/marketing/retur",
      "/marketing/targets",
      "/produksi/suppliers",
      "/produksi/retur-pembelian",
      "/produksi/products",
      "/produksi/stock",
      "/produksi/plans",
      "/produksi/work-orders",
      "/produksi/qc",
      "/produksi/deliveries",
    ];
    for (const path of oldRoutes) {
      const res = await get(path, cookie(sessions.owner));
      check(`${path} tidak 404`, res.status === 200, `status ${res.status}`);
    }
    const pipeline = await get("/marketing/pipeline", cookie(sessions.owner));
    check(
      "route lama /marketing/pipeline tetap redirect ke tab Pipeline",
      pipeline.status === 307 && (pipeline.location ?? "").includes("/marketing/leads") && (pipeline.location ?? "").includes("view=pipeline"),
      `status ${pipeline.status} → ${pipeline.location}`,
    );
  } finally {
    for (const token of Object.values(sessions)) {
      await db.delete(schema.sessions).where(eq(schema.sessions.id, token));
    }
    console.log("Cleanup: 4 sesi uji dihapus.");
  }

  console.log(`\nHasil: ${passed} lolos, ${failed} gagal.`);
  if (failed > 0) process.exit(1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
