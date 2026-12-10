// Chart of Accounts standar (COA) — kelompok 1xxxx–7xxxx sesuai kaidah.
// Nama akun di dalamnya boleh disesuaikan per perusahaan klien, tetapi
// kelompok besarnya tetap (blueprint Bab 4 / Bab 9).

export type CoaSeed = {
  code: string;
  name: string;
  groupCode: string;
  groupName: string;
  normal: "debit" | "kredit";
};

export const COA_SEED: CoaSeed[] = [
  // 1xxxx — Aset
  { code: "1101", name: "Kas", groupCode: "1xxxx", groupName: "Aset", normal: "debit" },
  { code: "1102", name: "Bank BCA", groupCode: "1xxxx", groupName: "Aset", normal: "debit" },
  { code: "1105", name: "PPn Masukan", groupCode: "1xxxx", groupName: "Aset", normal: "debit" },
  { code: "1201", name: "Piutang Usaha", groupCode: "1xxxx", groupName: "Aset", normal: "debit" },
  { code: "1301", name: "Persediaan Bahan Baku", groupCode: "1xxxx", groupName: "Aset", normal: "debit" },
  { code: "1302", name: "Persediaan Barang Jadi", groupCode: "1xxxx", groupName: "Aset", normal: "debit" },
  { code: "1303", name: "Barang Dalam Proses (WIP)", groupCode: "1xxxx", groupName: "Aset", normal: "debit" },
  { code: "1501", name: "Peralatan & Mesin", groupCode: "1xxxx", groupName: "Aset", normal: "debit" },
  { code: "1502", name: "Akumulasi Penyusutan Peralatan", groupCode: "1xxxx", groupName: "Aset", normal: "kredit" },
  // 2xxxx — Kewajiban
  { code: "2101", name: "Hutang Usaha", groupCode: "2xxxx", groupName: "Kewajiban", normal: "kredit" },
  { code: "2102", name: "PPn Keluaran", groupCode: "2xxxx", groupName: "Kewajiban", normal: "kredit" },
  { code: "2201", name: "Hutang Gaji", groupCode: "2xxxx", groupName: "Kewajiban", normal: "kredit" },
  { code: "2202", name: "Hutang PPh 21", groupCode: "2xxxx", groupName: "Kewajiban", normal: "kredit" },
  { code: "2203", name: "Hutang BPJS", groupCode: "2xxxx", groupName: "Kewajiban", normal: "kredit" },
  { code: "2301", name: "Pendapatan Diterima di Muka", groupCode: "2xxxx", groupName: "Kewajiban", normal: "kredit" },
  // 3xxxx — Ekuitas
  { code: "3101", name: "Modal Pemilik", groupCode: "3xxxx", groupName: "Ekuitas", normal: "kredit" },
  { code: "3201", name: "Laba Ditahan", groupCode: "3xxxx", groupName: "Ekuitas", normal: "kredit" },
  { code: "3301", name: "Laba Tahun Berjalan", groupCode: "3xxxx", groupName: "Ekuitas", normal: "kredit" },
  // 4xxxx — Pendapatan
  { code: "4101", name: "Penjualan Produk", groupCode: "4xxxx", groupName: "Pendapatan", normal: "kredit" },
  { code: "4102", name: "Retur Penjualan", groupCode: "4xxxx", groupName: "Pendapatan", normal: "debit" },
  { code: "4201", name: "Pendapatan Jasa", groupCode: "4xxxx", groupName: "Pendapatan", normal: "kredit" },
  { code: "4301", name: "Pendapatan Lain-lain", groupCode: "4xxxx", groupName: "Pendapatan", normal: "kredit" },
  // 5xxxx — HPP
  { code: "5101", name: "HPP Produk", groupCode: "5xxxx", groupName: "Harga Pokok Penjualan", normal: "debit" },
  { code: "5201", name: "Pemakaian Bahan Baku", groupCode: "5xxxx", groupName: "Harga Pokok Penjualan", normal: "debit" },
  { code: "5301", name: "Biaya Tenaga Kerja Langsung", groupCode: "5xxxx", groupName: "Harga Pokok Penjualan", normal: "debit" },
  // 6xxxx — Beban Operasional
  { code: "6101", name: "Gaji & Tunjangan", groupCode: "6xxxx", groupName: "Beban Operasional", normal: "debit" },
  { code: "6201", name: "Sewa", groupCode: "6xxxx", groupName: "Beban Operasional", normal: "debit" },
  { code: "6301", name: "Pemasaran & Iklan", groupCode: "6xxxx", groupName: "Beban Operasional", normal: "debit" },
  { code: "6401", name: "Listrik & Internet", groupCode: "6xxxx", groupName: "Beban Operasional", normal: "debit" },
  { code: "6501", name: "Transportasi & Pengiriman", groupCode: "6xxxx", groupName: "Beban Operasional", normal: "debit" },
  { code: "6601", name: "Penyusutan", groupCode: "6xxxx", groupName: "Beban Operasional", normal: "debit" },
  { code: "6701", name: "Administrasi & Umum", groupCode: "6xxxx", groupName: "Beban Operasional", normal: "debit" },
  { code: "6702", name: "Beban Kerugian Barang", groupCode: "6xxxx", groupName: "Beban Operasional", normal: "debit" },
  // 7xxxx — Pendapatan / Beban Lain
  { code: "7101", name: "Pendapatan Bunga Bank", groupCode: "7xxxx", groupName: "Pendapatan / Beban Lain", normal: "kredit" },
  { code: "7201", name: "Beban Bunga", groupCode: "7xxxx", groupName: "Pendapatan / Beban Lain", normal: "debit" },
];

/** Kelompok COA untuk tampilan (dari blueprint Bab 4). */
export const COA_GROUPS = [
  { code: "1xxxx", name: "Aset", normal: "Debit", examples: ["Kas & Bank", "Piutang Usaha", "Persediaan Bahan & Barang Jadi", "Peralatan & Aset Tetap"] },
  { code: "2xxxx", name: "Kewajiban", normal: "Kredit", examples: ["Hutang Usaha", "Hutang Gaji", "Hutang BPJS & Pajak (PPh 21)", "Pendapatan Diterima di Muka"] },
  { code: "3xxxx", name: "Ekuitas", normal: "Kredit", examples: ["Modal Pemilik", "Laba Ditahan", "Laba Tahun Berjalan"] },
  { code: "4xxxx", name: "Pendapatan", normal: "Kredit", examples: ["Penjualan Produk", "Pendapatan Jasa", "Pendapatan Lain-lain"] },
  { code: "5xxxx", name: "Harga Pokok Penjualan", normal: "Debit", examples: ["HPP Produk", "Pemakaian Bahan Baku", "Biaya Tenaga Kerja Langsung"] },
  { code: "6xxxx", name: "Beban Operasional", normal: "Debit", examples: ["Gaji & Tunjangan", "Sewa", "Pemasaran & Iklan", "Transportasi", "Penyusutan"] },
  { code: "7xxxx", name: "Pendapatan / Beban Lain", normal: "Kredit", examples: ["Pendapatan Bunga Bank", "Beban Bunga"] },
];
