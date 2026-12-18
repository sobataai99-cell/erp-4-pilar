/**
 * Tautan klik-kontak per lead — TANPA API, hanya tautan biasa yang dibuka
 * di aplikasi aslinya (tab baru). Dipakai daftar lead & halaman OmniChat.
 *
 * Aturan identitas mengikuti channel sumber (keputusan pemilik 2026-12-11):
 * WhatsApp / Walk-in / Pameran → nomor WA; Instagram / Facebook / TikTok
 * → username; Marketplace → nama akun (hanya teks, tidak ada tautan baku).
 */

/** Kanal percakapan dari nilai sumber lead. */
export type Channel = "whatsapp" | "instagram" | "facebook" | "tiktok" | "shopee" | "tokopedia" | "marketplace" | "lainnya";

export function channelOfSource(source: string): Channel {
  switch ((source ?? "").trim()) {
    case "WhatsApp":
      return "whatsapp";
    case "Instagram":
      return "instagram";
    case "Facebook":
      return "facebook";
    case "TikTok":
      return "tiktok";
    case "Shopee":
      return "shopee";
    case "Tokopedia":
      return "tokopedia";
    case "Marketplace":
      return "marketplace";
    default:
      return "lainnya";
  }
}

/** Label kanal untuk tampilan (tab OmniChat, tombol, lencana). */
export const CHANNEL_LABEL: Record<Channel, string> = {
  whatsapp: "WhatsApp",
  instagram: "Instagram",
  facebook: "Facebook",
  tiktok: "TikTok",
  shopee: "Shopee",
  tokopedia: "Tokopedia",
  marketplace: "Marketplace",
  lainnya: "Lainnya",
};

/** Urutan tab channel di OmniChat. */
export const CHANNEL_TABS: Channel[] = ["whatsapp", "instagram", "facebook", "tiktok", "shopee", "tokopedia", "lainnya"];

/** Sumber lead yang masuk ke tiap kanal (untuk pengelompokan percakapan). */
export function sourcesOfChannel(channel: Channel): string[] {
  switch (channel) {
    case "whatsapp":
      return ["WhatsApp"];
    case "instagram":
      return ["Instagram"];
    case "facebook":
      return ["Facebook"];
    case "tiktok":
      return ["TikTok"];
    case "shopee":
      return ["Shopee", "Marketplace"];
    case "tokopedia":
      return ["Tokopedia"];
    case "marketplace":
      return ["Marketplace"];
    default:
      return []; // "Lainnya": semua sumber yang tidak masuk 5 kanal di atas
  }
}

/** Bersihkan username/nama akun: buang spasi dan @ di depan. */
export function cleanHandle(handle: string): string {
  return (handle ?? "").trim().replace(/^@+/, "").trim();
}

/**
 * Nomor WA dari nomor telepon — hanya nomor HP Indonesia (08… / 628…).
 * Nomor telepon rumah/kantor (mis. 031…) TIDAK bisa di-WA, jadi tidak
 * dibuatkan tautan (nomornya tetap tampil sebagai teks).
 */
export function waNumber(phone: string): string | null {
  const digits = (phone ?? "").replace(/[^0-9]/g, "");
  if (/^08\d{7,}$/.test(digits)) return `62${digits.slice(1)}`;
  if (/^628\d{7,}$/.test(digits)) return digits;
  return null;
}

/** Tautan wa.me untuk nomor HP, atau null bila tidak ada / bukan nomor HP. */
export function waLink(phone: string): string | null {
  const n = waNumber(phone);
  return n ? `https://wa.me/${n}` : null;
}

/** Tautan profil sosmed dari username, atau null bila tidak ada tautan baku (marketplace/lainnya). */
export function handleLink(source: string, handle: string): string | null {
  const h = cleanHandle(handle);
  if (!h) return null;
  switch (channelOfSource(source)) {
    case "instagram":
      return `https://instagram.com/${encodeURIComponent(h)}`;
    case "facebook":
      return `https://facebook.com/${encodeURIComponent(h)}`;
    case "tiktok":
      return `https://tiktok.com/@${encodeURIComponent(h)}`;
    default:
      return null;
  }
}

/** Satu tombol/jejak kontak untuk ditampilkan di baris lead / panel OmniChat. */
export type ContactButton = { key: string; channel: Channel | "telepon"; label: string; href: string | null; text: string };

/**
 * Daftar kontak lead yang benar-benar ada datanya: tombol WhatsApp bila
 * ada nomor HP; tombol channel bila ada username + tautan baku; nama akun
 * marketplace sebagai teks (tanpa tautan).
 */
export function contactButtons(lead: { source: string; phone: string; contactHandle: string }): ContactButton[] {
  const waBtn: ContactButton[] = [];
  const wa = waLink(lead.phone);
  if (wa) waBtn.push({ key: "wa", channel: "whatsapp", label: "Buka WhatsApp", href: wa, text: lead.phone });
  else if (lead.phone.trim()) waBtn.push({ key: "tel", channel: "telepon", label: "Telepon", href: null, text: lead.phone });
  const handleBtn: ContactButton[] = [];
  const h = cleanHandle(lead.contactHandle);
  if (h) {
    const link = handleLink(lead.source, h);
    const ch = channelOfSource(lead.source);
    const label = ch === "marketplace" || ch === "shopee" || ch === "tokopedia" ? `Akun ${CHANNEL_LABEL[ch]}` : `Buka akun ${CHANNEL_LABEL[ch]}`;
    handleBtn.push({ key: "handle", channel: ch, label, href: link, text: ch === "tiktok" ? `@${h}` : h });
  }
  // Urutan mengikuti channel sumber: lead Instagram tombol akunnya dulu,
  // channel WhatsApp sebaliknya. Semua jalur tercatat tetap tampil.
  return channelOfSource(lead.source) === "whatsapp" ? [...waBtn, ...handleBtn] : [...handleBtn, ...waBtn];
}
