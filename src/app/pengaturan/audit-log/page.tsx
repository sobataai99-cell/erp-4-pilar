import { connection } from "next/server";
import { redirect } from "next/navigation";
import Link from "next/link";
import { desc } from "drizzle-orm";
import { db, hasDb } from "@/db";
import * as schema from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { Card, CardHeader, PageHeader, Stat, TableWrap, Th, Td, Empty, Field, inputCls, NoDbNote } from "@/components/ui";
import { AutoSearchInput, AutoSelect } from "@/components/AutoFilter";

function fmtDate(d: Date): string {
  return d.toLocaleString("id-ID", { timeZone: "Asia/Jakarta", day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

type Log = {
  id: number; actor: string; actorRole: string; menu: string; entity: string;
  action: string; note: string; beforeValue: string; afterValue: string; createdAt: Date;
};

/** Satu log pusat: hanya perubahan data yang dicatat, membuka halaman tidak. */
export default async function AuditLogPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; menu?: string; pengguna?: string; aksi?: string; page?: string }>;
}) {
  await connection();
  const user = await getSessionUser();
  if (!user) redirect("/login");
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().toLowerCase();
  const menuFilter = sp.menu ?? "semua";
  const userFilter = sp.pengguna ?? "semua";
  const actionFilter = (sp.aksi ?? "").trim().toLowerCase();

  let logs: Log[] = [];
  if (db) {
    try {
      const rows = await db.select().from(schema.auditLogs)
        .orderBy(desc(schema.auditLogs.createdAt), desc(schema.auditLogs.id)).limit(2000);
      logs = rows.map((r) => ({
        id: r.id, actor: r.actor, actorRole: r.actorRole ?? "", menu: r.menu ?? "",
        entity: r.entity ?? "", action: r.action, note: r.note,
        beforeValue: r.beforeValue ?? "", afterValue: r.afterValue ?? "", createdAt: r.createdAt,
      }));
    } catch { logs = []; }
  }
  const menus = [...new Set(logs.map((l) => l.menu).filter(Boolean))].sort();
  const users = [...new Set(logs.map((l) => l.actor))].sort();
  const filtered = logs.filter((l) => {
    if (q && !`${l.actor} ${l.action} ${l.note} ${l.entity} ${l.menu}`.toLowerCase().includes(q)) return false;
    if (menuFilter !== "semua" && l.menu !== menuFilter) return false;
    if (userFilter !== "semua" && l.actor !== userFilter) return false;
    if (actionFilter && !l.action.toLowerCase().includes(actionFilter)) return false;
    return true;
  });
  const perPage = 50;
  const totalPages = Math.max(1, Math.ceil(filtered.length / perPage));
  const page = Math.min(Math.max(1, Number(sp.page ?? 1) || 1), totalPages);
  const shown = filtered.slice((page - 1) * perPage, page * perPage);
  const byUser = new Map<string, number>();
  const byMenu = new Map<string, number>();
  for (const l of filtered) {
    byUser.set(l.actor, (byUser.get(l.actor) ?? 0) + 1);
    if (l.menu) byMenu.set(l.menu, (byMenu.get(l.menu) ?? 0) + 1);
  }
  const href = (p: number) => {
    const qs = new URLSearchParams();
    if (sp.q) qs.set("q", sp.q);
    if (menuFilter !== "semua") qs.set("menu", menuFilter);
    if (userFilter !== "semua") qs.set("pengguna", userFilter);
    if (sp.aksi) qs.set("aksi", sp.aksi);
    if (p !== 1) qs.set("page", String(p));
    const s = qs.toString();
    return s ? `/pengaturan/audit-log?${s}` : "/pengaturan/audit-log";
  };

  return (
    <div>
      <PageHeader title="Audit Log" sub="Satu log pusat perubahan data: siapa, peran, kapan, menu, aksi, sebelum → sesudah. Log tidak bisa diedit/dihapus pengguna." />
      {!hasDb && <NoDbNote />}
      <div className="mb-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Catatan cocok" value={String(filtered.length)} sub="50 per halaman" />
        <Stat label="Pengguna aktif" value={String(byUser.size)} />
        <Stat label="Menu tersentuh" value={String(byMenu.size)} />
        <Stat label="Halaman" value={`${page}/${totalPages}`} />
      </div>
      <div className="mb-3 grid gap-3 lg:grid-cols-2">
        <Card>
          <CardHeader title="Rekap per pengguna" />
          <ul className="space-y-1 p-3 text-sm text-slate-600">
            {[...byUser.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([name, count]) => (
              <li key={name} className="flex justify-between"><span>{name}</span><strong>{count}</strong></li>
            ))}
            {byUser.size === 0 && <Empty text="Belum ada catatan." />}
          </ul>
        </Card>
        <Card>
          <CardHeader title="Rekap per menu" />
          <ul className="space-y-1 p-3 text-sm text-slate-600">
            {[...byMenu.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([name, count]) => (
              <li key={name} className="flex justify-between"><span>{name}</span><strong>{count}</strong></li>
            ))}
            {byMenu.size === 0 && <Empty text="Menu belum tercatat pada data lama." />}
          </ul>
        </Card>
      </div>
      <Card>
        <CardHeader title="Jejak aktivitas" sub="Terbaru dulu." />
        <form method="get" className="flex flex-wrap items-end gap-3 border-b border-slate-100 px-3 py-2.5">
          <Field label="Kata kunci"><AutoSearchInput name="q" defaultValue={sp.q ?? ""} className={inputCls} placeholder="Aksi / pelaku / dokumen" /></Field>
          <Field label="Menu">
            <AutoSelect name="menu" defaultValue={menuFilter} className={inputCls}>
              <option value="semua">Semua menu</option>
              {menus.map((m) => <option key={m} value={m}>{m}</option>)}
            </AutoSelect>
          </Field>
          <Field label="Pengguna">
            <AutoSelect name="pengguna" defaultValue={userFilter} className={inputCls}>
              <option value="semua">Semua pengguna</option>
              {users.map((u) => <option key={u} value={u}>{u}</option>)}
            </AutoSelect>
          </Field>
          <Field label="Jenis aksi"><AutoSearchInput name="aksi" defaultValue={sp.aksi ?? ""} className={inputCls} placeholder="Mis. dibuat, diubah, dibayar" /></Field>
        </form>
        <TableWrap>
          <table className="w-full min-w-[900px] border-collapse">
            <thead><tr className="border-b border-slate-100 bg-slate-50/60">
              <Th>Waktu</Th><Th>Siapa + peran</Th><Th>Menu</Th><Th>Aksi</Th><Th>Sebelum → Sesudah</Th>
            </tr></thead>
            <tbody>
              {shown.map((l) => (
                <tr key={l.id} className="border-b border-slate-100 last:border-0">
                  <Td className="whitespace-nowrap text-xs">{fmtDate(l.createdAt)}</Td>
                  <Td className="text-xs"><strong className="text-slate-900">{l.actor}</strong>{l.actorRole ? <span className="block text-slate-500">{l.actorRole}</span> : null}</Td>
                  <Td className="text-xs">{l.menu || "—"}{l.entity ? <span className="block text-slate-400">{l.entity}</span> : null}</Td>
                  <Td className="text-xs"><strong className="text-slate-900">{l.action}</strong>{l.note ? <span className="block text-slate-500">{l.note}</span> : null}</Td>
                  <Td className="max-w-[260px] text-xs">{l.beforeValue || l.afterValue ? <>{l.beforeValue || "—"} → {l.afterValue || "—"}</> : "—"}</Td>
                </tr>
              ))}
            </tbody>
          </table>
          {shown.length === 0 && <Empty text="Tidak ada catatan yang cocok." />}
        </TableWrap>
        {filtered.length > perPage && (
          <div className="flex items-center justify-between border-t border-slate-100 px-3 py-2.5 text-xs">
            <span>Menampilkan {(page - 1) * perPage + 1}–{Math.min(page * perPage, filtered.length)} dari {filtered.length}</span>
            <span className="flex gap-2">
              <Link href={href(page - 1)} className={`rounded-lg px-3 py-1.5 font-semibold ring-1 ring-inset ring-slate-200 ${page <= 1 ? "pointer-events-none text-slate-300" : "bg-white text-slate-700"}`}>Sebelumnya</Link>
              <Link href={href(page + 1)} className={`rounded-lg px-3 py-1.5 font-semibold ring-1 ring-inset ring-slate-200 ${page >= totalPages ? "pointer-events-none text-slate-300" : "bg-white text-slate-700"}`}>Berikutnya</Link>
            </span>
          </div>
        )}
      </Card>
    </div>
  );
}
