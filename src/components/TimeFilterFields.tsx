/**
 * Filter waktu pipeline (Amir 2026-12-19): semua pipeline selain search
 * juga filter waktu — Semua waktu (all time, bawaan) atau bulan + tahun
 * tertentu, dalam satu panel tombol kecil otomatis
 * (src/components/TimeFilterPanel.tsx). Menyaring berdasarkan tanggal
 * lead masuk (createdAt, dibaca dalam zona Asia/Jakarta seperti kolom
 * Tanggal).
 *
 * Logika dijaga: keadaan bertentangan tidak pernah hidup bersama —
 * bulan terpilih berarti mode bulan tertentu, Semua waktu berarti
 * bulan bersih. URL lama berbentuk waktu=semua&periode=2026-09 dibaca
 * Semua waktu dan bulannya dibuang, tidak ditampilkan.
 */
export type TimeFilter = { waktu: "semua" | "periode"; periode: string };

export function parseTimeFilter(params: { waktu?: string; periode?: string }): TimeFilter {
  const periode = /^\d{4}-(0[1-9]|1[0-2])$/.test(params.periode ?? "") ? params.periode! : "";
  if (periode && params.waktu !== "semua") return { waktu: "periode", periode };
  return { waktu: "semua", periode: "" };
}

export function leadInTimeFilter(createdAt: string, filter: TimeFilter): boolean {
  if (filter.waktu !== "periode") return true;
  if (!createdAt) return false;
  const dt = new Date(createdAt);
  if (Number.isNaN(dt.getTime())) return false;
  const month = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit" }).format(dt);
  return month === filter.periode;
}
