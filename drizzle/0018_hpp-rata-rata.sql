-- Persediaan & HPP rata-rata tertimbang (weighted average) — standar Amir 2026-12-30.
-- Harga rata-rata berjalan per produk dihitung ulang tiap pemasukan stok;
-- HPP/pemakaian memakai rata-rata terbaru. Nilai persediaan total
-- (inventory_value, integer rupiah) adalah angka otoritas,
-- avg_cost_price = inventory_value / qty total semua gudang.
ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "avg_cost_price" numeric(18,4) NOT NULL DEFAULT 0;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "inventory_value" integer NOT NULL DEFAULT 0;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "avg_cost_initialized" boolean NOT NULL DEFAULT false;--> statement-breakpoint
ALTER TABLE "stock_moves" ADD COLUMN IF NOT EXISTS "unit_cost" numeric(18,4) NOT NULL DEFAULT 0;--> statement-breakpoint
ALTER TABLE "stock_moves" ADD COLUMN IF NOT EXISTS "total_cost" integer NOT NULL DEFAULT 0;--> statement-breakpoint
ALTER TABLE "pos_sale_items" ADD COLUMN IF NOT EXISTS "cost_price" numeric(18,4) NOT NULL DEFAULT 0;--> statement-breakpoint
ALTER TABLE "pos_sale_items" ADD COLUMN IF NOT EXISTS "cost_total" integer NOT NULL DEFAULT 0;--> statement-breakpoint
ALTER TABLE "pos_sale_items" ADD COLUMN IF NOT EXISTS "cost_snapshot" boolean NOT NULL DEFAULT false;--> statement-breakpoint
ALTER TABLE "sales_order_items" ADD COLUMN IF NOT EXISTS "cost_price" numeric(18,4) NOT NULL DEFAULT 0;--> statement-breakpoint
ALTER TABLE "sales_order_items" ADD COLUMN IF NOT EXISTS "cost_total" integer NOT NULL DEFAULT 0;--> statement-breakpoint
ALTER TABLE "sales_order_items" ADD COLUMN IF NOT EXISTS "cost_snapshot" boolean NOT NULL DEFAULT false;--> statement-breakpoint
-- Saldo awal sekali (HPP historis tidak diubah, metode berlaku ke depan):
-- nilai awal = SUM(qty batch x (harga batch bila > 0, selain itu harga
-- master cost_price)) — batch lama berharga Rp0 tidak menarik rata-rata
-- jadi nol. Tanpa batch tetapi ada stock_items: qty stock_items x master.
-- Produk tanpa stok: rata-rata awal = harga master, nilai Rp0.
UPDATE "products" p SET
  "inventory_value" = COALESCE(agg.value, 0),
  "avg_cost_price" = CASE
    WHEN COALESCE(agg.qty, 0) > 0 THEN ROUND(agg.value::numeric / agg.qty, 4)
    ELSE p."cost_price"::numeric
  END,
  "avg_cost_initialized" = COALESCE(agg.qty, 0) > 0
FROM (
  SELECT
    pr."id" AS product_id,
    CASE
      WHEN COALESCE(b.qty, 0) > 0 THEN b.qty
      ELSE COALESCE(s.qty, 0)
    END AS qty,
    CASE
      WHEN COALESCE(b.qty, 0) > 0 THEN b.value
      ELSE COALESCE(s.qty, 0) * pr."cost_price"
    END AS value
  FROM "products" pr
  LEFT JOIN (
    SELECT "product_id",
           SUM("qty") AS qty,
           SUM("qty" * CASE WHEN "cost_price" > 0 THEN "cost_price" ELSE 0 END) AS priced_value,
           SUM(CASE WHEN "cost_price" > 0 THEN 0 ELSE "qty" END) AS zero_qty
    FROM "batches"
    WHERE "qty" > 0
    GROUP BY "product_id"
  ) b0 ON b0."product_id" = pr."id"
  LEFT JOIN LATERAL (
    SELECT b0.qty AS qty,
           b0.priced_value + b0.zero_qty * pr."cost_price" AS value
  ) b ON true
  LEFT JOIN (
    SELECT "product_id", SUM("qty") AS qty
    FROM "stock_items"
    WHERE "qty" > 0
    GROUP BY "product_id"
  ) s ON s."product_id" = pr."id"
) agg
WHERE agg.product_id = p."id"
  -- Jalan ulang migrasi tidak menimpa rata-rata yang sudah bergerak.
  AND p."avg_cost_initialized" = false;--> statement-breakpoint
-- Snapshot HPP historis: penjualan lama memakai harga master tetap,
-- jadi snapshot barisnya diisi harga master saat migrasi (jurnal historis
-- tidak diubah). Retur/void transaksi lama membalik angka ini, transaksi
-- baru memakai snapshot rata-rata saat barang keluar.
UPDATE "pos_sale_items" i SET
  "cost_price" = p."cost_price"::numeric,
  "cost_total" = i."qty" * p."cost_price",
  "cost_snapshot" = true
FROM "products" p
WHERE p."id" = i."product_id"
  AND i."cost_snapshot" = false;--> statement-breakpoint
UPDATE "sales_order_items" i SET
  "cost_price" = p."cost_price"::numeric,
  "cost_total" = i."qty" * p."cost_price",
  "cost_snapshot" = true
FROM "products" p, "sales_orders" so
WHERE p."id" = i."product_id"
  AND so."id" = i."sales_order_id"
  AND i."cost_snapshot" = false
  AND (so."status" = 'selesai'
       OR EXISTS (SELECT 1 FROM "receivables" r WHERE r."sales_order_id" = so."id"));
