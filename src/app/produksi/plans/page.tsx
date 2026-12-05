import { connection } from "next/server";
import { loadPlans, loadProducts } from "@/lib/data";
import { hasDb } from "@/db";
import { canManage } from "@/lib/rbac";
import { createProductionPlan } from "@/app/actions";
import { Card, CardHeader, PageHeader, TableWrap, Th, Td, Empty, Field, inputCls, SubmitButton, NoDbNote, StatusBadge } from "@/components/ui";

export default async function PlansPage() {
  await connection();
  const [plans, products, canEdit] = await Promise.all([
    loadPlans(),
    loadProducts(),
    canManage("Perencanaan Produksi"),
  ]);
  return (
    <div>
      <PageHeader title="Perencanaan Produksi" sub="Rencana produksi per minggu: produk apa, berapa banyak. Dari rencana ini dibuat Work Order." />
      {!hasDb && <NoDbNote />}
      <Card>
        <CardHeader title="Rencana produksi" sub={`${plans.length} rencana tercatat.`} />
        <TableWrap>
          <table className="w-full min-w-[640px] border-collapse">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/60">
                <Th>ID</Th><Th>Produk</Th><Th>Jumlah</Th><Th>Minggu</Th><Th>Status</Th>
              </tr>
            </thead>
            <tbody>
              {plans.map((p) => (
                <tr key={p.id} className="border-b border-slate-100 last:border-0">
                  <Td className="font-mono text-xs">{p.id}</Td>
                  <Td className="font-semibold text-slate-900">{p.productName}</Td>
                  <Td className="font-mono">{p.qty} pcs</Td>
                  <Td className="text-xs">{p.week}</Td>
                  <Td><StatusBadge status={p.status} /></Td>
                </tr>
              ))}
            </tbody>
          </table>
          {plans.length === 0 && <Empty text="Belum ada rencana produksi." />}
        </TableWrap>
      </Card>
      {canEdit && (
        <Card className="mt-4">
          <CardHeader title="Buat rencana produksi" sub="Rencana dipakai sebagai dasar pembuatan Work Order." />
          <form action={createProductionPlan} className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Produk">
              <select name="productId" required className={inputCls}>
                {products.filter((p) => p.type === "barang_jadi").map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </Field>
            <Field label="Jumlah (pcs)"><input name="qty" type="number" min="1" defaultValue="1" required className={inputCls} /></Field>
            <Field label="Minggu" hint="Format bebas, mis. 2026-W50."><input name="week" className={inputCls} placeholder="2026-W50" /></Field>
            <div className="sm:col-span-2 lg:col-span-3"><SubmitButton label="Simpan rencana" /></div>
          </form>
        </Card>
      )}
    </div>
  );
}
