"use client";

import { useState } from "react";
import { saveSalesTarget } from "@/app/actions-targets";
import { Field, inputCls, SubmitButton } from "@/components/ui";
import type { SalesOption } from "@/lib/sales";

export default function SalesTargetForm({
  salesOptions,
  defaultPeriod,
}: {
  salesOptions: SalesOption[];
  defaultPeriod: string;
}) {
  const [message, setMessage] = useState("");
  const [ok, setOk] = useState<boolean | null>(null);

  async function onSubmit(formData: FormData) {
    const r = await saveSalesTarget(formData);
    setOk(r.ok);
    setMessage(r.message);
  }

  return (
    <form action={onSubmit} className="grid gap-3 p-3 sm:grid-cols-2 lg:grid-cols-4">
      <Field label="Karyawan sales *">
        <select name="employeeId" required defaultValue="" className={inputCls}>
          <option value="">— pilih sales —</option>
          {salesOptions.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name} ({o.id})
            </option>
          ))}
        </select>
      </Field>
      <Field label="Bulan *">
        <input name="period" type="month" required defaultValue={defaultPeriod} className={inputCls} />
      </Field>
      <Field label="Target New (Rp)">
        <input name="targetNew" type="number" min="0" defaultValue="0" className={inputCls} />
      </Field>
      <Field label="Target Eksisting (Rp)">
        <input name="targetExisting" type="number" min="0" defaultValue="0" className={inputCls} />
      </Field>
      <div className="sm:col-span-2 lg:col-span-4">
        <SubmitButton label="Simpan target per sales" />
        {message && (
          <p className={`mt-2 text-sm ${ok ? "text-emerald-700" : "text-rose-700"}`}>{message}</p>
        )}
      </div>
    </form>
  );
}
