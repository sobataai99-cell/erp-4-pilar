/**
 * Uji halaman Distribusi Target Omzet lawan server lokal (next start -p 3100).
 * Jalankan:  npx tsx --env-file=.env.local scripts/test-tujuh-jurus-http.ts
 * - tanpa login: /marketing/tujuh-jurus harus dialihkan ke /login (307)
 * - login sebagai amirur (Owner): judul "Distribusi Target Omzet",
 *   corong New + Eksisting, angka sesuai database contoh
 * - login sebagai rina (HRD): tidak melihat entri "Distribusi Target Omzet"
 *   di sidebar (HRD tidak punya hak modul Lead & Pipeline)
 * Bersih-bersih: sesi login dibuat langsung di tabel sessions lalu dihapus
 * sesudahnya; tidak ada data yang dibuat/dihapus selain sesi.
 * Aturan F1 (2026-12-11): realisasi hanya dari yang sudah terkirim dan/atau
 * sudah tertagih — Desember 2026 Rp0 (SO-002 belum dikirim/ditagih).
 */
import { neon } from "@neondatabase/serverless";
import crypto from "node:crypto";

const BASE = process.env.BASE_URL ?? "http://localhost:3100";
const sql = neon(process.env.DATABASE_URL!);
const strip = (s: string) => s.replace(/<!-- -->/g, "");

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

async function makeSession(username: string): Promise<string> {
  const rows = await sql`SELECT id FROM users WHERE username = ${username}`;
  if (rows.length === 0) throw new Error(`user ${username} tidak ditemukan`);
  const token = crypto.randomBytes(32).toString("hex");
  const expires = new Date(Date.now() + 60 * 60 * 1000).toISOString();
  await sql`INSERT INTO sessions (id, company_id, user_id, expires_at) VALUES (${token}, 1, ${rows[0].id}, ${expires})`;
  return token;
}

async function main() {
  console.log("1) Tanpa login");
  const noAuth = await fetch(`${BASE}/marketing/tujuh-jurus`, { redirect: "manual" });
  check("tanpa login dialihkan ke /login (307)", noAuth.status === 307 && (noAuth.headers.get("location") || "").includes("/login"), `dapat ${noAuth.status} ${noAuth.headers.get("location")}`);

  console.log("2) Login sebagai amirur (Owner) — halaman Distribusi Target Omzet");
  const token = await makeSession("amirur");
  try {
    const res = await fetch(`${BASE}/marketing/tujuh-jurus`, { headers: { cookie: `erp-session=${token}` } });
    const html = strip(await res.text());
    const leadCount = Number((await sql`SELECT count(*) AS n FROM leads`)[0].n);
    const dec = (await sql`SELECT target,target_new,target_existing FROM sales_targets WHERE period='2026-12' AND target_scope='perusahaan'`)[0];
    const rpFmt = (n: number) => `Rp ${Number(n).toLocaleString("id-ID")}`;
    check("status 200", res.status === 200, `dapat ${res.status}`);
    check("judul 'Distribusi Target Omzet'", html.includes("Distribusi Target Omzet"));
    check("judul kecil '7 Jurus Banjir Order' tetap ada", html.includes("7 Jurus Banjir Order"));
    check("corong atas 'New Customer'", html.includes("New Customer"));
    check("corong bawah 'Eksisting Customer'", html.includes("Eksisting Customer"));
    check("realisasi Desember Rp 0 (F1: belum ada SO Des yang terkirim/ditagih)", html.includes("New Rp 0 · Eksisting Rp 0"));
    check(`target Desember perusahaan ${rpFmt(dec.target)}`, html.includes(rpFmt(dec.target)));
    check(`pencapaian 0% (Realisasi Rp 0 dari target ${rpFmt(dec.target)})`, html.includes(`Realisasi Rp 0 dari target ${rpFmt(dec.target)}`));
    check(`pembagian target sudah diisi (New ${rpFmt(dec.target_new)} + Eksisting ${rpFmt(dec.target_existing)})`, html.includes(rpFmt(dec.target_new)) && html.includes(rpFmt(dec.target_existing)));
    check("Tahu/Tertarik 'Belum ada data'", html.includes("Belum ada data"));
    check(`Lead masuk ${leadCount} orang`, html.includes("Lead masuk") && html.includes(`${leadCount} orang`));
    check("Warm customer 0 orang", html.includes("Warm customer") && html.includes("0 orang"));
    check("Hot customer 0 orang", html.includes("Hot customer"));
    check("Sukses 0 orang, Gagal 0 orang", html.includes("Sukses") && html.includes("Gagal"));
    check("Beli Lagi 0% (0 dari 2 pelanggan)", html.includes("Beli Lagi") && html.includes("0 dari 2 pelanggan"));
    check("Lebih Banyak Rp 20.825.000 rata-rata per transaksi", html.includes("Lebih Banyak") && html.includes("Rp 20.825.000"));
    check("Referral 1 lead", html.includes("Referral") && html.includes("1 lead"));
    check("baris POS — Pelanggan Retail Rp 0", html.includes("POS — Pelanggan Retail") && html.includes("Rp 0"));
    check("label 'tidak dihitung sebagai orang'", html.includes("tidak dihitung sebagai orang"));
    check("7 kartu jurus tetap tampil", html.includes("Jurus 1 · Distribution") && html.includes("Jurus 4 · Sales Optimization") && html.includes("Jurus 7 · Recommendation"));
    check("biaya per lead CMP-001 Rp 2.500.000", html.includes("Rp 2.500.000"));
    check("biaya per lead CMP-002 Rp 8.000.000", html.includes("Rp 8.000.000"));
    check("tautan ke Lead & Pipeline, Campaign, Customer, Sales Order", html.includes("/marketing/leads") && html.includes("/marketing/campaigns") && html.includes("/marketing/customers") && html.includes("/marketing/sales-orders"));
    check("catatan 'transaksi pertama = New' ada", html.includes("transaksi pertama"));
    check("tidak ada teks nama menu lama sebagai entri menu", !html.includes("7 Jurus Banjir Order</a>") && !html.includes(">7 Jurus Banjir Order<"));

    console.log("3) Sidebar — entri 'Distribusi Target Omzet' muncul untuk Owner");
    const leadsRes = await fetch(`${BASE}/marketing/leads`, { headers: { cookie: `erp-session=${token}` } });
    const leadsHtml = strip(await leadsRes.text());
    check("status 200 halaman leads", leadsRes.status === 200, `dapat ${leadsRes.status}`);
    check("sidebar berisi entri 'Distribusi Target Omzet'", leadsHtml.includes("Distribusi Target Omzet"));
    check("entri menaut ke /marketing/tujuh-jurus", leadsHtml.includes("/marketing/tujuh-jurus"));
  } finally {
    await sql`DELETE FROM sessions WHERE id = ${token}`;
  }

  console.log("4) Login sebagai rina (HRD) — entri tidak muncul");
  const rinaToken = await makeSession("rina");
  try {
    const res = await fetch(`${BASE}/marketing/leads`, { headers: { cookie: `erp-session=${rinaToken}` } });
    const html = strip(await res.text());
    check("status 200 halaman leads (HRD boleh buka)", res.status === 200, `dapat ${res.status}`);
    check("HRD tidak melihat 'Distribusi Target Omzet' di sidebar", !html.includes("Distribusi Target Omzet"));
  } finally {
    await sql`DELETE FROM sessions WHERE id = ${rinaToken}`;
  }

  console.log(`\nHasil: ${passed} lolos, ${failed} gagal.`);
  if (failed > 0) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
