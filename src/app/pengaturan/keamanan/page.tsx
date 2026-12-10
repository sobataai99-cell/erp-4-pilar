import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import KeamananClient from "./KeamananClient";

/** Keamanan akun sendiri: ganti kata sandi + aktifkan/matikan 2FA. Boleh dibuka semua user yang sudah masuk. */
export default async function KeamananPage() {
  await connection();
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return (
    <div>
      <PageHeader
        title="Keamanan"
        sub="Kata sandi dan autentikator dua langkah (2FA) untuk akun Anda sendiri. Kode 2FA diambil dari aplikasi authenticator di HP (mis. Google Authenticator)."
      />
      <KeamananClient
        user={{ name: user.name, username: user.username, role: user.role, totpEnabled: user.totpEnabled }}
      />
    </div>
  );
}
