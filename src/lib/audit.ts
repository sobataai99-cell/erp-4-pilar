import { eq } from "drizzle-orm";
import { db } from "@/db";
import * as schema from "@/db/schema";

/**
 * Satu log pusat (Pengaturan › Audit Log) — keputusan Amir 2026-12-17.
 * Hanya perubahan data yang dicatat; membuka halaman tidak dicatat.
 * Audit tidak boleh menggagalkan aksi utama.
 */
export async function writeAudit(input: {
  actor: string;
  action: string;
  note?: string;
  menu?: string;
  entity?: string;
  beforeValue?: string;
  afterValue?: string;
}): Promise<void> {
  if (!db) return;
  try {
    let actorRole = "";
    try {
      const users = await db.select().from(schema.users).where(eq(schema.users.name, input.actor));
      actorRole = users[0]?.role ?? "";
    } catch { /* peran opsional */ }
    await db.insert(schema.auditLogs).values({
      companyId: 1,
      actor: input.actor,
      actorRole,
      menu: input.menu ?? inferMenu(input.action),
      entity: input.entity ?? "",
      action: input.action,
      note: input.note ?? "",
      beforeValue: input.beforeValue ?? "",
      afterValue: input.afterValue ?? "",
    });
  } catch { /* audit tidak boleh menggagalkan aksi utama */ }
}

export function inferMenu(action: string): string {
  const a = action.toLowerCase();
  if (a.includes("lead") || a.includes("campaign") || a.includes("kampanye") || a.includes("aktivitas marketing")) return "Marketing";
  if (a.includes("quotation") || a.includes("sales order") || a.includes(" so ") || a.includes("pos") || a.includes("customer") || a.includes("member") || a.includes("target")) return "Sales";
  if (a.includes("po ") || a.includes("supplier") || a.includes("pembelian")) return "Purchasing";
  if (a.includes("stok") || a.includes("gudang")) return "Inventory";
  if (a.includes("work order") || a.includes("produksi") || a.includes("qc") || a.includes("produk")) return "Produksi";
  if (a.includes("pengiriman") || a.includes("delivery")) return "Logistik";
  if (a.includes("jurnal") || a.includes("kas") || a.includes("piutang") || a.includes("hutang") || a.includes("budget") || a.includes("pajak") || a.includes("periode") || a.includes("tutup")) return "Finansial";
  if (a.includes("karyawan") || a.includes("absensi") || a.includes("cuti") || a.includes("payroll") || a.includes("lowongan") || a.includes("training")) return "HR";
  if (a.includes("aset") || a.includes("perawatan") || a.includes("depresiasi")) return "Asset & Maintenance";
  if (a.includes("proyek") || a.includes("project")) return "Project Management";
  if (a.includes("modul") || a.includes("hak akses") || a.includes("pengguna") || a.includes("login") || a.includes("kata sandi") || a.includes("2fa") || a.includes("approval") || a.includes("perusahaan")) return "Pengaturan";
  return "Umum";
}
