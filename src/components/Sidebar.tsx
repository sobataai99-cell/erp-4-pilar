"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { PillarId } from "@/lib/catalog";
import { PILLAR_ROUTES, resolveOpenPillar, toggleOpenPillar, type PillarToggleState } from "@/lib/menu";
import { logoutAction } from "@/app/actions-auth";

export type NavModule = { pillar: PillarId; name: string; href: string; level: string };
export type NavPillar = { id: PillarId; name: string; short: string; dot: string };
export type NavUser = { name: string; role: string };

const PILLAR_ORDER: PillarId[] = ["marketing", "sales", "purchasing", "produksi", "finansial", "hr"];

const PILLAR_ICONS: Record<PillarId, string> = {
  marketing: "M",
  sales: "S",
  purchasing: "Pu",
  produksi: "Pr",
  finansial: "F",
  hr: "H",
};

export default function Sidebar({
  companyName,
  user,
  pillars,
  modules,
  canManageAccess,
  canManageUsers,
  pendingApprovals,
}: {
  companyName: string;
  user: NavUser;
  pillars: NavPillar[];
  modules: NavModule[];
  canManageAccess: boolean;
  canManageUsers: boolean;
  pendingApprovals: number;
}) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  // undefined = ikuti default pathname; null = ditutup manual; PillarId = dibuka manual.
  const [pillarToggle, setPillarToggle] = useState<PillarToggleState>(undefined);

  // Pindah halaman: reset ke default (menu halaman aktif terbuka), lalu
  // klik manual pada halaman baru tetap menang.
  useEffect(() => {
    setPillarToggle(undefined);
  }, [pathname]);

  const pillarOf = (href: string): PillarId | null => {
    // Route modul lama tidak berubah (mis. Sales tetap di /marketing/* dan
    // Purchasing tetap di /produksi/*), jadi bagian aktif ditentukan dari
    // modul yang cocok, bukan sekadar awalan URL.
    const landing = PILLAR_ORDER.find((pid) => PILLAR_ROUTES[pid] === href);
    if (landing) return landing;
    const matched = [...modules]
      .sort((a, b) => b.href.length - a.href.length)
      .find((m) => href === m.href || href.startsWith(`${m.href}/`));
    if (matched) return matched.pillar;
    if (href.startsWith("/marketing/pipeline")) return "marketing";
    if (href.startsWith("/marketing")) return "marketing";
    if (href.startsWith("/produksi")) return "produksi";
    if (href.startsWith("/finansial")) return "finansial";
    if (href.startsWith("/hr")) return "hr";
    return null;
  };
  const activePillar = pillarOf(pathname);
  const openPillar = resolveOpenPillar(pillarToggle, activePillar);

  const nav = (
    <div className="flex h-full flex-col">
      {/* Brand */}
      <div className="flex items-center gap-3 px-4 pt-5 pb-4">
        <img src="/logo.png" alt="Logo ERP 4 Pilar" className="h-10 w-10 shrink-0 rounded-xl bg-white object-cover" />
        {!collapsed && (
          <div className="min-w-0">
            <p className="truncate text-base font-bold tracking-tight text-white">ERP 4 Pilar</p>
            <p className="truncate text-xs text-blue-300/80">{companyName}</p>
          </div>
        )}
      </div>

      {/* Pengguna yang masuk */}
      {!collapsed && (
        <div className="px-4 pb-3">
          <div className="flex items-start gap-2 rounded-xl border border-white/20 bg-white/10 px-3 py-2.5">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-white">{user.name}</p>
              <p className="truncate text-xs text-blue-300/80">{user.role}</p>
            </div>
            <form action={logoutAction} className="shrink-0">
              <button
                type="submit"
                className="rounded-lg bg-white/10 px-2.5 py-1 text-xs font-semibold text-blue-100 ring-1 ring-inset ring-white/20 hover:bg-white/20 hover:text-white"
              >
                Keluar
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Navigasi */}
      <nav className="flex-1 overflow-y-auto px-3 pb-4" aria-label="Menu utama">
        <NavLink href="/" label="Dashboard" active={pathname === "/"} collapsed={collapsed} icon="▦" />
        {PILLAR_ORDER.map((pid) => {
          const pillar = pillars.find((p) => p.id === pid);
          if (!pillar) return null;
          const subs = modules.filter((m) => m.pillar === pid);
          if (subs.length === 0) return null;
          const isOpen = openPillar === pid;
          return (
            <div key={pid} className="mt-1">
              <button
                type="button"
                onClick={() => {
                  if (collapsed) {
                    setCollapsed(false);
                    setPillarToggle(pid);
                  } else {
                    setPillarToggle(toggleOpenPillar(openPillar, pid));
                  }
                }}
                aria-expanded={isOpen}
                aria-label={`${isOpen ? "Tutup" : "Buka"} sub-menu ${pillar.short}`}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition ${
                  pathname === PILLAR_ROUTES[pid]
                    ? "bg-blue-800 text-white shadow-md"
                    : activePillar === pid
                      ? "text-white hover:bg-white/10"
                      : "text-blue-200 hover:bg-white/10 hover:text-white"
                }`}
              >
                <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[10px] font-bold text-white ${pillar.dot}`}>
                  {PILLAR_ICONS[pid]}
                </span>
                {!collapsed && (
                  <>
                    <span className="min-w-0 flex-1 truncate">{pillar.short}</span>
                    <span aria-hidden="true" className="shrink-0 text-xs text-blue-300/80">
                      {isOpen ? "▾" : "▸"}
                    </span>
                  </>
                )}
              </button>
              {!collapsed && isOpen && (
                <div className="mt-0.5 ml-4 border-l border-white/15 pl-3">
                  <Link
                    href={PILLAR_ROUTES[pid]}
                    onClick={() => setMobileOpen(false)}
                    className={`block rounded-lg px-3 py-2 text-[13px] leading-snug transition ${
                      pathname === PILLAR_ROUTES[pid] ? "bg-white/15 font-semibold text-white" : "text-blue-300/80 hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    Ringkasan
                  </Link>
                  {subs.map((m) => (
                    <Link
                      key={m.href}
                      href={m.href}
                      onClick={() => setMobileOpen(false)}
                      className={`block rounded-lg px-3 py-2 text-[13px] leading-snug transition ${
                        pathname === m.href ? "bg-white/15 font-semibold text-white" : "text-blue-300/80 hover:bg-white/10 hover:text-white"
                      }`}
                    >
                      {m.name}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          );
        })}
        {/* Pengaturan */}
        <div className="mt-4 border-t border-white/15 pt-3">
          {!collapsed && (
            <p className="px-3 pb-1 text-[11px] font-semibold tracking-wider text-blue-300/70 uppercase">Pengaturan</p>
          )}
          <NavLink href="/pengaturan/keamanan" label="Keamanan" active={pathname === "/pengaturan/keamanan"} collapsed={collapsed} icon="⚿" />
          <NavLink href="/pengaturan/perusahaan" label="Perusahaan" active={pathname === "/pengaturan/perusahaan"} collapsed={collapsed} icon="⚙" />
          <Link
            href="/pengaturan/approval"
            onClick={() => setMobileOpen(false)}
            className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
              pathname === "/pengaturan/approval" ? "bg-blue-800 text-white shadow-md" : "text-blue-200 hover:bg-white/10 hover:text-white"
            }`}
          >
            <span className="flex h-6 w-6 shrink-0 items-center justify-center text-base">✓</span>
            {!collapsed && (
              <>
                <span className="min-w-0 flex-1 truncate">Approval</span>
                {pendingApprovals > 0 && (
                  <span className="shrink-0 rounded-full bg-amber-400 px-2 py-0.5 text-[11px] font-bold text-[#0a0f38]">
                    {pendingApprovals}
                  </span>
                )}
              </>
            )}
          </Link>
          <NavLink href="/pengaturan/audit-log" label="Audit Log" active={pathname === "/pengaturan/audit-log"} collapsed={collapsed} icon="≣" />
          {canManageUsers && (
            <NavLink href="/pengaturan/pengguna" label="Pengguna" active={pathname === "/pengaturan/pengguna"} collapsed={collapsed} icon="👤" />
          )}
        </div>
        {canManageAccess && (
          <div className="mt-4 border-t border-white/15 pt-3">
            <NavLink href="/pengaturan/hak-akses" label="Hak Akses" active={pathname === "/pengaturan/hak-akses"} collapsed={collapsed} icon="⚿" />
          </div>
        )}
      </nav>

      {/* Ciutkan (desktop) */}
      <div className="hidden border-t border-white/15 p-3 lg:block">
        <button
          type="button"
          onClick={() => setCollapsed(!collapsed)}
          className="w-full rounded-xl px-3 py-2 text-left text-xs font-semibold text-blue-300/70 hover:bg-white/10 hover:text-white"
        >
          {collapsed ? "»" : "« Ciutkan menu"}
        </button>
      </div>

      {/* Brand RancangAlur — paling bawah */}
      {!collapsed && (
        <div className="border-t border-white/15 px-4 pt-2 pb-4 text-center">
          <p className="text-[11px] leading-tight text-blue-300/70">by</p>
          <div className="mx-auto mt-1 w-[140px] rounded-xl bg-white p-1.5">
            <img src="/rancang-alur.png" alt="RancangAlur" className="h-auto w-full" />
          </div>
          <p className="mt-1.5 text-[11px] font-medium leading-tight text-blue-200">Rancang Sistem Sesuai Alurmu</p>
        </div>
      )}
    </div>
  );

  return (
    <>
      {/* Bar atas (HP) */}
      <div className="sticky top-0 z-40 flex items-center gap-3 border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur lg:hidden">
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          aria-label="Buka menu"
          className="rounded-xl border border-slate-200 px-3 py-2 text-base font-bold text-slate-700"
        >
          ☰
        </button>
        <img src="/logo.png" alt="Logo ERP 4 Pilar" className="h-9 w-9 shrink-0 rounded-lg bg-white object-cover" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-base font-bold tracking-tight text-slate-900">ERP 4 Pilar</p>
          <p className="truncate text-xs text-slate-500">{companyName}</p>
        </div>
        <span className="shrink-0 rounded-full bg-blue-800 px-3 py-1 text-xs font-semibold text-white">{user.role}</span>
      </div>

      {/* Sidebar desktop */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 hidden bg-gradient-to-b from-[#0a0f38] to-[#141a52] transition-all lg:block ${collapsed ? "w-20" : "w-64"}`}
        aria-label="Sidebar"
      >
        {nav}
      </aside>

      {/* Drawer (HP) */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button type="button" aria-label="Tutup menu" onClick={() => setMobileOpen(false)} className="absolute inset-0 bg-[#0a0f38]/60" />
          <aside className="absolute inset-y-0 left-0 w-72 max-w-[85vw] bg-gradient-to-b from-[#0a0f38] to-[#141a52] shadow-2xl">
            <div className="flex justify-end p-2">
              <button type="button" onClick={() => setMobileOpen(false)} aria-label="Tutup" className="rounded-lg px-3 py-2 text-lg text-blue-300/80 hover:text-white">
                ✕
              </button>
            </div>
            <div className="h-[calc(100%-3rem)]">{nav}</div>
          </aside>
        </div>
      )}

      {/* Navigasi bawah (HP) */}
      <nav className="fixed inset-x-0 bottom-0 z-40 flex overflow-x-auto border-t border-slate-200 bg-white/95 backdrop-blur lg:hidden" aria-label="Navigasi cepat">
        {[
          { href: "/", label: "Dashboard", pillar: null as PillarId | null },
          ...PILLAR_ORDER.filter((pid) => modules.some((m) => m.pillar === pid)).map((pid) => ({
            href: PILLAR_ROUTES[pid],
            label: pillars.find((p) => p.id === pid)?.short ?? pid,
            pillar: pid as PillarId | null,
          })),
        ].map((n) => (
          <Link
            key={n.href}
            href={n.href}
            className={`min-w-[4.75rem] flex-1 px-1 py-2.5 text-center text-[11px] font-semibold ${
              (n.pillar === null && pathname === "/") || (n.pillar !== null && pillarOf(pathname) === n.pillar) ? "text-blue-800" : "text-slate-400"
            }`}
          >
            {n.label}
          </Link>
        ))}
      </nav>
    </>
  );
}

function NavLink({ href, label, active, collapsed, icon }: { href: string; label: string; active: boolean; collapsed: boolean; icon: string }) {
  return (
    <Link
      href={href}
      className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
        active ? "bg-blue-800 text-white shadow-md" : "text-blue-200 hover:bg-white/10 hover:text-white"
      }`}
    >
      <span className="flex h-6 w-6 shrink-0 items-center justify-center text-base">{icon}</span>
      {!collapsed && <span className="min-w-0 flex-1 truncate">{label}</span>}
    </Link>
  );
}
