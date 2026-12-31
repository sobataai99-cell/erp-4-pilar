import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Suspense } from "react";
import "./globals.css";
import SidebarLoader, { SidebarSkeleton } from "@/components/SidebarLoader";
import { getSessionUser } from "@/lib/auth";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "ERP 4 Pilar — Marketing, Sales, Purchasing, Produksi, Finansial, HR",
  description:
    "ERP 4 Pilar: satu sistem untuk Marketing, Sales, Purchasing, Produksi, Finansial & Akuntansi, dan HR — dengan hak akses per role.",
};

/**
 * Kerangka halaman yang bergantung pada sesi login. Dijalankan di dalam
 * <Suspense> supaya shell statis (termasuk /_not-found) tetap bisa
 * diprerender saat build — cookies() hanya boleh dibaca saat ada
 * permintaan, bukan saat build.
 */
async function Shell({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (!user) {
    // Belum masuk (mis. halaman /login): tampilkan isi polos tanpa sidebar/footer.
    return <main>{children}</main>;
  }
  return (
    <>
      <Suspense fallback={<SidebarSkeleton />}>
        <SidebarLoader />
      </Suspense>
      <div className="pb-16 lg:pb-0 lg:pl-64">
        <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:py-8">{children}</main>
        <footer className="print:hidden mx-auto w-full max-w-6xl px-4 pb-8 text-xs leading-relaxed text-slate-400 sm:px-6">
          ERP 4 Pilar. Data contoh untuk demo; ganti dengan data perusahaan klien saat go-live.
          Setiap angka di dashboard dihitung dari data transaksi di database, bukan angka yang ditulis manual.
          <span className="mt-1 block">by RancangAlur</span>
        </footer>
      </div>
    </>
  );
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full bg-ivory text-slate-900">
        <Suspense fallback={<SidebarSkeleton />}>
          <Shell>{children}</Shell>
        </Suspense>
      </body>
    </html>
  );
}
