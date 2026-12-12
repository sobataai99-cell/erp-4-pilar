/**
 * Uji HTTP posisi tombol Keluar di kartu pengguna sidebar.
 * Aturan pemilik 2026-12-13: tombol Keluar di pojok kanan atas kartu
 * yang sama, di sebelah nama — bukan lagi di bawah role.
 * Server harus sudah jalan, mis.: npm run build && npx next start -p 3101
 * Jalankan: BASE_URL=http://localhost:3101 npx tsx --env-file=.env.local scripts/test-keluar-posisi-http.ts
 * Membuat 1 sesi login uji (Owner), lalu menghapusnya. Tanpa data bisnis uji.
 */
import { config } from "dotenv";
config({ path: ".env.local" });
import { eq } from "drizzle-orm";
import { randomBytes } from "node:crypto";
import { db } from "../src/db";
import * as schema from "../src/db/schema";

const BASE = process.env.BASE_URL ?? "http://localhost:3100";

let passed = 0;
let failed = 0;
function check(name: string, ok: boolean, detail = "") {
  if (ok) {
    passed++;
    console.log(`  ✓ ${name}`);
  } else {
    failed++;
    console.log(`  ✗ ${name} ${detail}`);
  }
}

async function main() {
  if (!db) throw new Error("DATABASE_URL belum diisi di .env.local");
  const users = await db.select().from(schema.users);
  const owner = users.find((u) => u.role === "Owner" && u.active) ?? users.find((u) => u.role === "Owner");
  if (!owner) throw new Error("pengguna Owner tidak ditemukan");

  const token = randomBytes(32).toString("hex");
  await db.insert(schema.sessions).values({
    id: token,
    companyId: 1,
    userId: owner.id,
    expiresAt: new Date(Date.now() + 60 * 60 * 1000),
  });

  try {
    const res = await fetch(`${BASE}/`, {
      headers: { cookie: `erp-session=${token}` },
      redirect: "manual",
    });
    const raw = res.status >= 300 && res.status < 400 ? "" : await res.text();
    const html = raw.replace(/<!-- -->/g, "");
    check("Dashboard termuat dengan sesi Owner", res.status === 200, `status ${res.status}`);

    // Kartu pengguna: nama + role di kiri, tombol Keluar di kanan atas kartu yang sama.
    const cardMatch = html.match(
      /<div class="flex items-start gap-2 rounded-xl border border-white\/20 bg-white\/10 px-3 py-2\.5">([\s\S]*?)<\/form><\/div>/,
    );
    check("Kartu pengguna berbentuk flex items-start (tombol di kanan atas)", !!cardMatch);
    const card = cardMatch?.[1] ?? "";
    check("Nama pengguna tampil di kartu", card.includes(owner.name), `mencari "${owner.name}"`);
    check("Role tampil di kartu", card.includes(owner.role), `mencari "${owner.role}"`);
    check(
      "Tombol Keluar ada di dalam kartu, setelah blok nama/role",
      card.includes(">Keluar</button>") && card.indexOf(owner.name) < card.indexOf(">Keluar</button>"),
    );
    check(
      "Form Keluar tetap form server action (logout tidak berubah)",
      /<form[^>]*>[\s\S]*?>Keluar<\/button>/.test(card) && card.includes('type="submit"'),
    );
    check(
      "Tidak ada lagi form Keluar lama di bawah role (mt-2)",
      !html.includes('<form class="mt-2">'),
    );
  } finally {
    await db.delete(schema.sessions).where(eq(schema.sessions.id, token));
  }

  console.log(`\nHasil: ${passed} lolos, ${failed} gagal`);
  if (failed > 0) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
