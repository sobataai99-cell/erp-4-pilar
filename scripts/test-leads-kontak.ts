/**
 * Uji aturan kontak lead (DB + logika murni, lawan database asli).
 * - Nomor WA TIDAK wajib: minimal SATU jalur kontak (telepon ATAU handle).
 * - Validasi createLead: tanpa telepon DAN tanpa handle → ditolak.
 * - Lengkapi kontak belakangan (updateLeadContact): tambah nomor WA ke
 *   lead yang awalnya hanya punya username, dan sebaliknya; kosongkan
 *   semua → ditolak; perubahan tercatat di audit log.
 * - Jadikan Customer untuk lead yang hanya punya handle tetap jalan.
 * Jalankan: npx tsx --env-file=.env.local scripts/test-leads-kontak.ts
 * Membuat lead/customer uji lalu membersihkannya; catatan audit dibiarkan
 * (append-only). Jumlah contoh dibaca dari database, jangan hardcode.
 */
import { config } from "dotenv";
config({ path: ".env.local" });
import { eq } from "drizzle-orm";
import { db } from "../src/db";
import * as schema from "../src/db/schema";
import { createLead } from "../src/app/actions";
import { convertLeadToCustomer, updateLeadContact, normalizePhone } from "../src/lib/leads";
import { channelOfSource, cleanHandle, waLink, handleLink, contactButtons } from "../src/lib/kontak";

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

async function countLeads() {
  if (!db) throw new Error("DATABASE_URL belum diisi di .env.local");
  return (await db.select().from(schema.leads)).length;
}

async function main() {
  if (!db) throw new Error("DATABASE_URL belum diisi di .env.local");
  const baseLeads = await countLeads();
  const baseCustomers = (await db.select().from(schema.customers)).length;
  console.log(`Lead contoh: ${baseLeads}, customer contoh: ${baseCustomers}`);

  // ── 1) Helper tautan kontak (murni, tanpa DB) ──────────────────────
  console.log("1) Helper tautan kontak");
  check("waLink 0812… → wa.me/62812…", waLink("081234567890") === "https://wa.me/6281234567890", String(waLink("081234567890")));
  check("waLink 62812… tetap", waLink("6281234567890") === "https://wa.me/6281234567890");
  check("waLink nomor rumah 031… → null (tidak bisa di-WA)", waLink("0315551234") === null);
  check("waLink kosong → null", waLink("") === null);
  check("handleLink Instagram", handleLink("Instagram", "@toko.kita") === "https://instagram.com/toko.kita", String(handleLink("Instagram", "@toko.kita")));
  check("handleLink Facebook", handleLink("Facebook", "toko.kita") === "https://facebook.com/toko.kita");
  check("handleLink TikTok pakai @", handleLink("TikTok", "toko.kita") === "https://tiktok.com/@toko.kita");
  check("handleLink Marketplace → null (teks saja)", handleLink("Marketplace", "tokokita") === null);
  check("cleanHandle buang @ di depan", cleanHandle("@@toko.kita ") === "toko.kita");
  check("channelOfSource Facebook", channelOfSource("Facebook") === "facebook");
  check("channelOfSource Referensi → lainnya", channelOfSource("Referensi") === "lainnya");
  const btns = contactButtons({ source: "Instagram", phone: "081234567890", contactHandle: "toko.kita" });
  check("contactButtons IG+WA = 2 tombol", btns.length === 2 && btns.some((b) => b.href === "https://wa.me/6281234567890") && btns.some((b) => b.href === "https://instagram.com/toko.kita"));
  const btnsMp = contactButtons({ source: "Marketplace", phone: "", contactHandle: "tokokita88" });
  check("contactButtons Marketplace = teks tanpa tautan", btnsMp.length === 1 && btnsMp[0].href === null && btnsMp[0].text === "tokokita88");
  check("normalizePhone tetap jalan", normalizePhone("0812-3456-7890") === "081234567890");

  // ── 2) createLead: penolakan (jalur sebelum cookies) ───────────────
  console.log("2) createLead menolak lead tanpa jalur kontak");
  const f1 = new FormData();
  f1.set("name", "Uji Tanpa Kontak");
  f1.set("phone", "");
  f1.set("contactHandle", "");
  f1.set("source", "Instagram");
  await createLead(f1);
  check("tanpa telepon DAN tanpa handle ditolak", (await countLeads()) === baseLeads);

  const f2 = new FormData();
  f2.set("name", "");
  f2.set("phone", "");
  f2.set("contactHandle", "tanpakontak");
  f2.set("source", "Instagram");
  await createLead(f2);
  check("tanpa nama tetap ditolak", (await countLeads()) === baseLeads);

  const f3 = new FormData();
  f3.set("name", "Uji Sumber Kosong");
  f3.set("phone", "081900000009");
  f3.set("source", "");
  await createLead(f3);
  check("tanpa sumber tetap ditolak", (await countLeads()) === baseLeads);

  // ── 3) Lengkapi kontak belakangan ───────────────────────────────────
  console.log("3) updateLeadContact");
  const testIds = ["LD-K01", "LD-K02", "LD-K03"];
  await db.insert(schema.leads).values([
    { id: "LD-K01", companyId: 1, name: "Uji IG Saja", source: "Instagram", phone: "", contactHandle: "uji.ig", email: "", address: "", notes: "tanya harga", stage: "baru", value: 100000, campaignId: "" },
    { id: "LD-K02", companyId: 1, name: "Uji WA Saja", source: "WhatsApp", phone: "081911100001", contactHandle: "", email: "", address: "", notes: "", stage: "baru", value: 200000, campaignId: "" },
    { id: "LD-K03", companyId: 1, name: "Uji Menang Handle", source: "TikTok", phone: "", contactHandle: "uji.tiktok", email: "", address: "", notes: "", stage: "menang", value: 500000, campaignId: "" },
  ]);
  try {
    // 3a) Lead IG saja ditambah nomor WA belakangan
    const r1 = await updateLeadContact("LD-K01", "uji", "081922200002", "uji.ig");
    const [k01] = await db.select().from(schema.leads).where(eq(schema.leads.id, "LD-K01"));
    check("tambah nomor WA ke lead IG saja berhasil", r1.ok && k01.phone === "081922200002" && k01.contactHandle === "uji.ig", r1.message);

    // 3b) Lead WA saja ditambah username belakangan
    const r2 = await updateLeadContact("LD-K02", "uji", "081911100001", "uji.wa");
    const [k02] = await db.select().from(schema.leads).where(eq(schema.leads.id, "LD-K02"));
    check("tambah username ke lead WA saja berhasil", r2.ok && k02.contactHandle === "uji.wa" && k02.phone === "081911100001", r2.message);

    // 3c) Kosongkan semua → ditolak, data utuh
    const r3 = await updateLeadContact("LD-K01", "uji", "", "");
    const [k01b] = await db.select().from(schema.leads).where(eq(schema.leads.id, "LD-K01"));
    check("kosongkan semua jalur kontak ditolak", !r3.ok && k01b.phone === "081922200002" && k01b.contactHandle === "uji.ig", r3.message);

    // 3d) Handle dengan @ di depan disimpan tanpa @
    const r4 = await updateLeadContact("LD-K02", "uji", "081911100001", "@uji.wa.baru");
    const [k02b] = await db.select().from(schema.leads).where(eq(schema.leads.id, "LD-K02"));
    check("handle disimpan tanpa @ di depan", r4.ok && k02b.contactHandle === "uji.wa.baru", k02b.contactHandle);

    // 3e) Tanpa perubahan → ok, tanpa tulis ulang
    const r5 = await updateLeadContact("LD-K02", "uji", "081911100001", "uji.wa.baru");
    check("tanpa perubahan tetap ok", r5.ok && r5.message.includes("Tidak ada perubahan"), r5.message);

    // 3f) Lead tidak dikenal → ditolak
    const r6 = await updateLeadContact("LD-TIDAK-ADA", "uji", "081900000000", "");
    check("lead tidak dikenal ditolak", !r6.ok);

    // 3g) Perubahan kontak tercatat di audit log
    const audits = await db.select().from(schema.auditLogs).where(eq(schema.auditLogs.action, "Kontak lead LD-K01 diubah"));
    check("perubahan kontak LD-K01 tercatat di audit log", audits.length >= 1, `dapat ${audits.length}`);

    // ── 4) Jadikan Customer untuk lead yang hanya punya handle ──────
    console.log("4) convertLeadToCustomer (handle saja)");
    const rc = await convertLeadToCustomer("LD-K03", "uji");
    const [k03] = await db.select().from(schema.leads).where(eq(schema.leads.id, "LD-K03"));
    const custs = await db.select().from(schema.customers).where(eq(schema.customers.id, k03.customerId ?? ""));
    check("lead handle saja bisa dijadikan customer", rc.ok && k03.customerId !== "" && custs.length === 1, rc.message);
    check("customer hasil konversi telepon kosong + catatan ada handle", custs[0]?.phone === "" && (custs[0]?.notes ?? "").includes("uji.tiktok"), custs[0]?.notes ?? "");
    check("customer hasil konversi menyimpan handle di kolomnya", (custs[0] as any)?.contactHandle === "uji.tiktok", String((custs[0] as any)?.contactHandle));
    const rc2 = await convertLeadToCustomer("LD-K03", "uji");
    check("konversi kedua tidak menduplikat customer", rc2.ok && (await db.select().from(schema.customers)).length === baseCustomers + 1, rc2.message);
  } finally {
    console.log("Cleanup: hapus lead + customer uji");
    const [k03] = await db.select().from(schema.leads).where(eq(schema.leads.id, "LD-K03"));
    const custId = k03?.customerId;
    for (const id of testIds) await db.delete(schema.leads).where(eq(schema.leads.id, id));
    if (custId) await db.delete(schema.customers).where(eq(schema.customers.id, custId));
    const sisaLeads = await countLeads();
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
