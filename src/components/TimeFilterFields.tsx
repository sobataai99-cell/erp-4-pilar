import { Field, inputCls } from "@/components/ui";

/**
 * Filter waktu pipeline (Amir 2026-12-19): semua pipeline selain search
 * juga filter waktu — Semua waktu (all time, bawaan) atau bulan + tahun
 * tertentu. Bentuknya mengikuti filter yang sudah ada (Field + inputCls,
 * periode YYYY-MM seperti menu lain). Menyaring berdasarkan tanggal lead
 * masuk (createdAt, dibaca dalam zona Asia/Jakarta seperti kolom Tanggal).
 */
export type TimeFilter = { waktu: "semua" | "periode"; periode: string };

export function parseTimeFilter(params: { waktu?: string; periode?: string }): TimeFilter {
  const periode = /^\d{4}-(0[1-9]|1[0-2])$/.test(params.periode ?? "") ? params.periode! : "";
  return { waktu: params.waktu === "periode" && periode ? "periode" : "semua", periode };
}

export function leadInTimeFilter(createdAt: string, filter: TimeFilter): boolean {
  if (filter.waktu !== "periode") return true;
  if (!createdAt) return false;
  const dt = new Date(createdAt);
  if (Number.isNaN(dt.getTime())) return false;
  const month = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit" }).format(dt);
  return month === filter.periode;
}

/** Isian filter waktu di dalam form filter yang sudah ada. */
export function TimeFilterFields({ filter }: { filter: TimeFilter }) {
  return (
    <>
      <Field label="Waktu">
        <select name="waktu" defaultValue={filter.waktu} className={inputCls}>
          <option value="semua">Semua waktu</option>
          <option value="periode">Bulan tertentu</option>
        </select>
      </Field>
      <Field label="Bulan & tahun">
        <input name="periode" type="month" defaultValue={filter.periode} className={inputCls} />
      </Field>
    </>
  );
}
