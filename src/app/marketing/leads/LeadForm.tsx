"use client";

import { useMemo, useRef, useState, type FormEvent } from "react";
import { Field, inputCls, SubmitButton } from "@/components/ui";
import { MasterSearch, type MasterOption } from "@/components/MasterSearch";
import { SalesSelect, type SalesOption } from "@/components/SalesSelect";

export type LeadFormCustomer = { id: string; name: string; phone: string; contactHandle: string };
export type LeadFormActivity = {
  id: string;
  name: string;
  campaignId: string;
  campaignName: string;
  channel: string;
  channels?: { channel: string; types: string[] }[];
};

function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("62")) return `0${digits.slice(2)}`;
  return digits;
}
function nameTokens(name: string): string[] {
  return name.toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((t) => t.length > 2);
}
function namesSimilar(a: string, b: string): boolean {
  const ta = nameTokens(a);
  const tb = new Set(nameTokens(b));
  return ta.some((t) => tb.has(t));
}

/**
 * Form lead sederhana (revisi Amir 2026-12-18): wajib Nama, nomor WA
 * atau username salah satu, Channel Asal, dan asal-usul lead satu
 * dropdown — aktivitas Marketing yang lagi live (campaign terbaca
 * dari aktivitasnya) atau Bukan aktivitas Marketing (datang
 * sendiri/referral). Status identitas terbaca otomatis dari kontak:
 * cocok master customer = Lead Eksisting menempel ID; tidak cocok =
 * Lead New; kontak terdaftar nama beda = Lead New penanda kontak
 * bersama; nama mirip kontak tidak cocok = Perlu Verifikasi.
 */
export function LeadForm({
  action,
  sources,
  customers,
  activities,
  salesOptions,
  defaultSales,
  productOptions,
  referrerOptions,
}: {
  action: (formData: FormData) => Promise<boolean>;
  sources: readonly string[];
  customers: LeadFormCustomer[];
  activities: LeadFormActivity[];
  salesOptions: SalesOption[];
  defaultSales: string;
  productOptions: MasterOption[];
  referrerOptions: MasterOption[];
}) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [handle, setHandle] = useState("");
  const [source, setSource] = useState("");
  const [origin, setOrigin] = useState("");
  const [subType, setSubType] = useState("");
  const [resetKey, setResetKey] = useState(0);
  const submitting = useRef(false);

  // Reset penuh sesudah simpan berhasil (bug Amir 2026-12-18): semua
  // isian/tombol kembali kosong/awal; gagal validasi isian dipertahankan.
  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitting.current) return;
    submitting.current = true;
    try {
      const form = e.currentTarget;
      const ok = await action(new FormData(form));
      if (ok) {
        form.reset();
        setName("");
        setPhone("");
        setHandle("");
        setSource("");
        setOrigin("");
        setSubType("");
        setResetKey((k) => k + 1);
      }
    } finally {
      submitting.current = false;
    }
  }

  const identity = useMemo(() => {
    const phoneNorm = normalizePhone(phone);
    const handleNorm = handle.replace(/^@+/, "").trim().toLowerCase();
    if (!phoneNorm && !handleNorm) return { kind: "belum" as const, text: "Isi nomor WA atau username — sistem mencocokkannya ke master customer untuk menentukan Lead New atau Lead Eksisting." };
    const byContact = customers.find(
      (c) =>
        (phoneNorm && c.phone && normalizePhone(c.phone) === phoneNorm) ||
        (handleNorm && c.contactHandle && c.contactHandle.replace(/^@+/, "").toLowerCase() === handleNorm),
    );
    if (byContact && (!name.trim() || namesSimilar(name, byContact.name))) {
      return { kind: "eksisting" as const, customer: byContact, text: `Lead Eksisting — kontak cocok dengan customer lama ${byContact.name} (${byContact.id}), menempel ID-nya.` };
    }
    if (byContact) {
      return { kind: "new-bersama" as const, customer: byContact, text: `Lead New — kontak terdaftar atas nama ${byContact.name} (${byContact.id}) tetapi namanya beda, jadi orang baru berpenanda kontak bersama.` };
    }
    const byName = name.trim() ? customers.find((c) => namesSimilar(name, c.name)) : undefined;
    if (byName) {
      return { kind: "verifikasi" as const, customer: byName, text: `Perlu Verifikasi — nama mirip customer lama ${byName.name} (${byName.id}) tetapi kontaknya tidak cocok; belum dihitung target/KPI sebelum diverifikasi.` };
    }
    return { kind: "new" as const, text: "Lead New — kontak belum ada di master customer." };
  }, [name, phone, handle, customers]);

  const chosenActivity = activities.find((a) => a.id === origin);
  const subTypeOptions = useMemo(() => {
    if (!chosenActivity?.channels?.length) return [];
    const filtered = source
      ? chosenActivity.channels.filter((c) => c.channel === source)
      : chosenActivity.channels;
    return [...new Set(filtered.flatMap((c) => c.types))];
  }, [chosenActivity, source]);

  return (
    <form onSubmit={onSubmit} className="grid gap-2.5 p-3 sm:grid-cols-2 lg:grid-cols-3">
      <Field label="Nama *">
        <input name="name" required value={name} onChange={(e) => setName(e.target.value)} className={inputCls} placeholder="Nama calon pelanggan" />
      </Field>
      <Field label="No. WA / Telepon">
        <input name="phone" value={phone} onChange={(e) => setPhone(e.target.value)} className={inputCls} placeholder="08xxxxxxxxxx" />
      </Field>
      <Field label="Nama akun / username" hint="Nomor WA atau username wajib salah satu.">
        <input name="contactHandle" value={handle} onChange={(e) => setHandle(e.target.value)} className={inputCls} placeholder="Mis. @toko.kita atau nama akun Shopee" />
      </Field>
      <Field label="Channel Asal *">
        <select name="source" required value={source} onChange={(e) => { setSource(e.target.value); setSubType(""); }} className={inputCls}>
          <option value="" disabled hidden>Pilih channel asal…</option>
          {sources.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </Field>
      <Field label="Asal-usul lead *">
        <select name="origin" required value={origin} onChange={(e) => { setOrigin(e.target.value); setSubType(""); }} className={inputCls}>
          <option value="" disabled hidden>Pilih asal-usul lead…</option>
          {activities.map((a) => (
            <option key={a.id} value={a.id}>{a.name} · {a.channel}{a.campaignName ? ` · Campaign: ${a.campaignName}` : ""}</option>
          ))}
          <option value="__bukan__">Bukan aktivitas Marketing — datang sendiri/referral</option>
        </select>
      </Field>
      {activities.length === 0 && (
        <p className="self-end text-xs text-amber-800">
          Belum ada aktivitas Marketing yang lagi live.{" "}
          <a href="/marketing/campaigns?tab=aktivitas&input=1" className="font-bold text-blue-800 underline">Input Aktivitas Marketing</a>{" "}
          dulu, atau pilih Bukan aktivitas Marketing bila memang datang sendiri/referral.
        </p>
      )}
      {chosenActivity && (
        <>
          {subTypeOptions.length > 0 && (
            <Field label="Sub-Kegiatan" hint="Opsional — agar report per Reels / Stories / Status WA terpecah akurat.">
              <select name="activitySubType" value={subType} onChange={(e) => setSubType(e.target.value)} className={inputCls}>
                <option value="">Semua / Umum ({source || "semua channel"})</option>
                {subTypeOptions.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </Field>
          )}
          <p className="self-end text-xs text-slate-600">
            Campaign terbaca dari aktivitas: <strong>{chosenActivity.campaignName || "Tanpa campaign (aktivitas berdiri sendiri)"}</strong>
          </p>
        </>
      )}
      <div
        className={`rounded-xl border border-dashed px-3 py-2 text-xs sm:col-span-2 lg:col-span-3 ${
          identity.kind === "eksisting"
            ? "border-emerald-600 bg-emerald-50 text-emerald-900"
            : identity.kind === "verifikasi"
              ? "border-amber-500 bg-amber-50 text-amber-900"
              : "border-blue-400 bg-blue-50 text-blue-900"
        }`}
        aria-live="polite"
      >
        <strong>Status identitas terbaca otomatis.</strong> {identity.text}
      </div>
      <Field label="Sales penerima *">
        <SalesSelect options={salesOptions} defaultValue={defaultSales} className={inputCls} />
      </Field>
      {identity.kind !== "eksisting" && (
        <Field label="Ada referral? Direferensikan oleh" hint="Ketik sebagian nama/ID untuk mencari. Boleh kosong.">
          <MasterSearch key={`ref-${resetKey}`} name="referredByCustomerId" placeholder="Ketik nama / ID customer…" options={referrerOptions} className={inputCls} />
        </Field>
      )}
      <Field label="Produk yang diminati" hint="Ketik sebagian nama atau SKU produk.">
        <MasterSearch key={`prod-${resetKey}`} name="productId" placeholder="Ketik nama / SKU produk…" options={productOptions} className={inputCls} />
      </Field>
      <Field label="Email"><input name="email" type="email" className={inputCls} placeholder="email@contoh.id" /></Field>
      <Field label="Alamat"><input name="address" className={inputCls} placeholder="Jl. Contoh No. 1, Kota" /></Field>
      <Field label="Perkiraan nilai (Rp)"><input name="value" type="number" min="0" className={inputCls} placeholder="0" /></Field>
      <Field label="Catatan kebutuhan"><input name="notes" className={inputCls} placeholder="Mis. tanya harga meja, butuh 20 unit" /></Field>
      <div className="sm:col-span-2 lg:col-span-3"><SubmitButton label="Simpan lead" /></div>
    </form>
  );
}
