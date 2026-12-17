import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

/**
 * Gerbang login (Tahap 2, Paket 1). Di Next 16 konvensi ini bernama
 * "proxy" (pengganti "middleware").
 * Proxy hanya bisa mengecek KEBERADAAN cookie sesi — ia tidak bisa
 * membaca database. Bila cookie tidak ada, alihkan ke /login.
 * Validasi penuh (sesi masih berlaku? user masih aktif?) dilakukan
 * getSessionUser() di tiap halaman/server action.
 *
 * Nama cookie harus sama dengan SESSION_COOKIE di src/lib/auth.ts.
 * Sengaja tidak mengimpor lib/auth di sini supaya proxy tetap ringan.
 */
const SESSION_COOKIE = "erp-session";

export function proxy(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE)?.value;
  if (!token) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }
  // Route lama Pipeline Penjualan sudah digabung ke Lead & Pipeline.
  // Redirect di sini (bukan di page) supaya selalu berupa 307 HTTP:
  // page memakai cacheComponents/PPR sehingga redirect() di page hanya
  // menghasilkan shell 200 + instruksi navigasi klien.
  if (req.nextUrl.pathname === "/marketing/tujuh-jurus") {
    const url = req.nextUrl.clone();
    url.pathname = "/sales/distribusi-target";
    return NextResponse.redirect(url);
  }
  if (req.nextUrl.pathname === "/marketing/pipeline") {
    const url = req.nextUrl.clone();
    url.pathname = "/marketing/leads";
    url.searchParams.set("view", "pipeline");
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  // Lindungi semua route kecuali: /login, aset _next, favicon,
  // dan file statis di public (path yang mengandung titik, mis. /logo.png).
  matcher: ["/((?!login|_next|favicon.ico|.*\\..*).*)"],
};
