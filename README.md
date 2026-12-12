# ERP 4 Pilar

Satu sistem operasional untuk **Marketing, Sales, Purchasing, Produksi, Finansial & Akuntansi, dan HR** —
dengan hak akses per role. Dibangun dengan cara Zettbos: **Next.js 16 + TypeScript +
Tailwind 4 + Drizzle ORM + Neon Postgres (Singapore)**, deploy di Vercel.

Repo: https://github.com/sobataai99-cell/erp-4-pilar
Domain (rencana): https://erpku.vercel.app

## Cara jalan lokal

```bash
npm ci
# tanpa DATABASE_URL, aplikasi memakai data contoh (seed JSON) — build tetap berhasil
npm run dev
# dengan database Neon:
# 1) isi .env.local dengan DATABASE_URL
# 2) npx tsx --env-file=.env.local scripts/apply-migration.ts
# 3) npx tsx --env-file=.env.local src/db/seed.ts
npm run build
```

> **Jangan** jalankan `npx drizzle-kit migrate` — dengan driver HTTP Neon, perintah itu
> keluar kode 0 tapi tidak membuat tabel. Pakai `scripts/apply-migration.ts`
> (lihat `DEPLOY_CHECKLIST.md`).

## Struktur

- `src/app/` — Dashboard + 6 halaman arahan menu (Marketing, Sales, Purchasing, Produksi, Finansial, HR) + halaman modul + Hak Akses. Route modul lama tetap dipakai (mis. Sales di `/marketing/*`, Purchasing di `/produksi/*`).
- `src/app/actions.ts` — semua Server Action (tulis ke database, jurnal otomatis).
- `src/db/schema.ts` — 41 tabel Postgres (companies, modules, roles, permissions,
  customers, leads, quotations, sales_orders, products, bom, stock, work_orders,
  qc, deliveries, chart_of_accounts, journal_entries, receivables, payables,
  budgets, employees, attendance, payroll, dll). Semua tabel membawa `company_id`.
- `src/db/seed.ts` + `src/db/seed.json` — data contoh perusahaan **PT Meubel Sari Jaya**
  (furniture): 29 modul, 8 role + matriks hak akses, COA 32 akun, master
  pelanggan/produk/BOM/karyawan, dan alur contoh Ibu Sari ujung ke ujung.
- `src/lib/catalog.ts` — katalog 29 modul + 8 role + matriks hak akses (dari
  konfigurator lama), alur integrasi, checklist tutup buku.
- `src/lib/coa.ts` — COA seed (kelompok 1xxxx–7xxxx).
- `src/lib/journal.ts` — `postJournal` (menolak jurnal tidak seimbang),
  `adjustStock` (blokir stok negatif), penomoran dokumen.
- `src/lib/rbac.ts` — role dari cookie `erp-role`, `can()` / `visibleModules()`.
- `src/lib/data.ts` — loader (Neon bila ada DATABASE_URL, seed JSON bila tidak)
  + kalkulator laporan (`profitLoss`, `balanceSheet`, `accountBalances`).
- `src/components/Sidebar.tsx` — sidebar desktop (bisa diciutkan) + drawer &
  navigasi bawah di HP + pemilih role.

## Alur contoh: Ibu Sari — 20 meja

Lead WA → Quotation Q-001 (disetujui) → Sales Order SO-001 → Work Order WO-001
(bahan dipotong otomatis per BOM) → QC 19 lolos / 1 rework → Delivery DO-001
(diterima) → Faktur INV-001 + jurnal penjualan & HPP → pembayaran lunas
(Dr Kas / Cr Piutang). Semua langkah tersimpan di database; Dashboard menampilkan
alur ini dari data nyata.

Angka contoh yang sudah diverifikasi seimbang:
- Laba Rugi: Pendapatan Rp41.650.000 − HPP Rp14.504.000 − beban Rp25.150.000
  = **laba bersih Rp1.996.000**.
- Neraca: Aset Rp150.704.000 = Kewajiban Rp3.620.000 + Ekuitas Rp147.084.000.

## Hak akses

Pemilih role ada di sidebar. Menu dan tombol difilter sesuai matriks hak akses
(least-privilege): mis. Staff Gudang hanya bisa Lihat sebagian besar modul dan
Kelola Inventory; hanya Owner & Direktur yang bisa mengubah Hak Akses.
Level: Tidak ada / Lihat / Kelola / Approve / Penuh.

## Deploy

Lihat `DEPLOY_CHECKLIST.md` (Neon → GitHub → Vercel).
