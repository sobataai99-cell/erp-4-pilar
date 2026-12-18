ALTER TABLE "marketing_activity_awareness" ADD COLUMN IF NOT EXISTS "cost" integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "marketing_activity_awareness_logs" (
  "id" serial PRIMARY KEY NOT NULL,
  "company_id" integer NOT NULL REFERENCES "companies"("id"),
  "activity_id" text NOT NULL REFERENCES "marketing_activities"("id") ON DELETE cascade,
  "channel" text NOT NULL,
  "sub_activity" text DEFAULT '' NOT NULL,
  "views" integer DEFAULT 0 NOT NULL,
  "reach" integer DEFAULT 0 NOT NULL,
  "interactions" integer DEFAULT 0 NOT NULL,
  "clicks" integer DEFAULT 0 NOT NULL,
  "cost" integer DEFAULT 0 NOT NULL,
  "recorded_date" text DEFAULT '' NOT NULL,
  "notes" text DEFAULT '' NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);
