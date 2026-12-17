-- Urutan menu + matriks hak akses modul handbook (2026-12-17).
-- Terapkan manual: npx tsx --env-file=.env.local scripts/apply-migration.ts 0011_urutan-menu-hak-akses.sql
UPDATE "modules" SET "pillar" = 'marketing', "sort_order" = 1 WHERE "company_id" = 1 AND "name" = 'Lead & Pipeline';
--> statement-breakpoint
UPDATE "modules" SET "pillar" = 'marketing', "sort_order" = 41 WHERE "company_id" = 1 AND "name" = 'Pipeline Penjualan';
--> statement-breakpoint
UPDATE "modules" SET "pillar" = 'marketing', "sort_order" = 0 WHERE "company_id" = 1 AND "name" = 'Campaign & Promosi';
--> statement-breakpoint
UPDATE "modules" SET "pillar" = 'sales', "sort_order" = 5 WHERE "company_id" = 1 AND "name" = 'Quotation & Penawaran';
--> statement-breakpoint
UPDATE "modules" SET "pillar" = 'sales', "sort_order" = 6 WHERE "company_id" = 1 AND "name" = 'Sales Order & Kontrak';
--> statement-breakpoint
UPDATE "modules" SET "pillar" = 'sales', "sort_order" = 7 WHERE "company_id" = 1 AND "name" = 'Kasir POS';
--> statement-breakpoint
UPDATE "modules" SET "pillar" = 'sales', "sort_order" = 8 WHERE "company_id" = 1 AND "name" = 'Customer & After-Sales';
--> statement-breakpoint
UPDATE "modules" SET "pillar" = 'sales', "sort_order" = 9 WHERE "company_id" = 1 AND "name" = 'Member & Voucher';
--> statement-breakpoint
UPDATE "modules" SET "pillar" = 'sales', "sort_order" = 10 WHERE "company_id" = 1 AND "name" = 'Retur Penjualan';
--> statement-breakpoint
UPDATE "modules" SET "pillar" = 'sales', "sort_order" = 11 WHERE "company_id" = 1 AND "name" = 'Target & Laporan Penjualan';
--> statement-breakpoint
UPDATE "modules" SET "pillar" = 'purchasing', "sort_order" = 12 WHERE "company_id" = 1 AND "name" = 'Supplier & Purchasing';
--> statement-breakpoint
UPDATE "modules" SET "pillar" = 'purchasing', "sort_order" = 13 WHERE "company_id" = 1 AND "name" = 'Retur Pembelian';
--> statement-breakpoint
UPDATE "modules" SET "pillar" = 'produksi', "sort_order" = 15 WHERE "company_id" = 1 AND "name" = 'Master Produk & BOM';
--> statement-breakpoint
UPDATE "modules" SET "pillar" = 'inventory', "sort_order" = 14 WHERE "company_id" = 1 AND "name" = 'Inventory & Gudang';
--> statement-breakpoint
UPDATE "modules" SET "pillar" = 'produksi', "sort_order" = 16 WHERE "company_id" = 1 AND "name" = 'Perencanaan Produksi';
--> statement-breakpoint
UPDATE "modules" SET "pillar" = 'produksi', "sort_order" = 17 WHERE "company_id" = 1 AND "name" = 'Work Order / SPK';
--> statement-breakpoint
UPDATE "modules" SET "pillar" = 'produksi', "sort_order" = 18 WHERE "company_id" = 1 AND "name" = 'Quality Control';
--> statement-breakpoint
UPDATE "modules" SET "pillar" = 'logistik', "sort_order" = 19 WHERE "company_id" = 1 AND "name" = 'Pengiriman & Distribusi';
--> statement-breakpoint
UPDATE "modules" SET "pillar" = 'finansial', "sort_order" = 20 WHERE "company_id" = 1 AND "name" = 'Chart of Accounts (COA)';
--> statement-breakpoint
UPDATE "modules" SET "pillar" = 'finansial', "sort_order" = 21 WHERE "company_id" = 1 AND "name" = 'Jurnal Umum & Double-Entry';
--> statement-breakpoint
UPDATE "modules" SET "pillar" = 'finansial', "sort_order" = 22 WHERE "company_id" = 1 AND "name" = 'Kas & Bank';
--> statement-breakpoint
UPDATE "modules" SET "pillar" = 'finansial', "sort_order" = 23 WHERE "company_id" = 1 AND "name" = 'Piutang Usaha (AR)';
--> statement-breakpoint
UPDATE "modules" SET "pillar" = 'finansial', "sort_order" = 24 WHERE "company_id" = 1 AND "name" = 'Hutang Usaha (AP)';
--> statement-breakpoint
UPDATE "modules" SET "pillar" = 'finansial', "sort_order" = 25 WHERE "company_id" = 1 AND "name" = 'Budgeting & Kontrol Biaya';
--> statement-breakpoint
UPDATE "modules" SET "pillar" = 'finansial', "sort_order" = 26 WHERE "company_id" = 1 AND "name" = 'Aset Tetap & Penyusutan';
--> statement-breakpoint
UPDATE "modules" SET "pillar" = 'finansial', "sort_order" = 27 WHERE "company_id" = 1 AND "name" = 'Laporan Keuangan';
--> statement-breakpoint
UPDATE "modules" SET "pillar" = 'finansial', "sort_order" = 28 WHERE "company_id" = 1 AND "name" = 'Pajak & Faktur Pajak';
--> statement-breakpoint
UPDATE "modules" SET "pillar" = 'finansial', "sort_order" = 29 WHERE "company_id" = 1 AND "name" = 'Tutup Buku';
--> statement-breakpoint
UPDATE "modules" SET "pillar" = 'hr', "sort_order" = 30 WHERE "company_id" = 1 AND "name" = 'Data Karyawan & Struktur Organisasi';
--> statement-breakpoint
UPDATE "modules" SET "pillar" = 'hr', "sort_order" = 31 WHERE "company_id" = 1 AND "name" = 'Rekrutmen & Onboarding';
--> statement-breakpoint
UPDATE "modules" SET "pillar" = 'hr', "sort_order" = 32 WHERE "company_id" = 1 AND "name" = 'Absensi, Shift & Cuti';
--> statement-breakpoint
UPDATE "modules" SET "pillar" = 'hr', "sort_order" = 33 WHERE "company_id" = 1 AND "name" = 'Payroll & Kompensasi';
--> statement-breakpoint
UPDATE "modules" SET "pillar" = 'hr', "sort_order" = 34 WHERE "company_id" = 1 AND "name" = 'KPI & Penilaian Kinerja';
--> statement-breakpoint
UPDATE "modules" SET "pillar" = 'hr', "sort_order" = 35 WHERE "company_id" = 1 AND "name" = 'Training & Pengembangan';
--> statement-breakpoint
UPDATE "modules" SET "pillar" = 'hr', "sort_order" = 36 WHERE "company_id" = 1 AND "name" = 'Kontrak, SOP & Administrasi HR';
--> statement-breakpoint
UPDATE "modules" SET "pillar" = 'sales', "sort_order" = 3 WHERE "company_id" = 1 AND "name" = 'Pipeline & Follow-up';
--> statement-breakpoint
UPDATE "modules" SET "pillar" = 'sales', "sort_order" = 4 WHERE "company_id" = 1 AND "name" = 'Distribusi Target Omzet';
--> statement-breakpoint
UPDATE "modules" SET "pillar" = 'aset', "sort_order" = 37 WHERE "company_id" = 1 AND "name" = 'Asset & Maintenance';
--> statement-breakpoint
UPDATE "modules" SET "pillar" = 'project', "sort_order" = 38 WHERE "company_id" = 1 AND "name" = 'Project Management';
--> statement-breakpoint
UPDATE "modules" SET "pillar" = 'bi', "sort_order" = 39 WHERE "company_id" = 1 AND "name" = 'Business Intelligence';
--> statement-breakpoint
UPDATE "modules" SET "sort_order" = 40 WHERE "company_id" = 1 AND "name" = 'Pengguna';
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'penuh' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Owner' AND mo."company_id"=1 AND mo."name"='Lead & Pipeline' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'penuh' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Owner' AND mo."company_id"=1 AND mo."name"='Pipeline Penjualan' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'penuh' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Owner' AND mo."company_id"=1 AND mo."name"='Campaign & Promosi' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'penuh' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Owner' AND mo."company_id"=1 AND mo."name"='Quotation & Penawaran' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'penuh' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Owner' AND mo."company_id"=1 AND mo."name"='Sales Order & Kontrak' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'penuh' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Owner' AND mo."company_id"=1 AND mo."name"='Kasir POS' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'penuh' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Owner' AND mo."company_id"=1 AND mo."name"='Customer & After-Sales' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'penuh' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Owner' AND mo."company_id"=1 AND mo."name"='Member & Voucher' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'penuh' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Owner' AND mo."company_id"=1 AND mo."name"='Retur Penjualan' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'penuh' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Owner' AND mo."company_id"=1 AND mo."name"='Target & Laporan Penjualan' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'penuh' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Owner' AND mo."company_id"=1 AND mo."name"='Supplier & Purchasing' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'penuh' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Owner' AND mo."company_id"=1 AND mo."name"='Retur Pembelian' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'penuh' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Owner' AND mo."company_id"=1 AND mo."name"='Master Produk & BOM' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'penuh' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Owner' AND mo."company_id"=1 AND mo."name"='Inventory & Gudang' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'penuh' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Owner' AND mo."company_id"=1 AND mo."name"='Perencanaan Produksi' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'penuh' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Owner' AND mo."company_id"=1 AND mo."name"='Work Order / SPK' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'penuh' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Owner' AND mo."company_id"=1 AND mo."name"='Quality Control' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'penuh' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Owner' AND mo."company_id"=1 AND mo."name"='Pengiriman & Distribusi' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'approve' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Owner' AND mo."company_id"=1 AND mo."name"='Chart of Accounts (COA)' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'approve' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Owner' AND mo."company_id"=1 AND mo."name"='Jurnal Umum & Double-Entry' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'penuh' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Owner' AND mo."company_id"=1 AND mo."name"='Kas & Bank' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'penuh' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Owner' AND mo."company_id"=1 AND mo."name"='Piutang Usaha (AR)' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'penuh' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Owner' AND mo."company_id"=1 AND mo."name"='Hutang Usaha (AP)' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'penuh' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Owner' AND mo."company_id"=1 AND mo."name"='Budgeting & Kontrol Biaya' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'penuh' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Owner' AND mo."company_id"=1 AND mo."name"='Aset Tetap & Penyusutan' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'approve' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Owner' AND mo."company_id"=1 AND mo."name"='Laporan Keuangan' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'penuh' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Owner' AND mo."company_id"=1 AND mo."name"='Pajak & Faktur Pajak' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'penuh' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Owner' AND mo."company_id"=1 AND mo."name"='Tutup Buku' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'penuh' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Owner' AND mo."company_id"=1 AND mo."name"='Data Karyawan & Struktur Organisasi' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'penuh' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Owner' AND mo."company_id"=1 AND mo."name"='Rekrutmen & Onboarding' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'penuh' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Owner' AND mo."company_id"=1 AND mo."name"='Absensi, Shift & Cuti' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'approve' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Owner' AND mo."company_id"=1 AND mo."name"='Payroll & Kompensasi' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'penuh' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Owner' AND mo."company_id"=1 AND mo."name"='KPI & Penilaian Kinerja' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'penuh' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Owner' AND mo."company_id"=1 AND mo."name"='Training & Pengembangan' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'penuh' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Owner' AND mo."company_id"=1 AND mo."name"='Kontrak, SOP & Administrasi HR' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'penuh' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Owner' AND mo."company_id"=1 AND mo."name"='Pipeline & Follow-up' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'penuh' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Owner' AND mo."company_id"=1 AND mo."name"='Distribusi Target Omzet' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'penuh' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Owner' AND mo."company_id"=1 AND mo."name"='Asset & Maintenance' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'penuh' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Owner' AND mo."company_id"=1 AND mo."name"='Project Management' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'penuh' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Owner' AND mo."company_id"=1 AND mo."name"='Business Intelligence' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'penuh' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Owner' AND mo."company_id"=1 AND mo."name"='Pengguna' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'approve' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Direktur' AND mo."company_id"=1 AND mo."name"='Lead & Pipeline' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'approve' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Direktur' AND mo."company_id"=1 AND mo."name"='Pipeline Penjualan' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'approve' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Direktur' AND mo."company_id"=1 AND mo."name"='Campaign & Promosi' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'approve' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Direktur' AND mo."company_id"=1 AND mo."name"='Quotation & Penawaran' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'approve' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Direktur' AND mo."company_id"=1 AND mo."name"='Sales Order & Kontrak' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'approve' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Direktur' AND mo."company_id"=1 AND mo."name"='Kasir POS' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'approve' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Direktur' AND mo."company_id"=1 AND mo."name"='Customer & After-Sales' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'approve' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Direktur' AND mo."company_id"=1 AND mo."name"='Member & Voucher' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'approve' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Direktur' AND mo."company_id"=1 AND mo."name"='Retur Penjualan' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'approve' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Direktur' AND mo."company_id"=1 AND mo."name"='Target & Laporan Penjualan' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'approve' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Direktur' AND mo."company_id"=1 AND mo."name"='Supplier & Purchasing' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'approve' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Direktur' AND mo."company_id"=1 AND mo."name"='Retur Pembelian' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'approve' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Direktur' AND mo."company_id"=1 AND mo."name"='Master Produk & BOM' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'approve' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Direktur' AND mo."company_id"=1 AND mo."name"='Inventory & Gudang' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'approve' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Direktur' AND mo."company_id"=1 AND mo."name"='Perencanaan Produksi' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'approve' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Direktur' AND mo."company_id"=1 AND mo."name"='Work Order / SPK' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'approve' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Direktur' AND mo."company_id"=1 AND mo."name"='Quality Control' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'approve' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Direktur' AND mo."company_id"=1 AND mo."name"='Pengiriman & Distribusi' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'approve' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Direktur' AND mo."company_id"=1 AND mo."name"='Chart of Accounts (COA)' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'approve' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Direktur' AND mo."company_id"=1 AND mo."name"='Jurnal Umum & Double-Entry' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'approve' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Direktur' AND mo."company_id"=1 AND mo."name"='Kas & Bank' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'approve' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Direktur' AND mo."company_id"=1 AND mo."name"='Piutang Usaha (AR)' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'approve' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Direktur' AND mo."company_id"=1 AND mo."name"='Hutang Usaha (AP)' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'approve' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Direktur' AND mo."company_id"=1 AND mo."name"='Budgeting & Kontrol Biaya' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'approve' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Direktur' AND mo."company_id"=1 AND mo."name"='Aset Tetap & Penyusutan' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'approve' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Direktur' AND mo."company_id"=1 AND mo."name"='Laporan Keuangan' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'approve' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Direktur' AND mo."company_id"=1 AND mo."name"='Pajak & Faktur Pajak' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'approve' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Direktur' AND mo."company_id"=1 AND mo."name"='Tutup Buku' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'lihat' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Direktur' AND mo."company_id"=1 AND mo."name"='Data Karyawan & Struktur Organisasi' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'approve' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Direktur' AND mo."company_id"=1 AND mo."name"='Rekrutmen & Onboarding' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'approve' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Direktur' AND mo."company_id"=1 AND mo."name"='Absensi, Shift & Cuti' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'approve' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Direktur' AND mo."company_id"=1 AND mo."name"='Payroll & Kompensasi' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'approve' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Direktur' AND mo."company_id"=1 AND mo."name"='KPI & Penilaian Kinerja' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'approve' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Direktur' AND mo."company_id"=1 AND mo."name"='Training & Pengembangan' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'approve' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Direktur' AND mo."company_id"=1 AND mo."name"='Kontrak, SOP & Administrasi HR' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'approve' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Direktur' AND mo."company_id"=1 AND mo."name"='Pipeline & Follow-up' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'approve' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Direktur' AND mo."company_id"=1 AND mo."name"='Distribusi Target Omzet' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'approve' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Direktur' AND mo."company_id"=1 AND mo."name"='Asset & Maintenance' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'approve' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Direktur' AND mo."company_id"=1 AND mo."name"='Project Management' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'approve' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Direktur' AND mo."company_id"=1 AND mo."name"='Business Intelligence' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'penuh' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Direktur' AND mo."company_id"=1 AND mo."name"='Pengguna' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'kelola' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Manajer' AND mo."company_id"=1 AND mo."name"='Lead & Pipeline' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'kelola' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Manajer' AND mo."company_id"=1 AND mo."name"='Pipeline Penjualan' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'kelola' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Manajer' AND mo."company_id"=1 AND mo."name"='Campaign & Promosi' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'kelola' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Manajer' AND mo."company_id"=1 AND mo."name"='Quotation & Penawaran' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'kelola' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Manajer' AND mo."company_id"=1 AND mo."name"='Sales Order & Kontrak' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'kelola' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Manajer' AND mo."company_id"=1 AND mo."name"='Kasir POS' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'kelola' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Manajer' AND mo."company_id"=1 AND mo."name"='Customer & After-Sales' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'kelola' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Manajer' AND mo."company_id"=1 AND mo."name"='Member & Voucher' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'kelola' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Manajer' AND mo."company_id"=1 AND mo."name"='Retur Penjualan' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'lihat' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Manajer' AND mo."company_id"=1 AND mo."name"='Target & Laporan Penjualan' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'kelola' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Manajer' AND mo."company_id"=1 AND mo."name"='Supplier & Purchasing' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'kelola' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Manajer' AND mo."company_id"=1 AND mo."name"='Retur Pembelian' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'kelola' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Manajer' AND mo."company_id"=1 AND mo."name"='Master Produk & BOM' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'kelola' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Manajer' AND mo."company_id"=1 AND mo."name"='Inventory & Gudang' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'kelola' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Manajer' AND mo."company_id"=1 AND mo."name"='Perencanaan Produksi' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'kelola' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Manajer' AND mo."company_id"=1 AND mo."name"='Work Order / SPK' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'kelola' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Manajer' AND mo."company_id"=1 AND mo."name"='Quality Control' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'kelola' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Manajer' AND mo."company_id"=1 AND mo."name"='Pengiriman & Distribusi' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'lihat' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Manajer' AND mo."company_id"=1 AND mo."name"='Chart of Accounts (COA)' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'lihat' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Manajer' AND mo."company_id"=1 AND mo."name"='Jurnal Umum & Double-Entry' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'lihat' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Manajer' AND mo."company_id"=1 AND mo."name"='Kas & Bank' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'lihat' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Manajer' AND mo."company_id"=1 AND mo."name"='Piutang Usaha (AR)' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'lihat' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Manajer' AND mo."company_id"=1 AND mo."name"='Hutang Usaha (AP)' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'lihat' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Manajer' AND mo."company_id"=1 AND mo."name"='Budgeting & Kontrol Biaya' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'lihat' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Manajer' AND mo."company_id"=1 AND mo."name"='Aset Tetap & Penyusutan' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'lihat' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Manajer' AND mo."company_id"=1 AND mo."name"='Laporan Keuangan' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'lihat' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Manajer' AND mo."company_id"=1 AND mo."name"='Pajak & Faktur Pajak' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'lihat' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Manajer' AND mo."company_id"=1 AND mo."name"='Tutup Buku' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Manajer' AND mo."company_id"=1 AND mo."name"='Data Karyawan & Struktur Organisasi' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'kelola' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Manajer' AND mo."company_id"=1 AND mo."name"='Rekrutmen & Onboarding' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'kelola' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Manajer' AND mo."company_id"=1 AND mo."name"='Absensi, Shift & Cuti' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Manajer' AND mo."company_id"=1 AND mo."name"='Payroll & Kompensasi' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'kelola' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Manajer' AND mo."company_id"=1 AND mo."name"='KPI & Penilaian Kinerja' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'kelola' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Manajer' AND mo."company_id"=1 AND mo."name"='Training & Pengembangan' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'kelola' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Manajer' AND mo."company_id"=1 AND mo."name"='Kontrak, SOP & Administrasi HR' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'kelola' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Manajer' AND mo."company_id"=1 AND mo."name"='Pipeline & Follow-up' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'kelola' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Manajer' AND mo."company_id"=1 AND mo."name"='Distribusi Target Omzet' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'kelola' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Manajer' AND mo."company_id"=1 AND mo."name"='Asset & Maintenance' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'kelola' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Manajer' AND mo."company_id"=1 AND mo."name"='Project Management' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'kelola' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Manajer' AND mo."company_id"=1 AND mo."name"='Business Intelligence' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Manajer' AND mo."company_id"=1 AND mo."name"='Pengguna' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Finance & Akuntansi' AND mo."company_id"=1 AND mo."name"='Lead & Pipeline' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Finance & Akuntansi' AND mo."company_id"=1 AND mo."name"='Pipeline Penjualan' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Finance & Akuntansi' AND mo."company_id"=1 AND mo."name"='Campaign & Promosi' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Finance & Akuntansi' AND mo."company_id"=1 AND mo."name"='Quotation & Penawaran' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'lihat' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Finance & Akuntansi' AND mo."company_id"=1 AND mo."name"='Sales Order & Kontrak' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Finance & Akuntansi' AND mo."company_id"=1 AND mo."name"='Kasir POS' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Finance & Akuntansi' AND mo."company_id"=1 AND mo."name"='Customer & After-Sales' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Finance & Akuntansi' AND mo."company_id"=1 AND mo."name"='Member & Voucher' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Finance & Akuntansi' AND mo."company_id"=1 AND mo."name"='Retur Penjualan' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Finance & Akuntansi' AND mo."company_id"=1 AND mo."name"='Target & Laporan Penjualan' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'lihat' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Finance & Akuntansi' AND mo."company_id"=1 AND mo."name"='Supplier & Purchasing' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Finance & Akuntansi' AND mo."company_id"=1 AND mo."name"='Retur Pembelian' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Finance & Akuntansi' AND mo."company_id"=1 AND mo."name"='Master Produk & BOM' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Finance & Akuntansi' AND mo."company_id"=1 AND mo."name"='Inventory & Gudang' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Finance & Akuntansi' AND mo."company_id"=1 AND mo."name"='Perencanaan Produksi' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Finance & Akuntansi' AND mo."company_id"=1 AND mo."name"='Work Order / SPK' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Finance & Akuntansi' AND mo."company_id"=1 AND mo."name"='Quality Control' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'lihat' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Finance & Akuntansi' AND mo."company_id"=1 AND mo."name"='Pengiriman & Distribusi' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'kelola' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Finance & Akuntansi' AND mo."company_id"=1 AND mo."name"='Chart of Accounts (COA)' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'kelola' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Finance & Akuntansi' AND mo."company_id"=1 AND mo."name"='Jurnal Umum & Double-Entry' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'kelola' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Finance & Akuntansi' AND mo."company_id"=1 AND mo."name"='Kas & Bank' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'kelola' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Finance & Akuntansi' AND mo."company_id"=1 AND mo."name"='Piutang Usaha (AR)' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'kelola' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Finance & Akuntansi' AND mo."company_id"=1 AND mo."name"='Hutang Usaha (AP)' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'kelola' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Finance & Akuntansi' AND mo."company_id"=1 AND mo."name"='Budgeting & Kontrol Biaya' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'kelola' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Finance & Akuntansi' AND mo."company_id"=1 AND mo."name"='Aset Tetap & Penyusutan' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'kelola' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Finance & Akuntansi' AND mo."company_id"=1 AND mo."name"='Laporan Keuangan' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'kelola' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Finance & Akuntansi' AND mo."company_id"=1 AND mo."name"='Pajak & Faktur Pajak' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'kelola' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Finance & Akuntansi' AND mo."company_id"=1 AND mo."name"='Tutup Buku' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'lihat' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Finance & Akuntansi' AND mo."company_id"=1 AND mo."name"='Data Karyawan & Struktur Organisasi' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Finance & Akuntansi' AND mo."company_id"=1 AND mo."name"='Rekrutmen & Onboarding' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Finance & Akuntansi' AND mo."company_id"=1 AND mo."name"='Absensi, Shift & Cuti' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'approve' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Finance & Akuntansi' AND mo."company_id"=1 AND mo."name"='Payroll & Kompensasi' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Finance & Akuntansi' AND mo."company_id"=1 AND mo."name"='KPI & Penilaian Kinerja' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Finance & Akuntansi' AND mo."company_id"=1 AND mo."name"='Training & Pengembangan' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Finance & Akuntansi' AND mo."company_id"=1 AND mo."name"='Kontrak, SOP & Administrasi HR' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Finance & Akuntansi' AND mo."company_id"=1 AND mo."name"='Pipeline & Follow-up' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Finance & Akuntansi' AND mo."company_id"=1 AND mo."name"='Distribusi Target Omzet' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'kelola' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Finance & Akuntansi' AND mo."company_id"=1 AND mo."name"='Asset & Maintenance' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Finance & Akuntansi' AND mo."company_id"=1 AND mo."name"='Project Management' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'kelola' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Finance & Akuntansi' AND mo."company_id"=1 AND mo."name"='Business Intelligence' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Finance & Akuntansi' AND mo."company_id"=1 AND mo."name"='Pengguna' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='HRD' AND mo."company_id"=1 AND mo."name"='Lead & Pipeline' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='HRD' AND mo."company_id"=1 AND mo."name"='Pipeline Penjualan' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='HRD' AND mo."company_id"=1 AND mo."name"='Campaign & Promosi' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='HRD' AND mo."company_id"=1 AND mo."name"='Quotation & Penawaran' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='HRD' AND mo."company_id"=1 AND mo."name"='Sales Order & Kontrak' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='HRD' AND mo."company_id"=1 AND mo."name"='Kasir POS' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='HRD' AND mo."company_id"=1 AND mo."name"='Customer & After-Sales' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='HRD' AND mo."company_id"=1 AND mo."name"='Member & Voucher' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='HRD' AND mo."company_id"=1 AND mo."name"='Retur Penjualan' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='HRD' AND mo."company_id"=1 AND mo."name"='Target & Laporan Penjualan' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='HRD' AND mo."company_id"=1 AND mo."name"='Supplier & Purchasing' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='HRD' AND mo."company_id"=1 AND mo."name"='Retur Pembelian' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='HRD' AND mo."company_id"=1 AND mo."name"='Master Produk & BOM' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='HRD' AND mo."company_id"=1 AND mo."name"='Inventory & Gudang' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='HRD' AND mo."company_id"=1 AND mo."name"='Perencanaan Produksi' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='HRD' AND mo."company_id"=1 AND mo."name"='Work Order / SPK' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='HRD' AND mo."company_id"=1 AND mo."name"='Quality Control' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='HRD' AND mo."company_id"=1 AND mo."name"='Pengiriman & Distribusi' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='HRD' AND mo."company_id"=1 AND mo."name"='Chart of Accounts (COA)' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='HRD' AND mo."company_id"=1 AND mo."name"='Jurnal Umum & Double-Entry' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='HRD' AND mo."company_id"=1 AND mo."name"='Kas & Bank' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='HRD' AND mo."company_id"=1 AND mo."name"='Piutang Usaha (AR)' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='HRD' AND mo."company_id"=1 AND mo."name"='Hutang Usaha (AP)' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='HRD' AND mo."company_id"=1 AND mo."name"='Budgeting & Kontrol Biaya' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='HRD' AND mo."company_id"=1 AND mo."name"='Aset Tetap & Penyusutan' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='HRD' AND mo."company_id"=1 AND mo."name"='Laporan Keuangan' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='HRD' AND mo."company_id"=1 AND mo."name"='Pajak & Faktur Pajak' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='HRD' AND mo."company_id"=1 AND mo."name"='Tutup Buku' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'kelola' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='HRD' AND mo."company_id"=1 AND mo."name"='Data Karyawan & Struktur Organisasi' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'kelola' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='HRD' AND mo."company_id"=1 AND mo."name"='Rekrutmen & Onboarding' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'kelola' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='HRD' AND mo."company_id"=1 AND mo."name"='Absensi, Shift & Cuti' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'kelola' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='HRD' AND mo."company_id"=1 AND mo."name"='Payroll & Kompensasi' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'kelola' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='HRD' AND mo."company_id"=1 AND mo."name"='KPI & Penilaian Kinerja' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'kelola' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='HRD' AND mo."company_id"=1 AND mo."name"='Training & Pengembangan' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'kelola' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='HRD' AND mo."company_id"=1 AND mo."name"='Kontrak, SOP & Administrasi HR' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='HRD' AND mo."company_id"=1 AND mo."name"='Pipeline & Follow-up' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='HRD' AND mo."company_id"=1 AND mo."name"='Distribusi Target Omzet' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='HRD' AND mo."company_id"=1 AND mo."name"='Asset & Maintenance' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'kelola' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='HRD' AND mo."company_id"=1 AND mo."name"='Project Management' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='HRD' AND mo."company_id"=1 AND mo."name"='Business Intelligence' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'kelola' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='HRD' AND mo."company_id"=1 AND mo."name"='Pengguna' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'kelola' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Marketing & Sales' AND mo."company_id"=1 AND mo."name"='Lead & Pipeline' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'kelola' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Marketing & Sales' AND mo."company_id"=1 AND mo."name"='Pipeline Penjualan' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'kelola' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Marketing & Sales' AND mo."company_id"=1 AND mo."name"='Campaign & Promosi' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'kelola' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Marketing & Sales' AND mo."company_id"=1 AND mo."name"='Quotation & Penawaran' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'kelola' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Marketing & Sales' AND mo."company_id"=1 AND mo."name"='Sales Order & Kontrak' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'kelola' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Marketing & Sales' AND mo."company_id"=1 AND mo."name"='Kasir POS' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'kelola' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Marketing & Sales' AND mo."company_id"=1 AND mo."name"='Customer & After-Sales' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'kelola' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Marketing & Sales' AND mo."company_id"=1 AND mo."name"='Member & Voucher' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'kelola' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Marketing & Sales' AND mo."company_id"=1 AND mo."name"='Retur Penjualan' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'kelola' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Marketing & Sales' AND mo."company_id"=1 AND mo."name"='Target & Laporan Penjualan' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Marketing & Sales' AND mo."company_id"=1 AND mo."name"='Supplier & Purchasing' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Marketing & Sales' AND mo."company_id"=1 AND mo."name"='Retur Pembelian' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Marketing & Sales' AND mo."company_id"=1 AND mo."name"='Master Produk & BOM' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'lihat' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Marketing & Sales' AND mo."company_id"=1 AND mo."name"='Inventory & Gudang' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Marketing & Sales' AND mo."company_id"=1 AND mo."name"='Perencanaan Produksi' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Marketing & Sales' AND mo."company_id"=1 AND mo."name"='Work Order / SPK' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Marketing & Sales' AND mo."company_id"=1 AND mo."name"='Quality Control' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'lihat' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Marketing & Sales' AND mo."company_id"=1 AND mo."name"='Pengiriman & Distribusi' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Marketing & Sales' AND mo."company_id"=1 AND mo."name"='Chart of Accounts (COA)' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Marketing & Sales' AND mo."company_id"=1 AND mo."name"='Jurnal Umum & Double-Entry' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Marketing & Sales' AND mo."company_id"=1 AND mo."name"='Kas & Bank' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'lihat' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Marketing & Sales' AND mo."company_id"=1 AND mo."name"='Piutang Usaha (AR)' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Marketing & Sales' AND mo."company_id"=1 AND mo."name"='Hutang Usaha (AP)' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Marketing & Sales' AND mo."company_id"=1 AND mo."name"='Budgeting & Kontrol Biaya' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Marketing & Sales' AND mo."company_id"=1 AND mo."name"='Aset Tetap & Penyusutan' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Marketing & Sales' AND mo."company_id"=1 AND mo."name"='Laporan Keuangan' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Marketing & Sales' AND mo."company_id"=1 AND mo."name"='Pajak & Faktur Pajak' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Marketing & Sales' AND mo."company_id"=1 AND mo."name"='Tutup Buku' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Marketing & Sales' AND mo."company_id"=1 AND mo."name"='Data Karyawan & Struktur Organisasi' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Marketing & Sales' AND mo."company_id"=1 AND mo."name"='Rekrutmen & Onboarding' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Marketing & Sales' AND mo."company_id"=1 AND mo."name"='Absensi, Shift & Cuti' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Marketing & Sales' AND mo."company_id"=1 AND mo."name"='Payroll & Kompensasi' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Marketing & Sales' AND mo."company_id"=1 AND mo."name"='KPI & Penilaian Kinerja' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Marketing & Sales' AND mo."company_id"=1 AND mo."name"='Training & Pengembangan' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Marketing & Sales' AND mo."company_id"=1 AND mo."name"='Kontrak, SOP & Administrasi HR' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'kelola' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Marketing & Sales' AND mo."company_id"=1 AND mo."name"='Pipeline & Follow-up' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'kelola' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Marketing & Sales' AND mo."company_id"=1 AND mo."name"='Distribusi Target Omzet' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Marketing & Sales' AND mo."company_id"=1 AND mo."name"='Asset & Maintenance' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Marketing & Sales' AND mo."company_id"=1 AND mo."name"='Project Management' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'kelola' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Marketing & Sales' AND mo."company_id"=1 AND mo."name"='Business Intelligence' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Marketing & Sales' AND mo."company_id"=1 AND mo."name"='Pengguna' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Produksi & Gudang' AND mo."company_id"=1 AND mo."name"='Lead & Pipeline' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Produksi & Gudang' AND mo."company_id"=1 AND mo."name"='Pipeline Penjualan' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Produksi & Gudang' AND mo."company_id"=1 AND mo."name"='Campaign & Promosi' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Produksi & Gudang' AND mo."company_id"=1 AND mo."name"='Quotation & Penawaran' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'lihat' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Produksi & Gudang' AND mo."company_id"=1 AND mo."name"='Sales Order & Kontrak' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Produksi & Gudang' AND mo."company_id"=1 AND mo."name"='Kasir POS' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Produksi & Gudang' AND mo."company_id"=1 AND mo."name"='Customer & After-Sales' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Produksi & Gudang' AND mo."company_id"=1 AND mo."name"='Member & Voucher' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Produksi & Gudang' AND mo."company_id"=1 AND mo."name"='Retur Penjualan' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Produksi & Gudang' AND mo."company_id"=1 AND mo."name"='Target & Laporan Penjualan' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'kelola' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Produksi & Gudang' AND mo."company_id"=1 AND mo."name"='Supplier & Purchasing' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'kelola' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Produksi & Gudang' AND mo."company_id"=1 AND mo."name"='Retur Pembelian' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'kelola' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Produksi & Gudang' AND mo."company_id"=1 AND mo."name"='Master Produk & BOM' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'kelola' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Produksi & Gudang' AND mo."company_id"=1 AND mo."name"='Inventory & Gudang' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'kelola' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Produksi & Gudang' AND mo."company_id"=1 AND mo."name"='Perencanaan Produksi' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'kelola' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Produksi & Gudang' AND mo."company_id"=1 AND mo."name"='Work Order / SPK' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'kelola' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Produksi & Gudang' AND mo."company_id"=1 AND mo."name"='Quality Control' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'kelola' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Produksi & Gudang' AND mo."company_id"=1 AND mo."name"='Pengiriman & Distribusi' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Produksi & Gudang' AND mo."company_id"=1 AND mo."name"='Chart of Accounts (COA)' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Produksi & Gudang' AND mo."company_id"=1 AND mo."name"='Jurnal Umum & Double-Entry' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Produksi & Gudang' AND mo."company_id"=1 AND mo."name"='Kas & Bank' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Produksi & Gudang' AND mo."company_id"=1 AND mo."name"='Piutang Usaha (AR)' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Produksi & Gudang' AND mo."company_id"=1 AND mo."name"='Hutang Usaha (AP)' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Produksi & Gudang' AND mo."company_id"=1 AND mo."name"='Budgeting & Kontrol Biaya' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Produksi & Gudang' AND mo."company_id"=1 AND mo."name"='Aset Tetap & Penyusutan' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Produksi & Gudang' AND mo."company_id"=1 AND mo."name"='Laporan Keuangan' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Produksi & Gudang' AND mo."company_id"=1 AND mo."name"='Pajak & Faktur Pajak' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Produksi & Gudang' AND mo."company_id"=1 AND mo."name"='Tutup Buku' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Produksi & Gudang' AND mo."company_id"=1 AND mo."name"='Data Karyawan & Struktur Organisasi' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Produksi & Gudang' AND mo."company_id"=1 AND mo."name"='Rekrutmen & Onboarding' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Produksi & Gudang' AND mo."company_id"=1 AND mo."name"='Absensi, Shift & Cuti' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Produksi & Gudang' AND mo."company_id"=1 AND mo."name"='Payroll & Kompensasi' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Produksi & Gudang' AND mo."company_id"=1 AND mo."name"='KPI & Penilaian Kinerja' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Produksi & Gudang' AND mo."company_id"=1 AND mo."name"='Training & Pengembangan' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Produksi & Gudang' AND mo."company_id"=1 AND mo."name"='Kontrak, SOP & Administrasi HR' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Produksi & Gudang' AND mo."company_id"=1 AND mo."name"='Pipeline & Follow-up' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Produksi & Gudang' AND mo."company_id"=1 AND mo."name"='Distribusi Target Omzet' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'kelola' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Produksi & Gudang' AND mo."company_id"=1 AND mo."name"='Asset & Maintenance' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'kelola' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Produksi & Gudang' AND mo."company_id"=1 AND mo."name"='Project Management' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Produksi & Gudang' AND mo."company_id"=1 AND mo."name"='Business Intelligence' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Produksi & Gudang' AND mo."company_id"=1 AND mo."name"='Pengguna' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'lihat' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Staff / Umum' AND mo."company_id"=1 AND mo."name"='Lead & Pipeline' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Staff / Umum' AND mo."company_id"=1 AND mo."name"='Pipeline Penjualan' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Staff / Umum' AND mo."company_id"=1 AND mo."name"='Campaign & Promosi' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Staff / Umum' AND mo."company_id"=1 AND mo."name"='Quotation & Penawaran' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Staff / Umum' AND mo."company_id"=1 AND mo."name"='Sales Order & Kontrak' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Staff / Umum' AND mo."company_id"=1 AND mo."name"='Kasir POS' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Staff / Umum' AND mo."company_id"=1 AND mo."name"='Customer & After-Sales' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Staff / Umum' AND mo."company_id"=1 AND mo."name"='Member & Voucher' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Staff / Umum' AND mo."company_id"=1 AND mo."name"='Retur Penjualan' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Staff / Umum' AND mo."company_id"=1 AND mo."name"='Target & Laporan Penjualan' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Staff / Umum' AND mo."company_id"=1 AND mo."name"='Supplier & Purchasing' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Staff / Umum' AND mo."company_id"=1 AND mo."name"='Retur Pembelian' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Staff / Umum' AND mo."company_id"=1 AND mo."name"='Master Produk & BOM' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'lihat' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Staff / Umum' AND mo."company_id"=1 AND mo."name"='Inventory & Gudang' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Staff / Umum' AND mo."company_id"=1 AND mo."name"='Perencanaan Produksi' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Staff / Umum' AND mo."company_id"=1 AND mo."name"='Work Order / SPK' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Staff / Umum' AND mo."company_id"=1 AND mo."name"='Quality Control' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Staff / Umum' AND mo."company_id"=1 AND mo."name"='Pengiriman & Distribusi' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Staff / Umum' AND mo."company_id"=1 AND mo."name"='Chart of Accounts (COA)' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Staff / Umum' AND mo."company_id"=1 AND mo."name"='Jurnal Umum & Double-Entry' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Staff / Umum' AND mo."company_id"=1 AND mo."name"='Kas & Bank' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Staff / Umum' AND mo."company_id"=1 AND mo."name"='Piutang Usaha (AR)' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Staff / Umum' AND mo."company_id"=1 AND mo."name"='Hutang Usaha (AP)' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Staff / Umum' AND mo."company_id"=1 AND mo."name"='Budgeting & Kontrol Biaya' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Staff / Umum' AND mo."company_id"=1 AND mo."name"='Aset Tetap & Penyusutan' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Staff / Umum' AND mo."company_id"=1 AND mo."name"='Laporan Keuangan' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Staff / Umum' AND mo."company_id"=1 AND mo."name"='Pajak & Faktur Pajak' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Staff / Umum' AND mo."company_id"=1 AND mo."name"='Tutup Buku' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Staff / Umum' AND mo."company_id"=1 AND mo."name"='Data Karyawan & Struktur Organisasi' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Staff / Umum' AND mo."company_id"=1 AND mo."name"='Rekrutmen & Onboarding' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'kelola' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Staff / Umum' AND mo."company_id"=1 AND mo."name"='Absensi, Shift & Cuti' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Staff / Umum' AND mo."company_id"=1 AND mo."name"='Payroll & Kompensasi' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Staff / Umum' AND mo."company_id"=1 AND mo."name"='KPI & Penilaian Kinerja' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Staff / Umum' AND mo."company_id"=1 AND mo."name"='Training & Pengembangan' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Staff / Umum' AND mo."company_id"=1 AND mo."name"='Kontrak, SOP & Administrasi HR' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Staff / Umum' AND mo."company_id"=1 AND mo."name"='Pipeline & Follow-up' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Staff / Umum' AND mo."company_id"=1 AND mo."name"='Distribusi Target Omzet' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Staff / Umum' AND mo."company_id"=1 AND mo."name"='Asset & Maintenance' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Staff / Umum' AND mo."company_id"=1 AND mo."name"='Project Management' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Staff / Umum' AND mo."company_id"=1 AND mo."name"='Business Intelligence' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("company_id","role_id","module_id","level") SELECT 1,r."id",mo."id",'none' FROM "roles" r CROSS JOIN "modules" mo WHERE r."company_id"=1 AND r."name"='Staff / Umum' AND mo."company_id"=1 AND mo."name"='Pengguna' ON CONFLICT ("company_id","role_id","module_id") DO NOTHING;
--> statement-breakpoint
