# DEPLOY_CHECKLIST — ERP 4 Pilar

Urutan deploy: **Neon → GitHub → Vercel** (cara Zettbos).
Nama yang disepakati: repo GitHub **`erp-4-pilar`**, proyek Neon **`erp-4-pilar-db`**,
proyek Vercel **`erpku`**, domain **`erpku.vercel.app`**.

## 0. Yang sudah siap di komputer ini
- [x] Proyek Neon `erp-4-pilar-db` dibuat (ID `hidden-math-69513191`, Singapore `aws-ap-southeast-1`, Postgres 18, database `neondb`).
- [x] Repo GitHub publik https://github.com/sobataai99-cell/erp-4-pilar dibuat (kosong).
- [x] Kode aplikasi di `~/workspace/projects/erp-4-pilar` — `npm run build` berhasil, `tsc` bersih.
- [x] Migrasi bernomor `drizzle/0000_secret_shockwave.sql` (41 tabel) sudah di-generate.
- [ ] Kode **belum di-push** dan **belum di-deploy** (tugas parent agent).

## 1. Neon — ambil DATABASE_URL
1. Buka https://console.neon.tech → proyek `erp-4-pilar-db`.
2. Connection Details → salin **pooled connection string** (diawali `postgresql://`).
3. Buat file `.env.local` di folder proyek:
   ```
   DATABASE_URL=postgresql://... (string dari Neon)
   ```
   `.env.local` sudah masuk `.gitignore` — jangan pernah di-commit atau dikirim lewat chat.

## 2. Terapkan migrasi — PENTING: JANGAN pakai `drizzle-kit migrate`
`npx drizzle-kit migrate` dengan driver HTTP `@neondatabase/serverless` keluar kode 0
tapi **diam-diam TIDAK membuat tabel** (sudah terbukti di proyek SuperTim). Pakai skrip manual:
```bash
npx tsx --env-file=.env.local scripts/apply-migration.ts
```
Skrip ini menjalankan `drizzle/0000_secret_shockwave.sql` lewat HTTP driver, lalu
mencatat hash-nya di `drizzle.__drizzle_migrations` supaya drizzle-kit tahu migrasi
sudah diterapkan. Aman diulang: kalau sudah diterapkan, skrip berhenti tanpa mengubah apa pun.

## 3. Isi data contoh (seed)
```bash
npx tsx --env-file=.env.local src/db/seed.ts
```
Seed bersifat idempotent (bisa diulang, tidak duplikat). Isinya: perusahaan contoh
**PT Meubel Sari Jaya**, 29 modul + 8 role + matriks hak akses, COA 32 akun,
master pelanggan/produk/BOM/karyawan, dan alur contoh **Ibu Sari** (lead WA → quotation
Q-001 → SO-001 20 meja → WO-001 → QC 19 lolos/1 rework → DO-001 → faktur INV-001 lunas)
beserta 15 jurnal yang semuanya seimbang (debit = kredit).

Verifikasi cepat (opsional, di SQL Editor Neon):
```sql
SELECT count(*) FROM applicants; -- bukan tabel ERP; cek ERP dengan:
SELECT count(*) FROM customers;      -- harus 3
SELECT count(*) FROM sales_orders;   -- harus 3
SELECT count(*) FROM journal_entries;-- harus 15
SELECT count(*) FROM chart_of_accounts; -- harus 32
```

## 4. GitHub — push kode
Repo sudah ada dan kosong. Push lewat snapshot (riwayat Git lokal tidak ikut,
sama seperti SuperTim) atau `git push` biasa setelah `git remote add`.
File biner `src/app/favicon.ico` (kalau ada) tidak bisa ikut snapshot — unggah lewat
browser GitHub bila perlu.

## 5. Vercel — buat proyek `erpku`
1. Buat proyek baru dari repo GitHub `sobataai99-cell/erp-4-pilar`, nama proyek **`erpku`**.
2. Environment Variables → tambah `DATABASE_URL` (string Neon yang sama) untuk
   **Production** dan **Preview**.
3. Deploy. Domain `erpku.vercel.app` otomatis terpasang sebagai alias produksi.
4. Verifikasi: buka https://erpku.vercel.app — Dashboard harus menampilkan
   angka dari database (Total penjualan SO Rp41.650.000, Laba bersih Rp1.996.000,
   Kas & bank Rp127.270.000). Coba alur: ubah tahap lead LD-001, lalu cek halaman lain
   ikut berubah — keputusan tersimpan di database, bukan di browser.

## 6. Setelah live — ganti data contoh dengan data klien
1. Perusahaan contoh **PT Meubel Sari Jaya** diganti nama & datanya lewat menu
   Pengaturan / data master (atau seed ulang dengan data klien).
2. Role default saat masuk adalah **Owner**; ganti role dari pemilih di sidebar
   untuk menguji hak akses tiap jabatan.
3. Jangan lupa: Form/Sheet lama (kalau ada) tidak terhubung otomatis — data masuk
   lewat aplikasi ini, bukan lewat spreadsheet.

## 7. Hal yang perlu diingat (pelajaran dari SuperTim)
- Dengan `cacheComponents: true` di `next.config`, halaman yang membaca database
  harus memanggil `connection()` dari `next/server` di tiap request — `export const dynamic`
  tidak bisa dipakai. Semua halaman di proyek ini sudah memanggilnya.
- Server Actions ada di `src/app/actions.ts` dan memakai `revalidatePath` — perubahan
  status langsung terlihat di semua perangkat.
- Skrip seed & migrasi harus dijalankan dengan `tsx --env-file=.env.local` karena
  dotenv hanya membaca `.env`, bukan `.env.local`.
- Jurnal yang tidak seimbang **ditolak** oleh `postJournal` — tidak ada jurnal
  setengah jadi yang masuk database.
