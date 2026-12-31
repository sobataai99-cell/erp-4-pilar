import { Card, CardHeader, PageHeader } from "@/components/ui";

const SECTIONS: { title: string; items: string[] }[] = [
  {
    title: "Lead New, Lead Eksisting, dan sumber peluang",
    items: [
      "Lead lahir di tahap Tertarik: sudah berinteraksi dan meninggalkan kontak. Tahu, like/follow, dan sapaan tanpa permintaan bukan lead.",
      "Lead New = orang baru belum punya ID customer; menang → ID customer lahir, omzet masuk kantong New.",
      "Lead Eksisting = customer lama yang masuk dari aktivitas marketing; langsung menempel ID customer, omzet masuk kantong Eksisting.",
      "Sumber peluang dicatat saat lahir: Program Marketing, Aktivitas Sales, atau Customer Datang Sendiri. Jenis peluang: order baru, beli lagi, beli lebih banyak, produk lain, referral.",
      "Satu peluang aktif per orang per kebutuhan: sentuhan channel berikutnya tercatat sebagai sentuhan tambahan di lead yang sama dan tidak menambah target lead, KPI, rapot campaign, atau pipeline.",
      "Identitas belum ketemu masuk antrean Perlu Verifikasi: tidak otomatis New, belum dihitung target/KPI/rapot, belum diserahkan ke Sales sebelum diverifikasi.",
      "Nomor WA tidak wajib; wajib minimal satu jalur kontak jelas sesuai channel. Semua jalur kontak tampil sebagai tombol urut channel sumber dulu.",
      "Klik tautan kontak di menu mana pun hanya logo kecil platform di depan username/nomor (WA, Instagram, sosmed lain, email), tanpa tulisan nama platform; nama platform ada di tooltip.",
      "Pencarian data master tidak menampilkan daftar sebelum diketik; ketik sebagian nama/ID/nomor/akun/SKU.",
      "Form lead sederhana: wajib Nama, nomor WA atau username salah satu, Channel Asal (tempat dia dapat info), Campaign (Tanpa campaign pilihan eksplisit), dan Aktivitas Marketing yang lagi live dari daftar terdaftar tersaring campaign terpilih — supaya jelas lead ini benar-benar dari aktivitas marketing yang mana. Sales bawaannya Tanpa sales.",
      "Status identitas terbaca otomatis dari nomor WA/username: cocok master customer menjadi Lead Eksisting menempel ID; tidak cocok menjadi Lead New; kontak terdaftar tetapi nama berbeda boleh menjadi Lead New berpenanda kontak bersama; nama mirip customer lama tetapi kontak tidak cocok masuk Perlu Verifikasi otomatis. Kategori, sumber peluang, jenis peluang, dan cara sentuh dibaca sistem.",
      "Channel Asal saja tidak cukup menggantikan atribusi campaign/aktivitas: channel menjawab tempat info/kontak, campaign/aktivitas menghubungkan lead ke rapot campaign, biaya per lead, KPI Marketing, dan target lead per channel.",
    ],
  },
  {
    title: "Kepemilikan Marketing vs Sales",
    items: [
      "Garisnya cara menyentuh, bukan lama-barunya customer. Sentuhan program/non-personal (campaign, promo, awareness, Status WA, Reels, konten marketplace/sosmed, brand activation, edukasi, broadcast segmen) milik Marketing di tahap Tertarik, lalu serah terima ke Sales.",
      "Kontak personal langsung (WA personal, telepon, kunjungan ke customer tertentu) milik Sales sejak awal sebagai Prospek.",
      "Lead satu data dua tampilan: Marketing menilai sumber dan kualitas sampai Menang/Kalah; Sales menggarap pipeline dan follow-up. Perubahan tahap tercermin dua arah.",
      "KPI Marketing dan Sales terpisah; omzet dihitung satu kali di target perusahaan. Peluang personal Sales tidak menempel ke campaign belakangan.",
      "QC independen dari Produksi; pembuat PO tidak menyetujui PO sendiri; penerima barang tidak membayar supplier; sales menjanjikan harga, Finansial menerbitkan invoice; kasir menerima uang, akuntansi mencatat.",
    ],
  },
  {
    title: "Campaign, aktivitas, dan rapot",
    items: [
      "Form Input Campaign dan Promosi hanya: Nama Campaign, Target Omzet, Tanggal Mulai, Tanggal Selesai, Channel yang Digunakan.",
      "Tiap channel punya aktivitas (diketik manual), anggaran, biaya terpakai, dan Target Lead. Channel bisa ditambah/dihentikan/diaktifkan lagi di tengah campaign tanpa menghapus riwayat.",
      "Rapot per channel: anggaran, biaya terpakai, sisa, Target Lead vs masuk, lead masuk, menang + omzet, biaya per lead. Lead dari channel yang belum dicatat tetap tampil.",
      "Semua aktivitas Marketing dicatat lewat Input Aktivitas Marketing: Nama, Kategori Tujuan, Campaign (opsional), Channel, Jenis Aktivitas, Biaya, Catatan. Biaya 0 = organik, terisi = berbayar.",
      "Hasil aktivitas terbaca dari lead yang menempel aktivitas itu; jumlah lead tidak diinput ulang.",
      "Campaign & Promosi (isinya dashboard campaign: aktif teratas, dihentikan terbawah, history + rapot per channel) dan Aktivitas Marketing (dashboard + history) adalah dua sub-menu sejajar di Marketing. Input campaign/aktivitas baru lewat tombol Input di pojok kanan atas tiap halaman, membuka pop-up form yang sama. Channel campaign tombol kecil berkotak centang; kartu isian hanya muncul bila dicentang. Jenis Aktivitas hanya menampilkan milik channel terpilih.",
      "Master Jenis Aktivitas per Channel ada di Pengaturan paling bawah (Master Aktivitas). KPI Marketing vs Sales disembunyikan sementara dari tampilan; data dan hitungannya tetap ada.",
    ],
  },
  {
    title: "Income stream dan target omzet",
    items: [
      "Target top-down: perusahaan New/Eksisting → income stream → produk → regu sales online/offline. Jumlah pecahan tidak boleh melebihi induk; sisa tampil belum terdistribusi.",
      "Satu produk menunjuk tepat satu income stream; produk belum dipetakan masuk Belum terkelompok supaya total ketemu.",
      "Residual bukan produk: sisa bahan yang dijual dicatat pendapatan lain-lain di bawah garis omzet, di luar kantong New/Eksisting.",
      "Realisasi dari tanggal faktur; POS dari tanggal struk. Pelanggan Retail tanpa ID punya kantong laporan sendiri.",
      "Hutang target per kantong dan per stream; reset tiap Januari; cut-off manual Tutup Bulan di Finansial.",
      "Channel wajib dipilih manual di lead/order/POS selama API belum terhubung; order dari lead mewarisi channel lead, POS Offline/Toko.",
    ],
  },
  {
    title: "Modul, aset, dan log",
    items: [
      "Inventory dan Logistik menu sendiri. Asset & Maintenance terhubung penuh: beli via PO → perawatan memakai sparepart Inventory dan teknisi HR → depresiasi menjurnal ke Finansial.",
      "Modul diaktifkan selektif per customer di Pengaturan › Modul & Paket (Lite/Operasional/Lengkap/Custom); ketergantungan dijaga.",
      "Satu log pusat di Pengaturan › Audit Log: hanya perubahan data dicatat, membuka halaman tidak. Log tidak bisa diedit/dihapus pengguna.",
      "Modul baru tidak boleh hanya judul: dikaji dulu (data, dokumen, relasi, jurnal, hak akses) lalu dikembangkan beneran.",
    ],
  },
  {
    title: "Pembalikan transaksi (batal/void/retur/refund/koreksi)",
    items: [
      "Batal bukan hapus: transaksi yang sudah berdampak angka dibalik lewat dokumen pembalik REV-xxx bertanggal hari ini (periode berjalan), terhubung dokumen asal, alasan wajib, pelaku tercatat di Audit Log. Dokumen asal tetap terbaca berlabel BATAL/RETUR/REFUND.",
      "Satu tombol membalik semua rantai sekaligus: omzet, piutang/hutang, kas kembali ke akun asal, stok, HPP/persediaan, PPN + faktur pajak, poin/voucher, target omzet dan rapot campaign berkurang tepat satu kali. Gagal di tengah = semua batal, tidak ada yang setengah berbalik.",
      "Retur sebagian boleh berulang sampai batas qty dokumen asal; melebihi asal ditolak. Harga dan HPP memakai nilai transaksi asal (snapshot), bukan master hari ini. Barang retur rusak tidak kembali ke stok/HPP.",
      "Void tersedia untuk faktur penjualan/pembelian dan penjualan POS termasuk Pelanggan Retail; batal pembayaran piutang/hutang, batal pembayaran payroll, batal SO/PO membalik rantainya, koreksi beban dan biaya marketing lewat dokumen koreksi, lead menang dibuka lagi mengurangi counter/rapot satu kali (SO aktif dibatalkan dulu).",
      "Pembalikan besar di atas ambang Pengaturan › Perusahaan (approval pembalikan) menunggu persetujuan Manajer, nilai lebih besar Direktur/Owner; retur selalu lewat approval. Penolakan mengubah status dokumen pembalik/retur jadi ditolak.",
      "Transaksi bulan yang sudah ditutup tidak dibalik di bulan itu — dokumen pembaliknya bertanggal periode berjalan. Klik dobel tidak membuat dua dokumen pembalik.",
    ],
  },
  {
    title: "Persediaan & HPP rata-rata tertimbang",
    items: [
      "Tiap produk punya satu harga rata-rata berjalan (semua gudang digabung), tampil di Master Produk & BOM dan Inventory & Gudang. Batch/gudang hanya mengatur urutan keluar FEFO (kadaluarsa terdekat dulu), bukan harga.",
      "Barang masuk (pembelian, hasil produksi, retur penjualan, penyesuaian masuk) menghitung ulang rata-rata: (stok lama × rata-rata lama + nilai masuk) ÷ stok total. Contoh: beli 10 @Rp100 lalu 10 @Rp120, rata-rata menjadi Rp110.",
      "Barang keluar (POS, pengiriman, pemakaian bahan produksi, QC reject/rework, penyesuaian keluar, sparepart) memakai rata-rata terbaru sebagai HPP; snapshot HPP per baris/mutasi tersimpan supaya retur/void membalik nilai asal persis, bukan rata-rata hari ini.",
      "Retur/void pembelian keluar sebesar harga beli asal, lalu rata-rata sisa dihitung ulang dari nilai sisa ÷ qty sisa. Transfer antar gudang tidak mengubah nilai/rata-rata.",
      "Hasil produksi masuk senilai total bahan terpakai pada harga rata-rata bahan; jurnal persediaan/HPP selalu seimbang debit = kredit dari nilai yang sama.",
    ],
  },
  {
    title: "Tampilan dan flow otomatis compact",
    items: [
      "Filter dan pilihan dibuat compact; begitu terpilih langsung jalan tanpa menekan tombol Filter/Terapkan.",
      "Keadaan yang bertentangan tidak boleh tampil bersamaan: pada filter waktu, memilih bulan otomatis mode bulan tertentu dan memilih Semua waktu membersihkan bulan.",
      "Bulan dan tahun dipilih dari satu kotak yang sama: kotak menampilkan pilihan sekarang (Semua waktu atau mis. Des 2026), diklik membuka kalender tahunan (geser tahun + grid bulan Jan–Des); berlaku di semua model filter (pipeline, Campaign, Aktivitas, Distribusi Target, Pajak). Bar filter satu baris compact: Cari, kotak waktu, status/filter khusus tiap menu, dan Reset sejajar.",
      "Tiap Aktivitas Marketing boleh diberi link konten dan/atau screenshot kontennya (pilot ERP 31 Des 2026) supaya dashboard ada gambaran visual. Satu sumber melekat aktivitas: daftar aktivitas, dashboard campaign, dan Ringkasan Marketing membaca dari aktivitas yang sama, tanpa dobel isian. Gambar otomatis dikompres saat unggah (thumbnail ringan di daftar, klik untuk versi jelas) dan disimpan di database ERP yang sama.",
    ],
  },
];

export default function AturanPage() {
  return (
    <div>
      <PageHeader title="Aturan & Keputusan" sub="Aturan lengkap yang berlaku di aplikasi ini (SOP ringkas)." />
      <div className="space-y-4">
        {SECTIONS.map((section) => (
          <Card key={section.title}>
            <CardHeader title={section.title} />
            <ul className="list-disc space-y-2 p-3 pl-9 text-sm leading-relaxed text-slate-700">
              {section.items.map((item) => <li key={item}>{item}</li>)}
            </ul>
          </Card>
        ))}
      </div>
    </div>
  );
}
