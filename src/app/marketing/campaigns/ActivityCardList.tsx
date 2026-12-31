"use client";

import { useMemo, useState, type FormEvent } from "react";
import { Card, CardHeader, Badge, Empty, Field, inputCls } from "@/components/ui";
import type { ActivityChannelReport, ActivityReportDetail, SubActivityReport } from "@/lib/marketing-report";
import type { MarketingActivity } from "@/lib/data";
import { ReversalButton } from "@/components/ReversalButton";
import { ActivityLinkChip, ActivityMediaFields, ActivityThumb } from "@/components/ActivityMedia";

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

function SummaryStrip({
  views,
  reach,
  clicks,
  interactions,
  leadsTotal,
  leadsNew,
  leadsExisting,
  won,
  wonValue,
  conversionPct,
  costPerLead,
  costPer1kViews,
}: {
  views: number;
  reach: number;
  clicks: number;
  interactions: number;
  leadsTotal: number;
  leadsNew: number;
  leadsExisting: number;
  won: number;
  wonValue: number;
  conversionPct: number | null;
  costPerLead: number | null;
  costPer1kViews: number | null;
}) {
  return (
    <div className="grid grid-cols-2 gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2.5 sm:grid-cols-3 lg:grid-cols-6">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Total Ditonton</p>
        <p className="text-sm font-bold text-slate-900">{fmtNum(views)} views</p>
        <p className="text-[11px] text-slate-500">
          Jangkauan {fmtNum(reach)} · Klik {fmtNum(clicks)}
        </p>
      </div>
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Interaksi</p>
        <p className="text-sm font-bold text-slate-900">{fmtNum(interactions)}</p>
        <p className="text-[11px] text-slate-500">Suka / komentar / chat</p>
      </div>
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Total Lead</p>
        <p className="text-sm font-bold text-slate-900">{fmtNum(leadsTotal)} lead</p>
        <p className="text-[11px]">
          <span className="font-semibold text-blue-700">New {leadsNew}</span>
          {" · "}
          <span className="font-semibold text-emerald-700">Eksisting {leadsExisting}</span>
        </p>
      </div>
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Menang + Omzet</p>
        <p className="text-sm font-bold text-slate-900">{won} · {fmtRp(wonValue)}</p>
        <p className="text-[11px] text-slate-500">Closing tercapai</p>
      </div>
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Konversi</p>
        <p className="text-sm font-bold text-slate-900">{conversionPct !== null ? `${conversionPct}%` : "—"}</p>
        <p className="text-[11px] text-slate-500">Views → Lead</p>
      </div>
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Efisiensi Biaya</p>
        <p className="text-sm font-bold text-slate-900">{costPerLead !== null ? fmtRp(costPerLead) : "—"}</p>
        <p className="text-[11px] text-slate-500">
          /1k views: {costPer1kViews !== null ? fmtRp(costPer1kViews) : "—"}
        </p>
      </div>
    </div>
  );
}

function SubActivityCard({
  sub,
  canEdit,
  onOpenUpdate,
}: {
  sub: SubActivityReport;
  canEdit: boolean;
  onOpenUpdate: () => void;
}) {
  return (
    <div className="flex flex-col justify-between rounded-lg border border-slate-200 bg-slate-50/50 p-2.5">
      <div>
        <div className="mb-1.5 flex items-start justify-between gap-2">
          <div>
            <p className="text-xs font-bold text-slate-900">{sub.subActivity}</p>
            <p className="text-[11px] text-slate-500">
              {sub.hasUpdate ? `Update ${sub.updatedDate || "tercatat"}` : "Belum di-update"}
              {sub.history.length > 0 ? ` · ${sub.history.length} log` : ""}
            </p>
          </div>
          {canEdit && (
            <button
              type="button"
              onClick={onOpenUpdate}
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
          <div>
            <span className="text-[11px] text-slate-500">Biaya Sub</span>
            <p className="font-semibold text-slate-800">{fmtRp(sub.cost)}</p>
          </div>
          <div>
            <span className="text-[11px] text-slate-500">Biaya/Lead · /1k</span>
            <p className="font-semibold text-slate-800">
              {sub.costPerLead !== null ? fmtRp(sub.costPerLead) : "—"} · {sub.costPer1kViews !== null ? fmtRp(sub.costPer1kViews) : "—"}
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
  );
}

export function ActivityCardList({
  reports,
  canEdit,
  channels,
  categories,
  activityTypes,
  onSaveAwareness,
  onUpdateActivity,
}: {
  reports: ActivityReportDetail[];
  canEdit: boolean;
  channels: readonly string[];
  categories: readonly string[];
  activityTypes: { channel: string; name: string }[];
  onSaveAwareness: (formData: FormData) => Promise<boolean>;
  onUpdateActivity: (formData: FormData) => Promise<boolean>;
}) {
  const [viewMode, setViewMode] = useState<"activity" | "channel">("activity");
  const [editing, setEditing] = useState<ModalTarget | null>(null);
  const [editingAct, setEditingAct] = useState<MarketingActivity | null>(null);
  const [selectedChannels, setSelectedChannels] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const channelGroups = useMemo(() => {
    const map = new Map<
      string,
      {
        channel: string;
        items: { activity: MarketingActivity; channelReport: ActivityChannelReport }[];
        views: number;
        reach: number;
        interactions: number;
        clicks: number;
        cost: number;
        leadsNew: number;
        leadsExisting: number;
        leadsTotal: number;
        won: number;
        wonValue: number;
      }
    >();
    for (const rep of reports) {
      for (const ch of rep.channels) {
        if (!map.has(ch.channel)) {
          map.set(ch.channel, {
            channel: ch.channel,
            items: [],
            views: 0,
            reach: 0,
            interactions: 0,
            clicks: 0,
            cost: 0,
            leadsNew: 0,
            leadsExisting: 0,
            leadsTotal: 0,
            won: 0,
            wonValue: 0,
          });
        }
        const g = map.get(ch.channel)!;
        g.items.push({ activity: rep.activity, channelReport: ch });
        g.views += ch.views;
        g.reach += ch.reach;
        g.interactions += ch.interactions;
        g.clicks += ch.clicks;
        g.cost += ch.cost;
        g.leadsNew += ch.leadsNew;
        g.leadsExisting += ch.leadsExisting;
        g.leadsTotal += ch.leadsTotal;
        g.won += ch.won;
        g.wonValue += ch.wonValue;
      }
    }
    return [...map.values()].sort((a, b) => b.wonValue - a.wonValue || b.leadsTotal - a.leadsTotal || b.views - a.views);
  }, [reports]);

  function openEditActivity(act: MarketingActivity) {
    const map: Record<string, boolean> = {};
    for (const c of act.channels ?? []) map[c.channel] = true;
    setSelectedChannels(map);
    setErrorMsg("");
    setEditingAct(act);
  }

  async function handleSubmitAwareness(e: FormEvent<HTMLFormElement>) {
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

  async function handleSubmitActivity(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (saving || !editingAct) return;
    setSaving(true);
    setErrorMsg("");
    try {
      const fd = new FormData(e.currentTarget);
      const ok = await onUpdateActivity(fd);
      if (ok) {
        setEditingAct(null);
      } else {
        setErrorMsg("Gagal menyimpan perubahan aktivitas. Pastikan minimal 1 channel & 1 sub-kegiatan dipilih.");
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
      {/* Switch Tampilan: Per Aktivitas vs Per Channel */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2 shadow-xs">
        <span className="text-xs font-bold text-slate-700">
          Mode Evaluasi: {viewMode === "activity" ? "Per Aktivitas → Channel" : "Per Channel → Aktivitas"}
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setViewMode("activity")}
            className={`rounded-lg px-2.5 py-1 text-xs font-bold ${
              viewMode === "activity"
                ? "bg-blue-700 text-white"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            Per Aktivitas
          </button>
          <button
            type="button"
            onClick={() => setViewMode("channel")}
            className={`rounded-lg px-2.5 py-1 text-xs font-bold ${
              viewMode === "channel"
                ? "bg-blue-700 text-white"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            Per Channel
          </button>
        </div>
      </div>

      {viewMode === "activity" ? (
        reports.map((rep) => {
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
              <CardHeader
                title={activity.name}
                sub={subHeader}
                action={
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-white/15 px-2 py-0.5 text-xs font-semibold text-white">
                      {fmtRp(rep.totalCost)}
                    </span>
                    <Badge tone={rep.totalCost === 0 ? "emerald" : "amber"}>
                      {rep.totalCost === 0 ? "Organik" : "Berbayar"}
                    </Badge>
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => openEditActivity(activity)}
                        className="rounded-md bg-white px-2.5 py-1 text-xs font-bold text-slate-800 hover:bg-slate-100"
                      >
                        Edit
                      </button>
                    )}
                    {canEdit && activity.cost > 0 && (
                      <ReversalButton
                        kind="koreksi_biaya_marketing"
                        refId={activity.id}
                        label="Koreksi biaya"
                        title={`Koreksi biaya aktivitas ${activity.id}`}
                        extraField={{ name: "newCost", label: "Biaya yang benar (Rp) *", type: "number", placeholder: "0" }}
                        tone="neutral"
                      />
                    )}
                  </div>
                }
              />

              {(activity.screenshotThumb || activity.contentUrl) && (
                <div className="flex items-center gap-2.5 border-b border-slate-200 bg-white px-3 py-2">
                  <ActivityThumb activityId={activity.id} thumb={activity.screenshotThumb} name={activity.name} />
                  <div className="min-w-0">
                    <ActivityLinkChip url={activity.contentUrl} />
                    {activity.screenshotThumb && (
                      <p className="mt-1 text-[11px] text-slate-500">Screenshot konten — klik gambar untuk versi jelas.</p>
                    )}
                  </div>
                </div>
              )}

              <SummaryStrip
                views={rep.totalViews}
                reach={rep.totalReach}
                clicks={rep.totalClicks}
                interactions={rep.totalInteractions}
                leadsTotal={rep.totalLeads}
                leadsNew={rep.totalLeadsNew}
                leadsExisting={rep.totalLeadsExisting}
                won={rep.totalWon}
                wonValue={rep.totalWonValue}
                conversionPct={rep.conversionPct}
                costPerLead={rep.costPerLead}
                costPer1kViews={rep.costPer1kViews}
              />

              <div className="grid grid-cols-1 gap-3 p-3 lg:grid-cols-2">
                {rep.channels.map((ch) => (
                  <div key={ch.channel} className="flex flex-col rounded-xl border border-slate-300 bg-white shadow-xs">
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

                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-3 py-1.5 text-[11px] text-slate-600">
                      <span>
                        Jangkauan {fmtNum(ch.reach)} · Interaksi {fmtNum(ch.interactions)} · Klik {fmtNum(ch.clicks)}
                      </span>
                      <span>
                        Konversi {ch.conversionPct !== null ? `${ch.conversionPct}%` : "—"} · Biaya/lead {ch.costPerLead !== null ? fmtRp(ch.costPerLead) : "—"}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 gap-2 p-2.5 sm:grid-cols-2">
                      {ch.subActivities.map((sub) => (
                        <SubActivityCard
                          key={sub.subActivity}
                          sub={sub}
                          canEdit={canEdit}
                          onOpenUpdate={() => {
                            setErrorMsg("");
                            setEditing({
                              activityId: activity.id,
                              activityName: activity.name,
                              channel: ch.channel,
                              sub,
                            });
                          }}
                        />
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
        })
      ) : (
        channelGroups.map((g) => {
          const convPct = g.views > 0 ? Number(((g.leadsTotal / g.views) * 100).toFixed(2)) : null;
          const cpl = g.leadsTotal > 0 ? Math.round(g.cost / g.leadsTotal) : null;
          const cpm = g.views > 0 ? Math.round((g.cost / g.views) * 1000) : null;
          return (
            <Card key={g.channel}>
              <CardHeader
                title={g.channel}
                sub={`${g.items.length} aktivitas berjalan di channel ini`}
                action={
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-white/15 px-2 py-0.5 text-xs font-semibold text-white">
                      {fmtRp(g.cost)}
                    </span>
                    <Badge tone={g.cost === 0 ? "emerald" : "amber"}>
                      {g.cost === 0 ? "Organik" : "Berbayar"}
                    </Badge>
                  </div>
                }
              />

              <SummaryStrip
                views={g.views}
                reach={g.reach}
                clicks={g.clicks}
                interactions={g.interactions}
                leadsTotal={g.leadsTotal}
                leadsNew={g.leadsNew}
                leadsExisting={g.leadsExisting}
                won={g.won}
                wonValue={g.wonValue}
                conversionPct={convPct}
                costPerLead={cpl}
                costPer1kViews={cpm}
              />

              <div className="grid grid-cols-1 gap-3 p-3 lg:grid-cols-2">
                {g.items.map(({ activity, channelReport: ch }) => (
                  <div key={activity.id} className="flex flex-col rounded-xl border border-slate-300 bg-white shadow-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-t-xl border-b border-slate-200 bg-slate-100/90 px-3 py-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-blue-900">{activity.name}</span>
                        <span className="text-[11px] text-slate-500">{activity.id}</span>
                        <Badge tone={ch.isOrganic ? "emerald" : "amber"}>{ch.isOrganic ? "Organik" : "Berbayar"}</Badge>
                        <span className="text-xs font-medium text-slate-600">{fmtRp(ch.cost)}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                        <span><strong>{fmtNum(ch.views)}</strong> views</span>
                        <span>·</span>
                        <span><strong>{ch.leadsTotal}</strong> lead</span>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => openEditActivity(activity)}
                            className="rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-bold text-slate-700 hover:bg-slate-50"
                          >
                            Edit
                          </button>
                        )}
                      </div>
                    </div>
                    {(activity.screenshotThumb || activity.contentUrl) && (
                      <div className="flex items-center gap-2 border-b border-slate-100 px-3 py-1.5">
                        <ActivityThumb activityId={activity.id} thumb={activity.screenshotThumb} name={activity.name} className="h-10 w-16" />
                        <ActivityLinkChip url={activity.contentUrl} />
                      </div>
                    )}

                    <div className="grid grid-cols-1 gap-2 p-2.5 sm:grid-cols-2">
                      {ch.subActivities.map((sub) => (
                        <SubActivityCard
                          key={sub.subActivity}
                          sub={sub}
                          canEdit={canEdit}
                          onOpenUpdate={() => {
                            setErrorMsg("");
                            setEditing({
                              activityId: activity.id,
                              activityName: activity.name,
                              channel: ch.channel,
                              sub,
                            });
                          }}
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          );
        })
      )}

      {/* Modal Form Utuh Update Awareness Sub-Kegiatan + History Log (anti-tutup saat klik luar) */}
      {editing && (
        <div
          className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="awareness-modal-title"
        >
          <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-xl border border-slate-300 bg-white shadow-xl">
            <div className="bg-gradient-to-r from-[#1d4ed8] to-[#1e40af] px-4 py-3 text-white">
              <h3 id="awareness-modal-title" className="text-sm font-bold">
                Update Awareness — {editing.channel} ({editing.sub.subActivity})
              </h3>
              <p className="text-xs text-white/85">
                {editing.activityName} · {editing.activityId}
              </p>
            </div>
            <form onSubmit={handleSubmitAwareness} className="space-y-2.5 p-4">
              <input type="hidden" name="activityId" value={editing.activityId} />
              <input type="hidden" name="channel" value={editing.channel} />
              <input
                type="hidden"
                name="subActivity"
                value={editing.sub.subActivity === "Umum" ? "" : editing.sub.subActivity}
              />

              <div className="grid grid-cols-2 gap-2.5">
                <Field label="Ditonton (Views)">
                  <input name="views" type="number" min="0" defaultValue={editing.sub.views} className={inputCls} required />
                </Field>
                <Field label="Jangkauan (Orang)">
                  <input name="reach" type="number" min="0" defaultValue={editing.sub.reach} className={inputCls} required />
                </Field>
                <Field label="Interaksi">
                  <input name="interactions" type="number" min="0" defaultValue={editing.sub.interactions} className={inputCls} required />
                </Field>
                <Field label="Klik">
                  <input name="clicks" type="number" min="0" defaultValue={editing.sub.clicks} className={inputCls} required />
                </Field>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <Field label="Biaya Sub-Kegiatan (Rp)">
                  <input name="cost" type="number" min="0" defaultValue={editing.sub.cost} className={inputCls} required />
                </Field>
                <Field label="Tanggal Update (WIB)">
                  <input
                    name="updatedDate"
                    type="date"
                    defaultValue={editing.sub.updatedDate || todayWib()}
                    className={inputCls}
                    required
                  />
                </Field>
              </div>

              <Field label="Catatan (opsional)">
                <input
                  name="notes"
                  type="text"
                  defaultValue={editing.sub.notes}
                  placeholder="Catatan performa sub-kegiatan ini"
                  className={inputCls}
                />
              </Field>

              {editing.sub.history.length > 0 && (
                <details className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                  <summary className="cursor-pointer text-xs font-bold text-blue-800">
                    Riwayat Update ({editing.sub.history.length} terakhir)
                  </summary>
                  <ul className="mt-2 space-y-1 text-[11px] text-slate-600">
                    {editing.sub.history.map((h) => (
                      <li key={h.id} className="border-b border-slate-200/70 pb-1 last:border-0">
                        <span className="font-semibold text-slate-800">{h.recordedDate || h.createdAt.slice(0, 10)}</span>
                        {" — "}
                        {fmtNum(h.views)} views · {fmtNum(h.reach)} jangkauan · {fmtNum(h.interactions)} interaksi · {fmtNum(h.clicks)} klik · {fmtRp(h.cost)}
                        {h.notes ? <span className="block text-slate-500">{h.notes}</span> : null}
                      </li>
                    ))}
                  </ul>
                </details>
              )}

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

      {/* Modal Form Utuh Edit Aktivitas Marketing (anti-tutup saat klik luar) */}
      {editingAct && (
        <div
          className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-activity-modal-title"
        >
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-300 bg-white shadow-xl">
            <div className="bg-gradient-to-r from-[#1d4ed8] to-[#1e40af] px-4 py-3 text-white">
              <h3 id="edit-activity-modal-title" className="text-sm font-bold">
                Edit Aktivitas Marketing — {editingAct.id}
              </h3>
              <p className="text-xs text-white/85">Ubah nama, kategori, channel, sub-kegiatan, atau biaya channel.</p>
            </div>
            <form onSubmit={handleSubmitActivity} className="space-y-3 p-4">
              <input type="hidden" name="activityId" value={editingAct.id} />

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <Field label="Nama Aktivitas *">
                  <input name="name" required defaultValue={editingAct.name} className={inputCls} />
                </Field>
                <Field label="Kategori Tujuan *">
                  <select name="category" required defaultValue={editingAct.category} className={inputCls}>
                    {categories.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </Field>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <ActivityMediaFields defaultUrl={editingAct.contentUrl} defaultThumb={editingAct.screenshotThumb} />
              </div>

              <Field label="Catatan">
                <input name="notes" defaultValue={editingAct.notes} className={inputCls} />
              </Field>

              <div className="space-y-2">
                <p className="text-xs font-bold text-slate-700">Channel & Sub-Kegiatan</p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {channels.map((chName) => {
                    const existingCh = editingAct.channels?.find((c) => c.channel === chName);
                    const checked = Boolean(selectedChannels[chName]);
                    const chTypes = activityTypes.filter((t) => t.channel === chName);
                    return (
                      <div key={chName} className="rounded-lg border border-slate-200 p-2.5">
                        <label className="flex items-center gap-2 text-xs font-bold text-slate-900">
                          <input
                            type="checkbox"
                            name={`use_${chName}`}
                            value="1"
                            checked={checked}
                            onChange={(e) => setSelectedChannels((prev) => ({ ...prev, [chName]: e.target.checked }))}
                            className="h-3.5 w-3.5"
                          />
                          {chName}
                        </label>
                        {checked && (
                          <div className="mt-2 space-y-2">
                            <div className="flex flex-wrap gap-1.5">
                              {chTypes.map((t) => (
                                <label key={t.name} className="flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-700">
                                  <input
                                    type="checkbox"
                                    name={`type_${chName}`}
                                    value={t.name}
                                    defaultChecked={existingCh?.types.includes(t.name) ?? false}
                                  />
                                  {t.name}
                                </label>
                              ))}
                            </div>
                            <Field label="Biaya Channel (Rp)">
                              <input
                                name={`cost_${chName}`}
                                type="number"
                                min="0"
                                defaultValue={existingCh?.cost ?? 0}
                                className={inputCls}
                              />
                            </Field>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {errorMsg && <p className="text-xs font-semibold text-rose-700">{errorMsg}</p>}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingAct(null)}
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
                  {saving ? "Menyimpan..." : "Simpan Perubahan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
