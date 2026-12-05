import { loadCompany, loadRoles } from "@/lib/data";
import { getActiveRole, visibleModules, canManageAccess } from "@/lib/rbac";
import { PILLARS } from "@/lib/catalog";
import { MODULE_ROUTES, PILLAR_STYLE } from "@/lib/menu";
import Sidebar from "@/components/Sidebar";

/**
 * Memuat data sidebar (perusahaan, role aktif, menu yang boleh dilihat).
 * Dijalankan di dalam <Suspense> di layout supaya shell statis halaman
 * tetap bisa diprerender — data ini dibaca dari cookie & database,
 * jadi hanya boleh jalan saat ada permintaan (bukan saat build).
 */
export default async function SidebarLoader() {
  const [company, roles, activeRole, visible, manageAccess] = await Promise.all([
    loadCompany(),
    loadRoles(),
    getActiveRole(),
    visibleModules(),
    canManageAccess(),
  ]);

  const pillars = PILLARS.map((p) => ({ id: p.id, name: p.name, short: p.short, dot: PILLAR_STYLE[p.id].dot }));
  const modules = visible.map((m) => ({
    pillar: m.pillar,
    name: m.name,
    href: MODULE_ROUTES[m.name] ?? "/",
    level: m.level,
  }));

  return (
    <Sidebar
      companyName={company.name}
      roles={roles.map((r) => r.name)}
      activeRole={activeRole}
      pillars={pillars}
      modules={modules}
      canManageAccess={manageAccess}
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
