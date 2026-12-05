import { cookies } from "next/headers";
import { CATALOG_MODULES, CATALOG_ROLES, defaultLevel, type Level, type PillarId } from "./catalog";
import { db } from "@/db";
import * as schema from "@/db/schema";

/**
 * Hak akses (RBAC) — least-privilege.
 * Role aktif disimpan di cookie "erp-role" (nama role, bukan id, supaya
 * stabil antara mode database dan mode seed). Default: Owner.
 * Menu dan tombol aksi difilter berdasarkan matriks hak akses.
 */

export const ROLE_COOKIE = "erp-role";
export const DEFAULT_ROLE = "Owner";

const RANK: Record<Level, number> = { none: 0, lihat: 1, kelola: 2, approve: 3, penuh: 4 };

export function can(level: Level, required: Level): boolean {
  return RANK[level] >= RANK[required];
}

export async function getActiveRole(): Promise<string> {
  const c = await cookies();
  const name = c.get(ROLE_COOKIE)?.value ?? DEFAULT_ROLE;
  return CATALOG_ROLES.some((r) => r.name === name) ? name : DEFAULT_ROLE;
}

/** Matriks hak akses role aktif: nama modul → level. */
export async function getPermissionMap(): Promise<Map<string, Level>> {
  const role = await getActiveRole();
  const map = new Map<string, Level>();
  if (db) {
    try {
      const roles = await db.select().from(schema.roles);
      const roleRow = roles.find((r) => r.name === role);
      const modules = await db.select().from(schema.modules);
      const perms = await db.select().from(schema.permissions);
      for (const m of modules) {
        const p = roleRow ? perms.find((x) => x.roleId === roleRow.id && x.moduleId === m.id) : undefined;
        map.set(m.name, (p?.level as Level) ?? defaultLevel(role, m.pillar as PillarId, m.name));
      }
      return map;
    } catch {
      // jatuh ke default katalog bila database tidak bisa dijangkau
    }
  }
  for (const m of CATALOG_MODULES) map.set(m.name, defaultLevel(role, m.pillar, m.name));
  return map;
}

export async function moduleLevel(moduleName: string): Promise<Level> {
  const map = await getPermissionMap();
  return map.get(moduleName) ?? "none";
}

/** Role aktif boleh mengelola (Kelola/Approve/Penuh) modul ini? */
export async function canManage(moduleName: string): Promise<boolean> {
  return can(await moduleLevel(moduleName), "kelola");
}

/** Modul yang boleh dilihat role aktif (untuk sidebar). */
export async function visibleModules(): Promise<{ pillar: PillarId; name: string; level: Level }[]> {
  const map = await getPermissionMap();
  return CATALOG_MODULES.filter((m) => (map.get(m.name) ?? "none") !== "none").map((m) => ({
    pillar: m.pillar,
    name: m.name,
    level: map.get(m.name) ?? "none",
  }));
}

/** Halaman Hak Akses hanya untuk Owner & Direktur. */
export async function canManageAccess(): Promise<boolean> {
  const role = await getActiveRole();
  return role === "Owner" || role === "Direktur";
}
