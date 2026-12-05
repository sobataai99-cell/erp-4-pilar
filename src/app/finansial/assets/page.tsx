import { connection } from "next/server";
import { loadAssets, rp } from "@/lib/data";
import { Card, CardHeader, PageHeader, TableWrap, Th, Td, Money, Empty } from "@/components/ui";

export default async function AssetsPage() {
  await connection();
  const assets = await loadAssets();
  return (
    <div>
      <PageHeader title="Aset Tetap & Penyusutan" sub="Barang berharga yang dipakai lama (mesin, kendaraan, gedung). Nilainya berkurang tiap bulan lewat penyusutan — beban penyusutan masuk ke Laba Rugi." />
      <Card>
        <CardHeader title="Semua aset tetap" sub={`${assets.length} aset tercatat.`} />
        <TableWrap>
          <table className="w-full min-w-[680px] border-collapse">
            <thead>
              <tr className="border-b border-stone-100 bg-stone-50/60">
                <Th>ID</Th><Th>Nama aset</Th><Th>Tanggal beli</Th><Th>Harga beli</Th><Th>Umur (bulan)</Th><Th>Penyusutan / bulan</Th><Th>Nilai buku</Th>
              </tr>
            </thead>
            <tbody>
              {assets.map((a) => {
                const depPerMonth = a.usefulLifeMonths > 0 ? Math.round(a.cost / a.usefulLifeMonths) : 0;
                return (
                  <tr key={a.name} className="border-b border-stone-100 last:border-0">
                    <Td className="font-mono text-xs">{a.name}</Td>
                    <Td className="font-semibold text-stone-900">{a.name}</Td>
                    <Td className="text-xs">{a.purchaseDate}</Td>
                    <Td><Money value={a.cost} /></Td>
                    <Td className="font-mono">{a.usefulLifeMonths}</Td>
                    <Td><Money value={depPerMonth} /></Td>
                    <Td><Money value={a.bookValue} /></Td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {assets.length === 0 && <Empty text="Belum ada aset tetap." />}
        </TableWrap>
      </Card>
      <p className="mt-4 text-xs leading-relaxed text-stone-500">
        Penyusutan dihitung garis lurus: harga beli ÷ umur pakai. Nilai buku = harga beli − penyusutan yang sudah berjalan.
        Jurnal penyusutan bulanan dicatat di modul Jurnal (Dr Beban penyusutan / Cr Akumulasi penyusutan).
      </p>
    </div>
  );
}
