"use server";

import { writeAudit } from "@/lib/audit";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { currentActor } from "@/lib/auth";
import { canManage } from "@/lib/rbac";
import { isValidPeriod, yearPeriods } from "@/lib/periods";

// ── Server Actions Target Omzet (Distribusi Target Omzet) ───────────────
// Konsep 2026-12-15: target disusun per bulan, New + Eksisting diisi
// manual semua; target tahunan otomatis jumlah 12 bulan. Diisi lewat
// grid setahun di halaman Target & Laporan Penjualan.

function num(v: FormDataEntryValue | null, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? Math.floor(n) : fallback;
}

async function logAudit(actor: string, action: string, note: string, extra?: { menu?: string; entity?: string; beforeValue?: string; afterValue?: string }) {
  await writeAudit({ actor, action, note, ...extra });
}

/**
 * Simpan grid target setahun: 12 bulan × (New + Eksisting).
 * Field form: year, new_1..new_12, existing_1..existing_12.
 * Baris sales_targets per periode diperbarui (target = New + Eksisting);
 * periode yang belum ada barisnya dibuat. Bulan yang totalnya 0 dan belum
 * ada barisnya tidak dibuat (tetap "belum ada target").
 * Hanya role yang boleh mengelola modul "Target & Laporan Penjualan".
 */
export async function saveYearTargets(formData: FormData): Promise<{ ok: boolean; message: string }> {
  if (!db) return { ok: false, message: "Database belum terhubung" };
  if (!(await canManage("Target & Laporan Penjualan"))) {
    return { ok: false, message: "Role Anda tidak boleh mengubah target" };
  }
  const year = num(formData.get("year"));
  if (year < 2000 || year > 2100) return { ok: false, message: "Tahun tidak valid" };
  const periods = yearPeriods(year);
  const rows = await db.select().from(schema.salesTargets);
  let yearNew = 0;
  let yearExisting = 0;
  const changed: string[] = [];
  const preserved: string[] = [];
  for (let i = 0; i < 12; i++) {
    const period = periods[i];
    if (!isValidPeriod(period)) continue;
    const targetNew = Math.max(0, num(formData.get(`new_${i + 1}`)));
    const targetExisting = Math.max(0, num(formData.get(`existing_${i + 1}`)));
    yearNew += targetNew;
    yearExisting += targetExisting;
    // Grid ini target PERUSAHAAN saja; rincian per sales tidak disentuh.
    const existing = rows.filter((r) => r.period === period && (r.targetScope ?? "perusahaan") === "perusahaan").sort((a, b) => a.id - b.id)[0];
    // Bulan lama yang totalnya tercatat tetapi pembagian New/Eksisting
    // belum diisi (mis. November 2026 Rp20jt, 0/0): grid menampilkan
    // input kosong, jadi simpan 0/0 TIDAK boleh menghapus totalnya.
    // Total lama dipertahankan sampai pembagiannya benar-benar diisi.
    if (existing && existing.target > 0 && existing.targetNew === 0 && existing.targetExisting === 0 && targetNew === 0 && targetExisting === 0) {
      preserved.push(period);
      continue;
    }
    if (existing) {
      if (existing.targetNew !== targetNew || existing.targetExisting !== targetExisting || existing.target !== targetNew + targetExisting) {
        await db
          .update(schema.salesTargets)
          .set({ target: targetNew + targetExisting, targetNew, targetExisting })
          .where(eq(schema.salesTargets.id, existing.id));
        changed.push(period);
      }
    } else if (targetNew + targetExisting > 0) {
      await db.insert(schema.salesTargets).values({
        companyId: 1,
        period,
        ownerName: "",
        ownerEmployeeId: null,
        targetScope: "perusahaan",
        target: targetNew + targetExisting,
        targetNew,
        targetExisting,
      });
      changed.push(period);
    }
  }
  await logAudit(
    await currentActor(),
    `Target omzet ${year} disimpan`,
    `Grid target setahun ${year}: New Rp${yearNew.toLocaleString("id-ID")} + Eksisting Rp${yearExisting.toLocaleString("id-ID")} = tahunan Rp${(yearNew + yearExisting).toLocaleString("id-ID")}. Bulan berubah: ${changed.length > 0 ? changed.join(", ") : "tidak ada"}.${preserved.length > 0 ? ` Total lama dipertahankan (pembagian belum diisi): ${preserved.join(", ")}.` : ""}`,
  );
  revalidatePath("/marketing/targets");
  revalidatePath("/sales/distribusi-target");
  revalidatePath("/finansial/tutup-buku");
  revalidatePath("/");
  return {
    ok: true,
    message: `Target ${year} tersimpan — tahunan Rp${(yearNew + yearExisting).toLocaleString("id-ID")} (New Rp${yearNew.toLocaleString("id-ID")} + Eksisting Rp${yearExisting.toLocaleString("id-ID")})${preserved.length > 0 ? `. Catatan: total lama ${preserved.join(", ")} dipertahankan karena pembagiannya belum diisi` : ""}`,
  };
}

/**
 * Simpan pembagian target satu baris target (jalur lama, dipertahankan).
 * Aturan: New + Eksisting harus sama dengan Total (bila salah satu diisi).
 */
export async function updateTargetSplit(formData: FormData): Promise<{ ok: boolean; message: string }> {
  if (!db) return { ok: false, message: "Database belum terhubung" };
  if (!(await canManage("Target & Laporan Penjualan"))) {
    return { ok: false, message: "Role Anda tidak boleh mengubah target" };
  }
  const id = num(formData.get("id"));
  const targetNew = Math.max(0, num(formData.get("targetNew")));
  const targetExisting = Math.max(0, num(formData.get("targetExisting")));
  const rows = await db.select().from(schema.salesTargets).where(eq(schema.salesTargets.id, id));
  if (rows.length === 0) return { ok: false, message: "Target tidak ditemukan" };
  const row = rows[0];
  if ((row.targetScope ?? "perusahaan") !== "perusahaan") {
    return { ok: false, message: "Target per sales diubah lewat form Target per Sales." };
  }
  if (targetNew + targetExisting > 0 && targetNew + targetExisting !== row.target) {
    return {
      ok: false,
      message: `Target New (${targetNew.toLocaleString("id-ID")}) + Target Eksisting (${targetExisting.toLocaleString("id-ID")}) harus sama dengan Total (${row.target.toLocaleString("id-ID")})`,
    };
  }
  await db
    .update(schema.salesTargets)
    .set({ targetNew, targetExisting })
    .where(eq(schema.salesTargets.id, id));
  await logAudit(
    await currentActor(),
    "Pembagian target diubah",
    `Target ${row.period} (${row.ownerName || "-"}): New Rp${targetNew.toLocaleString("id-ID")} + Eksisting Rp${targetExisting.toLocaleString("id-ID")} dari total Rp${row.target.toLocaleString("id-ID")}.`,
  );
  revalidatePath("/marketing/targets");
  revalidatePath("/sales/distribusi-target");
  revalidatePath("/");
  return { ok: true, message: "Pembagian target tersimpan" };
}

/**
 * Target per sales (rincian): pemilik terhubung ke karyawan sales.
 * Baris scope "sales" TIDAK ikut dijumlah ke target perusahaan /
 * Distribusi / hutang target. Kosong di grid perusahaan tetap berarti
 * target perusahaan seperti sebelumnya.
 */
export async function saveSalesTarget(formData: FormData): Promise<{ ok: boolean; message: string }> {
  if (!db) return { ok: false, message: "Database belum terhubung" };
  if (!(await canManage("Target & Laporan Penjualan"))) {
    return { ok: false, message: "Role Anda tidak boleh mengubah target" };
  }
  const employeeId = String(formData.get("employeeId") ?? "").trim();
  const period = String(formData.get("period") ?? "").trim();
  const targetNew = Math.max(0, num(formData.get("targetNew")));
  const targetExisting = Math.max(0, num(formData.get("targetExisting")));
  if (!employeeId) return { ok: false, message: "Pilih karyawan sales dulu." };
  if (!isValidPeriod(period)) return { ok: false, message: "Periode tidak valid (format YYYY-MM)." };
  const [employee] = await db.select().from(schema.employees).where(eq(schema.employees.id, employeeId));
  if (!employee) return { ok: false, message: "Karyawan tidak ditemukan." };
  if (employee.status !== "aktif" || !employee.isSales) {
    return { ok: false, message: `${employee.name} bukan karyawan sales aktif.` };
  }
  const rows = await db.select().from(schema.salesTargets);
  const existing = rows.find(
    (r) => r.period === period && r.targetScope === "sales" && r.ownerEmployeeId === employeeId,
  );
  const total = targetNew + targetExisting;
  if (existing) {
    await db
      .update(schema.salesTargets)
      .set({ ownerName: employee.name, target: total, targetNew, targetExisting })
      .where(eq(schema.salesTargets.id, existing.id));
  } else {
    await db.insert(schema.salesTargets).values({
      companyId: 1,
      period,
      ownerName: employee.name,
      ownerEmployeeId: employeeId,
      targetScope: "sales",
      target: total,
      targetNew,
      targetExisting,
    });
  }
  await logAudit(
    await currentActor(),
    `Target per sales ${period} disimpan`,
    `${employee.name} (${employeeId}): New Rp${targetNew.toLocaleString("id-ID")} + Eksisting Rp${targetExisting.toLocaleString("id-ID")} = Rp${total.toLocaleString("id-ID")}. Rincian per sales, tidak mengubah target perusahaan.`,
  );
  revalidatePath("/marketing/targets");
  revalidatePath("/sales/distribusi-target");
  revalidatePath("/");
  return { ok: true, message: `Target ${employee.name} ${period} tersimpan: Rp${total.toLocaleString("id-ID")}.` };
}
