import { connection } from "next/server";
import { hasDb } from "@/db";
import { canManage } from "@/lib/rbac";
import { rp, fmtDate } from "@/lib/data";
import {
  getMemberData,
  createMemberForm,
  createVoucher,
  toggleVoucher,
  setMemberPrice,
  setQtyPrice,
  deleteMemberPrice,
  deleteQtyPrice,
} from "@/app/actions-member";
import { Card, CardHeader, PageHeader, TableWrap, Th, Td, Money, Empty, Field, inputCls, SubmitButton, NoDbNote, RowButton, Stat, Badge } from "@/components/ui";

const TIER_TONE: Record<string, "stone" | "sky" | "amber" | "violet"> = {
  Regular: "stone",
  Silver: "sky",
  Gold: "amber",
  Platinum: "violet",
};

export default async function MemberPage() {
  await connection();
  const [data, canEdit] = await Promise.all([getMemberData(), canManage("Member & Voucher")]);
  const totalPoints = data.members.reduce((s, m) => s + m.pointsBalance, 0);
  const activeVouchers = data.vouchers.filter((v) => v.active).length;
  return (
    <div>
      <PageHeader title="Member & Voucher" sub="Semua customer berpotensi member — tinggal diaktifkan. Tier, poin, voucher, harga member & quantity, plus jejak referral siapa membawa siapa." />
      {!hasDb && <NoDbNote />}

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Member aktif" value={String(data.members.length)} />
        <Stat label="Total poin beredar" value={totalPoints.toLocaleString("id-ID")} sub="1 poin = Rp100" />
        <Stat label="Voucher aktif" value={`${activeVouchers} dari ${data.vouchers.length}`} />
        <Stat label="Harga member" value={String(data.memberPrices.length)} sub={`${data.qtyPrices.length} harga quantity`} />
      </div>

      {/* ── Daftar member ── */}
      <Card>
        <CardHeader title="Semua member" sub={`${data.members.length} member. Tier naik otomatis dari total belanja (Silver ≥ Rp5jt, Gold ≥ Rp20jt, Platinum ≥ Rp50jt).`} />
        <TableWrap>
          <table className="w-full min-w-[720px] border-collapse">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/60">
                <Th>ID</Th><Th>Nama</Th><Th>Tier</Th><Th>Referral</Th><Th>Total belanja</Th><Th>Saldo poin</Th><Th>Gabung</Th>
              </tr>
            </thead>
            <tbody>
              {data.members.map((m) => (
                <tr key={m.id} className="border-b border-slate-100 last:border-0">
                  <Td className="font-mono text-xs">{m.id}</Td>
                  <Td className="font-semibold text-slate-900">{m.name}<br /><span className="font-normal text-xs text-slate-500">{m.customerId}</span></Td>
                  <Td><Badge tone={TIER_TONE[m.tier] ?? "stone"}>{m.tier}</Badge></Td>
                  <Td className="text-xs">{m.referredByName ? <>Dari {m.referredByName}<br /></> : null}{m.broughtCount > 0 ? <span className="font-semibold text-emerald-700">Membawa {m.broughtCount} referral</span> : <span className="text-slate-400">Belum membawa referral</span>}</Td>
                  <Td><Money value={m.totalSpent} /></Td>
                  <Td className="font-semibold">{m.pointsBalance.toLocaleString("id-ID")} poin<br /><span className="font-normal text-xs text-slate-500">= {rp(m.pointsBalance * 100)}</span></Td>
                  <Td>{fmtDate(m.joinedAt)}</Td>
                </tr>
              ))}
            </tbody>
          </table>
          {data.members.length === 0 && <Empty text="Belum ada member." />}
        </TableWrap>
      </Card>

      {canEdit && data.nonMembers.length > 0 && (
        <Card className="mt-4">
          <CardHeader title="Aktifkan member" sub="Pilih customer yang membernya belum aktif. Tier awal Regular, naik otomatis dari total belanja." />
          <form action={createMemberForm} className="flex flex-wrap items-end gap-3 p-5">
            <Field label="Customer">
              <select name="customerId" required className={inputCls}>
                {data.nonMembers.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </Field>
            <SubmitButton label="Aktifkan Member" />
          </form>
        </Card>
      )}

      {/* ── Riwayat poin ── */}
      <Card className="mt-4">
        <CardHeader title="Riwayat poin" sub="Poin masuk (dapat) dan poin ditukar (pakai) — terbaru dulu, 100 terakhir." />
        <TableWrap>
          <table className="w-full min-w-[720px] border-collapse">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/60">
                <Th>Tanggal</Th><Th>Member</Th><Th>Jenis</Th><Th>Poin</Th><Th>Referensi</Th><Th>Catatan</Th>
              </tr>
            </thead>
            <tbody>
              {data.ledger.map((l) => (
                <tr key={l.id} className="border-b border-slate-100 last:border-0">
                  <Td>{fmtDate(l.createdAt)}</Td>
                  <Td className="font-semibold text-slate-900">{l.memberName}</Td>
                  <Td><Badge tone={l.type === "dapat" ? "emerald" : "amber"}>{l.type === "dapat" ? "Dapat poin" : "Pakai poin"}</Badge></Td>
                  <Td className="font-semibold">{l.type === "dapat" ? "+" : "−"}{l.points.toLocaleString("id-ID")}</Td>
                  <Td className="font-mono text-xs">{l.refType} {l.refId}</Td>
                  <Td className="text-xs">{l.note || "—"}</Td>
                </tr>
              ))}
            </tbody>
          </table>
          {data.ledger.length === 0 && <Empty text="Belum ada riwayat poin." />}
        </TableWrap>
      </Card>

      {/* ── Voucher ── */}
      <Card className="mt-4">
        <CardHeader title="Voucher" sub="Kode diskon untuk kasir & penjualan. Potongan persen dihitung dari subtotal; nominal potongan tetap." />
        <TableWrap>
          <table className="w-full min-w-[760px] border-collapse">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/60">
                <Th>Kode</Th><Th>Nama</Th><Th>Jenis & nilai</Th><Th>Min. belanja</Th><Th>Kadaluarsa</Th><Th>Terpakai</Th><Th>Status</Th>
                {canEdit && <Th>Aksi</Th>}
              </tr>
            </thead>
            <tbody>
              {data.vouchers.map((v) => (
                <tr key={v.id} className="border-b border-slate-100 last:border-0">
                  <Td className="font-mono text-xs font-semibold">{v.code}</Td>
                  <Td>{v.name}</Td>
                  <Td>{v.type === "persen" ? `${v.value}%` : rp(v.value)}</Td>
                  <Td><Money value={v.minSpend} /></Td>
                  <Td>{v.expiresAt ? fmtDate(v.expiresAt) : "—"}</Td>
                  <Td>{v.usedCount}{v.maxUses > 0 ? ` / ${v.maxUses}` : " (tanpa batas)"}</Td>
                  <Td><Badge tone={v.active ? "emerald" : "stone"}>{v.active ? "Aktif" : "Nonaktif"}</Badge></Td>
                  {canEdit && (
                    <Td>
                      <form action={toggleVoucher}>
                        <input type="hidden" name="voucherId" value={v.id} />
                        <input type="hidden" name="active" value={v.active ? "false" : "true"} />
                        <RowButton label={v.active ? "Nonaktifkan" : "Aktifkan"} />
                      </form>
                    </Td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          {data.vouchers.length === 0 && <Empty text="Belum ada voucher." />}
        </TableWrap>
      </Card>

      {canEdit && (
        <Card className="mt-4">
          <CardHeader title="Buat voucher baru" sub="Kode ditulis huruf besar otomatis. Kadaluarsa kosong = tidak ada batas waktu." />
          <form action={createVoucher} className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Kode"><input name="code" required className={inputCls} placeholder="Mis. HEMAT10" /></Field>
            <Field label="Nama"><input name="name" className={inputCls} placeholder="Mis. Diskon Hemat 10%" /></Field>
            <Field label="Jenis">
              <select name="type" className={inputCls}>
                <option value="nominal">Nominal (Rp)</option>
                <option value="persen">Persen (%)</option>
              </select>
            </Field>
            <Field label="Nilai"><input name="value" type="number" min="0" required className={inputCls} placeholder="50000 atau 10" /></Field>
            <Field label="Minimal belanja (Rp)"><input name="minSpend" type="number" min="0" defaultValue="0" className={inputCls} /></Field>
            <Field label="Kadaluarsa"><input name="expiresAt" type="date" className={inputCls} /></Field>
            <Field label="Kuota pakai (0 = tanpa batas)"><input name="maxUses" type="number" min="0" defaultValue="0" className={inputCls} /></Field>
            <div className="sm:col-span-2 lg:col-span-3"><SubmitButton label="Simpan voucher" /></div>
          </form>
        </Card>
      )}

      {/* ── Harga member & quantity ── */}
      <Card className="mt-4">
        <CardHeader title="Harga member & harga quantity" sub="Harga khusus per tier dan harga lebih murah bila beli banyak — dipakai otomatis di Quotation, Sales Order, dan POS." />
        <TableWrap>
          <table className="w-full min-w-[640px] border-collapse">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/60">
                <Th>Produk</Th><Th>Aturan</Th><Th>Harga</Th>
                {canEdit && <Th>Aksi</Th>}
              </tr>
            </thead>
            <tbody>
              {data.memberPrices.map((r) => (
                <tr key={`m-${r.id}`} className="border-b border-slate-100">
                  <Td className="font-semibold text-slate-900">{r.productName}</Td>
                  <Td>Member {r.tier}</Td>
                  <Td><Money value={r.price} /></Td>
                  {canEdit && (
                    <Td>
                      <form action={deleteMemberPrice}>
                        <input type="hidden" name="id" value={r.id} />
                        <RowButton label="Hapus" tone="danger" />
                      </form>
                    </Td>
                  )}
                </tr>
              ))}
              {data.qtyPrices.map((r) => (
                <tr key={`q-${r.id}`} className="border-b border-slate-100">
                  <Td className="font-semibold text-slate-900">{r.productName}</Td>
                  <Td>Beli ≥ {r.minQty} pcs</Td>
                  <Td><Money value={r.price} /></Td>
                  {canEdit && (
                    <Td>
                      <form action={deleteQtyPrice}>
                        <input type="hidden" name="id" value={r.id} />
                        <RowButton label="Hapus" tone="danger" />
                      </form>
                    </Td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          {data.memberPrices.length === 0 && data.qtyPrices.length === 0 && <Empty text="Belum ada harga member / quantity." />}
        </TableWrap>
      </Card>

      {canEdit && (
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader title="Atur harga member" sub="Harga khusus satu tier untuk satu produk. Bila sudah ada, harganya diperbarui." />
            <form action={setMemberPrice} className="grid gap-4 p-5 sm:grid-cols-2">
              <Field label="Produk">
                <select name="productId" required className={inputCls}>
                  {data.products.map((p) => (
                    <option key={p.id} value={p.id}>{p.name} — {rp(p.salePrice)}</option>
                  ))}
                </select>
              </Field>
              <Field label="Tier">
                <select name="tier" className={inputCls}>
                  <option value="Silver">Silver</option>
                  <option value="Gold">Gold</option>
                  <option value="Platinum">Platinum</option>
                  <option value="Regular">Regular</option>
                </select>
              </Field>
              <Field label="Harga member (Rp)"><input name="price" type="number" min="0" required className={inputCls} placeholder="Mis. 807500" /></Field>
              <div className="flex items-end"><SubmitButton label="Simpan harga member" /></div>
            </form>
          </Card>
          <Card>
            <CardHeader title="Atur harga quantity" sub="Beli minimal sekian pcs, harganya turun. Bila sudah ada, harganya diperbarui." />
            <form action={setQtyPrice} className="grid gap-4 p-5 sm:grid-cols-2">
              <Field label="Produk">
                <select name="productId" required className={inputCls}>
                  {data.products.map((p) => (
                    <option key={p.id} value={p.id}>{p.name} — {rp(p.salePrice)}</option>
                  ))}
                </select>
              </Field>
              <Field label="Minimal jumlah (pcs)"><input name="minQty" type="number" min="1" defaultValue="10" required className={inputCls} /></Field>
              <Field label="Harga per pcs (Rp)"><input name="price" type="number" min="0" required className={inputCls} placeholder="Mis. 807500" /></Field>
              <div className="flex items-end"><SubmitButton label="Simpan harga quantity" /></div>
            </form>
          </Card>
        </div>
      )}
    </div>
  );
}
