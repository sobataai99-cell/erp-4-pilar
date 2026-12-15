-- Target Omzet Tahunan + Bulanan Berjalan (konsep terkunci 2026-12-15):
-- 1) receivables.invoice_date: tanggal faktur terbit (dasar realisasi target
--    omzet). Di-backfill dari tanggal kirim nyata DO; bila tidak ada DO,
--    dari tanggal baris faktur dibuat.
-- 2) period_closings: status tutup buku per bulan (cut-off MANUAL saja).
ALTER TABLE "receivables" ADD COLUMN "invoice_date" text DEFAULT '' NOT NULL;
--> statement-breakpoint
UPDATE "receivables" r
SET "invoice_date" = COALESCE(
  (SELECT d."delivered_at" FROM "deliveries" d
   WHERE d."sales_order_id" = r."sales_order_id" AND d."delivered_at" <> ''
   ORDER BY d."delivered_at" LIMIT 1),
  to_char(r."created_at", 'YYYY-MM-DD')
)
WHERE r."invoice_date" = '';
--> statement-breakpoint
CREATE TABLE "period_closings" (
  "id" serial PRIMARY KEY,
  "company_id" integer NOT NULL REFERENCES "companies"("id"),
  "period" text NOT NULL,
  "status" text DEFAULT 'terbuka' NOT NULL,
  "closed_by" text DEFAULT '' NOT NULL,
  "closed_at" timestamp,
  "reopened_by" text DEFAULT '' NOT NULL,
  "reopened_at" timestamp,
  "reopen_reason" text DEFAULT '' NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL,
  CONSTRAINT "period_closings_company_period_unique" UNIQUE ("company_id", "period")
);
