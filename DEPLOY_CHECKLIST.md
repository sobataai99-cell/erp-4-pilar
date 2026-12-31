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
Seed bersifat idempotent (bisa diulang, tidak duplikat) — **KECUALI untuk tabel
ber-id serial tanpa unique constraint** (lihat catatan Tahap 2 di bawah:
menjalankan seed.ts 2x pernah menggandakan stok/jurnal; sudah diperbaiki
dan dipagari unique constraint untuk COA, stok, dan batch).
Isinya: perusahaan contoh **PT Meubel Sari Jaya**, 29 modul + 8 role + matriks hak akses, COA 31 akun
(sebelum Tahap 2; 35 akun setelah Tahap 2),
master pelanggan/produk/BOM/karyawan, dan alur contoh **Ibu Sari** (lead WA → quotation
Q-001 → SO-001 20 meja → WO-001 → QC 19 lolos/1 rework → DO-001 → faktur INV-001 lunas)
beserta 15 jurnal yang semuanya seimbang (debit = kredit).

Verifikasi cepat (opsional, di SQL Editor Neon):
```sql
SELECT count(*) FROM applicants; -- bukan tabel ERP; cek ERP dengan:
SELECT count(*) FROM customers;      -- harus 3
SELECT count(*) FROM sales_orders;   -- harus 3
SELECT count(*) FROM journal_entries;-- harus 15
SELECT count(*) FROM chart_of_accounts; -- harus 35 (31 + 4 akun Tahap 2)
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
2. Role ditentukan oleh **akun login** (lihat bagian Tahap 2 di bawah) —
   pemilih role di sidebar sudah tidak ada lagi; masuk dengan akun yang
   rolenya sesuai untuk menguji hak akses tiap jabatan.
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

## Tahap 2 — Login + POS + Retur/PPn + Member + Batch (2026-12-10)

### Migrasi (diterapkan manual, sudah terverifikasi di Neon — 63 tabel)
- `drizzle/0001_cultured_pete_wisdom.sql` — 22 tabel baru + kolom baru
  (barcode/tax_class/is_serialized di products; discount/dpp/ppn di
  quotations, sales_orders, receivables; batch_id/warehouse di stock_moves).
  Diterapkan: `npx tsx --env-file=.env.local scripts/apply-migration.ts 0001_cultured_pete_wisdom.sql`
- `drizzle/0002_abnormal_ozymandias.sql` — unique constraint pencegah duplikat:
  COA per kode, stok per produk+gudang, batch per produk+gudang+nomor+kadaluarsa.
- Seed Tahap 2: `npx tsx --env-file=.env.local scripts/seed-tahap2.ts`
  (idempotent, aman diulang). Uji fungsional:
  `npx tsx --env-file=.env.local scripts/test-tahap2.ts` — **26/26 lolos**.

### Akun login contoh — password awal: `Rancang123` (semua akun)
**WAJIB diganti setelah login pertama** (menu Pengaturan → Keamanan).
2FA opsional per akun (aplikasi authenticator, mis. Google Authenticator).
| Username | Nama | Role | Karyawan |
|---|---|---|---|
| hartono | Hartono Wijaya | Owner | KRY-001 |
| andi | Andi Wijaya | Manajer | KRY-002 |
| dewi | Dewi Lestari | Finance | KRY-003 |
| rina | Rina Marlina | HRD | KRY-004 |
| agus | Agus Prasetyo | Marketing | KRY-005 |
| joko | Joko Susilo | Produksi | KRY-006 |

### Fitur baru & route
- Login + 2FA + approval multi-level + audit log: `/login`,
  `/pengaturan/keamanan`, `/pengaturan/perusahaan` (PKP, ambang approval,
  nomor faktur pajak, upload QRIS), `/pengaturan/approval`,
  `/pengaturan/audit-log`. Middleware/proxy mengalihkan yang belum login ke `/login`.
- POS: `/marketing/pos` (+ struk `/marketing/pos/struk/[id]`).
- Retur: `/marketing/retur`, `/produksi/retur-pembelian`.
- Pajak: `/finansial/pajak` (+ ekspor CSV `/finansial/pajak/export?periode=YYYY-MM`).
- Member: `/marketing/member` (juga bagian Member di `/marketing/customers`).
- Stok: `/produksi/stock` (filter gudang, batch + kadaluarsa <30 hari,
  transfer antar gudang, nomor seri); `/produksi/products`
  (barcode, klasifikasi pajak, serialized).

### Default & asumsi (dipakai bila brief tidak menyebut lain)
- PPn 11%, PKP default AKTIF; harga jual BELUM termasuk PPn (PPn ditambah
  di atas DPP). Nomor faktur pajak `010.000-26.XXXXXXXX` (8 digit urut).
- Approval: diskon quotation >10% → L1; PO >Rp10jt → L1, >Rp50jt → L2;
  retur >Rp5jt → L2 (retur selalu butuh approval); jual di bawah HPP → L1
  (dicatat, tidak diblokir); penyesuaian stok → L1 (dieksekusi saat disetujui).
  L1 = Manajer, L2 = Direktur/Owner.
- Member: tier Silver ≥Rp5jt, Gold ≥Rp20jt, Platinum ≥Rp50jt total belanja;
  1 poin per Rp10.000, 1 poin = Rp100, pengali Silver 1,25x / Gold 1,5x /
  Platinum 2x. Harga member Silver -5% / Gold -10% / Platinum -15%;
  harga quantity ≥10: -5%, ≥50: -10%.
- QRIS: gambar QRIS statis toko diunggah sekali di Pengaturan → Perusahaan;
  di POS tampil gambar + nominal, kasir tekan konfirmasi (tanpa gateway).
- POS tunai → Kas (1101); transfer/QRIS/EDC → Bank BCA (1102).
  Penjualan POS di bawah HPP dicatat ke approval, tidak diblokir.
- Member contoh: Ibu Sari Silver (2.125 poin), Budi Santoso Regular
  (450 poin), PT Karya Bersama Gold (3.825 poin). Voucher: LEBARAN10 (10%,
  min Rp500rb), HEMAT50 (Rp50rb, min Rp1jt), MEMBERBARU (Rp25rb, min Rp250rb).
- Kasir tanpa pelanggan (walk-in): SO + faktur tidak dibuat karena
  `sales_orders.customerId` NOT NULL — penjualan, jurnal, dan stok tetap jalan.
  Bila perlu SO untuk walk-in, tambahkan customer generik (mis. CUST-000).
- Voucher & poin yang dipakai di quotation langsung dikonsumsi saat
  quotation dibuat (dicatat di voucher_uses / point_ledger).
- Retur jual: barang "baik" kembali ke stok (batch = id retur), "rusak" tidak
  kembali; PPn refund dihitung dari porsi kena pajak (refund sudah termasuk PPn).
- `scripts/apply-migration.ts` kini menerima nama file migrasi sebagai argumen.

### Insiden data contoh (2026-12-10) — sudah diperbaiki
Menjalankan `src/db/seed.ts` 2x menggandakan isi tabel ber-id serial tanpa
unique constraint (COA 31→66, jurnal lines 39→78, stok 8→16, dst) karena
`onConflictDoNothing()` tanpa target konflik tidak mencegah duplikat.
Diperbaiki dengan dedupe + arahkan ulang referensi akun ke id pertama
(skrip sekali pakai, sudah dihapus). Semua hitungan kembali ke nilai seed.
Pagar yang dipasang: unique constraint migrasi 0002 (COA, stok, batch) +
`seed-tahap2.ts` dibuat idempotent (terbukti: dijalankan 3x tanpa duplikat).
**Jangan jalankan `src/db/seed.ts` ulang tanpa memeriksa dulu** — tabel
riwayat (stock_moves, journal_lines, dsb.) masih bisa ganda bila seed
dijalankan dua kali.

## Manajemen Pengguna (2026-12-10)

- Route `/pengaturan/pengguna` ("Pengguna" di bawah menu PENGATURAN,
  hanya tampil untuk Owner dan HRD). Halaman: daftar pengguna, buat
  pengguna baru (nama, username unik, role, kata sandi min 8 karakter),
  ubah (nama, role, aktif/nonaktif), reset kata sandi pengguna lain.
  Pengguna baru mulai dengan 2FA mati.
- Aturan akses (ditegakkan di server `src/lib/users.ts`, bukan hanya di UI):
  Owner melihat semua & boleh apa pun (dropdown 8 role termasuk Owner);
  HRD boleh buka halaman tapi akun Owner TIDAK MUNCUL dan aksi apa pun
  yang menyasar akun Owner DITOLAK server; role lain ditolak membuka halaman.
  Pengaman: tidak boleh nonaktifkan akun sendiri, tidak boleh ubah role
  sendiri, tidak boleh nonaktifkan/ubah role Owner aktif terakhir.
  Semua aksi tercatat di audit log.
- Modul "Pengguna" ditambahkan ke matriks hak akses (pillar HR):
  Owner=penuh, HRD=kelola, lainnya=none. Seed:
  `npx tsx --env-file=.env.local scripts/seed-pengguna.ts` (idempotent).
- Perbaikan data ikut seed ini: role pengguna contoh dinormalisasi ke nama
  katalog (dewi Finance→"Finance & Akuntansi", agus Marketing→"Marketing &
  Sales", joko Produksi→"Produksi & Gudang") — sebelumnya RBAC tidak
  mengenali nama pendek itu sehingga ketiga akun itu tidak mendapat hak
  akses modul apa pun. Kata sandi TIDAK diubah.
- Uji: `npx tsx --env-file=.env.local scripts/test-pengguna.ts` — **34/34
  lolos** (termasuk login HTTP end-to-end dengan akun baru, halaman
  sebagai HRD tanpa Owner, dan 3 permintaan palsu HRD ke akun Owner
  yang ditolak server). Pengguna uji dihapus sesudahnya; catatan audit
  tetap tersimpan.

## Perbaikan Leads & CRM (2026-12-10)

- Aturan data Amir: form tambah selalu di ATAS, daftar di bawah dengan
  filter + pagination (50 data/halaman, ada pilihan jumlah tampil).
  Semua field yang merujuk data master harus DROPDOWN (bukan teks bebas)
  supaya database rapi dengan kode unik. Lead diisi data lengkap sejak
  awal dan saat tahap "menang" dijadikan Customer tanpa input ulang.
- `/marketing/leads`: form "Tambah lead baru" pindah ke atas (Nama*,
  No. WA/Telepon*, Email, Alamat, Sumber dropdown, Perkiraan Nilai,
  Catatan); daftar di bawah dengan filter cari (nama/telepon/email/
  alamat), Sumber (dropdown), Tahap (dropdown), tombol Reset; pagination
  default 50/halaman, pemilih 25/50/100, navigasi Sebelumnya/Berikutnya
  + nomor halaman.
- Tombol "Jadikan Customer" pada lead tahap menang: buat Customer dari
  data lead (nama, telepon, email, alamat, sumber, catatan), CEK DUPLIKAT
  berdasar nomor telepon (dinormalisasi: hanya angka, 62 → 0) — bila
  sudah ada, tautkan ke customer itu tanpa membuat ganda; tautan disimpan
  di leads.customerId; tercatat di audit log. Customer hasil konversi
  muncul di Customer & After-Sales dan bisa dijadikan member di
  Member & Voucher. Logika di `src/lib/leads.ts` (murni database),
  server action tipis di `src/app/actions.ts`.
- Migrasi `drizzle/0003_leads-alamat-customer.sql`: kolom address +
  customerId di tabel leads (default ''). 5 lead contoh tetap utuh.
- Uji: `npx tsx --env-file=.env.local scripts/test-leads.ts` — **24/24
  lolos** (kolom baru, lead contoh utuh, konversi menang → customer,
  konversi kedua tidak menduplikat, dedupe telepon ke CUST-001,
  audit log, cleanup ke 5 lead + 3 customer); uji HTTP
  `scripts/test-leads-http.ts` lawan `next start` lokal — **24/24
  lolos** (form di atas daftar, filter cari/sumber/tahap, pagination
  25/50/100, tombol Jadikan Customer tampil). Data uji dibersihkan
  sesudahnya.

## Pipeline Penjualan — dashboard makro (2026-12-10)

- Kanban 6 kolom (semua kartu lead sekaligus) DIHAPUS — diganti dashboard
  makro + detail saat diklik, supaya halaman tidak penuh saat lead banyak.
- `/marketing/pipeline`: baris ringkasan (Lead aktif, Total nilai pipeline,
  Nilai sudah menang, Tingkat menang), 6 kartu tahap (jumlah orang + total
  Rp; Menang juga menampilkan jumlah Sales Order lewat lead → customer →
  sales order; Penawaran & Negosiasi menampilkan jumlah Quotation lewat
  quotations.leadId), klik kartu → tabel detail tahap itu di bawah
  (nama, sumber, nilai, telepon, tombol Lihat ke Leads & CRM). Default
  tahap terpilih "Baru". Tabel detail pagination 50/halaman.
  Kartu makro 2 kolom di HP, 3 kolom di desktop; angka pakai clamp.
- Definisi hitungan: Lead aktif = lead yang belum kalah; Total nilai
  pipeline = nilai tahap Baru s.d. Negosiasi + Menang; Tingkat menang =
  menang ÷ (menang + kalah), tampil "-" bila belum ada yang menang/kalah.
  Lead menang yang belum ditautkan ke customer menyumbang 0 SO.
- Logika hitung murni di `src/lib/pipeline.ts` (`computePipeline`) supaya
  bisa diuji langsung; halaman hanya memuat data + merender.
- Uji: `npx tsx --env-file=.env.local scripts/test-pipeline.ts` — **24/24
  lolos** (hitungan database asli: Baru 5 orang Rp67.500.000, sisanya 0,
  tingkat menang "-"; kasus sintetis tingkat menang, SO, quotation);
  uji HTTP `scripts/test-pipeline-http.ts` lawan `next start` lokal —
  **24/24 lolos** (tanpa login redirect ke /login, kartu makro, detail
  per tahap, pagination 50/halaman dengan 55 lead uji, tahap tidak dikenal
  kembali ke Baru). Data uji dibersihkan sesudahnya (5 lead contoh utuh).

## Pipeline digabung ke Leads & CRM (2026-12-10, opsi 1)

- Keputusan pemilik: menu Pipeline dihapus; Leads & CRM menjadi satu
  halaman dengan dua tampilan atas data yang sama — Daftar (default) dan
  Pipeline — lewat `?view=daftar` / `?view=pipeline`, dengan tab
  "Daftar" | "Pipeline" di atas halaman.
- Tampilan Daftar TIDAK BERUBAH (form di atas, filter + pagination,
  Jadikan Customer). Tampilan Pipeline memindahkan isi halaman pipeline
  lama: 4 kartu ringkasan + 6 kartu makro tahap + tabel detail tahap
  yang diklik (pagination 50/halaman). Hitungan PAKAI ULANG
  `src/lib/pipeline.ts` (computePipeline).
- Tombol "Lihat" di detail pipeline mengarah ke
  `/marketing/leads?view=daftar&tahap=<tahap>` (mendarat di daftar kerja
  yang sudah terfilter).
- Route `/marketing/pipeline` dipertahankan sebagai redirect ke
  `/marketing/leads?view=pipeline` (tahap + page dipertahankan).
  Redirect DITERAPKAN DI `src/proxy.ts` (307 HTTP) — redirect() di page
  saja TIDAK cukup karena cacheComponents/PPR: page ter-render sebagai
  shell 200 + instruksi navigasi klien. Page redirect tetap ada sebagai
  cadangan. Tanpa login, /marketing/pipeline tetap dialihkan ke /login
  dulu (cek auth jalan sebelum redirect pipeline).
- Sidebar: entri "Pipeline Penjualan" disembunyikan (filter di
  `src/components/SidebarLoader.tsx`); kartu modul yang sama juga
  disembunyikan di halaman ringkasan Marketing (`/marketing`).
  Baris modul "Pipeline Penjualan" di database + matriks hak akses
  DIBIARKAN apa adanya (tidak merusak RBAC) — akses tampilan Pipeline
  kini mengikuti hak akses modul "Leads & CRM".
- Uji: `npx tsx --env-file=.env.local scripts/test-leads-merge-http.ts`
  — **26/26 lolos** (tab berpindah, hitungan database asli Baru 5 orang
  Rp67.500.000, redirect route lama + pertahankan tahap/page, sidebar &
  halaman Marketing tanpa tautan pipeline, Lihat → Daftar terfilter);
  regresi `scripts/test-leads-http.ts` — **24/24 lolos**. Data uji
  dibersihkan (5 lead contoh utuh).

## Dashboard 7 Jurus Banjir Order — Lapis 1 BRM 2.0 (2026-12-10)

- Tanpa migrasi database, tanpa ubah skema/data. Semua angka dihitung
  dari data yang sudah hidup; yang belum ada datanya tampil
  "Belum ada data" (bukan angka karangan).
- Modul hitung baru `src/lib/tujuh-jurus.ts` (`computeTujuhJurus`,
  pola `computePipeline`): omzet bulan berjalan vs target (konvensi
  halaman Target: SO menurut tanggal kirim), % lolos antar tahap
  pipeline, repeat/ATV/frekuensi/pemasukan per pelanggan, lead & order
  per kanal, lead per campaign + biaya per lead, lead referral, member
  & voucher. Halaman `/marketing/tujuh-jurus`: baris Realita vs Target,
  Double Funnel (akuisisi + retensi), 7 kartu jurus dengan tautan ke
  halaman terkait. Angka besar pakai clamp (tidak keluar kartu di HP).
- Sidebar: entri "7 Jurus Banjir Order" disisipkan setelah "Leads & CRM"
  di `src/components/SidebarLoader.tsx` — mengikuti hak akses modul
  Leads & CRM (hanya muncul bila role boleh melihat Leads & CRM).
  BUKAN modul di database: `CATALOG_MODULES` + matriks hak akses
  tidak disentuh. Rute ditambahkan di `src/lib/menu.ts`
  (`MODULE_ROUTES`). Proxy sudah melindungi route baru (tanpa login
  dialihkan ke /login).
- KOREKSI terhadap kajian BRM: klaim "tidak ada lead yang terhubung ke
  campaign" TERNYATA SALAH untuk data contoh saat ini — seed mengisi
  `campaignId` (LD-001 & LD-005 → CMP-001, LD-003 → CMP-002), jadi
  biaya per lead BISA dihitung (CMP-001 Rp2.500.000/lead, CMP-002
  Rp8.000.000/lead). Yang benar-benar belum ada: form lead tetap
  tidak punya dropdown Campaign (lead baru tidak akan terhubung).
  Juga: sumber "Referensi" (ejaan lama di data contoh, LD-002) dihitung
  sebagai referral bersama "Referral".
- Nilai database saat ini (Des 2026): 5 lead semua Baru Rp67.500.000;
  omzet Des Rp4.500.000 (hanya SO-002 bertanggal kirim Des) vs target
  Rp25.000.000 = 18%; 5 SO total Rp68.500.000; repeat 2 dari 3 pembeli
  (67%); rata-rata transaksi Rp13.700.000; frekuensi 1,67×; pemasukan
  per pelanggan Rp22.833.333; 2 campaign (1 aktif, budget total
  Rp13.000.000); 3 member (6.400 poin).
- Uji: `scripts/test-tujuh-jurus.ts` — **34/34 lolos** (angka database
  asli + kasus sintetis konversi/repeat/campaign tanpa lead/tanpa
  target/data kosong); `scripts/test-tujuh-jurus-http.ts` — **22/22
  lolos** (tanpa login redirect, angka dashboard, tautan kartu, sidebar
  menampilkan entri, HRD tanpa akses Marketing TIDAK melihat entri);
  regresi `scripts/test-leads-merge-http.ts` — **26/26 lolos**.

## Ganti nama modul "Leads & CRM" → "Lead & Pipeline" (2026-12-10)

- Keputusan pemilik: hanya nama tampilan yang berubah; isi TIDAK berubah
  (tab Daftar = Lead seperti yang sudah ada, tab Pipeline = dashboard
  makro yang sudah benar). Route TETAP `/marketing/leads`; tab "Daftar" |
  "Pipeline" tetap; redirect `/marketing/pipeline` tetap jalan.
- Identitas modul: hak akses (RBAC) dikunci oleh id numerik `modules.id`
  di tabel `permissions` — BUKAN oleh nama. Nama dipakai sebagai kunci
  lookup di kode (`getPermissionMap`, `MODULE_ROUTES`, `canManage`,
  `defaultLevel`), jadi nama harus konsisten di tiga tempat sekaligus:
  katalog (`src/lib/catalog.ts`), semua lookup nama di kode, DAN baris
  modul di database. Dua baris modul bernama lama (id 1 dan 30, dari
  insiden seed ganda) diganti namanya lewat UPDATE (tanpa migrasi skema):
  `UPDATE modules SET name='Lead & Pipeline' WHERE name='Leads & CRM'`
  — tautan permissions (per moduleId) tetap utuh.
- File diubah: `src/lib/catalog.ts` (nama modul + `defaultLevel` Staff),
  `src/lib/menu.ts` (kunci MODULE_ROUTES), `src/lib/leads.ts`,
  `src/components/SidebarLoader.tsx`, `src/app/marketing/page.tsx`,
  `src/app/marketing/leads/page.tsx` (judul + canManage + aria-label),
  `src/app/marketing/leads/PipelineView.tsx`,
  `src/app/marketing/pipeline/page.tsx`,
  `src/app/marketing/tujuh-jurus/page.tsx` (tautan "Lihat Lead &
  Pipeline"), `src/proxy.ts`, skrip uji. Tidak ada lagi teks
  "Leads & CRM" di kode maupun di tampilan.
- Uji: `scripts/test-rename-lead-pipeline-http.ts` — **22/22 lolos**
  (judul baru, sidebar + kartu Marketing + matriks hak akses tampil
  nama baru, HRD tidak melihat menu, redirect lama jalan, 5 lead utuh,
  2 baris modul bernama baru); regresi merge 26/26, leads 24/24,
  tujuh-jurus 22/22.
- Catatan uji: sidebar adalah komponen klien — nama modul tampil di
  payload flight sebagai `Lead \u0026 Pipeline`, bukan teks HTML biasa;
  uji harus memeriksa bentuk itu.

## Ubah username di tempat (2026-12-10)

- Keputusan pemilik: ubah username DI TEMPAT (bukan buat akun baru +
  hapus lama), supaya jejak audit & riwayat kerja pengguna tetap utuh.
- Form "Ubah pengguna" (`/pengaturan/pengguna`) kini punya field
  USERNAME (terisi nama sekarang, bisa diedit). Aturan sama seperti
  pembuatan akun: minimal 3 karakter, tanpa spasi, unik — ditegakkan
  di server (`src/lib/users.ts` `updateUser`, parameter `username`
  opsional supaya pemanggil lama tanpa username tetap jalan).
  Nama disimpan lowercase seperti pembuatan akun; bila nama sama
  (beda huruf besar/kecil saja) dianggap tidak berubah.
- Perubahan username dicatat di audit log sebagai peristiwa sendiri
  ("Username diubah", note "Username X diubah menjadi Y oleh ...").
  Kata sandi, 2FA, dan role tidak berubah akibat ganti username.
- Sesi login yang sedang jalan tetap berlaku (sesi terikat `userId`,
  bukan nama — diverifikasi di `src/lib/auth.ts`).
- Aturan yang sudah ada tetap berlaku: HRD tetap tidak bisa menyentuh
  akun Owner (termasuk ganti username-nya — dicek di server);
  ganti username akun sendiri BOLEH, form menampilkan peringatan
  bahwa login berikutnya memakai nama baru.
- Perbaikan ikut: `scripts/test-pengguna.ts` membandingkan nama
  Hartono dengan "Hartono Wijaya" yang sudah kedaluwarsa (nama
  tampilan pemilik kini "M Amirur Rosyidin") — diubah membandingkan
  dengan nama di awal uji, supaya uji tidak gagal bila pemilik
  mengganti nama tampilannya lagi.
- Uji: `scripts/test-ubah-username.ts` — **32/32 lolos** (rename +
  login nama baru, sesi lama tetap berlaku, nama kembar/tidak valid
  ditolak, HRD ke Owner ditolak, ganti nama sendiri, kompatibilitas
  tanpa username, audit log, pengguna lain utuh);
  `scripts/test-ubah-username-http.ts` — **12/12 lolos** (route
  terlindungi, sesi lama tetap 200 setelah rename, field Username
  ada di kedua form); regresi `scripts/test-pengguna.ts` — **34/34
  lolos**. Pengguna uji dihapus sesudahnya; catatan audit tetap
  tersimpan.

## Distribusi Target Omzet — bangun ulang halaman (2026-12-10)

- Keputusan pemilik 2026-12-10: menu "7 Jurus Banjir Order" diganti
  menjadi **"Distribusi Target Omzet"**; corong atas "New Customer",
  corong bawah "Eksisting Customer". Klarifikasi pemilik (mengikat):
  (A) angka "3" Eksisting = 3 STRATEGI — Beli Lagi, Lebih Banyak,
  Referral (Jurus 5–7), BUKAN 3 channel; (B) semua transaksi harus ada
  ID pelanggan — khusus POS dibuatkan pelanggan generik "Pelanggan
  Retail" (ember, bukan orang); (C) New vs Eksisting dari ID unik
  pelanggan SEUMUR HIDUP, periode bulan hanya jendela laporan target;
  (D) Tahu/Tertarik/Datang DITUNDA, tetap "Belum ada data".
- Pelanggan Retail: baris `CUST-RETAIL` di tabel customers (sumber
  Walk-in, notes penanda ember) — dibuat lewat seed idempotent
  `scripts/seed-retail-customer.ts` (ON CONFLICT DO NOTHING) + baris
  yang sama di `src/db/seed.json`. Diterapkan ke Neon live: tepat
  1 baris. Alur POS (`src/app/actions-pos.ts` `createPosSale`): kasir
  tanpa pelanggan/member -> transaksi tercatat atas Pelanggan Retail;
  TIDAK dibuatkan SO/faktur (seperti walk-in sebelumnya), tapi
  penjualan + jurnal + stok tetap jalan.
- Target dipecah: migrasi `drizzle/0004_target-new-eksisting.sql`
  (kolom `target_new` + `target_existing` di `sales_targets`, default
  0 = belum dipecah; diterapkan manual via
  `scripts/apply-migration.ts`, jurnal idx 4). Pembagian diisi di
  halaman Target & Laporan Penjualan (form `TargetSplitForm.tsx`,
  server action `updateTargetSplit` di `src/app/actions-targets.ts`:
  cek `canManage("Target & Laporan Penjualan")`, New + Eksisting
  harus sama dengan Total, tercatat di audit log).
- Hitungan baru (`src/lib/tujuh-jurus.ts` ditulis ulang): transaksi
  didedup (SO dari POS dihitung lewat baris POS-nya); tanggal SO =
  deliveryDate (SO tanpa tanggal kirim tidak masuk bulan mana pun,
  tapi tetap dihitung di total seumur hidup), POS = createdAt; transaksi
  pertama tiap pelanggan seumur hidup; realisasi bulanan New /
  Eksisting / Retail; corong New (masuk/warm/hot + pecahan
  Penawaran+Negosiasi/sukses/gagal + % lolos); corong Eksisting per
  3 strategi + lapis member + bucket retail; kanal "POS Retail".
- Halaman (`src/app/marketing/tujuh-jurus/page.tsx` ditulis ulang):
  judul "Distribusi Target Omzet" (judul kecil "7 Jurus Banjir
  Order" tetap di dalam halaman); baris Realita vs Target dipecah
  New/Eksisting; 7 kartu jurus dipertahankan sebagai angka pendukung.
  Nama menu diganti di `src/lib/menu.ts` +
  `src/components/SidebarLoader.tsx` (hak akses tetap mengikuti
  modul Lead & Pipeline). Konsep diperbarui:
  `workspace/goals/erp-4-pilar-blueprint-and-operational-dashboard/files/konsep-distribusi-target-omzet.md`.
- Angka data contoh (Des 2026): 5 lead semua Baru Rp67.500.000;
  3 pelanggan, 5 SO Rp68.500.000; POS kosong -> retail Rp0; repeat
  2 dari 3 = 67%; rata-rata transaksi Rp13.700.000; frekuensi 1,67x;
  pemasukan per pelanggan Rp22.833.333; realisasi Des Rp4.500.000
  dari target Rp25.000.000 = 18% (semuanya New — SO-002 transaksi
  pertama Budi Santoso).
- Uji: `scripts/test-tujuh-jurus.ts` (murni + sintetis: konversi,
  dedup SO-dari-POS, Retail, New seumur hidup, pembagian target,
  data kosong); `scripts/test-tujuh-jurus-http.ts` (route
  terlindungi, judul/label baru, sidebar baru, HRD tidak melihat);
  `scripts/test-pos-retail.ts` (penjualan POS nyata tanpa pelanggan
  lewat action RSC: customerId=CUST-RETAIL, tanpa SO/faktur,
  dashboard menghitung di bucket retail; SEMUA yang dibuat dibersihkan
  — pos_sale + item, jurnal + baris jurnal, transaksi kas + saldo,
  faktur pajak + nomor urut, stok + mutasi; audit log dibiarkan
  karena append-only). Regresi: test-leads-merge-http 26/26,
  test-leads-http 24/24, test-pengguna 34/34.

## OmniChat + aturan kontak lead (2026-12-11)

- Keputusan pemilik: nomor WA TIDAK wajib — yang wajib minimal SATU jalur
  kontak yang jelas, identitas mengikuti channel: WhatsApp/Walk-in →
  nomor WA; Instagram/Facebook/TikTok → username; Marketplace → nama
  akun; Pameran → nomor WA/kartu nama. Kontak BISA DILENGKAPI DI
  KEMUDIAN HARI (lead yang awalnya hanya username bisa ditambah nomor
  WA belakangan, begitu pula sebaliknya).
- Migrasi `drizzle/0005_leads-contact-handle.sql`: kolom `contact_handle`
  di leads (default ''), diterapkan manual via apply-migration.ts, jurnal
  idx 5. "Facebook" ditambahkan ke LEAD_SOURCES (sebelumnya tidak ada,
  padahal OmniChat punya tab Facebook).
- Form tambah lead: field baru "Nama akun / username"; telepon tidak lagi
  required; server menolak bila telepon DAN handle sama-sama kosong
  (Nama + Sumber tetap wajib). Pencarian lead ikut mencari username.
- Tombol klik-kontak di kolom "Kontak" daftar lead (TANPA API, hanya
  tautan, tab baru): WA → wa.me/62… (hanya nomor HP 08/628; nomor
  rumah/kantor 031… tampil sebagai teks saja), IG → instagram.com/,
  FB → facebook.com/, TikTok → tiktok.com/@, Marketplace → nama akun
  sebagai teks. Logika tautan di `src/lib/kontak.ts`.
- "Lengkapi kontak" (details/summary) di tiap baris lead + panel detail
  OmniChat: ubah nomor WA dan/atau username; validasi minimal satu jalur
  tetap ada (tidak boleh dikosongkan semua); perubahan tercatat di audit
  log ("Kontak lead … diubah"). Server action `updateLeadContact` di
  `src/app/actions.ts` (logika di `src/lib/leads.ts`), kembali ke halaman
  asal lewat `returnTo` + pesan berhasil/gagal.
- Jadikan Customer untuk lead yang hanya punya handle tetap jalan
  (tanpa cek duplikat telepon; catatan customer mencantumkan akun).
- Halaman `/marketing/omnichat` ("OmniChat" di sidebar setelah
  "Distribusi Target Omzet", hak akses mengikuti modul Lead & Pipeline —
  HRD tidak melihat entri; BUKAN modul database): banner "Belum
  terhubung API — chat dibuka di aplikasi aslinya" + Tahap L4; tab
  WhatsApp, Instagram, Facebook, TikTok, Marketplace, Lainnya (Walk-in,
  Pameran, Referral, Referensi, Lainnya); daftar percakapan = lead yang
  sudah ada (satu lead = satu percakapan, tanpa pesan karangan); klik →
  panel detail (data lead + tombol klik-kontak + catatan tindak lanjut +
  jalur pemanasan + form Lengkapi kontak + tautan ke Lead & Pipeline).
  Panel detail default = lead terbaru di channel itu.
- Uji: `scripts/test-leads-kontak.ts` — **29/29 lolos** (helper tautan,
  penolakan tanpa kontak, lengkapi kontak + audit log, konversi
  handle-saja); `scripts/test-omnichat-http.ts` — **37/37 lolos**
  (route terlindungi, tab + tautan per channel, panel detail, form,
  sidebar + HRD, POST action createLead/updateLeadContact). Regresi:
  test-leads 24/24, test-sumber-wajib 3/3, test-pipeline 24/24,
  test-tujuh-jurus 56/56, test-leads-http 25/25, test-leads-merge-http
  26/26, test-leads-sort-http 36/36.
- Pelajaran uji: POST form biasa ke server action ditolak 400 (form
  dirender action=""); pemanggilan action FormData lewat fetch harus
  meniru React encodeReply — field asli `_1_<nama>`, field model `"0"`
  berisi `["$K1"]`, dan `"0"` HARUS terakhir (kalau di awal, action
  menerima FormData kosong). Lihat `postAction` di
  scripts/test-omnichat-http.ts.
- LIVE 2026-12-11 (commit `5d8f75fa`, deploy `dpl_F171N3BKNu7tYY948wFq2QAy2QwB`
  READY; /marketing/omnichat tanpa login → 307 ke /login).

## Perbaikan audit F1 + F4 (2026-12-11)

- Keputusan pemilik: **F1** — realisasi dihitung dari yang SUDAH TERKIRIM
  dan/atau SUDAH TERTAGIH, bukan deadline/tanggal rencana; **F4** — poin
  member diberikan saat FAKTUR/INVOICE TERBIT (SO "baru" tidak dapat poin),
  retur membalik poin.
- F1 — `src/lib/tujuh-jurus.ts` ditulis ulang: SO jadi transaksi hanya
  bila ada DO (tanggal kirim nyata) dan/atau faktur; `deliveryDate`
  (rencana) tidak dipakai; nilai = jumlah faktur bila sudah difakturkan
  (SO-001: 19 meja Rp16.150.000, bukan total SO Rp17jt); transaksi pertama
  (New vs Eksisting) memakai tanggal nyata. Halaman
  `/marketing/tujuh-jurus` memuat DO + faktur (`loadDeliveries`,
  `loadReceivables`). Konsekuensi data contoh: realisasi Des 2026
  Rp4.500.000 (18%) → **Rp0 (0%)**; Nov tetap Rp41.650.000 (SO-001 +
  SO-003); pembeli 3 → 2, repeat 67% → 0%.
- F4 — `confirmDelivery` (`src/app/actions.ts`) memanggil `awardPoints`
  + `refreshMemberAfterSale` saat faktur terbit (poin memakai tier saat
  ini, seperti POS; tidak ada dobel karena DO yang sudah diterima tidak
  diproses ulang). `executeSalesReturn` (`src/lib/returns.ts`) membalik
  poin sebanding refund (dibatasi saldo; ledger type "pakai", refType
  "retur_jual"). Koreksi data contoh (`scripts/correct-member-f4.ts`,
  idempotent, tercatat di audit log): MBR-001 Rp17jt/2125 poin →
  Rp16.150.000/2018 poin (INV-001); MBR-002 Rp4,5jt/450 poin → Rp0/0
  (belum ada faktur); MBR-003 tetap Rp25,5jt/Gold/3825 poin (INV-002).
  Pelajaran koreksi: baris seed ledger punya refType "seed" + refId
  "tahap2" (dua kolom) — bukan satu nilai "seed tahap2"; skrip pertama
  sempat menggandakan poin karena filter salah, diperbaiki lalu
  dijalankan ulang (audit log mencatat kedua jalan — jejak jujur).
- Konsep diperbarui:
  `workspace/goals/erp-4-pilar-blueprint-and-operational-dashboard/files/konsep-distribusi-target-omzet.md`
  (amandemen 2026-12-11).
- Uji: `scripts/test-f1-f4.ts` — baru (F1 data hidup Des/Nov, F4 member
  contoh + ledger, e2e SO → DO → faktur → poin lewat action RSC, retur
  membalik poin; semua data uji dibersihkan); `scripts/test-tujuh-jurus.ts`
  + `test-tujuh-jurus-http.ts` + `test-pos-retail.ts` diperbarui ke
  aturan baru (username Owner kini `amirur`, bukan `hartono`).
- Aturan tabel lead (Amir 2026-12-11, ANTRE setelah F1+F4 — BELUM
  dikerjakan): TIDAK ada kolom Kontak sendiri — info kontak tampil di
  bawah nama dan BISA DIKLIK; TIDAK ada tombol "Lengkapi kontak" di lead
  (juga di panel OmniChat) — lengkapi data di halaman Data Customer;
  TIDAK ada tombol Simpan di kolom Aksi — pilih di dropdown tahap
  langsung tersimpan otomatis. Tabel lengkap dan berurutan hanya ada di
  submenu Data Customer.

## Restrukturisasi menu Marketing / Sales / Purchasing (2026-12-13)

- Keputusan pemilik: menu Marketing dipecah menjadi **Marketing**
  (Lead & Pipeline, OmniChat, Campaign & Promosi, Distribusi Target
  Omzet), **Sales** (Quotation & Penawaran, Sales Order & Kontrak,
  Kasir POS, Customer & After-Sales, Member & Voucher, Retur Penjualan,
  Target & Laporan Penjualan), dan **Purchasing** (Supplier &
  Purchasing, Retur Pembelian — dipindah dari Produksi). Produksi
  tersisa Master Produk & BOM, Inventory & Gudang, Perencanaan
  Produksi, Work Order / SPK, Quality Control, Pengiriman &
  Distribusi. Finansial dan HR tidak berubah. Urutan sidebar:
  Marketing, Sales, Purchasing, Produksi, Finansial, HR, Pengaturan.
  Brand produk tetap **ERP 4 Pilar**.
- Route/URL modul TIDAK berubah (Sales tetap `/marketing/*`, Purchasing
  tetap `/produksi/suppliers` dan `/produksi/retur-pembelian`).
  Halaman arahan baru `/sales` dan `/purchasing`; `/marketing` dan
  `/produksi` disesuaikan. Kartu Dashboard menjadi enam menu.
  Sales memakai aksen sky, Purchasing oranye.
- RBAC tidak berubah: hak akses mengikuti modul, bukan menu. Bagian
  sidebar hanya tampil bila role punya akses ke minimal satu
  sub-menu. Pipeline Penjualan tetap tersembunyi. OmniChat dan
  Distribusi Target Omzet tetap entri sidebar saja (bukan modul DB)
  mengikuti akses Lead & Pipeline, dengan urutan Lead & Pipeline →
  OmniChat → Campaign & Promosi → Distribusi Target Omzet.
- Database: `scripts/update-menu-sections.ts` memperbarui
  `modules.pillar` + `modules.sort_order` semua baris modul standar
  (termasuk duplikat lama) mengikuti katalog; 60 baris berubah pada
  jalan pertama, jalan kedua tidak mengubah apa pun (idempotent).
  Perubahan tercatat satu kali di audit log ("Menu sidebar
  direstrukturisasi"). ID modul, `enabled`, dan seluruh baris
  `permissions` tidak diubah; matriks tetap 280 pasangan role-modul
  unik (35 modul unik termasuk Pengguna × 8 role). Loader
  `loadModules`/`loadRoles`/`loadPermissions` kini menampilkan baris
  unik terurut menu (duplikat lama tetap di DB, tidak dihapus).
- Menu berpanah (aturan tetap pemilik 2026-12-13): seluruh baris menu
  adalah tombol toggle `▸`/`▾`; klik menu aktif yang terbuka
  menutupnya (klik manual menang atas pathname), pindah halaman
  me-reset ke default menu aktif terbuka. Item pertama sub-menu tiap
  pilar adalah **Ringkasan** ke halaman arahan pilar itu.
- Uji lokal lawan database asli + server `next start -p 3101`:
  `test-menu-sections` 33/33 (katalog, RBAC default, toggle, DB,
  matriks, loader); `test-menu-sections-http` (sidebar Owner persis,
  visibilitas agus/joko/rina, kartu Dashboard, enam halaman arahan,
  Ringkasan + default toggle, matriks 35 modul, route lama);
  regresi test-leads 24/24, test-leads-http 25/25,
  test-leads-kontak 30/30, test-leads-merge-http 26/26,
  test-leads-sort-http 36/36, test-leads-tabel-rapi 8/8,
  test-leads-tabel-rapi-http 24/24, test-omnichat-http 39/39,
  test-pipeline 24/24, test-pipeline-http 24/24,
  test-tujuh-jurus 67/67, test-tujuh-jurus-http 31/31,
  test-f1-f4 32/32, test-pengguna 34/34 (CLEANUP=1).
- Push/deploy: satu snapshot push GitHub (file teks UTF-8 saja, tiga
  PNG logo/icon yang sudah ada di remote dikecualikan, sync record
  tidak ikut); SHA hasil push dicatat di sync record lokal, lalu
  Vercel auto-deploy diverifikasi READY dan route terlindungi live
  tanpa login harus redirect ke `/login`.

## Tombol Keluar di pojok kanan atas kartu pengguna (2026-12-13)

- Tindak lanjut kecil: tombol **Keluar** di kartu pengguna sidebar
  (`src/components/Sidebar.tsx`) digeser dari bawah role ke **pojok
  kanan atas kartu yang sama, di sebelah nama** (kartu menjadi
  `flex items-start`: nama + role di kiri, tombol Keluar `shrink-0`
  di kanan). Fungsi logout (`logoutAction`) tidak berubah sama
  sekali. Kartu yang sama dipakai sidebar desktop dan drawer HP,
  jadi berlaku di kedua tampilan. Struktur menu
  Marketing/Sales/Purchasing tidak disentuh.
- Uji lokal lawan database asli + server `next start -p 3101`:
  `test-keluar-posisi-http` 7/7 (baru: kartu flex items-start, nama +
  role tampil, tombol Keluar di dalam kartu setelah blok nama/role,
  form server action tetap, form lama `mt-2` sudah tidak ada);
  regresi `test-menu-sections-http` 51/51, `test-pengguna` 34/34
  (CLEANUP=1). tsc + build bersih.

## Pengaturan = menu berpanah + simbol menu (2026-12-14)

- Bagian **PENGATURAN** di sidebar tidak lagi label bagian tersendiri
  yang selalu terbuka: kini satu menu berpanah **Pengaturan** (▸/▾,
  seluruh baris tombol toggle, klik saat terbuka menutup termasuk saat
  halaman aktif di dalamnya, pindah halaman me-reset ke default) dengan
  sub-menu Keamanan, Perusahaan, Approval (lencana jumlah menunggu juga
  tampil di baris menu saat tertutup), Audit Log, Pengguna
  (Owner/HRD), dan Hak Akses (Owner/Direktur — sebelumnya blok
  terpisah, sekalian masuk sub-menu). Tidak ada halaman landing
  `/pengaturan`, jadi tidak ada item Ringkasan. Visibilitas per role
  tidak berubah; menu tampil bila ada minimal satu sub-item.
  Berlaku sidebar desktop + drawer HP (komponen sama).
- **Simbol menu, bukan singkatan huruf**: Marketing megafon, Sales
  grafik naik, Purchasing paket, Produksi pabrik, Finansial dompet,
  HR orang-orang, Pengaturan roda gigi, Dashboard grid — ikon garis
  satu set gaya Lucide sebagai SVG inline di `Sidebar.tsx` (tanpa
  dependency baru), simbol putih di ubin warna aksen menu. Sub-menu
  Pengaturan berikon kecil sejenis (perisai, gedung, centang, gulungan,
  orang, kunci); sub-menu pilar tetap teks saja supaya tidak ramai.
  Keadaan diciutkan: simbol di tengah + `title` nama menu.
- Uji lokal lawan database asli + server `next start -p 3101`:
  `test-pengaturan-menu-http` 40/40 (baru: toggle Pengaturan, default
  tertutup di Dashboard, terbuka di halaman pengaturan, sub-menu +
  simbol lengkap, visibilitas Owner/HRD/Marketing & Sales, collapsed
  title + justify-center, ubin huruf lama hilang); regresi
  `test-menu-sections` 33/33, `test-menu-sections-http` 51/51 (angka
  menu tertutup di Dashboard diperbarui 6 → 7), `test-pengguna` 34/34
  (CLEANUP=1), `test-keluar-posisi-http` 7/7. tsc + build bersih.

## Target Omzet Tahunan + Bulanan Berjalan + Tutup Buku (2026-12-15)

Konsep terkunci pemilik (`konsep-target-omzet-tahunan-bulanan.md` di
workspace goal ERP) dibangun + live dalam satu push, sekalian ganti
nama tahap lead "kualifikasi" → **Prospek** (keputusan pemilik hari
yang sama).

- **Input target setahun**: halaman Target & Laporan Penjualan kini
  grid 12 bulan untuk tahun terpilih (`?tahun=`), tiap bulan New +
  Eksisting diisi manual, total per bulan + total tahunan sementara
  (New/Eksisting/total) terhitung saat mengisi. Simpan ke
  `sales_targets` per bulan (`saveYearTargets`), audit log mencatat
  total tahunan + bulan berubah, hanya role pengelola modul Target.
  Bulan lama yang totalnya tercatat tapi pembagian belum diisi
  (November 2026 Rp20jt, 0/0) TIDAK terhapus saat grid disimpan
  kosong — total lama dipertahankan sampai pembagiannya diisi.
  Desember 2026 tetap New Rp5.000.000 + Eksisting Rp20.000.000.
  Tabel target vs realisasi 12 bulan di halaman yang sama memakai
  hitungan Distribusi.
- **Dashboard Distribusi** (`/marketing/tujuh-jurus`): filter
  **Bulan ini | Tahun ini | Pilih bulan**. Awal: kartu bulan ini
  (target, realisasi, %, ritme pro-rata hari berjalan) + ringkasan
  tahun berjalan (target tahunan, realisasi kumulatif, %, sisa
  target, rata-rata sisa beban per sisa bulan). Tahun ini: tabel
  12 bulan target vs realisasi + hutang terbawa + status periode.
  Corong New/Eksisting mengikuti periode terpilih. Kartu statistik
  tetap lentur di HP (aturan clamp).
- **Hutang target per kantong** (New dan Eksisting terpisah):
  hutang = target kumulatif s.d. bulan lalu − realisasi kumulatif
  s.d. bulan lalu dalam tahun berjalan; negatif tampil sebagai
  tabungan/kelebihan. Beban bulan = target bulan + hutang. Reset
  tiap Januari. Bulan lama yang pembagiannya belum diisi masuk
  hutang total, tetapi hutang per kantong diberi catatan belum
  termasuk bulan itu. Contoh dokumen terverifikasi di uji:
  Jan–Mar target Rp75jt realisasi Rp63jt → hutang Rp12jt; April
  target Rp25jt realisasi Rp30jt → sisa hutang Rp7jt.
- **Realisasi berdasarkan TANGGAL FAKTUR** (menggantikan aturan F1
  lama "terkirim dan/atau tertagih"): SO dihitung saat faktur terbit
  (`receivables.invoice_date`, migrasi 0007 + backfill dari tanggal
  kirim DO: INV-001 2026-11-25, INV-002 2026-11-28), nilai = jumlah
  faktur; terkirim belum difakturkan TIDAK dihitung. POS dari
  tanggal struk, faktur POS didedup. Retur selesai mengurangi bulan
  retur terjadi (tanggal retur dibuat — belum ada `executed_at`).
  New vs Eksisting dari transaksi pertama seumur hidup (faktur/POS
  pertama). Pelanggan Retail baris tersendiri. Angka contoh tetap:
  November 2026 Rp41.650.000, Desember 2026 Rp0.
- **Tutup Buku** (cut-off MANUAL, tidak ada kunci otomatis): modul
  baru Finansial → **Tutup Buku** (`/finansial/tutup-buku`, sub-menu
  bersimbol gembok), tabel `period_closings` (migrasi manual
  `drizzle/0007_tutup-bulan.sql`, terverifikasi di Neon). Daftar
  12 bulan + status + siapa menutup/kapan + alasan buka kembali.
  Tutup Bulan hanya Owner/Finance & Akuntansi, dengan layar
  konfirmasi angka final; buka kembali hanya Owner + wajib alasan;
  keduanya audit log. Bulan terkunci menolak di server: faktur dari
  pengiriman (`confirmDelivery`), penjualan POS, jurnal manual,
  retur penjualan/pembelian, dan semua jurnal lewat `postJournal` —
  dengan pesan jelas yang tampil di halaman Pengiriman/Jurnal.
  Pengingat "bulan lalu belum ditutup" di dashboard + Distribusi;
  status bulan + tautan Tutup Buku di Distribusi.
  RBAC modul Tutup Buku: Owner penuh, Direktur approve, Manajer
  lihat, Finance & Akuntansi kelola, HRD/Marketing & Sales/
  Produksi & Gudang/Staff none (matriks 36 modul × 8 role = 288).
  Role none tidak melihat menu; halaman langsung tetap bisa dibuka
  untuk melihat status tanpa tombol (pola lama aplikasi).
- **Nama tahap Prospek**: nilai tersimpan tetap `kualifikasi`
  (tanpa migrasi data, tidak ada lead kehilangan tahap), tampilan
  dipetakan lewat `STAGE_LABELS` di `catalog.ts` — dropdown tahap,
  filter, badge, tab Pipeline, OmniChat, catatan corong Distribusi
  ("Warm = tahap Prospek"), audit log. Label kapital rapi:
  Baru, Prospek, Penawaran, Negosiasi, Menang, Kalah. Corong Warm
  tetap menghitung tahap yang sama.
- Uji lokal lawan database asli + server `next start -p 3101`,
  tsc + build bersih: `test-target-omzet` 32/32 (baru: contoh
  hutang dokumen, tanggal faktur, retur, tutup/buka + pagar jurnal
  + role ditolak), `test-target-omzet-http` 27/27 (baru: tiga
  filter, grid + Desember utuh, visibilitas Tutup Buku per role,
  tutup/buka lewat action, banner, label Prospek). Regresi:
  `test-tujuh-jurus` 67/67 (ekspektasi disesuaikan aturan tanggal
  faktur), `test-f1-f4` 32/32, `test-menu-sections` 33/33,
  `test-menu-sections-http` 51/51 (sub-menu Finansial +Tutup Buku;
  pola HTML sub-menu disesuaikan bungkus span ikon),
  `test-pengguna` 34/34, `test-pos-retail` 33/33,
  `test-tujuh-jurus-http` 31/31, `test-pengaturan-menu-http` 40/40,
  `test-pipeline-http` 24/24. Cleanup terverifikasi: target
  Nov/Des utuh, tidak ada target 2099, `period_closings` kosong.

## Form "Tambah modul" dihapus (2026-12-16, keputusan pemilik)

- Kartu/form "Tambah modul baru" di Pengaturan → Hak Akses **dihapus**,
  beserta action `addModule` di `src/app/actions.ts`. Alasan: form itu
  sisa zaman konfigurator — hanya membuat nama modul kosong tanpa
  halaman/logika/relasi (kliknya lari ke dashboard). Modul sungguhan
  harus dikaji dulu (bs) lalu dikembangkan beneran: halaman, tabel,
  logika, relasi antar modul, entri matriks hak akses.
- Matriks hak akses dan aktif/nonaktifkan modul **tetap** — itu nyata.
- Database diperiksa (`scripts/check-modul-tambahan.ts`): 65 baris
  `modules`, semuanya standar (`isStandard=true`), **tidak ada modul
  tambahan** hasil form itu. Tidak ada yang perlu dibersihkan di DB;
  duplikat seed lama dibiarkan seperti sekarang.
- Komentar katalog (`src/lib/catalog.ts`) disesuaikan; pemeriksaan uji
  `test-menu-sections-http` kini memastikan form itu sudah tidak ada.

## Master orang + identitas customer + referral (2026-12-16, keputusan pemilik)

- **Migrasi manual `drizzle/0008_master-orang-referral.sql`** diterapkan
  ke Neon + terverifikasi (jurnal Drizzle idx 8): `employees.is_sales`;
  assignment sales di `leads`/`quotations`/`sales_orders`/`pos_sales`
  (`sales_employee_id` FK + `sales_no_sales` + check constraint);
  `referred_by_customer_id` di leads/customers; `sales_orders.lead_id`;
  `sales_targets.owner_employee_id` + `target_scope`; FK resmi
  `leads.customer_id`, `leads.campaign_id`, `quotations.customer_id`
  (kini nullable), `quotations.lead_id`, `sales_orders.quotation_id`
  (kini nullable), `users.employee_id`; string kosong lama menjadi
  NULL + trigger penormal agar kode lama tetap aman selama menunggu
  push; unique index parsial target perusahaan vs target per sales.
  Karyawan contoh bertanda sales: **Agus Prasetyo (KRY-005)** saja.
- **Sales wajib + "Tanpa sales" eksplisit**: dropdown hanya karyawan
  aktif `is_sales`; kosong ditolak server di lead, sales order, POS.
  Penyimpanan tiga keadaan: karyawan terisi = sales itu;
  `sales_employee_id=NULL, sales_no_sales=true` = pilihan sadar
  "Tanpa sales"; keduanya kosong = data lama "Belum tercatat"
  (tidak di-backfill). Quotation mewarisi sales lead; SO mewarisi
  quotation/lead dan bisa diganti; POS default karyawan dari akun
  login (`users.employee_id`) bila sales aktif, bisa diganti.
  Laporan per sales memisahkan kelompok Tanpa sales dan Belum tercatat.
- **Identitas customer model C**: lead/customer dua catatan terhubung;
  quotation boleh menempel lead tanpa customer; ID customer lahir saat
  SO dibuat (lead menjadi menang, referral terbawa). Halaman Customer
  menampilkan asal lead (sumber/campaign/tanggal/tahap/sales) dan
  referral dua arah; daftar lead menampilkan ID customer, sales,
  campaign, referral, filter sales. Anti-dobel nomor WA: form lead
  default menempel ke customer lama sebagai order ulang; bila tidak
  ditempel, daftar menandai "Sudah customer CUST-xxx" + tombol tempel.
  OmniChat detail menampilkan sales/campaign/referral/customer.
- **Member tinggal diaktifkan**: semua customer berpotensi member;
  tombol "Aktifkan Member" di Customer/Member membuat member Regular
  bila belum ada (dobel ditolak, Pelanggan Retail dikecualikan);
  status belum aktif/aktif + tier/poin tampil. Poin/tier seperti semula.
- **Referral terhubung**: "Direferensikan oleh" dropdown customer/member
  di lead + customer (bukan teks bebas, boleh kosong, anti diri sendiri);
  tampil siapa membawa siapa di Customer/Member/Lead/OmniChat.
  Poin/komisi referral belum dibangun.
- **Perapian**: dropdown Campaign di form lead; sumber Customer menjadi
  dropdown `LEAD_SOURCES` (ejaan lama "Referensi" tetap diterima di data
  lama); form karyawan punya penanda "Bisa jadi sales" + tombol
  tandai/lepas untuk karyawan lama; role sistem form karyawan
  diselaraskan ke 8 role katalog.
- **Target per sales**: form di Target & Laporan Penjualan memilih
  karyawan sales + bulan + New/Eksisting, tersimpan `target_scope='sales'`
  terhubung `owner_employee_id`; grid/Distribusi/hutang target hanya
  menjumlah `target_scope='perusahaan'` sehingga tidak dobel.
  Target perusahaan Desember 2026 yang live saat pembangunan
  (Rp35jt = New Rp5jt + Eksisting Rp30jt, pemilik tercatat Agus)
  tidak diubah. Laporan per sales: target vs realisasi faktur SO +
  struk POS (faktur POS didedup, retur mengurangi kelompok asal),
  termasuk Tanpa sales/Belum tercatat. Komisi belum dibangun.
- Uji baru `test-master-orang` 32/32 dan `test-master-orang-http` 18/18
  (tampilan + default POS Agus); regresi lead/OmniChat/target/POS/menu/
  pengguna/pipeline dijalankan lokal, data uji dibersihkan.

## Paket live keputusan pratinjau 2026-12-17 (ACC "livekan semuanya")

- Status: kode selesai + migrasi diterapkan ke Neon + teruji lokal.
  BELUM push/deploy — menunggu Amir konfirmasi pegang HP (kartu Allow
  sekali, ±30 menit). Head remote terakhir sebelum paket ini:
  `97a022caf018ac59efbb63ef772662c058e6f14d`, sync record 31 entri.
  Cek head remote sebelum push; jangan menimpa perubahan chat lain.
- Migrasi SUDAH diterapkan manual via HTTP driver (jangan drizzle-kit
  migrate): `0009_paket-live-2026-12-17.sql`,
  `0010_modul-handbook.sql`, `0011_urutan-menu-hak-akses.sql`,
  `0012_lead-touches-cascade.sql`. Terverifikasi: 13 tabel baru,
  11 kolom lead baru, 4 income stream template (residual nonaktif),
  14 modul aktif, 27 jenis aktivitas, target Desember 2026 tetap
  Rp35.000.000 = New Rp5.000.000 + Eksisting Rp30.000.000.
- Isi: income stream + target stream×New/Eksisting + regu online/offline
  + residual pendapatan lain-lain; Lead New/Eksisting + sumber/jenis
  peluang + satu peluang aktif per orang per kebutuhan (sentuhan
  tambahan) + antrean Perlu Verifikasi + pencarian master tanpa
  droplist; kepemilikan Marketing/Sales + Sales Pipeline & Follow-up +
  Distribusi Target Omzet di menu Sales (route lama redirect 307);
  Campaign per channel + rapot + Input Aktivitas Marketing + KPI
  terpisah; Audit Log pusat; Inventory/Logistik menu sendiri;
  Asset & Maintenance terhubung PO/Inventory/HR/Finansial; Project
  Management; Business Intelligence; Pengaturan Modul & Paket +
  Aturan & Keputusan; channel Shopee/Tokopedia; kata corong dihapus.
- Uji: `test-paket-live` 24/24, tsc bersih, `npm run build` bersih,
  HTTP halaman baru 200 + redirect 307, regresi menu 38/38,
  pipeline 24/24, distribusi 67/67, leads 24/24, kontak 30/30,
  target omzet 32/32, master orang 32/32. Cleanup data uji
  terverifikasi; target Desember tidak berubah.
- Push: snapshot file teks UTF-8, kecualikan sync record + 3 biner
  remote (`public/logo.png`, `public/rancang-alur.png`,
  `src/app/icon.png`). Sesudah push catat SHA + daftar path ke sync
  record atomik. Vercel auto-deploy dari push.

## Revisi pratinjau pasca-live dilivekan (ACC Amir 2026-12-18 04:58)

- Status: kode selesai + teruji lokal. BELUM push/deploy — menunggu
  Amir pegang HP (kartu Allow sekali, ±30 menit). Tanpa migrasi DB
  baru; data live tidak diubah (data dummy pratinjau tidak diterapkan).
- Isi persis pratinjau: warna tegas tiap kartu + compact semua menu/
  modul (kepala card solid bergiliran, statistik warna penuh, tabel/
  form rapat; Dashboard dua kolom New Customer biru / Eksisting
  Customer hijau); Campaign & Promosi bersub-menu Input / Dashboard
  Campaign (aktif teratas, dihentikan terbawah, history dari Audit
  Log, dashboard pantau compact) / Aktivitas Marketing (dashboard +
  history); channel campaign tombol kecil berkotak centang, kartu
  isian hanya bila dicentang; Jenis Aktivitas hanya milik channel
  terpilih (terkunci sebelum channel dipilih); keterangan fungsi
  panjang Campaign tidak ditampilkan; KPI Marketing vs Sales
  disembunyikan sementara (Dashboard/Campaign/Pipeline/BI, hitungan
  tetap); card Target Lead Marketing dihapus; Master Jenis Aktivitas
  pindah Pengaturan paling bawah (Master Aktivitas).
- Form lead sederhana: wajib Nama, WA/username salah satu, Channel
  Asal (kata kecantol hilang semua tempat), Campaign berbintang merah
  (Tanpa campaign pilihan eksplisit, hanya campaign lagi live),
  Aktivitas Marketing yang lagi live wajib dari aktivitas terdaftar
  tersaring campaign; Sales default Tanpa sales di form utama;
  identitas terbaca otomatis WA/username (cocok = Lead Eksisting
  menempel ID, tidak cocok = Lead New, kontak terdaftar nama beda =
  Lead New penanda kontak bersama, nama mirip kontak beda = Perlu
  Verifikasi); kategori/sumber/jenis peluang dibaca sistem; Lead New
  ditanya referral; email/alamat/nilai/catatan/produk langsung tampil
  tanpa label Data tambahan/lipatan; placeholder dropdown abu-abu
  hidden tidak muncul di droplist. Lead personal Sales tetap tanpa
  campaign/aktivitas marketing.
- Uji: tsc bersih, build bersih, `test-revisi-pratinjau` 13/13,
  `test-revisi-pratinjau-http` 17/17, regresi `test-paket-live`
  24/24, `test-menu-sections` 38/38, `test-pipeline` 24/24,
  `test-master-orang` 32/32 (disesuaikan aturan lead baru). Cleanup
  data uji terverifikasi; target Desember tetap Rp35jt = 5+30.
- Push: snapshot file teks UTF-8, kecualikan sync record + 3 biner
  remote. Cek head remote vs sync record sebelum push; sesudah push
  catat SHA + path ke sync record atomik. Vercel auto-deploy.

## Logic Marketing dilivekan (ACC Amir 2026-12-18 07:02, "livekan sekarang untuk marketing")

- Status: kode selesai + migrasi diterapkan Neon + teruji lokal.
  BELUM push/deploy — menunggu konfirmasi segar Amir pegang HP.
  Tampilan live dipertahankan; perbedaan tata letak/warna pratinjau
  disimpan dulu atas keputusan Amir. Target campaign mengikuti jenis
  BELUM dibangun (belum diputuskan).
- Migrasi `0013_marketing-logic-2026-12-18.sql` diterapkan manual via
  HTTP driver + terverifikasi: `campaigns.campaign_type`, tabel relasi
  `marketing_activity_channels` (aktivitas–channel–jenis+biaya),
  backfill aktivitas lama. Aditif, aman untuk kode live lama.
- Isi: asal-usul lead wajib jelas satu dropdown (aktivitas live,
  campaign terbaca dari aktivitas; atau Bukan aktivitas Marketing —
  datang sendiri/referral, lahir Prospek, tidak masuk rapot/KPI);
  form Sales Lead New kontak personal; dropdown aktivitas kosong ada
  petunjuk + tautan Input Aktivitas Marketing. Input Aktivitas
  multi-channel, jenis multi-centang per channel dari master, biaya
  per channel. Campaign Jenis Campaign wajib + Perencanaan channel
  opsional (anggaran + target lead rencana); biaya nyata satu pintu
  di aktivitas, catat biaya manual campaign dihapus dari UI, biaya
  manual lama (`campaign_channels.spent`, live saat ini semua Rp0)
  dipertahankan dan tampil terpisah "biaya tercatat sebelumnya" di
  rapot rencana vs realisasi (channel jalan tanpa rencana tampil).
  Daftar lead compact: kontak logo kecil + username/nomor tanpa
  tulisan platform, badge New biru/Exg oranye, tanpa alamat detail,
  tahap+aksi satu kontrol ringkas auto-simpan.
- Uji: tsc bersih, build bersih, `test-marketing-logic` 16/16,
  `test-marketing-logic-http` 13/13, regresi revisi-pratinjau 13/13 +
  HTTP 17/17, paket-live 24/24, pipeline 24/24, master-orang 32/32,
  menu-sections 38/38. Cleanup terverifikasi; target Desember tetap
  Rp35jt = New Rp5jt + Eksisting Rp30jt.
- Push: head remote `d329220c` sama persis sync record 33 entri;
  manifest snapshot ±202 file teks, kecualikan sync record + 3 biner.

## Perbaikan reset form sesudah simpan (bug Amir 2026-12-18 08:17)

- Bug: sesudah simpan Aktivitas Marketing, tombol centang channel/jenis
  masih tercentang (state client tidak ikut reset), berisiko tersimpan
  dobel / aktivitas berikutnya ikut data sebelumnya.
- Perbaikan: `createCampaignV2`, `createMarketingActivity`, `createLead`
  mengembalikan `true` hanya bila benar-benar tersimpan, `false` bila
  gagal validasi. Komponen baru `src/components/ResetForm.tsx` me-remount
  form (key baru) hanya sesudah sukses sehingga semua isian + centang
  channel/jenis + pencarian master kembali kosong/awal; gagal validasi
  isian dipertahankan. Dipakai form Input Campaign, Input Aktivitas
  Marketing, dan dua form lead Sales (Pipeline). Form lead Marketing
  (`LeadForm`) reset state + `form.reset()` + remount MasterSearch
  hanya sesudah sukses. Sentuhan tambahan lead dobel kebutuhan sama
  tercatat = sukses, ikut reset. Guard anti dobel-submit selama proses.
- Uji: tsc bersih, build bersih, `test-reset-form` 13/13 (gagal validasi
  false untuk campaign/aktivitas/lead, simpan valid tersimpan, wiring
  ResetForm, cleanup, target Desember utuh Rp35jt),
  `test-marketing-logic` 16/16, `test-marketing-logic-http` 13/13
  (server uji lokal port 3105, sudah dimatikan).
- BELUM push — menunggu konfirmasi segar Amir pegang HP.

## Evaluasi aktivitas Marketing dua jalur (arahan Amir 2026-12-18 10:05)

- Logic sama dengan campaign: tiap channel aktivitas dievaluasi sendiri
  dua jalur berdampingan — awareness/ditonton (views/jangkauan/
  interaksi/klik, update manual dari platform selama API belum
  terhubung) dan konversi (lead New/Eksisting/menang/omzet dari input
  lead yang menempel aktivitas + Channel Asal channel itu). Insight:
  konversi views→lead %, biaya per lead, biaya per 1.000 views.
  Lead Channel Asal di luar channel aktivitas tampil terpisah, tidak
  hilang diam-diam. Tidak ada input lead kedua di aktivitas.
- Migrasi `0014_aktivitas-dua-jalur-2026-12-18.sql` diterapkan manual
  via HTTP driver + terverifikasi: tabel riwayat
  `marketing_activity_channel_metrics` (update bertanggal per channel
  aktivitas; angka terbaru tampil, riwayat terbaca di form update +
  Audit Log). Aditif, aman untuk kode live lama.
- UI tab Aktivitas Marketing: stat total views + konversi views→lead,
  tabel per aktivitas/channel compact, form "Update <channel>" per
  channel (label views sesuai cara main channel: Status WA, Reels/
  Stories, TikTok, produk/live, peta, pengunjung), reset sesudah
  simpan berhasil (ResetForm), gagal validasi isian dipertahankan.
- Uji: tsc bersih, build bersih, `test-aktivitas-dua-jalur` 17/17,
  `test-aktivitas-dua-jalur-http` 8/8 (server uji lokal port 3105,
  sudah dimatikan), regresi `test-marketing-logic` 16/16 + HTTP 13/13,
  `test-reset-form` 13/13. Cleanup data uji terverifikasi; target
  Desember utuh Rp35jt = New Rp5jt + Eksisting Rp30jt.
- BELUM push — menunggu konfirmasi segar Amir pegang HP. Head remote
  `042a33ac` sama persis sync record 35 entri (201 path).

## Rekonsiliasi kode live terbaru (2026-12-18)

- Standar Amir: selalu cek kode terbaru lengkap sebelum perbaikan, jangan sampai perbaikan di luar Muse tertimpa.
- Head remote bergerak di luar Muse sesudah push e4a23fea: 578d452 (report aktivitas 3 level, migrasi 0015), lalu 3131c68 (card 3-level Dashboard Campaign), 5a1ec8d (biaya per sub-kegiatan, history log, edit aktivitas, migrasi 0016), a460dab (Marketing Executive Dashboard).
- Folder lokal diverifikasi persis isi e4a23fea (tidak ada kerja lokal belum ter-push), lalu disinkronkan file-per-file ke a460dab dengan verifikasi hash blob tiap file; dua skrip uji aktivitas-dua-jalur yang terhapus di remote ikut dihapus lokal. Lokal kini persis remote a460dab, kecuali catatan rekonsiliasi ini.
- Sync record diperbarui atomik: 37 entri, terakhir a460dab (207 path teks).
- `npx tsc --noEmit` bersih sesudah sinkron. Tidak ada push dalam rekonsiliasi ini.

## Paket penilaian Dashboard Campaign (2026-12-18, belum push)

- Standar cek kode terbaru: head remote bergerak lagi di luar Muse ke 7abb009 (switch mode evaluasi Per Aktivitas vs Per Channel); ActivityCardList.tsx direkonsiliasi via GitHub connector + verifikasi hash blob, sync record 38 entri terakhir 7abb009 (207 path). Perbaikan luar tidak tertimpa.
- Amir: "pelajari dan update sekarang, untuk kartu insight tidak usah dulu". Dibangun di kartu channel Dashboard Campaign: label SEHAT/PANTAU/BOROS dasarnya Jenis Campaign (Promo omzet/ROAS, Akuisisi Lead New+menang, Reaktivasi eksisting aktif+omzet eksisting, Awareness views/interaksi bukan omzet, Referral lead referral+menang), ROAS per channel, omzet menang pisah New/Eksisting, konversi views ke lead %, biaya/1.000 views, penentu capaian campaign mengikuti jenis (target lead+omzet tetap terbaca). TANPA kartu/kalimat insight. Aktivitas tidak diubah logic-nya; tanpa input baru.
- Uji: test-penilaian-campaign 14/14, HTTP 8/8 (server uji 3105 dimatikan, sesi uji dihapus), tsc + build bersih, regresi test-marketing-logic 16/16, target Desember utuh Rp35jt = New Rp5jt + Eksisting Rp30jt.
- BELUM push — menunggu konfirmasi segar Amir pegang HP.

## Logo kontak semua menu (2026-12-18 malam, gabung paket penilaian, belum push)

- Cek kode terbaru dulu: head remote bergerak lagi di luar Muse 7abb009 → 77cb63d (fix sales: pisahkan antrian Tertarik dari tabel Pipeline Sales, hanya src/app/sales/pipeline/page.tsx). File itu direkonsiliasi ke lokal, sync record 39 entri terakhir 77cb63d (207 path). Paket penilaian lokal (campaigns/page, marketing-report, 2 skrip uji) tidak tertimpa.
- Amir: semua klik tautan kontak hanya logo, seperti daftar lead Marketing, di menu mana pun (WA, IG, sosmed lain, dll). Komponen bersama baru src/components/ContactLinks.tsx (ContactIcon/ContactLinks/PhoneLink): logo kecil platform di depan username/nomor/email, tetap bisa diklik, nama platform di title/tooltip + aria-label. contactButtons kini membawa channel per tombol.
- Diterapkan: daftar lead Marketing (refactor ke komponen bersama), Pipeline Sales (antrian serah terima + tabel, sebelumnya teks "Buka WhatsApp"/"Telepon"), OmniChat (Hubungi Lead), Customer (kontak logo WA/email/akun), PipelineView detail tahap (kolom Kontak), Supplier & Purchasing + Purchasing (nomor supplier logo), HR Karyawan (nomor logo). Aturan ditambah di Pengaturan > Aturan & Keputusan.
- Uji: tsc + build bersih; baru test-logo-kontak-http 9/9 (lead/pipeline/omnichat/customer 200 tanpa teks tombol kontak, logo bertitle tampil); regresi test-penilaian-campaign 14/14 + HTTP 8/8, test-leads-kontak 30/30, test-marketing-logic 16/16 (target Desember utuh Rp35jt). Server uji 3105 dimatikan per-PID.
- BELUM push gabungan (penilaian campaign + logo kontak) — menunggu konfirmasi segar Amir pegang HP.

## Filter waktu semua pipeline (2026-12-19, belum push)

- Standar Amir: pelajari update selalu sebelum eksekusi, basis real kode
  yang sudah diterapkan; jangan rubah yang tidak berhubungan (flow,
  logic, desain); contoh desain menu lain dicontoh persis.
- Cek kode terbaru: head remote bergerak di luar Muse bf5a11ff →
  2e25241 (gabung Distribusi Target ke Target & Laporan Penjualan,
  Pendapatan Lain-lain ke Kas & Bank; 6 file). Lokal diverifikasi
  persis bf5a11ff (211 path, nol beda), direkonsiliasi 6 file itu,
  sync record 41 entri terakhir 2e25241 (212 path). Tidak tertimpa.
- Amir: semua pipeline selain search juga filter waktu — Semua waktu
  (all time, bawaan) atau bulan + tahun tertentu, menyaring tanggal
  lead masuk. Komponen bersama src/components/TimeFilterFields.tsx
  (Field + inputCls + input type=month periode YYYY-MM, gaya filter
  yang sudah ada). Diterapkan: Lead & Pipeline Marketing tab Daftar
  (search lama + waktu) dan tab Pipeline (search + waktu, ringkasan
  dan detail ikut terfilter), Pipeline & Follow-up Sales (search +
  waktu; antrian serah terima, statistik, tabel ikut terfilter).
  Filter lain yang sudah ada tetap jalan bersama filter waktu.
  Flow/logic/desain lain tidak diubah.
- Uji: tsc + build bersih; baru test-filter-waktu-pipeline-http 11/11
  (server uji 3105 dimatikan per-PID, cleanup lead+sesi uji bersih,
  target Desember utuh Rp35jt = New Rp5jt + Eksisting Rp30jt).
  Regresi test-pipeline-http 19/24 — 5 gagal lama karena uji itu
  masih mengharap label tahap "Baru" padahal label live "Tertarik"
  (sudah begitu di bf5a11ff, bukan dari perubahan ini).
- BELUM push — menunggu konfirmasi segar Amir pegang HP.

## Filter waktu pipeline satu panel otomatis (2026-12-19, belum push)

- Standar Amir: pelajari update dari real kode terbaru lengkap sebelum
  eksekusi, jangan rubah flow/logic/desain yang tidak berhubungan,
  contoh desain menu lain dicontoh persis. Cek kode terbaru: head
  remote ed55c46a sama persis sync record 42 entri (214 path), tidak
  ada perbaikan luar baru, tidak ada yang tertimpa.
- Amir (tangkapan layar filter waktu baru live): jaga logika ini —
  kalau ada filter bulan, Waktu otomatis jangan Semua waktu; buatkan
  1 panel saja, tombol kecil semua bulan di panel itu, tidak usah
  tekan tombol Filter, otomatis setelah terpilih filter jalan. Gaya
  flow otomatis compact adalah style editor/developer Amir.
- Dibangun: komponen client baru src/components/TimeFilterPanel.tsx —
  satu panel compact [Semua waktu] [‹ tahun ›] [Jan..Des], gaya
  tombol kecil mencontoh persis tombol centang channel campaign
  (rounded-full px-2.5 py-1, aktif biru). Klik bulan langsung jalan
  (router.push, mode bulan tertentu otomatis), klik Semua waktu
  membersihkan bulan; filter lain di form yang sama (search,
  kategori, regu, tahap, sortir, per halaman) ikut terbawa apa
  adanya tanpa menunggu tombol Filter mereka. Diterapkan konsisten
  di Lead & Pipeline Marketing tab Daftar + tab Pipeline dan
  Pipeline & Follow-up Sales. Select Waktu + input month lama
  dihapus; parseTimeFilter menjaga logika: URL bertentangan
  waktu=semua&periode=... dibaca Semua waktu dan bulan dibuang,
  periode saja otomatis bulan tertentu. Aturan gaya dicatat di
  Pengaturan > Aturan & Keputusan (Tampilan dan flow otomatis
  compact). Flow/logic/desain lain tidak diubah.
- Uji: tsc + build bersih; test-filter-waktu-pipeline-http 13/13
  (server uji 3105 dimatikan per-PID, cleanup lead+sesi uji bersih,
  target Desember utuh Rp35jt = New Rp5jt + Eksisting Rp30jt).
- BELUM push — menunggu konfirmasi segar Amir pegang HP. Manifest
  snapshot ±215 file teks (214 + TimeFilterPanel.tsx), kecualikan
  sync record + 3 biner remote.

## Filter otomatis semua menu + sticky kepala (2026-12-21, belum push)

- Standar Amir: pelajari update dari real kode terbaru lengkap sebelum
  eksekusi, jangan rubah flow/logic/desain yang tidak berhubungan,
  contoh desain menu lain dicontoh persis. Cek kode terbaru: head
  remote 33e09ce0 sama persis sync record 43 entri (215 path), tidak
  ada perbaikan di luar Muse yang baru, tidak ada yang tertimpa.
- Keputusan Amir: sekalian semua menu hasil audit filter otomatis —
  pipeline (3 tampilan), Customer, Stok, Audit Log, Distribusi Target,
  Pajak — ditambah Campaign & Aktivitas Marketing, plus kepala halaman
  sticky (judul/tab/statistik/panel filter menempel saat scroll).
  Retur tidak termasuk (Tampilkan item = langkah kerja).
- Dibangun: komponen client baru src/components/AutoFilter.tsx
  (AutoSelect langsung jalan begitu diganti; AutoSearchInput debounce
  600ms/Enter, fokus kembali sesudah navigasi, parameter aktif seperti
  waktu/periode/tab tetap terbawa, halaman reset ke 1). Panel bulan
  Periode wajib (Pajak, Distribusi Target) = MonthFilterPanel di
  TimeFilterPanel.tsx, gaya tombol kecil persis panel waktu pipeline,
  klik bulan langsung jalan. Tombol Filter/Tampilkan dihapus di semua
  menu sasaran, Reset tetap di tempat yang sudah ada. Customer: tabel
  kini benar-benar menyaring kategori (sebelumnya memetakan semua
  customer, hitungan tampil saja yang terfilter).
- Campaign & Aktivitas: filter tampilan saja, logic evaluasi tidak
  diubah. Dashboard Campaign: Cari + panel waktu (tanggal mulai
  campaign) + Status; Aktivitas: Cari + panel waktu (tanggal aktivitas
  dibuat) + Kategori Tujuan; statistik mengikuti yang tampil.
- Sticky kepala (Campaign dashboard+aktivitas, Lead & Pipeline
  Daftar+Pipeline, Pipeline Sales): satu wrapper stickyTopCls di
  ui.tsx mencontoh bar atas HP yang sudah sticky (bg tembus +
  backdrop-blur), HP menempel di bawah bar atas (top 65px), desktop
  tepi atas. Desktop persis seperti sekarang; HP ringkas: judul
  mengecil + sub disembunyikan, tab mengecil, bar filter satu baris
  geser samping (panel bulan ikut geser), statistik menyusut satu
  baris geser samping kartu kecil tanpa keterangan bawah
  (stickyStatsCls), isi tetap lega, tidak overflow.
- Uji: tsc + build bersih; baru test-filter-otomatis-http 19/19
  (server uji 3105 dimatikan per-PID, cleanup campaign+aktivitas uji
  bersih, target Desember utuh Rp35jt = New Rp5jt + Eksisting
  Rp30jt); regresi test-filter-waktu-pipeline-http 13/13 +
  test-penilaian-campaign-http 8/8. CSS sticky/geser-samping
  terverifikasi ter-generate di build.
- BELUM push — menunggu konfirmasi segar Amir pegang HP. Manifest
  snapshot ±217 file teks (215 + AutoFilter.tsx +
  test-filter-otomatis-http.ts), kecualikan sync record + 3 biner
  remote.

## Satu kotak bulan-tahun compact semua filter (2026-12-21, belum push)

- Standar Amir: pelajari update dari real kode terbaru lengkap sebelum
  eksekusi, jangan rubah flow/logic/desain yang tidak berhubungan.
  Cek kode terbaru: head remote 7e898ee0 sama persis sync record
  44 entri, tidak ada perbaikan di luar Muse yang baru, tidak ada
  yang tertimpa.
- Arahan Amir: daripada bulan memanjang, kolom tahun diklik muncul
  kalender tahunan — bulan dan tahun dipilih dari 1 kotak yang sama;
  Semua status, Reset, dan filter lain di menu mana pun naik lebih
  compact; jalankan di semua model filter, isi filter khusus tiap
  menu tetap beda.
- Dibangun: TimeFilterPanel/MonthFilterPanel kini satu kotak
  (MonthYearBox) menampilkan pilihan sekarang (Semua waktu /
  Des 2026), diklik membuka popover kalender tahunan (geser tahun
  ‹ › + grid bulan Jan–Des + Semua waktu bila modelnya punya);
  klik bulan langsung jalan dan menutup, tanpa tombol Filter,
  keadaan bertentangan tidak tampil bersamaan. Popover portal ke
  body posisi fixed supaya tidak terpotong bar filter geser samping
  / kepala sticky; klik luar/Escape menutup. Berlaku di pipeline
  (Daftar + Pipeline + Sales), Dashboard Campaign, Aktivitas,
  Distribusi Target, Pajak.
- Bar filter satu baris compact: Cari, kotak waktu, status/filter
  khusus, Reset sejajar (resetBtnCls baru, wrapper Reset dihapus);
  filterBarCls gap dirapatkan; form PipelineView dan Distribusi
  Target memakai filterBarCls; bar Customer/Audit Log dirapatkan;
  label Periode Distribusi tidak lagi dobel dengan isi kotak.
  Sticky kepala tetap, mobile tidak overflow (bar geser samping,
  popover lebar 264px di-clamp ke layar).
- Aturan gaya di Pengaturan > Aturan & Keputusan diperbarui
  (satu kotak bulan-tahun + bar satu baris compact).
- Uji: tsc + build bersih; test-filter-otomatis-http 20/20
  (termasuk urutan bar Cari → kotak Waktu → Status → Reset dan
  kotak Periode Des 2026 tanpa strip bulan) +
  test-filter-waktu-pipeline-http 13/13 (kotak menampilkan
  Nov 2026), server uji 3105 dimatikan per-PID, cleanup bersih,
  target Desember utuh Rp35jt = New Rp5jt + Eksisting Rp30jt.
- BELUM push — menunggu konfirmasi segar Amir pegang HP. Manifest
  snapshot ±217 file teks (tidak ada file baru), kecualikan sync
  record + 3 biner remote.

## Sub-menu sejajar Campaign & Promosi + Aktivitas, Input pop-up (2026-12-21, belum push)

- Standar Amir: pelajari update dari real kode terbaru lengkap sebelum
  eksekusi, jangan rubah flow/logic/desain yang tidak berhubungan.
  Cek kode terbaru: head remote 7f29ecd4 sama persis sync record
  45 entri (awal dan akhir), tidak ada perbaikan di luar Muse yang
  baru, tidak ada yang tertimpa.
- Pilihan B Amir: tanpa tingkat ketiga. Sidebar Marketing kini dua
  sub-menu sejajar: "Campaign & Promosi" (isinya dashboard campaign
  itu sendiri — nama Dashboard Campaign dan Campaign & Promosi satu
  halaman saling menggantikan, tidak tampil dua-duanya) dan
  "Aktivitas Marketing", masing-masing bersimbol kecil (grafik batang
  / megafon), penanda aktif membaca tab. Modul DB + hak akses tetap
  satu "Campaign & Promosi"; alamat tetap ?tab=dashboard (Campaign &
  Promosi, juga bawaan tanpa tab) / ?tab=aktivitas.
- Tab Input hilang. Tombol + Input Campaign / + Input Aktivitas di
  pojok kanan atas ikut menempel kepala sticky, membuka pop-up form
  yang sama persis (isian kesepakatan tidak berubah), pola mencontoh
  pop-up Update Awareness: tidak tertutup klik luar tak sengaja, HP
  selebar layar scroll di dalam, Simpan menempel bawah pop-up.
  Simpan berhasil menutup pop-up + daftar/statistik segar tanpa
  pindah halaman; gagal validasi pop-up tetap terbuka. Tombol hanya
  tampil bila boleh mengelola Campaign & Promosi.
- Ringan: tanpa pustaka baru, form hanya dirender saat pop-up dibuka,
  data form hanya dikirim ke halaman yang memakainya. Filter otomatis
  compact + sticky tetap; logic evaluasi tidak berubah. Tautan lama
  tab=input membuka Aktivitas + pop-up input; tautan form lead
  diarahkan ?tab=aktivitas&input=1. Label tautan Ringkasan Marketing
  disamakan "Campaign & Promosi"; Aturan & Keputusan diperbarui.
- Uji: tsc + build bersih; baru test-submenu-campaign-http 14/14
  (sidebar sejajar, tanpa item Dashboard Campaign terpisah, tanpa tab
  Input, tombol Input, form belum dirender sebelum dibuka, filter
  tetap, tautan lama); regresi test-filter-otomatis-http 20/20 +
  test-penilaian-campaign-http 8/8, server uji 3105 dimatikan
  per-PID, cleanup bersih, target Desember utuh Rp35jt = New Rp5jt +
  Eksisting Rp30jt.
- BELUM push — menunggu konfirmasi segar Amir pegang HP. Manifest
  snapshot ±219 file teks (217 + InputPopup.tsx +
  test-submenu-campaign-http.ts), kecualikan sync record + 3 biner
  remote.

## Standar Pembalikan Transaksi (2026-12-29)

- Cek kode terbaru: head remote 12cae74 sama persis sync record 47 entri,
  tidak ada perbaikan di luar Muse yang baru, tidak ada yang tertimpa.
- Dibangun mesin pembalikan transaksional (lib/reversal.ts): batal/void/
  retur/refund/koreksi = dokumen pembalik REV-xxx bertanggal periode
  berjalan, terhubung asal, alasan wajib, audit log, label BATAL/RETUR,
  anti dobel klik + indeks unik anti dobel dokumen, approval nilai besar
  (ambang Pengaturan › Perusahaan, default Rp1jt; level 2 di atas ambang
  retur L2), penolakan approval mengubah status dokumen jadi ditolak.
  Semua tulisan satu db.batch atomik Neon — gagal tengah = semua batal.
- Cacat retur diperbaiki: HPP/persediaan dibalik (barang baik), refund
  gross snapshot DPP+PPN asal (bukan 11/111), faktur pajak disesuaikan/
  dibatalkan, voucher/poin kembali, batas kumulatif qty termasuk retur
  menunggu, target/rapot berkurang tepat satu kali (amount faktur
  snapshot tetap; sisa = amount − paid − retur selesai), retur pembelian
  PPN Masukan penuh, jurnal sama persis hutang berkurang, hutang lunas
  kas kembali ke akun asal.
- Baru: void faktur penjualan/pembelian, void POS termasuk Pelanggan
  Retail + retur POS, batal pembayaran piutang/hutang, batal payroll,
  batal SO/PO membalik rantai (faktur/POS/stok/HPP/kas/PPN/poin/voucher/
  target; antrean DO/WO dibersihkan), koreksi beban kas manual, koreksi
  biaya marketing (rapot berkurang; biaya aktivitas memang tidak
  menjurnal beban di ERP ini), lead menang dibuka lagi (SO aktif wajib
  dibatalkan dulu, counter/rapot satu kali). Komisi/borongan belum ada
  di ERP — tidak ada yang dibalik untuk itu.
- Tombol Batalkan/Void/Refund/Koreksi + pop-up konfirmasi gaya ERP
  (portal tengah, kepala gradien biru, ringkasan rantai, alasan wajib)
  di SO, PO, piutang, hutang, payroll, kas, lead menang, aktivitas
  marketing, struk POS. Posisi/tampilan/flow lama tidak diubah.
- Migrasi 0017_pembalikan-transaksi.sql (tabel reversals, pos_sales.status,
  sales_returns.pos_sale_id, cash_transactions.reversed_by) diterapkan ke
  Neon sebelum push kode. Data live tidak diutak-atik untuk uji.
- Uji lokal PGlite (scripts/test-pembalikan.ts) 30/30: penjualan utuh →
  retur sebagian → melebihi asal ditolak → retur penuh angka kembali
  persis baseline, target satu kali, void POS Retail, batal pembayaran,
  retur pembelian hutang lunas, batal payroll, approval besar, jurnal
  debit=kredit, neraca selisih Rp0. Build + TypeScript bersih.

## Pilot Link + Screenshot Aktivitas Marketing (2026-12-31)

- Perintah Amir: tiap aktivitas diberikan link-nya atau screenshot
  kontennya sehingga dashboard ada gambaran lebih menarik; kerjakan
  di ERP dulu, kalau sudah oke baru konfirmasi semua aplikasi.
  Aplikasi lain TIDAK disentuh.
- Cek kode terbaru: head remote b1e075ad sama persis sync record
  51 entri (awal + akhir), tidak ada perbaikan di luar Muse yang
  baru, tidak ada yang tertimpa.
- Penyimpanan: database ERP yang sama (pola gambar QRIS yang sudah
  ada), tanpa layanan baru. Gambar dikompres di browser saat unggah:
  versi jelas maks 1280px JPEG (kualitas turun bertahap bila masih
  besar, server menolak di atas ±675 KB) + thumbnail maks 360px
  ringan. Daftar/dashboard hanya memuat thumbnail; versi jelas
  dimuat terpisah /api/aktivitas-screenshot/[id] wajib login saat
  thumbnail diklik.
- Form Input Aktivitas (pop-up gaya ERP) + Edit Aktivitas tambah
  Link Konten URL opsional + unggah Screenshot Konten opsional,
  simbol ? keterangan, pratinjau thumbnail + ukuran hasil kompres,
  hapus screenshot. Link tanpa skema dianggap https, hanya
  http/https. Edit tanpa unggah baru mempertahankan screenshot lama.
- Tampil satu sumber melekat aktivitas: kartu Aktivitas Marketing
  (per aktivitas + per channel) thumbnail + chip Link konten,
  dashboard Campaign & Promosi thumbnail kecil + chip di sub-aktivitas
  channel, Ringkasan Marketing strip compact "Konten Aktivitas
  Terbaru" (8 terakhir berlink/berscreenshot). Gaya Aktivitas yang
  sudah cocok tidak diubah selain tambahan ini; Aturan & Keputusan
  diperbarui.
- Migrasi 0019_aktivitas-link-screenshot.sql (content_url,
  screenshot_thumb, screenshot_data di marketing_activities)
  diterapkan manual ke Neon + terverifikasi sebelum push.
- Uji: tsc + build bersih; baru scripts/test-aktivitas-media.ts
  23/23 lawan server uji lokal 3105 (berlink+berscreenshot, tanpa
  keduanya, link rusak + gambar raksasa ditolak, loader hanya
  thumbnail, edit pertahankan/hapus, daftar + Ringkasan tampil,
  pop-up input berisian baru, API versi jelas login/anon/palsu/404,
  cleanup aktivitas + gambar uji bersih, target Desember utuh
  Rp35jt = New Rp5jt + Eksisting Rp30jt); regresi
  test-submenu-campaign-http 14/14 + test-filter-otomatis-http
  20/20. Server uji dimatikan per-PID.
- BELUM push — menunggu konfirmasi segar Amir pegang HP.
