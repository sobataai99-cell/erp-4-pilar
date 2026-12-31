-- Pilot link + screenshot konten Aktivitas Marketing (Amir 2026-12-31):
-- tiap aktivitas boleh punya link konten dan/atau screenshot kontennya
-- supaya dashboard ada gambaran visual. Gambar dikompres di browser saat
-- unggah (versi jelas maks 1280px JPEG + thumbnail maks 360px), disimpan
-- sebagai data URL di database ERP yang sama (pola gambar QRIS yang
-- sudah ada) — tanpa layanan penyimpanan baru. Daftar/dashboard hanya
-- memuat thumbnail; versi jelas dimuat terpisah saat thumbnail diklik.
ALTER TABLE "marketing_activities" ADD COLUMN IF NOT EXISTS "content_url" text NOT NULL DEFAULT '';--> statement-breakpoint
ALTER TABLE "marketing_activities" ADD COLUMN IF NOT EXISTS "screenshot_thumb" text NOT NULL DEFAULT '';--> statement-breakpoint
ALTER TABLE "marketing_activities" ADD COLUMN IF NOT EXISTS "screenshot_data" text NOT NULL DEFAULT '';
