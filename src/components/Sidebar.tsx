"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import type { PillarId } from "@/lib/catalog";
import { PILLAR_ROUTES, resolveOpenPillar, toggleOpenPillar, type MenuSectionId, type PillarToggleState } from "@/lib/menu";
import { logoutAction } from "@/app/actions-auth";

export type NavModule = { pillar: PillarId; name: string; href: string; level: string };
export type NavPillar = { id: PillarId; name: string; short: string; dot: string };
export type NavUser = { name: string; role: string };

const PILLAR_ORDER: PillarId[] = ["marketing", "sales", "purchasing", "inventory", "produksi", "logistik", "finansial", "hr", "aset", "project", "bi"];

type IconName =
  | "dashboard"
  | "megaphone"
  | "trending-up"
  | "package"
  | "factory"
  | "wallet"
  | "users"
  | "settings"
  | "shield"
  | "building"
  | "check-circle"
  | "scroll"
  | "user"
  | "key"
  | "lock"
  | "warehouse"
  | "truck"
  | "wrench"
  | "folder"
  | "bar-chart";

/** Simbol tiap menu utama (aturan 2026-12-14: simbol, bukan singkatan huruf). */
const PILLAR_ICONS: Record<PillarId, IconName> = {
  marketing: "megaphone",
  sales: "trending-up",
  purchasing: "package",
  inventory: "warehouse",
  produksi: "factory",
  logistik: "truck",
  finansial: "wallet",
  hr: "users",
  aset: "wrench",
  project: "folder",
  bi: "bar-chart",
};

/** Simbol kecil sub-menu Pengaturan. */
const PENGATURAN_ICONS: Record<string, IconName> = {
  "/pengaturan/keamanan": "shield",
  "/pengaturan/perusahaan": "building",
  "/pengaturan/approval": "check-circle",
  "/pengaturan/audit-log": "scroll",
  "/pengaturan/pengguna": "user",
  "/pengaturan/hak-akses": "key",
  "/pengaturan/modul-paket": "package",
  "/pengaturan/aturan": "scroll",
  "/pengaturan/master-aktivitas": "megaphone",
};

/** Simbol kecil sub-menu pilar tertentu (yang lain teks saja agar tidak ramai). */
const MODULE_ICONS: Record<string, IconName> = {
  "Tutup Buku": "lock",
  "Campaign & Promosi": "bar-chart",
  "Aktivitas Marketing": "megaphone",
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
  const searchParams = useSearchParams();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  // undefined = ikuti default pathname; null = ditutup manual; MenuSectionId = dibuka manual.
  const [pillarToggle, setPillarToggle] = useState<PillarToggleState>(undefined);

  // Pindah halaman: reset ke default (menu halaman aktif terbuka), lalu
  // klik manual pada halaman baru tetap menang.
  useEffect(() => {
    setPillarToggle(undefined);
  }, [pathname]);

  const pillarOf = (href: string): MenuSectionId | null => {
    // Route modul lama tidak berubah (mis. Sales tetap di /marketing/* dan
    // Purchasing tetap di /produksi/*), jadi bagian aktif ditentukan dari
    // modul yang cocok, bukan sekadar awalan URL.
    const landing = PILLAR_ORDER.find((pid) => PILLAR_ROUTES[pid] === href);
    if (landing) return landing;
    const matched = [...modules]
      .sort((a, b) => b.href.length - a.href.length)
      .find((m) => {
        const mPath = m.href.split("?")[0];
        return href === mPath || href.startsWith(`${mPath}/`);
      });
    if (matched) return matched.pillar;
    if (href.startsWith("/sales")) return "sales";
    if (href.startsWith("/inventory")) return "inventory";
    if (href.startsWith("/logistik")) return "logistik";
    if (href.startsWith("/aset")) return "aset";
    if (href.startsWith("/project")) return "project";
    if (href.startsWith("/bi")) return "bi";
    if (href.startsWith("/marketing")) return "marketing";
    if (href.startsWith("/produksi")) return "produksi";
    if (href.startsWith("/finansial")) return "finansial";
    if (href.startsWith("/hr")) return "hr";
    if (href.startsWith("/pengaturan")) return "pengaturan";
    return null;
  };
  const activePillar = pillarOf(pathname);
  const openPillar = resolveOpenPillar(pillarToggle, activePillar);

  // Penanda aktif sub-menu membaca tab untuk halaman ber-tab yang jadi
  // sub-menu sejajar (Campaign & Promosi / Aktivitas Marketing, pilihan B
  // Amir 2026-12-21). Tab bawaan halaman campaign = dashboard; tautan
  // lama tab=input membuka Aktivitas + pop-up input, jadi aktifnya
  // Aktivitas Marketing.
  const isModuleActive = (href: string): boolean => {
    const [mPath, mQuery] = href.split("?");
    if (pathname !== mPath) return false;
    if (!mQuery) return true;
    const wantTab = new URLSearchParams(mQuery).get("tab");
    if (!wantTab) return true;
    const rawTab = searchParams.get("tab");
    const effectiveTab = rawTab === "aktivitas" || rawTab === "input" ? "aktivitas" : "dashboard";
    return wantTab === effectiveTab;
  };

  // Pengaturan = satu menu berpanah dengan sub-menu (aturan 2026-12-14),
  // bukan label bagian yang selalu terbuka. Visibilitas tiap item sama
  // seperti sebelumnya; menu tampil bila ada minimal satu sub-item.
  const pengaturanItems: { href: string; label: string; badge?: number }[] = [
    { href: "/pengaturan/keamanan", label: "Keamanan" },
    { href: "/pengaturan/perusahaan", label: "Perusahaan" },
    { href: "/pengaturan/approval", label: "Approval", badge: pendingApprovals },
    { href: "/pengaturan/audit-log", label: "Audit Log" },
    ...(canManageUsers ? [{ href: "/pengaturan/pengguna", label: "Pengguna" }] : []),
    ...(canManageAccess ? [{ href: "/pengaturan/hak-akses", label: "Hak Akses" }] : []),
    ...(canManageAccess ? [{ href: "/pengaturan/modul-paket", label: "Modul & Paket" }] : []),
    { href: "/pengaturan/aturan", label: "Aturan & Keputusan" },
    { href: "/pengaturan/master-aktivitas", label: "Master Aktivitas" },
  ];
  const pengaturanOpen = openPillar === "pengaturan";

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
        <NavLink href="/" label="Dashboard" active={pathname === "/"} collapsed={collapsed} icon="dashboard" />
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
                title={collapsed ? pillar.short : undefined}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition ${collapsed ? "justify-center" : ""} ${
                  pathname === PILLAR_ROUTES[pid]
                    ? "bg-blue-800 text-white shadow-md"
                    : activePillar === pid
                      ? "text-white hover:bg-white/10"
                      : "text-blue-200 hover:bg-white/10 hover:text-white"
                }`}
              >
                <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-white ${pillar.dot}`}>
                  <MenuIcon name={PILLAR_ICONS[pid]} />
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
                      className={`flex items-center gap-2 rounded-lg px-3 py-2 text-[13px] leading-snug transition ${
                        isModuleActive(m.href) ? "bg-white/15 font-semibold text-white" : "text-blue-300/80 hover:bg-white/10 hover:text-white"
                      }`}
                    >
                      {MODULE_ICONS[m.name] && (
                        <span className="shrink-0 opacity-80">
                          <MenuIcon name={MODULE_ICONS[m.name]} small />
                        </span>
                      )}
                      <span className="min-w-0 flex-1 truncate">{m.name}</span>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          );
        })}
        {/* Pengaturan: menu berpanah + sub-menu, sama seperti pilar */}
        {pengaturanItems.length > 0 && (
          <div className="mt-1">
            <button
              type="button"
              onClick={() => {
                if (collapsed) {
                  setCollapsed(false);
                  setPillarToggle("pengaturan");
                } else {
                  setPillarToggle(toggleOpenPillar(openPillar, "pengaturan"));
                }
              }}
              aria-expanded={pengaturanOpen}
              aria-label={`${pengaturanOpen ? "Tutup" : "Buka"} sub-menu Pengaturan`}
              title={collapsed ? "Pengaturan" : undefined}
              className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition ${collapsed ? "justify-center" : ""} ${
                activePillar === "pengaturan" ? "text-white hover:bg-white/10" : "text-blue-200 hover:bg-white/10 hover:text-white"
              }`}
            >
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-slate-500 text-white">
                <MenuIcon name="settings" />
              </span>
              {!collapsed && (
                <>
                  <span className="min-w-0 flex-1 truncate">Pengaturan</span>
                  {pendingApprovals > 0 && (
                    <span className="shrink-0 rounded-full bg-amber-400 px-2 py-0.5 text-[11px] font-bold text-[#0a0f38]">
                      {pendingApprovals}
                    </span>
                  )}
                  <span aria-hidden="true" className="shrink-0 text-xs text-blue-300/80">
                    {pengaturanOpen ? "▾" : "▸"}
                  </span>
                </>
              )}
            </button>
            {!collapsed && pengaturanOpen && (
              <div className="mt-0.5 ml-4 border-l border-white/15 pl-3">
                {pengaturanItems.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={`flex items-center gap-2 rounded-lg px-3 py-2 text-[13px] leading-snug transition ${
                      pathname === item.href ? "bg-white/15 font-semibold text-white" : "text-blue-300/80 hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    <span className="shrink-0 opacity-80">
                      <MenuIcon name={PENGATURAN_ICONS[item.href] ?? "settings"} small />
                    </span>
                    <span className="min-w-0 flex-1 truncate">{item.label}</span>
                    {item.badge !== undefined && item.badge > 0 && (
                      <span className="shrink-0 rounded-full bg-amber-400 px-2 py-0.5 text-[11px] font-bold text-[#0a0f38]">
                        {item.badge}
                      </span>
                    )}
                  </Link>
                ))}
              </div>
            )}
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

function NavLink({ href, label, active, collapsed, icon }: { href: string; label: string; active: boolean; collapsed: boolean; icon: IconName }) {
  return (
    <Link
      href={href}
      title={collapsed ? label : undefined}
      className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${collapsed ? "justify-center" : ""} ${
        active ? "bg-blue-800 text-white shadow-md" : "text-blue-200 hover:bg-white/10 hover:text-white"
      }`}
    >
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-white/10 text-white">
        <MenuIcon name={icon} />
      </span>
      {!collapsed && <span className="min-w-0 flex-1 truncate">{label}</span>}
    </Link>
  );
}

/**
 * Ikon garis satu set (gaya Lucide, SVG inline tanpa dependency tambahan):
 * viewBox 24, stroke currentColor, ketebalan seragam. Simbol mewakili makna
 * menu supaya tetap dikenali saat sidebar diciutkan.
 */
function MenuIcon({ name, small = false }: { name: IconName; small?: boolean }) {
  const size = small ? 14 : 15;
  const common = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
    "data-menu-icon": name,
  };
  switch (name) {
    case "dashboard":
      return (
        <svg {...common}>
          <rect x="3" y="3" width="7" height="9" rx="1" />
          <rect x="14" y="3" width="7" height="5" rx="1" />
          <rect x="14" y="12" width="7" height="9" rx="1" />
          <rect x="3" y="16" width="7" height="5" rx="1" />
        </svg>
      );
    case "megaphone":
      return (
        <svg {...common}>
          <path d="m3 11 18-5v12L3 14v-3z" />
          <path d="M11.6 16.8a3 3 0 1 1-5.8-1.6" />
        </svg>
      );
    case "trending-up":
      return (
        <svg {...common}>
          <polyline points="22 7 13.5 15.5 8.5 10.5 2 17" />
          <polyline points="16 7 22 7 22 13" />
        </svg>
      );
    case "package":
      return (
        <svg {...common}>
          <path d="M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z" />
          <path d="M12 22V12" />
          <path d="m3.3 7 8.7 5 8.7-5" />
        </svg>
      );
    case "factory":
      return (
        <svg {...common}>
          <path d="M2 20a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8l-7 5V8l-7 5V4a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z" />
          <path d="M17 18h1" />
          <path d="M12 18h1" />
          <path d="M7 18h1" />
        </svg>
      );
    case "wallet":
      return (
        <svg {...common}>
          <path d="M21 12V7H5a2 2 0 0 1 0-4h14v4" />
          <path d="M3 5v14a2 2 0 0 0 2 2h16v-5" />
          <path d="M18 12a2 2 0 0 0 0 4h4v-4Z" />
        </svg>
      );
    case "users":
      return (
        <svg {...common}>
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      );
    case "settings":
      return (
        <svg {...common}>
          <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
          <circle cx="12" cy="12" r="3" />
        </svg>
      );
    case "shield":
      return (
        <svg {...common}>
          <path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" />
        </svg>
      );
    case "building":
      return (
        <svg {...common}>
          <rect x="4" y="2" width="16" height="20" rx="2" />
          <path d="M9 22v-4h6v4" />
          <path d="M8 6h.01" />
          <path d="M16 6h.01" />
          <path d="M12 6h.01" />
          <path d="M12 10h.01" />
          <path d="M12 14h.01" />
          <path d="M16 10h.01" />
          <path d="M16 14h.01" />
          <path d="M8 10h.01" />
          <path d="M8 14h.01" />
        </svg>
      );
    case "check-circle":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="10" />
          <path d="m9 12 2 2 4-4" />
        </svg>
      );
    case "scroll":
      return (
        <svg {...common}>
          <path d="M15 12h-5" />
          <path d="M15 8h-5" />
          <path d="M19 17V5a2 2 0 0 0-2-2H4" />
          <path d="M8 21h12a2 2 0 0 0 2-2v-2a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v2a2 2 0 0 0 2 2z" />
        </svg>
      );
    case "user":
      return (
        <svg {...common}>
          <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
          <circle cx="12" cy="7" r="4" />
        </svg>
      );
    case "key":
      return (
        <svg {...common}>
          <circle cx="7.5" cy="15.5" r="5.5" />
          <path d="m21 2-9.6 9.6" />
          <path d="m15.5 7.5 3 3L22 7l-3-3" />
        </svg>
      );
    case "warehouse":
      return (<svg {...common}><path d="M22 8.35V20a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8.35A2 2 0 0 1 3.26 6.5l8-3.2a2 2 0 0 1 1.48 0l8 3.2A2 2 0 0 1 22 8.35Z" /><path d="M6 18h12" /><path d="M6 14h12" /><rect x="6" y="10" width="12" height="12" /></svg>);
    case "truck":
      return (<svg {...common}><path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2" /><path d="M15 18h-5" /><path d="M15 8h4l3 5v4a1 1 0 0 1-1 1h-2" /><circle cx="7" cy="18" r="2" /><circle cx="17" cy="18" r="2" /></svg>);
    case "wrench":
      return (<svg {...common}><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" /></svg>);
    case "folder":
      return (<svg {...common}><path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z" /></svg>);
    case "bar-chart":
      return (<svg {...common}><path d="M3 3v18h18" /><path d="M18 17V9" /><path d="M13 17V5" /><path d="M8 17v-3" /></svg>);
    case "lock":
      return (
        <svg {...common}>
          <rect x="3" y="11" width="18" height="11" rx="2" />
          <path d="M7 11V7a5 5 0 0 1 10 0v4" />
        </svg>
      );
  }
}
