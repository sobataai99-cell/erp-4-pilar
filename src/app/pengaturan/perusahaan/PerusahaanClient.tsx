"use client";

import { useRef, useState } from "react";
import { saveCompanySettingsAction } from "@/app/actions-auth";
import { Card, CardHeader, Field, inputCls, SubmitButton } from "@/components/ui";

/**
 * Formulir pengaturan perusahaan (client).
 * Gambar QRIS dibaca di browser sebagai data URL (base64) lalu disimpan
 * ke pengaturan — file tidak pernah ditulis ke disk server.
 */
export default function PerusahaanClient({ settings }: { settings: Record<string, string> }) {
  const [pkp, setPkp] = useState(settings.pkp === "true");
  const [qrisPreview, setQrisPreview] = useState(settings.qris_image || "");
  const [qrisDataUrl, setQrisDataUrl] = useState("");
  const [removeQris, setRemoveQris] = useState(false);
  const [fileMsg, setFileMsg] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  function onQrisFile(file: File | undefined) {
    setFileMsg("");
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setFileMsg("Pilih file gambar (PNG/JPG).");
      return;
    }
    if (file.size > 1_500_000) {
      setFileMsg("Gambar terlalu besar — maksimal sekitar 1,5 MB. Perkecil dulu gambarnya.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result ?? "");
      setQrisDataUrl(dataUrl);
      setQrisPreview(dataUrl);
      setRemoveQris(false);
    };
    reader.readAsDataURL(file);
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setMsg(null);
    setBusy(true);
    try {
      const fd = new FormData(e.currentTarget);
      fd.set("pkp", pkp ? "true" : "false");
      fd.set("qris_image", qrisDataUrl);
      fd.set("remove_qris", removeQris ? "true" : "false");
      const r = await saveCompanySettingsAction(fd);
      setMsg({ ok: r.ok, text: r.ok ? (r.message ?? "Pengaturan disimpan.") : (r.error ?? "Gagal menyimpan pengaturan.") });
      if (r.ok) setQrisDataUrl("");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-3">
      <div className="grid gap-3 lg:grid-cols-2">
        {/* PKP + ambang approval */}
        <Card>
          <CardHeader title="Pajak & approval" sub="Status PKP menentukan apakah transaksi kena PPn. Ambang di bawah ini menentukan kapan sebuah aksi butuh persetujuan." />
          <div className="grid gap-3 p-3">
            <label className="flex items-start gap-3 rounded-xl border border-slate-200 px-3 py-2.5">
              <input type="checkbox" checked={pkp} onChange={(e) => setPkp(e.target.checked)} className="mt-0.5 h-4 w-4 accent-blue-800" />
              <span>
                <span className="block text-sm font-semibold text-slate-900">Perusahaan PKP (kena PPn)</span>
                <span className="block text-xs leading-relaxed text-slate-500">
                  Bila aktif, penjualan kena PPn 11% dan bisa menerbitkan faktur pajak. Bila nonaktif, tidak ada PPn.
                </span>
              </span>
            </label>
            <Field label="Diskon quotation di atas ini butuh approval (%)" hint="Mis. 10 = diskon di atas 10% harus disetujui dulu.">
              <input name="approval_discount_pct" type="number" min="0" max="100" defaultValue={settings.approval_discount_pct} required className={inputCls} />
            </Field>
            <Field label="PO di atas ini butuh approval level 1 (Rp)" hint="Ambang bawah untuk purchase order besar.">
              <input name="approval_po_amount" type="number" min="0" defaultValue={settings.approval_po_amount} required className={inputCls} />
            </Field>
            <Field label="PO di atas ini butuh approval level 2 (Rp)" hint="PO sebesar ini harus disetujui Direktur/Owner.">
              <input name="approval_po_amount_l2" type="number" min="0" defaultValue={settings.approval_po_amount_l2} required className={inputCls} />
            </Field>
            <Field label="Retur di atas ini butuh approval level 2 (Rp)" hint="Nilai refund retur sebesar ini harus disetujui Direktur/Owner.">
              <input name="approval_retur_amount_l2" type="number" min="0" defaultValue={settings.approval_retur_amount_l2} required className={inputCls} />
            </Field>
            <Field label="Pembalikan transaksi di atas ini butuh approval (Rp)" hint="Void/batal/koreksi sebesar ini menunggu persetujuan Manajer/Direktur sebelum dieksekusi. Di bawahnya langsung jalan.">
              <input name="approval_pembalikan_amount" type="number" min="0" defaultValue={settings.approval_pembalikan_amount ?? "1000000"} required className={inputCls} />
            </Field>
          </div>
        </Card>

        {/* Faktur pajak + rekening POS */}
        <Card>
          <CardHeader title="Faktur pajak & rekening POS" sub="Penomoran faktur pajak dan nama rekening yang dipakai kasir POS." />
          <div className="grid gap-3 p-3">
            <Field label="Awalan nomor faktur pajak" hint="Mis. 010.000 — sesuai seri faktur perusahaan.">
              <input name="tax_invoice_prefix" defaultValue={settings.tax_invoice_prefix} required className={inputCls} />
            </Field>
            <Field label="Tahun faktur pajak (2 digit)" hint="Mis. 26 untuk tahun 2026.">
              <input name="tax_invoice_year" defaultValue={settings.tax_invoice_year} required maxLength={2} className={inputCls} />
            </Field>
            <Field label="Nama rekening kas (POS tunai)">
              <input name="pos_cash_account" defaultValue={settings.pos_cash_account} required className={inputCls} />
            </Field>
            <Field label="Nama rekening bank (POS transfer / QRIS / EDC)">
              <input name="pos_bank_account" defaultValue={settings.pos_bank_account} required className={inputCls} />
            </Field>
          </div>
        </Card>
      </div>

      {/* QRIS */}
      <Card>
        <CardHeader
          title="Gambar QRIS toko"
          sub="Satu gambar QRIS statis toko, diunggah sekali. Kasir menunjukkannya ke pembeli saat bayar QRIS, lalu mengonfirmasi pembayaran secara manual."
        />
        <div className="grid gap-3 p-3 sm:grid-cols-[auto_1fr] sm:items-start">
          <div className="flex flex-col items-center gap-2">
            {qrisPreview && !removeQris ? (
              <img src={qrisPreview} alt="QRIS toko saat ini" className="h-44 w-44 rounded-xl border border-slate-200 object-contain bg-white" />
            ) : (
              <div className="flex h-44 w-44 items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 text-center text-xs text-slate-400">
                Belum ada gambar QRIS
              </div>
            )}
            {qrisPreview && !removeQris && (
              <button
                type="button"
                onClick={() => {
                  setRemoveQris(true);
                  setQrisDataUrl("");
                  if (fileRef.current) fileRef.current.value = "";
                }}
                className="text-xs font-semibold text-rose-700 hover:underline"
              >
                Hapus gambar QRIS
              </button>
            )}
            {removeQris && (
              <button type="button" onClick={() => setRemoveQris(false)} className="text-xs font-semibold text-blue-800 hover:underline">
                Batalkan hapus
              </button>
            )}
          </div>
          <div className="grid gap-2">
            <Field label="Unggah gambar QRIS baru (PNG/JPG, maks. 1,5 MB)">
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                onChange={(e) => onQrisFile(e.target.files?.[0])}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none file:mr-3 file:rounded-lg file:border-0 file:bg-blue-800 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white"
              />
            </Field>
            {fileMsg && (
              <p className="rounded-xl bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700" role="alert">
                {fileMsg}
              </p>
            )}
            <p className="text-xs leading-relaxed text-slate-400">
              Gambar tersimpan di pengaturan (bukan sebagai file di server), jadi langsung tampil di kasir POS begitu disimpan.
              Bila tidak memilih gambar baru, gambar yang lama tetap dipakai.
            </p>
          </div>
        </div>
      </Card>

      {msg && (
        <p className={`rounded-xl px-4 py-3 text-sm font-medium ${msg.ok ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`} role="alert">
          {msg.text}
        </p>
      )}
      <div>
        <SubmitButton label={busy ? "Menyimpan…" : "Simpan pengaturan perusahaan"} />
      </div>
    </form>
  );
}
