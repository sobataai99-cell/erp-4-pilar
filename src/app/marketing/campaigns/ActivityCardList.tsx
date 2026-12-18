"use client";

import { useState, type FormEvent } from "react";
import { Card, CardHeader, Badge, Empty, Field, inputCls } from "@/components/ui";
import type { ActivityReportDetail, SubActivityReport } from "@/lib/marketing-report";

function fmtRp(n: number): string {
  return `Rp ${Math.round(n).toLocaleString("id-ID")}`;
}

function fmtNum(n: number): string {
  return Math.round(n).toLocaleString("id-ID");
}

function todayWib(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

type ModalTarget = {
  activityId: string;
  activityName: string;
  channel: string;
  sub: SubActivityReport;
};

export function ActivityCardList({
  reports,
  canEdit,
  onSaveAwareness,
}: {
  reports: ActivityReportDetail[];
  canEdit: boolean;
  onSaveAwareness: (formData: FormData) => Promise<boolean>;
}) {
  const [editing, setEditing] = useState<ModalTarget | null>(null);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (saving || !editing) return;
    setSaving(true);
    setErrorMsg("");
    try {
      const fd = new FormData(e.currentTarget);
      const ok = await onSaveAwareness(fd);
      if (ok) {
        setEditing(null);
      } else {
        setErrorMsg("Gagal menyimpan update awareness.");
      }
    } catch {
      setErrorMsg("Terjadi kesalahan saat menyimpan.");
    } finally {
      setSaving(false);
    }
  }

  if (reports.length === 0) {
    return (
      <Card>
        <CardHeader title="Dashboard Aktivitas Marketing" sub="Tiap aktivitas, channel, dan sub-kegiatan memiliki report mandiri." />
        <Empty text="Belum ada aktivitas marketing tercatat." />
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {reports.map((rep) => {
        const { activity } = rep;
        const dateLabel = activity.createdAt
          ? new Intl.DateTimeFormat("id-ID", {
              timeZone: "Asia/Jakarta",
              day: "2-digit",
              month: "short",
              year: "numeric",
            }).format(new Date(activity.createdAt))
          : "";
        const subHeader = [activity.id, dateLabel, activity.category, activity.campaignId ? `Campaign ${activity.campaignId}` : ""]
          .filter(Boolean)
          .join(" · ");

        return (
          <Card key={activity.id}>
            {/* LEVEL 1: Card Besar Aktivitas */}
            <CardHeader
              title={activity.name}
              sub={subHeader}
              action={
                <div className="flex items-center gap-2">
                  <span className="rounded-md bg-white/15 px-2 py-0.5 text-xs font-semibold text-white">
                    {fmtRp(rep.totalCost)}
                  </span>
                  <Badge tone={rep.totalCost === 0 ? "emerald" : "amber"}>
                    {rep.totalCost === 0 ? "Organik" : "Berbayar"}
                  </Badge>
                </div>
              }
            />

            {/* Ringkasan Total Aktivitas */}
            <div className="grid grid-cols-2 gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2.5 sm:grid-cols-3 lg:grid-cols-6">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Total Ditonton</p>
                <p className="text-sm font-bold text-slate-900">{fmtNum(rep.totalViews)} views</p>
                <p className="text-[11px] text-slate-500">
                  Jangkauan {fmtNum(rep.totalReach)} · Klik {fmtNum(rep.totalClicks)}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Interaksi</p>
                <p className="text-sm font-bold text-slate-900">{fmtNum(rep.totalInteractions)}</p>
                <p className="text-[11px] text-slate-500">Suka / komentar / chat</p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Total Lead</p>
                <p className="text-sm font-bold text-slate-900">{fmtNum(rep.totalLeads)} lead</p>
                <p className="text-[11px]">
                  <span className="font-semibold text-blue-700">New {rep.totalLeadsNew}</span>
                  {" · "}
                  <span className="font-semibold text-emerald-700">Eksisting {rep.totalLeadsExisting}</span>
                </p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Menang + Omzet</p>
                <p className="text-sm font-bold text-slate-900">{rep.totalWon} · {fmtRp(rep.totalWonValue)}</p>
                <p className="text-[11px] text-slate-500">Closing aktivitas ini</p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Konversi</p>
                <p className="text-sm font-bold text-slate-900">
                  {rep.conversionPct !== null ? `${rep.conversionPct}%` : "—"}
                </p>
                <p className="text-[11px] text-slate-500">Views → Lead</p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Efisiensi Biaya</p>
                <p className="text-sm font-bold text-slate-900">
                  {rep.costPerLead !== null ? fmtRp(rep.costPerLead) : "—"}
                </p>
                <p className="text-[11px] text-slate-500">
                  /1k views: {rep.costPer1kViews !== null ? fmtRp(rep.costPer1kViews) : "—"}
                </p>
              </div>
            </div>

            {/* LEVEL 2: Card Kecil Channel di Dalam Aktivitas */}
            <div className="grid grid-cols-1 gap-3 p-3 lg:grid-cols-2">
              {rep.channels.map((ch) => (
                <div key={ch.channel} className="flex flex-col rounded-xl border border-slate-300 bg-white shadow-xs">
                  {/* Header Channel + Subtotal */}
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-t-xl border-b border-slate-200 bg-slate-100/90 px-3 py-2">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-blue-900">{ch.channel}</span>
                      <Badge tone={ch.isOrganic ? "emerald" : "amber"}>{ch.isOrganic ? "Organik" : "Berbayar"}</Badge>
                      <span className="text-xs font-medium text-slate-600">{fmtRp(ch.cost)}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                      <span><strong>{fmtNum(ch.views)}</strong> views</span>
                      <span>·</span>
                      <span><strong>{ch.leadsTotal}</strong> lead</span>
                      <span>·</span>
                      <span><strong>{ch.won}</strong> menang ({fmtRp(ch.wonValue)})</span>
                    </div>
                  </div>

                  {/* Ringkasan Insight Channel */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-3 py-1.5 text-[11px] text-slate-600">
                    <span>
                      Jangkauan {fmtNum(ch.reach)} · Interaksi {fmtNum(ch.interactions)} · Klik {fmtNum(ch.clicks)}
                    </span>
                    <span>
                      Konversi {ch.conversionPct !== null ? `${ch.conversionPct}%` : "—"} · Biaya/lead {ch.costPerLead !== null ? fmtRp(ch.costPerLead) : "—"}
                    </span>
                  </div>

                  {/* LEVEL 3: Card Sub-Kegiatan Mandiri di Bawah Channel */}
                  <div className="grid grid-cols-1 gap-2 p-2.5 sm:grid-cols-2">
                    {ch.subActivities.map((sub) => (
                      <div
                        key={sub.subActivity}
                        className="flex flex-col justify-between rounded-lg border border-slate-200 bg-slate-50/50 p-2.5"
                      >
                        <div>
                          <div className="mb-1.5 flex items-start justify-between gap-2">
                            <div>
                              <p className="text-xs font-bold text-slate-900">{sub.subActivity}</p>
                              <p className="text-[11px] text-slate-500">
                                {sub.hasUpdate ? `Update ${sub.updatedDate || "tercatat"}` : "Belum di-update"}
                              </p>
                            </div>
                            {canEdit && (
                              <button
                                type="button"
                                onClick={() => {
                                  setErrorMsg("");
                                  setEditing({
                                    activityId: activity.id,
                                    activityName: activity.name,
                                    channel: ch.channel,
                                    sub,
                                  });
                                }}
                                className="rounded-md bg-blue-700 px-2 py-1 text-[11px] font-semibold text-white hover:bg-blue-800"
                              >
                                Update
                              </button>
                            )}
                          </div>

                          <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-xs">
                            <div>
                              <span className="text-[11px] text-slate-500">Ditonton</span>
                              <p className="font-bold text-slate-900">{fmtNum(sub.views)}</p>
                            </div>
                            <div>
                              <span className="text-[11px] text-slate-500">Jangkauan</span>
                              <p className="font-semibold text-slate-800">{fmtNum(sub.reach)}</p>
                            </div>
                            <div>
                              <span className="text-[11px] text-slate-500">Interaksi · Klik</span>
                              <p className="font-semibold text-slate-800">
                                {fmtNum(sub.interactions)} · {fmtNum(sub.clicks)}
                              </p>
                            </div>
                            <div>
                              <span className="text-[11px] text-slate-500">Lead · Konversi</span>
                              <p className="font-semibold text-slate-800">
                                {sub.leadsTotal} ({sub.conversionPct !== null ? `${sub.conversionPct}%` : "—"})
                              </p>
                            </div>
                          </div>
                        </div>

                        <div className="mt-2 border-t border-slate-200/80 pt-1.5 text-[11px] text-slate-600">
                          <div className="flex flex-wrap items-center justify-between gap-1">
                            <span>
                              <span className="font-semibold text-blue-700">New {sub.leadsNew}</span>
                              {" · "}
                              <span className="font-semibold text-emerald-700">Eks {sub.leadsExisting}</span>
                            </span>
                            <span>Menang {sub.won} · {fmtRp(sub.wonValue)}</span>
                          </div>
                          {sub.notes && (
                            <p className="mt-1 truncate text-slate-500" title={sub.notes}>
                              Catatan: {sub.notes}
                            </p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  {ch.unassignedLeads > 0 && (
                    <p className="border-t border-slate-100 px-3 py-1.5 text-[11px] text-slate-500">
                      Catatan: {ch.unassignedLeads} lead pada channel {ch.channel} belum memilih sub-kegiatan spesifik.
                    </p>
                  )}
                </div>
              ))}
            </div>

            {activity.notes && (
              <div className="border-t border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-600">
                Catatan aktivitas: {activity.notes}
              </div>
            )}
          </Card>
        );
      })}

      {/* Modal Form Utuh Update Awareness Sub-Kegiatan (anti-tutup saat klik luar) */}
      {editing && (
        <div
          className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="awareness-modal-title"
        >
          <div className="w-full max-w-md overflow-hidden rounded-xl border border-slate-300 bg-white shadow-xl">
            <div className="bg-gradient-to-r from-[#1d4ed8] to-[#1e40af] px-4 py-3 text-white">
              <h3 id="awareness-modal-title" className="text-sm font-bold">
                Update Awareness — {editing.channel} ({editing.sub.subActivity})
              </h3>
              <p className="text-xs text-white/85">
                {editing.activityName} · {editing.activityId}
              </p>
            </div>
            <form onSubmit={handleSubmit} className="space-y-2.5 p-4">
              <input type="hidden" name="activityId" value={editing.activityId} />
              <input type="hidden" name="channel" value={editing.channel} />
              <input
                type="hidden"
                name="subActivity"
                value={editing.sub.subActivity === "Umum" ? "" : editing.sub.subActivity}
              />

              <div className="grid grid-cols-2 gap-2.5">
                <Field label="Ditonton (Views)">
                  <input
                    name="views"
                    type="number"
                    min="0"
                    defaultValue={editing.sub.views}
                    className={inputCls}
                    required
                  />
                </Field>
                <Field label="Jangkauan (Orang)">
                  <input
                    name="reach"
                    type="number"
                    min="0"
                    defaultValue={editing.sub.reach}
                    className={inputCls}
                    required
                  />
                </Field>
                <Field label="Interaksi">
                  <input
                    name="interactions"
                    type="number"
                    min="0"
                    defaultValue={editing.sub.interactions}
                    className={inputCls}
                    required
                  />
                </Field>
                <Field label="Klik">
                  <input
                    name="clicks"
                    type="number"
                    min="0"
                    defaultValue={editing.sub.clicks}
                    className={inputCls}
                    required
                  />
                </Field>
              </div>

              <Field label="Tanggal Update (WIB)">
                <input
                  name="updatedDate"
                  type="date"
                  defaultValue={editing.sub.updatedDate || todayWib()}
                  className={inputCls}
                  required
                />
              </Field>

              <Field label="Catatan (opsional)">
                <input
                  name="notes"
                  type="text"
                  defaultValue={editing.sub.notes}
                  placeholder="Catatan performa sub-kegiatan ini"
                  className={inputCls}
                />
              </Field>

              {errorMsg && <p className="text-xs font-semibold text-rose-700">{errorMsg}</p>}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  disabled={saving}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
                >
                  {saving ? "Menyimpan..." : "Simpan Update"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
