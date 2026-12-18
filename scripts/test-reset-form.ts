/**
 * Uji reset form sesudah simpan (bug Amir 2026-12-18): action
 * createCampaignV2/createMarketingActivity/createLead mengembalikan
 * true hanya bila tersimpan (form reset), false bila gagal validasi
 * (isian dipertahankan). Wiring ResetForm/LeadForm dicek dari sumber.
 * Jalankan: npx tsx --env-file=.env.local scripts/test-reset-form.ts
 */
import { config } from "dotenv";
config({ path: ".env.local" });
import { readFileSync } from "fs";
import { eq } from "drizzle-orm";
import { db } from "../src/db";
import * as schema from "../src/db/schema";

let passed = 0, failed = 0;
function check(name: string, ok: boolean, detail = "") {
  if (ok) { passed++; console.log(`  ✓ ${name}`); }
  else { failed++; console.log(`  ✗ ${name} ${detail}`); }
}

async function main() {
  if (!db) throw new Error("DATABASE_URL belum diisi");
  const { createLead } = await import("../src/app/actions");
  const { createCampaignV2, createMarketingActivity } = await import("../src/app/actions-live");
  const stamp = Date.now().toString().slice(-6);
  const fd = (obj: Record<string, string | string[]>) => {
    const f = new FormData();
    for (const [k, v] of Object.entries(obj)) {
      if (Array.isArray(v)) v.forEach((x) => f.append(k, x));
      else f.set(k, v);
    }
    return f;
  };
  // revalidatePath di luar request melempar sesudah data tersimpan;
  // nilai true hilang di skrip, jadi keberhasilan dicek dari baris DB.
  const call = async (fn: () => Promise<boolean>): Promise<boolean | undefined> => {
    try { return await fn(); } catch (e) {
      if (String(e).includes("static generation store missing")) return undefined;
      throw e;
    }
  };

  // Gagal validasi → false (form TIDAK reset).
  check("campaign tanpa jenis → false", (await call(() => createCampaignV2(fd({ name: `Reset Tanpa Jenis ${stamp}` })))) === false);
  check("aktivitas tanpa channel/jenis → false", (await call(() => createMarketingActivity(fd({ name: `Reset Kosong ${stamp}`, category: "Campaign & Promosi" })))) === false);
  check("aktivitas jenis bukan milik channel → false", (await call(() => createMarketingActivity(fd({
    name: `Reset Salah Jenis ${stamp}`, category: "Campaign & Promosi",
    use_Instagram: "1", type_Instagram: ["Status WA"], cost_Instagram: "0",
  })))) === false);
  check("lead tanpa asal-usul → false", (await call(() => createLead(fd({
    name: `Reset Tanpa Asal ${stamp}`, phone: `081277${stamp}`, source: "Instagram", salesEmployeeId: "__tanpa_sales__",
  })))) === false);

  // Simpan berhasil → tersimpan (true di browser; di skrip revalidate melempar).
  await call(() => createCampaignV2(fd({
    name: `Reset Campaign ${stamp}`, campaignType: "Promo & Penjualan",
    use_Instagram: "1", budget_Instagram: "100000", targetLead_Instagram: "3",
  })));
  const camp = (await db.select().from(schema.campaigns)).find((c) => c.name === `Reset Campaign ${stamp}`);
  check("campaign valid tersimpan", Boolean(camp));

  await call(() => createMarketingActivity(fd({
    name: `Reset Aktivitas ${stamp}`, category: "Campaign & Promosi", campaignId: camp?.id ?? "",
    use_WhatsApp: "1", type_WhatsApp: ["Broadcast", "Status WA"], cost_WhatsApp: "0",
    use_Instagram: "1", type_Instagram: ["Reels", "Stories"], cost_Instagram: "0",
    notes: `reset ${stamp}`,
  })));
  const act = (await db.select().from(schema.marketingActivities)).find((a) => a.name === `Reset Aktivitas ${stamp}`);
  check("aktivitas multi-channel valid tersimpan", Boolean(act));

  await call(() => createLead(fd({
    name: `Reset Lead ${stamp}`, phone: `081276${stamp}`, source: "Instagram",
    salesEmployeeId: "__tanpa_sales__", origin: act?.id ?? "", notes: `reset ${stamp}`,
  })));
  const lead = (await db.select().from(schema.leads)).find((l) => l.phone === `081276${stamp}`);
  check("lead valid tersimpan", Boolean(lead));

  // Wiring reset di UI.
  const campaignsPage = readFileSync("src/app/marketing/campaigns/page.tsx", "utf8");
  const pipelinePage = readFileSync("src/app/sales/pipeline/page.tsx", "utf8");
  const leadForm = readFileSync("src/app/marketing/leads/LeadForm.tsx", "utf8");
  const resetForm = readFileSync("src/components/ResetForm.tsx", "utf8");
  check("form campaign+aktivitas memakai ResetForm",
    campaignsPage.includes("<ResetForm action={createCampaignV2}") && campaignsPage.includes("<ResetForm action={createMarketingActivity}"));
  check("form lead Sales memakai ResetForm", (pipelinePage.match(/<ResetForm action=\{createLead\}/g) ?? []).length === 2);
  check("ResetForm reset hanya bila action true (remount key)",
    resetForm.includes("if (ok) setResetKey") && resetForm.includes("key={resetKey}"));
  check("LeadForm reset state+form hanya bila ok",
    leadForm.includes("if (ok)") && leadForm.includes("form.reset()") && leadForm.includes('setOrigin("")'));

  // Cleanup
  if (lead) {
    await db.delete(schema.leadTouches).where(eq(schema.leadTouches.leadId, lead.id));
    await db.delete(schema.leads).where(eq(schema.leads.id, lead.id));
  }
  if (act) {
    await db.delete(schema.marketingActivityChannels).where(eq(schema.marketingActivityChannels.activityId, act.id));
    await db.delete(schema.marketingActivities).where(eq(schema.marketingActivities.id, act.id));
  }
  if (camp) {
    await db.delete(schema.campaignChannels).where(eq(schema.campaignChannels.campaignId, camp.id));
    await db.delete(schema.campaigns).where(eq(schema.campaigns.id, camp.id));
  }
  const auditRows = await db.select().from(schema.auditLogs);
  for (const row of auditRows.filter((r) => r.note.includes(stamp) || [lead?.id, act?.id, camp?.id].includes(r.entity))) {
    await db.delete(schema.auditLogs).where(eq(schema.auditLogs.id, row.id));
  }
  const left = (await db.select().from(schema.marketingActivities)).filter((a) => a.name.includes(stamp));
  check("cleanup bersih", left.length === 0);
  const dec = (await db.select().from(schema.salesTargets)).find((t) => t.period === "2026-12" && t.targetScope === "perusahaan");
  check("target Desember tetap 35jt (5+30)", dec?.targetNew === 5000000 && dec?.targetExisting === 30000000, JSON.stringify(dec));

  console.log(`\nHasil: ${passed} lulus, ${failed} gagal`);
  if (failed > 0) process.exit(1);
}
main().catch((e) => { console.error(e); process.exit(1); });
