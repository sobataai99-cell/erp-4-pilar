import { connection } from "next/server";
import { loadModules, loadRoles, loadPermissions } from "@/lib/data";
import { hasDb } from "@/db";
import { getActiveRole, canManageAccess } from "@/lib/rbac";
import { LEVEL_META, type Level } from "@/lib/catalog";
import { setPermission, toggleModule, addModule } from "@/app/actions";
import { Card, CardHeader, PageHeader, TableWrap, Th, Td, Field, inputCls, SubmitButton, NoDbNote, RowButton } from "@/components/ui";

async function changePermission(formData: FormData) {
  "use server";
  await setPermission(String(formData.get("roleName")), String(formData.get("moduleName")), String(formData.get("level")));
}

async function toggle(formData: FormData) {
  "use server";
  await toggleModule(Number(formData.get("moduleId")), formData.get("enabled") === "true");
}

const LEVEL_ORDER: Level[] = ["none", "lihat", "kelola", "approve", "penuh"];
const levelLabel = (lv: Level) => LEVEL_META.find((x) => x.id === lv)?.label ?? lv;

export default async function HakAksesPage() {
  await connection();
  const [modules, roles, perms, activeRole, canManage] = await Promise.all([
    loadModules(),
    loadRoles(),
    loadPermissions(),
    getActiveRole(),
    canManageAccess(),
  ]);
  const levelOf = (roleName: string, moduleName: string) =>
    perms.find((p) => p.roleName === roleName && p.moduleName === moduleName)?.level ?? "none";

  return (
    <div>
      <PageHeader
        title="Hak Akses"
        sub="Siapa boleh apa. Prinsipnya: setiap orang hanya bisa membuka dan mengubah yang memang pekerjaannya (least-privilege). Hanya Owner dan Direktur yang bisa mengubah halaman ini."
      />
      {!hasDb && <NoDbNote />}
      {!canManage && (
        <div className="mb-5 rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 text-sm text-stone-600">
          Anda masuk sebagai <strong>{activeRole}</strong> — halaman ini hanya bisa dibaca. Ubah role ke Owner atau Direktur di sidebar untuk mengedit hak akses.
        </div>
      )}
      <Card>
        <CardHeader title="Matriks hak akses" sub="Baris = modul, kolom = role. Pilih level lalu tekan ✓ untuk mengubahnya." />
        <TableWrap>
          <table className="w-full min-w-[860px] border-collapse">
            <thead>
              <tr className="border-b border-stone-100 bg-stone-50/60">
                <Th>Modul</Th>
                {roles.map((r) => (
                  <Th key={r.id}>{r.name}</Th>
                ))}
              </tr>
            </thead>
            <tbody>
              {modules.map((m) => (
                <tr key={m.id} className="border-b border-stone-100 last:border-0">
                  <Td className="font-semibold text-stone-900">
                    {m.name}
                    <br />
                    <span className="font-normal text-xs text-stone-500">
                      {m.pillar === "marketing" ? "Marketing" : m.pillar === "produksi" ? "Produksi" : m.pillar === "finansial" ? "Finansial" : "HR"}
                      {m.enabled ? "" : " — nonaktif"}
                    </span>
                  </Td>
                  {roles.map((r) => {
                    const level = levelOf(r.name, m.name);
                    return (
                      <Td key={r.id}>
                        {canManage ? (
                          <form action={changePermission} className="flex gap-1">
                            <input type="hidden" name="roleName" value={r.name} />
                            <input type="hidden" name="moduleName" value={m.name} />
                            <select
                              name="level"
                              defaultValue={level}
                              className="rounded-lg border border-stone-200 bg-white px-2 py-1.5 text-xs font-semibold"
                              aria-label={`Hak akses ${r.name} untuk ${m.name}`}
                            >
                              {LEVEL_ORDER.map((lv) => (
                                <option key={lv} value={lv}>
                                  {levelLabel(lv)}
                                </option>
                              ))}
                            </select>
                            <RowButton label="✓" />
                          </form>
                        ) : (
                          <span className="text-xs font-semibold text-stone-700">{levelLabel(level)}</span>
                        )}
                      </Td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      </Card>

      {canManage && (
        <>
          <Card className="mt-4">
            <CardHeader title="Aktif / nonaktifkan modul" sub="Modul yang dimatikan hilang dari sidebar semua role." />
            <div className="flex flex-wrap gap-2 p-5">
              {modules.map((m) => (
                <form key={m.id} action={toggle}>
                  <input type="hidden" name="moduleId" value={m.id} />
                  <input type="hidden" name="enabled" value={m.enabled ? "false" : "true"} />
                  <button
                    type="submit"
                    className={`rounded-full px-3 py-1.5 text-xs font-semibold ring-1 ring-inset ${
                      m.enabled ? "bg-emerald-50 text-emerald-700 ring-emerald-200" : "bg-stone-100 text-stone-500 ring-stone-200"
                    }`}
                  >
                    {m.enabled ? "✓ " : "✕ "}{m.name}
                  </button>
                </form>
              ))}
            </div>
          </Card>
          <Card className="mt-4">
            <CardHeader title="Tambah modul baru" sub="Modul tambahan muncul di sidebar pilar yang dipilih." />
            <form action={addModule} className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
              <Field label="Pilar">
                <select name="pillar" className={inputCls}>
                  <option value="marketing">Marketing</option>
                  <option value="produksi">Produksi</option>
                  <option value="finansial">Finansial</option>
                  <option value="hr">HR</option>
                </select>
              </Field>
              <Field label="Nama modul"><input name="name" required className={inputCls} placeholder="Mis. Layanan Purna Jual" /></Field>
              <Field label="Deskripsi"><input name="description" className={inputCls} placeholder="Apa yang dikerjakan modul ini" /></Field>
              <div className="sm:col-span-2 lg:col-span-3"><SubmitButton label="Tambah modul" /></div>
            </form>
          </Card>
        </>
      )}
    </div>
  );
}
