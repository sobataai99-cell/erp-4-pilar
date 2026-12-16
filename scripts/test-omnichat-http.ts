/**
 * Uji HTTP OmniChat + tombol klik-kontak + form tambah lead
 * (lawan server lokal + database asli).
 * Server harus sudah jalan:  npm run build && npx next start -p 3100
 * Jalankan:  BASE_URL=http://localhost:3100 npx tsx --env-file=.env.local scripts/test-omnichat-http.ts
 * Membuat 7 lead uji + 2 sesi login (agus Marketing, rina HRD), lalu
 * membersihkannya di akhir. Jumlah contoh dibaca dari database.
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

/**
 * ID action server dari build output (pola test-pos-retail.ts). Form
 * server action dirender dengan action="" sehingga POST biasa ke URL
 * ditolak 400 — pemanggilan harus lewat header Next-Action + FormData.
 */
function findActionId(exportedName: string): string {
  const candidates = [".next/server/server-reference-manifest.json"];
  for (const p of candidates) {
    if (!existsSync(p)) continue;
    const manifest = JSON.parse(readFileSync(p, "utf8"));
    const node = manifest?.node ?? {};
    for (const [id, entry] of Object.entries<any>(node)) {
      if (entry?.exportedName === exportedName && String(entry?.filename ?? "").endsWith("actions.ts")) return id;
    }
  }
  throw new Error(`ID action ${exportedName} tidak ditemukan di server reference manifest — jalankan npm run build dulu`);
}

/**
 * POST FormData ke server action (header Next-Action, pola RSC).
 * Encoding HARUS meniru React encodeReply (react-server-dom-webpack):
 * field asli bernama `_1_<nama>`, lalu field model `"0"` berisi
 * `["$K1"]` — dan "0" HARUS terakhir, karena $K1 di-resolve saat model
 * dibaca sehingga field data harus sudah masuk dulu. Field model di awal
 * membuat action menerima FormData kosong; POST biasa tanpa header
 * Next-Action ditolak 400.
 */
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
  { id: "LD-O01", name: "Uji Omni IG", source: "Instagram", phone: "", contactHandle: "uji.omni.ig", notes: "DM tanya katalog", stage: "baru", value: 150000 },
  { id: "LD-O02", name: "Uji Omni FB", source: "Facebook", phone: "", contactHandle: "uji.omni.fb", notes: "", stage: "kualifikasi", value: 250000 },
  { id: "LD-O03", name: "Uji Omni TikTok", source: "TikTok", phone: "081933300003", contactHandle: "uji.omni.tt", notes: "", stage: "penawaran", value: 350000 },
  { id: "LD-O04", name: "Uji Omni MP", source: "Marketplace", phone: "", contactHandle: "toko.uji.omni", notes: "chat Shopee", stage: "baru", value: 450000 },
  { id: "LD-O05", name: "Uji Omni WA", source: "WhatsApp", phone: "081944400005", contactHandle: "", notes: "", stage: "baru", value: 550000 },
  { id: "LD-O06", name: "Uji Omni Walkin", source: "Walk-in", phone: "081955500006", contactHandle: "", notes: "datang ke toko", stage: "baru", value: 650000 },
  { id: "LD-O07", name: "Uji Omni Telp Rumah", source: "Pameran", phone: "0315559999", contactHandle: "", notes: "", stage: "baru", value: 750000 },
] as const;

async function main() {
  if (!db) throw new Error("DATABASE_URL belum diisi di .env.local");
  const baseLeads = (await db.select().from(schema.leads)).length;
  console.log(`Lead contoh: ${baseLeads}`);

  const tokenAgus = await makeSession("agus");
  const tokenRina = await makeSession("rina");
  const cookieAgus = `erp-session=${tokenAgus}`;
  const cookieRina = `erp-session=${tokenRina}`;

  for (const l of TEST_LEADS) {
    await db.insert(schema.leads).values({
      id: l.id, companyId: 1, name: l.name, source: l.source, phone: l.phone,
      contactHandle: l.contactHandle, email: "", address: "", notes: l.notes,
      stage: l.stage as "baru" | "kualifikasi" | "penawaran" | "negosiasi" | "menang" | "kalah",
      value: l.value, campaignId: "", createdAt: new Date(Date.UTC(2026, 0, 10, 10, 0, 0)),
    });
  }

  try {
    // ── 1) Tanpa login dialihkan ke /login ────────────────────────────
    console.log("1) Route terlindungi");
    const noLogin = await get("/marketing/omnichat");
    check("tanpa login redirect ke /login", (noLogin.status === 307 || noLogin.status === 302) && (noLogin.location ?? "").includes("/login"), `status ${noLogin.status} → ${noLogin.location}`);

    // ── 2) Halaman OmniChat: banner + tab + pengelompokan ─────────────
    console.log("2) Halaman OmniChat");
    const omni = await get("/marketing/omnichat", cookieAgus);
    check("omnichat 200 untuk Marketing", omni.status === 200, `status ${omni.status}`);
    check("banner Belum terhubung API tampil", omni.text.includes("Belum terhubung API"));
    check("banner menyebut Tahap L4", omni.text.includes("Tahap L4"));
    check("tab 5 channel + Lainnya tampil", ["WhatsApp", "Instagram", "Facebook", "TikTok", "Marketplace", "Lainnya"].every((t) => omni.text.includes(t)));
    check("tidak ada pesan chat karangan", !omni.text.includes("Halo kak") && !omni.text.includes("Selamat pagi kak"));

    const ig = await get("/marketing/omnichat?channel=instagram&lead=LD-O01", cookieAgus);
    check("tab Instagram menampilkan lead IG uji", ig.text.includes("Uji Omni IG"));
    check("tab Instagram TIDAK menampilkan lead WA uji", !ig.text.includes("Uji Omni WA"));
    check("tab Instagram: tautan instagram.com/uji.omni.ig", ig.text.includes("https://instagram.com/uji.omni.ig"));
    check("tab Instagram: tombol Buka Instagram", ig.text.includes("Buka Instagram"));

    const fb = await get("/marketing/omnichat?channel=facebook&lead=LD-O02", cookieAgus);
    check("tab Facebook menampilkan lead FB + tautan facebook.com", fb.text.includes("Uji Omni FB") && fb.text.includes("https://facebook.com/uji.omni.fb"));

    const tt = await get("/marketing/omnichat?channel=tiktok&lead=LD-O03", cookieAgus);
    check("tab TikTok menampilkan lead TikTok + tautan tiktok.com/@", tt.text.includes("Uji Omni TikTok") && tt.text.includes("https://tiktok.com/@uji.omni.tt"));

    const mp = await get("/marketing/omnichat?channel=marketplace&lead=LD-O04", cookieAgus);
    check("tab Marketplace menampilkan lead MP + nama akun sebagai teks", mp.text.includes("Uji Omni MP") && mp.text.includes("toko.uji.omni"));

    const wa = await get("/marketing/omnichat?channel=whatsapp&lead=LD-O05", cookieAgus);
    check("tab WhatsApp menampilkan lead WA + tautan wa.me", wa.text.includes("Uji Omni WA") && wa.text.includes("https://wa.me/6281944400005"));

    const lain = await get("/marketing/omnichat?channel=lainnya", cookieAgus);
    check("tab Lainnya menampung Walk-in + Pameran", lain.text.includes("Uji Omni Walkin") && lain.text.includes("Uji Omni Telp Rumah"));
    check("nomor rumah tidak dibuatkan tautan wa.me", !lain.text.includes("wa.me/62315559999"));

    // ── 3) Panel detail: data lead + catatan + lengkapi kontak ───────
    console.log("3) Panel detail OmniChat");
    const detail = await get("/marketing/omnichat?channel=instagram&lead=LD-O01", cookieAgus);
    check("panel detail menampilkan nama + sumber + nilai", detail.text.includes("Uji Omni IG") && detail.text.includes("Instagram") && detail.text.includes("150.000"));
    check("panel detail menampilkan catatan tindak lanjut", detail.text.includes("DM tanya katalog"));
    check("panel detail TIDAK ada form Lengkapi kontak (lengkapi data hanya di Data Customer)", !detail.text.includes("Lengkapi kontak") && !detail.text.includes("LENGKAPI KONTAK"));
    check("panel detail mengarahkan lengkapi data ke Data Customer", detail.text.includes("/marketing/customers"));
    check("panel detail ada tautan Lihat di Lead", detail.text.includes("Lihat di Lead"));
    check("panel detail menyebut jalur pemanasan (kumpulkan nomor WA)", detail.text.includes("nomor WA"));

    // ── 4) Daftar lead: form baru + tombol klik-kontak ───────────────
    console.log("4) Daftar lead");
    const leads = await get("/marketing/leads?perPage=100", cookieAgus);
    check("form tambah lead punya field Nama akun / username", leads.text.includes('name="contactHandle"'));
    check("input telepon TIDAK lagi required", !/name="phone"[^>]*required/.test(leads.text));
    check("kolom Kontak TIDAK ada (info kontak di bawah nama)", !leads.text.includes(">Kontak<"));
    check("tautan WhatsApp (wa.me) tampil di bawah nama", leads.text.includes("https://wa.me/6281944400005"));
    check("tautan Instagram tampil di bawah nama", leads.text.includes("https://instagram.com/uji.omni.ig"));
    check("aksi Lengkapi kontak TIDAK ada di tiap baris", !leads.text.includes("Lengkapi kontak"));
    check("tidak ada tombol Simpan tahap (dropdown auto-simpan)", !leads.text.includes(">Simpan<") && leads.text.includes('aria-label="Ubah tahap"'));
    check("dropdown sumber kini ada Facebook", leads.text.includes('value="Facebook"'));

    // ── 5) Sidebar: urutan Marketing baru, ikut hak akses ────────────
    console.log("5) Sidebar");
    check("sidebar Marketing menampilkan OmniChat", leads.text.includes("OmniChat"));
    const sidebarText = leads.text.replace(/&amp;/g, "&").replace(/\\u0026/g, "&");
    const idxLead = sidebarText.indexOf("Lead & Pipeline");
    const idxO = sidebarText.indexOf("OmniChat");
    const idxCampaign = sidebarText.indexOf("Campaign & Promosi");
    const idxD = sidebarText.indexOf("Distribusi Target Omzet");
    check(
      "urutan Marketing: Lead & Pipeline → OmniChat → Campaign & Promosi → Distribusi Target Omzet",
      idxLead >= 0 && idxO > idxLead && idxCampaign > idxO && idxD > idxCampaign,
      `idx ${idxLead}/${idxO}/${idxCampaign}/${idxD}`,
    );
    const leadsRina = await get("/marketing/leads", cookieRina);
    check("HRD tidak melihat entri OmniChat", !leadsRina.text.includes("OmniChat"));

    // ── 6) Buat lead handle-saja lewat action createLead (POST RSC) ───
    console.log("6) POST action tambah lead (handle saja)");
    const createLeadId = findActionId("createLead");
    const post1 = await postAction("/marketing/leads", cookieAgus, createLeadId, {
      name: "Uji Form IG", phone: "", contactHandle: "uji.form.ig", source: "Instagram", salesEmployeeId: "KRY-005",
      email: "", address: "", value: "123000", notes: "dari form",
    });
    const [formLead] = await db.select().from(schema.leads).where(eq(schema.leads.name, "Uji Form IG"));
    check("POST form handle-saja membuat lead baru + sales KRY-005", !!formLead && formLead.contactHandle === "uji.form.ig" && formLead.phone === "" && formLead.salesEmployeeId === "KRY-005", `status ${post1.status}, lead: ${formLead?.id ?? "tidak ada"}`);
    if (formLead) await db.delete(schema.leads).where(eq(schema.leads.id, formLead.id));

    // ── 7) POST action tanpa kontak apa pun → ditolak ─────────────────
    console.log("7) POST action tanpa kontak ditolak");
    const beforeNoContact = (await db.select().from(schema.leads)).length;
    await postAction("/marketing/leads", cookieAgus, createLeadId, {
      name: "Uji Form Tanpa Kontak", phone: "", contactHandle: "", source: "Instagram",
      email: "", address: "", value: "0", notes: "",
    });
    check("lead tanpa kontak tidak dibuat", (await db.select().from(schema.leads)).length === beforeNoContact);

    // ── 8) Lengkapi kontak lewat action updateLeadContact (POST RSC) ──
    console.log("8) POST action lengkapi kontak");
    const updateContactId = findActionId("updateLeadContact");
    const post2 = await postAction("/marketing/omnichat", cookieAgus, updateContactId, {
      leadId: "LD-O01", phone: "081966600001", contactHandle: "uji.omni.ig",
      returnTo: "/marketing/omnichat?channel=instagram&lead=LD-O01",
    });
    const [o01] = await db.select().from(schema.leads).where(eq(schema.leads.id, "LD-O01"));
    check("lengkapi kontak via form OmniChat menyimpan nomor WA", o01.phone === "081966600001" && o01.contactHandle === "uji.omni.ig", `status ${post2.status}, phone: ${o01.phone}`);
    // Redirect action RSC disampaikan di dalam payload flight, bukan header Location.
    check("redirect kembali ke panel OmniChat dengan pesan", post2.text.includes("/marketing/omnichat") && post2.text.includes("pesan=ok"), post2.text.slice(0, 200));

    // 8b) Kosongkan semua lewat action → ditolak
    const post3 = await postAction("/marketing/omnichat", cookieAgus, updateContactId, {
      leadId: "LD-O01", phone: "", contactHandle: "",
      returnTo: "/marketing/omnichat?channel=instagram&lead=LD-O01",
    });
    const [o01b] = await db.select().from(schema.leads).where(eq(schema.leads.id, "LD-O01"));
    check("kosongkan semua kontak via form ditolak", o01b.phone === "081966600001" && post3.text.includes("pesan=gagal"), post3.text.slice(0, 200));
  } finally {
    console.log("Cleanup: hapus 7 lead uji + 2 sesi uji");
    for (const l of TEST_LEADS) await db.delete(schema.leads).where(eq(schema.leads.id, l.id));
    await db.delete(schema.leads).where(eq(schema.leads.name, "Uji Form IG"));
    await db.delete(schema.leads).where(eq(schema.leads.name, "Uji Form Tanpa Kontak"));
    await db.delete(schema.sessions).where(eq(schema.sessions.id, tokenAgus));
    await db.delete(schema.sessions).where(eq(schema.sessions.id, tokenRina));
    const sisa = (await db.select().from(schema.leads)).length;
    check(`${baseLeads} lead contoh tersisa`, sisa === baseLeads, `dapat ${sisa}`);
  }

  console.log(`\nHasil: ${passed} lolos, ${failed} gagal.`);
  if (failed > 0) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
