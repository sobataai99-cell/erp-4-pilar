/**
 * Uji revisi pratinjau 2026-12-17 malam–18 pagi yang dilivekan:
 * form lead wajib Campaign + Aktivitas live, identitas terbaca otomatis
 * (Eksisting/New/kontak bersama/Perlu Verifikasi), hentikan campaign
 * masuk history Audit Log. Data uji dibersihkan di akhir.
 * Jalankan: npx tsx --env-file=.env.local scripts/test-revisi-pratinjau.ts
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

async function main() {
  if (!db) throw new Error("DATABASE_URL belum diisi");
  const { createLead } = await import("../src/app/actions");
  const { createCampaignV2, createMarketingActivity, setCampaignStatus } = await import("../src/app/actions-live");
  const stamp = Date.now().toString().slice(-6);
  const fd = (obj: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(obj)) f.set(k, v); return f; };
  const call = async <T,>(fn: () => Promise<T>): Promise<T | undefined> => {
    try { return await fn(); } catch (e) {
      if (String(e).includes("static generation store missing")) return undefined;
      throw e;
    }
  };
  const leadByPhone = async (phone: string) => (await db!.select().from(schema.leads)).find((l) => l.phone === phone);

  await call(() => createCampaignV2(fd({ name: `Campaign Revisi ${stamp}`, campaignType: "Promo & Penjualan", targetOmzet: "1000000", use_Instagram: "1", activity_Instagram: "Reels revisi", budget_Instagram: "500000", spent_Instagram: "0", targetLead_Instagram: "5" })));
  const camp = (await db.select().from(schema.campaigns)).find((c) => c.name === `Campaign Revisi ${stamp}`);
  await call(() => createMarketingActivity(fd({ name: `Aktivitas Campaign Revisi ${stamp}`, category: "Campaign & Promosi", channel: "Instagram", activityType: "Reels", cost: "100000", campaignId: camp?.id ?? "" })));
  await call(() => createMarketingActivity(fd({ name: `Aktivitas Sendiri Revisi ${stamp}`, category: "Awareness & Brand Reminder", channel: "WhatsApp", activityType: "Status WA", cost: "0", campaignId: "" })));
  const acts = await db.select().from(schema.marketingActivities);
  const actCamp = acts.find((a) => a.name === `Aktivitas Campaign Revisi ${stamp}`);
  const actSolo = acts.find((a) => a.name === `Aktivitas Sendiri Revisi ${stamp}`);
  check("campaign + 2 aktivitas uji tersimpan", Boolean(camp && actCamp && actSolo));

  const base = { source: "Instagram", salesEmployeeId: "__tanpa_sales__", notes: `revisi ${stamp}` };
  // Tanpa campaign/aktivitas → ditolak
  await call(() => createLead(fd({ ...base, name: `Tanpa Atribusi ${stamp}`, phone: `081277${stamp}` })));
  check("lead tanpa campaign/aktivitas ditolak", !(await leadByPhone(`081277${stamp}`)));
  // Campaign dipilih tapi aktivitas milik campaign lain (sendiri) → ditolak
  await call(() => createLead(fd({ ...base, name: `Salah Pasang ${stamp}`, phone: `081276${stamp}`, campaignId: camp!.id, activityId: actSolo!.id })));
  check("aktivitas tidak cocok campaign ditolak", !(await leadByPhone(`081276${stamp}`)));
  // Tanpa campaign + aktivitas sendiri → Lead New terhubung aktivitas
  await call(() => createLead(fd({ ...base, name: `Baru Revisi ${stamp}`, phone: `081275${stamp}`, campaignId: "__tanpa__", activityId: actSolo!.id })));
  const leadNew = await leadByPhone(`081275${stamp}`);
  check("Tanpa campaign + aktivitas sendiri = Lead New program marketing",
    leadNew?.category === "new" && leadNew?.activityId === actSolo!.id && !leadNew?.campaignId && leadNew?.opportunitySource === "program_marketing",
    JSON.stringify(leadNew));
  // Campaign + aktivitasnya → terhubung dua-duanya
  await call(() => createLead(fd({ ...base, name: `Campaign Revisi Lead ${stamp}`, phone: `081274${stamp}`, campaignId: camp!.id, activityId: actCamp!.id })));
  const leadCamp = await leadByPhone(`081274${stamp}`);
  check("lead menempel campaign + aktivitasnya", leadCamp?.campaignId === camp!.id && leadCamp?.activityId === actCamp!.id);

  // Identitas otomatis dari master customer
  const customers = (await db.select().from(schema.customers)).filter((c) => c.id !== "CUST-RETAIL" && c.phone);
  const cust = customers[0];
  check("ada customer contoh bertelepon", Boolean(cust), cust?.id);
  if (cust) {
    await call(() => createLead(fd({ ...base, name: cust.name, phone: cust.phone, campaignId: "__tanpa__", activityId: actSolo!.id, notes: `eksisting revisi ${stamp}` })));
    const eks = (await db.select().from(schema.leads)).find((l) => l.notes.includes(`eksisting revisi ${stamp}`));
    check("kontak+nama cocok = Lead Eksisting menempel ID", eks?.category === "eksisting" && eks?.customerId === cust.id, JSON.stringify(eks));
    await call(() => createLead(fd({ ...base, name: `Orang Lain ${stamp}`, phone: cust.phone, campaignId: "__tanpa__", activityId: actSolo!.id, notes: `bersama revisi ${stamp}` })));
    const shared = (await db.select().from(schema.leads)).find((l) => l.notes.includes(`bersama revisi ${stamp}`));
    check("kontak terdaftar nama beda = Lead New penanda kontak bersama",
      shared?.category === "new" && !shared?.customerId && shared.notes.includes("Kontak bersama"), JSON.stringify(shared));
    await call(() => createLead(fd({ ...base, name: cust.name, phone: `081273${stamp}`, campaignId: "__tanpa__", activityId: actSolo!.id, notes: `verifikasi revisi ${stamp}` })));
    const ver = await leadByPhone(`081273${stamp}`);
    check("nama mirip kontak tidak cocok = Perlu Verifikasi", ver?.verificationStatus === "perlu_verifikasi", JSON.stringify(ver));
  }

  // Hentikan campaign → history Audit Log; lead baru ke campaign dihentikan ditolak
  await call(() => setCampaignStatus(fd({ campaignId: camp!.id, status: "Dihentikan" })));
  const stopped = (await db.select().from(schema.campaigns)).find((c) => c.id === camp!.id);
  const history = (await db.select().from(schema.auditLogs)).filter((a) => a.entity === camp!.id);
  check("campaign dihentikan + history tercatat", stopped?.status === "Dihentikan" && history.some((h) => h.action.includes("dihentikan")));
  await call(() => createLead(fd({ ...base, name: `Ke Campaign Mati ${stamp}`, phone: `081272${stamp}`, campaignId: camp!.id, activityId: actCamp!.id })));
  check("lead ke campaign dihentikan ditolak", !(await leadByPhone(`081272${stamp}`)));

  // Cleanup
  const myLeads = (await db.select().from(schema.leads)).filter((l) => l.notes.includes(stamp) || l.name.includes(stamp));
  for (const l of myLeads) {
    await db.delete(schema.leadTouches).where(eq(schema.leadTouches.leadId, l.id));
    await db.delete(schema.leads).where(eq(schema.leads.id, l.id));
  }
  for (const a of [actCamp, actSolo]) if (a) { await db.delete(schema.marketingActivityChannels).where(eq(schema.marketingActivityChannels.activityId, a.id)); await db.delete(schema.marketingActivities).where(eq(schema.marketingActivities.id, a.id)); }
  if (camp) {
    await db.delete(schema.campaignChannels).where(eq(schema.campaignChannels.campaignId, camp.id));
    await db.delete(schema.campaigns).where(eq(schema.campaigns.id, camp.id));
  }
  const auditRows = await db.select().from(schema.auditLogs);
  for (const row of auditRows.filter((r) => r.note.includes(stamp) || myLeads.some((l) => l.id === r.entity) || r.entity === camp?.id || r.entity === actCamp?.id || r.entity === actSolo?.id)) {
    await db.delete(schema.auditLogs).where(eq(schema.auditLogs.id, row.id));
  }
  const left = (await db.select().from(schema.leads)).filter((l) => l.name.includes(stamp));
  check("cleanup lead uji bersih", left.length === 0);
  const dec = (await db.select().from(schema.salesTargets)).find((t) => t.period === "2026-12" && t.targetScope === "perusahaan");
  check("target Desember tetap 35jt (5+30)", dec?.target === 35000000 && dec?.targetNew === 5000000 && dec?.targetExisting === 30000000, JSON.stringify(dec));

  console.log(`\nHasil: ${passed} lulus, ${failed} gagal`);
  if (failed > 0) process.exit(1);
}
main().catch((e) => { console.error(e); process.exit(1); });
