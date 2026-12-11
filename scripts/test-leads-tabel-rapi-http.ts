/**
 * Uji HTTP rapikan tabel lead (lawan server lokal + database asli).
 * - Daftar lead: TIDAK ada kolom Kontak; info kontak di bawah nama BISA
 *   DIKLIK (wa.me / mailto: / profil sosmed); TIDAK ada tombol Lengkapi
 *   kontak; TIDAK ada tombol Simpan tahap (dropdown auto-simpan).
 * - Dropdown tahap auto-simpan: POST action inline changeStage mengubah
 *   tahap di database + audit log; tahap tidak dikenal ditolak dan data
 *   tidak berubah (kasus gagal).
 * - Panel OmniChat: TIDAK ada Lengkapi kontak; ada arahan ke Data Customer.
 * - Halaman Data Customer: form Ubah ada; edit lewat action updateCustomer
 *   menyimpan; kosongkan semua kontak ditolak.
 * Server harus sudah jalan:  npm run build && npx next start -p 3100
 * Jalankan:  BASE_URL=http://localhost:3100 npx tsx --env-file=.env.local scripts/test-leads-tabel-rapi-http.ts
 * Membuat 3 lead uji + 1 customer uji + 1 sesi login (agus Marketing),
 * lalu membersihkannya di akhir. Jumlah contoh dibaca dari database.
 */
import { config } from "dotenv";
config({ path: ".env.local" });
import { eq } from "drizzle-orm";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { db } from "../src/db";
import * as schema from "../src/db/schema";

const BASE = process.env.BASE_URL ?? "http://localhost:3100";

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

async function get(path: string, cookie?: string): Promise<{ status: number; location: string | null; text: string }> {
  const res = await fetch(`${BASE}${path}`, { headers: cookie ? { cookie } : {}, redirect: "manual" });
  const text = res.status >= 300 && res.status < 400 ? "" : await res.text();
  return { status: res.status, location: res.headers.get("location"), text: text.replace(/<!-- -->/g, "") };
}

/** ID action server dari build output (pola test-omnichat-http.ts). */
function findActionId(exportedName: string, filenameEndsWith: string): string {
  const manifest = JSON.parse(readFileSync(".next/server/server-reference-manifest.json", "utf8"));
  const node = manifest?.node ?? {};
  for (const [id, entry] of Object.entries<any>(node)) {
    if (entry?.exportedName === exportedName && String(entry?.filename ?? "").endsWith(filenameEndsWith)) return id;
  }
  throw new Error(`ID action ${exportedName} (${filenameEndsWith}) tidak ditemukan — jalankan npm run build dulu`);
}

/** Semua ID action inline di sebuah file, urut menurut nomor action. */
function findInlineActionIds(filenameEndsWith: string): string[] {
  const manifest = JSON.parse(readFileSync(".next/server/server-reference-manifest.json", "utf8"));
  const node = manifest?.node ?? {};
  const out: { n: number; id: string }[] = [];
  for (const [id, entry] of Object.entries<any>(node)) {
    const m = /^.*RSC_SERVER_ACTION_(\d+)$/.exec(String(entry?.exportedName ?? ""));
    if (m && String(entry?.filename ?? "").endsWith(filenameEndsWith)) out.push({ n: Number(m[1]), id });
  }
  out.sort((a, b) => a.n - b.n);
  return out.map((o) => o.id);
}

async function postAction(path: string, cookie: string, actionId: string, fields: Record<string, string>): Promise<{ status: number; location: string | null; text: string }> {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(`_1_${k}`, v);
  fd.set("0", JSON.stringify(["$K1"]));
  const res = await fetch(`${BASE}${path}`, {
    method: "POST",
    headers: { cookie, "Next-Action": actionId },
    body: fd,
    redirect: "manual",
  });
  const text = await res.text();
  return { status: res.status, location: res.headers.get("location"), text: text.replace(/<!-- -->/g, "") };
}

async function makeSession(username: string): Promise<string> {
  if (!db) throw new Error("DATABASE_URL belum diisi di .env.local");
  const [user] = await db.select().from(schema.users).where(eq(schema.users.username, username));
  if (!user) throw new Error(`pengguna ${username} tidak ditemukan`);
  const token = randomBytes(32).toString("hex");
  await db.insert(schema.sessions).values({
    id: token,
    companyId: 1,
    userId: user.id,
    expiresAt: new Date(Date.now() + 60 * 60 * 1000),
  });
  return token;
}

const TEST_LEADS = [
  { id: "LD-R01", name: "Uji Rapi WA", source: "WhatsApp", phone: "081977700001", contactHandle: "", email: "rapi.wa@uji.id", address: "Jl. Rapi 1", notes: "", stage: "baru", value: 100000 },
  { id: "LD-R02", name: "Uji Rapi IG", source: "Instagram", phone: "", contactHandle: "uji.rapi.ig", email: "rapi.ig@uji.id", address: "", notes: "", stage: "kualifikasi", value: 200000 },
  { id: "LD-R03", name: "Uji Rapi MP", source: "Marketplace", phone: "", contactHandle: "toko.rapi", email: "", address: "", notes: "", stage: "baru", value: 300000 },
] as const;

async function main() {
  if (!db) throw new Error("DATABASE_URL belum diisi di .env.local");
  const baseLeads = (await db.select().from(schema.leads)).length;
  const baseCustomers = (await db.select().from(schema.customers)).length;
  console.log(`Lead contoh: ${baseLeads}, customer contoh: ${baseCustomers}`);

  const tokenAgus = await makeSession("agus");
  const cookieAgus = `erp-session=${tokenAgus}`;

  for (const l of TEST_LEADS) {
    await db.insert(schema.leads).values({
      id: l.id, companyId: 1, name: l.name, source: l.source, phone: l.phone,
      contactHandle: l.contactHandle, email: l.email, address: l.address, notes: l.notes,
      stage: l.stage as "baru" | "kualifikasi" | "penawaran" | "negosiasi" | "menang" | "kalah",
      value: l.value, campaignId: "", createdAt: new Date(Date.UTC(2026, 0, 10, 10, 0, 0)),
    });
  }
  await db.insert(schema.customers).values({
    id: "CUST-R01", companyId: 1, name: "Uji Rapi Customer", contact: "", phone: "081977700009",
    contactHandle: "", email: "", address: "", source: "WhatsApp", notes: "",
  });

  try {
    // ── 1) Daftar lead: tanpa kolom Kontak, tanpa Lengkapi kontak, tanpa tombol Simpan ──
    console.log("1) Daftar lead dirapikan");
    const leads = await get("/marketing/leads?perPage=100", cookieAgus);
    check("daftar lead 200", leads.status === 200, `status ${leads.status}`);
    check("kolom Kontak TIDAK ada", !leads.text.includes(">Kontak<"));
    check("tombol Lengkapi kontak TIDAK ada", !leads.text.includes("Lengkapi kontak"));
    check("tombol Simpan tahap TIDAK ada (hanya Simpan lead di form tambah)", !leads.text.includes(">Simpan<") && leads.text.includes("Simpan lead"));
    check("dropdown tahap auto-simpan ada (aria-label Ubah tahap)", leads.text.includes('aria-label="Ubah tahap"'));

    // ── 2) Info kontak di bawah nama bisa diklik ──────────────────────
    console.log("2) Kontak di bawah nama bisa diklik");
    check("nomor HP jadi tautan wa.me", leads.text.includes("https://wa.me/6281977700001"));
    check("email jadi tautan mailto:", leads.text.includes("mailto:rapi.wa@uji.id"));
    check("username IG jadi tautan instagram.com", leads.text.includes("https://instagram.com/uji.rapi.ig"));
    check("nama akun marketplace tampil sebagai teks", leads.text.includes("toko.rapi"));
    check("marketplace TIDAK dibuatkan tautan profil", !leads.text.includes("instagram.com/toko.rapi") && !leads.text.includes("facebook.com/toko.rapi"));

    // ── 3) Dropdown tahap auto-simpan (POST action inline) ───────────
    console.log("3) Auto-simpan tahap lewat action");
    const inlineIds = findInlineActionIds("marketing/leads/page.tsx");
    check("action inline changeStage ditemukan di manifest", inlineIds.length >= 1, `dapat ${inlineIds.length}`);
    let saved = false;
    for (const id of inlineIds) {
      const res = await postAction("/marketing/leads", cookieAgus, id, { leadId: "LD-R01", stage: "kualifikasi" });
      const [row] = await db.select().from(schema.leads).where(eq(schema.leads.id, "LD-R01"));
      if (row.stage === "kualifikasi") {
        saved = true;
        check("pilih tahap kualifikasi tersimpan tanpa tombol Simpan", true, `status ${res.status}, action ${id.slice(0, 8)}`);
        break;
      }
    }
    if (!saved) check("pilih tahap kualifikasi tersimpan tanpa tombol Simpan", false, "tidak satu pun action inline mengubah tahap");
    const audits = await db.select().from(schema.auditLogs).where(eq(schema.auditLogs.action, "Lead LD-R01 pindah tahap"));
    check("perubahan tahap tercatat di audit log", audits.length >= 1, `dapat ${audits.length}`);

    // 3b) Kasus gagal: tahap tidak dikenal → ditolak, data tidak berubah
    const bad = await postAction("/marketing/leads", cookieAgus, inlineIds[0], { leadId: "LD-R01", stage: "ngawur" });
    const [rowBad] = await db.select().from(schema.leads).where(eq(schema.leads.id, "LD-R01"));
    check("tahap tidak dikenal ditolak (status bukan 200) + tahap tetap kualifikasi", bad.status !== 200 && rowBad.stage === "kualifikasi", `status ${bad.status}, tahap ${rowBad.stage}`);

    // ── 4) Panel OmniChat: tanpa Lengkapi kontak ──────────────────────
    console.log("4) Panel OmniChat dirapikan");
    const omni = await get("/marketing/omnichat?channel=instagram&lead=LD-R02", cookieAgus);
    check("panel detail TIDAK ada Lengkapi kontak", !omni.text.includes("Lengkapi kontak") && !omni.text.includes("LENGKAPI KONTAK"));
    check("panel detail mengarahkan ke Data Customer", omni.text.includes("/marketing/customers"));
    check("tombol klik-kontak di panel tetap ada (Buka Instagram)", omni.text.includes("Buka Instagram"));

    // ── 5) Halaman Data Customer: form Ubah + edit lewat action ──────
    console.log("5) Edit customer di Data Customer");
    const cust = await get("/marketing/customers", cookieAgus);
    check("halaman customer 200", cust.status === 200, `status ${cust.status}`);
    check("form Ubah ada di tiap baris", cust.text.includes(">Ubah<") && cust.text.includes('name="contactHandle"'));
    const updateId = findActionId("updateCustomer", "actions.ts");
    const post1 = await postAction("/marketing/customers", cookieAgus, updateId, {
      customerId: "CUST-R01", name: "Uji Rapi Customer", contact: "Pak Rapi",
      phone: "081977700009", contactHandle: "uji.rapi", email: "rapi@uji.id",
      address: "Jl. Rapi 9", source: "WhatsApp",
    });
    const [c1] = await db.select().from(schema.customers).where(eq(schema.customers.id, "CUST-R01"));
    check("edit customer menyimpan telepon + handle + email + alamat", c1.contactHandle === "uji.rapi" && c1.email === "rapi@uji.id" && c1.address === "Jl. Rapi 9" && c1.contact === "Pak Rapi", `status ${post1.status}, pesan ok: ${post1.text.includes("pesan=ok")}`);
    check("edit customer mengembalikan pesan ok", post1.text.includes("pesan=ok"), post1.text.slice(0, 200));

    // 5b) Kosongkan semua kontak → ditolak
    const post2 = await postAction("/marketing/customers", cookieAgus, updateId, {
      customerId: "CUST-R01", name: "Uji Rapi Customer", contact: "",
      phone: "", contactHandle: "", email: "", address: "", source: "WhatsApp",
    });
    const [c1b] = await db.select().from(schema.customers).where(eq(schema.customers.id, "CUST-R01"));
    check("kosongkan semua kontak customer ditolak", c1b.phone === "081977700009" && c1b.email === "rapi@uji.id" && post2.text.includes("pesan=gagal"), post2.text.slice(0, 200));
  } finally {
    console.log("Cleanup: hapus 3 lead uji + 1 customer uji + 1 sesi uji");
    for (const l of TEST_LEADS) await db.delete(schema.leads).where(eq(schema.leads.id, l.id));
    await db.delete(schema.customers).where(eq(schema.customers.id, "CUST-R01"));
    await db.delete(schema.sessions).where(eq(schema.sessions.id, tokenAgus));
    const sisaLeads = (await db.select().from(schema.leads)).length;
    const sisaCusts = (await db.select().from(schema.customers)).length;
    check(`${baseLeads} lead contoh tersisa`, sisaLeads === baseLeads, `dapat ${sisaLeads}`);
    check(`${baseCustomers} customer contoh tersisa`, sisaCusts === baseCustomers, `dapat ${sisaCusts}`);
  }

  console.log(`\nHasil: ${passed} lolos, ${failed} gagal.`);
  if (failed > 0) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
