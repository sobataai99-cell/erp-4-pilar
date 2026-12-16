"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { rp } from "@/lib/data";
import {
  getPosData,
  openShift,
  closeShift,
  previewPosSale,
  checkVoucher,
  createPosSale,
  type PosSaleInput,
  type SalePreview,
} from "@/app/actions-pos";
import { Card, CardHeader, PageHeader, Stat, Badge, Empty, Field, inputCls } from "@/components/ui";

type PosData = Awaited<ReturnType<typeof getPosData>>;
type CartLine = { productId: string; qty: number };

const PAYMENT_LABEL: Record<string, string> = {
  tunai: "Tunai",
  transfer: "Transfer",
  qris: "QRIS",
  edc: "EDC / Kartu",
};

export default function PosPage() {
  const [data, setData] = useState<PosData | null>(null);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [search, setSearch] = useState("");
  const [customerId, setCustomerId] = useState("");
  const [salesSelection, setSalesSelection] = useState("");
  const salesTouched = useRef(false);
  const [voucherCode, setVoucherCode] = useState("");
  const [appliedVoucher, setAppliedVoucher] = useState("");
  const [voucherMsg, setVoucherMsg] = useState("");
  const [pointsToUse, setPointsToUse] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<"tunai" | "transfer" | "qris" | "edc">("tunai");
  const [cashReceived, setCashReceived] = useState("");
  const [openingCash, setOpeningCash] = useState("");
  const [countedCash, setCountedCash] = useState("");
  const [preview, setPreview] = useState<SalePreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [saleDone, setSaleDone] = useState<{ id: string; total: number; change: number; pointsEarned: number } | null>(null);
  const [closeResult, setCloseResult] = useState<{ expectedCash: number; difference: number } | null>(null);
  const previewTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async () => {
    const d = await getPosData();
    setData(d);
    // Default Sales = kasir login (bila karyawan sales aktif); pilihan
    // manual kasir tidak ditimpa saat data dimuat ulang.
    if (!salesTouched.current && d.defaultSalesSelection) setSalesSelection(d.defaultSalesSelection);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const member = data?.members.find((m) => m.customerId === customerId) ?? null;
  const subtotalGuess = preview && preview.ok ? preview.subtotal : cart.reduce((s, l) => {
    const p = data?.products.find((x) => x.id === l.productId);
    return s + (p ? p.salePrice * l.qty : 0);
  }, 0);

  // Pratinjau total dihitung ulang di server setiap keranjang berubah.
  useEffect(() => {
    if (previewTimer.current) clearTimeout(previewTimer.current);
    if (!data?.shift || cart.length === 0) {
      setPreview(null);
      return;
    }
    previewTimer.current = setTimeout(async () => {
      const input: PosSaleInput = {
        items: cart,
        customerId: customerId || null,
        paymentMethod,
        voucherCode: appliedVoucher || undefined,
        pointsToUse,
      };
      const r = await previewPosSale(input);
      if (!r.ok) {
        setPreview(null);
        if (appliedVoucher) {
          setAppliedVoucher("");
          setVoucherMsg(`Voucher tidak bisa dipakai: ${r.error}`);
        } else {
          setError(r.error);
        }
      } else {
        setPreview(r);
        setError("");
      }
    }, 300);
    return () => {
      if (previewTimer.current) clearTimeout(previewTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cart, customerId, appliedVoucher, pointsToUse, paymentMethod, data?.shift?.id]);

  function addToCart(productId: string) {
    const p = data?.products.find((x) => x.id === productId);
    if (!p) return;
    setCart((prev) => {
      const line = prev.find((l) => l.productId === productId);
      const qty = (line?.qty ?? 0) + 1;
      if (qty > p.stock) {
        setError(`Stok ${p.name} tinggal ${p.stock}`);
        return prev;
      }
      setError("");
      if (line) return prev.map((l) => (l.productId === productId ? { ...l, qty } : l));
      return [...prev, { productId, qty: 1 }];
    });
  }

  function setQty(productId: string, qty: number) {
    const p = data?.products.find((x) => x.id === productId);
    if (!p) return;
    const q = Math.max(0, Math.min(qty, p.stock));
    setCart((prev) => (q === 0 ? prev.filter((l) => l.productId !== productId) : prev.map((l) => (l.productId === productId ? { ...l, qty: q } : l))));
  }

  async function handleOpenShift() {
    setBusy(true);
    setError("");
    const r = await openShift(Number(openingCash) || 0);
    setBusy(false);
    if (!r.ok) setError(r.error ?? "Gagal membuka kasir");
    else {
      setNotice("Kasir dibuka. Selamat berjualan!");
      await load();
    }
  }

  async function handleCheckVoucher() {
    if (!voucherCode.trim()) return;
    setBusy(true);
    const r = await checkVoucher(voucherCode.trim(), subtotalGuess);
    setBusy(false);
    if (!r.ok) {
      setVoucherMsg(r.error);
      setAppliedVoucher("");
    } else {
      setAppliedVoucher(r.code);
      setVoucherMsg(`Voucher ${r.code} dipakai: potongan ${rp(r.discount)}`);
    }
  }

  async function handlePay() {
    if (!data?.shift || cart.length === 0) return;
    if (!salesSelection) {
      setError("Sales wajib dipilih — pilih karyawan sales atau \"Tanpa sales\".");
      return;
    }
    setBusy(true);
    setError("");
    const r = await createPosSale({
      items: cart,
      salesSelection,
      customerId: customerId || null,
      paymentMethod,
      voucherCode: appliedVoucher || undefined,
      pointsToUse,
      cashReceived: paymentMethod === "tunai" ? Number(cashReceived) || 0 : undefined,
      shiftId: data.shift.id,
    });
    setBusy(false);
    if (!r.ok) {
      setError(r.error);
      return;
    }
    setSaleDone({ id: r.posSaleId, total: r.total, change: r.change, pointsEarned: r.pointsEarned });
    setCart([]);
    setAppliedVoucher("");
    setVoucherCode("");
    setVoucherMsg("");
    setPointsToUse(0);
    setCashReceived("");
    setPreview(null);
    await load();
  }

  async function handleCloseShift() {
    if (!data?.shift) return;
    setBusy(true);
    setError("");
    const r = await closeShift(data.shift.id, Number(countedCash) || 0);
    setBusy(false);
    if (!r.ok) {
      setError(r.error ?? "Gagal menutup kasir");
      return;
    }
    setCloseResult({ expectedCash: r.expectedCash ?? 0, difference: r.difference ?? 0 });
    await load();
  }

  if (!data) {
    return (
      <div>
        <PageHeader title="Kasir POS" sub="Kasir toko: cari produk, pilih Sales (default kasir login), member & voucher, bayar, lalu cetak struk." />
        <p className="py-10 text-center text-sm text-slate-400">Memuat kasir…</p>
      </div>
    );
  }

  if (!data.hasDb) {
    return (
      <div>
        <PageHeader title="Kasir POS" sub="Kasir toko: cari produk, pilih Sales (default kasir login), member & voucher, bayar, lalu cetak struk." />
        <div className="mb-5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Mode contoh — database belum terhubung. Kasir butuh database Neon untuk menyimpan shift dan penjualan.
        </div>
      </div>
    );
  }

  const shift = data.shift;
  const filtered = data.products.filter(
    (p) => !search.trim() || p.name.toLowerCase().includes(search.toLowerCase()) || p.barcode.includes(search.trim()),
  );
  const total = preview && preview.ok ? preview.total : 0;
  const cashNum = Number(cashReceived) || 0;
  const change = paymentMethod === "tunai" ? cashNum - total : 0;

  return (
    <div>
      <PageHeader
        title="Kasir POS"
        sub="Kasir toko: cari produk, pilih Sales (default kasir login), member & voucher, bayar, lalu cetak struk."
        action={
          shift ? (
            <Badge tone="emerald">Kasir buka — {shift.cashier}</Badge>
          ) : (
            <Badge tone="amber">Kasir masih tutup</Badge>
          )
        }
      />

      {error && <div className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</div>}
      {notice && <div className="mb-4 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{notice}</div>}

      {!shift ? (
        <Card className="max-w-lg">
          <CardHeader title="Buka kasir" sub="Hitung dulu uang di laci kasir, lalu buka shift hari ini." />
          <div className="grid gap-4 p-5">
            <Field label="Uang awal di laci (Rp)">
              <input type="number" min="0" value={openingCash} onChange={(e) => setOpeningCash(e.target.value)} className={inputCls} placeholder="Mis. 200000" />
            </Field>
            <div>
              <button type="button" onClick={handleOpenShift} disabled={busy} className="rounded-xl bg-blue-800 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-900 disabled:opacity-50">
                {busy ? "Membuka…" : "Buka Kasir"}
              </button>
            </div>
          </div>
        </Card>
      ) : (
        <>
          <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Uang awal laci" value={rp(shift.openingCash)} />
            <Stat label="Tunai hari ini (sistem)" value={rp(data.cashTotal)} />
            <Stat label="Transaksi shift ini" value={String(data.salesCount)} />
            <Stat label="Kasir" value={shift.cashier} />
          </div>

          {saleDone && (
            <div className="mb-4 rounded-2xl border border-emerald-200 bg-emerald-50 px-5 py-4">
              <p className="text-sm font-bold text-emerald-900">Pembayaran berhasil — {saleDone.id} · {rp(saleDone.total)}</p>
              <p className="mt-1 text-sm text-emerald-800">
                {paymentMethod === "tunai" ? `Kembalian ${rp(saleDone.change)}. ` : ""}
                {saleDone.pointsEarned > 0 ? `Member dapat ${saleDone.pointsEarned} poin. ` : ""}
                <Link href={`/marketing/pos/struk/${saleDone.id}`} className="font-semibold underline">
                  Lihat & Cetak Struk →
                </Link>
              </p>
              <button type="button" onClick={() => setSaleDone(null)} className="mt-2 text-xs font-semibold text-emerald-700 underline">
                Tutup pesan ini
              </button>
            </div>
          )}

          <div className="grid gap-4 lg:grid-cols-5">
            {/* Kiri: cari produk + keranjang */}
            <div className="space-y-4 lg:col-span-3">
              <Card>
                <CardHeader title="Cari produk" sub="Ketik nama produk atau tempel/scan barcode." />
                <div className="p-5">
                  <input value={search} onChange={(e) => setSearch(e.target.value)} className={inputCls} placeholder="Cari nama produk atau barcode…" />
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    {filtered.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => addToCart(p.id)}
                        disabled={p.stock <= 0}
                        className="rounded-xl border border-slate-200 px-3 py-2.5 text-left hover:border-blue-300 hover:bg-blue-50/50 disabled:opacity-50"
                      >
                        <span className="block text-sm font-semibold text-slate-900">{p.name}</span>
                        <span className="mt-0.5 block text-xs text-slate-500">
                          {rp(p.salePrice)} · stok {p.stock}
                          {p.barcode ? ` · ${p.barcode}` : ""}
                        </span>
                      </button>
                    ))}
                    {filtered.length === 0 && <Empty text="Produk tidak ditemukan." />}
                  </div>
                </div>
              </Card>

              <Card>
                <CardHeader title="Keranjang" sub={cart.length === 0 ? "Belum ada barang — klik produk di atas." : `${cart.length} jenis barang.`} />
                <div className="p-5">
                  {cart.length === 0 ? (
                    <Empty text="Keranjang masih kosong." />
                  ) : (
                    <ul className="space-y-3">
                      {cart.map((l) => {
                        const p = data.products.find((x) => x.id === l.productId)!;
                        const line = preview?.ok ? preview.lines.find((x) => x.productId === l.productId) : null;
                        return (
                          <li key={l.productId} className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-100 px-3 py-2.5">
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-semibold text-slate-900">{p.name}</p>
                              <p className="text-xs text-slate-500">
                                {rp(line?.unitPrice ?? p.salePrice)}
                                {line && line.source !== "harga_jual" ? ` (${line.source === "harga_member" ? "harga member" : "harga quantity"})` : ""}
                                {" × "}
                                {l.qty} = {rp((line?.unitPrice ?? p.salePrice) * l.qty)}
                              </p>
                            </div>
                            <div className="flex items-center gap-1">
                              <button type="button" onClick={() => setQty(l.productId, l.qty - 1)} className="rounded-lg bg-slate-100 px-2.5 py-1 text-sm font-bold text-slate-700">−</button>
                              <input
                                type="number"
                                min="0"
                                max={p.stock}
                                value={l.qty}
                                onChange={(e) => setQty(l.productId, Number(e.target.value) || 0)}
                                className="w-14 rounded-lg border border-slate-200 px-2 py-1 text-center text-sm"
                              />
                              <button type="button" onClick={() => setQty(l.productId, l.qty + 1)} className="rounded-lg bg-slate-100 px-2.5 py-1 text-sm font-bold text-slate-700">+</button>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </Card>
            </div>

            {/* Kanan: member, voucher, bayar */}
            <div className="space-y-4 lg:col-span-2">
              <Card>
                <CardHeader title="Sales, pelanggan & member" sub="Sales wajib dipilih; harga member & poin dihitung otomatis." />
                <div className="grid gap-4 p-5">
                  <Field label="Sales *" hint="Default kasir yang login bila ia karyawan sales. Pilih “Tanpa sales” hanya bila memang tidak ada sales-nya.">
                    <select
                      value={salesSelection}
                      required
                      aria-label="Sales penanggung jawab"
                      onChange={(e) => { salesTouched.current = true; setSalesSelection(e.target.value); }}
                      className={inputCls}
                    >
                      <option value="">— pilih sales (wajib) —</option>
                      {data.salesOptions.map((o) => (
                        <option key={o.id} value={o.id}>{o.name} ({o.id})</option>
                      ))}
                      <option value="__tanpa_sales__">Tanpa sales</option>
                    </select>
                  </Field>
                  <Field label="Pelanggan (opsional)">
                    <select value={customerId} onChange={(e) => { setCustomerId(e.target.value); setPointsToUse(0); }} className={inputCls}>
                      <option value="">— Pelanggan umum (tanpa member) —</option>
                      {data.customers.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                          {data.members.some((m) => m.customerId === c.id) ? " ★ member" : ""}
                        </option>
                      ))}
                    </select>
                  </Field>
                  {member && (
                    <div className="rounded-xl bg-blue-50 px-3 py-2.5 text-sm">
                      <p className="font-semibold text-blue-900">Member {member.tier}</p>
                      <p className="text-blue-800">Saldo poin: {member.pointsBalance.toLocaleString("id-ID")} poin (= {rp(member.pointsBalance * 100)})</p>
                      <p className="text-blue-800">Total belanja: {rp(member.totalSpent)}</p>
                    </div>
                  )}
                  <Field label="Kode voucher">
                    <div className="flex gap-2">
                      <input value={voucherCode} onChange={(e) => setVoucherCode(e.target.value)} className={inputCls} placeholder="Mis. LEBARAN10" />
                      <button type="button" onClick={handleCheckVoucher} disabled={busy || !voucherCode.trim()} className="shrink-0 rounded-xl bg-slate-800 px-3 py-2 text-sm font-semibold text-white hover:bg-slate-900 disabled:opacity-50">
                        Cek
                      </button>
                    </div>
                  </Field>
                  {voucherMsg && <p className="text-xs text-slate-500">{voucherMsg}</p>}
                  {appliedVoucher && (
                    <button type="button" onClick={() => { setAppliedVoucher(""); setVoucherCode(""); setVoucherMsg(""); }} className="text-left text-xs font-semibold text-rose-600 underline">
                      Batalkan voucher {appliedVoucher}
                    </button>
                  )}
                  {member && member.pointsBalance > 0 && (
                    <Field label={`Pakai poin (maks ${member.pointsBalance.toLocaleString("id-ID")} poin)`} hint="1 poin = Rp100. Potongan poin + voucher tidak boleh melebihi subtotal.">
                      <input
                        type="number"
                        min="0"
                        max={member.pointsBalance}
                        value={pointsToUse}
                        onChange={(e) => setPointsToUse(Math.max(0, Math.min(Number(e.target.value) || 0, member.pointsBalance)))}
                        className={inputCls}
                      />
                    </Field>
                  )}
                </div>
              </Card>

              <Card>
                <CardHeader title="Pembayaran" />
                <div className="grid gap-4 p-5">
                  <div className="space-y-1.5 rounded-xl bg-slate-50 px-4 py-3 text-sm">
                    <p className="flex justify-between"><span className="text-slate-500">Subtotal</span><span>{preview?.ok ? rp(preview.subtotal) : "—"}</span></p>
                    {preview?.ok && preview.discount > 0 && (
                      <p className="flex justify-between text-emerald-700">
                        <span>Diskon{preview.voucherName ? ` (${preview.voucherName})` : ""}{preview.pointsUsed > 0 ? ` + ${preview.pointsUsed} poin` : ""}</span>
                        <span>−{rp(preview.discount)}</span>
                      </p>
                    )}
                    <p className="flex justify-between"><span className="text-slate-500">PPn 11%</span><span>{preview?.ok ? rp(preview.ppn) : "—"}</span></p>
                    <p className="flex justify-between border-t border-slate-200 pt-1.5 text-base font-bold text-slate-900">
                      <span>Total</span><span>{preview?.ok ? rp(preview.total) : "—"}</span>
                    </p>
                  </div>

                  <Field label="Cara bayar">
                    <div className="grid grid-cols-4 gap-2">
                      {(["tunai", "transfer", "qris", "edc"] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setPaymentMethod(m)}
                          className={`rounded-xl px-2 py-2 text-xs font-semibold ring-1 ring-inset ${paymentMethod === m ? "bg-blue-800 text-white ring-blue-800" : "bg-white text-slate-700 ring-slate-200 hover:bg-slate-50"}`}
                        >
                          {PAYMENT_LABEL[m]}
                        </button>
                      ))}
                    </div>
                  </Field>

                  {paymentMethod === "tunai" && (
                    <>
                      <Field label="Uang diterima (Rp)">
                        <input type="number" min="0" value={cashReceived} onChange={(e) => setCashReceived(e.target.value)} className={inputCls} placeholder="Mis. 1000000" />
                      </Field>
                      <p className="text-sm">Kembalian: <span className="font-bold text-slate-900">{change >= 0 ? rp(change) : "Uang kurang " + rp(-change)}</span></p>
                    </>
                  )}

                  {paymentMethod === "transfer" && (
                    <p className="rounded-xl bg-slate-50 px-3 py-2.5 text-sm text-slate-600">Transfer ke Bank BCA toko. Pastikan uang sudah masuk sebelum menekan Bayar.</p>
                  )}

                  {paymentMethod === "qris" && (
                    <div className="rounded-xl bg-slate-50 px-3 py-2.5 text-center">
                      {data.qrisImage ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={data.qrisImage} alt="Kode QRIS toko" className="mx-auto max-w-[220px] rounded-lg bg-white" />
                      ) : (
                        <p className="text-sm text-slate-500">Gambar QRIS toko belum diunggah di Pengaturan. Minta admin mengunggahnya dulu.</p>
                      )}
                      <p className="mt-2 text-sm font-bold text-slate-900">Bayar {preview?.ok ? rp(preview.total) : "—"} via QRIS</p>
                      <p className="text-xs text-slate-500">Pelanggan scan kode di atas, lalu tekan Konfirmasi Bayar.</p>
                    </div>
                  )}

                  {paymentMethod === "edc" && (
                    <p className="rounded-xl bg-slate-50 px-3 py-2.5 text-sm text-slate-600">Gesek / tempel kartu di mesin EDC. Pastikan transaksi berhasil sebelum menekan Bayar.</p>
                  )}

                  <button
                    type="button"
                    onClick={handlePay}
                    disabled={busy || cart.length === 0 || !preview?.ok || (paymentMethod === "tunai" && cashNum < total)}
                    className="rounded-xl bg-blue-800 px-4 py-3 text-sm font-bold text-white hover:bg-blue-900 disabled:opacity-50"
                  >
                    {busy ? "Memproses…" : paymentMethod === "qris" ? "Konfirmasi Bayar" : `Bayar ${preview?.ok ? rp(preview.total) : ""}`}
                  </button>
                </div>
              </Card>

              <Card>
                <CardHeader title="Tutup kasir" sub="Hitung uang tunai di laci, lalu tutup shift." />
                <div className="grid gap-4 p-5">
                  <p className="text-sm text-slate-600">
                    Uang tunai menurut sistem: <span className="font-bold text-slate-900">{rp(shift.openingCash + data.cashTotal)}</span>
                    <span className="block text-xs text-slate-400">(uang awal {rp(shift.openingCash)} + tunai hari ini {rp(data.cashTotal)})</span>
                  </p>
                  <Field label="Uang tunai dihitung (Rp)">
                    <input type="number" min="0" value={countedCash} onChange={(e) => setCountedCash(e.target.value)} className={inputCls} placeholder="Hasil hitung laci" />
                  </Field>
                  <button type="button" onClick={handleCloseShift} disabled={busy} className="rounded-xl bg-slate-800 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-900 disabled:opacity-50">
                    {busy ? "Menutup…" : "Tutup Kasir"}
                  </button>
                  {closeResult && (
                    <p className={`text-sm font-semibold ${closeResult.difference === 0 ? "text-emerald-700" : "text-amber-700"}`}>
                      {closeResult.difference === 0
                        ? "Pas — tidak ada selisih."
                        : `Selisih ${rp(closeResult.difference)} (${closeResult.difference > 0 ? "lebih" : "kurang"} dari sistem ${rp(closeResult.expectedCash)}).`}
                    </p>
                  )}
                </div>
              </Card>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
