import { redirect } from "next/navigation";

/** Distribusi Target Omzet pindah ke menu Sales (2026-12-17). */
export default function OldDistribusiPage() {
  redirect("/sales/distribusi-target");
}
