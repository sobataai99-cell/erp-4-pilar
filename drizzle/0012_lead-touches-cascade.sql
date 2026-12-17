-- Sentuhan lead ikut terhapus bersama lead-nya (2026-12-17).
ALTER TABLE "lead_touches" DROP CONSTRAINT IF EXISTS "lead_touches_lead_id_fkey";
--> statement-breakpoint
ALTER TABLE "lead_touches" ADD CONSTRAINT "lead_touches_lead_id_fkey" FOREIGN KEY ("lead_id") REFERENCES "leads"("id") ON DELETE CASCADE;
