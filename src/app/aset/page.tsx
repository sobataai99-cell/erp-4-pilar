import { connection } from "next/server";
import {
  loadAssetMaintenance, loadAssets, loadEmployees, loadProducts, loadPurchaseOrders, loadSuppliers, todayStr,
} from "@/lib/data";
import { hasDb } from "@/db";
import { canManage } from "@/lib/rbac";
import { createAsset, createAssetMaintenance, runDepreciation } from "@/app/actions-live";
import { MasterSearch } from "@/components/MasterSearch";
import { Card, CardHeader, PageHeader, Stat, TableWrap, Th, Td, Money, Empty, Field, inputCls, SubmitButton, NoDbNote } from "@/components/ui";

async function maintenanceAction(formData: FormData) {
  "use server";
  await createAssetMaintenance(formData);
}
async function depreciationAction(formData: FormData) {
  "use server";
  await runDepreciation(formData);
}

export default async function AsetPage() {
  await connection();
  const [assets, maintenance, employees, products, purchaseOrders, suppliers, canEdit] = await Promise.all([
    loadAssets(), loadAssetMaintenance(), loadEmployees(), loadProducts(), loadPurchaseOrders(), loadSuppliers(),
    canManage("Asset & Maintenance"),
  ]);
  const employeeById = new Map(employees.map((e) => [e.id, e]));
  const supplierById = new Map(suppliers.map((s) => [s.id, s]));
  const productById = new Map(products.map((p) => [p.id, p]));
  const assetById = new Map(assets.map((a) => [a.id, a]));
  const period = todayStr().slice(0, 7);
  return (
    <div>
      <PageHeader title="Asset & Maintenance" sub="Aset dari pembelian, perawatan memakai sparepart Inventory dan teknisi HR, depresiasi menjurnal ke Finansial." />
      {!hasDb && <NoDbNote />}
      <div className="mb-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Total aset" value={String(assets.length)} />
        <Stat label="Nilai perolehan" value={`Rp${assets.reduce((s, a) => s + a.cost, 0).toLocaleString("id-ID")}`} />
        <Stat label="Nilai buku" value={`Rp${assets.reduce((s, a) => s + a.bookValue, 0).toLocaleString("id-ID")}`} />
        <Stat label="Perawatan tercatat" value={String(maintenance.length)} />
      </div>

      {canEdit && (
        <Card className="mb-3">
          <CardHeader title="Tambah aset" sub="Pilih PO pembelian bila aset dibeli lewat Purchasing." />
          <form action={createAsset} className="grid gap-3 p-3 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Nama aset *"><input name="name" required className={inputCls} placeholder="Mis. Mesin potong kayu" /></Field>
            <Field label="Kode aset"><input name="code" className={inputCls} placeholder="AST-001" /></Field>
            <Field label="PO pembelian">
              <select name="purchaseOrderId" defaultValue="" className={inputCls}>
                <option value="">— tanpa PO —</option>
                {purchaseOrders.map((po) => <option key={po.id} value={po.id}>{po.id} · {supplierById.get(po.supplierId)?.name ?? po.supplierId}</option>)}
              </select>
            </Field>
            <Field label="Tanggal perolehan"><input name="purchaseDate" type="date" defaultValue={todayStr()} className={inputCls} /></Field>
            <Field label="Harga perolehan (Rp)"><input name="cost" type="number" min="0" className={inputCls} placeholder="0" /></Field>
            <Field label="Umur manfaat (bulan)"><input name="usefulLifeMonths" type="number" min="1" defaultValue="60" className={inputCls} /></Field>
            <Field label="Lokasi"><input name="location" className={inputCls} /></Field>
            <Field label="Penanggung jawab (HR)">
              <select name="custodianEmployeeId" defaultValue="" className={inputCls}>
                <option value="">— belum ditentukan —</option>
                {employees.filter((e) => e.status === "aktif").map((e) => <option key={e.id} value={e.id}>{e.name} ({e.id})</option>)}
              </select>
            </Field>
            <div className="sm:col-span-2 lg:col-span-4"><SubmitButton label="Simpan aset" /></div>
          </form>
        </Card>
      )}

      <Card className="mb-3">
        <CardHeader title="Daftar aset" />
        <TableWrap>
          <table className="w-full min-w-[860px] border-collapse">
            <thead><tr className="border-b border-slate-100 bg-slate-50/60">
              <Th>Aset</Th><Th>Perolehan</Th><Th>PO / Supplier</Th><Th>Umur</Th><Th>Akumulasi penyusutan</Th><Th>Nilai buku</Th><Th>Penanggung jawab</Th><Th>Status</Th>
            </tr></thead>
            <tbody>
              {assets.map((a) => (
                <tr key={a.id ?? a.name} className="border-b border-slate-100 last:border-0">
                  <Td className="font-semibold text-slate-900">{a.name}<span className="block text-xs font-normal text-slate-400">{a.code || "—"}{a.location ? ` · ${a.location}` : ""}</span></Td>
                  <Td><Money value={a.cost} /><span className="block text-xs text-slate-500">{a.purchaseDate}</span></Td>
                  <Td className="text-xs">{a.purchaseOrderId || "—"}{a.supplierId ? <span className="block text-slate-500">{supplierById.get(a.supplierId)?.name ?? a.supplierId}</span> : null}</Td>
                  <Td>{a.usefulLifeMonths} bulan</Td>
                  <Td><Money value={a.accumulatedDepreciation ?? 0} /></Td>
                  <Td><Money value={a.bookValue} /></Td>
                  <Td className="text-xs">{a.custodianEmployeeId ? employeeById.get(a.custodianEmployeeId)?.name ?? a.custodianEmployeeId : "—"}</Td>
                  <Td>{a.status ?? "aktif"}{a.lastDepreciationPeriod ? <span className="block text-xs text-slate-500">depresiasi s.d. {a.lastDepreciationPeriod}</span> : null}</Td>
                </tr>
              ))}
            </tbody>
          </table>
          {assets.length === 0 && <Empty text="Belum ada aset." />}
        </TableWrap>
        {canEdit && (
          <form action={depreciationAction} className="flex flex-wrap items-end gap-3 border-t border-slate-100 p-3">
            <Field label="Periode depresiasi"><input name="period" type="month" defaultValue={period} className={inputCls} /></Field>
            <SubmitButton label="Jalankan depresiasi + jurnal" />
          </form>
        )}
      </Card>

      {canEdit && (
        <Card className="mb-3">
          <CardHeader title="Catat perawatan" sub="Sparepart mengurangi stok Inventory; biaya menjurnal beban perawatan." />
          <form action={maintenanceAction} className="grid gap-3 p-3 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Aset *">
              <select name="assetId" required defaultValue="" className={inputCls}>
                <option value="" disabled>Pilih aset…</option>
                {assets.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.code || a.id})</option>)}
              </select>
            </Field>
            <Field label="Tanggal"><input name="date" type="date" defaultValue={todayStr()} className={inputCls} /></Field>
            <Field label="Teknisi (HR)">
              <select name="technicianEmployeeId" defaultValue="" className={inputCls}>
                <option value="">— teknisi luar —</option>
                {employees.filter((e) => e.status === "aktif").map((e) => <option key={e.id} value={e.id}>{e.name} ({e.id})</option>)}
              </select>
            </Field>
            <Field label="Biaya jasa (Rp)"><input name="cost" type="number" min="0" defaultValue="0" className={inputCls} /></Field>
            <Field label="Sparepart (Inventory)" hint="Ketik sebagian nama/SKU untuk mencari.">
              <MasterSearch name="partProductId" placeholder="Ketik nama / SKU sparepart…" options={products.map((p) => ({ id: p.id, label: p.name, hint: p.id }))} />
            </Field>
            <Field label="Jumlah sparepart"><input name="partQty" type="number" min="0" defaultValue="0" className={inputCls} /></Field>
            <Field label="Keterangan"><input name="description" className={inputCls} placeholder="Mis. ganti mata pisau" /></Field>
            <div className="flex items-end"><SubmitButton label="Simpan perawatan" /></div>
          </form>
        </Card>
      )}

      <Card>
        <CardHeader title="Riwayat perawatan" />
        <TableWrap>
          <table className="w-full min-w-[720px] border-collapse">
            <thead><tr className="border-b border-slate-100 bg-slate-50/60"><Th>ID</Th><Th>Aset</Th><Th>Tanggal</Th><Th>Teknisi</Th><Th>Sparepart</Th><Th>Biaya</Th><Th>Status</Th></tr></thead>
            <tbody>
              {maintenance.map((m) => (
                <tr key={m.id} className="border-b border-slate-100 last:border-0">
                  <Td className="font-mono text-xs">{m.id}</Td>
                  <Td>{assetById.get(m.assetId)?.name ?? m.assetId}<span className="block text-xs text-slate-500">{m.description}</span></Td>
                  <Td>{m.date}</Td>
                  <Td className="text-xs">{m.technicianEmployeeId ? employeeById.get(m.technicianEmployeeId)?.name ?? m.technicianEmployeeId : "—"}</Td>
                  <Td className="text-xs">{m.parts.map((x) => `${productById.get(x.productId)?.name ?? x.productId} ×${x.qty}`).join(", ") || "—"}</Td>
                  <Td><Money value={m.cost} /></Td><Td>{m.status}</Td>
                </tr>
              ))}
            </tbody>
          </table>
          {maintenance.length === 0 && <Empty text="Belum ada perawatan tercatat." />}
        </TableWrap>
      </Card>
    </div>
  );
}
