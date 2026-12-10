ALTER TABLE "sales_targets" ADD COLUMN "target_new" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "sales_targets" ADD COLUMN "target_existing" integer DEFAULT 0 NOT NULL;