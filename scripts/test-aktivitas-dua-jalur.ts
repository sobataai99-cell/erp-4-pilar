/**
 * Uji evaluasi aktivitas Marketing dua jalur (arahan Amir 2026-12-18):
 * awareness per channel (update manual views/jangkauan/interaksi/klik,
 * riwayat bertanggal, angka terbaru tampil) + konversi per channel dari
 * input lead (New/Eksisting/menang/omzet), insight konversi views→lead,
 * biaya per lead, biaya per 1.000 views.
 * Jalankan: npx tsx --env-file=.env.local scripts/test-aktivitas-dua-jalur.ts
 */
import { config } from "dotenv";
config({ path: ".env.local" });
import { eq, inArray } from "drizzle-orm";
import { db } from "../src/db";
import * as schema from "../src/db/schema";
import { loadLeads, loadMarketingActivities } from "../src/lib/data";
import { activityChannelEvaluation } from "../src/lib/marketing-report";

let passed = 0, failed = 0;
function check(name: string, ok: boolean, detail = "") {
  if (ok) { passed++; console.log(`  ✓ ${name}`); }
  else { failed++; console.log(`  ✗ ${name} ${detail}`); }
}

async function main() {
  if (!db) throw new Error("DATABASE_URL belum diisi");
  const { createMarketingActivity, updateActivityChannelMetrics } = await import("../src/app/actions-live");
  const { createLead } = await import("../src/app/actions");
  const stamp = Date.now().toString().slice(-6);
  const fd = (obj: Record<string, string | string[]>) => {
    const f = new FormData();
    for (const [k, v] of Object.entries(obj)) {
      if (Array.isArray(v)) v.forEach((x) => f.append(k, x));
      else f.set(k, v);
    }
    return f;
  };
  const call = async (fn: () => Promise<boolean>): Promise<boolean | undefined> => {
    try { return await fn(); } catch (e) {
      if (String(e).includes("static generation store missing")) return undefined;
      throw e;
    }
  };

  // Aktivitas multi-channel: WhatsApp organik + Instagram berbayar.
  await call(() => createMarketingActivity(fd({
    name: `Dua Jalur ${stamp}`, category: "Brand Activation",
    use_WhatsApp: "1", type_WhatsApp: ["Status WA"], cost_WhatsApp: "0",
    use_Instagram: "1", type_Instagram: ["Reels", "Stories"], cost_Instagram: "200000",
    notes: `dua-jalur ${stamp}`,
  })));
  const act = (await db.select().from(schema.marketingActivities)).find((a) => a.name === `Dua Jalur ${stamp}`);
  check("aktivitas multi-channel tersimpan", Boolean(act));
  const channelRows = act ? await db.select().from(schema.marketingActivityChannels).where(eq(schema.marketingActivityChannels.activityId, act.id)) : [];
  const wa = channelRows.find((c) => c.channel === "WhatsApp");
  const ig = channelRows.find((c) => c.channel === "Instagram");
  check("baris channel WA + IG ada", Boolean(wa && ig));

  // Update awareness: gagal bila kosong / channel tidak ada.
  check("update kosong → false", (await call(() => updateActivityChannelMetrics(fd({ activityChannelId: String(wa?.id ?? 0) })))) === false);
  check("update channel tidak ada → false", (await call(() => updateActivityChannelMetrics(fd({ activityChannelId: "99999999", views: "10" })))) === false);

  // Dua update WA: angka terbaru yang menang, riwayat terbaca.
  await call(() => updateActivityChannelMetrics(fd({
    activityChannelId: String(wa?.id), views: "300", reach: "280", interactions: "12", clicks: "0",
    recordedDate: "2026-12-18", note: `pagi ${stamp}`,
  })));
  await call(() => updateActivityChannelMetrics(fd({
    activityChannelId: String(wa?.id), views: "500", reach: "450", interactions: "25", clicks: "5",
    recordedDate: "2026-12-18", note: `sore ${stamp}`,
  })));
  await call(() => updateActivityChannelMetrics(fd({
    activityChannelId: String(ig?.id), views: "10000", reach: "8000", interactions: "640", clicks: "120",
    recordedDate: "2026-12-18",
  })));
  const metrics = act ? await db.select().from(schema.marketingActivityChannelMetrics).where(eq(schema.marketingActivityChannelMetrics.activityId, act.id)) : [];
  check("riwayat update tercatat 3 baris", metrics.length === 3, `dapat ${metrics.length}`);

  // Lead konversi: 2 New dari Instagram, 1 New dari WhatsApp.
  for (const [name, phone, source] of [
    [`Dua Jalur IG1 ${stamp}`, `081281${stamp}`, "Instagram"],
    [`Dua Jalur IG2 ${stamp}`, `081282${stamp}`, "Instagram"],
    [`Dua Jalur WA1 ${stamp}`, `081283${stamp}`, "WhatsApp"],
  ] as const) {
    await call(() => createLead(fd({
      name, phone, source, salesEmployeeId: "__tanpa_sales__",
      origin: act?.id ?? "", notes: `dua-jalur ${stamp}`,
    })));
  }
  const testLeads = (await db.select().from(schema.leads)).filter((l) => l.notes === `dua-jalur ${stamp}`);
  check("3 lead menempel aktivitas", testLeads.length === 3 && testLeads.every((l) => l.activityId === act?.id), `dapat ${testLeads.length}`);
  // Satu lead IG menang bernilai.
  const igLead = testLeads.find((l) => l.source === "Instagram");
  if (igLead) await db.update(schema.leads).set({ stage: "menang", value: 1500000 }).where(eq(schema.leads.id, igLead.id));

  // Evaluasi dua jalur per channel.
  const activities = await loadMarketingActivities();
  const loaded = activities.find((a) => a.id === act?.id);
  check("loader membawa metrik terbaru + riwayat", Boolean(loaded)
    && loaded!.channels.find((c) => c.channel === "WhatsApp")?.views === 500
    && loaded!.channels.find((c) => c.channel === "WhatsApp")?.metricsHistory.length === 2);
  const leads = await loadLeads();
  const ev = loaded ? activityChannelEvaluation(loaded, leads) : null;
  const waRow = ev?.rows.find((r) => r.channel === "WhatsApp");
  const igRow = ev?.rows.find((r) => r.channel === "Instagram");
  check("WA: views terbaru 500, lead 1 New", waRow?.views === 500 && waRow?.leadsIn === 1 && waRow?.leadsNew === 1);
  check("WA: konversi views→lead 0,2%", Math.abs((waRow?.viewsToLeadPct ?? -1) - 0.2) < 0.001, String(waRow?.viewsToLeadPct));
  check("IG: views 10.000, lead 2, menang 1 omzet 1,5jt", igRow?.views === 10000 && igRow?.leadsIn === 2 && igRow?.won === 1 && igRow?.wonValue === 1500000);
  check("IG: biaya per lead 100rb", igRow?.costPerLead === 100000, String(igRow?.costPerLead));
  check("IG: biaya per 1.000 views 20rb", igRow?.costPer1000Views === 20000, String(igRow?.costPer1000Views));
  check("total aktivitas: views 10.500, lead 3", ev?.total.views === 10500 && ev?.total.leadsIn === 3);
  check("tidak ada lead channel lain", ev?.otherChannelLeads === 0);

  // Audit update awareness tercatat.
  const auditRows = (await db.select().from(schema.auditLogs)).filter((a) => a.entity === act?.id && a.action.includes("Update awareness"));
  check("audit log update awareness 3 catatan", auditRows.length === 3, `dapat ${auditRows.length}`);

  // Target Desember utuh.
  const targets = await db.select().from(schema.salesTargets);
  const dec = targets.find((t) => t.period === "2026-12" && (t.targetScope ?? "perusahaan") === "perusahaan");
  check("target Desember utuh Rp35jt = 5+30", dec?.target === 35000000 && dec?.targetNew === 5000000 && dec?.targetExisting === 30000000,
    dec ? `${dec.target}/${dec.targetNew}/${dec.targetExisting}` : "tidak ada");

  // Cleanup data uji.
  if (testLeads.length) await db.delete(schema.leads).where(inArray(schema.leads.id, testLeads.map((l) => l.id)));
  if (act) {
    await db.delete(schema.marketingActivityChannelMetrics).where(eq(schema.marketingActivityChannelMetrics.activityId, act.id));
    await db.delete(schema.marketingActivityChannels).where(eq(schema.marketingActivityChannels.activityId, act.id));
    await db.delete(schema.marketingActivities).where(eq(schema.marketingActivities.id, act.id));
  }
  const leftMetrics = act ? await db.select().from(schema.marketingActivityChannelMetrics).where(eq(schema.marketingActivityChannelMetrics.activityId, act.id)) : [];
  const leftLeads = (await db.select().from(schema.leads)).filter((l) => l.notes === `dua-jalur ${stamp}`);
  check("cleanup bersih", leftMetrics.length === 0 && leftLeads.length === 0);

  console.log(`\nHasil: ${passed} lulus, ${failed} gagal`);
  if (failed > 0) process.exit(1);
}
main().catch((e) => { console.error(e); process.exit(1); });
