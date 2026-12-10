import { NextRequest } from "next/server";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { taxSummary } from "@/lib/tax";

/**
 * Ekspor CSV faktur pajak satu periode (GET ?periode=YYYY-MM).
 * Kolom: Nomor, Tanggal, DPP, PPn, Total, Status — ditambah baris rekap PPn.
 */

function csvField(v: string | number): string {
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

export async function GET(req: NextRequest): Promise<Response> {
  const raw = req.nextUrl.searchParams.get("periode") ?? "";
  const periode = /^\d{4}-\d{2}$/.test(raw) ? raw : new Date().toISOString().slice(0, 7);
  let invoices: { nomor: string; date: string; dpp: number; ppn: number; total: number; status: string }[] = [];
  if (db) {
    try {
      const rows = await db.select().from(schema.taxInvoices);
      invoices = rows
        .filter((t) => t.date.startsWith(periode))
        .sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
    } catch {
      invoices = [];
    }
  }
  const summary = await taxSummary(periode);
  const lines: string[] = [];
  lines.push(["Nomor", "Tanggal", "DPP", "PPn", "Total", "Status"].map(csvField).join(","));
  for (const t of invoices) {
    lines.push([t.nomor, t.date, t.dpp, t.ppn, t.total, t.status].map(csvField).join(","));
  }
  lines.push("");
  lines.push(["Rekap PPn periode " + periode, "", "", "", "", ""].map(csvField).join(","));
  lines.push(["PPn Keluaran", "", "", summary.keluaran, "", ""].map(csvField).join(","));
  lines.push(["PPn Masukan", "", "", summary.masukan, "", ""].map(csvField).join(","));
  lines.push(["PPn Harus Dibayar", "", "", summary.bayar, "", ""].map(csvField).join(","));
  const csv = "﻿" + lines.join("\r\n") + "\r\n";
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="faktur-pajak-${periode}.csv"`,
    },
  });
}
