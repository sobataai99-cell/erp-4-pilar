"use client";

import { useState } from "react";
import { createUserAction, updateUserAction, resetUserPasswordAction } from "@/app/actions-users";
import { Card, CardHeader, Field, inputCls, SubmitButton, Badge, TableWrap, Th, Td, Empty } from "@/components/ui";
import PasswordInput from "@/components/PasswordInput";
import type { UserRow } from "@/lib/users";

/** Formulir Manajemen Pengguna (client): buat, ubah, reset kata sandi. */
export default function PenggunaClient({
  actor,
  users,
  roleOptions,
}: {
  actor: { id: number; role: string };
  users: UserRow[];
  roleOptions: string[];
}) {
  const [createMsg, setCreateMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [createBusy, setCreateBusy] = useState(false);
  const [editMsg, setEditMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [editBusy, setEditBusy] = useState(false);
  const [resetMsg, setResetMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [resetBusy, setResetBusy] = useState(false);

  // ── Ubah pengguna: pilih akun, lalu isian terisi otomatis ──────────
  const [editId, setEditId] = useState("");
  const editUser = users.find((u) => String(u.id) === editId);
  const [editUsername, setEditUsername] = useState("");
  const [editName, setEditName] = useState("");
  const [editRole, setEditRole] = useState("");
  const [editActive, setEditActive] = useState(true);

  function pickEdit(id: string) {
    setEditId(id);
    setEditMsg(null);
    const u = users.find((x) => String(x.id) === id);
    if (u) {
      setEditUsername(u.username);
      setEditName(u.name);
      setEditRole(u.role);
      setEditActive(u.active);
    }
  }

  async function submitCreate(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setCreateMsg(null);
    setCreateBusy(true);
    try {
      const r = await createUserAction(new FormData(e.currentTarget));
      setCreateMsg({ ok: r.ok, text: r.ok ? (r.message ?? "Pengguna berhasil dibuat.") : (r.error ?? "Gagal membuat pengguna.") });
      if (r.ok) e.currentTarget.reset();
    } finally {
      setCreateBusy(false);
    }
  }

  async function submitEdit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editUser) return;
    setEditMsg(null);
    setEditBusy(true);
    try {
      const fd = new FormData();
      fd.set("userId", String(editUser.id));
      fd.set("username", editUsername);
      fd.set("name", editName);
      fd.set("role", editRole);
      fd.set("active", editActive ? "true" : "false");
      const r = await updateUserAction(fd);
      setEditMsg({ ok: r.ok, text: r.ok ? (r.message ?? "Pengguna berhasil diubah.") : (r.error ?? "Gagal mengubah pengguna.") });
      if (r.ok) {
        setEditId("");
        setEditUsername("");
        setEditName("");
        setEditRole("");
        setEditActive(true);
      }
    } finally {
      setEditBusy(false);
    }
  }

  async function submitReset(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setResetMsg(null);
    setResetBusy(true);
    try {
      const r = await resetUserPasswordAction(new FormData(e.currentTarget));
      setResetMsg({ ok: r.ok, text: r.ok ? (r.message ?? "Kata sandi berhasil direset.") : (r.error ?? "Gagal mereset kata sandi.") });
      if (r.ok) e.currentTarget.reset();
    } finally {
      setResetBusy(false);
    }
  }

  const msgBox = (m: { ok: boolean; text: string } | null) =>
    m ? (
      <p className={`rounded-xl px-3 py-2 text-sm font-medium ${m.ok ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`} role="alert">
        {m.text}
      </p>
    ) : null;

  return (
    <div className="grid gap-3">
      {/* Daftar pengguna */}
      <Card>
        <CardHeader
          title="Daftar pengguna"
          sub={`${users.length} akun${actor.role === "HRD" ? " (akun Owner tidak tampil untuk HRD)" : ""}. Nonaktifkan akun yang sudah tidak bekerja — akun yang nonaktif tidak bisa login.`}
        />
        <TableWrap>
          <table className="w-full min-w-[640px] border-collapse">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/60">
                <Th>Username</Th>
                <Th>Nama</Th>
                <Th>Role</Th>
                <Th>2FA</Th>
                <Th>Status</Th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className="border-b border-slate-100 last:border-0">
                  <Td className="font-mono font-semibold text-slate-900">
                    {u.username}
                    {u.id === actor.id && <span className="ml-2 text-xs font-normal text-slate-400">(Anda)</span>}
                  </Td>
                  <Td>{u.name}</Td>
                  <Td>{u.role}</Td>
                  <Td>{u.totpEnabled ? <Badge tone="emerald">2FA aktif</Badge> : <span className="text-xs text-slate-400">—</span>}</Td>
                  <Td>{u.active ? <Badge tone="emerald">Aktif</Badge> : <Badge tone="rose">Nonaktif</Badge>}</Td>
                </tr>
              ))}
            </tbody>
          </table>
          {users.length === 0 && <Empty text="Belum ada pengguna." />}
        </TableWrap>
      </Card>

      <div className="grid gap-3 lg:grid-cols-2">
        {/* Buat pengguna baru */}
        <Card>
          <CardHeader title="Buat pengguna baru" sub="Pengguna baru mulai dengan 2FA mati. Beri tahu kata sandi awalnya, lalu minta ia menggantinya setelah login pertama (menu Keamanan)." />
          <form onSubmit={submitCreate} className="grid gap-3 p-3">
            <Field label="Nama lengkap">
              <input name="name" required placeholder="Mis. Siti Aminah" autoComplete="name" className={inputCls} />
            </Field>
            <Field label="Username" hint="Minimal 3 karakter, tanpa spasi. Dipakai untuk login.">
              <input name="username" required minLength={3} placeholder="Mis. siti" autoComplete="username" className={inputCls} />
            </Field>
            <Field label="Role">
              <select name="role" required defaultValue={roleOptions[0] ?? ""} className={inputCls}>
                {roleOptions.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Kata sandi awal" hint="Minimal 8 karakter.">
              <PasswordInput name="password" required minLength={8} autoComplete="new-password" className={inputCls} />
            </Field>
            <Field label="Ulangi kata sandi awal">
              <PasswordInput name="confirmPassword" required minLength={8} autoComplete="new-password" className={inputCls} />
            </Field>
            {msgBox(createMsg)}
            <div>
              <SubmitButton label={createBusy ? "Menyimpan…" : "Buat pengguna"} />
            </div>
          </form>
        </Card>

        {/* Ubah pengguna */}
        <Card>
          <CardHeader title="Ubah pengguna" sub="Pilih akun, lalu ubah username, nama, role, atau status aktifnya. Akun sendiri tidak boleh dinonaktifkan dan role-nya tidak boleh diubah." />
          <form onSubmit={submitEdit} className="grid gap-3 p-3">
            <Field label="Pilih akun">
              <select value={editId} onChange={(e) => pickEdit(e.target.value)} required className={inputCls}>
                <option value="">— Pilih pengguna —</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.username} — {u.name} ({u.role})
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Username" hint="Minimal 3 karakter, tanpa spasi. Dipakai untuk login — harus unik.">
              <input name="username" value={editUsername} onChange={(e) => setEditUsername(e.target.value)} required minLength={3} disabled={!editUser} placeholder="Pilih akun dulu" autoComplete="username" className={inputCls} />
            </Field>
            {editUser && editUser.id === actor.id && (
              <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm font-medium text-amber-700" role="alert">
                Ini akun Anda — setelah disimpan, login berikutnya memakai username baru. Kata sandi dan 2FA tidak berubah.
              </p>
            )}
            <Field label="Nama lengkap">
              <input value={editName} onChange={(e) => setEditName(e.target.value)} required disabled={!editUser} placeholder="Pilih akun dulu" className={inputCls} />
            </Field>
            <Field label="Role">
              <select value={editRole} onChange={(e) => setEditRole(e.target.value)} required disabled={!editUser} className={inputCls}>
                {!editUser && <option value="">— Pilih akun dulu —</option>}
                {roleOptions.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
                {editUser && !roleOptions.includes(editUser.role) && <option value={editUser.role}>{editUser.role}</option>}
              </select>
            </Field>
            <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
              <input type="checkbox" checked={editActive} onChange={(e) => setEditActive(e.target.checked)} disabled={!editUser} className="h-4 w-4 accent-blue-800" />
              Akun aktif (bisa login)
            </label>
            {msgBox(editMsg)}
            <div>
              <SubmitButton label={editBusy ? "Menyimpan…" : "Simpan perubahan"} />
            </div>
          </form>
        </Card>
      </div>

      {/* Reset kata sandi */}
      <Card>
        <CardHeader title="Reset kata sandi pengguna lain" sub="Untuk pengguna yang lupa kata sandinya. Kata sandi baru langsung berlaku; beri tahu pengguna yang bersangkutan, lalu minta ia menggantinya lagi lewat menu Keamanan." />
        <form onSubmit={submitReset} className="grid gap-3 p-3 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end">
          <Field label="Pilih akun">
            <select name="userId" required className={inputCls} defaultValue="">
              <option value="">— Pilih pengguna —</option>
              {users
                .filter((u) => u.id !== actor.id)
                .map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.username} — {u.name} ({u.role})
                  </option>
                ))}
            </select>
          </Field>
          <Field label="Kata sandi baru" hint="Minimal 8 karakter.">
            <PasswordInput name="password" required minLength={8} autoComplete="new-password" className={inputCls} />
          </Field>
          <Field label="Ulangi kata sandi baru">
            <PasswordInput name="confirmPassword" required minLength={8} autoComplete="new-password" className={inputCls} />
          </Field>
          <div>
            <SubmitButton label={resetBusy ? "Mereset…" : "Reset kata sandi"} />
          </div>
        </form>
        <div className="px-5 pb-5">{msgBox(resetMsg)}</div>
      </Card>
    </div>
  );
}
