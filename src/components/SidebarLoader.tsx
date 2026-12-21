import { loadCompany } from "@/lib/data";
import { getSessionUser } from "@/lib/auth";
import { visibleModules, canManageAccess } from "@/lib/rbac";
import { pendingCountFor } from "@/lib/approvals";
import { PILLARS } from "@/lib/catalog";
import { MODULE_ROUTES, PILLAR_STYLE, moduleMenuIndex } from "@/lib/menu";
import { loadModuleActivations } from "@/lib/data";
import { MENU_TO_MODULE } from "@/lib/handbook";
import Sidebar from "@/components/Sidebar";

/**
 * Memuat data sidebar (perusahaan, pengguna yang masuk, menu yang boleh
 * dilihat, jumlah approval menunggu). Dijalankan di dalam <Suspense> di
 * layout supaya shell statis halaman tetap bisa diprerender — data ini
 * dibaca dari cookie & database, jadi hanya boleh jalan saat ada
 * permintaan (bukan saat build). Bila belum login, tidak merender apa pun
 * (layout sudah menangani halaman tanpa sesi, mis. /login).
 */
export default async function SidebarLoader() {
  const user = await getSessionUser();
  if (!user) return null;
  const [company, visible, manageAccess, pending, activations] = await Promise.all([
    loadCompany(),
    visibleModules(),
    canManageAccess(),
    pendingCountFor(user.role),
    loadModuleActivations(),
  ]);
  const inactiveMenus = new Set(
    activations.filter((a) => !a.active).map((a) => Object.entries(MENU_TO_MODULE).find(([, v]) => v === a.moduleKey)?.[0]).filter(Boolean),
  );
  const pillars = PILLARS.map((p) => ({ id: p.id, name: p.name, short: p.short, dot: PILLAR_STYLE[p.id].dot }));
  // Modul "Pipeline Penjualan" sudah digabung ke Lead & Pipeline (tampilan
  // Pipeline di /marketing/leads?view=pipeline) — disembunyikan dari
  // navigasi. Baris modul di database + matriks hak akses dibiarkan apa
  // adanya supaya tidak merusak RBAC.
  const modules = visible
    .filter((m) => m.name !== "Pipeline Penjualan" && m.name !== "Distribusi Target Omzet" && !inactiveMenus.has(m.pillar))
    .map((m) => ({
      pillar: m.pillar,
      name: m.name,
      href: MODULE_ROUTES[m.name] ?? "/",
      level: m.level,
    }));
  // "OmniChat" dan dashboard "Distribusi Target Omzet" (dulu
  // "7 Jurus Banjir Order") bukan modul di database — entri sidebarnya
  // ditambahkan di sini, mengikuti hak akses modul "Lead & Pipeline":
  // hanya muncul bila role boleh melihat Lead & Pipeline.
  const leadModule = modules.find((m) => m.name === "Lead & Pipeline");
  if (leadModule && !modules.some((m) => m.name === "OmniChat")) {
    modules.push({ pillar: "marketing" as const, name: "OmniChat", href: "/marketing/omnichat", level: leadModule.level });
  }
  // "Campaign & Promosi" dan "Aktivitas Marketing" dua sub-menu sejajar
  // di Marketing (pilihan B Amir 2026-12-21, tanpa tingkat ketiga).
  // Campaign & Promosi isinya dashboard campaign itu sendiri — nama
  // Dashboard Campaign dan Campaign & Promosi halaman yang sama saling
  // menggantikan, jangan tampil dua-duanya sebagai menu berbeda.
  // Modul DB + hak akses tetap satu "Campaign & Promosi"; alamat halaman
  // tetap ?tab=dashboard (Campaign & Promosi) / ?tab=aktivitas.
  const campaignModule = modules.find((m) => m.name === "Campaign & Promosi");
  if (campaignModule) {
    modules.splice(modules.indexOf(campaignModule), 1,
      { pillar: "marketing" as const, name: "Campaign & Promosi", href: "/marketing/campaigns?tab=dashboard", level: campaignModule.level },
      { pillar: "marketing" as const, name: "Aktivitas Marketing", href: "/marketing/campaigns?tab=aktivitas", level: campaignModule.level },
    );
  }
  // Urutan sub-menu: Marketing = Campaign & Promosi + Aktivitas Marketing
  // (paling atas setelah Ringkasan), Lead & Pipeline, OmniChat;
  // Distribusi Target Omzet di Sales.
  modules.sort((a, b) => moduleMenuIndex(a.name) - moduleMenuIndex(b.name));

  return (
    <Sidebar
      companyName={company.name}
      user={{ name: user.name, role: user.role }}
      pillars={pillars}
      modules={modules}
      canManageAccess={manageAccess}
      canManageUsers={user.role === "Owner" || user.role === "HRD"}
      pendingApprovals={pending}
    />
  );
}

/** Kerangka sidebar sementara saat data sidebar masih dimuat. */
export function SidebarSkeleton() {
  return (
    <>
      <div className="sticky top-0 z-40 flex items-center gap-3 border-b border-slate-200 bg-white/95 px-4 py-3 lg:hidden">
        <div className="h-9 w-10 animate-pulse rounded-xl bg-slate-200" />
        <div className="h-5 w-32 animate-pulse rounded bg-slate-200" />
      </div>
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 bg-gradient-to-b from-[#0a0f38] to-[#141a52] lg:block" aria-hidden="true">
        <div className="px-4 pt-5 pb-4">
          <div className="h-10 w-40 animate-pulse rounded-xl bg-white/10" />
        </div>
      </aside>
    </>
  );
}
