/**
 * Uji HTTP logic Marketing 2026-12-18. Server: npx next start -p 3105
 * Jalankan: npx tsx --env-file=.env.local scripts/test-marketing-logic-http.ts
 */
import { config } from "dotenv";
config({ path: ".env.local" });
import { eq } from "drizzle-orm";
import { db } from "../src/db";
import * as schema from "../src/db/schema";

let passed = 0, failed = 0;
function check(name: string, ok: boolean, detail = "") {
  if (ok) { passed++; console.log(`  ✓ ${name}`); }
  else { failed++; console.log(`  ✗ ${name} ${detail}`); }
}
const BASE = process.env.TEST_BASE ?? "http://localhost:3105";

async function main() {
  if (!db) throw new Error("DATABASE_URL belum diisi");
  const users = await db.select().from(schema.users);
  const owner = users.find((u) => u.role === "Owner") ?? users[0];
  const token = `uji-logic-${Date.now()}`;
  await db.insert(schema.sessions).values({ id: token, companyId: 1, userId: owner.id, expiresAt: new Date(Date.now() + 3600_000) });
  const get = async (path: string) => {
    const res = await fetch(`${BASE}${path}`, { headers: { cookie: `erp-session=${token}` }, redirect: "manual" });
    const html = (await res.text()).replace(/<!--.*?-->/g, "");
    return { status: res.status, html };
  };
  try {
    const camp = await get("/marketing/campaigns?tab=input");
    check("Input Campaign: Jenis Campaign wajib", camp.status === 200 && camp.html.includes("Jenis Campaign") && camp.html.includes("Pilih jenis campaign"));
    check("Perencanaan channel opsional", camp.html.includes("Perencanaan — channel rencana distribusi (opsional)"));
    check("tanpa isian biaya terpakai manual campaign", !camp.html.includes("Biaya terpakai (Rp)"));
    check("Input Aktivitas multi-channel", camp.html.includes("Input Aktivitas Marketing") && camp.html.includes("Channel yang Digunakan"));

    const dash = await get("/marketing/campaigns?tab=dashboard");
    check("Dashboard rapot rencana vs realisasi", dash.status === 200 && dash.html.includes("Anggaran rencana") && dash.html.includes("Biaya terpakai (aktivitas)"));

    const leads = await get("/marketing/leads");
    check("Form lead asal-usul satu dropdown", leads.status === 200 && leads.html.includes("Asal-usul lead") && leads.html.includes("Bukan aktivitas Marketing — datang sendiri/referral"));
    check("tanpa dropdown Campaign terpisah di form lead", !leads.html.includes("Pilih campaign"));
    check("badge New/Exg compact", leads.html.includes(">New<") || leads.html.includes(">Exg<"));
    check("tanpa badge Lead New/Lead Eksisting panjang di daftar", !leads.html.includes(">Lead New</span>") && !leads.html.includes(">Lead Eksisting</span>"));
    check("tanpa alamat detail customer di daftar", !leads.html.includes("Jl Wonoerjo"));
    check("tanpa tulisan tombol Buka WhatsApp/Buka akun", !leads.html.includes(">Buka WhatsApp<") && !leads.html.includes(">Buka akun"));
    check("tahap+aksi satu kolom", leads.html.includes("Tahap / Aksi"));

    const pipeline = await get("/sales/pipeline");
    check("Form Sales Lead New personal + Eksisting", pipeline.status === 200 && pipeline.html.includes("Tambah Lead New (kontak personal Sales)") && pipeline.html.includes("Tambah Lead Eksisting (kontak personal Sales)"));
  } finally {
    await db.delete(schema.sessions).where(eq(schema.sessions.id, token));
  }
  console.log(`\nHasil: ${passed} lulus, ${failed} gagal`);
  if (failed > 0) process.exit(1);
}
main().catch((e) => { console.error(e); process.exit(1); });
