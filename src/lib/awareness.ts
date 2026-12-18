import { sql } from "drizzle-orm";
import { db, schema } from "@/db";

export type ActivityAwarenessRow = {
  id: number;
  activityId: string;
  channel: string;
  subActivity: string;
  views: number;
  reach: number;
  interactions: number;
  clicks: number;
  updatedDate: string;
  notes: string;
};

let ensuredPromise: Promise<void> | null = null;

/**
 * Pastikan kolom activity_sub_type dan tabel marketing_activity_awareness
 * tersedia di Neon DB tanpa perlu migrasi manual saat deploy.
 */
export async function ensureAwarenessSchema(): Promise<void> {
  if (!db) return;
  if (!ensuredPromise) {
    ensuredPromise = (async () => {
      try {
        await db.execute(sql`ALTER TABLE "leads" ADD COLUMN IF NOT EXISTS "activity_sub_type" text NOT NULL DEFAULT ''`);
        await db.execute(sql`ALTER TABLE "lead_touches" ADD COLUMN IF NOT EXISTS "activity_sub_type" text NOT NULL DEFAULT ''`);
        await db.execute(sql`
          CREATE TABLE IF NOT EXISTS "marketing_activity_awareness" (
            "id" serial PRIMARY KEY NOT NULL,
            "company_id" integer NOT NULL REFERENCES "companies"("id"),
            "activity_id" text NOT NULL REFERENCES "marketing_activities"("id") ON DELETE cascade,
            "channel" text NOT NULL,
            "sub_activity" text NOT NULL DEFAULT '',
            "views" integer NOT NULL DEFAULT 0,
            "reach" integer NOT NULL DEFAULT 0,
            "interactions" integer NOT NULL DEFAULT 0,
            "clicks" integer NOT NULL DEFAULT 0,
            "updated_date" text NOT NULL DEFAULT '',
            "notes" text NOT NULL DEFAULT '',
            "updated_at" timestamp NOT NULL DEFAULT now(),
            CONSTRAINT "marketing_activity_awareness_unique" UNIQUE("company_id","activity_id","channel","sub_activity")
          )
        `);
      } catch {
        ensuredPromise = null;
      }
    })();
  }
  await ensuredPromise;
}

export async function loadActivityAwareness(): Promise<ActivityAwarenessRow[]> {
  if (!db) return [];
  try {
    await ensureAwarenessSchema();
    const rows = await db.select().from(schema.marketingActivityAwareness);
    return rows.map((r) => ({
      id: r.id,
      activityId: r.activityId,
      channel: r.channel,
      subActivity: r.subActivity,
      views: r.views,
      reach: r.reach,
      interactions: r.interactions,
      clicks: r.clicks,
      updatedDate: r.updatedDate,
      notes: r.notes,
    }));
  } catch {
    return [];
  }
}
