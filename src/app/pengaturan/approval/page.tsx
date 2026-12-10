import { connection } from "next/server";
import { redirect } from "next/navigation";
import Link from "next/link";
import { getSessionUser } from "@/lib/auth";
import { listApprovals, canApproveLevel } from "@/lib/approvals";
import { decideApprovalAction } from "@/app/actions-auth";
import { Card, CardHeader, PageHeader, TableWrap, Th, Td, StatusBadge, Money, Empty, RowButton, Badge } from "@/components/ui";

/** Hanya Owner, Direktur, dan Manajer yang boleh membuka halaman Approval. */
const ALLOWED_ROLES = ["Owner", "Direktur", "Manajer"];

const TYPE_LABELS: Record<string, string> = {
  diskon_quotation: "Diskon quotation",
  po_besar: "PO besar",
  jual_dibawah_hpp: "Jual di bawah HPP",
  retur: "Retur",
  penyesuaian_stok: "Penyesuaian stok",
};

const FILTERS = [
  { id: "", label: "Semua" },
  { id: "menunggu", label: "Menunggu" },
  { id: "disetujui", label: "Disetujui" },
  { id: "ditolak", label: "Ditolak" },
] as const;

async function decide(formData: FormData) {
  "use server";
  await decideApprovalAction(formData);
}

function fmtDate(d: Date): string {
  return d.toLocaleString("id-ID", { timeZone: "Asia/Jakarta", day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

export default async function ApprovalPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  await connection();
  const user = await getSessionUser();
  if (!user) redirect("/login");
  const { status } = await searchParams;
  const filter = FILTERS.some((f) => f.id === status) ? (status as string) : "";
  if (!ALLOWED_ROLES.includes(user.role)) {
    return (
      <div>
        <PageHeader title="Approval" sub="Permintaan persetujuan yang menunggu keputusan." />
        <div className="rounded-2xl border border-slate-200 bg-white px-5 py-8 text-center text-sm text-slate-500 shadow-[0_1px_3px_rgba(15,23,42,0.08)]">
          Maaf, halaman ini hanya boleh dibuka Owner, Direktur, atau Manajer.
          Anda masuk sebagai <strong className="text-slate-700">{user.name} ({user.role})</strong>.
        </div>
      </div>
    );
  }
  const approvals = await listApprovals(filter || undefined);
  const waiting = await listApprovals("menunggu");

  return (
    <div>
      <PageHeader
        title="Approval"
        sub="Permintaan persetujuan: diskon besar, PO besar, jual di bawah HPP, retur, dan penyesuaian stok. Level 1 disetujui Manajer, level 2 disetujui Direktur/Owner."
      />
      <div className="mb-4 flex flex-wrap gap-2" role="tablist" aria-label="Filter status">
        {FILTERS.map((f) => (
          <Link
            key={f.id}
            href={f.id ? `/pengaturan/approval?status=${f.id}` : "/pengaturan/approval"}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ring-1 ring-inset ${
              filter === f.id ? "bg-blue-800 text-white ring-blue-800" : "bg-white text-slate-600 ring-slate-200 hover:bg-slate-50"
            }`}
          >
            {f.label}
            {f.id === "menunggu" && waiting.length > 0 ? ` (${waiting.length})` : ""}
          </Link>
        ))}
      </div>

      <Card>
        <CardHeader title="Daftar approval" sub={`${approvals.length} permintaan${filter ? ` berstatus ${filter}` : ""}.`} />
        <TableWrap>
          <table className="w-full min-w-[820px] border-collapse">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/60">
                <Th>Permintaan</Th><Th>Jenis</Th><Th>Nominal</Th><Th>Level</Th><Th>Peminta</Th><Th>Tanggal</Th><Th>Status</Th><Th>Aksi</Th>
              </tr>
            </thead>
            <tbody>
              {approvals.map((a) => {
                const nextLevel = a.levelRequired >= 2 && a.levelApproved < 1 ? 1 : a.levelRequired;
                const canDecide = a.status === "menunggu" && canApproveLevel(user.role, nextLevel);
                return (
                  <tr key={a.id} className="border-b border-slate-100 last:border-0">
                    <Td>
                      <span className="font-semibold text-slate-900">{a.title}</span>
                      <br />
                      <span className="text-xs text-slate-500">{a.detail}</span>
                      {a.decidedBy && (
                        <>
                          <br />
                          <span className="text-xs text-slate-400">Diputuskan oleh {a.decidedBy}</span>
                        </>
                      )}
                    </Td>
                    <Td>{TYPE_LABELS[a.type] ?? a.type}</Td>
                    <Td><Money value={a.amount} /></Td>
                    <Td>
                      <Badge tone={a.levelRequired >= 2 ? "violet" : "sky"}>
                        Level {a.levelRequired}
                      </Badge>
                      <br />
                      <span className="text-xs text-slate-500">disetujui level {a.levelApproved}</span>
                    </Td>
                    <Td>{a.requestedBy}</Td>
                    <Td className="whitespace-nowrap text-xs">{fmtDate(a.createdAt)}</Td>
                    <Td><StatusBadge status={a.status} /></Td>
                    <Td>
                      {canDecide ? (
                        <span className="flex gap-2">
                          <form action={decide}>
                            <input type="hidden" name="approvalId" value={a.id} />
                            <input type="hidden" name="decision" value="disetujui" />
                            <RowButton label={nextLevel === 1 && a.levelRequired >= 2 ? "Setujui L1" : "Setujui"} tone="primary" />
                          </form>
                          <form action={decide}>
                            <input type="hidden" name="approvalId" value={a.id} />
                            <input type="hidden" name="decision" value="ditolak" />
                            <RowButton label="Tolak" tone="danger" />
                          </form>
                        </span>
                      ) : (
                        <span className="text-xs text-slate-400">
                          {a.status === "menunggu" ? "Menunggu level berikutnya" : "—"}
                        </span>
                      )}
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {approvals.length === 0 && <Empty text="Belum ada permintaan approval." />}
        </TableWrap>
      </Card>
    </div>
  );
}
