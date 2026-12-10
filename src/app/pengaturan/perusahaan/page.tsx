import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { PageHeader } from "@/components/ui";
import PerusahaanClient from "./PerusahaanClient";

/** Pengaturan perusahaan: hanya Owner, Direktur, atau Finance. */
const ALLOWED_ROLES = ["Owner", "Direktur", "Finance", "Finance & Akuntansi"];

export default async function PerusahaanPage() {
  await connection();
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (!ALLOWED_ROLES.includes(user.role)) {
    return (
      <div>
        <PageHeader title="Pengaturan Perusahaan" sub="PKP, ambang approval, faktur pajak, QRIS, dan rekening POS." />
        <div className="rounded-2xl border border-slate-200 bg-white px-5 py-8 text-center text-sm text-slate-500 shadow-[0_1px_3px_rgba(15,23,42,0.08)]">
          Maaf, halaman ini hanya boleh dibuka Owner, Direktur, atau Finance.
          Anda masuk sebagai <strong className="text-slate-700">{user.name} ({user.role})</strong>.
        </div>
      </div>
    );
  }
  const settings = await getSettings();
  return (
    <div>
      <PageHeader
        title="Pengaturan Perusahaan"
        sub="Status PKP, ambang approval, penomoran faktur pajak, gambar QRIS toko, dan nama rekening kas & bank untuk kasir POS."
      />
      <PerusahaanClient settings={settings} />
    </div>
  );
}
