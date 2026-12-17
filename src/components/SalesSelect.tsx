// Konstanta lokal (nilai sama dengan lib/sales) supaya komponen ini aman
// dipakai dari client component tanpa menarik modul server.
export const NO_SALES_VALUE = "__tanpa_sales__";
export type SalesOption = { id: string; name: string; position: string };

/**
 * Dropdown Sales wajib: karyawan sales aktif + pilihan eksplisit
 * "Tanpa sales". Pilihan kosong ("— pilih sales —") ditolak server.
 */
export function SalesSelect({
  name = "salesEmployeeId",
  options,
  defaultValue = "",
  required = true,
  className = "w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800",
  ariaLabel = "Sales penanggung jawab",
}: {
  name?: string;
  options: SalesOption[];
  defaultValue?: string;
  required?: boolean;
  className?: string;
  ariaLabel?: string;
}) {
  return (
    <select name={name} required={required} defaultValue={defaultValue} aria-label={ariaLabel} className={className}>
      <option value="">— pilih sales (wajib) —</option>
      {options.map((o) => (
        <option key={o.id} value={o.id}>
          {o.name} ({o.id})
        </option>
      ))}
      <option value={NO_SALES_VALUE}>Tanpa sales</option>
    </select>
  );
}
