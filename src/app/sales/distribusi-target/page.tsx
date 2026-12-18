import { redirect } from "next/navigation";

export default function DistribusiTargetRedirectPage() {
  redirect("/marketing/targets?tab=distribusi");
}
