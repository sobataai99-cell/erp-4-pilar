/**
 * Link + screenshot konten Aktivitas Marketing (pilot Amir 2026-12-31).
 * Satu sumber melekat aktivitas: content_url + screenshot (thumbnail
 * ringan untuk daftar/dashboard, versi jelas dimuat saat diklik).
 * Gambar dikompres di browser sebelum dikirim; server memeriksa ulang
 * bentuk dan ukurannya supaya database tidak kemasukan gambar raksasa.
 */

/** Batas ukuran data URL (karakter base64): jelas ±675 KB, thumbnail ±90 KB. */
export const SCREENSHOT_DATA_MAX = 900_000;
export const SCREENSHOT_THUMB_MAX = 120_000;

const JPEG_DATA_URL = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/;

/** Normalisasi link konten: tanpa skema dianggap https, hanya http/https. */
export function normalizeContentUrl(raw: string): string | null {
  const value = raw.trim();
  if (!value) return "";
  if (value.length > 500) return null;
  const withScheme = /^https?:\/\//i.test(value) ? value : `https://${value}`;
  try {
    const url = new URL(withScheme);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (!url.hostname.includes(".")) return null;
    return url.toString();
  } catch {
    return null;
  }
}

/** Periksa pasangan screenshot hasil kompres browser. Kosong = tidak ada. */
export function validScreenshotPair(data: string, thumb: string): boolean {
  if (!data && !thumb) return true;
  if (!data || !thumb) return false;
  if (data.length > SCREENSHOT_DATA_MAX || thumb.length > SCREENSHOT_THUMB_MAX) return false;
  return JPEG_DATA_URL.test(data) && JPEG_DATA_URL.test(thumb);
}
