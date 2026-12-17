import { connection } from "next/server";
import { loadActivityTypes } from "@/lib/data";
import { hasDb } from "@/db";
import { canManage } from "@/lib/rbac";
import { CHANNELS } from "@/lib/catalog";
import { saveActivityType } from "@/app/actions-live";
import { Card, CardHeader, PageHeader, Empty, Field, inputCls, SubmitButton, NoDbNote, RowButton, Badge } from "@/components/ui";

/**
 * Master Jenis Aktivitas per Channel — pindah ke Pengaturan paling bawah
 * (revisi Amir 2026-12-17 malam), bukan lagi di halaman Campaign.
 */
export default async function MasterAktivitasPage() {
  await connection();
  const [activityTypes, canEdit] = await Promise.all([
    loadActivityTypes(),
    canManage("Campaign & Promosi"),
  ]);
  const active = activityTypes.filter((t) => t.active);
  return (
    <div>
      <PageHeader title="Master Aktivitas" sub="Jenis aktivitas per channel. Dipakai dropdown Jenis Aktivitas di Input Aktivitas Marketing." />
      {!hasDb && <NoDbNote />}
      <Card>
        <CardHeader title="Master Jenis Aktivitas per Channel" sub="Bisa ditambah, diganti nama, dan dinonaktifkan." />
        <div className="max-h-[32rem] overflow-auto p-3">
          <ul className="space-y-1.5 text-sm">
            {active.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center gap-2">
                <span className="w-32 shrink-0"><Badge tone="sky">{t.channel}</Badge></span>
                {canEdit ? (
                  <form action={saveActivityType} className="flex flex-1 flex-wrap items-center gap-2">
                    <input type="hidden" name="id" value={t.id} />
                    <input type="hidden" name="channel" value={t.channel} />
                    <input name="name" defaultValue={t.name} className={`${inputCls} flex-1`} aria-label={`Jenis aktivitas ${t.channel}`} />
                    <RowButton label="Simpan" />
                    <button name="action" value="hapus" className="rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-700">Nonaktifkan</button>
                  </form>
                ) : <span>{t.name}</span>}
              </li>
            ))}
          </ul>
          {active.length === 0 && <Empty text="Master jenis aktivitas kosong." />}
        </div>
        {canEdit && (
          <form action={saveActivityType} className="grid gap-2.5 border-t border-slate-200 p-3 sm:grid-cols-3">
            <Field label="Channel *">
              <select name="channel" required defaultValue="" className={inputCls}>
                <option value="" disabled hidden>Pilih channel…</option>
                {CHANNELS.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </Field>
            <Field label="Jenis aktivitas baru *"><input name="name" required className={inputCls} placeholder="Mis. Live TikTok" /></Field>
            <div className="flex items-end"><SubmitButton label="Tambah jenis" /></div>
          </form>
        )}
      </Card>
    </div>
  );
}
