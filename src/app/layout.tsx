import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Suspense } from "react";
import "./globals.css";
import SidebarLoader, { SidebarSkeleton } from "@/components/SidebarLoader";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "ERP 4 Pilar — Marketing, Produksi, Finansial, HR",
  description:
    "ERP 4 Pilar: satu sistem untuk Marketing, Produksi, Finansial & Akuntansi, dan HR — dengan hak akses per role.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full bg-ivory text-slate-900">
        <Suspense fallback={<SidebarSkeleton />}>
          <SidebarLoader />
        </Suspense>
        <div className="pb-16 lg:pb-0 lg:pl-64">
          <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:py-8">{children}</main>
          <footer className="mx-auto w-full max-w-6xl px-4 pb-8 text-xs leading-relaxed text-slate-400 sm:px-6">
            ERP 4 Pilar. Data contoh untuk demo; ganti dengan data perusahaan klien saat go-live.
            Setiap angka di dashboard dihitung dari data transaksi di database, bukan angka yang ditulis manual.
            <span className="mt-2 flex items-center gap-2">
              <span>by</span>
              <span className="rounded-lg bg-white p-1.5 shadow-sm">
                <img src="/rancang-alur.png" alt="RancangAlur" className="h-10 w-auto" />
              </span>
            </span>
          </footer>
        </div>
      </body>
    </html>
  );
}
