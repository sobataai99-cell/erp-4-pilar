"use server";

import { writeAudit } from "@/lib/audit";
import { revalidatePath as revalidatePathRaw } from "next/cache";

function revalidatePath(path: string, type?: "page" | "layout"): void {
  try { revalidatePathRaw(path, type); } catch { /* di luar konteks request (skrip uji) */ }
}
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { postJournal, nextJournalId, nextDocId, adjustStock } from "@/lib/journal";
import { ROLE_COOKIE } from "@/lib/rbac";
import { currentActor } from "@/lib/auth";
import { getSetting, isPkp } from "@/lib/settings";
import { getPrice, findMemberByCustomer, redeemPoints, pointsFor, awardPoints, refreshMemberAfterSale, type MemberTier } from "@/lib/pricing";
import { convertLeadToCustomer as convertLeadToCustomerLib, ensureCustomerForLead, attachLeadToExistingCustomer as attachLeadLib, normalizePhone, updateLeadContact as updateLeadContactLib } from "@/lib/leads";
import { parseSalesSelection, hasSalesAssignment, salesAssignmentLabel } from "@/lib/sales";
import { updateCustomer as updateCustomerLib } from "@/lib/customers";
import { calcPpn, issueTaxInvoice } from "@/lib/tax";
import { requestApproval, hasApproved } from "@/lib/approvals";
import { COA_GROUPS } from "@/lib/coa";
import { CAMPAIGN_TYPES, CHANNELS, LEAD_SOURCES, LEAD_STAGES, OPPORTUNITY_SOURCES, OPPORTUNITY_TYPES, stageLabel } from "@/lib/catalog";
import { todayStr } from "@/lib/data";
import { lockedPeriodError } from "@/lib/periods";
import { avgToDb, effectiveAvg } from "@/lib/average-cost";


function num(v: FormDataEntryValue | null, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function str(v: FormDataEntryValue | null): string {
  return typeof v === "string" ? v.trim() : "";
}

async function logAudit(actor: string, action: string, note: string, extra?: { menu?: string; entity?: string; beforeValue?: string; afterValue?: string }) {
  await writeAudit({ actor, action, note, ...extra });
}

async function cashAccountId(name: string): Promise<number | null> {
  if (!db) return null;
  const rows = await db.select().from(schema.cashAccounts);
  return rows.find((a) => a.name === name)?.id ?? null;
}

async function bumpCashBalance(accountId: number, delta: number) {
  if (!db) return;
  const rows = await db.select().from(schema.cashAccounts);
  const acc = rows.find((a) => a.id === accountId);
  if (acc) {
    await db.update(schema.cashAccounts).set({ balance: acc.balance + delta }).where(eq(schema.cashAccounts.id, accountId));
  }
}

async function validReferrerId(value: string, selfId?: string): Promise<string | null | undefined> {
  if (!value) return null;
  if (!db || value === selfId || value === "CUST-RETAIL") return undefined;
  const [row] = await db.select().from(schema.customers).where(eq(schema.customers.id, value));
  return row ? row.id : undefined;
}

// ── Role aktif ──────────────────────────────────────────────────────────

export async function setActiveRole(roleName: string): Promise<void> {
  const c = await cookies();
  c.set(ROLE_COOKIE, roleName, { path: "/", maxAge: 60 * 60 * 24 * 365 });
  revalidatePath("/", "layout");
  return;
}

// ── Marketing ─────────────────────────────────────────────────────────

export async function createLead(formData: FormData): Promise<boolean> {
  if (!db) return false;
  const name = str(formData.get("name"));
  const phone = str(formData.get("phone"));
  const contactHandle = str(formData.get("contactHandle")).replace(/^@+/, "").trim();
  const source = str(formData.get("source"));
  if (!name || !source || !LEAD_SOURCES.includes(source)) return false;
  if (!phone && !contactHandle) return false;
  const sales = await parseSalesSelection(str(formData.get("salesEmployeeId")));
  if (!sales.ok) return false;
  const touchTypeInput = str(formData.get("touchType")) === "personal" ? "personal" : "non_personal";
  // Asal-usul lead wajib jelas lewat SATU pilihan (keputusan Amir
  // 2026-12-18): aktivitas Marketing yang lagi live (campaign terbaca
  // dari aktivitasnya, masuk rapot) ATAU pilihan eksplisit
  // "__bukan__" = Bukan aktivitas Marketing — datang sendiri/referral
  // (tidak masuk rapot/KPI Marketing, lahir Prospek di Sales).
  // Bentuk lama campaign+aktivitas tetap diterima untuk data/skrip lama.
  const originRaw = str(formData.get("origin"));
  const campaignRaw = str(formData.get("campaignId"));
  const activityIdRaw = originRaw && originRaw !== "__bukan__" ? originRaw : str(formData.get("activityId"));
  const activitySubType = activityIdRaw ? str(formData.get("activitySubType")) : "";
  const bukanAktivitas = originRaw === "__bukan__";
  if (touchTypeInput !== "personal" && !originRaw && !activityIdRaw) return false;
  if (touchTypeInput === "personal" && (originRaw || activityIdRaw)) return false;
  let campaignId: string | null = null;
  let activityId: string | null = null;
  if (activityIdRaw) {
    const [act] = await db.select().from(schema.marketingActivities).where(eq(schema.marketingActivities.id, activityIdRaw));
    if (!act) return false;
    campaignId = act.campaignId ?? null;
    if (campaignId) {
      const [cmp] = await db.select().from(schema.campaigns).where(eq(schema.campaigns.id, campaignId));
      if (!cmp || /dihentikan|selesai|nonaktif/i.test(cmp.status ?? "")) return false;
    }
    // Bentuk lama: campaign terpilih harus sama dengan campaign aktivitas.
    if (campaignRaw && campaignRaw !== "__tanpa__" && campaignRaw !== campaignId) return false;
    if (campaignRaw === "__tanpa__" && campaignId) return false;
    activityId = act.id;
  }
  const referredByCustomerId = await validReferrerId(str(formData.get("referredByCustomerId")));
  if (referredByCustomerId === undefined) return false;
  const productIdRaw = str(formData.get("productId"));
  let productId: string | null = null;
  if (productIdRaw) {
    const [prod] = await db.select().from(schema.products).where(eq(schema.products.id, productIdRaw));
    if (!prod) return false;
    productId = prod.id;
  }
  let notes = str(formData.get("notes"));
  const needKey = (productId ?? notes.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()).slice(0, 120);
  const customers = await db.select().from(schema.customers);
  const phoneNorm = normalizePhone(phone);
  const byPhone = phoneNorm ? customers.find((c) => c.phone && normalizePhone(c.phone) === phoneNorm) : undefined;
  const byHandle = contactHandle ? customers.find((c) => c.contactHandle && c.contactHandle.replace(/^@+/, "").toLowerCase() === contactHandle.toLowerCase()) : undefined;
  const chosenCustomerId = str(formData.get("customerId"));
  const chosenCustomer = chosenCustomerId ? customers.find((c) => c.id === chosenCustomerId && c.id !== "CUST-RETAIL") : undefined;
  // Status identitas terbaca otomatis dari nomor WA/username:
  // cocok + nama mirip = Lead Eksisting menempel ID; kontak terdaftar
  // tetapi nama beda = Lead New berpenanda kontak bersama; nama mirip
  // customer lama tetapi kontak tidak cocok = Perlu Verifikasi.
  const contactCustomer = byPhone ?? byHandle;
  const nameTokens = (v: string) => v.toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((t) => t.length > 2);
  const namesSimilar = (a: string, b: string) => {
    const tb = new Set(nameTokens(b));
    return nameTokens(a).some((t) => tb.has(t));
  };
  const sharedContact = !chosenCustomer && contactCustomer && !namesSimilar(name, contactCustomer.name) ? contactCustomer : undefined;
  if (sharedContact) {
    notes = `[Kontak bersama: nomor/akun terdaftar atas nama ${sharedContact.name} (${sharedContact.id})] ${notes}`.trim();
  }
  const existingCustomer = chosenCustomer ?? (contactCustomer && !sharedContact ? contactCustomer : undefined);
  const categoryInput = str(formData.get("category"));
  const category = existingCustomer ? "eksisting" : sharedContact ? "new" : categoryInput === "eksisting" && chosenCustomer ? "eksisting" : "new";
  const nameSimilarCustomer = !existingCustomer && !sharedContact
    ? customers.find((c) => c.id !== "CUST-RETAIL" && namesSimilar(name, c.name))
    : undefined;
  const verificationStatus =
    str(formData.get("verificationStatus")) === "perlu_verifikasi" ||
    (category === "eksisting" && !existingCustomer) ||
    Boolean(nameSimilarCustomer)
      ? "perlu_verifikasi"
      : "terverifikasi";
  const touchType = touchTypeInput;
  let opportunitySource = str(formData.get("opportunitySource"));
  if (touchType !== "personal") {
    // Aktivitas marketing = Program Marketing; pilihan bukan aktivitas
    // = Customer Datang Sendiri (jenis Referral bila ada pereferensi).
    opportunitySource = activityId ? "program_marketing" : "datang_sendiri";
  } else if (!(OPPORTUNITY_SOURCES as readonly { id: string }[]).some((o) => o.id === opportunitySource)) {
    opportunitySource = "aktivitas_sales";
  }
  // Peluang personal Sales tidak menempel ke campaign.
  const effectiveCampaignId = opportunitySource === "aktivitas_sales" && touchType === "personal" ? null : campaignId;
  let opportunityType = str(formData.get("opportunityType"));
  if (touchType !== "personal" || !(OPPORTUNITY_TYPES as readonly { id: string }[]).some((o) => o.id === opportunityType)) {
    opportunityType = referredByCustomerId ? "referral" : category === "eksisting" ? "beli_lagi" : "order_baru";
  }
  // Satu peluang aktif per orang per kebutuhan: sentuhan berikutnya tercatat
  // sebagai sentuhan tambahan, tidak menambah lead/target/KPI/pipeline.
  const allLeads = await db.select().from(schema.leads);
  const samePerson = (l: (typeof allLeads)[number]) =>
    (existingCustomer && l.customerId === existingCustomer.id) ||
    (phoneNorm && l.phone && normalizePhone(l.phone) === phoneNorm) ||
    (contactHandle && l.contactHandle.replace(/^@+/, "").toLowerCase() === contactHandle.toLowerCase());
  const activeDuplicate = needKey
    ? allLeads.find((l) => samePerson(l) && (l.needKey ?? "") === needKey && !["menang", "kalah"].includes(l.stage))
    : undefined;
  if (activeDuplicate) {
    await db.insert(schema.leadTouches).values({
      companyId: 1, leadId: activeDuplicate.id, channel: source,
      campaignId: effectiveCampaignId, activityId, activitySubType, note: notes,
    });
    await logAudit(await currentActor(), `Sentuhan tambahan lead ${activeDuplicate.id}`,
      `${name} — ${source}, kebutuhan sama; tidak menambah target/KPI/pipeline.`,
      { menu: "Marketing", entity: activeDuplicate.id });
    revalidatePath("/marketing/leads");
    revalidatePath("/sales/pipeline");
    revalidatePath("/marketing/campaigns");
    return true;
  }
  const rows = await db.select({ id: schema.leads.id }).from(schema.leads);
  const id = await nextDocId("LD", rows.map((r) => r.id));
  await db.insert(schema.leads).values({
    id, companyId: 1, name, source, phone, contactHandle,
    email: str(formData.get("email")), address: str(formData.get("address")), notes,
    stage: touchType === "personal" || bukanAktivitas ? "kualifikasi" : "baru",
    value: num(formData.get("value")),
    campaignId: effectiveCampaignId,
    customerId: existingCustomer ? existingCustomer.id : null,
    salesEmployeeId: sales.assignment.salesEmployeeId,
    salesNoSales: sales.assignment.salesNoSales,
    referredByCustomerId,
    category, opportunitySource, opportunityType, activityId, activitySubType, productId, needKey,
    verificationStatus, touchType,
    followUpDate: str(formData.get("followUpDate")),
  });
  await db.insert(schema.leadTouches).values({
    companyId: 1, leadId: id, channel: source, campaignId: effectiveCampaignId, activityId, activitySubType, note: "Sentuhan pertama",
  });
  await logAudit(await currentActor(), `Lead ${id} dibuat`,
    `${name} — ${category === "eksisting" ? "Lead Eksisting" : "Lead New"}, ${source}, sumber peluang ${opportunitySource}, sales: ${salesAssignmentLabel(sales.assignment, sales.employeeName)}${verificationStatus === "perlu_verifikasi" ? ", PERLU VERIFIKASI" : ""}.`,
    { menu: touchType === "personal" ? "Sales" : "Marketing", entity: id });
  revalidatePath("/marketing/leads");
  revalidatePath("/sales/pipeline");
  revalidatePath("/marketing/campaigns");
  revalidatePath("/marketing/omnichat");
  revalidatePath("/");
  return true;
}

export async function attachLeadToExistingCustomer(leadId: string): Promise<{ ok: boolean; message: string }> {
  const r = await attachLeadLib(leadId, await currentActor());
  revalidatePath("/marketing/leads");
  revalidatePath("/marketing/customers");
  revalidatePath("/marketing/omnichat");
  return r;
}

/** Lengkapi / ubah sub-kegiatan (Reels, Stories, dll.) pada lead yang menempel aktivitas. */
export async function updateLeadSubActivity(formData: FormData): Promise<void> {
  if (!db) return;
  const leadId = str(formData.get("leadId"));
  const subType = str(formData.get("activitySubType"));
  if (!leadId) return;
  await db
    .update(schema.leads)
    .set({ activitySubType: subType })
    .where(eq(schema.leads.id, leadId));
  await logAudit(
    await currentActor(),
    `Sub-kegiatan lead ${leadId} diperbarui`,
    `Sub-kegiatan diset ke "${subType || "Umum"}"`,
    { menu: "Marketing", entity: leadId },
  );
  revalidatePath("/marketing/leads");
  revalidatePath("/marketing/campaigns");
}

/**
 * Lengkapi / ubah kontak lead yang sudah ada (logika + validasi di
 * src/lib/leads.ts). Form menyertakan `returnTo` (halaman asal, mis.
 * daftar lead dengan filter atau panel OmniChat) supaya kembali ke
 * tempat yang sama dengan pesan berhasil/gagal.
 */
export async function updateLeadContact(formData: FormData): Promise<void> {
  if (!db) return;
  const r = await updateLeadContactLib(
    str(formData.get("leadId")),
    await currentActor(),
    str(formData.get("phone")),
    str(formData.get("contactHandle")),
  );
  revalidatePath("/marketing/leads");
  revalidatePath("/marketing/omnichat");
  revalidatePath("/marketing/pipeline");
  const rawReturn = str(formData.get("returnTo")) || "/marketing/leads";
  const safeReturn = rawReturn.startsWith("/") ? rawReturn : "/marketing/leads";
  const [path, query] = safeReturn.split("?");
  const params = new URLSearchParams(query ?? "");
  params.set("pesan", r.ok ? "ok" : "gagal");
  params.set("detail", r.message);
  redirect(`${path}?${params.toString()}`);
}

/**
 * Jadikan lead tahap "menang" sebagai Customer (logika di src/lib/leads.ts,
 * cek duplikat berdasar nomor telepon). Pembungkus tipis: tambah aktor +
 * revalidate halaman terkait.
 */
export async function convertLeadToCustomer(leadId: string): Promise<{ ok: boolean; message: string }> {
  const r = await convertLeadToCustomerLib(leadId, await currentActor());
  revalidatePath("/marketing/leads");
  if (r.ok) {
    revalidatePath("/marketing/customers");
    revalidatePath("/marketing/member");
    revalidatePath("/marketing/pipeline");
    revalidatePath("/");
  }
  return r;
}

export async function updateLeadStage(leadId: string, stage: string): Promise<void> {
  if (!db) return;
  // Kolom stage di database bertipe text tanpa CHECK — validasi di sini
  // supaya tahap di luar katalog (mis. dari pemanggilan action yang salah)
  // ditolak, bukan tersimpan. Client auto-simpan mengandalkan ini untuk
  // mengembalikan pilihan semula saat simpan gagal.
  if (!(LEAD_STAGES as readonly string[]).includes(stage)) {
    throw new Error(`Tahap tidak dikenal: ${stage}.`);
  }
  const [before] = await db.select().from(schema.leads).where(eq(schema.leads.id, leadId));
  // Standar pembalikan: lead menang dibuka lagi/kalah BUKAN geser tahap
  // diam-diam — lewat dokumen pembalik (counter/rapot berkurang satu
  // kali; SO aktif harus dibatalkan dulu, kalau tidak tahap tidak berubah).
  if (before?.stage === "menang" && stage !== "menang") {
    const { requestReversal } = await import("@/lib/reversal");
    const r = await requestReversal({
      kind: "lead_dibuka",
      refId: leadId,
      reason: "Dibuka lagi dari pipeline (tahap diubah manual)",
      actor: await currentActor(),
      payload: { toStage: stage },
    });
    if (!r.ok) throw new Error(r.error ?? "Lead menang tidak bisa dibuka lagi.");
    revalidatePath("/marketing/leads");
    revalidatePath("/marketing/pipeline");
    revalidatePath("/");
    return;
  }
  await db
    .update(schema.leads)
    .set({
      stage: stage as "baru" | "kualifikasi" | "penawaran" | "negosiasi" | "menang" | "kalah",
      ...(stage === "kualifikasi" && before && !before.handedOverAt ? { handedOverAt: new Date() } : {}),
    })
    .where(eq(schema.leads.id, leadId));
  await logAudit(await currentActor(), `Lead ${leadId} pindah tahap`, `Tahap: ${stageLabel(stage)}.`,
    { menu: "Sales", entity: leadId, beforeValue: before ? stageLabel(before.stage) : "", afterValue: stageLabel(stage) });
  revalidatePath("/marketing/leads");
  revalidatePath("/marketing/pipeline");
  revalidatePath("/");
  return;
}

export async function createCustomer(formData: FormData): Promise<void> {
  if (!db) return;
  const name = str(formData.get("name"));
  const source = str(formData.get("source"));
  if (!name) return;
  if (source && source !== "Referensi" && !LEAD_SOURCES.includes(source)) return;
  const referredByCustomerId = await validReferrerId(str(formData.get("referredByCustomerId")));
  if (referredByCustomerId === undefined) return;
  const rows = await db.select({ id: schema.customers.id }).from(schema.customers);
  const id = await nextDocId("CUST", rows.map((r) => r.id));
  await db.insert(schema.customers).values({
    id,
    companyId: 1,
    name,
    contact: str(formData.get("contact")),
    phone: str(formData.get("phone")),
    contactHandle: str(formData.get("contactHandle")).replace(/^@+/, "").trim(),
    email: str(formData.get("email")),
    address: str(formData.get("address")),
    source,
    referredByCustomerId,
    notes: str(formData.get("notes")),
  });
  await logAudit(await currentActor(), `Customer ${id} dibuat`, `${name}.`);
  revalidatePath("/marketing/customers");
  return;
}

/**
 * Ubah data customer (logika + validasi di src/lib/customers.ts).
 * Ini SATU-SATUNYA tempat melengkapi data — daftar lead dan panel
 * OmniChat tidak lagi punya tombol "Lengkapi kontak" (aturan pemilik
 * 2026-12-11: tabel lengkap hanya ada di Data Customer).
 */
export async function updateCustomer(formData: FormData): Promise<void> {
  if (!db) return;
  const r = await updateCustomerLib(str(formData.get("customerId")), await currentActor(), {
    name: str(formData.get("name")),
    contact: str(formData.get("contact")),
    phone: str(formData.get("phone")),
    contactHandle: str(formData.get("contactHandle")),
    email: str(formData.get("email")),
    address: str(formData.get("address")),
    source: str(formData.get("source")),
    referredByCustomerId: str(formData.get("referredByCustomerId")) || null,
    notes: str(formData.get("notes")),
  });
  revalidatePath("/marketing/customers");
  const params = new URLSearchParams();
  params.set("pesan", r.ok ? "ok" : "gagal");
  params.set("detail", r.message);
  redirect(`/marketing/customers?${params.toString()}`);
}

type ItemInput = { productId: string; qty: number; price: number };

function readItems(formData: FormData): ItemInput[] {
  const out: ItemInput[] = [];
  for (let i = 0; i < 3; i++) {
    const productId = str(formData.get(`item${i}_product`));
    const qty = num(formData.get(`item${i}_qty`));
    const price = num(formData.get(`item${i}_price`));
    if (productId && qty > 0) out.push({ productId, qty, price });
  }
  return out;
}

export async function createQuotation(formData: FormData): Promise<void> {
  if (!db) return;
  const items = readItems(formData);
  if (items.length === 0) return;
  const leadId = str(formData.get("leadId"));
  let customerId = str(formData.get("customerId"));
  if (!leadId && !customerId) return; // penawaran menempel ke lead ATAU customer
  let lead: typeof schema.leads.$inferSelect | undefined;
  if (leadId) {
    [lead] = await db.select().from(schema.leads).where(eq(schema.leads.id, leadId));
    if (!lead) return;
    if (customerId && lead.customerId && lead.customerId !== customerId) return;
    if (!customerId && lead.customerId) customerId = lead.customerId;
  }
  if (customerId) {
    const [customer] = await db.select().from(schema.customers).where(eq(schema.customers.id, customerId));
    if (!customer) return;
    // Lead lama yang order lagi ke customer yang sama: tautkan identitasnya.
    if (lead && !lead.customerId) {
      await db.update(schema.leads).set({ customerId }).where(eq(schema.leads.id, lead.id));
    }
  }
  // Sales mengikuti lead bila lead sudah punya penanggung jawab/Tanpa sales;
  // selain itu pilihan dropdown wajib (termasuk penawaran langsung customer).
  let salesAssignment: { salesEmployeeId: string | null; salesNoSales: boolean };
  let salesName: string | null = null;
  if (lead && hasSalesAssignment(lead)) {
    salesAssignment = { salesEmployeeId: lead.salesEmployeeId, salesNoSales: lead.salesNoSales };
  } else {
    const sales = await parseSalesSelection(str(formData.get("salesEmployeeId")));
    if (!sales.ok) return;
    salesAssignment = sales.assignment;
    salesName = sales.employeeName;
  }
  const products = await db.select().from(schema.products);
  // Harga member & quantity otomatis bila harga dikosongkan (0).
  let standardTotal = 0;
  for (const it of items) {
    const std = await getPrice(it.productId, customerId || null, it.qty);
    standardTotal += std.unitPrice * it.qty;
    if (it.price <= 0) it.price = std.unitPrice;
  }
  const enteredTotal = items.reduce((s, i) => s + i.qty * i.price, 0);
  const lineDiscount = Math.max(0, standardTotal - enteredTotal);
  // Voucher (bila diisi): cek aktif, belum kadaluarsa, kuota, min. belanja.
  let voucherDiscount = 0;
  const voucherCode = str(formData.get("voucherCode")).toUpperCase();
  let voucherRow: typeof schema.vouchers.$inferSelect | null = null;
  if (voucherCode) {
    const today = todayStr();
    const vs = await db.select().from(schema.vouchers);
    voucherRow = vs.find((v) => v.code.toUpperCase() === voucherCode && v.active) ?? null;
    if (
      voucherRow &&
      (!voucherRow.expiresAt || voucherRow.expiresAt >= today) &&
      (voucherRow.maxUses === 0 || voucherRow.usedCount < voucherRow.maxUses) &&
      enteredTotal >= voucherRow.minSpend
    ) {
      voucherDiscount =
        voucherRow.type === "persen"
          ? Math.round((enteredTotal * voucherRow.value) / 100)
          : Math.min(voucherRow.value, enteredTotal);
    } else {
      voucherRow = null;
    }
  }
  // Poin member (bila diisi): 1 poin = Rp100.
  let pointsDiscount = 0;
  let pointsUsed = num(formData.get("pointsToUse"));
  const member = customerId ? await findMemberByCustomer(customerId) : null;
  if (member && pointsUsed > 0) {
    pointsUsed = Math.min(pointsUsed, member.pointsBalance);
    pointsDiscount = pointsUsed * 100;
  } else {
    pointsUsed = 0;
  }
  const discountAmount = lineDiscount + voucherDiscount + pointsDiscount;
  const total = Math.max(0, enteredTotal - voucherDiscount - pointsDiscount);
  const discountPct = standardTotal > 0 ? Math.round((discountAmount / standardTotal) * 100) : 0;
  const pkp = await isPkp();
  const taxItems = items.map((it) => ({
    price: it.price,
    qty: it.qty,
    taxClass: (products.find((p) => p.id === it.productId)?.taxClass ?? "kena_ppn") as "kena_ppn" | "non_ppn" | "bebas_ppn",
  }));
  const { dpp, ppn } = calcPpn(taxItems, voucherDiscount + pointsDiscount, pkp);
  const rows = await db.select({ id: schema.quotations.id }).from(schema.quotations);
  const id = await nextDocId("Q", rows.map((r) => r.id));
  await db.insert(schema.quotations).values({
    id,
    companyId: 1,
    customerId: customerId || null,
    leadId: leadId || null,
    salesEmployeeId: salesAssignment.salesEmployeeId,
    salesNoSales: salesAssignment.salesNoSales,
    status: "draft",
    validUntil: str(formData.get("validUntil")),
    total,
    discountPct,
    discountAmount,
    dpp,
    ppn,
    notes: str(formData.get("notes")),
    channel: CHANNELS.includes(str(formData.get("channel"))) ? str(formData.get("channel")) : lead?.source ?? "",
  });
  for (const it of items) {
    await db.insert(schema.quotationItems).values({ quotationId: id, productId: it.productId, qty: it.qty, price: it.price, subtotal: it.qty * it.price });
  }
  // Konsumsi voucher & poin agar potongan ini nyata, bukan bayangan.
  if (voucherRow && voucherDiscount > 0) {
    await db.insert(schema.voucherUses).values({ companyId: 1, voucherId: voucherRow.id, refType: "quotation", refId: id, amount: voucherDiscount });
    await db.update(schema.vouchers).set({ usedCount: voucherRow.usedCount + 1 }).where(eq(schema.vouchers.id, voucherRow.id));
  }
  if (member && pointsUsed > 0 && pointsDiscount > 0) {
    await redeemPoints(member.id, pointsUsed, "quotation", id, `Potongan quotation ${id}`);
  }
  // Diskon di atas ambang (default 10%) butuh persetujuan sebelum disetujui.
  const threshold = Number((await getSetting("approval_discount_pct")) || "10");
  if (discountPct > threshold) {
    await requestApproval({
      type: "diskon_quotation",
      refType: "quotation",
      refId: id,
      title: `Diskon quotation ${id} ${discountPct}%`,
      detail: `Diskon Rp${discountAmount.toLocaleString("id-ID")} dari harga standar Rp${standardTotal.toLocaleString("id-ID")}.`,
      amount: discountAmount,
      requestedBy: await currentActor(),
    });
  }
  await logAudit(await currentActor(), `Quotation ${id} dibuat`, `Total Rp${total.toLocaleString("id-ID")} (diskon ${discountPct}%, PPn Rp${ppn.toLocaleString("id-ID")}), ${customerId ? `customer ${customerId}` : `lead ${leadId} (customer belum lahir)`}, sales: ${salesAssignmentLabel(salesAssignment, salesName)}.`);
  revalidatePath("/marketing/quotations");
  return;
}

export async function setQuotationStatus(quotationId: string, status: string): Promise<void> {
  if (!db) return;
  if (status === "disetujui") {
    const qs = await db.select().from(schema.quotations).where(eq(schema.quotations.id, quotationId));
    const q = qs[0];
    if (q) {
      const threshold = Number((await getSetting("approval_discount_pct")) || "10");
      if (q.discountPct > threshold && !(await hasApproved("diskon_quotation", quotationId))) {
        await requestApproval({
          type: "diskon_quotation",
          refType: "quotation",
          refId: quotationId,
          title: `Diskon quotation ${quotationId} ${q.discountPct}%`,
          detail: `Diskon Rp${q.discountAmount.toLocaleString("id-ID")} — butuh persetujuan Manajer/Direktur sebelum quotation disetujui.`,
          amount: q.discountAmount,
          requestedBy: await currentActor(),
        });
        return; // tetap draft sampai disetujui di halaman Approval
      }
    }
  }
  await db
    .update(schema.quotations)
    .set({ status: status as "draft" | "terkirim" | "disetujui" | "ditolak" })
    .where(eq(schema.quotations.id, quotationId));
  await logAudit(await currentActor(), `Quotation ${quotationId} → ${status}`, "");
  revalidatePath("/marketing/quotations");
  return;
}

export async function createSalesOrder(
  quotationId: string,
  salesSelection?: string,
): Promise<{ ok: boolean; message: string; salesOrderId?: string; customerId?: string }> {
  if (!db) return { ok: false, message: "Database tidak tersedia." };
  const qs = await db.select().from(schema.quotations).where(eq(schema.quotations.id, quotationId));
  if (qs.length === 0) return { ok: false, message: "Quotation tidak ditemukan." };
  const q = qs[0];
  if (q.status !== "disetujui") return { ok: false, message: "Quotation belum disetujui." };
  // Sales wajib: pilihan eksplisit di form menang; tanpa argumen (jalur
  // programatik lama) mewarisi assignment quotation. Quotation lama yang
  // belum tercatat + tidak ada pilihan = ditolak.
  let salesAssignment: { salesEmployeeId: string | null; salesNoSales: boolean };
  let salesName: string | null = null;
  if (salesSelection !== undefined) {
    const sales = await parseSalesSelection(salesSelection);
    if (!sales.ok) return { ok: false, message: sales.error };
    salesAssignment = sales.assignment;
    salesName = sales.employeeName;
  } else if (hasSalesAssignment(q)) {
    salesAssignment = { salesEmployeeId: q.salesEmployeeId, salesNoSales: q.salesNoSales };
  } else {
    return { ok: false, message: "Sales wajib dipilih — pilih karyawan sales atau \"Tanpa sales\"." };
  }
  // ID customer lahir saat order masuk: quotation yang menempel ke lead
  // melahirkan/menempel customer sekarang, lead ditandai menang.
  let customerId = q.customerId;
  if (!customerId) {
    if (!q.leadId) return { ok: false, message: "Quotation tidak punya lead maupun customer." };
    const ensured = await ensureCustomerForLead(q.leadId, await currentActor());
    if (!ensured.ok || !ensured.customerId) return { ok: false, message: ensured.message };
    customerId = ensured.customerId;
    await db.update(schema.leads).set({ stage: "menang" }).where(eq(schema.leads.id, q.leadId));
    await db.update(schema.quotations).set({ customerId }).where(eq(schema.quotations.id, quotationId));
  }
  const rows = await db.select({ id: schema.salesOrders.id }).from(schema.salesOrders);
  const id = await nextDocId("SO", rows.map((r) => r.id));
  const items = await db.select().from(schema.quotationItems).where(eq(schema.quotationItems.quotationId, quotationId));
  await db.insert(schema.salesOrders).values({
    id,
    companyId: 1,
    customerId,
    quotationId,
    leadId: q.leadId,
    salesEmployeeId: salesAssignment.salesEmployeeId,
    salesNoSales: salesAssignment.salesNoSales,
    status: "baru",
    total: q.total,
    discountPct: q.discountPct,
    discountAmount: q.discountAmount,
    dpp: q.dpp,
    ppn: q.ppn,
    deliveryDate: "",
    channel: q.channel ?? "",
  });
  for (const it of items) {
    await db.insert(schema.salesOrderItems).values({ salesOrderId: id, productId: it.productId, qty: it.qty, price: it.price, subtotal: it.subtotal });
  }
  // Jual di bawah HPP rata-rata berjalan: tidak diblokir, tapi dicatat untuk ditinjau.
  const products = await db.select().from(schema.products);
  let belowHpp = 0;
  for (const it of items) {
    const cost = effectiveAvg(products.find((p) => p.id === it.productId));
    if (it.price < cost) belowHpp += Math.round((cost - it.price) * it.qty);
  }
  if (belowHpp > 0) {
    await requestApproval({
      type: "jual_dibawah_hpp",
      refType: "SO",
      refId: id,
      title: `Jual di bawah HPP (SO ${id})`,
      detail: `Selisih di bawah HPP Rp${belowHpp.toLocaleString("id-ID")} — dicatat untuk ditinjau Manajer/Direktur.`,
      amount: belowHpp,
      requestedBy: await currentActor(),
    });
  }
  await logAudit(await currentActor(), `Sales Order ${id} dibuat`, `Dari quotation ${quotationId} (${q.total.toLocaleString("id-ID")}), customer ${customerId}, sales: ${salesAssignmentLabel(salesAssignment, salesName)}.`);
  revalidatePath("/marketing/sales-orders");
  revalidatePath("/marketing/quotations");
  revalidatePath("/marketing/leads");
  revalidatePath("/marketing/customers");
  revalidatePath("/");
  return { ok: true, message: `Sales Order ${id} dibuat untuk customer ${customerId}.`, salesOrderId: id, customerId };
}

export async function setSalesOrderStatus(soId: string, status: string): Promise<void> {
  if (!db) return;
  // Batal SO bukan sekadar status — lewat dokumen pembalik (tombol Batalkan).
  if (status === "dibatalkan") {
    const { requestReversal } = await import("@/lib/reversal");
    const r = await requestReversal({
      kind: "batal_so", refId: soId,
      reason: "Dibatalkan dari daftar Sales Order",
      actor: await currentActor(),
    });
    if (!r.ok) throw new Error(r.error ?? "SO tidak bisa dibatalkan.");
    revalidatePath("/marketing/sales-orders");
    revalidatePath("/");
    return;
  }
  await db
    .update(schema.salesOrders)
    .set({ status: status as "baru" | "diproses" | "dikirim" | "selesai" | "dibatalkan" })
    .where(eq(schema.salesOrders.id, soId));
  await logAudit(await currentActor(), `SO ${soId} → ${status}`, "");
  revalidatePath("/marketing/sales-orders");
  revalidatePath("/");
  return;
}

export async function createCampaign(formData: FormData): Promise<void> {
  if (!db) return;
  const campaignType = str(formData.get("campaignType"));
  if (!str(formData.get("name")) || !(CAMPAIGN_TYPES as readonly string[]).includes(campaignType)) return;
  const rows = await db.select({ id: schema.campaigns.id }).from(schema.campaigns);
  const id = await nextDocId("CMP", rows.map((r) => r.id));
  await db.insert(schema.campaigns).values({
    id,
    companyId: 1,
    name: str(formData.get("name")), campaignType,
    channel: str(formData.get("channel")),
    budget: num(formData.get("budget")),
    startDate: str(formData.get("startDate")),
    endDate: str(formData.get("endDate")),
    status: "Aktif",
  });
  await logAudit(await currentActor(), `Kampanye ${id} dibuat`, `${str(formData.get("name"))}.`);
  revalidatePath("/marketing/campaigns");
  return;
}

// ── Produksi: master ────────────────────────────────────────────────────

export async function createProduct(formData: FormData): Promise<void> {
  if (!db) return;
  const id = str(formData.get("id")).toUpperCase();
  if (!id) return;
  await db.insert(schema.products).values({
    id,
    companyId: 1,
    name: str(formData.get("name")),
    type: (str(formData.get("type")) || "barang_jadi") as "barang_jadi" | "bahan" | "jasa",
    unit: str(formData.get("unit")) || "pcs",
    salePrice: num(formData.get("salePrice")),
    costPrice: num(formData.get("costPrice")),
    // Rata-rata awal = HPP master; pemasukan pertama (beli/produksi)
    // menetapkan rata-rata sebenarnya dari nilai masuk.
    avgCostPrice: avgToDb(num(formData.get("costPrice"))),
    inventoryValue: 0,
    avgCostInitialized: false,
    minStock: num(formData.get("minStock")),
    notes: str(formData.get("notes")),
    incomeStreamId: str(formData.get("incomeStreamId")) || null,
  });
  await logAudit(await currentActor(), `Produk ${id} dibuat`, `${str(formData.get("name"))}.`);
  revalidatePath("/produksi/products");
  return;
}

export async function createSupplier(formData: FormData): Promise<void> {
  if (!db) return;
  const rows = await db.select({ id: schema.suppliers.id }).from(schema.suppliers);
  const id = await nextDocId("SUP", rows.map((r) => r.id));
  await db.insert(schema.suppliers).values({
    id,
    companyId: 1,
    name: str(formData.get("name")),
    contact: str(formData.get("contact")),
    phone: str(formData.get("phone")),
    email: str(formData.get("email")),
    address: str(formData.get("address")),
    leadTimeDays: num(formData.get("leadTimeDays")),
    notes: str(formData.get("notes")),
  });
  await logAudit(await currentActor(), `Supplier ${id} dibuat`, `${str(formData.get("name"))}.`);
  revalidatePath("/produksi/suppliers");
  return;
}

export async function createPurchaseOrder(formData: FormData): Promise<void> {
  if (!db) return;
  const items = readItems(formData);
  if (items.length === 0) return;
  const products = await db.select().from(schema.products);
  for (const it of items) {
    // Harga beli bawaan: rata-rata berjalan (atau master bila belum ada).
    if (it.price <= 0) it.price = Math.round(effectiveAvg(products.find((pr) => pr.id === it.productId)));
  }
  const rows = await db.select({ id: schema.purchaseOrders.id }).from(schema.purchaseOrders);
  const id = await nextDocId("PO", rows.map((r) => r.id));
  const total = items.reduce((s, i) => s + i.qty * i.price, 0);
  await db.insert(schema.purchaseOrders).values({
    id,
    companyId: 1,
    supplierId: str(formData.get("supplierId")),
    status: "draft",
    total,
    dueDate: str(formData.get("dueDate")),
  });
  for (const it of items) {
    await db.insert(schema.purchaseOrderItems).values({ purchaseOrderId: id, productId: it.productId, qty: it.qty, price: it.price, subtotal: it.qty * it.price });
  }
  // PO di atas ambang (default Rp10jt) butuh persetujuan sebelum diterima.
  const poThreshold = Number((await getSetting("approval_po_amount")) || "10000000");
  if (total > poThreshold) {
    await requestApproval({
      type: "po_besar",
      refType: "PO",
      refId: id,
      title: `PO ${id} di atas Rp${poThreshold.toLocaleString("id-ID")}`,
      detail: `Total PO Rp${total.toLocaleString("id-ID")} — butuh persetujuan sebelum barang diterima.`,
      amount: total,
      requestedBy: await currentActor(),
    });
  }
  await logAudit(await currentActor(), `PO ${id} dibuat`, `Total Rp${total.toLocaleString("id-ID")}.`);
  revalidatePath("/produksi/purchase-orders");
  return;
}

/** Terima barang PO: stok masuk + hutang (AP) + jurnal otomatis. */
export async function receivePurchaseOrder(poId: string): Promise<void> {
  if (!db) return;
  const pos = await db.select().from(schema.purchaseOrders).where(eq(schema.purchaseOrders.id, poId));
  if (pos.length === 0) return;
  const po = pos[0];
  if (po.status === "diterima") return;
  const poThreshold = Number((await getSetting("approval_po_amount")) || "10000000");
  if (po.total > poThreshold && !(await hasApproved("po_besar", poId))) {
    await requestApproval({
      type: "po_besar",
      refType: "PO",
      refId: poId,
      title: `PO ${poId} di atas Rp${poThreshold.toLocaleString("id-ID")}`,
      detail: `Total PO Rp${po.total.toLocaleString("id-ID")} — barang belum bisa diterima sebelum disetujui.`,
      amount: po.total,
      requestedBy: await currentActor(),
    });
    return; // tunggu persetujuan di halaman Approval, lalu terima lagi
  }
  const items = await db.select().from(schema.purchaseOrderItems).where(eq(schema.purchaseOrderItems.purchaseOrderId, poId));
  for (const it of items) {
    // Masuk sebesar harga beli PO: rata-rata dihitung ulang dari nilai ini,
    // sama dengan debit Persediaan di jurnal di bawah.
    const r = await adjustStock(it.productId, it.qty, "PO", poId, `Penerimaan ${poId}`, {
      costPrice: it.price,
      totalCost: it.price * it.qty,
    });
    if (!r.ok) return;
  }
  // PPn Masukan 11% dari nilai barang kena pajak (harga PO belum termasuk PPn).
  const poProducts = await db.select().from(schema.products);
  const taxableTotal = items.reduce((s, it) => {
    const tc = poProducts.find((p) => p.id === it.productId)?.taxClass ?? "kena_ppn";
    return tc === "kena_ppn" ? s + it.price * it.qty : s;
  }, 0);
  const ppnIn = (await isPkp()) ? Math.round(taxableTotal * 0.11) : 0;
  const jeId = await nextJournalId();
  const j = await postJournal({
    id: jeId,
    date: todayStr(),
    sourceType: "PO",
    sourceId: poId,
    description: `Penerimaan bahan ${poId}`,
    lines:
      ppnIn > 0
        ? [
            { accountCode: "1301", debit: po.total },
            { accountCode: "1105", debit: ppnIn },
            { accountCode: "2101", kredit: po.total + ppnIn },
          ]
        : [
            { accountCode: "1301", debit: po.total },
            { accountCode: "2101", kredit: po.total },
          ],
  });
  if (!j.ok) return;
  const apRows = await db.select({ id: schema.payables.id }).from(schema.payables);
  const apId = await nextDocId("AP", apRows.map((r) => r.id));
  await db.insert(schema.payables).values({
    id: apId,
    companyId: 1,
    supplierId: po.supplierId,
    purchaseOrderId: poId,
    amount: po.total + ppnIn,
    paid: 0,
    dueDate: po.dueDate || todayStr(),
    status: "belum_lunas",
  });
  if (ppnIn > 0) {
    await db.insert(schema.taxInputs).values({ companyId: 1, purchaseOrderId: poId, dpp: taxableTotal, ppn: ppnIn, date: todayStr() });
  }
  await db.update(schema.purchaseOrders).set({ status: "diterima" }).where(eq(schema.purchaseOrders.id, poId));
  await logAudit(await currentActor(), `PO ${poId} diterima`, `Stok masuk + hutang ${apId} + jurnal ${jeId}.`);
  revalidatePath("/produksi/purchase-orders");
  revalidatePath("/produksi/stock");
  revalidatePath("/finansial/payables");
  revalidatePath("/finansial/journals");
  revalidatePath("/");
  return;
}

export async function createProductionPlan(formData: FormData): Promise<void> {
  if (!db) return;
  const rows = await db.select({ id: schema.productionPlans.id }).from(schema.productionPlans);
  const id = await nextDocId("PP", rows.map((r) => r.id));
  await db.insert(schema.productionPlans).values({
    id,
    companyId: 1,
    productId: str(formData.get("productId")),
    qty: num(formData.get("qty")),
    week: str(formData.get("week")),
    status: "rencana",
  });
  await logAudit(await currentActor(), `Rencana produksi ${id} dibuat`, `${str(formData.get("productId"))} × ${num(formData.get("qty"))}.`);
  revalidatePath("/produksi/plans");
  return;
}

// ── Produksi: work order, QC, delivery ─────────────────────────────────

export async function createWorkOrder(formData: FormData): Promise<void> {
  if (!db) return;
  const rows = await db.select({ id: schema.workOrders.id }).from(schema.workOrders);
  const id = await nextDocId("WO", rows.map((r) => r.id));
  await db.insert(schema.workOrders).values({
    id,
    companyId: 1,
    salesOrderId: str(formData.get("salesOrderId")),
    productId: str(formData.get("productId")),
    qtyTarget: num(formData.get("qtyTarget")),
    qtyDone: 0,
    status: "baru",
    dueDate: str(formData.get("dueDate")),
  });
  const soId = str(formData.get("salesOrderId"));
  if (soId) {
    await db.update(schema.salesOrders).set({ status: "diproses" }).where(eq(schema.salesOrders.id, soId));
  }
  await logAudit(await currentActor(), `WO ${id} dibuat`, `SO ${soId || "-"} — ${str(formData.get("productId"))} × ${num(formData.get("qtyTarget"))}.`);
  revalidatePath("/produksi/work-orders");
  revalidatePath("/marketing/sales-orders");
  revalidatePath("/");
  return;
}

export async function setWorkOrderStatus(woId: string, status: string): Promise<void> {
  if (!db) return;
  await db
    .update(schema.workOrders)
    .set({ status: status as "baru" | "berjalan" | "selesai" | "dibatalkan" })
    .where(eq(schema.workOrders.id, woId));
  await logAudit(await currentActor(), `WO ${woId} → ${status}`, "");
  revalidatePath("/produksi/work-orders");
  return;
}

/**
 * Selesaikan Work Order: bahan keluar sesuai BOM × qty selesai,
 * barang jadi masuk stok, dan jurnal otomatis
 * (Dr Persediaan Barang Jadi / Cr Persediaan Bahan Baku).
 */
export async function finishWorkOrder(woId: string, qtyDone: number): Promise<void> {
  if (!db) return;
  const wos = await db.select().from(schema.workOrders).where(eq(schema.workOrders.id, woId));
  if (wos.length === 0) return;
  const wo = wos[0];
  if (wo.status === "selesai") return;
  if (qtyDone <= 0 || qtyDone > wo.qtyTarget) return;
  const bom = await db.select().from(schema.billOfMaterials).where(eq(schema.billOfMaterials.productId, wo.productId));
  // Cek stok bahan dulu sebelum mengubah apa pun.
  for (const b of bom) {
    const stock = await db.select().from(schema.stockItems);
    const item = stock.find((s) => s.productId === b.materialId);
    if (!item || item.qty < b.qty * qtyDone) {
      return;
    }
  }
  let materialCost = 0;
  for (const b of bom) {
    const need = b.qty * qtyDone;
    // Bahan keluar memakai harga rata-rata terbaru bahan itu.
    const r = await adjustStock(b.materialId, -need, "WO", woId, `Pemakaian ${woId} (${qtyDone} unit)`);
    if (!r.ok) return;
    materialCost += r.totalCost ?? 0;
  }
  // Barang jadi masuk senilai total bahan terpakai (bukan HPP master),
  // lalu rata-ratanya dihitung ulang; jurnal debit = kredit persis nilai
  // yang sama. Tanpa BOM/nilai bahan, hasil masuk Rp0 (tidak mengarang
  // nilai) dan tidak ada jurnal.
  const finishedValue = materialCost;
  const r = await adjustStock(wo.productId, qtyDone, "WO", woId, `Hasil produksi ${woId}`, { totalCost: finishedValue });
  if (!r.ok) return;
  let jeId = "";
  if (finishedValue > 0) {
    jeId = await nextJournalId();
    const j = await postJournal({
      id: jeId,
      date: todayStr(),
      sourceType: "WO",
      sourceId: woId,
      description: `Hasil produksi ${woId} (${qtyDone} unit)`,
      lines: [
        { accountCode: "1302", debit: finishedValue },
        { accountCode: "1301", kredit: finishedValue },
      ],
    });
    if (!j.ok) return;
  }
  await db.update(schema.workOrders).set({ qtyDone, status: "selesai" }).where(eq(schema.workOrders.id, woId));
  await logAudit(await currentActor(), `WO ${woId} selesai`, `${qtyDone} unit jadi senilai bahan Rp${finishedValue.toLocaleString("id-ID")}${jeId ? `; jurnal ${jeId}` : " (tanpa BOM/nilai bahan, tanpa jurnal)"}.`);
  revalidatePath("/produksi/work-orders");
  revalidatePath("/produksi/stock");
  revalidatePath("/finansial/journals");
  revalidatePath("/");
  return;
}

/** Catat QC: lolos tetap di stok jadi; rework pindah ke WIP; reject dibebankan. */
export async function recordQc(formData: FormData): Promise<void> {
  if (!db) return;
  const woId = str(formData.get("workOrderId"));
  const qtyPass = num(formData.get("qtyPass"));
  const qtyRework = num(formData.get("qtyRework"));
  const qtyReject = num(formData.get("qtyReject"));
  const wos = await db.select().from(schema.workOrders).where(eq(schema.workOrders.id, woId));
  if (wos.length === 0) return;
  const wo = wos[0];
  if (qtyPass + qtyRework + qtyReject > wo.qtyDone) {
    return;
  }
  await db.insert(schema.qcChecks).values({
    companyId: 1,
    workOrderId: woId,
    qtyPass,
    qtyRework,
    qtyReject,
    notes: str(formData.get("notes")),
  });
  // Rework/reject keluar memakai harga rata-rata terbaru barang jadi;
  // jurnal memakai nilai snapshot mutasi yang sama.
  if (qtyRework > 0) {
    const r = await adjustStock(wo.productId, -qtyRework, "QC", woId, `QC rework ${woId}`);
    if (!r.ok) return;
    const value = r.totalCost ?? 0;
    if (value > 0) {
      const jeId = await nextJournalId();
      const j = await postJournal({
        id: jeId,
        date: todayStr(),
        sourceType: "QC",
        sourceId: woId,
        description: `QC ${woId}: ${qtyRework} unit rework`,
        lines: [
          { accountCode: "1303", debit: value },
          { accountCode: "1302", kredit: value },
        ],
      });
      if (!j.ok) return;
    }
  }
  if (qtyReject > 0) {
    const r = await adjustStock(wo.productId, -qtyReject, "QC", woId, `QC reject ${woId}`);
    if (!r.ok) return;
    const value = r.totalCost ?? 0;
    if (value > 0) {
      const jeId = await nextJournalId();
      const j = await postJournal({
        id: jeId,
        date: todayStr(),
        sourceType: "QC",
        sourceId: woId,
        description: `QC ${woId}: ${qtyReject} unit reject`,
        lines: [
          { accountCode: "6701", debit: value },
          { accountCode: "1302", kredit: value },
        ],
      });
      if (!j.ok) return;
    }
  }
  await logAudit(await currentActor(), `QC ${woId} dicatat`, `Lolos ${qtyPass}, rework ${qtyRework}, reject ${qtyReject}.`);
  revalidatePath("/produksi/qc");
  revalidatePath("/produksi/stock");
  revalidatePath("/finansial/journals");
  revalidatePath("/");
  return;
}

export async function createDelivery(salesOrderId: string): Promise<void> {
  if (!db) return;
  const rows = await db.select({ id: schema.deliveries.id }).from(schema.deliveries);
  const id = await nextDocId("DO", rows.map((r) => r.id));
  await db.insert(schema.deliveries).values({
    id,
    companyId: 1,
    salesOrderId,
    status: "disiapkan",
    deliveredAt: "",
    notes: "",
  });
  await logAudit(await currentActor(), `DO ${id} dibuat`, `SO ${salesOrderId}.`);
  revalidatePath("/produksi/deliveries");
  return;
}

/**
 * Konfirmasi kirim diterima: barang keluar stok, faktur + piutang terbentuk,
 * jurnal otomatis (Dr Piutang / Cr Penjualan; Dr HPP / Cr Persediaan Jadi).
 */
export async function confirmDelivery(doId: string): Promise<{ ok: boolean; message: string }> {
  if (!db) return { ok: false, message: "Database belum terhubung." };
  // Tutup buku: faktur terbit hari ini — bila bulan ini terkunci, tolak
  // sebelum stok bergerak (jurnalnya juga dijaga di postJournal).
  const lockError = await lockedPeriodError(todayStr());
  if (lockError) return { ok: false, message: lockError };
  const dos = await db.select().from(schema.deliveries).where(eq(schema.deliveries.id, doId));
  if (dos.length === 0) return { ok: false, message: `Pengiriman ${doId} tidak ditemukan.` };
  const d = dos[0];
  if (d.status === "diterima") return { ok: false, message: `Pengiriman ${doId} sudah diterima sebelumnya.` };
  const sos = await db.select().from(schema.salesOrders).where(eq(schema.salesOrders.id, d.salesOrderId));
  if (sos.length === 0) return { ok: false, message: `Sales Order ${d.salesOrderId} tidak ditemukan.` };
  const so = sos[0];
  const items = await db.select().from(schema.salesOrderItems).where(eq(schema.salesOrderItems.salesOrderId, so.id));
  let hpp = 0;
  for (const it of items) {
    // HPP pengiriman memakai harga rata-rata terbaru; snapshotnya disimpan
    // per baris SO agar retur/void membalik nilai persis ini.
    const r = await adjustStock(it.productId, -it.qty, "DO", doId, `Pengiriman ${doId}`);
    if (!r.ok) return { ok: false, message: r.error ?? "Stok tidak cukup untuk pengiriman ini." };
    const lineCost = r.totalCost ?? 0;
    hpp += lineCost;
    await db
      .update(schema.salesOrderItems)
      .set({ costPrice: avgToDb(r.unitCost ?? 0), costTotal: lineCost, costSnapshot: true })
      .where(eq(schema.salesOrderItems.id, it.id));
  }
  // DPP + PPn disalin dari SO (data lama sebelum Tahap 2: dpp = total, ppn = 0).
  const dpp = so.dpp > 0 ? so.dpp : so.total;
  const ppn = so.ppn;
  const invoiceTotal = dpp + ppn;
  const jeId = await nextJournalId();
  const j = await postJournal({
    id: jeId,
    date: todayStr(),
    sourceType: "SO",
    sourceId: so.id,
    description: `Faktur penjualan ${so.id} (${so.customerId})`,
    lines: [
      { accountCode: "1201", debit: invoiceTotal },
      { accountCode: "4101", kredit: dpp },
      ...(ppn > 0 ? [{ accountCode: "2102", kredit: ppn }] : []),
      ...(hpp > 0
        ? [
            { accountCode: "5101", debit: hpp },
            { accountCode: "1302", kredit: hpp },
          ]
        : []),
    ],
  });
  if (!j.ok) return { ok: false, message: j.error ?? "Jurnal faktur gagal dibuat." };
  const invRows = await db.select({ id: schema.receivables.id }).from(schema.receivables);
  const invId = await nextDocId("INV", invRows.map((r) => r.id));
  const due = new Date();
  due.setDate(due.getDate() + 14);
  await db.insert(schema.receivables).values({
    id: invId,
    companyId: 1,
    customerId: so.customerId,
    salesOrderId: so.id,
    amount: invoiceTotal,
    dpp,
    ppn,
    paid: 0,
    dueDate: due.toISOString().slice(0, 10),
    status: "belum_lunas",
    invoiceDate: todayStr(),
  });
  // Member (F4, 2026-12-11): poin + total belanja dihitung saat FAKTUR
  // terbit — bukan saat SO dibuat. SO yang belum difakturkan tidak
  // menambah poin/totalSpent. Poin memakai tier member saat ini (sama
  // seperti POS), lalu total belanja ditambah + tier dihitung ulang.
  try {
    const member = await findMemberByCustomer(so.customerId);
    if (member) {
      const pts = pointsFor(invoiceTotal, member.tier as MemberTier);
      if (pts > 0) await awardPoints(member.id, pts, "SO", invId, `Poin belanja ${invId} (SO ${so.id})`);
      await refreshMemberAfterSale(member.id, invoiceTotal);
    }
  } catch {
    /* member bersifat pelengkap; faktur sudah tercatat */
  }
  if (ppn > 0) {
    await issueTaxInvoice(invId, dpp, ppn, todayStr());
  }
  await db.update(schema.deliveries).set({ status: "diterima", deliveredAt: todayStr() }).where(eq(schema.deliveries.id, doId));
  await db.update(schema.salesOrders).set({ status: "selesai" }).where(eq(schema.salesOrders.id, so.id));
  await logAudit(await currentActor(), `DO ${doId} diterima`, `Faktur ${invId} + jurnal ${jeId}.`);
  revalidatePath("/produksi/deliveries");
  revalidatePath("/produksi/stock");
  revalidatePath("/finansial/receivables");
  revalidatePath("/finansial/journals");
  revalidatePath("/marketing/sales-orders");
  revalidatePath("/");
  return { ok: true, message: `Pengiriman ${doId} diterima — faktur ${invId} terbit.` };
}

// ── Finansial ───────────────────────────────────────────────────────────

export async function createManualJournal(formData: FormData): Promise<{ ok: boolean; message: string }> {
  if (!db) return { ok: false, message: "Database belum terhubung." };
  // Tutup buku: jurnal manual bertanggal bulan terkunci ditolak.
  const lockError = await lockedPeriodError(str(formData.get("date")) || todayStr());
  if (lockError) return { ok: false, message: lockError };
  const lines: { accountCode: string; debit: number; kredit: number }[] = [];
  for (let i = 0; i < 4; i++) {
    const accountCode = str(formData.get(`line${i}_account`));
    const debit = num(formData.get(`line${i}_debit`));
    const kredit = num(formData.get(`line${i}_kredit`));
    if (accountCode && (debit > 0 || kredit > 0)) lines.push({ accountCode, debit, kredit });
  }
  if (lines.length < 2) return { ok: false, message: "Isi minimal 2 baris akun (debit/kredit)." };
  const jeId = await nextJournalId();
  const j = await postJournal({
    id: jeId,
    date: str(formData.get("date")) || todayStr(),
    sourceType: "manual",
    sourceId: "",
    description: str(formData.get("description")) || "Jurnal manual",
    lines,
  });
  if (!j.ok) return { ok: false, message: j.error ?? "Jurnal gagal dibuat — total debit harus sama dengan total kredit." };
  await logAudit(await currentActor(), `Jurnal manual ${jeId} dibuat`, `${str(formData.get("description")) || "Jurnal manual"}.`);
  revalidatePath("/finansial/journals");
  revalidatePath("/finansial/reports");
  return { ok: true, message: `Jurnal manual ${jeId} tersimpan.` };
}

export async function recordReceivablePayment(formData: FormData): Promise<void> {
  if (!db) return;
  const invId = str(formData.get("invoiceId"));
  const amount = num(formData.get("amount"));
  if (amount <= 0) return;
  const invs = await db.select().from(schema.receivables).where(eq(schema.receivables.id, invId));
  if (invs.length === 0) return;
  const inv = invs[0];
  if (inv.paid + amount > inv.amount) return;
  const kasId = await cashAccountId("Kas");
  if (!kasId) return;
  const jeId = await nextJournalId();
  const j = await postJournal({
    id: jeId,
    date: todayStr(),
    sourceType: "AR",
    sourceId: invId,
    description: `Pelunasan piutang ${invId}`,
    lines: [
      { accountCode: "1101", debit: amount },
      { accountCode: "1201", kredit: amount },
    ],
  });
  if (!j.ok) return;
  const newPaid = inv.paid + amount;
  await db
    .update(schema.receivables)
    .set({ paid: newPaid, status: newPaid >= inv.amount ? "lunas" : "belum_lunas" })
    .where(eq(schema.receivables.id, invId));
  await db.insert(schema.cashTransactions).values({ companyId: 1, accountId: kasId, type: "masuk", amount, description: `Pembayaran ${invId}`, refType: "INV", refId: invId });
  await bumpCashBalance(kasId, amount);
  await logAudit(await currentActor(), `Piutang ${invId} dibayar`, `${amount.toLocaleString("id-ID")} (jurnal ${jeId}).`);
  revalidatePath("/finansial/receivables");
  revalidatePath("/finansial/cash");
  revalidatePath("/finansial/journals");
  revalidatePath("/");
  return;
}

export async function recordPayablePayment(formData: FormData): Promise<void> {
  if (!db) return;
  const apId = str(formData.get("payableId"));
  const amount = num(formData.get("amount"));
  if (amount <= 0) return;
  const aps = await db.select().from(schema.payables).where(eq(schema.payables.id, apId));
  if (aps.length === 0) return;
  const ap = aps[0];
  if (ap.paid + amount > ap.amount) return;
  const kasId = await cashAccountId("Kas");
  if (!kasId) return;
  const jeId = await nextJournalId();
  const j = await postJournal({
    id: jeId,
    date: todayStr(),
    sourceType: "AP",
    sourceId: apId,
    description: `Pembayaran hutang ${apId}`,
    lines: [
      { accountCode: "2101", debit: amount },
      { accountCode: "1101", kredit: amount },
    ],
  });
  if (!j.ok) return;
  const newPaid = ap.paid + amount;
  await db
    .update(schema.payables)
    .set({ paid: newPaid, status: newPaid >= ap.amount ? "lunas" : "belum_lunas" })
    .where(eq(schema.payables.id, apId));
  await db.insert(schema.cashTransactions).values({ companyId: 1, accountId: kasId, type: "keluar", amount, description: `Pembayaran ${apId}`, refType: "AP", refId: apId });
  await bumpCashBalance(kasId, -amount);
  await logAudit(await currentActor(), `Hutang ${apId} dibayar`, `${amount.toLocaleString("id-ID")} (jurnal ${jeId}).`);
  revalidatePath("/finansial/payables");
  revalidatePath("/finansial/cash");
  revalidatePath("/finansial/journals");
  revalidatePath("/");
  return;
}

export async function createBudget(formData: FormData): Promise<void> {
  if (!db) return;
  const accounts = await db.select().from(schema.chartOfAccounts);
  const acc = accounts.find((a) => a.code === str(formData.get("accountCode")));
  if (!acc) return;
  await db.insert(schema.budgets).values({
    companyId: 1,
    period: str(formData.get("period")),
    accountId: acc.id,
    amount: num(formData.get("amount")),
  });
  await logAudit(await currentActor(), `Anggaran ${str(formData.get("period"))} dibuat`, `Akun ${str(formData.get("accountCode"))}: Rp${num(formData.get("amount")).toLocaleString("id-ID")}.`);
  revalidatePath("/finansial/budgets");
  return;
}

// ── HR ──────────────────────────────────────────────────────────────────

export async function createEmployee(formData: FormData): Promise<void> {
  if (!db) return;
  const rows = await db.select({ id: schema.employees.id }).from(schema.employees);
  const id = await nextDocId("KRY", rows.map((r) => r.id));
  await db.insert(schema.employees).values({
    id,
    companyId: 1,
    name: str(formData.get("name")),
    position: str(formData.get("position")),
    department: str(formData.get("department")),
    roleName: str(formData.get("roleName")) || "Staff / Umum",
    isSales: str(formData.get("isSales")) === "1",
    joinDate: str(formData.get("joinDate")) || todayStr(),
    status: "aktif",
    phone: str(formData.get("phone")),
    email: str(formData.get("email")),
    salary: num(formData.get("salary")),
    leaveBalance: 12,
  });
  await logAudit(await currentActor(), `Karyawan ${id} dibuat`, `${str(formData.get("name"))} — ${str(formData.get("position"))}${str(formData.get("isSales")) === "1" ? " (ditandai sales)" : ""}.`);
  revalidatePath("/hr/employees");
  return;
}

/** Tandai / lepas tanda sales pada karyawan (master orang). */
export async function setEmployeeSales(employeeId: string, isSales: boolean): Promise<void> {
  if (!db) return;
  const [employee] = await db.select().from(schema.employees).where(eq(schema.employees.id, employeeId));
  if (!employee) return;
  await db.update(schema.employees).set({ isSales }).where(eq(schema.employees.id, employeeId));
  await logAudit(
    await currentActor(),
    isSales ? `Karyawan ${employeeId} ditandai sales` : `Tanda sales ${employeeId} dilepas`,
    `${employee.name} — ${employee.position}.`,
  );
  revalidatePath("/hr/employees");
  revalidatePath("/marketing/leads");
  revalidatePath("/marketing/quotations");
  revalidatePath("/marketing/sales-orders");
  revalidatePath("/marketing/pos");
  revalidatePath("/marketing/targets");
  return;
}

export async function recordAttendance(formData: FormData): Promise<void> {
  if (!db) return;
  await db.insert(schema.attendance).values({
    companyId: 1,
    employeeId: str(formData.get("employeeId")),
    date: str(formData.get("date")) || todayStr(),
    status: (str(formData.get("status")) || "hadir") as "hadir" | "terlambat" | "izin" | "sakit" | "cuti",
    note: str(formData.get("note")),
  });
  await logAudit(await currentActor(), `Absensi ${str(formData.get("employeeId"))} dicatat`, `${str(formData.get("date")) || todayStr()} — ${str(formData.get("status")) || "hadir"}.`);
  revalidatePath("/hr/attendance");
  revalidatePath("/");
  return;
}

export async function createLeaveRequest(formData: FormData): Promise<void> {
  if (!db) return;
  const start = str(formData.get("startDate"));
  const end = str(formData.get("endDate"));
  const days = Math.max(1, Math.round((new Date(end).getTime() - new Date(start).getTime()) / 86400000) + 1);
  await db.insert(schema.leaveRequests).values({
    companyId: 1,
    employeeId: str(formData.get("employeeId")),
    startDate: start,
    endDate: end,
    days,
    reason: str(formData.get("reason")),
    status: "menunggu",
  });
  await logAudit(await currentActor(), `Cuti ${str(formData.get("employeeId"))} diajukan`, `${start} s/d ${end} (${days} hari).`);
  revalidatePath("/hr/leave");
  revalidatePath("/");
  return;
}

export async function setLeaveStatus(leaveId: number, status: string): Promise<void> {
  if (!db) return;
  const rows = await db.select().from(schema.leaveRequests).where(eq(schema.leaveRequests.id, leaveId));
  if (rows.length === 0) return;
  const req = rows[0];
  if (status === "disetujui" && req.status !== "disetujui") {
    const emps = await db.select().from(schema.employees).where(eq(schema.employees.id, req.employeeId));
    if (emps.length > 0) {
      const emp = emps[0];
      if (emp.leaveBalance < req.days) return;
      await db.update(schema.employees).set({ leaveBalance: emp.leaveBalance - req.days }).where(eq(schema.employees.id, emp.id));
    }
  }
  await db
    .update(schema.leaveRequests)
    .set({ status: status as "menunggu" | "disetujui" | "ditolak" })
    .where(eq(schema.leaveRequests.id, leaveId));
  await logAudit(await currentActor(), `Cuti #${leaveId} → ${status}`, "");
  revalidatePath("/hr/leave");
  revalidatePath("/hr/employees");
  revalidatePath("/");
  return;
}

export async function createPayrollRun(formData: FormData): Promise<void> {
  if (!db) return;
  const period = str(formData.get("period"));
  if (!/^\d{4}-\d{2}$/.test(period)) return;
  const runId = `PY-${period}`;
  const existing = await db.select().from(schema.payrollRuns).where(eq(schema.payrollRuns.id, runId));
  if (existing.length > 0) return;
  const emps = await db.select().from(schema.employees).where(eq(schema.employees.status, "aktif"));
  let gross = 0;
  let net = 0;
  await db.insert(schema.payrollRuns).values({ id: runId, companyId: 1, period, status: "draft", totalGross: 0, totalNet: 0 });
  for (const e of emps) {
    const bpjs = Math.round(e.salary * 0.04);
    const pph21 = Math.round(e.salary * 0.05);
    const n = e.salary - bpjs - pph21;
    gross += e.salary;
    net += n;
    await db.insert(schema.payrollLines).values({ runId, employeeId: e.id, gross: e.salary, bpjs, pph21, net: n });
  }
  await db.update(schema.payrollRuns).set({ totalGross: gross, totalNet: net }).where(eq(schema.payrollRuns.id, runId));
  await logAudit(await currentActor(), `Payroll ${runId} dibuat`, `Bruto Rp${gross.toLocaleString("id-ID")}, neto Rp${net.toLocaleString("id-ID")}.`);
  revalidatePath("/hr/payroll");
  return;
}

export async function setPayrollStatus(runId: string, status: string): Promise<void> {
  if (!db) return;
  await db
    .update(schema.payrollRuns)
    .set({ status: status as "draft" | "disetujui" | "dibayar" })
    .where(eq(schema.payrollRuns.id, runId));
  await logAudit(await currentActor(), `Payroll ${runId} → ${status}`, "");
  revalidatePath("/hr/payroll");
  return;
}

/** Bayar payroll: jurnal otomatis (Dr Beban Gaji / Cr Kas + Cr PPh 21 + Cr BPJS). */
export async function payPayrollRun(runId: string): Promise<void> {
  if (!db) return;
  const runs = await db.select().from(schema.payrollRuns).where(eq(schema.payrollRuns.id, runId));
  if (runs.length === 0) return;
  const run = runs[0];
  if (run.status === "dibayar") return;
  const lines = await db.select().from(schema.payrollLines).where(eq(schema.payrollLines.runId, runId));
  const totalBpjs = lines.reduce((s, l) => s + l.bpjs, 0);
  const totalPph = lines.reduce((s, l) => s + l.pph21, 0);
  const jeId = await nextJournalId();
  const j = await postJournal({
    id: jeId,
    date: todayStr(),
    sourceType: "payroll",
    sourceId: runId,
    description: `Gaji periode ${run.period}`,
    lines: [
      { accountCode: "6101", debit: run.totalGross },
      { accountCode: "1101", kredit: run.totalNet },
      { accountCode: "2202", kredit: totalPph },
      { accountCode: "2203", kredit: totalBpjs },
    ],
  });
  if (!j.ok) return;
  const kasId = await cashAccountId("Kas");
  if (kasId) {
    await db.insert(schema.cashTransactions).values({ companyId: 1, accountId: kasId, type: "keluar", amount: run.totalNet, description: `Gaji periode ${run.period}`, refType: "payroll", refId: runId });
    await bumpCashBalance(kasId, -run.totalNet);
  }
  await db.update(schema.payrollRuns).set({ status: "dibayar" }).where(eq(schema.payrollRuns.id, runId));
  await logAudit(await currentActor(), `Payroll ${runId} dibayar`, `Bruto ${run.totalGross.toLocaleString("id-ID")}; jurnal ${jeId}.`);
  revalidatePath("/hr/payroll");
  revalidatePath("/finansial/journals");
  revalidatePath("/finansial/cash");
  revalidatePath("/");
  return;
}

export async function createJobOpening(formData: FormData): Promise<void> {
  if (!db) return;
  const rows = await db.select({ id: schema.jobOpenings.id }).from(schema.jobOpenings);
  const id = await nextDocId("LOW", rows.map((r) => r.id));
  await db.insert(schema.jobOpenings).values({
    id,
    companyId: 1,
    title: str(formData.get("title")),
    department: str(formData.get("department")),
    status: "buka",
    applicantsCount: 0,
  });
  await logAudit(await currentActor(), `Lowongan ${id} dibuat`, `${str(formData.get("title"))}.`);
  revalidatePath("/hr/recruitment");
  return;
}

export async function createTraining(formData: FormData): Promise<void> {
  if (!db) return;
  await db.insert(schema.trainings).values({
    companyId: 1,
    employeeId: str(formData.get("employeeId")),
    title: str(formData.get("title")),
    date: str(formData.get("date")),
    cost: num(formData.get("cost")),
    status: "rencana",
  });
  await logAudit(await currentActor(), `Pelatihan dicatat`, `${str(formData.get("title"))} — ${str(formData.get("employeeId"))}.`);
  revalidatePath("/hr/training");
  return;
}

// ── Pengaturan: hak akses & modul ───────────────────────────────────────

export async function setPermission(roleName: string, moduleName: string, level: string): Promise<void> {
  if (!db) return;
  const roles = await db.select().from(schema.roles);
  const modules = await db.select().from(schema.modules);
  const role = roles.find((r) => r.name === roleName);
  const mod = modules.find((m) => m.name === moduleName);
  if (!role || !mod) return;
  const existing = await db.select().from(schema.permissions);
  const row = existing.find((p) => p.roleId === role.id && p.moduleId === mod.id);
  if (row) {
    await db
      .update(schema.permissions)
      .set({ level: level as "none" | "lihat" | "kelola" | "approve" | "penuh" })
      .where(eq(schema.permissions.id, row.id));
  } else {
    await db.insert(schema.permissions).values({ companyId: 1, roleId: role.id, moduleId: mod.id, level: level as "none" | "lihat" | "kelola" | "approve" | "penuh" });
  }
  await logAudit(await currentActor(), `Hak akses diubah`, `${roleName} / ${moduleName} → ${level}.`);
  revalidatePath("/pengaturan/hak-akses");
  revalidatePath("/", "layout");
  return;
}

export async function toggleModule(moduleId: number, enabled: boolean): Promise<void> {
  if (!db) return;
  await db.update(schema.modules).set({ enabled }).where(eq(schema.modules.id, moduleId));
  await logAudit(await currentActor(), `Modul #${moduleId} ${enabled ? "diaktifkan" : "dinonaktifkan"}`, "");
  revalidatePath("/", "layout");
  return;
}

// ── Finansial: akun COA baru & kas manual ─────────────────────────────────

export async function createAccount(formData: FormData): Promise<void> {
  if (!db) return;
  const code = str(formData.get("code"));
  if (!/^\d{4}$/.test(code)) return;
  const existing = await db.select().from(schema.chartOfAccounts).where(eq(schema.chartOfAccounts.code, code));
  if (existing.length > 0) return;
  const groupCode = str(formData.get("groupId")) || `${code[0]}xxxx`;
  const group = COA_GROUPS.find((g) => g.code === groupCode);
  await db.insert(schema.chartOfAccounts).values({
    companyId: 1,
    code,
    name: str(formData.get("name")),
    groupCode,
    groupName: group?.name ?? "Lainnya",
    normal: (str(formData.get("normalBalance")) || "debit") as "debit" | "kredit",
    isActive: true,
  });
  await logAudit(await currentActor(), `Akun COA ${code} dibuat`, `${str(formData.get("name"))}.`);
  revalidatePath("/finansial/coa");
  return;
}

/**
 * Kas masuk/keluar manual: masuk → Dr Rekening terpilih / Cr Pendapatan
 * lain-lain; keluar → Dr Beban lain-lain / Cr Rekening terpilih.
 * Rekening pilihan form (Kas/Bank) menentukan akun jurnalnya — dicari di
 * COA berdasar nama rekening, cadangan 1101 (kas) / 1102 (bank) menurut
 * jenis rekening. Audit isian mati 2026-12-31: sebelumnya jurnal selalu
 * ke 1101 Kas walau yang dipilih Bank, saldo bank naik tapi buku besar
 * Kas yang bergerak.
 */
export async function createCashTransaction(formData: FormData): Promise<void> {
  if (!db) return;
  const amount = num(formData.get("amount"));
  const type = str(formData.get("type")) as "masuk" | "keluar";
  if (amount <= 0) return;
  const accountName = str(formData.get("accountName")) || "Kas";
  const kasId = await cashAccountId(accountName);
  if (!kasId) return;
  const cashRows = await db.select().from(schema.cashAccounts);
  const cashRow = cashRows.find((a) => a.id === kasId);
  const coaRows = await db.select().from(schema.chartOfAccounts);
  const accountCode =
    coaRows.find((a) => a.name.toLowerCase() === accountName.toLowerCase())?.code ??
    (cashRow?.type === "bank" ? "1102" : "1101");
  const jeId = await nextJournalId();
  const j = await postJournal({
    id: jeId,
    date: todayStr(),
    sourceType: "cash",
    sourceId: "",
    description: str(formData.get("description")) || `Kas ${type}`,
    lines:
      type === "masuk"
        ? [
            { accountCode, debit: amount },
            { accountCode: "4301", kredit: amount },
          ]
        : [
            { accountCode: "6701", debit: amount },
            { accountCode, kredit: amount },
          ],
  });
  if (!j.ok) return;
  await db.insert(schema.cashTransactions).values({ companyId: 1, accountId: kasId, type, amount, description: str(formData.get("description")) || `Kas ${type}`, refType: "manual", refId: jeId });
  await bumpCashBalance(kasId, type === "masuk" ? amount : -amount);
  await logAudit(await currentActor(), `Kas ${type} Rp${amount.toLocaleString("id-ID")}`, `${str(formData.get("description")) || `Kas ${type}`} (jurnal ${jeId}).`);
  revalidatePath("/finansial/cash");
  revalidatePath("/finansial/journals");
  revalidatePath("/");
  return;
}

// ── Produksi: penyesuaian stok manual (opname) ──────────────────────────

export async function adjustStockAction(formData: FormData): Promise<void> {
  if (!db) return;
  const productId = str(formData.get("productId"));
  const qtyChange = num(formData.get("qtyChange"));
  const reason = str(formData.get("reason"));
  if (!productId || qtyChange === 0) return;
  // Penyesuaian stok butuh persetujuan — dieksekusi saat disetujui
  // (decideApprovalAction di actions-auth.ts memanggil adjustStock).
  const refId = `OPN-${Date.now()}`;
  await requestApproval({
    type: "penyesuaian_stok",
    refType: "stok",
    refId,
    title: `Penyesuaian stok ${productId} (${qtyChange > 0 ? "+" : ""}${qtyChange})`,
    detail: reason || "Opname / penyesuaian stok manual.",
    amount: 0,
    payload: { productId, delta: qtyChange, warehouse: "Gudang Utama", note: reason },
    requestedBy: await currentActor(),
  });
  await logAudit(await currentActor(), `Penyesuaian stok ${productId} diminta`, `${qtyChange} unit — menunggu persetujuan (${refId}).`);
  revalidatePath("/produksi/stock");
  revalidatePath("/pengaturan/approval");
  revalidatePath("/");
}
