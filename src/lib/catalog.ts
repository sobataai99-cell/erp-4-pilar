// Katalog standar ERP 4 Pilar — lapisan standardisasi.
// Diambil dari konfigurator lama (server/src/catalog.ts), dijadikan data seed:
// 34 modul standar (Marketing 3 termasuk Pipeline tersembunyi, Sales 7,
// Purchasing 2, Produksi 6, Finansial 9, HR 7) + 8 role +
// aturan least-privilege (defaultLevel). Modul bisa dinonaktifkan dan setiap
// sel hak akses bisa diubah setelah seed. Modul baru TIDAK ditambah lewat
// form (keputusan pemilik 2026-12-16: form "Tambah modul" hanya membuat nama
// kosong tanpa halaman/logika/relasi) — modul sungguhan dikaji dulu lalu
// dikembangkan beneran (halaman, tabel, logika, relasi, entri matriks).

export type PillarId = "marketing" | "sales" | "purchasing" | "inventory" | "produksi" | "logistik" | "finansial" | "hr" | "aset" | "project" | "bi";
export type Level = "none" | "lihat" | "kelola" | "approve" | "penuh";

/** Tahap pipeline penjualan (enum leads.stage). */
export const LEAD_STAGES = ["baru", "kualifikasi", "penawaran", "negosiasi", "menang", "kalah"] as const;

/**
 * Nama tampilan tahap lead (keputusan pemilik 2026-12-15): tahap
 * "kualifikasi" ditampilkan sebagai "Prospek" karena istilah kualifikasi
 * terasa terlalu teknis. Nilai tersimpan TIDAK berubah — tahap yang sama,
 * tetap dihitung Warm di pipeline/Distribusi Target Omzet.
 */
export const STAGE_LABELS: Record<string, string> = {
  baru: "Tertarik",
  kualifikasi: "Prospek",
  penawaran: "Penawaran",
  negosiasi: "Negosiasi",
  menang: "Menang",
  kalah: "Kalah",
};

/** Label tampilan tahap lead; nilai tak dikenal ditampilkan apa adanya. */
export function stageLabel(stage: string): string {
  return STAGE_LABELS[stage] ?? stage;
}

/** Sumber lead (dipakai di form tambah lead). */
export const LEAD_SOURCES = ["WhatsApp", "Instagram", "Facebook", "TikTok", "Shopee", "Tokopedia", "Referral", "Walk-in", "Pameran", "Lainnya"];
/** Channel transaksi/order (dropdown manual selama API belum terhubung). */
export const CHANNELS = ["Offline/Toko", "WhatsApp", "Instagram", "Facebook", "TikTok", "Shopee", "Tokopedia", "Google Maps", "Pameran", "Referral", "Walk-in", "Lainnya"];
export const LEAD_CATEGORIES = [{ id: "new", label: "Lead New" }, { id: "eksisting", label: "Lead Eksisting" }] as const;
export const OPPORTUNITY_SOURCES = [
  { id: "program_marketing", label: "Program Marketing" },
  { id: "aktivitas_sales", label: "Aktivitas Sales" },
  { id: "datang_sendiri", label: "Customer Datang Sendiri" },
] as const;
export const OPPORTUNITY_TYPES = [
  { id: "order_baru", label: "Order baru" },
  { id: "beli_lagi", label: "Beli lagi" },
  { id: "beli_lebih_banyak", label: "Beli lebih banyak" },
  { id: "produk_lain", label: "Produk lain" },
  { id: "referral", label: "Referral" },
] as const;
export const ACTIVITY_CATEGORIES = [
  "Awareness & Brand Reminder",
  "Brand Activation",
  "Komunikasi & Edukasi",
  "Interest & Engagement",
  "Campaign & Promosi",
  "Retention & Reactivation",
  "Recommendation & Advocacy",
] as const;
/** Jenis campaign — wajib dipilih saat membuat campaign. */
export const CAMPAIGN_TYPES = [
  "Promo & Penjualan",
  "Akuisisi Customer Baru",
  "Reaktivasi Customer Lama",
  "Awareness & Brand",
  "Referral",
  "Lainnya",
] as const;
export const SALES_TEAMS = [{ id: "online", label: "Online" }, { id: "offline", label: "Offline" }] as const;
export function labelOf(list: readonly { id: string; label: string }[], id: string): string {
  return list.find((x) => x.id === id)?.label ?? id;
}

export interface CatalogModule {
  pillar: PillarId;
  name: string;
  description: string;
  workflow: string[];
  outputs: string;
}

export const CATALOG_MODULES: CatalogModule[] = [
{
    pillar: "marketing",
    name: "Lead & Pipeline",
    description:
      "Satu pintu masuk semua calon customer: dari iklan, referral, walk-in, sampai marketplace — tercatat, tidak tercecer di chat pribadi.",
    workflow: [
      "Tangkap lead dari semua channel",
      "Prospek: kebutuhan, budget, urgensi",
      "Follow-up terjadwal dengan pengingat",
      "Konversi menjadi customer atau arsip dengan alasan",
    ],
    outputs: "Customer aktif diteruskan ke Sales; riwayat interaksi terbaca Produksi & Finansial.",
  },
{
    pillar: "marketing",
    name: "Pipeline Penjualan",
    description:
      "Papan tahap penjualan dari prospek sampai closing, supaya owner bisa melihat macetnya penjualan ada di tahap mana.",
    workflow: ["Prospecting & pendekatan", "Presentasi / demo produk", "Negosiasi", "Closing — menang atau kalah dengan alasan tercatat"],
    outputs: "Deal menang menjadi dasar Quotation & Sales Order; alasan kalah menjadi bahan evaluasi campaign.",
  },
{
    pillar: "marketing",
    name: "Campaign & Promosi",
    description:
      "Perencanaan dan evaluasi aktivitas pemasaran: setiap rupiah promosi bisa ditelusur menjadi lead dan penjualan.",
    workflow: [
      "Tetapkan target, budget, dan periode campaign",
      "Eksekusi & catat channel yang dipakai",
      "Tandai lead yang berasal dari campaign ini",
      "Evaluasi: biaya per lead & konversi ke closing",
    ],
    outputs: "Budget campaign tercatat sebagai beban pemasaran di Finansial; hasil evaluasi memandu campaign berikutnya.",
  },
{
    pillar: "sales",
    name: "Quotation & Penawaran",
    description:
      "Penawaran harga resmi bernomor, berversi, dan berstatus — tidak ada lagi harga berbeda-beda dari lisan.",
    workflow: [
      "Susun item, harga, diskon, syarat pembayaran",
      "Approval diskon di atas batas oleh Manajer/Direktur",
      "Kirim ke customer & catat respon",
      "Revisi berversi sampai disetujui",
    ],
    outputs: "Quotation disetujui menjadi Sales Order; nilai & termin terbaca Finansial untuk perencanaan piutang.",
  },
{
    pillar: "sales",
    name: "Sales Order & Kontrak",
    description:
      "Komitmen penjualan yang mengikat Sales, Produksi, dan Finansial: Produksi menyiapkan, Finansial menagih, Sales memantau.",
    workflow: [
      "Buat SO dari quotation yang disetujui",
      "Cek ketersediaan stok / kapasitas produksi",
      "Konfirmasi jadwal kirim ke customer",
      "Pantau realisasi sampai lunas & selesai",
    ],
    outputs: "Memicu Work Order di Produksi dan faktur + piutang (AR) di Finansial secara otomatis.",
  },
{
    pillar: "sales",
    name: "Kasir POS",
    description:
      "Kasir toko: cari produk, keranjang, member & voucher, bayar tunai / transfer / QRIS / EDC, struk, dan tutup kasir di akhir hari.",
    workflow: [
      "Buka kasir dengan uang awal di laci",
      "Cari produk (nama / barcode), masukkan ke keranjang",
      "Pilih member: harga member, poin & voucher otomatis",
      "Bayar (tunai, transfer, QRIS, EDC) & cetak struk",
      "Tutup kasir: hitung uang laci vs catatan sistem",
    ],
    outputs: "Penjualan POS menjadi Sales Order + faktur lunas + jurnal otomatis; stok berkurang (FEFO); poin member bertambah.",
  },
{
    pillar: "sales",
    name: "Customer & After-Sales",
    description:
      "Database customer dan layanan purna jual: komplain, garansi, dan peluang repeat order dikelola, bukan diingat-ingat.",
    workflow: [
      "Catat profil & riwayat transaksi customer",
      "Terima dan tiket-kan komplain / klaim garansi",
      "Selesaikan dengan penanggung jawab & tenggat",
      "Jadwalkan follow-up repeat order",
    ],
    outputs: "Komplain teknis diteruskan ke QC Produksi; histori customer menjadi dasar segmentasi campaign.",
  },
{
    pillar: "sales",
    name: "Member & Voucher",
    description:
      "Pelanggan setia: tier member, poin belanja, dan voucher diskon — harga member & harga quantity dihitung otomatis di Quotation, SO, dan POS.",
    workflow: [
      "Daftarkan pelanggan jadi member (tier naik otomatis dari total belanja)",
      "Poin masuk tiap belanja, bisa ditukar potongan",
      "Buat voucher: kode, nominal/persen, minimal belanja, kadaluarsa",
      "Atur harga member & harga quantity per produk",
    ],
    outputs: "Harga member & quantity dipakai di Quotation, Sales Order, dan POS; poin & voucher tercatat di tiap transaksi.",
  },
{
    pillar: "sales",
    name: "Retur Penjualan",
    description:
      "Barang kembali dari pelanggan: masuk stok lagi (atau rusak), piutang berkurang, uang kembali bila sudah dibayar — dengan persetujuan dulu.",
    workflow: [
      "Pilih SO/faktur yang diretur, isi barang & alasannya",
      "Minta persetujuan Manajer/Direktur",
      "Barang baik kembali ke stok; barang rusak dibebankan",
      "Piutang dikurangi; refund tunai bila sudah lunas",
    ],
    outputs: "Jurnal pembalik tercatat; stok & piutang terbarui; retur masuk laporan penjualan.",
  },
{
    pillar: "sales",
    name: "Target & Laporan Penjualan",
    description:
      "Target per tim/periode dan realisasinya, dibaca dari pipeline dan SO yang sama — bukan rekap manual di spreadsheet.",
    workflow: [
      "Tetapkan target per sales & per periode",
      "Pantau realisasi dari SO yang closing",
      "Review mingguan: pipeline vs target",
      "Evaluasi bulanan & penyesuaian strategi",
    ],
    outputs: "Realisasi penjualan terbaca di Dashboard utama dan menjadi pembanding di laporan Finansial.",
  },
{
    pillar: "purchasing",
    name: "Supplier & Purchasing",
    description:
      "Database supplier dan proses pembelian dari permintaan sampai barang diterima dan hutang tercatat.",
    workflow: [
      "Permintaan pembelian (PR) dari kebutuhan stok/produksi",
      "Bandingkan penawaran supplier",
      "Terbitkan Purchase Order (PO) dengan approval",
      "Terima barang, cocokkan dengan PO",
    ],
    outputs: "Penerimaan barang menambah stok Gudang dan menimbulkan hutang (AP) di Finansial.",
  },
{
    pillar: "purchasing",
    name: "Retur Pembelian",
    description:
      "Barang kembali ke supplier: stok berkurang, hutang berkurang, jurnal pembalik — dengan persetujuan dulu.",
    workflow: [
      "Pilih PO yang diretur, isi barang & alasannya",
      "Minta persetujuan Manajer/Direktur",
      "Stok berkurang (FEFO) & hutang ke supplier berkurang",
      "Jurnal pembalik tercatat otomatis",
    ],
    outputs: "Stok & hutang terbarui; retur masuk laporan pembelian.",
  },
{
    pillar: "produksi",
    name: "Master Produk & BOM",
    description:
      "Daftar produk jadi beserta Bill of Materials / resepnya: bahan, takaran, dan HPP standar setiap produk.",
    workflow: [
      "Definisikan produk & satuan",
      "Susun BOM: bahan baku + jumlah per unit",
      "Hitung HPP standar dari harga bahan",
      "Revisi BOM berversi bila formula berubah",
    ],
    outputs: "BOM menjadi dasar Perencanaan Produksi dan perhitungan HPP aktual di Finansial.",
  },
{
    pillar: "inventory",
    name: "Inventory & Gudang",
    description:
      "Stok bahan baku, barang dalam proses, dan barang jadi: masuk, keluar, mutasi, dan opname dengan kartu stok.",
    workflow: [
      "Penerimaan barang dengan surat jalan / PO",
      "Pengeluaran bahan berdasarkan Work Order",
      "Mutasi antar gudang / lokasi",
      "Stock opname berkala & penyesuaian selisih",
    ],
    outputs: "Setiap mutasi stok menjurnal otomatis di Finansial (persediaan) dan terlihat oleh Sales untuk janji kirim.",
  },
{
    pillar: "produksi",
    name: "Perencanaan Produksi",
    description:
      "Menjadwalkan apa diproduksi, berapa, dan kapan — dari SO yang masuk dan stok yang tersedia, bukan dari tebakan.",
    workflow: [
      "Kumpulkan kebutuhan dari Sales Order & forecast",
      "Cek stok bahan dari BOM vs gudang",
      "Susun jadwal produksi per mesin / lini / tim",
      "Terbitkan kebutuhan bahan ke Purchasing bila kurang",
    ],
    outputs: "Jadwal disetujui menjadi Work Order; kekurangan bahan menjadi PR ke Purchasing.",
  },
{
    pillar: "produksi",
    name: "Work Order / SPK",
    description:
      "Surat perintah kerja produksi: produk, jumlah, bahan yang dipakai, tenaga, dan hasil aktualnya.",
    workflow: [
      "Terbitkan WO dari rencana produksi",
      "Ambil bahan dari gudang sesuai BOM",
      "Produksi & catat hasil jadi + sisa/afkir",
      "Tutup WO: bandingkan aktual vs standar",
    ],
    outputs: "Pemakaian bahan & hasil produksi menjurnal HPP di Finansial; barang jadi masuk stok Gudang.",
  },
{
    pillar: "produksi",
    name: "Quality Control",
    description:
      "Titik pemeriksaan mutu bahan masuk, proses, dan produk jadi — dengan status lolos, rework, atau reject yang tercatat.",
    workflow: [
      "QC bahan masuk dari supplier",
      "QC dalam proses pada titik kritis",
      "QC produk jadi sebelum masuk gudang / kirim",
      "Catat reject & rework, analisis penyebab",
    ],
    outputs: "Produk lolos QC boleh dikirim Sales; data reject menjadi evaluasi supplier & proses.",
  },
{
    pillar: "logistik",
    name: "Pengiriman & Distribusi",
    description:
      "Delivery Order dan bukti kirim yang menutup lingkaran penjualan: barang keluar hanya atas SO yang sah.",
    workflow: [
      "Siapkan barang dari SO yang jatuh tempo",
      "Terbitkan Delivery Order (surat jalan)",
      "Kirim & minta bukti terima customer",
      "Konfirmasi terkirim untuk penagihan",
    ],
    outputs: "Konfirmasi terkirim memicu faktur penjualan di Finansial dan menutup status SO di Sales.",
  },
{
    pillar: "finansial",
    name: "Chart of Accounts (COA)",
    description:
      "Struktur akun sesuai kaidah akuntansi: Aset (1xxxx), Kewajiban (2xxxx), Ekuitas (3xxxx), Pendapatan (4xxxx), HPP (5xxxx), Beban (6xxxx). Fondasi semua jurnal dan laporan.",
    workflow: [
      "Susun kelompok & kode akun per kaidah",
      "Tetapkan akun kontrol: kas, bank, piutang, hutang, persediaan",
      "Setiap modul lain memetakan transaksinya ke COA ini",
      "Kunci perubahan COA dengan approval Finance",
    ],
    outputs: "COA dipakai Jurnal Umum, dan menjadi struktur baris Neraca & Laba Rugi.",
  },
{
    pillar: "finansial",
    name: "Jurnal Umum & Double-Entry",
    description:
      "Setiap transaksi dicatat debit = kredit. Jurnal dari modul lain terbentuk otomatis; jurnal manual hanya untuk penyesuaian dengan jejak approval.",
    workflow: [
      "Transaksi operasional menjurnal otomatis dari modul sumber",
      "Jurnal manual untuk penyesuaian / koreksi",
      "Review & posting oleh Finance",
      "Jurnal terkunci setelah periode ditutup",
    ],
    outputs: "Buku besar per akun; saldo akun menjadi bahan Laporan Keuangan.",
  },
{
    pillar: "finansial",
    name: "Kas & Bank",
    description:
      "Arus kas masuk-keluar per rekening dengan rekonsiliasi bank, supaya saldo sistem selalu sama dengan saldo rekening koran.",
    workflow: [
      "Catat penerimaan & pengeluaran kas/bank",
      "Kategorikan sesuai COA",
      "Rekonsiliasi dengan mutasi rekening koran",
      "Laporan posisi kas harian untuk owner",
    ],
    outputs: "Saldo kas & bank masuk Neraca dan Arus Kas; pembayaran menutup AR/AP.",
  },
{
    pillar: "finansial",
    name: "Piutang Usaha (AR)",
    description:
      "Faktur penjualan dan umurnya (aging): siapa berhutang, berapa, dan sudah lewat berapa hari.",
    workflow: [
      "Faktur terbentuk dari pengiriman / SO selesai",
      "Catat termin & tanggal jatuh tempo",
      "Terima pembayaran penuh / sebagian",
      "Pantau aging & tindak lanjuti yang menunggak",
    ],
    outputs: "Pembayaran masuk ke Kas & Bank; daftar tunggakan terbaca Sales untuk ditagih ke customer.",
  },
{
    pillar: "finansial",
    name: "Hutang Usaha (AP)",
    description:
      "Kewajiban ke supplier dari pembelian dan beban operasional, dijadwalkan pembayarannya agar arus kas tidak kaget.",
    workflow: [
      "Hutang tercatat dari penerimaan barang (PO)",
      "Verifikasi faktur supplier (3-way match: PO, terima, faktur)",
      "Jadwalkan pembayaran sesuai termin",
      "Bayar & catat lunas",
    ],
    outputs: "Pembayaran keluar dari Kas & Bank; jadwal AP menjadi dasar proyeksi arus kas.",
  },
{
    pillar: "finansial",
    name: "Budgeting & Kontrol Biaya",
    description:
      "Anggaran per departemen/periode dibandingkan dengan realisasi jurnal — selisihnya terlihat sebelum terlambat.",
    workflow: [
      "Susun budget per COA beban & per menu",
      "Realisasi terbaca otomatis dari jurnal",
      "Pantau selisih (variance) bulanan",
      "Review & revisi budget dengan approval Direktur",
    ],
    outputs: "Kontrol budget mengikat pengajuan biaya di semua menu dan campaign di Marketing.",
  },
{
    pillar: "finansial",
    name: "Aset Tetap & Penyusutan",
    description:
      "Daftar aset perusahaan, nilai perolehan, umur ekonomis, dan penyusutan berkala yang menjurnal otomatis.",
    workflow: [
      "Catat perolehan aset & kelompoknya",
      "Tetapkan metode & umur penyusutan",
      "Jurnal penyusutan otomatis tiap periode",
      "Catat pelepasan / penjualan aset",
    ],
    outputs: "Nilai buku aset masuk Neraca; beban penyusutan masuk Laba Rugi.",
  },
{
    pillar: "finansial",
    name: "Laporan Keuangan",
    description:
      "Laba Rugi, Neraca, dan Arus Kas yang tersusun dari jurnal yang sama — angka laporan selalu bisa ditelusur ke transaksinya.",
    workflow: [
      "Tutup periode: pastikan semua jurnal terposting",
      "Susun Laba Rugi (pendapatan − HPP − beban)",
      "Susun Neraca (aset = kewajiban + ekuitas)",
      "Susun Arus Kas & sajikan ke Owner/Direktur",
    ],
    outputs: "Laporan resmi untuk owner, bank, dan pajak; menjadi bahan Dashboard utama.",
  },
{
    pillar: "finansial",
    name: "Pajak & Faktur Pajak",
    description:
      "PPn 11% di penjualan & pembelian, faktur pajak bernomor urut, dan rekap PPn Keluaran vs Masukan untuk dibayar ke negara.",
    workflow: [
      "Atur status PKP perusahaan & klasifikasi pajak tiap produk",
      "Faktur penjualan otomatis ber-PPn (DPP + PPn) & bernomor faktur pajak",
      "PPn Masukan tercatat dari pembelian",
      "Rekap bulanan: PPn Keluaran − PPn Masukan = yang harus dibayar",
    ],
    outputs: "Daftar faktur pajak siap lapor; rekap PPn menjadi dasar SPT Masa.",
  },
  {
    pillar: "finansial",
    name: "Tutup Buku",
    description:
      "Cut-off manual per bulan: bulan tetap terbuka sampai ditutup Owner/Finance. Bulan terkunci menolak transaksi dan jurnal bertanggal bulan itu, supaya angka final tidak berubah lagi.",
    workflow: [
      "Pastikan semua transaksi bulan itu sudah diinput (admin boleh tidak real-time)",
      "Lihat angka final bulan itu: target vs realisasi omzet",
      "Tekan Tutup Bulan — bulan terkunci untuk transaksi baru",
      "Buka kembali hanya oleh Owner, wajib alasan, tercatat di audit log",
    ],
    outputs: "Status periode terkunci menjadi pagar jurnal akuntansi dan realisasi target omzet — satu pintu, angka berhenti di titik yang sama.",
  },
{
    pillar: "hr",
    name: "Data Karyawan & Struktur Organisasi",
    description:
      "Satu database SDM: biodata, jabatan, departemen, atasan, dan riwayat mutasi — terhubung ke struktur organisasi perusahaan.",
    workflow: [
      "Input data karyawan & dokumen pendukung",
      "Tempatkan pada struktur organisasi & jabatan",
      "Catat mutasi, promosi, dan perubahan status",
      "Arsipkan data karyawan keluar dengan rapi",
    ],
    outputs: "Struktur organisasi menjadi dasar hak akses role di seluruh sistem dan dasar Payroll.",
  },
{
    pillar: "hr",
    name: "Rekrutmen & Onboarding",
    description:
      "Dari kebutuhan SDM sampai karyawan baru siap kerja: lowongan, seleksi, offering, dan checklist onboarding.",
    workflow: [
      "Pengajuan kebutuhan dari manajer departemen",
      "Publikasi lowongan & seleksi kandidat bertahap",
      "Offering & penandatanganan kontrak / PKWT",
      "Onboarding: akun, alat kerja, buddy, target probation",
    ],
    outputs: "Karyawan diterima masuk Data Karyawan; biaya rekrutmen tercatat di Finansial.",
  },
{
    pillar: "hr",
    name: "Absensi, Shift & Cuti",
    description:
      "Kehadiran, jadwal shift, lembur, dan pengajuan cuti dengan approval berjenjang — dasar perhitungan gaji yang adil.",
    workflow: [
      "Tetapkan jadwal kerja & shift per tim",
      "Rekam kehadiran harian",
      "Pengajuan cuti / izin dengan approval atasan",
      "Rekap kehadiran & lembur akhir periode",
    ],
    outputs: "Rekap absensi & lembur menjadi input langsung Payroll; ketidakhadiran terbaca manajer terkait.",
  },
{
    pillar: "hr",
    name: "Payroll & Kompensasi",
    description:
      "Perhitungan gaji pokok, tunjangan, lembur, potongan, BPJS, dan PPh 21 — dihitung dari absensi, dibayar lewat Finansial.",
    workflow: [
      "Tarik rekap absensi & lembur periode berjalan",
      "Hitung komponen gaji, BPJS, dan PPh 21",
      "Review HRD, approval Direktur/Owner",
      "Serahkan daftar bayar ke Finansial & terbitkan slip gaji",
    ],
    outputs: "Total payroll menjurnal sebagai beban gaji di Finansial dan dibayar melalui Kas & Bank.",
  },
{
    pillar: "hr",
    name: "KPI & Penilaian Kinerja",
    description:
      "Indikator kinerja per jabatan yang terhubung ke data nyata menu lain — target sales dari Sales, output dari Produksi.",
    workflow: [
      "Tetapkan KPI per jabatan di awal periode",
      "Data aktual terisi dari modul operasional",
      "Penilaian & kalibrasi oleh atasan + HRD",
      "Hasil menjadi dasar bonus, training, atau PIP",
    ],
    outputs: "Skor KPI memengaruhi variabel Payroll dan menjadi bahan keputusan promosi di Struktur Organisasi.",
  },
{
    pillar: "hr",
    name: "Training & Pengembangan",
    description:
      "Peta kompetensi dan rencana pelatihan per karyawan, supaya pengembangan SDM terencana, bukan insidental.",
    workflow: [
      "Identifikasi gap kompetensi dari hasil KPI",
      "Susun rencana & jadwal training",
      "Eksekusi & catat kehadiran + biaya",
      "Evaluasi dampak training ke kinerja",
    ],
    outputs: "Biaya training tercatat di Finansial; kompetensi baru memperbarui profil karyawan.",
  },
{
    pillar: "hr",
    name: "Kontrak, SOP & Administrasi HR",
    description:
      "Pengelolaan masa kontrak, perpanjangan, surat peringatan, sampai offboarding — tidak ada kontrak kedaluwarsa yang terlewat.",
    workflow: [
      "Pantau masa berlaku kontrak & probation",
      "Proses perpanjangan / pengangkatan tetap",
      "Administrasi SP dan tindakan disiplin terdokumentasi",
      "Offboarding: serah terima, akses dicabut, exit clearance",
    ],
    outputs: "Status kontrak memperbarui Data Karyawan; pencabutan akses menutup hak role karyawan keluar.",
  },
{
    pillar: "sales",
    name: "Pipeline & Follow-up",
    description: "Kacamata kerja Sales atas data lead yang sama: antrian serah terima, follow-up, penawaran, negosiasi sampai menang/kalah.",
    workflow: ["Terima serah terima Prospek dari Marketing", "Follow-up terjadwal", "Buat Quotation dari lead yang sama", "Tutup menang/kalah dengan alasan"],
    outputs: "Lead menang menjadi customer + Sales Order; kategori New/Eksisting menentukan kantong target.",
  },
{
    pillar: "sales",
    name: "Distribusi Target Omzet",
    description: "Target top-down perusahaan, income stream, regu sales, dan realisasi New/Eksisting/Retail dari tanggal faktur.",
    workflow: ["Tetapkan target perusahaan New + Eksisting", "Distribusikan ke income stream dan regu", "Pantau realisasi dan hutang target", "Evaluasi per channel dan strategi"],
    outputs: "Rapot target satu angka omzet; kontribusi Marketing/Sales dibaca dari sumber peluang.",
  },
{
    pillar: "aset",
    name: "Asset & Maintenance",
    description: "Aset terhubung penuh: pembelian PO, perawatan memakai sparepart Inventory dan teknisi HR, depresiasi menjurnal ke Finansial.",
    workflow: ["Catat aset dari PO pembelian", "Jadwalkan dan catat perawatan", "Pakai sparepart dari gudang", "Depresiasi berkala menjurnal otomatis"],
    outputs: "Nilai buku aset dan beban perawatan/penyusutan terbaca Finansial.",
  },
{
    pillar: "project",
    name: "Project Management",
    description: "Proyek customer/internal: penanggung jawab, tugas, tenggat, progres, dan anggaran.",
    workflow: ["Buat proyek dan penanggung jawab", "Pecah menjadi tugas", "Pantau progres dan tenggat", "Tutup proyek dan evaluasi anggaran"],
    outputs: "Progres proyek terbaca owner; tugas terhubung karyawan HR.",
  },
{
    pillar: "bi",
    name: "Business Intelligence",
    description: "Ringkasan analisis lintas menu: omzet, lead, campaign, stok, dan keuangan dari data yang sama.",
    workflow: ["Pilih periode", "Baca indikator utama", "Telusur ke menu sumber", "Putuskan tindak lanjut"],
    outputs: "Keputusan owner berbasis data operasional, bukan rekap manual.",
  },
];

export interface CatalogRole {
  name: string;
  description: string;
}

export const CATALOG_ROLES: CatalogRole[] = [
  { name: "Owner", description: "Pemilik perusahaan. Melihat semua laporan & dashboard; menyetujui hal strategis." },
  { name: "Direktur", description: "Menjalankan perusahaan lintas menu; approval besar di semua departemen." },
  { name: "Manajer", description: "Memimpin satu departemen/menu; approval operasional timnya." },
  { name: "Finance & Akuntansi", description: "Mengelola COA, jurnal, kas, AR/AP, dan laporan keuangan." },
  { name: "HRD", description: "Mengelola data karyawan, rekrutmen, absensi, payroll, dan KPI." },
  { name: "Marketing & Sales", description: "Mengelola lead, campaign, OmniChat, quotation, SO, POS, customer, dan member." },
  { name: "Produksi & Gudang", description: "Mengelola purchasing, BOM, stok, work order, QC, dan pengiriman." },
  { name: "Staff / Umum", description: "Akses terbatas: melihat data terkait tugasnya dan mengajukan (cuti, PR, dsb)." },
];

/** Hak akses default role × modul saat seed (least-privilege). */
export function defaultLevel(roleName: string, pillar: PillarId, moduleName: string): Level {
  // Modul Pengguna (menu Pengaturan): hanya Owner (penuh) & HRD (kelola).
  if (moduleName === "Pengguna") {
    return roleName === "Owner" ? "penuh" : roleName === "HRD" ? "kelola" : "none";
  }
  const sensitive = ["Payroll & Kompensasi", "Data Karyawan & Struktur Organisasi"];
  const financeCore = ["Chart of Accounts (COA)", "Jurnal Umum & Double-Entry", "Laporan Keuangan"];

  switch (roleName) {
    case "Owner":
      return financeCore.includes(moduleName) || moduleName === "Payroll & Kompensasi" ? "approve" : "penuh";
    case "Direktur":
      if (moduleName === "Payroll & Kompensasi") return "approve";
      if (moduleName === "Data Karyawan & Struktur Organisasi") return "lihat";
      return "approve";
    case "Manajer": {
      if (sensitive.includes(moduleName)) return "none";
      if (pillar === "finansial") return "lihat";
      if (moduleName === "Target & Laporan Penjualan") return "lihat";
      return "kelola";
    }
    case "Finance & Akuntansi":
      if (pillar === "finansial" || pillar === "aset" || pillar === "bi") return "kelola";
      if (moduleName === "Payroll & Kompensasi") return "approve";
      if (moduleName === "Sales Order & Kontrak") return "lihat";
      if (moduleName === "Supplier & Purchasing") return "lihat";
      if (moduleName === "Pengiriman & Distribusi") return "lihat";
      if (moduleName === "Data Karyawan & Struktur Organisasi") return "lihat";
      return "none";
    case "HRD":
      if (pillar === "hr" || pillar === "project") return "kelola";
      return "none";
    case "Marketing & Sales":
      if (pillar === "marketing" || pillar === "sales" || pillar === "bi") return "kelola";
      if (moduleName === "Inventory & Gudang") return "lihat";
      if (moduleName === "Pengiriman & Distribusi") return "lihat";
      if (moduleName === "Piutang Usaha (AR)") return "lihat";
      return "none";
    case "Produksi & Gudang":
      if (["purchasing", "inventory", "produksi", "logistik", "aset", "project"].includes(pillar)) return "kelola";
      if (moduleName === "Sales Order & Kontrak") return "lihat";
      if (moduleName === "Target & Laporan Penjualan") return "none";
      return "none";
    case "Staff / Umum":
      if (moduleName === "Absensi, Shift & Cuti") return "kelola";
      if (moduleName === "Lead & Pipeline") return "lihat";
      if (moduleName === "Inventory & Gudang") return "lihat";
      return "none";
    default:
      return "none";
  }
}

/** Metadata tampilan enam menu utama (brand produk tetap ERP 4 Pilar). */
export const PILLARS: { id: PillarId; no: string; name: string; short: string; tagline: string; question: string }[] = [
  { id: "marketing", no: "01", name: "Marketing", short: "Marketing", tagline: "Mesin mendatangkan calon pelanggan & membaca target omzet", question: "Dari mana customer datang, dan seberapa besar peluang yang sedang berjalan?" },
  { id: "sales", no: "02", name: "Sales", short: "Sales", tagline: "Mesin menutup penjualan & merawat pelanggan", question: "Di tahap apa penjualan macet, dan pelanggan mana yang perlu ditindaklanjuti?" },
  { id: "purchasing", no: "03", name: "Purchasing", short: "Purchasing", tagline: "Mesin memastikan bahan tersedia dari supplier", question: "Bahan apa yang harus dibeli, dari supplier mana, dan kapan harus tiba?" },
  { id: "produksi", no: "04", name: "Produksi", short: "Produksi", tagline: "Mesin memenuhi janji ke customer", question: "Apakah stok, bahan, dan kapasitas cukup untuk memenuhi order tepat waktu?" },
  { id: "finansial", no: "05", name: "Finansial", short: "Finansial", tagline: "Mesin mencatat & menjaga uang", question: "Apakah setiap rupiah tercatat debit = kredit dan bisa ditelusur ke transaksinya?" },
  { id: "inventory", no: "07", name: "Inventory", short: "Inventory", tagline: "Stok dan gudang yang bisa dipercaya", question: "Stok apa yang tersedia, di gudang mana, dan kapan harus diisi?" },
  { id: "logistik", no: "08", name: "Logistik", short: "Logistik", tagline: "Pengiriman dan serah terima tepat waktu", question: "Order mana yang harus dikirim dan sudah diterima siapa?" },
  { id: "hr", no: "06", name: "HR", short: "HR", tagline: "Fondasi orang yang menjalankan semua menu", question: "Apakah orang yang tepat ada di posisi yang tepat, dengan kinerja yang terukur?" },
  { id: "aset", no: "09", name: "Asset & Maintenance", short: "Aset", tagline: "Aset terawat, depresiasi tercatat", question: "Aset mana yang harus dirawat dan berapa nilai bukunya?" },
  { id: "project", no: "10", name: "Project Management", short: "Project", tagline: "Proyek selesai sesuai tenggat dan anggaran", question: "Proyek mana yang tertinggal dari rencana?" },
  { id: "bi", no: "11", name: "Business Intelligence", short: "BI", tagline: "Analisis lintas menu dari data yang sama", question: "Angka apa yang harus ditindaklanjuti minggu ini?" },
];

export const LEVEL_META: { id: Level; label: string; hint: string }[] = [
  { id: "none", label: "—", hint: "Tidak ada akses" },
  { id: "lihat", label: "Lihat", hint: "Hanya membaca" },
  { id: "kelola", label: "Kelola", hint: "Membuat & mengubah data" },
  { id: "approve", label: "Approve", hint: "Kelola + menyetujui" },
  { id: "penuh", label: "Penuh", hint: "Termasuk hapus & pengaturan" },
];

/** 4 alur integrasi inti antar-menu (dari blueprint Bab 6). */
export const INTEGRATION_FLOWS: { title: string; steps: string[] }[] = [
  {
    title: "Order-to-Cash — dari pesanan sampai uang masuk",
    steps: ["Lead masuk (CRM)", "Quotation disetujui", "Sales Order terbit", "Work Order / ambil stok", "QC lolos & Delivery Order", "Faktur + Piutang (AR)", "Pembayaran masuk Kas & Bank", "Jurnal otomatis: Piutang → Kas, Pendapatan tercatat"],
  },
  {
    title: "Procure-to-Pay — dari kebutuhan bahan sampai supplier dibayar",
    steps: ["Stok menipis / kebutuhan WO", "Purchase Requisition", "PO ke supplier (approval)", "Barang diterima + QC masuk", "Hutang (AP) tercatat", "Pembayaran sesuai termin", "Jurnal otomatis: Persediaan → Hutang → Kas"],
  },
  {
    title: "Production-to-Stock — dari bahan sampai produk jadi bernilai HPP",
    steps: ["BOM / resep produk", "Work Order diterbitkan", "Bahan terpakai sesuai BOM", "QC produk jadi", "Stok barang jadi bertambah", "Jurnal otomatis: HPP tercatat di Finansial"],
  },
  {
    title: "Hire-to-Pay — dari karyawan masuk sampai gaji terbayar",
    steps: ["Rekrutmen & kontrak", "Absensi, shift, cuti berjalan", "Rekap kehadiran & lembur", "Hitung gaji, BPJS, PPh 21", "Approval Direktur / Owner", "Finansial membayar via Kas & Bank", "Jurnal otomatis: Beban Gaji → Kas"],
  },
];

export const CLOSING_CHECKLIST: string[] = [
  "Semua Delivery Order periode ini sudah terfaktur (tidak ada penjualan belum tercatat)",
  "Semua penerimaan barang sudah dicocokkan dengan PO & faktur supplier (3-way match)",
  "Rekonsiliasi bank selesai: saldo Kas & Bank = rekening koran",
  "Jurnal penyusutan aset tetap sudah terposting",
  "Payroll periode ini sudah dibayar dan terjurnal",
  "Jurnal penyesuaian & koreksi sudah di-approve Finance",
  "Laba Rugi, Neraca (balance: aset = kewajiban + ekuitas), dan Arus Kas ditinjau Owner/Direktur",
  "Periode dikunci — jurnal periode tertutup tidak bisa diubah, hanya dikoreksi di periode berikut",
];
