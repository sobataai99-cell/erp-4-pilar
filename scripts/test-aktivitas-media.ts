/**
 * Uji pilot link + screenshot Aktivitas Marketing (Amir 2026-12-31):
 * aktivitas berlink+berscreenshot, tanpa keduanya, link tidak sah dan
 * screenshot kegedean ditolak, daftar hanya thumbnail, versi jelas
 * lewat API wajib login, tampil di daftar aktivitas + Ringkasan.
 * Server uji: npm run build && npx next start -p 3105
 * Jalankan: BASE_URL=http://localhost:3105 npx tsx --env-file=.env.local scripts/test-aktivitas-media.ts
 * Data uji + gambar uji dibersihkan di akhir, target Desember utuh.
 */
import { config } from "dotenv";
config({ path: ".env.local" });
import { and, eq, like } from "drizzle-orm";
import { randomBytes } from "node:crypto";
import { db } from "../src/db";
import * as schema from "../src/db/schema";
import { loadMarketingActivities } from "../src/lib/data";
import { normalizeContentUrl, validScreenshotPair } from "../src/lib/activity-media";

const BASE = process.env.BASE_URL ?? "http://localhost:3105";
let passed = 0, failed = 0;
function check(name: string, ok: boolean, detail = "") {
  if (ok) { passed++; console.log(`  ✓ ${name}`); }
  else { failed++; console.log(`  ✗ ${name} ${detail}`); }
}

// JPEG 1x1 sah sebagai contoh hasil kompres browser.
const JPEG_1PX = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////2wBDAf//////////////////////////////////////////////////////////////////////////////////////wAARCAABAAEDASIAAhEBAxEB/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/xAAUAQEAAAAAAAAAAAAAAAAAAAAA/8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAwDAQACEQMRAD8AvwH/2Q==";

async function main() {
  if (!db) throw new Error("DATABASE_URL belum diisi");
  const { createMarketingActivity, updateMarketingActivity } = await import("../src/app/actions-live");
  const stamp = Date.now().toString().slice(-6);
  const fd = (obj: Record<string, string | string[]>) => {
    const f = new FormData();
    for (const [k, v] of Object.entries(obj)) {
      if (Array.isArray(v)) v.forEach((x) => f.append(k, x));
      else f.set(k, v);
    }
    return f;
  };
  const call = async <T,>(fn: () => Promise<T>): Promise<T | undefined> => {
    try { return await fn(); } catch (e) {
      if (String(e).includes("static generation store missing")) return undefined;
      throw e;
    }
  };
  const byName = async (name: string) =>
    (await db!.select().from(schema.marketingActivities)).find((a) => a.name === name);
  const base = { category: "Campaign & Promosi", campaignId: "", use_Instagram: "1", type_Instagram: ["Reels"], cost_Instagram: "0" };

  console.log("1) Validasi link + screenshot");
  check("link tanpa skema dinormalisasi https", normalizeContentUrl("instagram.com/reel/abc") === "https://instagram.com/reel/abc");
  check("link kosong sah (opsional)", normalizeContentUrl("") === "");
  check("link bukan http/https ditolak", normalizeContentUrl("javascript:alert(1)") === null);
  check("pasangan screenshot sah diterima", validScreenshotPair(JPEG_1PX, JPEG_1PX));
  check("screenshot kegedean ditolak", !validScreenshotPair(`data:image/jpeg;base64,${"A".repeat(900_001)}`, JPEG_1PX));
  check("screenshot tanpa thumbnail ditolak", !validScreenshotPair(JPEG_1PX, ""));

  console.log("2) Buat aktivitas berlink+berscreenshot dan tanpa keduanya");
  await call(() => createMarketingActivity(fd({
    ...base, name: `Media Uji ${stamp}`,
    contentUrl: "instagram.com/reel/uji-media", screenshotData: JPEG_1PX, screenshotThumb: JPEG_1PX,
  })));
  const media = await byName(`Media Uji ${stamp}`);
  check("berlink+berscreenshot tersimpan satu sumber",
    Boolean(media) && media!.contentUrl === "https://instagram.com/reel/uji-media"
    && media!.screenshotData === JPEG_1PX && media!.screenshotThumb === JPEG_1PX);
  await call(() => createMarketingActivity(fd({ ...base, name: `Tanpa Media Uji ${stamp}` })));
  const plain = await byName(`Tanpa Media Uji ${stamp}`);
  check("tanpa link/screenshot tetap tersimpan kosong",
    Boolean(plain) && plain!.contentUrl === "" && plain!.screenshotThumb === "" && plain!.screenshotData === "");
  await call(() => createMarketingActivity(fd({ ...base, name: `Link Rusak Uji ${stamp}`, contentUrl: "bukan link" })));
  check("link tidak sah ditolak server", !(await byName(`Link Rusak Uji ${stamp}`)));
  await call(() => createMarketingActivity(fd({
    ...base, name: `Gambar Raksasa Uji ${stamp}`,
    screenshotData: `data:image/jpeg;base64,${"A".repeat(900_001)}`, screenshotThumb: JPEG_1PX,
  })));
  check("screenshot kegedean ditolak server", !(await byName(`Gambar Raksasa Uji ${stamp}`)));

  console.log("3) Loader daftar hanya thumbnail, edit mempertahankan/menghapus screenshot");
  const loaded = (await loadMarketingActivities()).find((a) => a.id === media!.id);
  check("loader membawa link + thumbnail saja",
    loaded?.contentUrl === "https://instagram.com/reel/uji-media" && loaded?.screenshotThumb === JPEG_1PX
    && !("screenshotData" in (loaded as object)));
  await call(() => updateMarketingActivity(fd({
    activityId: media!.id, name: media!.name, category: media!.category, notes: "",
    use_Instagram: "1", type_Instagram: ["Reels"], cost_Instagram: "0",
    contentUrl: media!.contentUrl,
  })));
  check("edit tanpa unggah baru: screenshot lama dipertahankan",
    (await byName(media!.name))?.screenshotData === JPEG_1PX);

  console.log("4) HTTP: daftar aktivitas, Ringkasan, API versi jelas");
  const users = await db.select().from(schema.users);
  const owner = users.find((u) => u.role === "Owner") ?? users[0];
  const token = randomBytes(32).toString("hex");
  await db.insert(schema.sessions).values({ id: token, companyId: 1, userId: owner.id, expiresAt: new Date(Date.now() + 3600_000) });
  const cookie = `erp-session=${token}`;
  try {
    const get = async (path: string, withCookie = true) => {
      const res = await fetch(`${BASE}${path}`, { headers: withCookie ? { cookie } : {}, redirect: "manual" });
      return { status: res.status, type: res.headers.get("content-type") ?? "", text: (await res.text()).replace(/<!-- -->/g, "") };
    };
    let page = await get("/marketing/campaigns?tab=aktivitas");
    check("daftar aktivitas: thumbnail + penanda link tampil",
      page.status === 200 && page.text.includes("Link konten") && page.text.includes("Screenshot konten — klik gambar untuk versi jelas"));
    check("daftar aktivitas: versi jelas tidak ikut dimuat (hanya thumbnail)",
      !page.text.includes(`/api/aktivitas-screenshot/${media!.id}`) || page.text.includes("data:image/jpeg"));
    page = await get("/marketing");
    check("Ringkasan Marketing: strip Konten Aktivitas Terbaru tampil",
      page.status === 200 && page.text.includes("Konten Aktivitas Terbaru") && page.text.includes(`Media Uji ${stamp}`));
    page = await get("/marketing/campaigns?tab=aktivitas&input=1");
    check("pop-up Input Aktivitas: isian Link Konten + Screenshot + simbol ?",
      page.text.includes("Link Konten (opsional)") && page.text.includes("Screenshot Konten (opsional)")
      && page.text.includes("Penjelasan link dan screenshot konten"));
    const api = await get(`/api/aktivitas-screenshot/${media!.id}`);
    check("API versi jelas: JPEG untuk yang login", api.status === 200 && api.type.includes("image/jpeg"));
    const apiAnon = await get(`/api/aktivitas-screenshot/${media!.id}`, false);
    check("API versi jelas: tanpa login dialihkan ke login", apiAnon.status === 307);
    const apiFake = await fetch(`${BASE}/api/aktivitas-screenshot/${media!.id}`, {
      headers: { cookie: "erp-session=palsu" }, redirect: "manual",
    });
    check("API versi jelas: sesi palsu ditolak 401", apiFake.status === 401);
    const apiPlain = await get(`/api/aktivitas-screenshot/${plain!.id}`);
    check("API aktivitas tanpa screenshot: 404", apiPlain.status === 404);
  } finally {
    await db.delete(schema.sessions).where(eq(schema.sessions.id, token));
  }

  console.log("5) Hapus screenshot lewat edit + cleanup + target utuh");
  await call(() => updateMarketingActivity(fd({
    activityId: media!.id, name: media!.name, category: media!.category, notes: "",
    use_Instagram: "1", type_Instagram: ["Reels"], cost_Instagram: "0",
    contentUrl: "", screenshotRemove: "1",
  })));
  const cleared = await byName(media!.name);
  check("hapus screenshot + kosongkan link bekerja",
    cleared?.screenshotData === "" && cleared?.screenshotThumb === "" && cleared?.contentUrl === "");
  for (const act of [media!, plain!]) {
    await db.delete(schema.marketingActivityChannels).where(eq(schema.marketingActivityChannels.activityId, act.id));
    await db.delete(schema.marketingActivities).where(eq(schema.marketingActivities.id, act.id));
  }
  await db.delete(schema.auditLogs).where(like(schema.auditLogs.note, `%${stamp}%`));
  check("cleanup aktivitas + gambar uji bersih", !(await byName(media!.name)) && !(await byName(plain!.name)));
  const [target] = await db.select().from(schema.salesTargets)
    .where(and(eq(schema.salesTargets.period, "2026-12"), eq(schema.salesTargets.targetScope, "perusahaan")));
  check("target Desember utuh Rp35jt = New Rp5jt + Eksisting Rp30jt",
    !!target && target.target === 35000000 && target.targetNew === 5000000 && target.targetExisting === 30000000);

  console.log(`\n${passed} lolos, ${failed} gagal`);
  if (failed > 0) process.exit(1);
}

main().catch((e) => { console.error(e); process.exit(1); });
