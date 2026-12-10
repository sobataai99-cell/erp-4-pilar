import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { canOpenUserManagement, listVisibleUsers, roleOptionsFor } from "@/lib/users";
import { PageHeader } from "@/components/ui";
import PenggunaClient from "./PenggunaClient";

/**
 * Manajemen Pengguna (Pengaturan → Pengguna).
 * - Owner: melihat SEMUA pengguna, boleh buat/ubah/reset/nonaktifkan siapa pun.
 * - HRD: boleh membuka halaman ini, tapi akun Owner tidak muncul sama sekali.
 * - Role lain: ditolak (pesan, mengikuti pola halaman Pengaturan lain).
 * Penegakan akses yang sebenarnya ada di src/lib/users.ts (server).
 */
export default async function PenggunaPage() {
  await connection();
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (!canOpenUserManagement(user.role)) {
    return (
      <div>
        <PageHeader title="Pengguna" sub="Akun login: siapa boleh masuk, dengan role apa." />
        <div className="rounded-2xl border border-slate-200 bg-white px-5 py-8 text-center text-sm text-slate-500 shadow-[0_1px_3px_rgba(15,23,42,0.08)]">
          Maaf, halaman ini hanya boleh dibuka Owner atau HRD. Anda masuk sebagai{" "}
          <strong className="text-slate-700">
            {user.name} ({user.role})
          </strong>
          .
        </div>
      </div>
    );
  }
  const actor = { id: user.id, name: user.name, username: user.username, role: user.role };
  const users = await listVisibleUsers(actor);
  return (
    <div>
      <PageHeader
        title="Pengguna"
        sub={
          user.role === "Owner"
            ? "Buat akun login untuk tim, atur role-nya, reset kata sandi, atau nonaktifkan akun yang sudah tidak bekerja. Semua perubahan tercatat di Audit Log."
            : "Buat akun login untuk tim dan atur role-nya. Akun Owner tidak tampil di sini dan tidak bisa diubah oleh HRD. Semua perubahan tercatat di Audit Log."
        }
      />
      <PenggunaClient
        actor={{ id: user.id, role: user.role }}
        users={users}
        roleOptions={roleOptionsFor(user.role)}
      />
    </div>
  );
}
