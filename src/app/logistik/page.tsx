import { connection } from "next/server";
import Link from "next/link";
import { loadDeliveries } from "@/lib/data";
import { hasDb } from "@/db";
import { Card, CardHeader, PageHeader, Stat, TableWrap, Th, Td, Empty, NoDbNote, StatusBadge } from "@/components/ui";

export default async function LogistikPage() {
  await connection();
  const deliveries = await loadDeliveries();
  return (
    <div>
      <PageHeader title="Logistik & Pengiriman" sub="Surat jalan dan pengiriman ke customer." />
      {!hasDb && <NoDbNote />}
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Stat label="Total pengiriman" value={String(deliveries.length)} />
        <Stat label="Terkirim" value={String(deliveries.filter((d) => d.status === "terkirim").length)} />
        <Stat label="Belum terkirim" value={String(deliveries.filter((d) => d.status !== "terkirim").length)} />
      </div>
      <Card>
        <CardHeader title="Pengiriman terbaru" action={<Link href="/produksi/deliveries" className="rounded-xl bg-blue-800 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-900">Buka Pengiriman & Distribusi</Link>} />
        <TableWrap>
          <table className="w-full min-w-[560px] border-collapse">
            <thead><tr className="border-b border-slate-100 bg-slate-50/60"><Th>ID</Th><Th>Sales Order</Th><Th>Tanggal</Th><Th>Status</Th></tr></thead>
            <tbody>
              {deliveries.slice(0, 50).map((d) => (
                <tr key={d.id} className="border-b border-slate-100 last:border-0">
                  <Td className="font-mono text-xs">{d.id}</Td><Td>{d.salesOrderId}</Td><Td>{d.deliveredAt || "—"}</Td>
                  <Td><StatusBadge status={d.status} /></Td>
                </tr>
              ))}
            </tbody>
          </table>
          {deliveries.length === 0 && <Empty text="Belum ada pengiriman." />}
        </TableWrap>
      </Card>
    </div>
  );
}
