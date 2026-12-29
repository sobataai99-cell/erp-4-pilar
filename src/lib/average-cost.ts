/**
 * Persediaan & HPP rata-rata tertimbang (weighted average) — standar Amir
 * 2026-12-30, berlaku semua aplikasi Rancang Alur.
 *
 * Cara kerja bahasa awam:
 * - Tiap produk punya SATU harga rata-rata berjalan (semua gudang digabung;
 *   batch/gudang tetap mengatur urutan keluar FEFO, bukan harga).
 * - Barang masuk (pembelian/GRN, hasil produksi, retur penjualan, opname
 *   masuk, pembalikan): rata-rata dihitung ulang
 *     (stok lama × rata-rata lama + nilai masuk) ÷ stok total.
 * - Barang keluar (POS, pengiriman/DO, pemakaian bahan WO, QC
 *   reject/rework, opname keluar, sparepart): HPP memakai rata-rata
 *   terbaru; rata-rata sisa tidak berubah karena keluarnya.
 * - Retur pembelian / void pembelian: stok keluar sebesar harga beli asal
 *   (snapshot PO), lalu rata-rata sisa = nilai sisa ÷ qty sisa.
 * - Pembalikan/retur penjualan masuk kembali sebesar snapshot HPP asal,
 *   bukan rata-rata hari ini, supaya nilai kembali persis.
 *
 * Ketelitian angka: nilai persediaan disimpan integer rupiah
 * (products.inventory_value) dan menjadi angka otoritas; rata-rata
 * (products.avg_cost_price, numeric 4 desimal) diturunkan dari
 * nilai ÷ qty. HPP keluar dibulatkan ke rupiah untuk jurnal, sisa nilai
 * tetap persis (keluar semua = seluruh nilai ikut keluar, tidak ada sisa
 * Rp1 menggantung).
 *
 * Saldo awal (sekali, saat migrasi 0018 / pertama kali produk bergerak):
 * nilai awal = Σ qty batch × (harga batch bila > 0, selain itu harga
 * master cost_price — batch lama banyak berharga Rp0 tidak boleh menarik
 * rata-rata jadi nol); rata-rata awal = nilai awal ÷ qty. Bila tidak ada
 * batch tetapi ada stock_items, dipakai qty stock_items × harga master.
 * HPP historis tidak diubah; metode ini berlaku ke depan.
 */

export type AvgState = {
  /** Total qty semua gudang. */
  qty: number;
  /** Nilai persediaan total, integer rupiah. */
  value: number;
  /** Harga rata-rata per unit (rupiah, boleh pecahan). */
  avg: number;
};

export type AvgProductLike = {
  costPrice?: number | null;
  avgCostPrice?: number | string | null;
  inventoryValue?: number | null;
  avgCostInitialized?: boolean | null;
};

export type AvgBatchLike = { qty: number; costPrice?: number | null };

/** numeric Drizzle datang sebagai string; terima juga number. */
export function parseAvg(v: number | string | null | undefined): number {
  const n = typeof v === "string" ? Number(v) : (v ?? 0);
  return Number.isFinite(n) ? n : 0;
}

/** Bulatkan rata-rata/unit cost ke 4 desimal untuk disimpan numeric(18,4). */
export function roundAvg4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

export function avgToDb(n: number): string {
  return roundAvg4(n).toFixed(4);
}

/**
 * Rata-rata yang berlaku untuk HPP/penilaian saat ini.
 * Produk yang belum terinisialisasi (belum pernah bergerak sesudah migrasi)
 * memakai harga master sebagai titik awal; produk yang sudah
 * terinisialisasi dengan rata-rata Rp0 (mis. beli Rp0) tetap Rp0 —
 * tidak dihidupkan lagi dari master.
 */
export function effectiveAvg(p: AvgProductLike | null | undefined): number {
  if (!p) return 0;
  const avg = parseAvg(p.avgCostPrice);
  if (avg > 0) return avg;
  if (!p.avgCostInitialized) return Math.max(0, p.costPrice ?? 0);
  return 0;
}

/** Nilai + rata-rata saldo awal dari batch/stock yang sudah ada. */
export function openingState(input: {
  batches: AvgBatchLike[];
  stockQty?: number;
  masterCost: number;
}): AvgState {
  const master = Math.max(0, input.masterCost || 0);
  const batchQty = input.batches.reduce((s, b) => s + Math.max(0, b.qty), 0);
  if (batchQty > 0) {
    const value = input.batches.reduce((s, b) => {
      const unit = (b.costPrice ?? 0) > 0 ? (b.costPrice as number) : master;
      return s + Math.max(0, b.qty) * unit;
    }, 0);
    return { qty: batchQty, value: Math.round(value), avg: value / batchQty };
  }
  const qty = Math.max(0, input.stockQty ?? 0);
  const value = Math.round(qty * master);
  return { qty, value, avg: qty > 0 ? value / qty : master };
}

/**
 * Keadaan rata-rata produk saat ini dari baris produk + batch.
 * - Sudah terinisialisasi: nilai tersimpan yang otoritas.
 * - Belum terinisialisasi tapi stok sudah ada (saldo awal belum sempat
 *   dihitung migrasi): dihitung sekali dari batch/master seperti migrasi.
 * - Stok kosong: nilai Rp0, rata-rata terakhir/master dipertahankan
 *   untuk tampilan; pemasukan berikutnya menetapkan rata-rata baru.
 */
export function stateFromProduct(
  product: AvgProductLike | null | undefined,
  batches: AvgBatchLike[],
  stockQty?: number,
): AvgState {
  const master = Math.max(0, product?.costPrice ?? 0);
  const batchQty = batches.reduce((s, b) => s + Math.max(0, b.qty), 0);
  const qty = batchQty > 0 ? batchQty : Math.max(0, stockQty ?? 0);
  if (!product?.avgCostInitialized && qty > 0) {
    return openingState({ batches, stockQty, masterCost: master });
  }
  if (qty <= 0) {
    return { qty: 0, value: 0, avg: effectiveAvg(product) };
  }
  let value = Math.max(0, Math.round(product?.inventoryValue ?? 0));
  const storedAvg = parseAvg(product?.avgCostPrice);
  // Baris tidak konsisten (nilai 0 tapi rata-rata ada): turunkan nilai
  // dari rata-rata supaya HPP tidak tiba-tiba nol.
  if (value <= 0 && storedAvg > 0) value = Math.round(storedAvg * qty);
  return { qty, value, avg: value / qty };
}

/** Barang masuk senilai totalValue (integer rupiah): rata-rata dihitung ulang. */
export function applyStockIn(
  state: AvgState,
  qtyIn: number,
  totalValue: number,
): { state: AvgState; unitCost: number; totalCost: number } {
  const qty = Math.max(0, qtyIn);
  const totalCost = Math.round(totalValue);
  const nextQty = state.qty + qty;
  const nextValue = state.value + totalCost;
  return {
    state: {
      qty: nextQty,
      value: nextValue,
      avg: nextQty > 0 ? nextValue / nextQty : state.avg,
    },
    unitCost: qty > 0 ? totalCost / qty : 0,
    totalCost,
  };
}

/**
 * Barang keluar memakai rata-rata terbaru (POS/DO/WO/QC/opname keluar).
 * Rata-rata sisa tidak berubah (selain pembulatan rupiah); keluar semua
 * membawa seluruh nilai.
 */
export function applyStockOutAverage(
  state: AvgState,
  qtyOut: number,
): { state: AvgState; unitCost: number; totalCost: number } {
  const qty = Math.max(0, qtyOut);
  const unitCost = state.qty > 0 ? state.value / state.qty : state.avg;
  const totalCost =
    qty <= 0 ? 0 : qty >= state.qty ? state.value : Math.round((state.value * qty) / state.qty);
  const nextQty = Math.max(0, state.qty - qty);
  const nextValue = state.value - totalCost;
  return {
    state: {
      qty: nextQty,
      value: nextQty > 0 ? nextValue : 0,
      avg: nextQty > 0 ? nextValue / nextQty : state.avg,
    },
    unitCost,
    totalCost,
  };
}

/**
 * Barang keluar sebesar nilai snapshot asal (retur/void pembelian:
 * harga beli PO). Rata-rata sisa = nilai sisa ÷ qty sisa.
 *
 * Pengaman nilai negatif: bila nilai snapshot melebihi nilai persediaan
 * yang masih tercatat (sebagian barang sudah terpakai/terjual pada harga
 * rata-rata), persediaan hanya berkurang sampai Rp0 dan selisihnya
 * dikembalikan sebagai `difference` untuk dijurnal sebagai pendapatan
 * lain-lain — rata-rata tidak pernah negatif.
 */
export function applyStockOutSnapshot(
  state: AvgState,
  qtyOut: number,
  snapshotTotal: number,
): { state: AvgState; unitCost: number; totalCost: number; snapshotTotal: number; difference: number } {
  const qty = Math.max(0, qtyOut);
  const snapshot = Math.round(snapshotTotal);
  const totalCost = Math.max(0, Math.min(snapshot, state.value));
  const nextQty = Math.max(0, state.qty - qty);
  const nextValue = state.value - totalCost;
  return {
    state: {
      qty: nextQty,
      value: nextQty > 0 ? nextValue : 0,
      avg: nextQty > 0 ? nextValue / nextQty : state.avg,
    },
    unitCost: qty > 0 ? snapshot / qty : 0,
    totalCost,
    snapshotTotal: snapshot,
    difference: snapshot - totalCost,
  };
}

/**
 * Alokasi snapshot HPP asal untuk retur sebagian, kumulatif supaya
 * retur berkali-kali jumlahnya persis total HPP asal (tanpa drift Rp1):
 * biaya retur ini = bulat(total asal × (sudah kembali + qty ini) ÷ qty
 * asal) − bulat(total asal × sudah kembali ÷ qty asal).
 */
export function cumulativeSnapshotCost(input: {
  originQty: number;
  originTotalCost: number;
  alreadyReturnedQty: number;
  returnQty: number;
}): number {
  const { originQty, originTotalCost, alreadyReturnedQty, returnQty } = input;
  if (originQty <= 0 || returnQty <= 0) return 0;
  const upTo = (q: number) => Math.round((originTotalCost * Math.min(q, originQty)) / originQty);
  return upTo(alreadyReturnedQty + returnQty) - upTo(alreadyReturnedQty);
}
