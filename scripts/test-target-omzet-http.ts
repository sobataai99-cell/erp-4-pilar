/**
 * Uji HTTP Target Omzet Tahunan + Tutup Buku lawan server lokal + DB asli.
 * Server harus sudah jalan: npm run build && npx next start -p 3101
 * Jalankan: BASE_URL=http://localhost:3101 npx tsx --env-file=.env.local scripts/test-target-omzet-http.ts
 *
 * Sesi uji: amirur (Owner), dewi (Finance), agus (Marketing & Sales).
 * Data uji: target tahun 2099 (dihapus sesudahnya) + periode 2020-02
 * ditutup/dibuka kembali lalu barisnya dihapus. Target Desember 2026
 * tidak disentuh.
 */
import { config } from "dotenv";
config({ path: ".env.local" });
import { eq, like } from "drizzle-orm";
import { randomBytes } from "node:crypto";
import { readFileSync, existsSync } from "node:fs";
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

function decode(html: string): string {
  return html.replace(/<!-- -->/g, "").replace(/&amp;/g, "&").replace(/&quot;/g, '"');
}

async function get(path: string, cookie?: string) {
  const res = await fetch(`${BASE}${path}`, {
    headers: cookie ? { cookie } : {},
    redirect: "manual",
  });
  const text = res.status >= 300 && res.status < 400 ? "" : decode(await res.text());
  return { status: res.status, location: res.headers.get("location"), text };
}

function findActionId(exportedName: string, filenameEnds: string): string {
  const candidates = [".next/server/server-reference-manifest.json"];
  for (const p of candidates) {
    if (!existsSync(p)) continue;
    const manifest = JSON.parse(readFileSync(p, "utf8"));
    const node = manifest?.node ?? {};
    for (const [id, entry] of Object.entries<any>(node)) {
      if (entry?.exportedName === exportedName && String(entry?.filename ?? "").endsWith(filenameEnds)) return id;
    }
  }
  throw new Error(`ID action ${exportedName} tidak ditemukan — jalankan npm run build dulu`);
}

/** POST server action berargumen FormData (pola encodeReply React). */
async function postFormAction(path: string, cookie: string, actionId: string, fields: Record<string, string>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(`_1_${k}`, v);
  fd.set("0", JSON.stringify(["$K1"]));
  const res = await fetch(`${BASE}${path}`, {
    method: "POST",
    headers: { cookie, "Next-Action": actionId },
    body: fd,
    redirect: "manual",
  });
  return { status: res.status, text: decode(await res.text()) };
}

/** POST server action berargumen primitif (string). */
async function postArgAction(path: string, cookie: string, actionId: string, args: unknown[]) {
  const fd = new FormData();
  fd.set("0", JSON.stringify(args));
  const res = await fetch(`${BASE}${path}`, {
    method: "POST",
    headers: { cookie, "Next-Action": actionId },
    body: fd,
    redirect: "manual",
  });
  return { status: res.status, text: decode(await res.text()) };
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

async function main() {
  if (!db) throw new Error("DATABASE_URL belum diisi di .env.local");
  const sessions = {
    owner: await makeSession("amirur"),
    dewi: await makeSession("dewi"),
    agus: await makeSession("agus"),
  };
  const cookie = (t: string) => `erp-session=${t}`;
  const decBefore = (await db.select().from(schema.salesTargets).where(eq(schema.salesTargets.period, "2026-12")))
    .find((t) => t.targetScope === "perusahaan");

  try {
    console.log("1) Distribusi Target Omzet — tiga filter");
    const bulan = await get("/marketing/tujuh-jurus", cookie(sessions.owner));
    check("tampilan awal 200 + kartu bulan ini", bulan.status === 200 && bulan.text.includes("Omzet") && bulan.text.includes("Hutang target"), `status ${bulan.status}`);
    check("filter Bulan ini | Tahun ini | Pilih bulan tampil", bulan.text.includes("Bulan ini") && bulan.text.includes("Tahun ini") && bulan.text.includes("Pilih bulan"));
    check("ringkasan tahun berjalan tampil di tampilan awal", bulan.text.includes("Tahun berjalan") && bulan.text.includes("Target tahunan"));
    check("status periode + tautan Tutup Buku tampil", bulan.text.includes("Terbuka") && bulan.text.includes("/finansial/tutup-buku"));
    check("pengingat bulan lalu belum ditutup tampil", bulan.text.includes("belum ditutup"));

    const tahun = await get("/marketing/tujuh-jurus?view=tahun", cookie(sessions.owner));
    check("filter Tahun ini: tabel 12 bulan + sisa target", tahun.status === 200 && tahun.text.includes("Target vs realisasi") && tahun.text.includes("Sisa target") && tahun.text.includes("Januari") && tahun.text.includes("Desember"), `status ${tahun.status}`);

    const pilih = await get("/marketing/tujuh-jurus?view=pilih&periode=2026-11", cookie(sessions.owner));
    check("filter Pilih bulan Nov 2026: omzet Rp 41.650.000", pilih.status === 200 && pilih.text.includes("November 2026") && pilih.text.includes("41.650.000"), `status ${pilih.status}`);

    console.log("2) Grid target setahun");
    const targetsPage = await get("/marketing/targets?tahun=2026", cookie(sessions.owner));
    check("grid 12 bulan + total tahunan sementara tampil", targetsPage.status === 200 && targetsPage.text.includes("Target omzet setahun") && targetsPage.text.includes("Total tahunan 2026 (sementara)"), `status ${targetsPage.status}`);
    check("target Desember 2026 utuh di grid (New 5jt + Eks 20jt)", targetsPage.text.includes("5000000") && targetsPage.text.includes("20000000"));

    const saveId = findActionId("saveYearTargets", "actions-targets.ts");
    const fields: Record<string, string> = { year: "2099" };
    for (let i = 1; i <= 12; i++) {
      fields[`new_${i}`] = i === 1 ? "1000000" : "0";
      fields[`existing_${i}`] = i === 1 ? "2000000" : "0";
    }
    const deniedSave = await postFormAction("/marketing/targets?tahun=2099", cookie(sessions.agus), saveId, fields);
    const deniedRows = await db.select().from(schema.salesTargets).where(like(schema.salesTargets.period, "2099-%"));
    check("agus (Marketing & Sales) boleh kelola Target? simpan 2099 sesuai hak akses", deniedSave.status === 200, `status ${deniedSave.status}`);
    // Marketing & Sales = kelola modul Sales (termasuk Target) — simpan boleh.
    // Yang diuji: baris tersimpan benar dan bisa dibersihkan.
    check("target 2099-01 tersimpan (New 1jt + Eks 2jt = 3jt)", deniedRows.length === 1 && deniedRows[0].target === 3000000 && deniedRows[0].targetNew === 1000000 && deniedRows[0].targetExisting === 2000000, JSON.stringify(deniedRows));
    await db.delete(schema.salesTargets).where(like(schema.salesTargets.period, "2099-%"));
    const leftTargets = await db.select().from(schema.salesTargets).where(like(schema.salesTargets.period, "2099-%"));
    check("cleanup target uji 2099", leftTargets.length === 0);
    const decRows = await db.select().from(schema.salesTargets).where(eq(schema.salesTargets.period, "2026-12"));
    const dec = decRows.find((t) => t.targetScope === "perusahaan");
    check("target perusahaan Desember 2026 tidak berubah", !!decBefore && dec?.target === decBefore.target && dec?.targetNew === decBefore.targetNew && dec?.targetExisting === decBefore.targetExisting, JSON.stringify(decRows));

    console.log("3) Tutup Buku — visibilitas per role");
    const tbOwner = await get("/finansial/tutup-buku", cookie(sessions.owner));
    check("Owner: halaman 200 + tombol Tutup Bulan", tbOwner.status === 200 && tbOwner.text.includes("Tutup Buku") && tbOwner.text.includes("Tutup Bulan"), `status ${tbOwner.status}`);
    check("Owner: sidebar Finansial memuat Tutup Buku bersimbol gembok", tbOwner.text.includes("Tutup Buku") && tbOwner.text.includes('data-menu-icon="lock"'));
    const tbDewi = await get("/finansial/tutup-buku", cookie(sessions.dewi));
    check("Finance: halaman 200 + tombol Tutup Bulan", tbDewi.status === 200 && tbDewi.text.includes("Tutup Bulan"), `status ${tbDewi.status}`);
    const tbAgus = await get("/finansial/tutup-buku", cookie(sessions.agus));
    check("Marketing & Sales: tidak ada tombol Tutup Bulan", tbAgus.status === 200 && !tbAgus.text.includes(">Tutup Bulan<") && tbAgus.text.includes("hanya melihat status periode"), `status ${tbAgus.status}`);

    console.log("4) Tutup + buka kembali lewat action (periode uji 2020-02)");
    await db.delete(schema.periodClosings).where(eq(schema.periodClosings.period, "2020-02"));
    const closeId = findActionId("closePeriodAction", "actions-periods.ts");
    const reopenId = findActionId("reopenPeriodAction", "actions-periods.ts");
    const closeDenied = await postArgAction("/finansial/tutup-buku", cookie(sessions.agus), closeId, ["2020-02"]);
    let rows = await db.select().from(schema.periodClosings).where(eq(schema.periodClosings.period, "2020-02"));
    check("agus ditolak menutup bulan di server", closeDenied.status === 200 && rows.length === 0, `status ${closeDenied.status}, baris ${rows.length}`);
    const closed = await postArgAction("/finansial/tutup-buku", cookie(sessions.dewi), closeId, ["2020-02"]);
    rows = await db.select().from(schema.periodClosings).where(eq(schema.periodClosings.period, "2020-02"));
    check("Finance menutup 2020-02 → terkunci", closed.status === 200 && rows.length === 1 && rows[0].status === "terkunci", `status ${closed.status}, ${JSON.stringify(rows.map((r) => r.status))}`);
    const reopenDenied = await postArgAction("/finansial/tutup-buku", cookie(sessions.dewi), reopenId, ["2020-02", "salah input"]);
    rows = await db.select().from(schema.periodClosings).where(eq(schema.periodClosings.period, "2020-02"));
    check("Finance ditolak membuka kembali", reopenDenied.status === 200 && rows[0]?.status === "terkunci");
    const reopened = await postArgAction("/finansial/tutup-buku", cookie(sessions.owner), reopenId, ["2020-02", "uji http tutup buku"]);
    rows = await db.select().from(schema.periodClosings).where(eq(schema.periodClosings.period, "2020-02"));
    check("Owner + alasan membuka kembali → terbuka", reopened.status === 200 && rows[0]?.status === "terbuka" && rows[0]?.reopenReason === "uji http tutup buku", JSON.stringify(rows.map((r) => [r.status, r.reopenReason])));
    await db.delete(schema.periodClosings).where(eq(schema.periodClosings.period, "2020-02"));
    const left = await db.select().from(schema.periodClosings);
    check("cleanup: tidak ada periode terkunci sisa uji", left.every((r) => r.status !== "terkunci"), JSON.stringify(left.map((r) => [r.period, r.status])));

    console.log("5) Dashboard — pengingat tutup buku");
    const dash = await get("/", cookie(sessions.owner));
    check("dashboard menampilkan pengingat bulan lalu belum ditutup", dash.status === 200 && dash.text.includes("belum ditutup") && dash.text.includes("/finansial/tutup-buku"), `status ${dash.status}`);

    console.log("6) Nama tahap Prospek (keputusan pemilik 2026-12-15)");
    const leadsPage = await get("/marketing/leads", cookie(sessions.owner));
    check(
      "lead: dropdown tahap Prospek + label kapital rapi",
      leadsPage.status === 200 &&
        leadsPage.text.includes(">Prospek</option>") &&
        leadsPage.text.includes(">Baru</option>") &&
        leadsPage.text.includes(">Penawaran</option>") &&
        leadsPage.text.includes(">Negosiasi</option>") &&
        leadsPage.text.includes(">Menang</option>") &&
        leadsPage.text.includes(">Kalah</option>"),
      `status ${leadsPage.status}`,
    );
    check("lead: tidak ada teks kualifikasi tampil ke pengguna (nilai internal tetap)", !leadsPage.text.includes(">kualifikasi<") && !leadsPage.text.includes("Kualifikasi"));
    const pipelinePage = await get("/marketing/leads?view=pipeline", cookie(sessions.owner));
    check("pipeline: tahap Prospek tampil, tanpa kualifikasi", pipelinePage.status === 200 && pipelinePage.text.includes("Prospek") && !pipelinePage.text.includes("Kualifikasi"), `status ${pipelinePage.status}`);
    const distProspek = await get("/marketing/tujuh-jurus", cookie(sessions.owner));
    check("distribusi: Warm = tahap Prospek, tanpa kualifikasi", distProspek.text.includes("tahap Prospek") && !distProspek.text.includes("Kualifikasi"));
  } finally {
    for (const token of Object.values(sessions)) {
      await db.delete(schema.sessions).where(eq(schema.sessions.id, token));
    }
    console.log("Cleanup: 3 sesi uji dihapus.");
  }

  console.log(`\nHasil: ${passed} lolos, ${failed} gagal.`);
  if (failed > 0) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
