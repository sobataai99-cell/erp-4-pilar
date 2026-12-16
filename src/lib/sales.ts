import { eq } from "drizzle-orm";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { getSessionUser } from "@/lib/auth";

/**
 * Master orang untuk penjualan (keputusan pemilik 2026-12-16).
 *
 * Kolom Sales WAJIB dipilih di lead, sales order, dan POS. Ada tiga
 * keadaan yang sengaja dibedakan di database:
 * - salesEmployeeId terisi + salesNoSales=false: ditangani sales itu.
 * - salesEmployeeId null + salesNoSales=true: pengguna secara sadar
 *   memilih "Tanpa sales" (mis. owner langsung / walk-in tanpa sales).
 * - keduanya kosong/false: data lama "belum tercatat" (tidak dikarang).
 */

export const NO_SALES_VALUE = "__tanpa_sales__";

export type SalesAssignment = {
  salesEmployeeId: string | null;
  salesNoSales: boolean;
};

export type SalesOption = { id: string; name: string; position: string };

/** Nilai dropdown untuk assignment yang sudah tersimpan; "" = belum tercatat. */
export function salesSelectionValue(a: Partial<SalesAssignment> | null | undefined): string {
  if (!a) return "";
  if (a.salesNoSales) return NO_SALES_VALUE;
  return a.salesEmployeeId ?? "";
}

/** Label laporan: nama sales / Tanpa sales / Belum tercatat. */
export function salesAssignmentLabel(
  a: Partial<SalesAssignment> | null | undefined,
  employeeName?: string | null,
): string {
  if (a?.salesNoSales) return "Tanpa sales";
  if (a?.salesEmployeeId) return employeeName || a.salesEmployeeId;
  return "Belum tercatat";
}

/**
 * Parse + validasi pilihan dropdown Sales di server.
 * Kosong/tidak memilih DITOLAK. "Tanpa sales" adalah pilihan sah yang
 * eksplisit. Karyawan harus aktif dan bertanda isSales.
 */
export async function parseSalesSelection(
  value: unknown,
): Promise<{ ok: true; assignment: SalesAssignment; employeeName: string | null } | { ok: false; error: string }> {
  const raw = typeof value === "string" ? value.trim() : "";
  if (!raw) return { ok: false, error: "Sales wajib dipilih — pilih karyawan sales atau \"Tanpa sales\"." };
  if (raw === NO_SALES_VALUE) {
    return { ok: true, assignment: { salesEmployeeId: null, salesNoSales: true }, employeeName: null };
  }
  if (!db) return { ok: false, error: "Database tidak tersedia." };
  const [employee] = await db.select().from(schema.employees).where(eq(schema.employees.id, raw));
  if (!employee) return { ok: false, error: "Karyawan sales tidak ditemukan." };
  if (employee.status !== "aktif") return { ok: false, error: `${employee.name} tidak aktif, tidak bisa dipilih sebagai sales.` };
  if (!employee.isSales) return { ok: false, error: `${employee.name} belum ditandai sebagai sales di Data Karyawan.` };
  return {
    ok: true,
    assignment: { salesEmployeeId: employee.id, salesNoSales: false },
    employeeName: employee.name,
  };
}

/** Assignment yang sudah tersimpan dianggap sah bila sales-nya masih ada atau Tanpa sales eksplisit. */
export function hasSalesAssignment(a: Partial<SalesAssignment> | null | undefined): boolean {
  return Boolean(a?.salesNoSales || a?.salesEmployeeId);
}

/** Daftar karyawan aktif bertanda sales untuk dropdown. */
export async function loadSalesOptions(): Promise<SalesOption[]> {
  if (!db) return [];
  try {
    const rows = await db.select().from(schema.employees);
    return rows
      .filter((e) => e.status === "aktif" && e.isSales)
      .sort((a, b) => a.name.localeCompare(b.name, "id"))
      .map((e) => ({ id: e.id, name: e.name, position: e.position }));
  } catch {
    return [];
  }
}

/**
 * Default dropdown dari akun login: karyawan terhubung yang aktif +
 * bertanda sales. Bila akun tidak terhubung / bukan sales, kosong —
 * pengguna tetap wajib memilih sendiri (termasuk "Tanpa sales").
 */
export async function currentLoginSalesSelection(): Promise<string> {
  if (!db) return "";
  try {
    const user = await getSessionUser();
    if (!user?.employeeId) return "";
    const [employee] = await db.select().from(schema.employees).where(eq(schema.employees.id, user.employeeId));
    if (!employee || employee.status !== "aktif" || !employee.isSales) return "";
    return employee.id;
  } catch {
    return "";
  }
}
