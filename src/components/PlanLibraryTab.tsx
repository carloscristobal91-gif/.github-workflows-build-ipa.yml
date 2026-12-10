"use client";
import { useEffect, useMemo, useState } from "react";
import { contentToText, TYPE_META } from "@/lib/contentText";
import { reelToText } from "@/lib/reel";
import type { ContentItem, ContentStatus, EngagementChecklist, WeeklyPlan } from "@/lib/types";
import { addDays, cn, DAY_NAMES, dayLabel, mondayOf, timeAgo } from "@/lib/utils";
import { haptic } from "@/lib/native";
import { cancelAllPlanNotifications, ensureNotifyPermission, loadNotifyPref, saveNotifyPref, syncPlanNotifications } from "@/lib/notify";
import Teleprompter from "./Teleprompter";
import { useApp } from "./AppContext";
import { Badge, Button, Card, Chip, Empty, Field, Input, ScoreRing, Sheet } from "./ui";

const FORMATS = ["Reel", "Carrusel", "Story", "Post", "Live"];
const STATUSES: { v: ContentStatus; label: string; tone: "zinc" | "amber" | "violet" | "green" }[] = [
  { v: "idea", label: "Idea", tone: "zinc" }, { v: "draft", label: "Borrador", tone: "amber" }, { v: "scheduled", label: "Programado", tone: "violet" }, { v: "published", label: "Publicado", tone: "green" },
];
export const DEFAULT_CHECKLIST: EngagementChecklist = {
  pre: [{ t: "15 min antes: comenta en 5 cuentas de tu nicho", done: false }, { t: "Responde stories y DMs pendientes", done: false }],
  post: [{ t: "15 min después: responde todos los comentarios", done: false }, { t: "Comparte el post en tus stories", done: false }],
};
/** Copy & SEO guardado junto al contenido (caption SEO del pipeline o generado al adjuntar). */
export const captionOf = (raw: any): string | undefined => raw?.seo_caption?.full ?? (typeof raw?.seo_caption === "string" ? raw.seo_caption : undefined) ?? raw?.caption?.full ?? (typeof raw?.caption === "string" ? raw.caption : undefined);
const hasList = (c: any): c is EngagementChecklist => !!c && Array.isArray(c.pre);

export default function PlanLibraryTab() {
  const [tab, setTab] = useState<"plan" | "lib">("plan");
  return (
    <div className="animate-fade-in">
      <div className="mb-4 grid grid-cols-2 gap-1 rounded-xl bg-ink-800 p-1">
        {([["plan", "📅 Plan semanal"], ["lib", "📚 Biblioteca"]] as const).map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} className={cn("min-h-[44px] rounded-lg text-sm font-semibold", tab === k ? "bg-ink-600" : "text-zinc-400")}>{l}</button>
        ))}
      </div>
      {tab === "plan" ? <Planner /> : <Library />}
    </div>
  );
}

/* ─────────────────────────  Planificador  ───────────────────────── */
function Planner() {
  const { store, agent, toast, dataVersion, bump, openStudio } = useApp();
  const [studioBusy, setStudioBusy] = useState<number | null>(null);
  const [week, setWeek] = useState(mondayOf());
  const [plans, setPlans] = useState<WeeklyPlan[]>([]);
  const [lib, setLib] = useState<ContentItem[]>([]);
  const [edit, setEdit] = useState<number | null>(null);
  const [draft, setDraft] = useState<{ format: string; topic: string; best_time: string; content_id: string | null; checklist: EngagementChecklist }>({ format: "Reel", topic: "", best_time: "19:00", content_id: null, checklist: DEFAULT_CHECKLIST });
  const [busy, setBusy] = useState(false);
  const [notify, setNotify] = useState(false);

  useEffect(() => { loadNotifyPref().then(setNotify); }, []);
  // Mantiene sincronizadas las notificaciones locales con el plan visible (30 min antes de cada franja).
  useEffect(() => { if (notify) syncPlanNotifications(week, plans).catch(() => {}); }, [notify, week, plans]);

  const toggleNotify = async () => {
    haptic.tap();
    if (notify) { setNotify(false); await saveNotifyPref(false); await cancelAllPlanNotifications(); toast("Recordatorios desactivados", "info"); return; }
    if (!(await ensureNotifyPermission())) { toast("Permiso de notificaciones denegado. Actívalo en Ajustes del sistema.", "err"); return; }
    setNotify(true); await saveNotifyPref(true);
    try { const n = await syncPlanNotifications(week, plans); toast(n ? `${n} recordatorio(s) programado(s) · 30 min antes` : "Activado. Se programarán al planificar días con hora futura", "info"); } catch (e: any) { toast(e.message, "err"); }
  };

  useEffect(() => {
    store.list<WeeklyPlan>("weekly_plans", { eq: { week_start_date: week } }).then(setPlans).catch((e) => toast(e.message, "err"));
    store.list<ContentItem>("content_library", { order: "created_at" }).then(setLib).catch(() => {});
  }, [store, week, dataVersion, toast]);

  const byDay = useMemo(() => Object.fromEntries(plans.map((p) => [p.day_of_week, p])), [plans]);
  const openDay = (d: number) => {
    const p = byDay[d];
    setDraft({ format: p?.format ?? "Reel", topic: p?.topic ?? "", best_time: p?.best_time ?? "19:00", content_id: p?.content_id ?? null, checklist: hasList(p?.engagement_checklist) ? (p!.engagement_checklist as EngagementChecklist) : DEFAULT_CHECKLIST });
    setEdit(d);
  };

  const saveDay = async () => {
    if (edit === null) return;
    const row = { format: draft.format, topic: draft.topic, best_time: draft.best_time, content_id: draft.content_id, engagement_checklist: draft.checklist };
    try {
      const p = byDay[edit];
      if (p) await store.update("weekly_plans", p.id, row); else await store.insert("weekly_plans", { week_start_date: week, day_of_week: edit, ...row });
      if (draft.content_id) await store.update("content_library", draft.content_id, { status: "scheduled" });
      toast("Día guardado"); setEdit(null); bump();
    } catch (e: any) { toast(e.message, "err"); }
  };
  /** Abre el slot en 🎬 Estudio de Vídeo / Reels: monta el guion del contenido (o lo genera) y permite adjuntar el .mp4 + Copy & SEO a este día. */
  const openInStudio = async (d: number, src: { format: string; topic: string; best_time: string; content_id: string | null; checklist: EngagementChecklist }) => {
    setStudioBusy(d);
    try {
      let content = src.content_id ? lib.find((c) => c.id === src.content_id) ?? null : null;
      if (!content || content.skill_type !== "reel") {
        if (!src.topic.trim()) throw new Error("Escribe un tema para el reel de este día");
        const reel = await agent.run<any>("reel", { idea: src.topic });
        content = await store.insert<ContentItem>("content_library", { skill_type: "reel", title: reel.title || src.topic.slice(0, 60), raw_output: reel, humanized_output: null, hook_score: Number(reel.hook_score) || null, status: "draft" });
      }
      const row = { format: "Reel", topic: src.topic || content.title, best_time: src.best_time, content_id: content.id, engagement_checklist: src.checklist };
      const p = byDay[d];
      if (p) await store.update("weekly_plans", p.id, row); else await store.insert("weekly_plans", { week_start_date: week, day_of_week: d, ...row });
      const cid = content.id;
      const raw: any = content.raw_output ?? {};
      const reel = raw.reel ?? raw;
      await openStudio({
        reel,
        attach: {
          label: `${DAY_NAMES[d]} ${addDays(week, d).slice(8)}`,
          caption: captionOf(raw),
          onAttach: async (v) => {
            let seo = raw.seo_caption;
            if (!captionOf(raw)) seo = await agent.run<any>("caption", { topic: src.topic || content!.title, script: reelToText(reel) }); // Copy & SEO del día
            await store.update("content_library", cid, { raw_output: { ...raw, video: { id: v.videoId, name: v.name, seconds: v.seconds ?? null, attached_at: new Date().toISOString() }, ...(seo ? { seo_caption: seo } : {}) }, status: "scheduled" });
            bump();
          },
        },
      });
      setEdit(null); bump();
    } catch (e: any) { toast(e.message, "err"); } finally { setStudioBusy(null); }
  };
  const clearDay = async () => {
    const p = edit !== null ? byDay[edit] : null;
    if (p) { try { await store.remove("weekly_plans", p.id); toast("Día vaciado"); bump(); } catch (e: any) { toast(e.message, "err"); } }
    setEdit(null);
  };
  const toggle = async (p: WeeklyPlan, group: "pre" | "post", i: number) => {
    const cl = (hasList(p.engagement_checklist) ? p.engagement_checklist : DEFAULT_CHECKLIST) as EngagementChecklist;
    const next = { ...cl, [group]: cl[group].map((it, j) => (j === i ? { ...it, done: !it.done } : it)) };
    setPlans(plans.map((x) => (x.id === p.id ? { ...x, engagement_checklist: next } : x)));
    try { await store.update("weekly_plans", p.id, { engagement_checklist: next }); } catch (e: any) { toast(e.message, "err"); bump(); }
  };

  const suggest = async () => {
    setBusy(true);
    try {
      const d = await agent.run<{ days: any[] }>("plan", { week_start: week });
      let n = 0;
      for (const day of d.days ?? []) {
        const dow = Number(day.day_of_week);
        if (!(dow >= 0 && dow <= 6) || byDay[dow]) continue; // solo rellena días libres
        await store.insert("weekly_plans", { week_start_date: week, day_of_week: dow, format: day.format, topic: day.topic, best_time: day.best_time, engagement_checklist: DEFAULT_CHECKLIST, content_id: null });
        n++;
      }
      toast(n ? `${n} días propuestos` : "No había días libres", n ? "ok" : "info"); bump();
    } catch (e: any) { toast(e.message, "err"); } finally { setBusy(false); }
  };

  const today = (new Date().getDay() + 6) % 7;
  const isThisWeek = week === mondayOf();

  return (
    <>
      <div className="mb-3 flex items-center justify-between">
        <button onClick={() => setWeek(addDays(week, -7))} aria-label="Semana anterior" className="h-11 w-11 rounded-xl bg-ink-800 text-lg">‹</button>
        <div className="text-center"><div className="font-bold">{dayLabel(week)} – {dayLabel(addDays(week, 6))}</div><div className="text-xs text-zinc-500">{isThisWeek ? "Esta semana" : "Semana"}</div></div>
        <button onClick={() => setWeek(addDays(week, 7))} aria-label="Semana siguiente" className="h-11 w-11 rounded-xl bg-ink-800 text-lg">›</button>
      </div>
      <label className="mb-3 flex min-h-[44px] cursor-pointer items-center justify-between gap-3 rounded-2xl border border-ink-700 bg-ink-900 px-4 py-2">
        <span><span className="block text-sm font-semibold">🔔 Notificarme en el móvil</span><span className="block text-xs text-zinc-400">Aviso 30 min antes de cada franja horaria</span></span>
        <button type="button" role="switch" aria-checked={notify} onClick={toggleNotify} className={cn("relative h-8 w-14 shrink-0 rounded-full transition", notify ? "bg-ig-gradient" : "bg-ink-600")}><span className={cn("absolute top-1 h-6 w-6 rounded-full bg-white transition-all", notify ? "left-7" : "left-1")} /></button>
      </label>
      <Button variant="soft" block loading={busy} onClick={suggest} className="mb-3">🪄 Proponer días libres con IA</Button>

      <div className="space-y-2">
        {DAY_NAMES.map((name, d) => {
          const p = byDay[d];
          const cl = p && hasList(p.engagement_checklist) ? p.engagement_checklist : null;
          const total = cl ? cl.pre.length + cl.post.length : 0;
          const done = cl ? [...cl.pre, ...cl.post].filter((x) => x.done).length : 0;
          const linked = p?.content_id ? lib.find((c) => c.id === p.content_id) : null;
          return (
            <Card key={d} className={cn("p-3", isThisWeek && d === today && "border-brand-500/60")}>
              <button className="flex min-h-[44px] w-full items-center gap-3 text-left" onClick={() => openDay(d)}>
                <div className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl bg-ink-800"><span className="text-[11px] text-zinc-400">{name.slice(0, 3)}</span><span className="text-sm font-bold">{addDays(week, d).slice(8)}</span></div>
                <div className="min-w-0 flex-1">
                  {p ? (<><div className="flex items-center gap-2"><Badge tone="violet">{p.format}</Badge>{p.best_time && <span className="text-xs text-zinc-400">⏰ {p.best_time}</span>}{linked && <Badge tone="green">📎 contenido</Badge>}</div><div className="mt-1 truncate text-sm">{p.topic || "Sin tema"}</div></>) : <span className="text-sm text-zinc-500">＋ Día libre — toca para planificar</span>}
                </div>
                {total > 0 && <span className="text-xs text-zinc-400">{done}/{total}</span>}
              </button>
              {p && (p.format === "Reel" || linked?.skill_type === "reel") && (
                <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-ink-700 pt-2">
                  {linked?.raw_output?.video ? (
                    <>
                      <Badge tone="green">🎞️ Vídeo adjunto</Badge>
                      <Button size="sm" variant="soft" onClick={() => openStudio({ reviewVideoId: linked.raw_output.video.id })}>▶ Ver / Guardar</Button>
                    </>
                  ) : null}
                  <Button size="sm" variant="primary" loading={studioBusy === d} onClick={() => openInStudio(d, { format: p.format ?? "Reel", topic: p.topic ?? "", best_time: p.best_time ?? "19:00", content_id: p.content_id, checklist: hasList(p.engagement_checklist) ? (p.engagement_checklist as EngagementChecklist) : DEFAULT_CHECKLIST })}>🎬 {linked?.raw_output?.video ? "Rehacer en Estudio" : "Abrir en Estudio de Vídeo"}</Button>
                </div>
              )}
              {p && cl && (
                <div className="mt-2 grid gap-1 border-t border-ink-700 pt-2">
                  {(["pre", "post"] as const).flatMap((g) => cl[g].map((it, i) => (
                    <label key={g + i} className="flex min-h-[44px] items-center gap-3 text-[13px]">
                      <input type="checkbox" className="h-5 w-5 accent-fuchsia-500" checked={it.done} onChange={() => toggle(p, g, i)} />
                      <span className={it.done ? "text-zinc-500 line-through" : "text-zinc-300"}>{it.t}</span>
                    </label>
                  )))}
                </div>
              )}
            </Card>
          );
        })}
      </div>

      <Sheet open={edit !== null} onClose={() => setEdit(null)} title={edit !== null ? `${DAY_NAMES[edit]} ${addDays(week, edit).slice(8)}` : ""}>
        <div className="space-y-4">
          <div><div className="mb-1.5 text-[13px] font-medium text-zinc-300">Formato</div><div className="flex flex-wrap gap-2">{FORMATS.map((f) => <Chip key={f} active={draft.format === f} onClick={() => setDraft({ ...draft, format: f })}>{f}</Chip>)}</div></div>
          <Field label="Tema"><Input value={draft.topic} onChange={(e) => setDraft({ ...draft, topic: e.target.value })} placeholder="Ej: error común en bios" /></Field>
          <Field label="Franja horaria"><Input type="time" value={draft.best_time} onChange={(e) => setDraft({ ...draft, best_time: e.target.value })} /></Field>
          <div>
            <div className="mb-1.5 text-[13px] font-medium text-zinc-300">Contenido de la biblioteca</div>
            <select value={draft.content_id ?? ""} onChange={(e) => setDraft({ ...draft, content_id: e.target.value || null })} className="min-h-[44px] w-full rounded-xl border border-ink-600 bg-ink-800 px-3 text-[16px]">
              <option value="">— Sin asignar —</option>
              {lib.map((c) => <option key={c.id} value={c.id}>{TYPE_META[c.skill_type]?.icon} {c.title.slice(0, 40)}</option>)}
            </select>
          </div>
          {draft.format === "Reel" && edit !== null && <Button variant="soft" block loading={studioBusy === edit} onClick={() => openInStudio(edit, draft)}>🎬 Abrir en Estudio de Vídeo / Reels</Button>}
          <div className="grid grid-cols-2 gap-2"><Button variant="primary" onClick={saveDay}>Guardar</Button><Button variant="ghost" onClick={clearDay}>Vaciar día</Button></div>
        </div>
      </Sheet>
    </>
  );
}

/* ─────────────────────────  Biblioteca  ───────────────────────── */
function Library() {
  const { store, agent, toast, copy, dataVersion, bump, openStudio } = useApp();
  const [items, setItems] = useState<ContentItem[]>([]);
  const [filter, setFilter] = useState<string>("all");
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [assign, setAssign] = useState<ContentItem | null>(null);
  const [tele, setTele] = useState<ContentItem | null>(null);
  const [plans, setPlans] = useState<WeeklyPlan[]>([]);
  const week = mondayOf();

  useEffect(() => {
    store.list<ContentItem>("content_library", { order: "created_at" }).then(setItems).catch((e) => toast(e.message, "err"));
    store.list<WeeklyPlan>("weekly_plans", { eq: { week_start_date: week } }).then(setPlans).catch(() => {});
  }, [store, dataVersion, toast, week]);

  const shown = items.filter((i) => filter === "all" || i.skill_type === filter);

  const setStatus = async (c: ContentItem, status: ContentStatus) => {
    setItems(items.map((x) => (x.id === c.id ? { ...x, status } : x)));
    try { await store.update("content_library", c.id, { status }); } catch (e: any) { toast(e.message, "err"); bump(); }
  };
  const humanize = async (c: ContentItem) => {
    setBusy(c.id);
    try {
      const r = await agent.run<{ text: string }>("human", { text: contentToText({ ...c, humanized_output: null }) });
      await store.update("content_library", c.id, { humanized_output: r.text });
      toast("Versión humanizada guardada"); bump();
    } catch (e: any) { toast(e.message, "err"); } finally { setBusy(null); }
  };
  const remove = async (c: ContentItem) => {
    if (!confirm("¿Eliminar este contenido?")) return;
    try { await store.remove("content_library", c.id); toast("Eliminado"); bump(); } catch (e: any) { toast(e.message, "err"); }
  };
  const doAssign = async (day: number) => {
    if (!assign) return;
    try {
      const ex = plans.find((p) => p.day_of_week === day);
      const row = { format: TYPE_META[assign.skill_type]?.label ?? "Post", topic: assign.title, content_id: assign.id, best_time: ex?.best_time ?? "19:00", engagement_checklist: ex && hasList(ex.engagement_checklist) ? ex.engagement_checklist : DEFAULT_CHECKLIST };
      if (ex) await store.update("weekly_plans", ex.id, row); else await store.insert("weekly_plans", { week_start_date: week, day_of_week: day, ...row });
      await store.update("content_library", assign.id, { status: "scheduled" });
      toast(`Programado el ${DAY_NAMES[day]}`); setAssign(null); bump();
    } catch (e: any) { toast(e.message, "err"); }
  };
  const freeDays = DAY_NAMES.map((n, i) => ({ n, i })).filter(({ i }) => !plans.find((p) => p.day_of_week === i && p.content_id));

  return (
    <>
      <div className="-mx-4 mb-3 flex gap-2 overflow-x-auto px-4" style={{ scrollbarWidth: "none" }}>
        <Chip active={filter === "all"} onClick={() => setFilter("all")}>Todo ({items.length})</Chip>
        {Object.entries(TYPE_META).map(([k, m]) => <Chip key={k} active={filter === k} onClick={() => setFilter(k)}>{m.icon} {m.label}</Chip>)}
      </div>
      {shown.length === 0 ? <Empty icon="📚" title="Tu biblioteca está vacía">Guarda resultados desde «Crear» o ejecuta el flujo completo en Inicio.</Empty> : (
        <div className="space-y-2">
          {shown.map((c) => {
            const isOpen = open === c.id;
            const st = STATUSES.find((s) => s.v === c.status)!;
            return (
              <Card key={c.id} className="p-3">
                <button className="flex min-h-[44px] w-full items-center gap-3 text-left" onClick={() => setOpen(isOpen ? null : c.id)} aria-expanded={isOpen}>
                  <span className="text-2xl">{TYPE_META[c.skill_type]?.icon}</span>
                  <div className="min-w-0 flex-1"><div className="truncate font-semibold">{c.title}</div><div className="flex items-center gap-2 text-xs text-zinc-500"><Badge tone={st.tone}>{st.label}</Badge>{c.humanized_output && <Badge tone="green">✨ humanizado</Badge>}<span>{timeAgo(c.created_at)}</span></div></div>
                  {c.hook_score != null && <ScoreRing score={c.hook_score} size={40} label="Hook" />}
                </button>
                {isOpen && (
                  <div className="animate-fade-in mt-3 space-y-3 border-t border-ink-700 pt-3">
                    <p className="max-h-72 overflow-y-auto whitespace-pre-wrap rounded-xl bg-ink-800 p-3 text-[14px] leading-relaxed">{contentToText(c)}</p>
                    <div className="flex flex-wrap gap-1.5">{STATUSES.map((s) => <button key={s.v} onClick={() => setStatus(c, s.v)} className={cn("min-h-[44px] rounded-full border px-3 text-xs font-medium", c.status === s.v ? "border-transparent bg-ig-gradient" : "border-ink-600 text-zinc-400")}>{s.label}</button>)}</div>
                    <div className="grid grid-cols-2 gap-2">
                      <Button size="sm" onClick={() => copy(contentToText(c))}>📋 Copiar</Button>
                      <Button size="sm" loading={busy === c.id} onClick={() => humanize(c)}>✨ Humanizar</Button>
                      <Button size="sm" variant="primary" onClick={() => setAssign(c)}>📅 Programar</Button>
                      {c.skill_type === "reel" && <Button size="sm" onClick={() => setTele(c)}>🎥 Teleprompter</Button>}
                      {c.skill_type === "reel" && <Button size="sm" variant="soft" onClick={() => openStudio({ reel: c.raw_output?.reel ?? c.raw_output })}>🎬 Montar</Button>}
                      <Button size="sm" variant="danger" onClick={() => remove(c)}>🗑 Eliminar</Button>
                    </div>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
      <Teleprompter open={!!tele} onClose={() => setTele(null)} title={tele?.title} segments={((tele?.raw_output?.reel?.script ?? tele?.raw_output?.script ?? []) as any[]).map((x) => ({ t: x.t, voice: x.voice }))} />
      <Sheet open={!!assign} onClose={() => setAssign(null)} title="Programar en un día libre">
        {freeDays.length === 0 ? <p className="text-sm text-zinc-400">Esta semana ya está completa.</p> : <div className="grid grid-cols-2 gap-2">{freeDays.map(({ n, i }) => <Button key={i} variant="soft" onClick={() => doAssign(i)}>{n}</Button>)}</div>}
      </Sheet>
    </>
  );
}
