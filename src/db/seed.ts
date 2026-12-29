/**
 * Seed ERP 4 Pilar ke Neon.
 * Jalankan:  npx tsx --env-file=.env.local src/db/seed.ts
 *            (atau: npm run db:seed)
 * Membutuhkan DATABASE_URL di .env.local. TIDAK memakai drizzle-kit push --force.
 * Migrasi diterapkan dulu secara manual (lihat DEPLOY_CHECKLIST.md).
 * Idempotent: semua insert memakai onConflictDoNothing.
 */
import "dotenv/config";
import { db } from "./index";
import * as schema from "./schema";
import { CATALOG_MODULES, CATALOG_ROLES, defaultLevel } from "@/lib/catalog";
import { COA_SEED } from "@/lib/coa";
import seed from "./seed.json";

const COMPANY_ID = 1;

async function main() {
  if (!db) throw new Error("DATABASE_URL belum diisi di .env.local");

  // ── Perusahaan ────────────────────────────────────────────────────────
  await db
    .insert(schema.companies)
    .values({
      id: COMPANY_ID,
      name: seed.company.name,
      industry: seed.company.industry,
      stage: seed.company.stage,
      notes: seed.company.notes,
    })
    .onConflictDoNothing();

  // ── Modul + role + hak akses (dari katalog standar) ───────────────────
  const moduleIds = new Map<string, number>();
  for (const [i, m] of CATALOG_MODULES.entries()) {
    const rows = await db
      .insert(schema.modules)
      .values({
        companyId: COMPANY_ID,
        pillar: m.pillar,
        name: m.name,
        description: m.description,
        workflow: m.workflow,
        outputs: m.outputs,
        isStandard: true,
        enabled: true,
        sortOrder: i,
      })
      .onConflictDoNothing()
      .returning({ id: schema.modules.id });
    if (rows.length > 0) moduleIds.set(m.name, rows[0].id);
  }
  // Modul sudah ada (seed ulang): baca id-nya.
  if (moduleIds.size < CATALOG_MODULES.length) {
    const existing = await db.select().from(schema.modules);
    for (const m of existing) moduleIds.set(m.name, m.id);
  }

  const roleIds = new Map<string, number>();
  for (const [i, r] of CATALOG_ROLES.entries()) {
    const rows = await db
      .insert(schema.roles)
      .values({
        companyId: COMPANY_ID,
        name: r.name,
        description: r.description,
        isStandard: true,
        sortOrder: i,
      })
      .onConflictDoNothing()
      .returning({ id: schema.roles.id });
    if (rows.length > 0) roleIds.set(r.name, rows[0].id);
  }
  if (roleIds.size < CATALOG_ROLES.length) {
    const existing = await db.select().from(schema.roles);
    for (const r of existing) roleIds.set(r.name, r.id);
  }

  for (const m of CATALOG_MODULES) {
    for (const r of CATALOG_ROLES) {
      await db
        .insert(schema.permissions)
        .values({
          companyId: COMPANY_ID,
          roleId: roleIds.get(r.name)!,
          moduleId: moduleIds.get(m.name)!,
          level: defaultLevel(r.name, m.pillar, m.name),
        })
        .onConflictDoNothing();
    }
  }

  // ── COA ───────────────────────────────────────────────────────────────
  const accountIds = new Map<string, number>();
  for (const a of COA_SEED) {
    const rows = await db
      .insert(schema.chartOfAccounts)
      .values({
        companyId: COMPANY_ID,
        code: a.code,
        name: a.name,
        groupCode: a.groupCode,
        groupName: a.groupName,
        normal: a.normal,
        isActive: true,
      })
      .onConflictDoNothing()
      .returning({ id: schema.chartOfAccounts.id });
    if (rows.length > 0) accountIds.set(a.code, rows[0].id);
  }
  if (accountIds.size < COA_SEED.length) {
    const existing = await db.select().from(schema.chartOfAccounts);
    for (const a of existing) accountIds.set(a.code, a.id);
  }

  // ── Master data ───────────────────────────────────────────────────────
  for (const c of seed.customers) {
    await db
      .insert(schema.customers)
      .values({
        id: c.id,
        companyId: COMPANY_ID,
        name: c.name,
        contact: c.contact,
        phone: c.phone,
        email: c.email,
        address: c.address,
        source: c.source,
        notes: c.notes,
      })
      .onConflictDoNothing();
  }
  for (const s of seed.suppliers) {
    await db
      .insert(schema.suppliers)
      .values({
        id: s.id,
        companyId: COMPANY_ID,
        name: s.name,
        contact: s.contact,
        phone: s.phone,
        email: s.email,
        address: s.address,
        leadTimeDays: s.leadTimeDays,
        notes: s.notes,
      })
      .onConflictDoNothing();
  }
  for (const p of seed.products) {
    await db
      .insert(schema.products)
      .values({
        id: p.id,
        companyId: COMPANY_ID,
        name: p.name,
        type: p.type as "barang_jadi" | "bahan" | "jasa",
        unit: p.unit,
        salePrice: p.salePrice,
        costPrice: p.costPrice,
        avgCostPrice: String(p.costPrice),
        inventoryValue: 0,
        avgCostInitialized: false,
        minStock: p.minStock,
        notes: p.notes,
      })
      .onConflictDoNothing();
  }
  for (const b of seed.bom) {
    await db
      .insert(schema.billOfMaterials)
      .values({ companyId: COMPANY_ID, productId: b.productId, materialId: b.materialId, qty: b.qty })
      .onConflictDoNothing();
  }
  for (const s of seed.stock) {
    await db
      .insert(schema.stockItems)
      .values({ companyId: COMPANY_ID, productId: s.productId, warehouse: s.warehouse, qty: s.qty })
      .onConflictDoNothing();
  }
  for (const m of seed.stockMoves) {
    await db
      .insert(schema.stockMoves)
      .values({
        companyId: COMPANY_ID,
        productId: m.productId,
        type: m.type as "masuk" | "keluar",
        qty: m.qty,
        refType: m.refType,
        refId: m.refId,
        note: m.note,
      })
      .onConflictDoNothing();
  }
  for (const e of seed.employees) {
    await db
      .insert(schema.employees)
      .values({
        id: e.id,
        companyId: COMPANY_ID,
        name: e.name,
        position: e.position,
        department: e.department,
        roleName: e.roleName,
        joinDate: e.joinDate,
        status: e.status as "aktif" | "cuti" | "keluar",
        phone: e.phone,
        email: e.email,
        salary: e.salary,
        leaveBalance: e.leaveBalance,
      })
      .onConflictDoNothing();
  }

  // ── Marketing ─────────────────────────────────────────────────────────
  for (const c of seed.campaigns) {
    await db
      .insert(schema.campaigns)
      .values({
        id: c.id,
        companyId: COMPANY_ID,
        name: c.name,
        channel: c.channel,
        budget: c.budget,
        startDate: c.startDate,
        endDate: c.endDate,
        status: c.status,
      })
      .onConflictDoNothing();
  }
  for (const t of seed.salesTargets) {
    await db
      .insert(schema.salesTargets)
      .values({ companyId: COMPANY_ID, period: t.period, ownerName: t.ownerName, target: t.target })
      .onConflictDoNothing();
  }
  for (const l of seed.leads) {
    await db
      .insert(schema.leads)
      .values({
        id: l.id,
        companyId: COMPANY_ID,
        name: l.name,
        source: l.source,
        phone: l.phone,
        email: l.email,
        notes: l.notes,
        stage: l.stage as "baru" | "kualifikasi" | "penawaran" | "negosiasi" | "menang" | "kalah",
        value: l.value,
        campaignId: l.campaignId,
      })
      .onConflictDoNothing();
  }
  for (const q of seed.quotations) {
    await db
      .insert(schema.quotations)
      .values({
        id: q.id,
        companyId: COMPANY_ID,
        customerId: q.customerId,
        leadId: q.leadId,
        status: q.status as "draft" | "terkirim" | "disetujui" | "ditolak",
        validUntil: q.validUntil,
        total: q.total,
        notes: q.notes,
      })
      .onConflictDoNothing();
    for (const it of q.items) {
      await db
        .insert(schema.quotationItems)
        .values({
          quotationId: q.id,
          productId: it.productId,
          qty: it.qty,
          price: it.price,
          subtotal: it.qty * it.price,
        })
        .onConflictDoNothing();
    }
  }
  for (const so of seed.salesOrders) {
    await db
      .insert(schema.salesOrders)
      .values({
        id: so.id,
        companyId: COMPANY_ID,
        customerId: so.customerId,
        quotationId: so.quotationId,
        status: so.status as "baru" | "diproses" | "dikirim" | "selesai" | "dibatalkan",
        total: so.total,
        deliveryDate: so.deliveryDate,
      })
      .onConflictDoNothing();
    for (const it of so.items) {
      await db
        .insert(schema.salesOrderItems)
        .values({
          salesOrderId: so.id,
          productId: it.productId,
          qty: it.qty,
          price: it.price,
          subtotal: it.qty * it.price,
        })
        .onConflictDoNothing();
    }
  }

  // ── Produksi ──────────────────────────────────────────────────────────
  for (const po of seed.purchaseOrders) {
    await db
      .insert(schema.purchaseOrders)
      .values({
        id: po.id,
        companyId: COMPANY_ID,
        supplierId: po.supplierId,
        status: po.status as "draft" | "disetujui" | "diterima" | "dibatalkan",
        total: po.total,
        dueDate: po.dueDate,
      })
      .onConflictDoNothing();
    for (const it of po.items) {
      await db
        .insert(schema.purchaseOrderItems)
        .values({
          purchaseOrderId: po.id,
          productId: it.productId,
          qty: it.qty,
          price: it.price,
          subtotal: it.qty * it.price,
        })
        .onConflictDoNothing();
    }
  }
  for (const p of seed.productionPlans) {
    await db
      .insert(schema.productionPlans)
      .values({
        id: p.id,
        companyId: COMPANY_ID,
        productId: p.productId,
        qty: p.qty,
        week: p.week,
        status: p.status as "rencana" | "dijadwalkan" | "selesai",
      })
      .onConflictDoNothing();
  }
  for (const wo of seed.workOrders) {
    await db
      .insert(schema.workOrders)
      .values({
        id: wo.id,
        companyId: COMPANY_ID,
        salesOrderId: wo.salesOrderId,
        productId: wo.productId,
        qtyTarget: wo.qtyTarget,
        qtyDone: wo.qtyDone,
        status: wo.status as "baru" | "berjalan" | "selesai" | "dibatalkan",
        dueDate: wo.dueDate,
      })
      .onConflictDoNothing();
  }
  for (const q of seed.qcChecks) {
    await db
      .insert(schema.qcChecks)
      .values({
        companyId: COMPANY_ID,
        workOrderId: q.workOrderId,
        qtyPass: q.qtyPass,
        qtyRework: q.qtyRework,
        qtyReject: q.qtyReject,
        notes: q.notes,
      })
      .onConflictDoNothing();
  }
  for (const d of seed.deliveries) {
    await db
      .insert(schema.deliveries)
      .values({
        id: d.id,
        companyId: COMPANY_ID,
        salesOrderId: d.salesOrderId,
        status: d.status as "disiapkan" | "dikirim" | "diterima",
        deliveredAt: d.deliveredAt,
        notes: d.notes,
      })
      .onConflictDoNothing();
  }

  // ── Finansial ────────────────────────────────────────────────────────
  const cashIds = new Map<string, number>();
  for (const c of seed.cashAccounts) {
    const rows = await db
      .insert(schema.cashAccounts)
      .values({ companyId: COMPANY_ID, name: c.name, type: c.type as "kas" | "bank", balance: c.balance })
      .onConflictDoNothing()
      .returning({ id: schema.cashAccounts.id });
    if (rows.length > 0) cashIds.set(c.name, rows[0].id);
  }
  if (cashIds.size < seed.cashAccounts.length) {
    const existing = await db.select().from(schema.cashAccounts);
    for (const c of existing) cashIds.set(c.name, c.id);
  }
  for (const t of seed.cashTransactions) {
    await db
      .insert(schema.cashTransactions)
      .values({
        companyId: COMPANY_ID,
        accountId: cashIds.get(t.accountName)!,
        type: t.type as "masuk" | "keluar",
        amount: t.amount,
        description: t.description,
        refType: t.refType,
        refId: t.refId,
      })
      .onConflictDoNothing();
  }
  for (const r of seed.receivables) {
    await db
      .insert(schema.receivables)
      .values({
        id: r.id,
        companyId: COMPANY_ID,
        customerId: r.customerId,
        salesOrderId: r.salesOrderId,
        amount: r.amount,
        paid: r.paid,
        dueDate: r.dueDate,
        status: r.status as "belum_lunas" | "lunas",
      })
      .onConflictDoNothing();
  }
  for (const p of seed.payables) {
    await db
      .insert(schema.payables)
      .values({
        id: p.id,
        companyId: COMPANY_ID,
        supplierId: p.supplierId,
        purchaseOrderId: p.purchaseOrderId,
        amount: p.amount,
        paid: p.paid,
        dueDate: p.dueDate,
        status: p.status as "belum_lunas" | "lunas",
      })
      .onConflictDoNothing();
  }
  for (const b of seed.budgets) {
    await db
      .insert(schema.budgets)
      .values({ companyId: COMPANY_ID, period: b.period, accountId: accountIds.get(b.accountCode)!, amount: b.amount })
      .onConflictDoNothing();
  }
  for (const a of seed.fixedAssets) {
    await db
      .insert(schema.fixedAssets)
      .values({
        companyId: COMPANY_ID,
        name: a.name,
        purchaseDate: a.purchaseDate,
        cost: a.cost,
        usefulLifeMonths: a.usefulLifeMonths,
        bookValue: a.bookValue,
      })
      .onConflictDoNothing();
  }

  // Jurnal — dicek seimbang (debit = kredit) sebelum ditulis.
  for (const j of seed.journals) {
    const debit = j.lines.reduce((s, l) => s + l.debit, 0);
    const kredit = j.lines.reduce((s, l) => s + l.kredit, 0);
    if (debit !== kredit) throw new Error(`Jurnal ${j.id} tidak seimbang: debit ${debit} ≠ kredit ${kredit}`);
    await db
      .insert(schema.journalEntries)
      .values({
        id: j.id,
        companyId: COMPANY_ID,
        date: j.date,
        sourceType: j.sourceType,
        sourceId: j.sourceId,
        description: j.description,
        status: "posted",
      })
      .onConflictDoNothing();
    for (const l of j.lines) {
      await db
        .insert(schema.journalLines)
        .values({
          entryId: j.id,
          accountId: accountIds.get(l.account)!,
          debit: l.debit,
          kredit: l.kredit,
        })
        .onConflictDoNothing();
    }
  }

  // ── HR ────────────────────────────────────────────────────────────────
  for (const o of seed.jobOpenings) {
    await db
      .insert(schema.jobOpenings)
      .values({
        id: o.id,
        companyId: COMPANY_ID,
        title: o.title,
        department: o.department,
        status: o.status as "buka" | "tutup",
        applicantsCount: o.applicantsCount,
      })
      .onConflictDoNothing();
  }
  for (const a of seed.attendance) {
    await db
      .insert(schema.attendance)
      .values({
        companyId: COMPANY_ID,
        employeeId: a.employeeId,
        date: a.date,
        status: a.status as "hadir" | "terlambat" | "izin" | "sakit" | "cuti",
        note: a.note,
      })
      .onConflictDoNothing();
  }
  for (const l of seed.leaveRequests) {
    await db
      .insert(schema.leaveRequests)
      .values({
        companyId: COMPANY_ID,
        employeeId: l.employeeId,
        startDate: l.startDate,
        endDate: l.endDate,
        days: l.days,
        reason: l.reason,
        status: l.status as "menunggu" | "disetujui" | "ditolak",
      })
      .onConflictDoNothing();
  }
  for (const r of seed.payrollRuns) {
    await db
      .insert(schema.payrollRuns)
      .values({
        id: r.id,
        companyId: COMPANY_ID,
        period: r.period,
        status: r.status as "draft" | "disetujui" | "dibayar",
        totalGross: r.totalGross,
        totalNet: r.totalNet,
      })
      .onConflictDoNothing();
  }
  for (const l of seed.payrollLines) {
    await db
      .insert(schema.payrollLines)
      .values({ runId: l.runId, employeeId: l.employeeId, gross: l.gross, bpjs: l.bpjs, pph21: l.pph21, net: l.net })
      .onConflictDoNothing();
  }
  for (const k of seed.kpiScores) {
    await db
      .insert(schema.kpiScores)
      .values({
        companyId: COMPANY_ID,
        employeeId: k.employeeId,
        period: k.period,
        indicator: k.indicator,
        target: k.target,
        actual: k.actual,
        score: k.score,
      })
      .onConflictDoNothing();
  }
  for (const t of seed.trainings) {
    await db
      .insert(schema.trainings)
      .values({
        companyId: COMPANY_ID,
        employeeId: t.employeeId,
        title: t.title,
        date: t.date,
        cost: t.cost,
        status: t.status as "rencana" | "selesai",
      })
      .onConflictDoNothing();
  }
  for (const a of seed.auditLogs) {
    await db
      .insert(schema.auditLogs)
      .values({ companyId: COMPANY_ID, actor: a.actor, action: a.action, note: a.note })
      .onConflictDoNothing();
  }

  console.log(
    `Seed selesai: perusahaan "${seed.company.name}", ${CATALOG_MODULES.length} modul, ${CATALOG_ROLES.length} role, ` +
      `${COA_SEED.length} akun COA, ${seed.journals.length} jurnal (semua seimbang), ` +
      `${seed.customers.length} customer, ${seed.salesOrders.length} SO, ${seed.workOrders.length} WO, ` +
      `${seed.employees.length} karyawan.`,
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
