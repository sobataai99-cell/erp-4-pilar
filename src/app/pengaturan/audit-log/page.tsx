import { connection } from "next/server";
import { redirect } from "next/navigation";
import { desc } from "drizzle-orm";
import { db, hasDb } from "@/db";
import * as schema from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { Card, CardHeader, PageHeader, TableWrap, Th, Td, Empty, Field, inputCls, NoDbNote } from "@/components/ui";

function fmtDate(d: Date): string {
  return d.toLocaleString("id-ID", { timeZone: "Asia/Jakarta", day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

/** Jejak audit: siapa melakukan apa, kapan. Terbaru dulu. Boleh dibuka semua user yang sudah masuk. */
export default async function AuditLogPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  await connection();
  const user = await getSessionUser();
  if (!user) redirect("/login");
  const { q } = await searchParams;
  const query = (q ?? "").trim().toLowerCase();

  let logs: { id: number; actor: string; action: string; note: string; createdAt: Date }[] = [];
  if (db) {
    try {
      const rows = await db
        .select()
        .from(schema.auditLogs)
        .orderBy(desc(schema.auditLogs.createdAt), desc(schema.auditLogs.id))
        .limit(200);
      logs = rows;
    } catch {
      logs = [];
    }
  }
  if (query) {
    logs = logs.filter(
      (l) => l.action.toLowerCase().includes(query) || l.actor.toLowerCase().includes(query),
    );
  }

  return (
    <div>
      <PageHeader
        title="Audit Log"
        sub="Jejak semua aksi penting di sistem: login, persetujuan, perubahan kata sandi, 2FA, dan transaksi. Terbaru dulu (maks. 200 terakhir)."
      />
      {!hasDb && <NoDbNote />}
      <Card>
        <CardHeader title="Jejak aktivitas" sub={`${logs.length} catatan${query ? ` untuk pencarian “${q}”` : " terbaru"}.`} />
        <form method="get" className="border-b border-slate-100 px-5 py-4">
          <Field label="Cari berdasarkan teks aksi atau nama pelaku">
            <div className="flex gap-2">
              <input name="q" defaultValue={q ?? ""} placeholder="Mis. Login, Approval, Hartono…" className={inputCls} />
              <button type="submit" className="shrink-0 rounded-xl bg-blue-800 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-900">
                Cari
              </button>
            </div>
          </Field>
        </form>
        <TableWrap>
          <table className="w-full min-w-[720px] border-collapse">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/60">
                <Th>Waktu</Th><Th>Pelaku</Th><Th>Aksi</Th><Th>Catatan</Th>
              </tr>
            </thead>
            <tbody>
              {logs.map((l) => (
                <tr key={l.id} className="border-b border-slate-100 last:border-0">
                  <Td className="whitespace-nowrap text-xs">{fmtDate(l.createdAt)}</Td>
                  <Td className="font-semibold text-slate-900">{l.actor}</Td>
                  <Td>{l.action}</Td>
                  <Td className="text-xs">{l.note}</Td>
                </tr>
              ))}
            </tbody>
          </table>
          {logs.length === 0 && <Empty text={query ? "Tidak ada catatan yang cocok dengan pencarian." : "Belum ada catatan audit."} />}
        </TableWrap>
      </Card>
    </div>
  );
}
