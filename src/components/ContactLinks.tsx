import { contactButtons, waLink, type Channel } from "@/lib/kontak";

/**
 * Tautan kontak hanya logo (aturan Amir 2026-12-18): di menu mana pun
 * klik kontak tampil logo kecil platform di depan username/nomor,
 * tanpa tulisan "Buka WhatsApp"/"Buka akun Instagram"/"Telepon".
 * Nama platform tetap ada di title/tooltip + aria-label.
 */
export type ContactChannel = Channel | "telepon" | "email";

export function ContactIcon({ channel }: { channel: ContactChannel }) {
  const common = "inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-black text-white";
  switch (channel) {
    case "whatsapp":
      return <span className={`${common} bg-emerald-500`} aria-hidden="true">☎</span>;
    case "telepon":
      return <span className={`${common} bg-slate-500`} aria-hidden="true">☎</span>;
    case "instagram":
      return <span className={`${common} bg-gradient-to-tr from-amber-500 via-pink-600 to-purple-600`} aria-hidden="true">◎</span>;
    case "facebook":
      return <span className={`${common} bg-blue-700`} aria-hidden="true">f</span>;
    case "tiktok":
      return <span className={`${common} bg-slate-900`} aria-hidden="true">♪</span>;
    case "shopee":
      return <span className={`${common} bg-orange-600`} aria-hidden="true">S</span>;
    case "tokopedia":
      return <span className={`${common} bg-emerald-600`} aria-hidden="true">T</span>;
    case "marketplace":
      return <span className={`${common} bg-orange-500`} aria-hidden="true">M</span>;
    case "email":
      return <span className={`${common} bg-sky-600`} aria-hidden="true">✉</span>;
    default:
      return <span className={`${common} bg-slate-500`} aria-hidden="true">@</span>;
  }
}

function LogoText({ channel, text }: { channel: ContactChannel; text: string }) {
  return (
    <>
      <ContactIcon channel={channel} />
      <span className="text-[11px] font-semibold">{text}</span>
    </>
  );
}

/**
 * Semua jalur kontak tercatat: logo kecil + username/nomor, bisa diklik
 * bila ada tautan bakunya. Email (bila diberikan) logo amplop + alamat.
 */
export function ContactLinks({
  source,
  phone,
  contactHandle,
  email,
  className = "flex flex-wrap items-center gap-x-2.5 gap-y-0.5",
}: {
  source: string;
  phone: string;
  contactHandle: string;
  email?: string;
  className?: string;
}) {
  const buttons = contactButtons({ source, phone, contactHandle });
  const mail = (email ?? "").trim();
  if (buttons.length === 0 && !mail) return null;
  return (
    <span className={className}>
      {buttons.map((b) =>
        b.href ? (
          <a
            key={b.key}
            href={b.href}
            target="_blank"
            rel="noopener noreferrer"
            title={b.label}
            aria-label={b.label}
            className="inline-flex items-center gap-1 text-blue-800 hover:underline"
          >
            <LogoText channel={b.channel} text={b.text} />
          </a>
        ) : (
          <span key={b.key} title={b.label} className="inline-flex items-center gap-1 text-slate-600">
            <LogoText channel={b.channel} text={b.text} />
          </span>
        ),
      )}
      {mail ? (
        <a
          href={`mailto:${mail}`}
          title={`Email: ${mail}`}
          aria-label={`Email: ${mail}`}
          className="inline-flex items-center gap-1 text-blue-800 hover:underline"
        >
          <LogoText channel="email" text={mail} />
        </a>
      ) : null}
    </span>
  );
}

/** Nomor telepon/WA saja: logo kecil + nomor, klik ke WhatsApp bila nomor HP. */
export function PhoneLink({ phone }: { phone: string }) {
  const p = (phone ?? "").trim();
  if (!p) return null;
  const wa = waLink(p);
  return wa ? (
    <a
      href={wa}
      target="_blank"
      rel="noopener noreferrer"
      title="Buka WhatsApp"
      aria-label="Buka WhatsApp"
      className="inline-flex items-center gap-1 text-blue-800 hover:underline"
    >
      <LogoText channel="whatsapp" text={p} />
    </a>
  ) : (
    <span title="Telepon" className="inline-flex items-center gap-1 text-slate-600">
      <LogoText channel="telepon" text={p} />
    </span>
  );
}
