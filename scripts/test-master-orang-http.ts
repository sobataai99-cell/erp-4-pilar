/**
 * Uji HTTP paket master orang + referral.
 * Server: npm run build && npx next start -p 3101
 * Jalankan: BASE_URL=http://localhost:3101 npx tsx --env-file=.env.local scripts/test-master-orang-http.ts
 */
import { config } from "dotenv";
config({ path: ".env.local" });
import crypto from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { eq } from "drizzle-orm";
import { db } from "../src/db";
import * as schema from "../src/db/schema";

const BASE = process.env.BASE_URL ?? "http://localhost:3101";
let passed = 0;
let failed = 0;
function check(name: string, ok: boolean, detail = "") {
  if (ok) {
    passed++;
    console.log(`  ✓ ${name}`);
  } else {
    failed++;
    console.log(`  ✗ ${name} ${detail}`);
  }
}

function findActionId(exportedName: string): string {
  const roots = [".next/server/app", ".next/server"];
  const files: string[] = [];
  const walk = (dir: string) => {
    if (!existsSync(dir)) return;
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (entry.name === "server-reference-manifest.json") files.push(path);
    }
  };
  roots.forEach(walk);
  for (const file of files) {
    const manifest = JSON.parse(readFileSync(file, "utf8"));
    for (const [id, entry] of Object.entries<any>(manifest?.node ?? {})) {
      if (entry?.exportedName === exportedName) return id;
    }
  }
  throw new Error(`Action ${exportedName} tidak ditemukan — jalankan npm run build dulu`);
}

async function main() {
  if (!db) throw new Error("DATABASE_URL belum diisi di .env.local");
  const users = await db.select().from(schema.users);
  const agus = users.find((u) => u.username === "agus");
  const owner = users.find((u) => u.role === "Owner" && u.active);
  if (!agus || !owner) throw new Error("User agus/Owner tidak ditemukan");
  const tokens: string[] = [];
  const makeCookie = async (userId: number) => {
    const token = crypto.randomBytes(32).toString("hex");
    tokens.push(token);
    await db!.insert(schema.sessions).values({
      id: token, companyId: 1, userId, expiresAt: new Date(Date.now() + 60 * 60 * 1000),
    });
    return `erp-session=${token}`;
  };
  const cookieAgus = await makeCookie(agus.id);
  const cookieOwner = await makeCookie(owner.id);
  const get = async (path: string, cookie: string) => {
    const res = await fetch(`${BASE}${path}`, { headers: { cookie }, redirect: "manual" });
    const text = (await res.text()).replace(/<!-- -->/g, "");
    return { status: res.status, text };
  };

  try {
    const leads = await get("/marketing/leads", cookieAgus);
    check("Lead 200 + Sales wajib + Tanpa sales", leads.status === 200 && leads.text.includes("Sales penanggung jawab") && leads.text.includes("Tanpa sales"));
    check("Lead ada Campaign + Direferensikan oleh", leads.text.includes("Campaign") && leads.text.includes("Direferensikan oleh"));
    check("Lead anti-dobel tampil Sudah customer", leads.text.includes("Sudah customer CUST-001"));
    check("Lead lama Belum tercatat", leads.text.includes("Belum tercatat"));

    const customers = await get("/marketing/customers", cookieAgus);
    check("Customer asal lead + referral tampil", customers.status === 200 && customers.text.includes("Asal lead") && customers.text.includes("Referral"));
    check("Customer member tinggal diaktifkan", customers.text.includes("Aktifkan Member") || customers.text.includes("berpotensi member"));
    check("Customer sumber + referral dropdown", customers.text.includes("Direferensikan oleh") && customers.text.includes("WhatsApp"));

    const quotations = await get("/marketing/quotations", cookieAgus);
    check("Quotation bisa menempel lead", quotations.status === 200 && quotations.text.includes("Lead (calon pelanggan)") && quotations.text.includes("customer boleh dikosongkan"));
    check("Quotation kolom Sales", quotations.text.includes("Sales mengikuti"));

    const sos = await get("/marketing/sales-orders", cookieAgus);
    check("SO kolom Sales + data lama Belum tercatat", sos.status === 200 && sos.text.includes("Sales") && sos.text.includes("Belum tercatat"));

    const targets = await get("/marketing/targets", cookieOwner);
    check("Target per sales + Tanpa sales + Belum tercatat", targets.status === 200 && targets.text.includes("Target &amp; realisasi per sales") || targets.text.includes("Target & realisasi per sales"));
    check("Laporan sales ada kelompok Tanpa sales", targets.text.includes("Tanpa sales") && targets.text.includes("Belum tercatat (data lama)"));
    check("Form target per sales tampil untuk Owner", targets.text.includes("Simpan target per sales") && targets.text.includes("Agus Prasetyo"));

    const employees = await get("/hr/employees", cookieOwner);
    check("Karyawan penanda sales tampil", employees.status === 200 && employees.text.includes("Bisa jadi sales") && employees.text.includes("Agus Prasetyo"));

    const member = await get("/marketing/member", cookieAgus);
    check("Member aktivasi + referral tampil", member.status === 200 && member.text.includes("Semua customer berpotensi member") && member.text.includes("Referral"));

    const omni = await get("/marketing/omnichat?channel=whatsapp&lead=LD-001", cookieAgus);
    check("OmniChat detail sales/campaign/customer", omni.status === 200 && omni.text.includes("Sales penanggung jawab") && omni.text.includes("Campaign") && omni.text.includes("Customer"));

    const actionId = findActionId("getPosData");
    const res = await fetch(`${BASE}/marketing/pos`, {
      method: "POST",
      headers: { cookie: cookieAgus, "Next-Action": actionId, "Content-Type": "text/plain", Accept: "text/x-component" },
      body: JSON.stringify([]),
    });
    const body = await res.text();
    check("POS default Sales = kasir login Agus KRY-005", res.status === 200 && body.includes("defaultSalesSelection") && body.includes("KRY-005"), body.slice(0, 300));
    check("POS salesOptions hanya Agus", body.includes("Agus Prasetyo") && !body.includes("Dewi Lestari"), body.slice(0, 300));
  } finally {
    for (const token of tokens) await db.delete(schema.sessions).where(eq(schema.sessions.id, token));
  }

  console.log(`\nHasil: ${passed} lolos, ${failed} gagal.`);
  if (failed > 0) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
