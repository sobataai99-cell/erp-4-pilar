import Link from "next/link";
import { Card, CardHeader } from "@/components/ui";

export type ModuleCard = {
  id: string | number;
  name: string;
  description: string;
  href: string;
};

export default function ModuleCards({ title, modules }: { title: string; modules: ModuleCard[] }) {
  return (
    <Card className="mt-4">
      <CardHeader title={title} sub="Klik modul untuk membuka halaman kerjanya." />
      <div className="grid gap-3 p-5 sm:grid-cols-2">
        {modules.map((m) => (
          <Link
            key={m.id}
            href={m.href}
            className="rounded-xl border border-slate-200 p-4 transition hover:border-blue-500 hover:shadow-[0_2px_10px_rgba(30,64,175,0.12)]"
          >
            <p className="text-sm font-bold text-slate-900">{m.name}</p>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">{m.description}</p>
            <p className="mt-2 text-xs font-semibold text-blue-800">Buka modul →</p>
          </Link>
        ))}
      </div>
    </Card>
  );
}
