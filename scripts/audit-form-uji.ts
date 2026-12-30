/**
 * AUDIT ISIAN MATI — uji simpan -> muat ulang SEMUA handler form ERP 4 Pilar
 * di database LOKAL PGlite in-memory (shim @/db). Data live TIDAK disentuh.
 *
 * Jalankan: npx tsx --tsconfig tsconfig.audit.json scripts/audit-form-uji.ts
 *
 * Tiap form diisi nilai khas yang mudah dikenali, handler ASLI dipanggil
 * persis seperti form mengirimnya (FormData / argumen), lalu nilai dibaca
 * ulang dari database dan dicocokkan satu per satu.
 */
import { readFileSync, readdirSync } from "node:fs";
import { eq } from "drizzle-orm";
import { db, __client, schema } from "./audit-shims/db";
import { __cookieStore } from "./audit-shims/next-headers";
import { COA_SEED } from "../src/lib/coa";

let passed = 0;
let failed = 0;
const failures: string[] = [];
function check(name: string, ok: boolean, detail = "") {
  if (ok) { passed++; console.log(`  ✓ ${name}`); }
  else { failed++; failures.push(`${name} ${detail}`); console.log(`  ✗ ${name} ${detail}`); }
}
function fd(obj: Record<string, string | number>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(obj)) f.set(k, String(v));
  return f;
}
async function one<T>(rows: Promise<T[]>): Promise<T | undefined> { return (await rows)[0]; }

async function main() {
  const files = readdirSync("drizzle").filter((f) => f.endsWith(".sql")).sort();
  for (const f of files) {
    const sql = readFileSync(`drizzle/${f}`, "utf8");
    for (const st of sql.split("--> statement-breakpoint").map((x) => x.trim()).filter(Boolean)) await __client.query(st);
    if (f.startsWith("0000")) await __client.query(`INSERT INTO companies (id,name,industry,stage,notes) VALUES (1,'Uji Audit','Meubel','uji','') ON CONFLICT (id) DO NOTHING`);
  }
  console.log(`Migrasi lokal diterapkan: ${files.length} file`);

  // ── Seed fixture ──────────────────────────────────────────────────────
  for (const a of COA_SEED) await db.insert(schema.chartOfAccounts).values({ companyId: 1, ...a, isActive: true });
  await db.insert(schema.cashAccounts).values([
    { companyId: 1, name: "Kas", type: "kas", balance: 50_000_000 },
    { companyId: 1, name: "Bank BCA", type: "bank", balance: 80_000_000 },
  ]);
  await db.insert(schema.incomeStreams).values([
    { id: "STR-RESIDUAL", companyId: 1, name: "Residual", kind: "residual", active: true, sortOrder: 99 },
    { id: "STR-UJI", companyId: 1, name: "Stream Uji", kind: "custom", active: true, sortOrder: 1 },
  ]).onConflictDoNothing();
  await db.insert(schema.employees).values([
    { id: "EMP-SALES", companyId: 1, name: "Sari Sales", position: "Sales", department: "Marketing", roleName: "Marketing & Sales", isSales: true, joinDate: "2026-01-01", status: "aktif", phone: "", email: "", salary: 6_000_000, leaveBalance: 12 },
    { id: "EMP-OPS", companyId: 1, name: "Omar Ops", position: "Operator", department: "Produksi", roleName: "Staff / Umum", isSales: false, joinDate: "2026-01-01", status: "aktif", phone: "", email: "", salary: 4_000_000, leaveBalance: 12 },
  ]);
  await db.insert(schema.customers).values([
    { id: "CUST-RETAIL", companyId: 1, name: "Pelanggan Retail", contact: "", phone: "", contactHandle: "", email: "", address: "", source: "POS", notes: "" },
    { id: "CUST-REF", companyId: 1, name: "Referrer Uji", contact: "", phone: "081200000001", contactHandle: "", email: "", address: "", source: "Referral", notes: "" },
    { id: "CUST-001", companyId: 1, name: "Ibu Sari Uji", contact: "Sari", phone: "081200000002", contactHandle: "ibusariuji", email: "sari@uji.id", address: "Jl Uji 1", source: "Instagram", notes: "catatan awal" },
    { id: "CUST-002", companyId: 1, name: "Budi Nonmember", contact: "", phone: "081200000003", contactHandle: "", email: "", address: "", source: "WhatsApp", notes: "" },
  ]);
  await db.insert(schema.suppliers).values({ id: "SUP-001", companyId: 1, name: "Supplier Kayu Uji", contact: "", phone: "", email: "", address: "", leadTimeDays: 3, notes: "" });
  await db.insert(schema.products).values([
    { id: "PRD-UJI", companyId: 1, name: "Meja Uji", type: "barang_jadi", unit: "pcs", salePrice: 1_000_000, costPrice: 600_000, minStock: 2, notes: "", taxClass: "non_ppn", barcode: "899000111222", isSerialized: true, incomeStreamId: "STR-UJI" },
    { id: "BHN-UJI", companyId: 1, name: "Kayu Uji", type: "bahan", unit: "lembar", salePrice: 0, costPrice: 200_000, minStock: 5, notes: "", taxClass: "kena_ppn" },
  ]);
  await db.insert(schema.billOfMaterials).values({ companyId: 1, productId: "PRD-UJI", materialId: "BHN-UJI", qty: 2 });
  await db.insert(schema.batches).values([
    { companyId: 1, productId: "PRD-UJI", warehouse: "Gudang Utama", batchNo: "B-AWAL", expiryDate: "", qty: 50, costPrice: 600_000 },
    { companyId: 1, productId: "BHN-UJI", warehouse: "Gudang Utama", batchNo: "B-AWAL", expiryDate: "", qty: 100, costPrice: 200_000 },
  ]);
  await db.insert(schema.stockItems).values([
    { companyId: 1, productId: "PRD-UJI", warehouse: "Gudang Utama", qty: 50 },
    { companyId: 1, productId: "BHN-UJI", warehouse: "Gudang Utama", qty: 100 },
  ]);
  await db.insert(schema.campaigns).values({ id: "CMP-UJI", companyId: 1, name: "Campaign Uji Awal", campaignType: "Promo & Penjualan", channel: "Instagram", budget: 1_000_000, targetOmzet: 5_000_000, startDate: "2026-12-01", endDate: "2026-12-31", status: "Aktif" });
  await db.insert(schema.activityTypes).values([
    { companyId: 1, channel: "Instagram", name: "Reels", active: true },
    { companyId: 1, channel: "WhatsApp", name: "Status WA", active: true },
  ]).onConflictDoNothing();
  await db.insert(schema.marketingActivities).values({ id: "AKT-UJI", companyId: 1, name: "Aktivitas Uji Awal", category: "Campaign & Promosi", campaignId: "CMP-UJI", channel: "Instagram", activityType: "Reels", cost: 100_000, notes: "" });
  await db.insert(schema.marketingActivityChannels).values({ companyId: 1, activityId: "AKT-UJI", channel: "Instagram", activityTypes: "Reels", cost: 100_000 });
  await db.insert(schema.members).values({ id: "MBR-UJI", companyId: 1, customerId: "CUST-001", tier: "Regular", totalSpent: 0, pointsBalance: 100 });
  await db.insert(schema.vouchers).values({ companyId: 1, code: "HEMATUJI", name: "Hemat Uji", type: "nominal", value: 50_000, minSpend: 0, maxUses: 10, usedCount: 0, active: true, expiresAt: "" });
  await db.insert(schema.roles).values({ companyId: 1, name: "Owner", description: "", isStandard: true, sortOrder: 1 });
  await db.insert(schema.modules).values({ companyId: 1, pillar: "bi", name: "Modul Uji Audit", description: "", workflow: [], outputs: "", isStandard: false, enabled: true, sortOrder: 99 });

  const { hashPassword } = await import("../src/lib/auth");
  const [owner] = await db.insert(schema.users).values({ companyId: 1, name: "Owner Uji", username: "owneruji", passwordHash: await hashPassword("sandi-awal-uji"), role: "Owner" }).returning();
  await db.insert(schema.sessions).values({ id: "tok-audit", companyId: 1, userId: owner.id, expiresAt: new Date(Date.now() + 86400000) });
  __cookieStore.set("erp-session", "tok-audit");

  const A = await import("../src/app/actions");
  const AL = await import("../src/app/actions-live");
  const AA = await import("../src/app/actions-auth");
  const AM = await import("../src/app/actions-member");
  const AP = await import("../src/app/actions-pos");
  const AR = await import("../src/app/actions-retur");
  const AT = await import("../src/app/actions-targets");
  const AU = await import("../src/app/actions-users");
  const AI = await import("../src/app/actions-inventory");
  const APer = await import("../src/app/actions-periods");
  const ATax = await import("../src/app/actions-tax");

  // ── Pengaturan Perusahaan (kasus ButikKu: WA/alamat/jam/PPN) ─────────
  console.log("\n[Pengaturan › Perusahaan]");
  {
    const r = await AA.saveCompanySettingsAction(fd({
      pkp: "false", approval_discount_pct: 17, approval_po_amount: 12345000,
      approval_po_amount_l2: 54321000, approval_retur_amount_l2: 7654000,
      approval_pembalikan_amount: 2222000, tax_invoice_prefix: "099.777",
      tax_invoice_year: "27", pos_cash_account: "Kas Kecil Uji", pos_bank_account: "Bank Uji XYZ",
      qris_image: "data:image/png;base64,QRISUJI", remove_qris: "false",
    }));
    const { getSettings } = await import("../src/lib/settings");
    const s = await getSettings();
    check("perusahaan: semua 11 isian tersimpan+terbaca ulang", r.ok && s.pkp === "false" && s.approval_discount_pct === "17" && s.approval_po_amount === "12345000" && s.approval_po_amount_l2 === "54321000" && s.approval_retur_amount_l2 === "7654000" && s.approval_pembalikan_amount === "2222000" && s.tax_invoice_prefix === "099.777" && s.tax_invoice_year === "27" && s.pos_cash_account === "Kas Kecil Uji" && s.pos_bank_account === "Bank Uji XYZ" && s.qris_image === "data:image/png;base64,QRISUJI", JSON.stringify(s));
    // kembalikan PKP true + rekening standar untuk uji transaksi berikutnya
    await AA.saveCompanySettingsAction(fd({ pkp: "true", approval_discount_pct: 10, approval_po_amount: 10000000, approval_po_amount_l2: 50000000, approval_retur_amount_l2: 5000000, approval_pembalikan_amount: 1000000, tax_invoice_prefix: "010.000", tax_invoice_year: "26", pos_cash_account: "Kas", pos_bank_account: "Bank BCA", qris_image: "", remove_qris: "true" }));
    const s2 = await getSettings();
    check("perusahaan: hapus QRIS + PKP kembali aktif terbaca", s2.qris_image === "" && s2.pkp === "true");
  }

  // ── Pengaturan › Pengguna + Keamanan ─────────────────────────────────
  console.log("\n[Pengaturan › Pengguna & Keamanan]");
  {
    const r = await AU.createUserAction(fd({ name: "Pengguna Uji Satu", username: "uji.satu", role: "Staff / Umum", password: "sandi-uji-123", confirmPassword: "sandi-uji-123" }));
    const u = await one(db.select().from(schema.users).where(eq(schema.users.username, "uji.satu")));
    check("pengguna buat: nama/username/role tersimpan", r.ok && !!u && u.name === "Pengguna Uji Satu" && u.role === "Staff / Umum", JSON.stringify(r));
    const r2 = await AU.updateUserAction(fd({ userId: u!.id, username: "uji.dua", name: "Pengguna Uji Dua", role: "Finance & Akuntansi", active: "false" }));
    const u2 = await one(db.select().from(schema.users).where(eq(schema.users.id, u!.id)));
    check("pengguna ubah: username/nama/role/nonaktif tersimpan", r2.ok && u2?.username === "uji.dua" && u2?.name === "Pengguna Uji Dua" && u2?.role === "Finance & Akuntansi" && u2?.active === false, JSON.stringify(r2));
    await AU.updateUserAction(fd({ userId: u!.id, username: "uji.dua", name: "Pengguna Uji Dua", role: "Finance & Akuntansi", active: "true" }));
    const r3 = await AU.resetUserPasswordAction(fd({ userId: u!.id, password: "sandi-reset-456", confirmPassword: "sandi-reset-456" }));
    const login = await AA.loginAction(fd({ username: "uji.dua", password: "sandi-reset-456" }));
    check("pengguna reset sandi: sandi baru bisa login", r3.ok && login.ok, JSON.stringify({ r3, login }));
    __cookieStore.set("erp-session", "tok-audit"); // login di atas membuat sesi baru; kembali ke owner
    const r4 = await AA.changePasswordAction(fd({ oldPassword: "sandi-awal-uji", newPassword: "sandi-owner-baru", confirmPassword: "sandi-owner-baru" }));
    const login2 = await AA.loginAction(fd({ username: "owneruji", password: "sandi-owner-baru" }));
    check("keamanan ganti sandi sendiri: tersimpan+bisa login", r4.ok && login2.ok, JSON.stringify({ r4, login2 }));
    __cookieStore.set("erp-session", "tok-audit");
    const setup = await AA.setup2faAction();
    check("keamanan setup 2FA: secret+QR terbit", setup.ok && !!setup.secret && !!setup.qr);
    // kode TOTP benar dari secret yang sama
    const { generateSync } = await import("otplib");
    const code = generateSync({ secret: setup.secret! });
    const r5 = await AA.verify2faSetupAction(fd({ secret: setup.secret!, code }));
    const ownerRow = await one(db.select().from(schema.users).where(eq(schema.users.id, owner.id)));
    check("keamanan aktifkan 2FA: secret+enabled tersimpan", r5.ok && ownerRow?.totpEnabled === true && ownerRow?.totpSecret === setup.secret, JSON.stringify(r5));
    const loginTotp = await AA.verifyTotpLoginAction(fd({ username: "owneruji", code: generateSync({ secret: setup.secret! }) }));
    check("login langkah 2 kode authenticator: diterima", loginTotp.ok, JSON.stringify(loginTotp));
    __cookieStore.set("erp-session", "tok-audit");
    const r6 = await AA.disable2faAction();
    const ownerRow2 = await one(db.select().from(schema.users).where(eq(schema.users.id, owner.id)));
    check("keamanan matikan 2FA: tersimpan", r6.ok && ownerRow2?.totpEnabled === false && ownerRow2?.totpSecret === "");
  }

  // ── Pengaturan › Hak Akses, Modul & Paket, Master Aktivitas ──────────
  console.log("\n[Pengaturan › Hak Akses / Modul & Paket / Master Aktivitas]");
  {
    await A.setPermission("Owner", "Modul Uji Audit", "lihat");
    const perm = await one(db.select().from(schema.permissions));
    check("hak akses: level tersimpan", perm?.level === "lihat", JSON.stringify(perm));
    await A.setPermission("Owner", "Modul Uji Audit", "penuh");
    const perm2 = await one(db.select().from(schema.permissions));
    check("hak akses: level diubah tersimpan", perm2?.level === "penuh");
    const mod = await one(db.select().from(schema.modules).where(eq(schema.modules.name, "Modul Uji Audit")));
    await A.toggleModule(mod!.id, false);
    const mod2 = await one(db.select().from(schema.modules).where(eq(schema.modules.id, mod!.id)));
    check("hak akses toggle modul: enabled tersimpan", mod2?.enabled === false);
    await A.toggleModule(mod!.id, true);

    const { HANDBOOK_MODULES } = await import("../src/lib/handbook");
    const pkgFd = new FormData();
    pkgFd.set("package", "custom");
    for (const m of HANDBOOK_MODULES) if (m.key !== "project_management") pkgFd.set(`mod_${m.key}`, "1");
    await AL.saveModulePackage(pkgFd);
    const acts = await db.select().from(schema.moduleActivations);
    const proj = acts.find((a) => a.moduleKey === "project_management");
    check("modul & paket custom: centang tersimpan (project nonaktif, lain aktif)", proj?.active === false && acts.filter((a) => a.active).length === HANDBOOK_MODULES.length - 1, JSON.stringify(acts.map((a) => [a.moduleKey, a.active])));
    const pkgFd2 = new FormData(); pkgFd2.set("package", "lengkap");
    await AL.saveModulePackage(pkgFd2);
    const acts2 = await db.select().from(schema.moduleActivations);
    check("modul & paket lengkap: semua aktif tersimpan", acts2.every((a) => a.active));
    const { getSetting } = await import("../src/lib/settings");
    check("modul & paket: pilihan paket tersimpan terbaca kembali", (await getSetting("module_package")) === "lengkap");

    await AL.saveActivityType(fd({ channel: "TikTok", name: "Live Uji" }));
    const at = (await db.select().from(schema.activityTypes)).find((t) => t.name === "Live Uji");
    check("master aktivitas tambah: channel+nama tersimpan", !!at && at.channel === "TikTok" && at.active);
    await AL.saveActivityType(fd({ id: at!.id, channel: "TikTok", name: "Live Uji Revisi" }));
    const at2 = await one(db.select().from(schema.activityTypes).where(eq(schema.activityTypes.id, at!.id)));
    check("master aktivitas ubah nama: tersimpan", at2?.name === "Live Uji Revisi");
    await AL.saveActivityType(fd({ id: at!.id, channel: "TikTok", name: "Live Uji Revisi", action: "hapus" }));
    const at3 = await one(db.select().from(schema.activityTypes).where(eq(schema.activityTypes.id, at!.id)));
    check("master aktivitas nonaktifkan: tersimpan", at3?.active === false);
  }

  // ── Marketing: Campaign, Aktivitas, Awareness, Channel ───────────────
  console.log("\n[Marketing › Campaign & Aktivitas]");
  {
    const ok = await AL.createCampaignV2(fd({
      name: "Campaign Uji Baru", campaignType: "Akuisisi Customer Baru", targetOmzet: 7770000,
      startDate: "2027-01-05", endDate: "2027-01-20",
      "use_Instagram": "1", "activity_Instagram": "Reels promo uji", "budget_Instagram": 345000, "targetLead_Instagram": 42,
      "use_WhatsApp": "1", "activity_WhatsApp": "Broadcast uji", "budget_WhatsApp": 155000, "targetLead_WhatsApp": 18,
    }));
    const cmp = (await db.select().from(schema.campaigns)).find((c) => c.name === "Campaign Uji Baru");
    const chans = cmp ? (await db.select().from(schema.campaignChannels)).filter((c) => c.campaignId === cmp.id) : [];
    check("campaign buat: nama/jenis/target/tanggal/channel+anggaran+target lead tersimpan",
      ok && !!cmp && cmp.campaignType === "Akuisisi Customer Baru" && cmp.targetOmzet === 7770000 && cmp.startDate === "2027-01-05" && cmp.endDate === "2027-01-20" && cmp.budget === 500000 &&
      chans.length === 2 && chans.find((c) => c.channel === "Instagram")?.activity === "Reels promo uji" && chans.find((c) => c.channel === "Instagram")?.budget === 345000 && chans.find((c) => c.channel === "Instagram")?.targetLead === 42 && chans.find((c) => c.channel === "WhatsApp")?.budget === 155000,
      JSON.stringify({ cmp, chans }));

    // Edit perencanaan channel + matikan channel (checkbox tidak tercentang = tidak terkirim)
    await AL.updateCampaignChannel(fd({ campaignId: cmp!.id, channel: "Instagram", activity: "Reels revisi uji", budget: 400000, targetLead: 55, active: "1" }));
    let ch = (await db.select().from(schema.campaignChannels)).find((c) => c.campaignId === cmp!.id && c.channel === "Instagram");
    check("campaign channel edit: aktivitas/anggaran/target tersimpan", ch?.activity === "Reels revisi uji" && ch?.budget === 400000 && ch?.targetLead === 55 && ch?.active === true, JSON.stringify(ch));
    await AL.updateCampaignChannel(fd({ campaignId: cmp!.id, channel: "Instagram", activity: "Reels revisi uji", budget: 400000, targetLead: 55 }));
    ch = (await db.select().from(schema.campaignChannels)).find((c) => c.campaignId === cmp!.id && c.channel === "Instagram");
    check("campaign channel checkbox OFF: channel jadi nonaktif tersimpan", ch?.active === false, JSON.stringify(ch));

    await AL.setCampaignStatus(fd({ campaignId: cmp!.id, status: "Dihentikan" }));
    const cmp2 = await one(db.select().from(schema.campaigns).where(eq(schema.campaigns.id, cmp!.id)));
    check("campaign hentikan: status tersimpan", cmp2?.status === "Dihentikan");
    await AL.setCampaignStatus(fd({ campaignId: cmp!.id, status: "Aktif" }));

    const okA = await AL.createMarketingActivity(fd({
      name: "Aktivitas Uji Baru", category: "Interest & Engagement", campaignId: "CMP-UJI", notes: "catatan aktivitas uji",
      "use_Instagram": "1", "cost_Instagram": 210000,
      "use_WhatsApp": "1", "cost_WhatsApp": 90000,
    }));
    // type_<channel> multi-centang: kirim lewat append
    check("aktivitas tanpa jenis ditolak (validasi)", okA === false);
    const actFd = fd({ name: "Aktivitas Uji Baru", category: "Interest & Engagement", campaignId: "CMP-UJI", notes: "catatan aktivitas uji", "use_Instagram": "1", "cost_Instagram": 210000, "use_WhatsApp": "1", "cost_WhatsApp": 90000 });
    actFd.append("type_Instagram", "Reels");
    actFd.append("type_WhatsApp", "Status WA");
    const okA2 = await AL.createMarketingActivity(actFd);
    const act = (await db.select().from(schema.marketingActivities)).find((a) => a.name === "Aktivitas Uji Baru");
    const actChans = act ? (await db.select().from(schema.marketingActivityChannels)).filter((c) => c.activityId === act.id) : [];
    check("aktivitas buat: nama/kategori/campaign/catatan/channel+jenis+biaya tersimpan",
      okA2 && !!act && act.category === "Interest & Engagement" && act.campaignId === "CMP-UJI" && act.notes === "catatan aktivitas uji" && act.cost === 300000 &&
      actChans.length === 2 && actChans.find((c) => c.channel === "Instagram")?.activityTypes === "Reels" && actChans.find((c) => c.channel === "WhatsApp")?.cost === 90000,
      JSON.stringify({ act, actChans }));

    const editFd = fd({ activityId: act!.id, name: "Aktivitas Uji Diedit", category: "Retention & Reactivation", notes: "catatan edit uji", "use_Instagram": "1", "cost_Instagram": 123000 });
    editFd.append("type_Instagram", "Reels");
    const okE = await AL.updateMarketingActivity(editFd);
    const act2 = await one(db.select().from(schema.marketingActivities).where(eq(schema.marketingActivities.id, act!.id)));
    const actChans2 = (await db.select().from(schema.marketingActivityChannels)).filter((c) => c.activityId === act!.id);
    check("aktivitas edit: nama/kategori/catatan/channel/biaya tersimpan", okE && act2?.name === "Aktivitas Uji Diedit" && act2?.category === "Retention & Reactivation" && act2?.notes === "catatan edit uji" && act2?.cost === 123000 && actChans2.length === 1, JSON.stringify({ act2, actChans2 }));

    const okW = await AL.saveActivityAwareness(fd({ activityId: act!.id, channel: "Instagram", subActivity: "Reels", views: 1111, reach: 2222, interactions: 333, clicks: 44, cost: 55000, updatedDate: "2027-01-10", notes: "awareness uji" }));
    const aw = (await db.select().from(schema.marketingActivityAwareness)).find((a) => a.activityId === act!.id);
    check("awareness simpan: views/reach/interaksi/klik/biaya/tanggal/catatan tersimpan",
      okW && aw?.views === 1111 && aw?.reach === 2222 && aw?.interactions === 333 && aw?.clicks === 44 && aw?.cost === 55000 && aw?.updatedDate === "2027-01-10" && aw?.notes === "awareness uji", JSON.stringify(aw));
    await AL.saveActivityAwareness(fd({ activityId: act!.id, channel: "Instagram", subActivity: "Reels", views: 9999, reach: 2222, interactions: 333, clicks: 44, cost: 55000, updatedDate: "2027-01-11", notes: "awareness uji 2" }));
    const aw2 = (await db.select().from(schema.marketingActivityAwareness)).filter((a) => a.activityId === act!.id);
    check("awareness update: nilai baru menimpa, tidak dobel", aw2.length === 1 && aw2[0].views === 9999 && aw2[0].notes === "awareness uji 2");
  }

  // ── Marketing/Sales: Lead, Customer ──────────────────────────────────
  console.log("\n[Marketing › Lead & Customer]");
  let leadId = "";
  {
    const ok = await A.createLead(fd({
      name: "Lead Uji Satu", phone: "081299988877", contactHandle: "@leaduji", source: "Instagram",
      origin: "AKT-UJI", activitySubType: "Reels", salesEmployeeId: "EMP-SALES",
      email: "lead@uji.id", address: "Jl Lead Uji 9", value: 3456000, notes: "butuh meja uji",
      referredByCustomerId: "CUST-REF", productId: "PRD-UJI",
    }));
    const lead = (await db.select().from(schema.leads)).find((l) => l.name === "Lead Uji Satu");
    leadId = lead?.id ?? "";
    check("lead buat (form Marketing): semua isian tersimpan",
      ok && !!lead && lead.phone === "081299988877" && lead.contactHandle === "leaduji" && lead.source === "Instagram" &&
      lead.activityId === "AKT-UJI" && lead.activitySubType === "Reels" && lead.campaignId === "CMP-UJI" &&
      lead.salesEmployeeId === "EMP-SALES" && lead.email === "lead@uji.id" && lead.address === "Jl Lead Uji 9" &&
      lead.value === 3456000 && lead.notes === "butuh meja uji" && lead.referredByCustomerId === "CUST-REF" && lead.productId === "PRD-UJI",
      JSON.stringify(lead));

    const okP = await A.createLead(fd({
      name: "Prospek Personal Uji", phone: "081277766655", source: "WhatsApp", touchType: "personal",
      opportunitySource: "aktivitas_sales", opportunityType: "produk_lain", salesEmployeeId: "EMP-SALES",
      productId: "PRD-UJI", value: 1111000, followUpDate: "2027-02-02", notes: "canvassing uji",
    }));
    const leadP = (await db.select().from(schema.leads)).find((l) => l.name === "Prospek Personal Uji");
    check("lead personal (form Sales): jenis peluang/follow-up/nilai/catatan tersimpan",
      okP && !!leadP && leadP.opportunityType === "produk_lain" && leadP.followUpDate === "2027-02-02" && leadP.value === 1111000 && leadP.notes === "canvassing uji" && leadP.stage === "kualifikasi",
      JSON.stringify(leadP));

    await A.updateLeadSubActivity(fd({ leadId, activitySubType: "Stories Uji" }));
    const l2 = await one(db.select().from(schema.leads).where(eq(schema.leads.id, leadId)));
    check("lead sub-kegiatan: tersimpan", l2?.activitySubType === "Stories Uji");

    await AL.updateLeadFollowUp(fd({ leadId, followUpDate: "2027-03-03", lostReason: "alasan uji" }));
    const l3 = await one(db.select().from(schema.leads).where(eq(schema.leads.id, leadId)));
    check("lead follow-up + alasan kalah: tersimpan", l3?.followUpDate === "2027-03-03" && l3?.lostReason === "alasan uji");

    await A.updateLeadStage(leadId, "penawaran");
    const l4 = await one(db.select().from(schema.leads).where(eq(schema.leads.id, leadId)));
    check("lead pindah tahap: tersimpan", l4?.stage === "penawaran");

    // kontak lead (redirect melempar di shim)
    try { await A.updateLeadContact(fd({ leadId, phone: "081211100099", contactHandle: "leadujibaru", returnTo: "/marketing/leads" })); } catch { /* redirect */ }
    const l5 = await one(db.select().from(schema.leads).where(eq(schema.leads.id, leadId)));
    check("lead ubah kontak: WA+username tersimpan", l5?.phone === "081211100099" && l5?.contactHandle === "leadujibaru", JSON.stringify(l5));

    await AL.verifyLead(fd({ leadId, mode: "customer", customerId: "CUST-001" }));
    const l6 = await one(db.select().from(schema.leads).where(eq(schema.leads.id, leadId)));
    check("lead verifikasi ke customer lama: menempel+eksisting tersimpan", l6?.customerId === "CUST-001" && l6?.category === "eksisting" && l6?.verificationStatus === "terverifikasi");
  }
  {
    await A.createCustomer(fd({
      name: "Customer Uji Baru", contact: "Kontak Uji", phone: "081233344455", contactHandle: "@custuji",
      email: "cust@uji.id", address: "Jl Customer Uji 5", source: "Referral", referredByCustomerId: "CUST-REF", notes: "catatan customer uji",
    }));
    const cust = (await db.select().from(schema.customers)).find((c) => c.name === "Customer Uji Baru");
    check("customer buat: semua isian tersimpan",
      !!cust && cust.contact === "Kontak Uji" && cust.phone === "081233344455" && cust.contactHandle === "custuji" && cust.email === "cust@uji.id" && cust.address === "Jl Customer Uji 5" && cust.source === "Referral" && cust.referredByCustomerId === "CUST-REF" && cust.notes === "catatan customer uji",
      JSON.stringify(cust));
    try {
      await A.updateCustomer(fd({
        customerId: cust!.id, name: "Customer Uji Diedit", contact: "Kontak Edit", phone: "081299900011",
        contactHandle: "custedit", email: "edit@uji.id", address: "Jl Edit Uji 6", source: "WhatsApp",
        referredByCustomerId: "CUST-001", notes: "catatan edit uji",
      }));
    } catch { /* redirect */ }
    const cust2 = await one(db.select().from(schema.customers).where(eq(schema.customers.id, cust!.id)));
    check("customer edit: semua isian termasuk catatan tersimpan",
      cust2?.name === "Customer Uji Diedit" && cust2?.contact === "Kontak Edit" && cust2?.phone === "081299900011" && cust2?.contactHandle === "custedit" && cust2?.email === "edit@uji.id" && cust2?.address === "Jl Edit Uji 6" && cust2?.source === "WhatsApp" && cust2?.referredByCustomerId === "CUST-001" && cust2?.notes === "catatan edit uji",
      JSON.stringify(cust2));
  }

  // ── Member, Voucher, Harga ───────────────────────────────────────────
  console.log("\n[Marketing › Member & Voucher]");
  {
    await AM.createMemberForm(fd({ customerId: "CUST-002" }));
    const m = (await db.select().from(schema.members)).find((x) => x.customerId === "CUST-002");
    check("member aktifkan: tersimpan", !!m && m.tier === "Regular");
    await AM.createVoucher(fd({ code: "ujihemat25", name: "Voucher Uji 25", type: "persen", value: 25, minSpend: 500000, expiresAt: "2027-12-31", maxUses: 7 }));
    const v = (await db.select().from(schema.vouchers)).find((x) => x.code === "UJIHEMAT25");
    check("voucher buat: kode/nama/jenis/nilai/min/kadaluarsa/kuota tersimpan",
      !!v && v.name === "Voucher Uji 25" && v.type === "persen" && v.value === 25 && v.minSpend === 500000 && v.expiresAt === "2027-12-31" && v.maxUses === 7 && v.active, JSON.stringify(v));
    await AM.toggleVoucher(fd({ voucherId: v!.id, active: "false" }));
    const v2 = await one(db.select().from(schema.vouchers).where(eq(schema.vouchers.id, v!.id)));
    check("voucher nonaktifkan: tersimpan", v2?.active === false);
    await AM.setMemberPrice(fd({ productId: "PRD-UJI", tier: "Gold", price: 876500 }));
    const mp = (await db.select().from(schema.memberPrices)).find((x) => x.productId === "PRD-UJI" && x.tier === "Gold");
    check("harga member: tersimpan", mp?.price === 876500);
    await AM.setMemberPrice(fd({ productId: "PRD-UJI", tier: "Gold", price: 865400 }));
    const mp2 = (await db.select().from(schema.memberPrices)).filter((x) => x.productId === "PRD-UJI" && x.tier === "Gold");
    check("harga member ubah: menimpa tidak dobel", mp2.length === 1 && mp2[0].price === 865400);
    await AM.setQtyPrice(fd({ productId: "PRD-UJI", minQty: 13, price: 765400 }));
    const qp = (await db.select().from(schema.qtyPrices)).find((x) => x.productId === "PRD-UJI" && x.minQty === 13);
    check("harga quantity: tersimpan", qp?.price === 765400);
    await AM.deleteMemberPrice(fd({ id: mp!.id }));
    await AM.deleteQtyPrice(fd({ id: qp!.id }));
    const mpGone = (await db.select().from(schema.memberPrices)).find((x) => x.id === mp!.id);
    const qpGone = (await db.select().from(schema.qtyPrices)).find((x) => x.id === qp!.id);
    check("harga member/quantity hapus: terhapus", !mpGone && !qpGone);
  }

  // ── Quotation → Sales Order → Pengiriman → Piutang ───────────────────
  console.log("\n[Marketing › Quotation, Sales Order, Pengiriman, Piutang]");
  let soId = "";
  {
    await A.createQuotation(fd({
      customerId: "CUST-001", salesEmployeeId: "EMP-SALES", item0_product: "PRD-UJI", item0_qty: 3, item0_price: 950000,
      channel: "WhatsApp", validUntil: "2027-04-04", notes: "catatan quotation uji", voucherCode: "HEMATUJI", pointsToUse: 10,
    }));
    const q = (await db.select().from(schema.quotations)).find((x) => x.notes === "catatan quotation uji");
    const qItems = q ? (await db.select().from(schema.quotationItems)).filter((i) => i.quotationId === q.id) : [];
    check("quotation buat: customer/sales/item/channel/berlaku/catatan tersimpan, voucher+poin terpakai",
      !!q && q.customerId === "CUST-001" && q.salesEmployeeId === "EMP-SALES" && q.channel === "WhatsApp" && q.validUntil === "2027-04-04" &&
      qItems.length === 1 && qItems[0].qty === 3 && qItems[0].price === 950000 && q.total === 3 * 950000 - 50000 - 1000,
      JSON.stringify({ q, qItems }));
    await A.setQuotationStatus(q!.id, "disetujui");
    const q2 = await one(db.select().from(schema.quotations).where(eq(schema.quotations.id, q!.id)));
    check("quotation setujui: status tersimpan", q2?.status === "disetujui");
    const r = await A.createSalesOrder(q!.id, "EMP-SALES");
    soId = r.salesOrderId ?? "";
    const so = await one(db.select().from(schema.salesOrders).where(eq(schema.salesOrders.id, soId)));
    check("sales order dari quotation: tersimpan", r.ok && !!so && so.customerId === "CUST-001" && so.total === q!.total, JSON.stringify(r));
    await A.setSalesOrderStatus(soId, "diproses");
    const so2 = await one(db.select().from(schema.salesOrders).where(eq(schema.salesOrders.id, soId)));
    check("sales order status: tersimpan", so2?.status === "diproses");

    await A.createDelivery(soId);
    const del = (await db.select().from(schema.deliveries)).find((d) => d.salesOrderId === soId);
    check("pengiriman buat: tersimpan", !!del && del.status === "disiapkan");
    const conf = await A.confirmDelivery(del!.id);
    const del2 = await one(db.select().from(schema.deliveries).where(eq(schema.deliveries.id, del!.id)));
    const inv = (await db.select().from(schema.receivables)).find((x) => x.salesOrderId === soId);
    check("pengiriman konfirmasi: diterima+faktur piutang terbentuk", conf.ok && del2?.status === "diterima" && !!inv && inv.amount === q!.total, JSON.stringify({ conf, inv }));

    await A.recordReceivablePayment(fd({ invoiceId: inv!.id, amount: 1000000 }));
    const inv2 = await one(db.select().from(schema.receivables).where(eq(schema.receivables.id, inv!.id)));
    check("piutang bayar sebagian: paid tersimpan", inv2?.paid === 1000000 && inv2?.status === "belum_lunas");
  }

  // ── Supplier, PO, terima, hutang ─────────────────────────────────────
  console.log("\n[Produksi/Purchasing › Supplier, PO, Hutang]");
  let poId = "";
  {
    await A.createSupplier(fd({
      name: "Supplier Uji Baru", contact: "Kontak Supplier", phone: "081255566677", email: "sup@uji.id",
      address: "Jl Supplier Uji 7", leadTimeDays: 9, notes: "catatan supplier uji",
    }));
    const sup = (await db.select().from(schema.suppliers)).find((s) => s.name === "Supplier Uji Baru");
    check("supplier buat: semua isian handler tersimpan",
      !!sup && sup.contact === "Kontak Supplier" && sup.phone === "081255566677" && sup.email === "sup@uji.id" && sup.address === "Jl Supplier Uji 7" && sup.leadTimeDays === 9 && sup.notes === "catatan supplier uji",
      JSON.stringify(sup));
    await A.createPurchaseOrder(fd({ supplierId: sup!.id, item0_product: "BHN-UJI", item0_qty: 10, item0_price: 210000, dueDate: "2027-05-05" }));
    const po = (await db.select().from(schema.purchaseOrders)).find((p) => p.supplierId === sup!.id);
    poId = po?.id ?? "";
    const poItems = po ? (await db.select().from(schema.purchaseOrderItems)).filter((i) => i.purchaseOrderId === po.id) : [];
    check("PO buat: supplier/item/jatuh tempo/total tersimpan",
      !!po && po.dueDate === "2027-05-05" && po.total === 2100000 && poItems.length === 1 && poItems[0].qty === 10 && poItems[0].price === 210000,
      JSON.stringify({ po, poItems }));
    const stockBefore = (await db.select().from(schema.stockItems)).find((s) => s.productId === "BHN-UJI")?.qty ?? 0;
    await A.receivePurchaseOrder(poId);
    const po2 = await one(db.select().from(schema.purchaseOrders).where(eq(schema.purchaseOrders.id, poId)));
    const stockAfter = (await db.select().from(schema.stockItems)).find((s) => s.productId === "BHN-UJI")?.qty ?? 0;
    const ap = (await db.select().from(schema.payables)).find((p) => p.purchaseOrderId === poId);
    check("PO terima: status+stok masuk+hutang terbentuk", po2?.status === "diterima" && stockAfter === stockBefore + 10 && !!ap, JSON.stringify({ po2, stockBefore, stockAfter, ap }));
    await A.recordPayablePayment(fd({ payableId: ap!.id, amount: 500000 }));
    const ap2 = await one(db.select().from(schema.payables).where(eq(schema.payables.id, ap!.id)));
    check("hutang bayar sebagian: paid tersimpan", ap2?.paid === 500000);
  }

  // ── Retur penjualan & pembelian (form) ───────────────────────────────
  console.log("\n[Retur Penjualan & Pembelian]");
  {
    const r = await AR.createSalesReturn({ salesOrderId: soId, items: [{ productId: "PRD-UJI", qty: 1, price: 1, condition: "rusak" }], reason: "alasan retur uji", refundMethod: "kredit" });
    const ret = r.id ? await one(db.select().from(schema.salesReturns).where(eq(schema.salesReturns.id, r.id))) : undefined;
    const retItems = r.id ? (await db.select().from(schema.salesReturnItems)).filter((i) => i.returnId === r.id) : [];
    check("retur penjualan buat: alasan/metode/kondisi tersimpan (harga snapshot asal)",
      r.ok && ret?.reason === "alasan retur uji" && ret?.refundMethod === "kredit" && retItems[0]?.condition === "rusak" && retItems[0]?.price === 950000,
      JSON.stringify({ r, ret, retItems }));
    const r2 = await AR.createPurchaseReturn({ purchaseOrderId: poId, items: [{ productId: "BHN-UJI", qty: 2, price: 1 }], reason: "alasan retur beli uji" });
    const ret2 = r2.id ? await one(db.select().from(schema.purchaseReturns).where(eq(schema.purchaseReturns.id, r2.id))) : undefined;
    check("retur pembelian buat: alasan+total snapshot tersimpan", r2.ok && ret2?.reason === "alasan retur beli uji" && ret2?.total === 420000, JSON.stringify({ r2, ret2 }));
  }

  // ── POS ──────────────────────────────────────────────────────────────
  console.log("\n[Marketing › POS Kasir]");
  {
    const open = await AP.openShift(321000);
    const shift = open.shiftId ? await one(db.select().from(schema.posShifts).where(eq(schema.posShifts.id, open.shiftId))) : undefined;
    check("POS buka shift: modal awal tersimpan", open.ok && shift?.openingCash === 321000, JSON.stringify(open));
    const sale = await AP.createPosSale({
      items: [{ productId: "PRD-UJI", qty: 2 }], salesSelection: "EMP-SALES", customerId: "CUST-001",
      paymentMethod: "transfer", voucherCode: "HEMATUJI", pointsToUse: 5, shiftId: open.shiftId,
    });
    const pos = sale.ok ? await one(db.select().from(schema.posSales).where(eq(schema.posSales.id, sale.posSaleId))) : undefined;
    check("POS jual: customer/sales/metode/total tersimpan",
      sale.ok && pos?.customerId === "CUST-001" && pos?.salesEmployeeId === "EMP-SALES" && pos?.paymentMethod === "transfer",
      JSON.stringify({ sale, pos }));
    const close = await AP.closeShift(open.shiftId!, 321000);
    const shift2 = await one(db.select().from(schema.posShifts).where(eq(schema.posShifts.id, open.shiftId!)));
    check("POS tutup shift: hitungan kas tersimpan", close.ok && shift2?.status === "tutup" && shift2?.countedCash === 321000, JSON.stringify({ close, shift2 }));
  }

  // ── Produksi: Produk, Stok, Rencana, WO, QC ──────────────────────────
  console.log("\n[Produksi › Produk, Stok, Rencana, WO, QC]");
  {
    await A.createProduct(fd({ id: "prd-uji-baru", name: "Produk Uji Baru", type: "bahan", unit: "rim", salePrice: 123000, costPrice: 45600, incomeStreamId: "STR-UJI", minStock: 8, notes: "catatan produk uji" }));
    const p = await one(db.select().from(schema.products).where(eq(schema.products.id, "PRD-UJI-BARU")));
    check("produk buat: kode/nama/jenis/satuan/harga/HPP/stream/min stok/catatan tersimpan",
      !!p && p.name === "Produk Uji Baru" && p.type === "bahan" && p.unit === "rim" && p.salePrice === 123000 && p.costPrice === 45600 && p.incomeStreamId === "STR-UJI" && p.minStock === 8 && p.notes === "catatan produk uji",
      JSON.stringify(p));
    const rTax = await AI.updateProductTax("PRD-UJI-BARU", "899777666555", "bebas_ppn", true);
    const p2 = await one(db.select().from(schema.products).where(eq(schema.products.id, "PRD-UJI-BARU")));
    check("produk barcode/pajak/serialized: tersimpan", rTax.ok && p2?.barcode === "899777666555" && p2?.taxClass === "bebas_ppn" && p2?.isSerialized === true);

    const before = (await db.select().from(schema.stockItems)).filter((s) => s.productId === "PRD-UJI");
    const rTr = await AI.transferStockAction("PRD-UJI", 5, "Gudang Utama", "Gudang Cabang Uji");
    const after = (await db.select().from(schema.stockItems)).filter((s) => s.productId === "PRD-UJI");
    check("stok transfer antar gudang: qty pindah tersimpan",
      rTr.ok && after.find((s) => s.warehouse === "Gudang Cabang Uji")?.qty === 5 &&
      (after.find((s) => s.warehouse === "Gudang Utama")?.qty ?? 0) === (before.find((s) => s.warehouse === "Gudang Utama")?.qty ?? 0) - 5,
      JSON.stringify({ rTr, before, after }));

    await A.adjustStockAction(fd({ productId: "PRD-UJI", qtyChange: 4, reason: "opname uji audit" }));
    const appr = (await db.select().from(schema.approvals)).find((a) => a.type === "penyesuaian_stok");
    check("stok penyesuaian: permintaan approval+payload tersimpan", !!appr && JSON.stringify(appr.payload).includes("opname uji audit"), JSON.stringify(appr));
    const stockBeforeAppr = (await db.select().from(schema.stockItems)).filter((s) => s.productId === "PRD-UJI").reduce((s, x) => s + x.qty, 0);
    const dec = await AA.decideApprovalAction(fd({ approvalId: appr!.id, decision: "disetujui" }));
    const stockAfterAppr = (await db.select().from(schema.stockItems)).filter((s) => s.productId === "PRD-UJI").reduce((s, x) => s + x.qty, 0);
    check("approval penyesuaian disetujui: stok benar-benar berubah", dec.ok && stockAfterAppr === stockBeforeAppr + 4, JSON.stringify({ dec, stockBeforeAppr, stockAfterAppr }));

    await A.createProductionPlan(fd({ productId: "PRD-UJI", qty: 17, week: "2027-W07" }));
    const plan = (await db.select().from(schema.productionPlans)).find((x) => x.week === "2027-W07");
    check("rencana produksi: produk/qty/minggu tersimpan", !!plan && plan.productId === "PRD-UJI" && plan.qty === 17);

    await A.createWorkOrder(fd({ salesOrderId: soId, productId: "PRD-UJI", qtyTarget: 6, dueDate: "2027-06-06" }));
    const wo = (await db.select().from(schema.workOrders)).find((w) => w.dueDate === "2027-06-06");
    check("work order buat: SO/produk/target/tenggat tersimpan", !!wo && wo.salesOrderId === soId && wo.productId === "PRD-UJI" && wo.qtyTarget === 6, JSON.stringify(wo));
    await A.setWorkOrderStatus(wo!.id, "berjalan");
    const wo2 = await one(db.select().from(schema.workOrders).where(eq(schema.workOrders.id, wo!.id)));
    check("work order status berjalan: tersimpan", wo2?.status === "berjalan");
    await A.finishWorkOrder(wo!.id, 6);
    const wo3 = await one(db.select().from(schema.workOrders).where(eq(schema.workOrders.id, wo!.id)));
    check("work order selesai: qtyDone+status tersimpan", wo3?.status === "selesai" && wo3?.qtyDone === 6, JSON.stringify(wo3));

    await A.recordQc(fd({ workOrderId: wo!.id, qtyPass: 4, qtyRework: 1, qtyReject: 1, notes: "catatan QC uji" }));
    const qc = (await db.select().from(schema.qcChecks)).find((x) => x.workOrderId === wo!.id);
    check("QC catat: lolos/rework/reject/catatan tersimpan", !!qc && qc.qtyPass === 4 && qc.qtyRework === 1 && qc.qtyReject === 1 && qc.notes === "catatan QC uji", JSON.stringify(qc));
  }

  // ── Finansial ────────────────────────────────────────────────────────
  console.log("\n[Finansial › COA, Jurnal, Kas, Anggaran, Pendapatan Lain, Pajak, Tutup Buku]");
  {
    await A.createAccount(fd({ code: "1199", name: "Akun Uji Audit", groupId: "1xxxx", normalBalance: "kredit" }));
    const acc = (await db.select().from(schema.chartOfAccounts)).find((a) => a.code === "1199");
    check("COA buat: kode/nama/grup/saldo normal tersimpan", !!acc && acc.name === "Akun Uji Audit" && acc.groupCode === "1xxxx" && acc.normal === "kredit", JSON.stringify(acc));

    const jm = await A.createManualJournal(fd({ date: "2027-01-15", description: "Jurnal manual uji audit", line0_account: "1199", line0_debit: 135000, line0_kredit: 0, line1_account: "4301", line1_debit: 0, line1_kredit: 135000 }));
    const je = (await db.select().from(schema.journalEntries)).find((j) => j.description === "Jurnal manual uji audit");
    const jl = je ? (await db.select().from(schema.journalLines)).filter((l) => l.entryId === je.id) : [];
    check("jurnal manual: tanggal/keterangan/baris debit-kredit tersimpan", jm.ok && !!je && je.date === "2027-01-15" && jl.length === 2 && jl.reduce((s, l) => s + l.debit, 0) === 135000, JSON.stringify({ jm, je, jl }));

    // Kas manual lewat rekening BANK: jurnal harus ke akun Bank (1102), bukan Kas (1101)
    const bankBefore = (await db.select().from(schema.cashAccounts)).find((a) => a.name === "Bank BCA")!.balance;
    await A.createCashTransaction(fd({ type: "masuk", accountName: "Bank BCA", amount: 246000, description: "kas bank uji audit" }));
    const ctx = (await db.select().from(schema.cashTransactions)).find((t) => t.description === "kas bank uji audit");
    const bankAfter = (await db.select().from(schema.cashAccounts)).find((a) => a.name === "Bank BCA")!.balance;
    const jeKas = ctx ? (await db.select().from(schema.journalEntries)).find((j) => j.id === ctx.refId) : undefined;
    const jlKas = jeKas ? (await db.select().from(schema.journalLines)).filter((l) => l.entryId === jeKas.id) : [];
    const coa = await db.select().from(schema.chartOfAccounts);
    const debitCodes = jlKas.filter((l) => l.debit > 0).map((l) => coa.find((a) => a.id === l.accountId)?.code);
    check("kas manual rekening Bank: transaksi+saldo bank+jurnal ke 1102 tersimpan",
      !!ctx && ctx.amount === 246000 && bankAfter === bankBefore + 246000 && debitCodes.includes("1102"),
      JSON.stringify({ ctx, bankBefore, bankAfter, debitCodes }));

    await A.createBudget(fd({ period: "2027-01", accountCode: "1199", amount: 987000 }));
    const bud = (await db.select().from(schema.budgets)).find((b) => b.period === "2027-01" && b.amount === 987000);
    check("anggaran: periode/akun/jumlah tersimpan", !!bud && bud.accountId === acc!.id, JSON.stringify(bud));

    const oi = await AL.createOtherIncome(fd({ description: "pendapatan lain uji audit", date: "2027-01-20", amount: 357000 }));
    const oiRow = (await db.select().from(schema.otherIncomeTransactions)).find((o) => o.description === "pendapatan lain uji audit");
    check("pendapatan lain-lain: keterangan/tanggal/jumlah+jurnal tersimpan", oi.ok && !!oiRow && oiRow.date === "2027-01-20" && oiRow.amount === 357000 && !!oiRow.journalEntryId, JSON.stringify({ oi, oiRow }));

    await db.insert(schema.taxInvoices).values({ companyId: 1, invoiceId: "INV-UJI", nomor: "010.000-26.99999999", dpp: 1000000, ppn: 110000, total: 1110000, date: "2027-01-15", status: "terbit" });
    const taxInv = (await db.select().from(schema.taxInvoices))[0];
    if (taxInv) {
      const rc = await ATax.cancelTaxInvoice(taxInv.id);
      const tax2 = await one(db.select().from(schema.taxInvoices).where(eq(schema.taxInvoices.id, taxInv.id)));
      check("pajak batalkan faktur: status tersimpan", rc.ok && tax2?.status === "dibatalkan", JSON.stringify(rc));
    } else {
      check("pajak batalkan faktur: ada faktur pajak dari transaksi uji", false, "tidak ada taxInvoices");
    }

    const close = await APer.closePeriodAction("2026-11");
    const closing = (await db.select().from(schema.periodClosings)).find((p) => p.period === "2026-11");
    check("tutup buku: periode terkunci tersimpan", close.ok && !!closing, JSON.stringify({ close, closing }));
    const reopen = await APer.reopenPeriodAction("2026-11", "alasan buka uji audit");
    const closing2 = (await db.select().from(schema.periodClosings)).find((p) => p.period === "2026-11");
    check("tutup buku buka kembali + alasan: tersimpan", reopen.ok && JSON.stringify(closing2).includes("alasan buka uji audit"), JSON.stringify({ reopen, closing2 }));
  }

  // ── HR ───────────────────────────────────────────────────────────────
  console.log("\n[HR › Karyawan, Absensi, Cuti, Payroll, Rekrutmen, Pelatihan]");
  {
    await A.createEmployee(fd({
      name: "Karyawan Uji Baru", position: "Operator Uji", department: "Produksi", roleName: "Staff / Umum",
      joinDate: "2027-01-03", salary: 4321000, phone: "081244455566", email: "kry@uji.id", isSales: "1",
    }));
    const emp = (await db.select().from(schema.employees)).find((e) => e.name === "Karyawan Uji Baru");
    check("karyawan buat: semua isian tersimpan",
      !!emp && emp.position === "Operator Uji" && emp.department === "Produksi" && emp.joinDate === "2027-01-03" && emp.salary === 4321000 && emp.phone === "081244455566" && emp.email === "kry@uji.id" && emp.isSales === true,
      JSON.stringify(emp));
    await A.setEmployeeSales(emp!.id, false);
    const emp2 = await one(db.select().from(schema.employees).where(eq(schema.employees.id, emp!.id)));
    check("karyawan tanda sales lepas: tersimpan", emp2?.isSales === false);
    await AL.setEmployeeTeam(fd({ employeeId: "EMP-SALES", salesTeam: "online" }));
    const emp3 = await one(db.select().from(schema.employees).where(eq(schema.employees.id, "EMP-SALES")));
    check("karyawan regu sales: tersimpan", emp3?.salesTeam === "online");

    await A.recordAttendance(fd({ employeeId: emp!.id, date: "2027-01-04", status: "terlambat", note: "catatan absen uji" }));
    const att = (await db.select().from(schema.attendance)).find((a) => a.employeeId === emp!.id);
    check("absensi catat: karyawan/tanggal/status/catatan tersimpan", !!att && att.date === "2027-01-04" && att.status === "terlambat" && att.note === "catatan absen uji", JSON.stringify(att));

    await A.createLeaveRequest(fd({ employeeId: emp!.id, reason: "alasan cuti uji", startDate: "2027-02-01", endDate: "2027-02-03" }));
    const leave = (await db.select().from(schema.leaveRequests)).find((l) => l.employeeId === emp!.id);
    check("cuti ajukan: alasan/tanggal/hari tersimpan", !!leave && leave.reason === "alasan cuti uji" && leave.startDate === "2027-02-01" && leave.endDate === "2027-02-03" && leave.days === 3, JSON.stringify(leave));
    await A.setLeaveStatus(leave!.id, "disetujui");
    const leave2 = await one(db.select().from(schema.leaveRequests).where(eq(schema.leaveRequests.id, leave!.id)));
    const emp4 = await one(db.select().from(schema.employees).where(eq(schema.employees.id, emp!.id)));
    check("cuti setujui: status+saldo cuti berkurang tersimpan", leave2?.status === "disetujui" && emp4?.leaveBalance === 9, JSON.stringify({ leave2, emp4 }));

    await A.createPayrollRun(fd({ period: "2027-01" }));
    const run = await one(db.select().from(schema.payrollRuns).where(eq(schema.payrollRuns.id, "PY-2027-01")));
    const lines = (await db.select().from(schema.payrollLines)).filter((l) => l.runId === "PY-2027-01");
    check("payroll buat: periode+baris karyawan+total tersimpan", !!run && run.period === "2027-01" && lines.length >= 3 && run.totalGross > 0, JSON.stringify({ run, n: lines.length }));
    await A.setPayrollStatus("PY-2027-01", "disetujui");
    const run2 = await one(db.select().from(schema.payrollRuns).where(eq(schema.payrollRuns.id, "PY-2027-01")));
    check("payroll setujui: status tersimpan", run2?.status === "disetujui");
    await A.payPayrollRun("PY-2027-01");
    const run3 = await one(db.select().from(schema.payrollRuns).where(eq(schema.payrollRuns.id, "PY-2027-01")));
    check("payroll bayar: status dibayar tersimpan", run3?.status === "dibayar");

    await A.createJobOpening(fd({ title: "Lowongan Uji Audit", department: "Marketing" }));
    const job = (await db.select().from(schema.jobOpenings)).find((j) => j.title === "Lowongan Uji Audit");
    check("rekrutmen lowongan: posisi/departemen tersimpan", !!job && job.department === "Marketing");

    await A.createTraining(fd({ employeeId: emp!.id, title: "Pelatihan Uji Audit", date: "2027-03-03", cost: 654000 }));
    const tr = (await db.select().from(schema.trainings)).find((t) => t.title === "Pelatihan Uji Audit");
    check("pelatihan: karyawan/judul/tanggal/biaya tersimpan", !!tr && tr.employeeId === emp!.id && tr.date === "2027-03-03" && tr.cost === 654000, JSON.stringify(tr));
  }

  // ── Target & Income Stream ───────────────────────────────────────────
  console.log("\n[Target Omzet & Income Stream]");
  {
    const yearFd: Record<string, string | number> = { year: 2027 };
    for (let i = 1; i <= 12; i++) { yearFd[`new_${i}`] = i * 1000000; yearFd[`existing_${i}`] = i * 2000000; }
    const r = await AT.saveYearTargets(fd(yearFd));
    const rows = (await db.select().from(schema.salesTargets)).filter((t) => t.period.startsWith("2027-") && (t.targetScope ?? "perusahaan") === "perusahaan");
    const jan = rows.find((t) => t.period === "2027-01");
    const dec = rows.find((t) => t.period === "2027-12");
    check("target grid setahun: 12 bulan New+Eksisting tersimpan", r.ok && rows.length === 12 && jan?.targetNew === 1000000 && jan?.targetExisting === 2000000 && dec?.targetNew === 12000000 && dec?.target === 36000000, JSON.stringify({ r, n: rows.length, jan, dec }));

    const split = await AT.updateTargetSplit(fd({ id: jan!.id, targetNew: 500000, targetExisting: 2500000 }));
    const jan2 = await one(db.select().from(schema.salesTargets).where(eq(schema.salesTargets.id, jan!.id)));
    check("target pembagian New/Eksisting: tersimpan", split.ok && jan2?.targetNew === 500000 && jan2?.targetExisting === 2500000, JSON.stringify(split));

    const rs = await AT.saveSalesTarget(fd({ employeeId: "EMP-SALES", period: "2027-01", targetNew: 111000, targetExisting: 222000 }));
    const st = (await db.select().from(schema.salesTargets)).find((t) => t.targetScope === "sales" && t.ownerEmployeeId === "EMP-SALES" && t.period === "2027-01");
    check("target per sales: tersimpan", rs.ok && st?.targetNew === 111000 && st?.targetExisting === 222000, JSON.stringify({ rs, st }));

    await AL.saveTeamTarget(fd({ period: "2027-01", team: "online", targetNew: 333000, targetExisting: 444000 }));
    const tt = (await db.select().from(schema.salesTargets)).find((t) => t.targetScope === "regu" && t.team === "online" && t.period === "2027-01");
    check("target regu: tersimpan", tt?.targetNew === 333000 && tt?.targetExisting === 444000, JSON.stringify(tt));

    const rStream = await AL.saveStreamTarget(fd({ period: "2027-01", streamId: "STR-UJI", targetNew: 100000, targetExisting: 200000 }));
    const strT = (await db.select().from(schema.streamTargets)).find((t) => t.streamId === "STR-UJI" && t.period === "2027-01");
    check("target stream: tersimpan", rStream.ok && strT?.targetNew === 100000 && strT?.targetExisting === 200000, JSON.stringify({ rStream, strT }));

    await AL.saveMarketingLeadTarget(fd({ period: "2027-01", targetNew: 31, targetExisting: 47 }));
    const mlt = (await db.select().from(schema.marketingLeadTargets)).find((t) => t.period === "2027-01");
    check("target lead marketing: New+Eksisting tersimpan", mlt?.targetNew === 31 && mlt?.targetExisting === 47, JSON.stringify(mlt));

    await AL.saveIncomeStream(fd({ name: "Stream Uji Baru", kind: "custom", active: "1" }));
    const stream = (await db.select().from(schema.incomeStreams)).find((s) => s.name === "Stream Uji Baru");
    check("income stream buat: nama/aktif tersimpan", !!stream && stream.active === true);
    await AL.saveIncomeStream(fd({ id: stream!.id, name: "Stream Uji Diedit", kind: "custom" }));
    const stream2 = await one(db.select().from(schema.incomeStreams).where(eq(schema.incomeStreams.id, stream!.id)));
    check("income stream edit+checkbox OFF: nama+nonaktif tersimpan", stream2?.name === "Stream Uji Diedit" && stream2?.active === false, JSON.stringify(stream2));

    await AL.setProductStream(fd({ productId: "BHN-UJI", incomeStreamId: "STR-UJI" }));
    const prod = await one(db.select().from(schema.products).where(eq(schema.products.id, "BHN-UJI")));
    check("produk petakan stream: tersimpan", prod?.incomeStreamId === "STR-UJI");
  }

  // ── Aset & Project ───────────────────────────────────────────────────
  console.log("\n[Aset & Project]");
  {
    await AL.createAsset(fd({
      name: "Mesin Uji Audit", code: "AST-UJI-1", purchaseOrderId: poId, purchaseDate: "2027-01-08",
      cost: 24000000, usefulLifeMonths: 48, location: "Gudang Uji", custodianEmployeeId: "EMP-OPS",
    }));
    const asset = (await db.select().from(schema.fixedAssets)).find((a) => a.code === "AST-UJI-1");
    check("aset buat: nama/kode/PO/tanggal/harga/umur/lokasi/penanggung jawab tersimpan",
      !!asset && asset.name === "Mesin Uji Audit" && asset.purchaseOrderId === poId && asset.purchaseDate === "2027-01-08" && asset.cost === 24000000 && asset.usefulLifeMonths === 48 && asset.location === "Gudang Uji" && asset.custodianEmployeeId === "EMP-OPS",
      JSON.stringify(asset));
    const maint = await AL.createAssetMaintenance(fd({
      assetId: asset!.id, date: "2027-01-09", technicianEmployeeId: "EMP-OPS", cost: 150000,
      partProductId: "BHN-UJI", partQty: 1, description: "perawatan uji audit",
    }));
    const maintRow = (await db.select().from(schema.assetMaintenance)).find((m) => m.description === "perawatan uji audit");
    const maintParts = maintRow ? (await db.select().from(schema.assetMaintenanceParts)).filter((p) => p.maintenanceId === maintRow.id) : [];
    check("aset perawatan: tanggal/teknisi/biaya/sparepart/keterangan tersimpan",
      maint.ok && !!maintRow && maintRow.date === "2027-01-09" && maintRow.technicianEmployeeId === "EMP-OPS" && maintRow.cost > 150000 && maintParts.length === 1 && maintParts[0].qty === 1,
      JSON.stringify({ maint, maintRow, maintParts }));
    const dep = await AL.runDepreciation(fd({ period: "2027-01" }));
    const asset2 = await one(db.select().from(schema.fixedAssets).where(eq(schema.fixedAssets.id, asset!.id)));
    check("aset depresiasi periode: nilai buku berkurang+periode tersimpan",
      dep.ok && asset2?.lastDepreciationPeriod === "2027-01" && (asset2?.bookValue ?? 0) === 24000000 - 500000,
      JSON.stringify({ dep, asset2 }));

    await AL.createProject(fd({
      name: "Proyek Uji Audit", customerId: "CUST-001", managerEmployeeId: "EMP-OPS",
      budget: 8880000, startDate: "2027-02-01", endDate: "2027-03-01", notes: "catatan proyek uji",
    }));
    const proj = (await db.select().from(schema.projects)).find((p) => p.name === "Proyek Uji Audit");
    check("proyek buat: semua isian tersimpan",
      !!proj && proj.customerId === "CUST-001" && proj.managerEmployeeId === "EMP-OPS" && proj.budget === 8880000 && proj.startDate === "2027-02-01" && proj.endDate === "2027-03-01" && proj.notes === "catatan proyek uji",
      JSON.stringify(proj));
    await AL.createProjectTask(fd({ projectId: proj!.id, title: "Tugas Uji Audit", assigneeEmployeeId: "EMP-SALES", dueDate: "2027-02-15" }));
    const task = (await db.select().from(schema.projectTasks)).find((t) => t.title === "Tugas Uji Audit");
    check("proyek tugas buat: judul/penanggung jawab/tenggat tersimpan", !!task && task.assigneeEmployeeId === "EMP-SALES" && task.dueDate === "2027-02-15", JSON.stringify(task));
    await AL.updateProjectTask(fd({ id: task!.id, status: "berjalan", progress: 65 }));
    const task2 = await one(db.select().from(schema.projectTasks).where(eq(schema.projectTasks.id, task!.id)));
    check("proyek tugas update: status+progres tersimpan", task2?.status === "berjalan" && task2?.progress === 65);
  }


  // ── Lead menang→customer, tempel customer, approval retur, pembalikan ─
  console.log("\n[Lead Menang, Approval Retur, Pembalikan]");
  {
    const ok = await A.createLead(fd({
      name: "Lead Menang Uji", phone: "081266677788", source: "WhatsApp", origin: "__bukan__",
      salesEmployeeId: "EMP-SALES", value: 2222000, notes: "siap menang uji",
    }));
    const lead = (await db.select().from(schema.leads)).find((l) => l.name === "Lead Menang Uji");
    await A.updateLeadStage(lead!.id, "menang");
    const conv = await A.convertLeadToCustomer(lead!.id);
    const lead2 = await one(db.select().from(schema.leads).where(eq(schema.leads.id, lead!.id)));
    const cust = lead2?.customerId ? await one(db.select().from(schema.customers).where(eq(schema.customers.id, lead2.customerId))) : undefined;
    check("lead menang jadi customer: ID customer lahir+menempel tersimpan", ok && conv.ok && !!cust && cust.phone === "081266677788", JSON.stringify({ conv, lead2, cust }));

    const ok2 = await A.createLead(fd({
      name: "Ibu Sari Uji", phone: "081200000002", source: "WhatsApp", origin: "__bukan__", salesEmployeeId: "__tanpa_sales__", notes: "order lagi uji",
    }));
    const leadB = (await db.select().from(schema.leads)).filter((l) => l.name === "Ibu Sari Uji").pop();
    check("lead customer lama: otomatis menempel ID eksisting", ok2 && leadB?.customerId === "CUST-001" && leadB?.category === "eksisting", JSON.stringify(leadB));

    // Approval retur penjualan yang dibuat di bagian retur -> setujui -> eksekusi
    const retAppr = (await db.select().from(schema.approvals)).find((a) => a.type === "retur" && a.status === "menunggu");
    const dec = retAppr ? await AA.decideApprovalAction(fd({ approvalId: retAppr.id, decision: "disetujui" })) : { ok: false };
    const retRow = retAppr ? (await db.select().from(schema.salesReturns)).find((r) => r.id === retAppr.refId) : undefined;
    check("approval retur disetujui: retur tereksekusi tersimpan", dec.ok && retRow?.status === "selesai", JSON.stringify({ dec, retRow }));

    // Pembalikan: void POS terakhir lewat ReversalButton action
    const ARv = await import("../src/app/actions-reversal");
    const posSale = (await db.select().from(schema.posSales)).pop();
    const prev = await ARv.previewReversalAction({ kind: "void_pos", refId: posSale!.id });
    const rv = await ARv.requestReversalAction({ kind: "void_pos", refId: posSale!.id, reason: "alasan void uji audit" });
    // Nilai besar -> menunggu approval; setujui lewat halaman Approval.
    if (rv.pendingApproval) {
      const appr = (await db.select().from(schema.approvals)).filter((a) => a.type === "pembalikan" && a.status === "menunggu").pop();
      if (appr) await AA.decideApprovalAction(fd({ approvalId: appr.id, decision: "disetujui" }));
    }
    const posAfter = await one(db.select().from(schema.posSales).where(eq(schema.posSales.id, posSale!.id)));
    check("pembalikan void POS: pratinjau+alasan+status batal tersimpan", prev.ok && rv.ok && posAfter?.status === "dibatalkan", JSON.stringify({ prev, rv, posAfter }));
  }

  console.log(`\n=== HASIL AUDIT FORM: ${passed} lulus, ${failed} gagal ===`);
  if (failures.length) { console.log("GAGAL:"); for (const f of failures) console.log(" - " + f); }
  process.exit(failed ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(2); });
