ALTER TABLE "leads" ADD COLUMN "address" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "customer_id" text DEFAULT '' NOT NULL;