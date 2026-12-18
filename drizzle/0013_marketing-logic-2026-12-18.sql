ALTER TABLE "campaigns" ADD COLUMN IF NOT EXISTS "campaign_type" text NOT NULL DEFAULT '';
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "marketing_activity_channels" (
  "id" serial PRIMARY KEY NOT NULL,
  "company_id" integer NOT NULL REFERENCES "companies"("id"),
  "activity_id" text NOT NULL REFERENCES "marketing_activities"("id"),
  "channel" text NOT NULL,
  "activity_types" text NOT NULL DEFAULT '',
  "cost" integer NOT NULL DEFAULT 0,
  "created_at" timestamp DEFAULT now() NOT NULL,
  CONSTRAINT "marketing_activity_channels_company_activity_channel_unique" UNIQUE ("company_id", "activity_id", "channel")
);
--> statement-breakpoint
INSERT INTO "marketing_activity_channels" ("company_id", "activity_id", "channel", "activity_types", "cost")
SELECT "company_id", "id", "channel", "activity_type", "cost" FROM "marketing_activities"
ON CONFLICT ("company_id", "activity_id", "channel") DO NOTHING;
