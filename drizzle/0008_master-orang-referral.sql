-- Paket master orang + identitas customer + referral (keputusan pemilik 2026-12-16).
-- Sales wajib dipilih di lead/SO/POS: sales_employee_id terisi ATAU
-- sales_no_sales=true ("Tanpa sales" eksplisit). Keduanya kosong/false =
-- data lama "belum tercatat" (tidak di-backfill, tidak dikarang).
ALTER TABLE "employees" ADD COLUMN IF NOT EXISTS "is_sales" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
UPDATE "employees" SET "is_sales" = true
WHERE "status" = 'aktif' AND ("position" ILIKE '%sales%' OR "role_name" = 'Marketing & Sales');
--> statement-breakpoint
ALTER TABLE "customers" ADD COLUMN IF NOT EXISTS "referred_by_customer_id" text;
--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN IF NOT EXISTS "sales_employee_id" text;
--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN IF NOT EXISTS "sales_no_sales" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN IF NOT EXISTS "referred_by_customer_id" text;
--> statement-breakpoint
ALTER TABLE "quotations" ADD COLUMN IF NOT EXISTS "sales_employee_id" text;
--> statement-breakpoint
ALTER TABLE "quotations" ADD COLUMN IF NOT EXISTS "sales_no_sales" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
ALTER TABLE "sales_orders" ADD COLUMN IF NOT EXISTS "lead_id" text;
--> statement-breakpoint
ALTER TABLE "sales_orders" ADD COLUMN IF NOT EXISTS "sales_employee_id" text;
--> statement-breakpoint
ALTER TABLE "sales_orders" ADD COLUMN IF NOT EXISTS "sales_no_sales" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
ALTER TABLE "pos_sales" ADD COLUMN IF NOT EXISTS "sales_employee_id" text;
--> statement-breakpoint
ALTER TABLE "pos_sales" ADD COLUMN IF NOT EXISTS "sales_no_sales" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
ALTER TABLE "sales_targets" ADD COLUMN IF NOT EXISTS "owner_employee_id" text;
--> statement-breakpoint
ALTER TABLE "sales_targets" ADD COLUMN IF NOT EXISTS "target_scope" text DEFAULT 'perusahaan' NOT NULL;
--> statement-breakpoint
UPDATE "sales_targets" SET "target_scope" = 'perusahaan' WHERE "target_scope" IS NULL OR "target_scope" = '';
--> statement-breakpoint
UPDATE "sales_targets" t SET "owner_employee_id" = e."id"
FROM "employees" e
WHERE t."owner_employee_id" IS NULL AND t."owner_name" = e."name";
--> statement-breakpoint
ALTER TABLE "leads" ALTER COLUMN "campaign_id" DROP NOT NULL;
--> statement-breakpoint
ALTER TABLE "leads" ALTER COLUMN "campaign_id" DROP DEFAULT;
--> statement-breakpoint
ALTER TABLE "leads" ALTER COLUMN "customer_id" DROP NOT NULL;
--> statement-breakpoint
ALTER TABLE "leads" ALTER COLUMN "customer_id" DROP DEFAULT;
--> statement-breakpoint
ALTER TABLE "quotations" ALTER COLUMN "customer_id" DROP NOT NULL;
--> statement-breakpoint
ALTER TABLE "quotations" ALTER COLUMN "lead_id" DROP NOT NULL;
--> statement-breakpoint
ALTER TABLE "quotations" ALTER COLUMN "lead_id" DROP DEFAULT;
--> statement-breakpoint
ALTER TABLE "sales_orders" ALTER COLUMN "quotation_id" DROP NOT NULL;
--> statement-breakpoint
ALTER TABLE "sales_orders" ALTER COLUMN "quotation_id" DROP DEFAULT;
--> statement-breakpoint
UPDATE "leads" SET "campaign_id" = NULL WHERE "campaign_id" = '';
--> statement-breakpoint
UPDATE "leads" SET "customer_id" = NULL WHERE "customer_id" = '';
--> statement-breakpoint
UPDATE "quotations" SET "lead_id" = NULL WHERE "lead_id" = '';
--> statement-breakpoint
UPDATE "sales_orders" SET "quotation_id" = NULL WHERE "quotation_id" = '';
--> statement-breakpoint
UPDATE "users" SET "employee_id" = NULL WHERE "employee_id" = '';
--> statement-breakpoint
-- Kode lama yang masih live menulis string kosong untuk relasi opsional.
-- Trigger ini menormalkannya menjadi NULL sebelum FK memeriksa, supaya
-- aplikasi lama tetap jalan selama kode baru menunggu push.
CREATE OR REPLACE FUNCTION "normalize_empty_lead_refs"() RETURNS trigger AS $$
BEGIN
  IF NEW."campaign_id" = '' THEN NEW."campaign_id" := NULL; END IF;
  IF NEW."customer_id" = '' THEN NEW."customer_id" := NULL; END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "leads_normalize_empty_refs" ON "leads";
--> statement-breakpoint
CREATE TRIGGER "leads_normalize_empty_refs" BEFORE INSERT OR UPDATE ON "leads"
  FOR EACH ROW EXECUTE FUNCTION "normalize_empty_lead_refs"();
--> statement-breakpoint
CREATE OR REPLACE FUNCTION "normalize_empty_quotation_refs"() RETURNS trigger AS $$
BEGIN
  IF NEW."customer_id" = '' THEN NEW."customer_id" := NULL; END IF;
  IF NEW."lead_id" = '' THEN NEW."lead_id" := NULL; END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "quotations_normalize_empty_refs" ON "quotations";
--> statement-breakpoint
CREATE TRIGGER "quotations_normalize_empty_refs" BEFORE INSERT OR UPDATE ON "quotations"
  FOR EACH ROW EXECUTE FUNCTION "normalize_empty_quotation_refs"();
--> statement-breakpoint
CREATE OR REPLACE FUNCTION "normalize_empty_sales_order_refs"() RETURNS trigger AS $$
BEGIN
  IF NEW."quotation_id" = '' THEN NEW."quotation_id" := NULL; END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "sales_orders_normalize_empty_refs" ON "sales_orders";
--> statement-breakpoint
CREATE TRIGGER "sales_orders_normalize_empty_refs" BEFORE INSERT OR UPDATE ON "sales_orders"
  FOR EACH ROW EXECUTE FUNCTION "normalize_empty_sales_order_refs"();
--> statement-breakpoint
CREATE OR REPLACE FUNCTION "normalize_empty_user_refs"() RETURNS trigger AS $$
BEGIN
  IF NEW."employee_id" = '' THEN NEW."employee_id" := NULL; END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "users_normalize_empty_refs" ON "users";
--> statement-breakpoint
CREATE TRIGGER "users_normalize_empty_refs" BEFORE INSERT OR UPDATE ON "users"
  FOR EACH ROW EXECUTE FUNCTION "normalize_empty_user_refs"();
--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'customers_referred_by_customer_id_fk') THEN
    ALTER TABLE "customers" ADD CONSTRAINT "customers_referred_by_customer_id_fk" FOREIGN KEY ("referred_by_customer_id") REFERENCES "customers"("id");
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'leads_campaign_id_fk') THEN
    ALTER TABLE "leads" ADD CONSTRAINT "leads_campaign_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "campaigns"("id");
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'leads_customer_id_fk') THEN
    ALTER TABLE "leads" ADD CONSTRAINT "leads_customer_id_fk" FOREIGN KEY ("customer_id") REFERENCES "customers"("id");
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'leads_sales_employee_id_fk') THEN
    ALTER TABLE "leads" ADD CONSTRAINT "leads_sales_employee_id_fk" FOREIGN KEY ("sales_employee_id") REFERENCES "employees"("id");
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'leads_referred_by_customer_id_fk') THEN
    ALTER TABLE "leads" ADD CONSTRAINT "leads_referred_by_customer_id_fk" FOREIGN KEY ("referred_by_customer_id") REFERENCES "customers"("id");
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'leads_sales_assignment_check') THEN
    ALTER TABLE "leads" ADD CONSTRAINT "leads_sales_assignment_check" CHECK ("sales_employee_id" IS NULL OR "sales_no_sales" = false);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'quotations_lead_id_fk') THEN
    ALTER TABLE "quotations" ADD CONSTRAINT "quotations_lead_id_fk" FOREIGN KEY ("lead_id") REFERENCES "leads"("id");
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'quotations_sales_employee_id_fk') THEN
    ALTER TABLE "quotations" ADD CONSTRAINT "quotations_sales_employee_id_fk" FOREIGN KEY ("sales_employee_id") REFERENCES "employees"("id");
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'quotations_sales_assignment_check') THEN
    ALTER TABLE "quotations" ADD CONSTRAINT "quotations_sales_assignment_check" CHECK ("sales_employee_id" IS NULL OR "sales_no_sales" = false);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'sales_orders_quotation_id_fk') THEN
    ALTER TABLE "sales_orders" ADD CONSTRAINT "sales_orders_quotation_id_fk" FOREIGN KEY ("quotation_id") REFERENCES "quotations"("id");
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'sales_orders_lead_id_fk') THEN
    ALTER TABLE "sales_orders" ADD CONSTRAINT "sales_orders_lead_id_fk" FOREIGN KEY ("lead_id") REFERENCES "leads"("id");
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'sales_orders_sales_employee_id_fk') THEN
    ALTER TABLE "sales_orders" ADD CONSTRAINT "sales_orders_sales_employee_id_fk" FOREIGN KEY ("sales_employee_id") REFERENCES "employees"("id");
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'sales_orders_sales_assignment_check') THEN
    ALTER TABLE "sales_orders" ADD CONSTRAINT "sales_orders_sales_assignment_check" CHECK ("sales_employee_id" IS NULL OR "sales_no_sales" = false);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'pos_sales_sales_employee_id_fk') THEN
    ALTER TABLE "pos_sales" ADD CONSTRAINT "pos_sales_sales_employee_id_fk" FOREIGN KEY ("sales_employee_id") REFERENCES "employees"("id");
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'pos_sales_sales_assignment_check') THEN
    ALTER TABLE "pos_sales" ADD CONSTRAINT "pos_sales_sales_assignment_check" CHECK ("sales_employee_id" IS NULL OR "sales_no_sales" = false);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'sales_targets_owner_employee_id_fk') THEN
    ALTER TABLE "sales_targets" ADD CONSTRAINT "sales_targets_owner_employee_id_fk" FOREIGN KEY ("owner_employee_id") REFERENCES "employees"("id");
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'users_employee_id_fk') THEN
    ALTER TABLE "users" ADD CONSTRAINT "users_employee_id_fk" FOREIGN KEY ("employee_id") REFERENCES "employees"("id");
  END IF;
END $$;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "sales_targets_company_period_unique"
  ON "sales_targets" ("company_id", "period") WHERE "target_scope" = 'perusahaan';
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "sales_targets_sales_period_owner_unique"
  ON "sales_targets" ("company_id", "period", "owner_employee_id") WHERE "target_scope" = 'sales';
