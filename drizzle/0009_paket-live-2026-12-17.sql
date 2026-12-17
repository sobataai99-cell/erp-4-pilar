-- Paket live keputusan pratinjau 2026-12-17 (ACC Amir "livekan semuanya").
-- Aman dijalankan ulang: IF NOT EXISTS / ON CONFLICT DO NOTHING.
-- Terapkan manual: npx tsx --env-file=.env.local scripts/apply-migration.ts 0009_paket-live-2026-12-17.sql
CREATE TABLE IF NOT EXISTS "income_streams" ("id" text PRIMARY KEY, "company_id" integer NOT NULL REFERENCES "companies"("id"), "name" text NOT NULL, "kind" text NOT NULL DEFAULT 'custom', "active" boolean NOT NULL DEFAULT true, "sort_order" integer NOT NULL DEFAULT 0, "created_at" timestamp DEFAULT now() NOT NULL);
--> statement-breakpoint
ALTER TABLE "employees" ADD COLUMN IF NOT EXISTS "sales_team" text NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "income_stream_id" text REFERENCES "income_streams"("id");
--> statement-breakpoint
ALTER TABLE "campaigns" ADD COLUMN IF NOT EXISTS "target_omzet" integer NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN IF NOT EXISTS "category" text NOT NULL DEFAULT 'new';
--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN IF NOT EXISTS "opportunity_source" text NOT NULL DEFAULT 'datang_sendiri';
--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN IF NOT EXISTS "opportunity_type" text NOT NULL DEFAULT 'order_baru';
--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN IF NOT EXISTS "activity_id" text;
--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN IF NOT EXISTS "product_id" text REFERENCES "products"("id");
--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN IF NOT EXISTS "need_key" text NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN IF NOT EXISTS "verification_status" text NOT NULL DEFAULT 'terverifikasi';
--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN IF NOT EXISTS "touch_type" text NOT NULL DEFAULT 'non_personal';
--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN IF NOT EXISTS "handed_over_at" timestamp;
--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN IF NOT EXISTS "follow_up_date" text NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN IF NOT EXISTS "lost_reason" text NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE "sales_targets" ADD COLUMN IF NOT EXISTS "team" text NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE "quotations" ADD COLUMN IF NOT EXISTS "channel" text NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE "sales_orders" ADD COLUMN IF NOT EXISTS "channel" text NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE "pos_sales" ADD COLUMN IF NOT EXISTS "channel" text NOT NULL DEFAULT 'Offline/Toko';
--> statement-breakpoint
ALTER TABLE "fixed_assets" ADD COLUMN IF NOT EXISTS "code" text NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE "fixed_assets" ADD COLUMN IF NOT EXISTS "purchase_order_id" text NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE "fixed_assets" ADD COLUMN IF NOT EXISTS "supplier_id" text NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE "fixed_assets" ADD COLUMN IF NOT EXISTS "status" text NOT NULL DEFAULT 'aktif';
--> statement-breakpoint
ALTER TABLE "fixed_assets" ADD COLUMN IF NOT EXISTS "accumulated_depreciation" integer NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE "fixed_assets" ADD COLUMN IF NOT EXISTS "location" text NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE "fixed_assets" ADD COLUMN IF NOT EXISTS "custodian_employee_id" text REFERENCES "employees"("id");
--> statement-breakpoint
ALTER TABLE "fixed_assets" ADD COLUMN IF NOT EXISTS "last_depreciation_period" text NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE "audit_logs" ADD COLUMN IF NOT EXISTS "actor_role" text NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE "audit_logs" ADD COLUMN IF NOT EXISTS "menu" text NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE "audit_logs" ADD COLUMN IF NOT EXISTS "entity" text NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE "audit_logs" ADD COLUMN IF NOT EXISTS "before_value" text NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE "audit_logs" ADD COLUMN IF NOT EXISTS "after_value" text NOT NULL DEFAULT '';
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "stream_targets" ("id" serial PRIMARY KEY, "company_id" integer NOT NULL REFERENCES "companies"("id"), "period" text NOT NULL, "stream_id" text NOT NULL REFERENCES "income_streams"("id"), "target_new" integer NOT NULL DEFAULT 0, "target_existing" integer NOT NULL DEFAULT 0, CONSTRAINT "stream_targets_company_period_stream_unique" UNIQUE("company_id","period","stream_id"));
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "other_income_transactions" ("id" text PRIMARY KEY, "company_id" integer NOT NULL REFERENCES "companies"("id"), "date" text NOT NULL, "description" text NOT NULL DEFAULT '', "amount" integer NOT NULL DEFAULT 0, "stream_id" text REFERENCES "income_streams"("id"), "journal_entry_id" text NOT NULL DEFAULT '', "created_at" timestamp DEFAULT now() NOT NULL);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "campaign_channels" ("id" serial PRIMARY KEY, "company_id" integer NOT NULL REFERENCES "companies"("id"), "campaign_id" text NOT NULL REFERENCES "campaigns"("id"), "channel" text NOT NULL, "activity" text NOT NULL DEFAULT '', "budget" integer NOT NULL DEFAULT 0, "spent" integer NOT NULL DEFAULT 0, "target_lead" integer NOT NULL DEFAULT 0, "active" boolean NOT NULL DEFAULT true, "created_at" timestamp DEFAULT now() NOT NULL, CONSTRAINT "campaign_channels_company_campaign_channel_unique" UNIQUE("company_id","campaign_id","channel"));
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "activity_types" ("id" serial PRIMARY KEY, "company_id" integer NOT NULL REFERENCES "companies"("id"), "channel" text NOT NULL, "name" text NOT NULL, "active" boolean NOT NULL DEFAULT true, CONSTRAINT "activity_types_company_channel_name_unique" UNIQUE("company_id","channel","name"));
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "marketing_activities" ("id" text PRIMARY KEY, "company_id" integer NOT NULL REFERENCES "companies"("id"), "name" text NOT NULL, "category" text NOT NULL, "campaign_id" text REFERENCES "campaigns"("id"), "channel" text NOT NULL, "activity_type" text NOT NULL DEFAULT '', "cost" integer NOT NULL DEFAULT 0, "notes" text NOT NULL DEFAULT '', "created_at" timestamp DEFAULT now() NOT NULL);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "marketing_lead_targets" ("id" serial PRIMARY KEY, "company_id" integer NOT NULL REFERENCES "companies"("id"), "period" text NOT NULL, "target_new" integer NOT NULL DEFAULT 0, "target_existing" integer NOT NULL DEFAULT 0, CONSTRAINT "marketing_lead_targets_company_period_unique" UNIQUE("company_id","period"));
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "lead_touches" ("id" serial PRIMARY KEY, "company_id" integer NOT NULL REFERENCES "companies"("id"), "lead_id" text NOT NULL REFERENCES "leads"("id"), "channel" text NOT NULL DEFAULT '', "campaign_id" text REFERENCES "campaigns"("id"), "activity_id" text REFERENCES "marketing_activities"("id"), "note" text NOT NULL DEFAULT '', "created_at" timestamp DEFAULT now() NOT NULL);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "asset_maintenance" ("id" text PRIMARY KEY, "company_id" integer NOT NULL REFERENCES "companies"("id"), "asset_id" integer NOT NULL REFERENCES "fixed_assets"("id"), "date" text NOT NULL, "technician_employee_id" text REFERENCES "employees"("id"), "description" text NOT NULL DEFAULT '', "cost" integer NOT NULL DEFAULT 0, "status" text NOT NULL DEFAULT 'selesai', "journal_entry_id" text NOT NULL DEFAULT '', "created_at" timestamp DEFAULT now() NOT NULL);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "asset_maintenance_parts" ("id" serial PRIMARY KEY, "maintenance_id" text NOT NULL REFERENCES "asset_maintenance"("id"), "product_id" text NOT NULL REFERENCES "products"("id"), "qty" integer NOT NULL DEFAULT 1, "cost" integer NOT NULL DEFAULT 0);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "projects" ("id" text PRIMARY KEY, "company_id" integer NOT NULL REFERENCES "companies"("id"), "name" text NOT NULL, "customer_id" text REFERENCES "customers"("id"), "manager_employee_id" text REFERENCES "employees"("id"), "status" text NOT NULL DEFAULT 'berjalan', "budget" integer NOT NULL DEFAULT 0, "start_date" text NOT NULL DEFAULT '', "end_date" text NOT NULL DEFAULT '', "notes" text NOT NULL DEFAULT '', "created_at" timestamp DEFAULT now() NOT NULL);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "project_tasks" ("id" serial PRIMARY KEY, "company_id" integer NOT NULL REFERENCES "companies"("id"), "project_id" text NOT NULL REFERENCES "projects"("id"), "title" text NOT NULL, "assignee_employee_id" text REFERENCES "employees"("id"), "status" text NOT NULL DEFAULT 'belum', "due_date" text NOT NULL DEFAULT '', "progress" integer NOT NULL DEFAULT 0, "created_at" timestamp DEFAULT now() NOT NULL);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "module_activations" ("id" serial PRIMARY KEY, "company_id" integer NOT NULL REFERENCES "companies"("id"), "module_key" text NOT NULL, "active" boolean NOT NULL DEFAULT true, CONSTRAINT "module_activations_company_key_unique" UNIQUE("company_id","module_key"));
--> statement-breakpoint
INSERT INTO "income_streams" ("id","company_id","name","kind","active","sort_order") VALUES ('STR-UTAMA',1,'Produk Utama','template',true,1),('STR-SAMPINGAN',1,'Produk Sampingan','template',true,2),('STR-BRAND-LAIN',1,'Brand Lain yang Baru','template',true,3),('STR-RESIDUAL',1,'Residual / Pendapatan Lain-lain','residual',false,4) ON CONFLICT ("id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "activity_types" ("company_id","channel","name") VALUES (1,'WhatsApp','Status WA'),(1,'WhatsApp','Broadcast'),(1,'WhatsApp','Channel WhatsApp'),(1,'WhatsApp','Katalog'),(1,'Instagram','Reels'),(1,'Instagram','Feed Post'),(1,'Instagram','Stories'),(1,'Instagram','Live'),(1,'Instagram','Instagram Ads'),(1,'TikTok','Video Pendek'),(1,'TikTok','TikTok Live'),(1,'TikTok','TikTok Ads'),(1,'Facebook','Page Post'),(1,'Facebook','Facebook Reels'),(1,'Facebook','Facebook Ads'),(1,'Shopee','Shopee Video'),(1,'Shopee','Shopee Live'),(1,'Shopee','Voucher'),(1,'Shopee','Shopee Ads'),(1,'Tokopedia','Tokopedia Ads'),(1,'Tokopedia','Promo Toko'),(1,'Google Maps','Business Update'),(1,'Google Maps','Review Management'),(1,'Offline/Toko','Banner/Spanduk'),(1,'Offline/Toko','Brosur/Flyer'),(1,'Pameran','Pameran/Bazaar'),(1,'Pameran','Sampling') ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO "module_activations" ("company_id","module_key","active") VALUES (1,'executive_dashboard',true),(1,'marketing',true),(1,'sales_crm',true),(1,'purchasing',true),(1,'inventory',true),(1,'produksi',true),(1,'qc',true),(1,'logistik',true),(1,'finansial',true),(1,'hr',true),(1,'asset_maintenance',true),(1,'project_management',true),(1,'business_intelligence',true),(1,'pengaturan',true) ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO "campaign_channels" ("company_id","campaign_id","channel","budget") SELECT 1,"id",CASE WHEN COALESCE(NULLIF("channel",''),'Lainnya')='Marketplace' THEN 'Shopee' ELSE COALESCE(NULLIF("channel",''),'Lainnya') END,"budget" FROM "campaigns" ON CONFLICT DO NOTHING;
--> statement-breakpoint
UPDATE "leads" SET "category"='eksisting',"opportunity_type"='beli_lagi' WHERE "customer_id" IS NOT NULL AND "customer_id"<>'CUST-RETAIL' AND "stage"<>'menang';
--> statement-breakpoint
UPDATE "leads" SET "opportunity_source"='program_marketing' WHERE "campaign_id" IS NOT NULL;
--> statement-breakpoint
UPDATE "leads" SET "opportunity_type"='referral' WHERE "source" IN ('Referral','Referensi') OR "referred_by_customer_id" IS NOT NULL;
--> statement-breakpoint
UPDATE "leads" SET "source"='Shopee' WHERE "source"='Marketplace';
--> statement-breakpoint
UPDATE "customers" SET "source"='Shopee' WHERE "source"='Marketplace';
--> statement-breakpoint
UPDATE "sales_orders" SET "channel"='Lainnya' WHERE COALESCE("channel",'')='';
--> statement-breakpoint
UPDATE "pos_sales" SET "channel"='Offline/Toko' WHERE COALESCE("channel",'')='';
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "audit_logs_company_created_idx" ON "audit_logs" ("company_id","created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "leads_company_category_stage_idx" ON "leads" ("company_id","category","stage");
