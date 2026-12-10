import { loadCompany } from "@/lib/data";
import { getSessionUser } from "@/lib/auth";
import { visibleModules, canManageAccess } from "@/lib/rbac";
import { pendingCountFor } from "@/lib/approvals";
import { PILLARS } from "@/lib/catalog";
import { MODULE_ROUTES, PILLAR_STYLE } from "@/lib/menu";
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
  const [company, visible, manageAccess, pending] = await Promise.all([
    loadCompany(),
    visibleModules(),
    canManageAccess(),
    pendingCountFor(user.role),
  ]);
  const pillars = PILLARS.map((p) => ({ id: p.id, name: p.name, short: p.short, dot: PILLAR_STYLE[p.id].dot }));
  // Modul "Pipeline Penjualan" sudah digabung ke Lead & Pipeline (tampilan
  // Pipeline di /marketing/leads?view=pipeline) — disembunyikan dari
  // navigasi. Baris modul di database + matriks hak akses dibiarkan apa
  // adanya supaya tidak merusak RBAC.
  const modules = visible
    .filter((m) => m.name !== "Pipeline Penjualan")
    .map((m) => ({
      pillar: m.pillar,
      name: m.name,
      href: MODULE_ROUTES[m.name] ?? "/",
      level: m.level,
    }));
  // Dashboard "Distribusi Target Omzet" (dulu "7 Jurus Banjir Order")
  // bukan modul di database (Lapis 1: tanpa migrasi, tanpa ubah matriks
  // hak akses) — entri sidebarnya ditambahkan di sini, mengikuti hak akses
  // modul "Lead & Pipeline": hanya muncul bila role boleh melihat
  // Lead & Pipeline.
  const leadsIdx = modules.findIndex((m) => m.name === "Lead & Pipeline");
  if (leadsIdx >= 0) {
    modules.splice(leadsIdx + 1, 0, {
      pillar: "marketing" as const,
      name: "Distribusi Target Omzet",
      href: "/marketing/tujuh-jurus",
      level: modules[leadsIdx].level,
    });
    // OmniChat — satu halaman multi-chat (WA, IG, FB, TikTok, Marketplace),
    // juga mengikuti hak akses modul "Lead & Pipeline" (bukan modul baru).
    modules.splice(leadsIdx + 2, 0, {
      pillar: "marketing" as const,
      name: "OmniChat",
      href: "/marketing/omnichat",
      level: modules[leadsIdx].level,
    });
  }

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
