CREATE TABLE IF NOT EXISTS "marketing_activity_channel_metrics" (
  "id" serial PRIMARY KEY NOT NULL,
  "company_id" integer NOT NULL REFERENCES "companies"("id"),
  "activity_channel_id" integer NOT NULL REFERENCES "marketing_activity_channels"("id"),
  "activity_id" text NOT NULL REFERENCES "marketing_activities"("id"),
  "channel" text NOT NULL,
  "views" integer NOT NULL DEFAULT 0,
  "reach" integer NOT NULL DEFAULT 0,
  "interactions" integer NOT NULL DEFAULT 0,
  "clicks" integer NOT NULL DEFAULT 0,
  "note" text NOT NULL DEFAULT '',
  "recorded_date" text NOT NULL DEFAULT '',
  "created_at" timestamp DEFAULT now() NOT NULL
);
