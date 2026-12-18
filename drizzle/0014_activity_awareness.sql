ALTER TABLE "leads" ADD COLUMN IF NOT EXISTS "activity_sub_type" text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE "lead_touches" ADD COLUMN IF NOT EXISTS "activity_sub_type" text DEFAULT '' NOT NULL;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "marketing_activity_awareness" (
  "id" serial PRIMARY KEY NOT NULL,
  "company_id" integer NOT NULL REFERENCES "companies"("id"),
  "activity_id" text NOT NULL REFERENCES "marketing_activities"("id") ON DELETE cascade,
  "channel" text NOT NULL,
  "sub_activity" text DEFAULT '' NOT NULL,
  "views" integer DEFAULT 0 NOT NULL,
  "reach" integer DEFAULT 0 NOT NULL,
  "interactions" integer DEFAULT 0 NOT NULL,
  "clicks" integer DEFAULT 0 NOT NULL,
  "updated_date" text DEFAULT '' NOT NULL,
  "notes" text DEFAULT '' NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL,
  CONSTRAINT "marketing_activity_awareness_unique" UNIQUE("company_id","activity_id","channel","sub_activity")
);
