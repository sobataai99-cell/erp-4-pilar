-- Modul handbook baru + menu sendiri Inventory/Logistik (2026-12-17).
-- Terapkan manual: npx tsx --env-file=.env.local scripts/apply-migration.ts 0010_modul-handbook.sql
INSERT INTO "modules" ("company_id", "pillar", "name", "description", "workflow", "outputs", "is_standard", "enabled", "sort_order")
SELECT 1, 'sales', 'Pipeline & Follow-up', 'Kacamata kerja Sales atas data lead yang sama: antrian serah terima, follow-up, penawaran, negosiasi sampai menang/kalah.', '["Terima serah terima Prospek dari Marketing","Follow-up terjadwal","Buat Quotation dari lead yang sama","Tutup menang/kalah dengan alasan"]'::jsonb, 'Lead menang menjadi customer + Sales Order; kategori New/Eksisting menentukan kantong target.', true, true, 90
WHERE NOT EXISTS (SELECT 1 FROM "modules" WHERE "company_id" = 1 AND "name" = 'Pipeline & Follow-up');
--> statement-breakpoint
INSERT INTO "modules" ("company_id", "pillar", "name", "description", "workflow", "outputs", "is_standard", "enabled", "sort_order")
SELECT 1, 'sales', 'Distribusi Target Omzet', 'Target top-down perusahaan, income stream, regu sales, dan realisasi New/Eksisting/Retail dari tanggal faktur.', '["Tetapkan target perusahaan New + Eksisting","Distribusikan ke income stream dan regu","Pantau realisasi dan hutang target","Evaluasi per channel dan strategi"]'::jsonb, 'Rapot target satu angka omzet; kontribusi Marketing/Sales dibaca dari sumber peluang.', true, true, 91
WHERE NOT EXISTS (SELECT 1 FROM "modules" WHERE "company_id" = 1 AND "name" = 'Distribusi Target Omzet');
--> statement-breakpoint
INSERT INTO "modules" ("company_id", "pillar", "name", "description", "workflow", "outputs", "is_standard", "enabled", "sort_order")
SELECT 1, 'aset', 'Asset & Maintenance', 'Aset terhubung penuh: pembelian PO, perawatan memakai sparepart Inventory dan teknisi HR, depresiasi menjurnal ke Finansial.', '["Catat aset dari PO pembelian","Jadwalkan dan catat perawatan","Pakai sparepart dari gudang","Depresiasi berkala menjurnal otomatis"]'::jsonb, 'Nilai buku aset dan beban perawatan/penyusutan terbaca Finansial.', true, true, 92
WHERE NOT EXISTS (SELECT 1 FROM "modules" WHERE "company_id" = 1 AND "name" = 'Asset & Maintenance');
--> statement-breakpoint
INSERT INTO "modules" ("company_id", "pillar", "name", "description", "workflow", "outputs", "is_standard", "enabled", "sort_order")
SELECT 1, 'project', 'Project Management', 'Proyek customer/internal: penanggung jawab, tugas, tenggat, progres, dan anggaran.', '["Buat proyek dan penanggung jawab","Pecah menjadi tugas","Pantau progres dan tenggat","Tutup proyek dan evaluasi anggaran"]'::jsonb, 'Progres proyek terbaca owner; tugas terhubung karyawan HR.', true, true, 93
WHERE NOT EXISTS (SELECT 1 FROM "modules" WHERE "company_id" = 1 AND "name" = 'Project Management');
--> statement-breakpoint
INSERT INTO "modules" ("company_id", "pillar", "name", "description", "workflow", "outputs", "is_standard", "enabled", "sort_order")
SELECT 1, 'bi', 'Business Intelligence', 'Ringkasan analisis lintas menu: omzet, lead, campaign, stok, dan keuangan dari data yang sama.', '["Pilih periode","Baca indikator utama","Telusur ke menu sumber","Putuskan tindak lanjut"]'::jsonb, 'Keputusan owner berbasis data operasional, bukan rekap manual.', true, true, 94
WHERE NOT EXISTS (SELECT 1 FROM "modules" WHERE "company_id" = 1 AND "name" = 'Business Intelligence');
--> statement-breakpoint
UPDATE "modules" SET "pillar" = 'inventory' WHERE "company_id" = 1 AND "name" = 'Inventory & Gudang';
--> statement-breakpoint
UPDATE "modules" SET "pillar" = 'logistik' WHERE "company_id" = 1 AND "name" = 'Pengiriman & Distribusi';
