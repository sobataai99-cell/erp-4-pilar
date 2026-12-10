import { connection } from "next/server";
import { redirect } from "next/navigation";

/**
 * Route lama Pipeline Penjualan — kini digabung ke Lead & Pipeline sebagai
 * tampilan "Pipeline" (?view=pipeline). Route ini dipertahankan sebagai
 * redirect supaya tautan/bookmark lama tidak 404.
 * connection() wajib dipanggil supaya redirect dievaluasi per request
 * (tanpa ini halaman dianggap statis dan redirect tidak jalan).
 */
export default async function PipelineRedirect({
  searchParams,
}: {
  searchParams: Promise<{ tahap?: string; page?: string }>;
}) {
  await connection();
  const params = await searchParams;
  const qs = new URLSearchParams();
  qs.set("view", "pipeline");
  if (params.tahap) qs.set("tahap", params.tahap);
  if (params.page) qs.set("page", params.page);
  redirect(`/marketing/leads?${qs.toString()}`);
}
