import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getSessionUser } from "@/lib/auth";

/**
 * Screenshot konten Aktivitas Marketing versi jelas (pilot 2026-12-31).
 * Daftar/dashboard hanya memuat thumbnail ringan; versi jelas dimuat
 * dari sini saat thumbnail diklik. Wajib login, cache pribadi saja.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user || !db) return new Response("Tidak diizinkan", { status: 401 });
  const { id } = await params;
  const [row] = await db
    .select({ screenshotData: schema.marketingActivities.screenshotData })
    .from(schema.marketingActivities)
    .where(eq(schema.marketingActivities.id, id));
  const data = row?.screenshotData ?? "";
  const match = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(data);
  if (!match) return new Response("Screenshot tidak ada", { status: 404 });
  return new Response(Buffer.from(match[1], "base64"), {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "private, max-age=3600",
    },
  });
}
