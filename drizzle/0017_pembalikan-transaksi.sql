-- Standar Pembalikan Transaksi (Amir, 2026-12-29): dokumen pembalik REV-xxx.
CREATE TABLE IF NOT EXISTS "reversals" (
  "id" text PRIMARY KEY NOT NULL,
  "company_id" integer NOT NULL REFERENCES "companies"("id"),
  "kind" text NOT NULL,
  "ref_type" text NOT NULL DEFAULT '',
  "ref_id" text NOT NULL DEFAULT '',
  "amount" integer NOT NULL DEFAULT 0,
  "reason" text NOT NULL DEFAULT '',
  "status" text NOT NULL DEFAULT 'menunggu',
  "requested_by" text NOT NULL DEFAULT '',
  "decided_by" text NOT NULL DEFAULT '',
  "journal_id" text NOT NULL DEFAULT '',
  "payload" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "created_at" timestamp NOT NULL DEFAULT now(),
  "executed_at" timestamp
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "reversals_ref_idx" ON "reversals" ("ref_type","ref_id");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "reversals_full_unique" ON "reversals" ("kind","ref_id") WHERE "status" IN ('menunggu','selesai') AND "kind" IN ('void_faktur_jual','void_faktur_beli','void_pos','batal_payroll','batal_so','batal_po','koreksi_beban');--> statement-breakpoint
ALTER TABLE "pos_sales" ADD COLUMN IF NOT EXISTS "status" text NOT NULL DEFAULT 'selesai';--> statement-breakpoint
ALTER TABLE "sales_returns" ADD COLUMN IF NOT EXISTS "pos_sale_id" text NOT NULL DEFAULT '';--> statement-breakpoint
ALTER TABLE "cash_transactions" ADD COLUMN IF NOT EXISTS "reversed_by" text NOT NULL DEFAULT '';
