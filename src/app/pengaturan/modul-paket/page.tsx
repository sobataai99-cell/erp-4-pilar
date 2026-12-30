import { connection } from "next/server";
import { redirect } from "next/navigation";
import { loadModuleActivations } from "@/lib/data";
import { hasDb } from "@/db";
import { getSessionUser } from "@/lib/auth";
import { HANDBOOK_MODULES, MODULE_PACKAGES } from "@/lib/handbook";
import { saveModulePackage } from "@/app/actions-live";
import { getSetting } from "@/lib/settings";
import { Card, CardHeader, PageHeader, Stat, Field, inputCls, SubmitButton, NoDbNote } from "@/components/ui";

export default async function ModulPaketPage() {
  await connection();
  const user = await getSessionUser();
  if (!user) redirect("/login");
  const canEdit = user.role === "Owner" || user.role === "Direktur";
  const activations = await loadModuleActivations();
  const savedPackage = (await getSetting("module_package")) || "custom";
  const activeOf = (key: string) => activations.length === 0 || activations.find((a) => a.moduleKey === key)?.active !== false;
  return (
    <div>
      <PageHeader title="Modul & Paket" sub="Aktivasi selektif 14 modul Handbook. Ketergantungan antar modul dijaga otomatis; menu samping mengikuti modul aktif." />
      {!hasDb && <NoDbNote />}
      <div className="mb-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Modul aktif" value={`${HANDBOOK_MODULES.filter((m) => activeOf(m.key)).length}/14`} />
        {MODULE_PACKAGES.filter((p) => p.id !== "custom").map((p) => (
          <Stat key={p.id} label={`Paket ${p.name}`} value={String(HANDBOOK_MODULES.filter((m) => p.id === "lite" ? m.lite : p.id === "operasional" ? m.operasional : true).length)} sub="modul" />
        ))}
      </div>
      <Card>
        <CardHeader title="Pilih paket atau atur custom" sub="Modul lengkap vs lite bisa dijual beda harga per customer." />
        <form action={saveModulePackage} className="p-3">
          <div className="mb-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {MODULE_PACKAGES.map((p) => (
              <label key={p.id} className="rounded-xl border border-slate-200 p-4">
                <span className="flex items-center gap-2 font-bold text-slate-900">
                  <input type="radio" name="package" value={p.id} defaultChecked={p.id === savedPackage} className="h-4 w-4" /> {p.name}
                </span>
                <span className="mt-1 block text-xs text-slate-500">{p.description}</span>
              </label>
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {HANDBOOK_MODULES.map((m) => (
              <label key={m.key} className="rounded-xl border border-slate-200 p-4">
                <span className="flex items-start gap-2 font-bold text-slate-900">
                  <input type="checkbox" name={`mod_${m.key}`} value="1" defaultChecked={activeOf(m.key)} disabled={!canEdit || m.key === "pengaturan"} className="mt-1 h-4 w-4" />
                  {m.name}
                </span>
                <span className="mt-1 block text-xs text-slate-500">
                  Menu: {m.menu}{m.dependsOn.length ? ` · butuh: ${m.dependsOn.map((d) => HANDBOOK_MODULES.find((x) => x.key === d)?.name ?? d).join(", ")}` : ""}
                  {m.lite ? " · termasuk Lite" : m.operasional ? " · termasuk Operasional" : " · modul opsional/lengkap"}
                </span>
              </label>
            ))}
          </div>
          {canEdit ? (
            <div className="mt-3"><SubmitButton label="Simpan paket modul" /></div>
          ) : (
            <p className="mt-3 text-sm text-slate-500">Hanya Owner/Direktur yang bisa mengubah paket modul.</p>
          )}
          <Field label="Catatan"><input className={inputCls} placeholder="Pilih Custom untuk memakai centang di atas" readOnly /></Field>
        </form>
      </Card>
    </div>
  );
}
