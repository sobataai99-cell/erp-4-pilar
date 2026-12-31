"use server";

/**
 * Action paket live 2026-12-17: income stream, campaign per channel,
 * aktivitas marketing, target lead/regu, aset, project, modul & paket,
 * pendapatan lain-lain, verifikasi lead.
 */
import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { ensureAwarenessSchema } from "@/lib/awareness";
import { currentActor, getSessionUser } from "@/lib/auth";
import { writeAudit } from "@/lib/audit";
import { nextDocId, nextJournalId, postJournal, adjustStock } from "@/lib/journal";
import { ACTIVITY_CATEGORIES, CAMPAIGN_TYPES, CHANNELS } from "@/lib/catalog";
import { HANDBOOK_MODULES, packageKeys, withDependencies } from "@/lib/handbook";
import { todayStr } from "@/lib/data";
import { setSetting } from "@/lib/settings";
import { normalizeContentUrl, validScreenshotPair } from "@/lib/activity-media";

function str(v: FormDataEntryValue | null): string { return typeof v === "string" ? v.trim() : ""; }
function num(v: FormDataEntryValue | null): number { const n = Number(v); return Number.isFinite(n) ? Math.round(n) : 0; }
async function audit(action: string, note: string, menu: string, entity = "", beforeValue = "", afterValue = "") {
  await writeAudit({ actor: await currentActor(), action, note, menu, entity, beforeValue, afterValue });
}
function reval(...paths: string[]) { for (const p of paths) { try { revalidatePath(p); } catch { /* di luar konteks request (skrip uji) */ } } }

// ── Income stream ───────────────────────────────────────────────────────
export async function saveIncomeStream(formData: FormData): Promise<void> {
  if (!db) return;
  const user = await getSessionUser();
  if (user && user.role !== "Owner" && user.role !== "Direktur") return;
  const id = str(formData.get("id")) || `STR-${Date.now().toString(36).toUpperCase()}`;
  const name = str(formData.get("name"));
  if (!name) return;
  const active = str(formData.get("active")) === "1";
  const kind = str(formData.get("kind")) || "custom";
  const [existing] = await db.select().from(schema.incomeStreams).where(eq(schema.incomeStreams.id, id));
  if (existing) {
    await db.update(schema.incomeStreams).set({ name, active, kind }).where(eq(schema.incomeStreams.id, id));
    await audit(`Income stream ${id} diubah`, name, "Sales", id, `${existing.name}/${existing.active ? "aktif" : "nonaktif"}`, `${name}/${active ? "aktif" : "nonaktif"}`);
  } else {
    const rows = await db.select().from(schema.incomeStreams);
    await db.insert(schema.incomeStreams).values({ id, companyId: 1, name, kind, active, sortOrder: rows.length + 1 });
    await audit(`Income stream ${id} dibuat`, name, "Sales", id, "", name);
  }
  reval("/sales/distribusi-target", "/produksi/products");
}

export async function setProductStream(formData: FormData): Promise<void> {
  if (!db) return;
  const productId = str(formData.get("productId"));
  const streamId = str(formData.get("incomeStreamId"));
  const [product] = await db.select().from(schema.products).where(eq(schema.products.id, productId));
  if (!product) return;
  if (streamId) {
    const [stream] = await db.select().from(schema.incomeStreams).where(eq(schema.incomeStreams.id, streamId));
    if (!stream || !stream.active || stream.kind === "residual") return;
  }
  await db.update(schema.products).set({ incomeStreamId: streamId || null }).where(eq(schema.products.id, productId));
  await audit(`Produk ${productId} dipetakan stream`, product.name, "Sales", productId, product.incomeStreamId ?? "Belum terkelompok", streamId || "Belum terkelompok");
  reval("/produksi/products", "/sales/distribusi-target");
}

export async function saveStreamTarget(formData: FormData): Promise<{ ok: boolean; message: string }> {
  if (!db) return { ok: false, message: "Database tidak tersedia." };
  const period = str(formData.get("period"));
  const streamId = str(formData.get("streamId"));
  const targetNew = Math.max(0, num(formData.get("targetNew")));
  const targetExisting = Math.max(0, num(formData.get("targetExisting")));
  if (!/^\d{4}-\d{2}$/.test(period) || !streamId) return { ok: false, message: "Periode dan stream wajib diisi." };
  // Konsistensi dua arah: jumlah stream tidak boleh melebihi target perusahaan.
  const [companyTarget, allStreamTargets] = await Promise.all([
    db.select().from(schema.salesTargets),
    db.select().from(schema.streamTargets),
  ]);
  const company = companyTarget.find((t) => t.period === period && (t.targetScope ?? "perusahaan") === "perusahaan");
  const others = allStreamTargets.filter((t) => t.period === period && t.streamId !== streamId);
  const sumNew = others.reduce((s, t) => s + t.targetNew, 0) + targetNew;
  const sumEks = others.reduce((s, t) => s + t.targetExisting, 0) + targetExisting;
  if (company && (company.targetNew > 0 || company.targetExisting > 0)) {
    if (sumNew > company.targetNew) return { ok: false, message: `Target New stream melebihi target New perusahaan (${company.targetNew.toLocaleString("id-ID")}).` };
    if (sumEks > company.targetExisting) return { ok: false, message: `Target Eksisting stream melebihi target Eksisting perusahaan (${company.targetExisting.toLocaleString("id-ID")}).` };
  }
  const existing = allStreamTargets.find((t) => t.period === period && t.streamId === streamId);
  if (existing) await db.update(schema.streamTargets).set({ targetNew, targetExisting }).where(eq(schema.streamTargets.id, existing.id));
  else await db.insert(schema.streamTargets).values({ companyId: 1, period, streamId, targetNew, targetExisting });
  await audit(`Target stream ${streamId} ${period} disimpan`, `New ${targetNew}, Eksisting ${targetExisting}`, "Sales", streamId, existing ? `${existing.targetNew}/${existing.targetExisting}` : "", `${targetNew}/${targetExisting}`);
  reval("/sales/distribusi-target", "/marketing/targets");
  return { ok: true, message: "Target stream tersimpan." };
}

export async function saveTeamTarget(formData: FormData): Promise<void> {
  if (!db) return;
  const period = str(formData.get("period"));
  const team = str(formData.get("team"));
  if (!/^\d{4}-\d{2}$/.test(period) || !["online", "offline"].includes(team)) return;
  const targetNew = Math.max(0, num(formData.get("targetNew")));
  const targetExisting = Math.max(0, num(formData.get("targetExisting")));
  const rows = await db.select().from(schema.salesTargets);
  const existing = rows.find((t) => t.period === period && t.targetScope === "regu" && t.team === team);
  if (existing) await db.update(schema.salesTargets).set({ targetNew, targetExisting, target: targetNew + targetExisting }).where(eq(schema.salesTargets.id, existing.id));
  else await db.insert(schema.salesTargets).values({ companyId: 1, period, ownerName: team === "online" ? "Regu Online" : "Regu Offline", targetScope: "regu", team, target: targetNew + targetExisting, targetNew, targetExisting });
  await audit(`Target regu ${team} ${period} disimpan`, `New ${targetNew}, Eksisting ${targetExisting}`, "Sales", team);
  reval("/sales/distribusi-target", "/marketing/targets");
}

export async function setEmployeeTeam(formData: FormData): Promise<void> {
  if (!db) return;
  const employeeId = str(formData.get("employeeId"));
  const team = str(formData.get("salesTeam"));
  if (!["", "online", "offline"].includes(team)) return;
  const [emp] = await db.select().from(schema.employees).where(eq(schema.employees.id, employeeId));
  if (!emp) return;
  await db.update(schema.employees).set({ salesTeam: team, isSales: team ? true : emp.isSales }).where(eq(schema.employees.id, employeeId));
  await audit(`Regu sales ${employeeId} diubah`, emp.name, "HR", employeeId, emp.salesTeam ?? "", team);
  reval("/hr/employees", "/sales/distribusi-target");
}

export async function createOtherIncome(formData: FormData): Promise<{ ok: boolean; message: string }> {
  if (!db) return { ok: false, message: "Database tidak tersedia." };
  const amount = num(formData.get("amount"));
  const date = str(formData.get("date")) || todayStr();
  const description = str(formData.get("description")) || "Pendapatan lain-lain (residual)";
  if (amount <= 0) return { ok: false, message: "Jumlah harus lebih dari 0." };
  const rows = await db.select({ id: schema.otherIncomeTransactions.id }).from(schema.otherIncomeTransactions);
  const id = await nextDocId("PL", rows.map((r) => r.id));
  const journalId = await nextJournalId();
  const posted = await postJournal({
    id: journalId, date, sourceType: "pendapatan_lain", sourceId: id, description,
    lines: [{ accountCode: "1101", debit: amount }, { accountCode: "4301", kredit: amount }],
  });
  if (!posted.ok) return { ok: false, message: posted.error ?? "Jurnal gagal." };
  await db.insert(schema.otherIncomeTransactions).values({ id, companyId: 1, date, description, amount, streamId: "STR-RESIDUAL", journalEntryId: journalId });
  await audit(`Pendapatan lain-lain ${id} dicatat`, `${description} — ${amount.toLocaleString("id-ID")} (di luar kantong New/Eksisting)`, "Finansial", id, "", String(amount));
  reval("/finansial/cash", "/finansial/journals", "/marketing/targets");
  return { ok: true, message: `Pendapatan lain-lain ${id} tercatat dan terjurnal ${journalId}.` };
}

// ── Campaign: jenis wajib + perencanaan channel opsional ────────────────
function readCampaignChannels(formData: FormData): { channel: string; activity: string; budget: number; targetLead: number }[] {
  const out: { channel: string; activity: string; budget: number; targetLead: number }[] = [];
  for (const channel of CHANNELS) {
    if (str(formData.get(`use_${channel}`)) !== "1") continue;
    out.push({
      channel,
      activity: str(formData.get(`activity_${channel}`)),
      budget: Math.max(0, num(formData.get(`budget_${channel}`))),
      targetLead: Math.max(0, num(formData.get(`targetLead_${channel}`))),
    });
  }
  return out;
}

export async function createCampaignV2(formData: FormData): Promise<boolean> {
  if (!db) return false;
  const name = str(formData.get("name"));
  const campaignType = str(formData.get("campaignType"));
  // Jenis Campaign wajib; Perencanaan channel opsional (boleh kosong).
  if (!name || !(CAMPAIGN_TYPES as readonly string[]).includes(campaignType)) return false;
  const channels = readCampaignChannels(formData);
  const rows = await db.select({ id: schema.campaigns.id }).from(schema.campaigns);
  const id = await nextDocId("CMP", rows.map((r) => r.id));
  await db.insert(schema.campaigns).values({
    id, companyId: 1, name, campaignType,
    channel: channels.map((c) => c.channel).join(", "),
    budget: channels.reduce((sum, c) => sum + c.budget, 0),
    targetOmzet: Math.max(0, num(formData.get("targetOmzet"))),
    startDate: str(formData.get("startDate")),
    endDate: str(formData.get("endDate")),
    status: "Aktif",
  });
  for (const c of channels) await db.insert(schema.campaignChannels).values({ companyId: 1, campaignId: id, ...c, spent: 0, active: true });
  await audit(`Campaign ${id} dibuat`, `${name} — ${campaignType}${channels.length ? `, rencana channel: ${channels.map((c) => c.channel).join(", ")}` : ", tanpa perencanaan channel"}`, "Marketing", id, "", name);
  reval("/marketing/campaigns", "/marketing/leads");
  return true;
}

export async function updateCampaignChannel(formData: FormData): Promise<void> {
  if (!db) return;
  const campaignId = str(formData.get("campaignId"));
  const channel = str(formData.get("channel"));
  if (!campaignId || !CHANNELS.includes(channel)) return;
  // Perencanaan saja: anggaran rencana + target lead rencana.
  // Biaya nyata satu pintu di Aktivitas Marketing; biaya manual lama
  // (spent) dipertahankan apa adanya, tidak ditimpa dari form ini.
  const values = {
    activity: str(formData.get("activity")),
    budget: Math.max(0, num(formData.get("budget"))),
    targetLead: Math.max(0, num(formData.get("targetLead"))),
    // Checkbox "Channel aktif" value="1": tidak tercentang = tidak terkirim
    // sama sekali, jadi aktif hanya bila nilainya persis "1" (audit isian
    // mati 2026-12-31: sebelumnya !== "0" membuat channel tidak bisa mati).
    active: str(formData.get("active")) === "1",
  };
  const rows = await db.select().from(schema.campaignChannels);
  const existing = rows.find((r) => r.campaignId === campaignId && r.channel === channel);
  if (existing) {
    await db.update(schema.campaignChannels).set(values).where(eq(schema.campaignChannels.id, existing.id));
    await audit(`Perencanaan channel campaign ${campaignId}/${channel} diubah`, `Anggaran rencana ${values.budget}, target lead rencana ${values.targetLead}`, "Marketing", campaignId,
      `anggaran ${existing.budget}, target ${existing.targetLead}`,
      `anggaran ${values.budget}, target ${values.targetLead}`);
  } else {
    await db.insert(schema.campaignChannels).values({ companyId: 1, campaignId, channel, ...values, spent: 0 });
    await audit(`Channel ${channel} ditambah ke perencanaan campaign ${campaignId}`, `Anggaran rencana ${values.budget}, target lead rencana ${values.targetLead}`, "Marketing", campaignId);
  }
  const all = await db.select().from(schema.campaignChannels);
  const total = all.filter((r) => r.campaignId === campaignId && r.active).reduce((sum, r) => sum + r.budget, 0);
  await db.update(schema.campaigns).set({ budget: total }).where(eq(schema.campaigns.id, campaignId));
  reval("/marketing/campaigns");
}

// ── Aktivitas marketing multi-channel ───────────────────────────────────
export async function createMarketingActivity(formData: FormData): Promise<boolean> {
  if (!db) return false;
  const name = str(formData.get("name"));
  const category = str(formData.get("category"));
  if (!name || !(ACTIVITY_CATEGORIES as readonly string[]).includes(category)) return false;
  const campaignId = str(formData.get("campaignId")) || null;
  if (campaignId) {
    const [c] = await db.select().from(schema.campaigns).where(eq(schema.campaigns.id, campaignId));
    if (!c || /dihentikan|selesai|nonaktif/i.test(c.status ?? "")) return false;
  }
  // Bentuk baru: channel tombol centang banyak; tiap channel jenis
  // multi-centang + biaya sendiri. Bentuk lama satu channel tetap
  // diterima (skrip/data lama).
  type ChannelInput = { channel: string; types: string[]; cost: number };
  let channelInputs: ChannelInput[] = CHANNELS
    .filter((channel) => str(formData.get(`use_${channel}`)) === "1")
    .map((channel) => ({
      channel,
      types: formData.getAll(`type_${channel}`).map((v) => str(v)).filter(Boolean),
      cost: Math.max(0, num(formData.get(`cost_${channel}`))),
    }));
  if (channelInputs.length === 0) {
    const channel = str(formData.get("channel"));
    const activityType = str(formData.get("activityType"));
    if (!CHANNELS.includes(channel)) return false;
    channelInputs = [{ channel, types: activityType ? [activityType] : [], cost: Math.max(0, num(formData.get("cost"))) }];
  }
  // Jenis wajib minimal satu per channel dan harus milik channel itu
  // di master jenis aktivitas (yang aktif).
  const masterTypes = await db.select().from(schema.activityTypes);
  for (const input of channelInputs) {
    if (input.types.length === 0) return false;
    const allowed = new Set(masterTypes.filter((t) => t.channel === input.channel && t.active).map((t) => t.name));
    if (allowed.size > 0 && input.types.some((t) => !allowed.has(t))) return false;
  }
  const rows = await db.select({ id: schema.marketingActivities.id }).from(schema.marketingActivities);
  const id = await nextDocId("AKT", rows.map((r) => r.id));
  const cost = channelInputs.reduce((sum, c) => sum + c.cost, 0);
  // Link + screenshot konten opsional (pilot 2026-12-31), satu sumber
  // melekat aktivitas. Gambar sudah dikompres browser; server
  // memeriksa ulang bentuk + ukurannya.
  const contentUrl = normalizeContentUrl(str(formData.get("contentUrl")));
  const screenshotData = str(formData.get("screenshotData"));
  const screenshotThumb = str(formData.get("screenshotThumb"));
  if (contentUrl === null || !validScreenshotPair(screenshotData, screenshotThumb)) return false;
  await db.insert(schema.marketingActivities).values({
    id, companyId: 1, name, category, campaignId,
    channel: channelInputs.map((c) => c.channel).join(", "),
    activityType: channelInputs.flatMap((c) => c.types).join(", "),
    cost, notes: str(formData.get("notes")),
    contentUrl, screenshotThumb, screenshotData,
  });
  for (const input of channelInputs) {
    await db.insert(schema.marketingActivityChannels).values({
      companyId: 1, activityId: id, channel: input.channel,
      activityTypes: input.types.join(", "), cost: input.cost,
    });
  }
  await audit(`Aktivitas marketing ${id} dicatat`,
    `${name} — ${category}, ${channelInputs.map((c) => `${c.channel} (${c.types.join("+")})`).join("; ")}, biaya ${cost} (${cost === 0 ? "organik" : "berbayar"})${campaignId ? `, campaign ${campaignId}` : ""}`,
    "Marketing", campaignId ?? id);
  reval("/marketing/campaigns", "/marketing/leads");
  return true;
}

/** Simpan/update metrik awareness mandiri per (aktivitas, channel, sub-kegiatan) + catat history log. */
export async function saveActivityAwareness(formData: FormData): Promise<boolean> {
  if (!db) return false;
  await ensureAwarenessSchema();
  const activityId = str(formData.get("activityId"));
  const channel = str(formData.get("channel"));
  const subActivity = str(formData.get("subActivity"));
  if (!activityId || !channel) return false;
  const views = Math.max(0, num(formData.get("views")));
  const reach = Math.max(0, num(formData.get("reach")));
  const interactions = Math.max(0, num(formData.get("interactions")));
  const clicks = Math.max(0, num(formData.get("clicks")));
  const cost = Math.max(0, num(formData.get("cost")));
  const updatedDate = str(formData.get("updatedDate")) || todayStr();
  const notes = str(formData.get("notes"));

  const existing = await db
    .select({ id: schema.marketingActivityAwareness.id })
    .from(schema.marketingActivityAwareness)
    .where(
      and(
        eq(schema.marketingActivityAwareness.companyId, 1),
        eq(schema.marketingActivityAwareness.activityId, activityId),
        eq(schema.marketingActivityAwareness.channel, channel),
        eq(schema.marketingActivityAwareness.subActivity, subActivity),
      ),
    );

  if (existing.length > 0) {
    await db
      .update(schema.marketingActivityAwareness)
      .set({ views, reach, interactions, clicks, cost, updatedDate, notes, updatedAt: new Date() })
      .where(eq(schema.marketingActivityAwareness.id, existing[0].id));
  } else {
    await db.insert(schema.marketingActivityAwareness).values({
      companyId: 1,
      activityId,
      channel,
      subActivity,
      views,
      reach,
      interactions,
      clicks,
      cost,
      updatedDate,
      notes,
    });
  }

  await db.insert(schema.marketingActivityAwarenessLogs).values({
    companyId: 1,
    activityId,
    channel,
    subActivity,
    views,
    reach,
    interactions,
    clicks,
    cost,
    recordedDate: updatedDate,
    notes,
  });

  await audit(
    `Awareness ${activityId} (${channel}${subActivity ? ` - ${subActivity}` : ""}) diperbarui`,
    `Views ${views}, jangkauan ${reach}, interaksi ${interactions}, klik ${clicks}, biaya ${cost}${notes ? `, catatan: ${notes}` : ""}`,
    "Marketing",
    activityId,
  );
  reval("/marketing/campaigns");
  return true;
}

/** Edit aktivitas marketing: nama, kategori, catatan, serta daftar sub-kegiatan & biaya per channel. */
export async function updateMarketingActivity(formData: FormData): Promise<boolean> {
  if (!db) return false;
  const activityId = str(formData.get("activityId"));
  const name = str(formData.get("name"));
  const category = str(formData.get("category"));
  const notes = str(formData.get("notes"));
  if (!activityId || !name || !(ACTIVITY_CATEGORIES as readonly string[]).includes(category)) return false;

  const [existing] = await db
    .select()
    .from(schema.marketingActivities)
    .where(eq(schema.marketingActivities.id, activityId));
  if (!existing) return false;

  const channelInputs = CHANNELS
    .filter((channel) => str(formData.get(`use_${channel}`)) === "1")
    .map((channel) => ({
      channel,
      types: formData.getAll(`type_${channel}`).map((v) => str(v)).filter(Boolean),
      cost: Math.max(0, num(formData.get(`cost_${channel}`))),
    }));
  if (channelInputs.length === 0) return false;
  if (channelInputs.some((c) => c.types.length === 0)) return false;

  const totalCost = channelInputs.reduce((sum, c) => sum + c.cost, 0);
  // Link + screenshot konten (pilot 2026-12-31): link mengikuti isian
  // form; screenshot hanya berubah bila unggah baru atau dihapus,
  // selain itu yang lama dipertahankan.
  const contentUrl = normalizeContentUrl(str(formData.get("contentUrl")));
  const screenshotData = str(formData.get("screenshotData"));
  const screenshotThumb = str(formData.get("screenshotThumb"));
  if (contentUrl === null || !validScreenshotPair(screenshotData, screenshotThumb)) return false;
  const screenshotPatch = str(formData.get("screenshotRemove")) === "1"
    ? { screenshotThumb: "", screenshotData: "" }
    : screenshotData
      ? { screenshotThumb, screenshotData }
      : {};
  await db
    .update(schema.marketingActivities)
    .set({
      name,
      category,
      notes,
      channel: channelInputs.map((c) => c.channel).join(", "),
      activityType: channelInputs.flatMap((c) => c.types).join(", "),
      cost: totalCost,
      contentUrl,
      ...screenshotPatch,
    })
    .where(eq(schema.marketingActivities.id, activityId));

  await db
    .delete(schema.marketingActivityChannels)
    .where(eq(schema.marketingActivityChannels.activityId, activityId));

  for (const input of channelInputs) {
    await db.insert(schema.marketingActivityChannels).values({
      companyId: 1,
      activityId,
      channel: input.channel,
      activityTypes: input.types.join(", "),
      cost: input.cost,
    });
  }

  await audit(
    `Aktivitas marketing ${activityId} diubah`,
    `${name} — ${category}, ${channelInputs.map((c) => `${c.channel} (${c.types.join("+")})`).join("; ")}, biaya ${totalCost}`,
    "Marketing",
    existing.campaignId ?? activityId,
  );
  reval("/marketing/campaigns", "/marketing/leads");
  return true;
}

export async function saveActivityType(formData: FormData): Promise<void> {
  if (!db) return;
  const channel = str(formData.get("channel"));
  const name = str(formData.get("name"));
  const id = num(formData.get("id"));
  const action = str(formData.get("action"));
  if (action === "hapus" && id) {
    await db.update(schema.activityTypes).set({ active: false }).where(eq(schema.activityTypes.id, id));
    await audit(`Jenis aktivitas ${id} dinonaktifkan`, name, "Marketing", String(id));
  } else if (id && name) {
    await db.update(schema.activityTypes).set({ name, active: true }).where(eq(schema.activityTypes.id, id));
    await audit(`Jenis aktivitas ${id} diubah`, `${channel}: ${name}`, "Marketing", String(id));
  } else if (channel && name) {
    await db.insert(schema.activityTypes).values({ companyId: 1, channel, name, active: true }).onConflictDoNothing();
    await audit("Jenis aktivitas ditambah", `${channel}: ${name}`, "Marketing");
  }
  reval("/marketing/campaigns", "/pengaturan/master-aktivitas");
}

export async function saveMarketingLeadTarget(formData: FormData): Promise<void> {
  if (!db) return;
  const period = str(formData.get("period"));
  if (!/^\d{4}-\d{2}$/.test(period)) return;
  const targetNew = Math.max(0, num(formData.get("targetNew")));
  const targetExisting = Math.max(0, num(formData.get("targetExisting")));
  const rows = await db.select().from(schema.marketingLeadTargets);
  const existing = rows.find((r) => r.period === period);
  if (existing) await db.update(schema.marketingLeadTargets).set({ targetNew, targetExisting }).where(eq(schema.marketingLeadTargets.id, existing.id));
  else await db.insert(schema.marketingLeadTargets).values({ companyId: 1, period, targetNew, targetExisting });
  await audit(`Target lead Marketing ${period} disimpan`, `New ${targetNew}, Eksisting ${targetExisting}`, "Marketing", period);
  reval("/marketing/campaigns", "/marketing");
}

// ── Lead: verifikasi, follow-up ─────────────────────────────────────────
export async function verifyLead(formData: FormData): Promise<void> {
  if (!db) return;
  const leadId = str(formData.get("leadId"));
  const mode = str(formData.get("mode")); // new | customer
  const customerId = str(formData.get("customerId"));
  const [lead] = await db.select().from(schema.leads).where(eq(schema.leads.id, leadId));
  if (!lead) return;
  if (mode === "customer" && customerId && customerId !== "CUST-RETAIL") {
    const [cust] = await db.select().from(schema.customers).where(eq(schema.customers.id, customerId));
    if (!cust) return;
    await db.update(schema.leads).set({ customerId, category: "eksisting", verificationStatus: "terverifikasi" }).where(eq(schema.leads.id, leadId));
    await audit(`Lead ${leadId} diverifikasi`, `Dicocokkan ke customer lama ${cust.name} (${customerId}) — Lead Eksisting`, "Marketing", leadId, "perlu verifikasi", "Lead Eksisting");
  } else {
    await db.update(schema.leads).set({ category: "new", verificationStatus: "terverifikasi" }).where(eq(schema.leads.id, leadId));
    await audit(`Lead ${leadId} diverifikasi`, "Identitas baru — Lead New", "Marketing", leadId, "perlu verifikasi", "Lead New");
  }
  reval("/marketing/leads", "/sales/pipeline", "/marketing/campaigns");
}

export async function updateLeadFollowUp(formData: FormData): Promise<void> {
  if (!db) return;
  const leadId = str(formData.get("leadId"));
  const followUpDate = str(formData.get("followUpDate"));
  const lostReason = str(formData.get("lostReason"));
  const [lead] = await db.select().from(schema.leads).where(eq(schema.leads.id, leadId));
  if (!lead) return;
  await db.update(schema.leads).set({ followUpDate, lostReason }).where(eq(schema.leads.id, leadId));
  await audit(`Follow-up lead ${leadId} diperbarui`, `Jadwal ${followUpDate || "-"}${lostReason ? `, alasan kalah: ${lostReason}` : ""}`, "Sales", leadId, lead.followUpDate ?? "", followUpDate);
  reval("/sales/pipeline", "/marketing/leads");
}

// ── Asset & Maintenance ─────────────────────────────────────────────────
export async function createAsset(formData: FormData): Promise<void> {
  if (!db) return;
  const name = str(formData.get("name"));
  if (!name) return;
  const cost = Math.max(0, num(formData.get("cost")));
  const purchaseOrderId = str(formData.get("purchaseOrderId"));
  let supplierId = str(formData.get("supplierId"));
  if (purchaseOrderId) {
    const [po] = await db.select().from(schema.purchaseOrders).where(eq(schema.purchaseOrders.id, purchaseOrderId));
    if (po) supplierId = po.supplierId;
  }
  const rows = await db.select().from(schema.fixedAssets);
  const code = str(formData.get("code")) || `AST-${String(rows.length + 1).padStart(3, "0")}`;
  await db.insert(schema.fixedAssets).values({
    companyId: 1, name, code, purchaseOrderId, supplierId,
    purchaseDate: str(formData.get("purchaseDate")) || todayStr(),
    cost, usefulLifeMonths: Math.max(1, num(formData.get("usefulLifeMonths")) || 60),
    bookValue: cost, status: "aktif", location: str(formData.get("location")),
    custodianEmployeeId: str(formData.get("custodianEmployeeId")) || null,
  });
  await audit(`Aset ${code} dicatat`, `${name} — perolehan ${cost.toLocaleString("id-ID")}${purchaseOrderId ? ` dari ${purchaseOrderId}` : ""}`, "Asset & Maintenance", code);
  reval("/aset", "/finansial/assets");
}

export async function createAssetMaintenance(formData: FormData): Promise<{ ok: boolean; message: string }> {
  if (!db) return { ok: false, message: "Database tidak tersedia." };
  const assetId = num(formData.get("assetId"));
  const [asset] = await db.select().from(schema.fixedAssets).where(eq(schema.fixedAssets.id, assetId));
  if (!asset) return { ok: false, message: "Aset tidak ditemukan." };
  const date = str(formData.get("date")) || todayStr();
  const partProductId = str(formData.get("partProductId"));
  const partQty = Math.max(0, num(formData.get("partQty")));
  let partCost = 0;
  if (partProductId && partQty > 0) {
    const [part] = await db.select().from(schema.products).where(eq(schema.products.id, partProductId));
    if (!part) return { ok: false, message: "Sparepart tidak ditemukan." };
    // Sparepart keluar memakai harga rata-rata terbaru; jurnal kredit
    // Persediaan memakai nilai snapshot mutasi yang sama.
    const issued = await adjustStock(partProductId, -partQty, "maintenance", asset.code || String(assetId), `Sparepart perawatan ${asset.name}`);
    if (!issued.ok) return { ok: false, message: issued.error ?? "Stok sparepart tidak cukup." };
    partCost = issued.totalCost ?? 0;
  }
  const serviceCost = Math.max(0, num(formData.get("cost")));
  const totalCost = serviceCost + partCost;
  const rows = await db.select({ id: schema.assetMaintenance.id }).from(schema.assetMaintenance);
  const id = await nextDocId("MNT", rows.map((r) => r.id));
  let journalId = "";
  if (totalCost > 0) {
    journalId = await nextJournalId();
    const lines: { accountCode: string; debit?: number; kredit?: number }[] = [{ accountCode: "6701", debit: totalCost }];
    if (serviceCost > 0) lines.push({ accountCode: "1101", kredit: serviceCost });
    if (partCost > 0) lines.push({ accountCode: "1301", kredit: partCost });
    const posted = await postJournal({ id: journalId, date, sourceType: "maintenance", sourceId: id, description: `Perawatan aset ${asset.name}`, lines });
    if (!posted.ok) return { ok: false, message: posted.error ?? "Jurnal perawatan gagal." };
  }
  await db.insert(schema.assetMaintenance).values({
    id, companyId: 1, assetId, date,
    technicianEmployeeId: str(formData.get("technicianEmployeeId")) || null,
    description: str(formData.get("description")), cost: totalCost, status: "selesai", journalEntryId: journalId,
  });
  if (partProductId && partQty > 0) {
    await db.insert(schema.assetMaintenanceParts).values({ maintenanceId: id, productId: partProductId, qty: partQty, cost: partCost });
  }
  await audit(`Perawatan aset ${id} dicatat`, `${asset.name} — biaya ${totalCost.toLocaleString("id-ID")}`, "Asset & Maintenance", id);
  reval("/aset", "/produksi/stock", "/finansial/journals");
  return { ok: true, message: `Perawatan ${id} tercatat${journalId ? ` dan terjurnal ${journalId}` : ""}.` };
}

export async function runDepreciation(formData: FormData): Promise<{ ok: boolean; message: string }> {
  if (!db) return { ok: false, message: "Database tidak tersedia." };
  const period = str(formData.get("period")) || todayStr().slice(0, 7);
  if (!/^\d{4}-\d{2}$/.test(period)) return { ok: false, message: "Periode tidak valid." };
  const assets = await db.select().from(schema.fixedAssets);
  let total = 0;
  const updated: typeof assets = [];
  for (const a of assets) {
    if ((a.status ?? "aktif") !== "aktif" || a.lastDepreciationPeriod === period || a.bookValue <= 0) continue;
    const monthly = Math.min(a.bookValue, Math.round(a.cost / Math.max(1, a.usefulLifeMonths)));
    if (monthly <= 0) continue;
    total += monthly;
    updated.push({ ...a, bookValue: a.bookValue - monthly, accumulatedDepreciation: (a.accumulatedDepreciation ?? 0) + monthly, lastDepreciationPeriod: period });
  }
  if (total <= 0) return { ok: false, message: `Tidak ada aset yang perlu didepresiasi untuk ${period} (sudah dijalankan atau nilai buku habis).` };
  const journalId = await nextJournalId();
  const posted = await postJournal({
    id: journalId, date: `${period}-28`, sourceType: "depresiasi", sourceId: period,
    description: `Depresiasi aset ${period}`,
    lines: [{ accountCode: "6601", debit: total }, { accountCode: "1502", kredit: total }],
  });
  if (!posted.ok) return { ok: false, message: posted.error ?? "Jurnal depresiasi gagal." };
  for (const a of updated) {
    await db.update(schema.fixedAssets).set({ bookValue: a.bookValue, accumulatedDepreciation: a.accumulatedDepreciation, lastDepreciationPeriod: period }).where(eq(schema.fixedAssets.id, a.id));
  }
  await audit(`Depresiasi ${period} dijalankan`, `${updated.length} aset — ${total.toLocaleString("id-ID")}, jurnal ${journalId}`, "Asset & Maintenance", period);
  reval("/aset", "/finansial/assets", "/finansial/journals", "/finansial/reports");
  return { ok: true, message: `Depresiasi ${period}: ${updated.length} aset, ${total.toLocaleString("id-ID")}, jurnal ${journalId}.` };
}

// ── Project Management ──────────────────────────────────────────────────
export async function createProject(formData: FormData): Promise<void> {
  if (!db) return;
  const name = str(formData.get("name"));
  if (!name) return;
  const rows = await db.select({ id: schema.projects.id }).from(schema.projects);
  const id = await nextDocId("PRJ", rows.map((r) => r.id));
  await db.insert(schema.projects).values({
    id, companyId: 1, name,
    customerId: str(formData.get("customerId")) || null,
    managerEmployeeId: str(formData.get("managerEmployeeId")) || null,
    status: "berjalan", budget: Math.max(0, num(formData.get("budget"))),
    startDate: str(formData.get("startDate")), endDate: str(formData.get("endDate")),
    notes: str(formData.get("notes")),
  });
  await audit(`Proyek ${id} dibuat`, name, "Project Management", id);
  reval("/project");
}

export async function createProjectTask(formData: FormData): Promise<void> {
  if (!db) return;
  const projectId = str(formData.get("projectId"));
  const title = str(formData.get("title"));
  if (!projectId || !title) return;
  await db.insert(schema.projectTasks).values({
    companyId: 1, projectId, title,
    assigneeEmployeeId: str(formData.get("assigneeEmployeeId")) || null,
    status: "belum", dueDate: str(formData.get("dueDate")), progress: 0,
  });
  await audit(`Tugas proyek ${projectId} ditambah`, title, "Project Management", projectId);
  reval("/project");
}

export async function updateProjectTask(formData: FormData): Promise<void> {
  if (!db) return;
  const id = num(formData.get("id"));
  const status = str(formData.get("status"));
  const progress = Math.min(100, Math.max(0, num(formData.get("progress"))));
  if (!id || !["belum", "berjalan", "selesai"].includes(status)) return;
  await db.update(schema.projectTasks).set({ status, progress: status === "selesai" ? 100 : progress }).where(eq(schema.projectTasks.id, id));
  await audit(`Tugas proyek ${id} diperbarui`, `${status} ${progress}%`, "Project Management", String(id));
  reval("/project");
}

// ── Modul & Paket ───────────────────────────────────────────────────────
export async function saveModulePackage(formData: FormData): Promise<void> {
  if (!db) return;
  const user = await getSessionUser();
  if (user && user.role !== "Owner" && user.role !== "Direktur") return;
  const pkg = str(formData.get("package")) || "custom";
  let keys: Set<string>;
  if (pkg === "custom") {
    keys = withDependencies(HANDBOOK_MODULES.filter((m) => str(formData.get(`mod_${m.key}`)) === "1").map((m) => m.key));
  } else {
    keys = withDependencies(packageKeys(pkg));
  }
  for (const m of HANDBOOK_MODULES) {
    const active = keys.has(m.key);
    const rows = await db.select().from(schema.moduleActivations);
    const existing = rows.find((r) => r.moduleKey === m.key);
    if (existing) await db.update(schema.moduleActivations).set({ active }).where(eq(schema.moduleActivations.id, existing.id));
    else await db.insert(schema.moduleActivations).values({ companyId: 1, moduleKey: m.key, active });
  }
  // Pilihan paketnya sendiri ikut disimpan supaya radio di halaman
  // Modul & Paket menampilkan paket terakhir yang dipilih, bukan selalu
  // Custom (audit isian mati 2026-12-31).
  await setSetting("module_package", pkg);
  await audit(`Paket modul diubah: ${pkg}`, `Modul aktif: ${[...keys].join(", ")}`, "Pengaturan", pkg);
  reval("/pengaturan/modul-paket", "/", "/marketing", "/sales");
}

export async function setCampaignStatus(formData: FormData): Promise<void> {
  if (!db) return;
  const campaignId = str(formData.get("campaignId"));
  const status = str(formData.get("status")) === "Dihentikan" ? "Dihentikan" : "Aktif";
  const [campaign] = await db.select().from(schema.campaigns).where(eq(schema.campaigns.id, campaignId));
  if (!campaign) return;
  await db.update(schema.campaigns).set({ status }).where(eq(schema.campaigns.id, campaignId));
  await audit(
    status === "Dihentikan" ? `Campaign ${campaignId} dihentikan` : `Campaign ${campaignId} diaktifkan lagi`,
    campaign.name, "Marketing", campaignId, campaign.status, status,
  );
  reval("/marketing/campaigns", "/marketing/leads");
}
