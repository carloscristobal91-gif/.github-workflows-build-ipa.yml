"use client";
import { useEffect, useRef, useState } from "react";
import { haptic } from "@/lib/native";
import { VoiceRecorder } from "@/lib/media";
import { blobToBase64 } from "@/lib/native";
import Teleprompter from "./Teleprompter";
import type { ContentItem, PipelineEvent, PipelineResult, PipelineStep, ViralOutlier, WeeklyPlan } from "@/lib/types";
import { addDays, DAY_NAMES, mondayOf, timeAgo } from "@/lib/utils";
import { reelToText } from "@/lib/reel";
import { useApp } from "./AppContext";
import { Badge, Button, Card, Field, ScoreRing, Sheet, Textarea } from "./ui";

const DEFAULT_CHECK = {
  pre: [{ t: "15 min antes: comenta en 5 cuentas de tu nicho", done: false }, { t: "Responde stories y DMs pendientes", done: false }],
  post: [{ t: "15 min después: responde todos los comentarios", done: false }, { t: "Comparte el post en stories", done: false }],
};

export default function HomeTab({ goBrand, goCreate }: { goBrand: () => void; goCreate: () => void }) {
  const { agent, store, brand, toast, saveContent, agentInfo, dataVersion, bump, copy, openSettings, openStudio } = useApp();
  const [idea, setIdea] = useState("");
  const [outliers, setOutliers] = useState<ViralOutlier[]>([]);
  const [outlierText, setOutlierText] = useState<string | null>(null);
  const [steps, setSteps] = useState<PipelineStep[]>([]);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<PipelineResult | null>(null);
  const [savedItem, setSavedItem] = useState<ContentItem | null>(null);
  const [assignOpen, setAssignOpen] = useState(false);
  const [plans, setPlans] = useState<WeeklyPlan[]>([]);
  const [stats, setStats] = useState({ content: 0, outliers: 0, planned: 0 });
  const week = mondayOf();
  const [tele, setTele] = useState(false);
  const [recording, setRecording] = useState(false);
  const [secs, setSecs] = useState(0);
  const [transcribing, setTranscribing] = useState(false);
  const recRef = useRef<VoiceRecorder | null>(null);

  useEffect(() => {
    if (!recording) return;
    const id = setInterval(() => setSecs((x) => x + 1), 1000);
    return () => clearInterval(id);
  }, [recording]);
  useEffect(() => () => recRef.current?.cancel(), []);

  /** Dictado: graba → transcribe (Gemini/OpenAI) → lanza el flujo completo con la idea dictada. */
  const toggleRecord = async () => {
    if (!recording) {
      if (!VoiceRecorder.supported()) { toast("Este dispositivo no permite grabar audio", "err"); return; }
      try {
        const r = new VoiceRecorder();
        await r.start();
        recRef.current = r; setSecs(0); setRecording(true); haptic.heavy();
      } catch { toast("Permiso de micrófono denegado", "err"); }
      return;
    }
    setRecording(false); setTranscribing(true); haptic.tap();
    try {
      const { blob, mime } = await recRef.current!.stop();
      if (blob.size < 1500) throw new Error("No se oyó nada. Mantén pulsado un poco más y habla cerca del micrófono.");
      const d = await agent.run<{ transcript: string }>("transcribe", { mime, data: await blobToBase64(blob) });
      if (!d.transcript?.trim()) throw new Error("No pude transcribir el audio");
      setIdea(d.transcript.trim()); setOutlierText(null);
      toast("Idea transcrita · generando guion…", "info");
      setTranscribing(false);
      await launch(d.transcript.trim());
    } catch (e: any) { toast(e.message || "Error al transcribir", "err"); } finally { setTranscribing(false); }
  };

  useEffect(() => {
    (async () => {
      const [o, c, p] = await Promise.all([
        store.list<ViralOutlier>("viral_outliers", { order: "outlier_ratio", limit: 5 }),
        store.list<ContentItem>("content_library", {}),
        store.list<WeeklyPlan>("weekly_plans", { eq: { week_start_date: week } }),
      ]);
      setOutliers(o);
      setPlans(p);
      setStats({ content: c.length, outliers: o.length, planned: p.filter((x) => x.content_id).length });
    })().catch(() => {});
  }, [store, dataVersion, week]);

  const brandDone = brand ? [brand.niche, brand.target_audience, brand.main_offer, brand.tone_of_voice].filter(Boolean).length : 0;

  const launch = async (text: string = idea) => {
    setRunning(true); setResult(null); setSavedItem(null); setSteps([]);
    const onEvent = async (e: PipelineEvent) => {
      if (e.type === "step") setSteps((prev) => { const i = prev.findIndex((s) => s.id === e.step.id); return i < 0 ? [...prev, e.step] : prev.map((s, j) => (j === i ? e.step : s)); });
      if (e.type === "error") toast(e.error, "err");
      if (e.type === "done") {
        haptic.success();
        setResult(e.result);
        // 5) Guarda todo el paquete unido en content_library
        const row = await saveContent({
          skill_type: "reel",
          title: e.result.title,
          raw_output: { reel: e.result.reel, caption: e.result.caption, hook_attempts: e.result.hook_attempts, human_changes: e.result.human_changes, idea: e.result.idea, pipeline: true, hook: e.result.reel?.hook },
          humanized_output: `${e.result.humanized}\n\n— CAPTION —\n${e.result.caption.full ?? ""}`,
          hook_score: e.result.hook_score,
          status: "draft",
        });
        setSavedItem(row);
      }
    };
    try { await agent.pipeline({ idea: text, outlier: outlierText }, onEvent); }
    catch (e: any) { toast(e.message, "err"); }
    finally { setRunning(false); }
  };

  const freeDays = DAY_NAMES.map((n, i) => ({ n, i })).filter(({ i }) => !plans.find((p) => p.day_of_week === i && p.content_id));

  const assign = async (day: number) => {
    if (!savedItem || !result) return;
    try {
      const existing = plans.find((p) => p.day_of_week === day);
      const patch = { format: "Reel", topic: result.title, content_id: savedItem.id, best_time: existing?.best_time ?? "19:00", engagement_checklist: existing?.engagement_checklist && Object.keys(existing.engagement_checklist).length ? existing.engagement_checklist : DEFAULT_CHECK };
      if (existing) await store.update("weekly_plans", existing.id, patch);
      else await store.insert("weekly_plans", { week_start_date: week, day_of_week: day, ...patch });
      await store.update("content_library", savedItem.id, { status: "scheduled" });
      toast(`Programado el ${DAY_NAMES[day]} (${addDays(week, day).slice(5)})`);
      setAssignOpen(false);
      bump();
    } catch (e: any) { toast(e.message, "err"); }
  };

  return (
    <div className="animate-fade-in space-y-5">
      <div>
        <div className="flex items-start justify-between gap-2">
          <div><p className="text-sm text-zinc-400">Hola 👋</p><h1 className="text-2xl font-extrabold">Tu agente de crecimiento</h1></div>
          <button onClick={openSettings} aria-label="Ajustes de Motor IA" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-ink-800 text-xl active:bg-ink-700">⚙️</button>
        </div>
        {agentInfo && <button onClick={openSettings} className="mt-2 min-h-[44px] text-left"><Badge tone={agentInfo.demo ? "amber" : "green"}>{agentInfo.demo ? "Modo demo · toca para configurar tu motor IA" : `IA: ${agentInfo.provider} · ${agentInfo.model}`}</Badge></button>}
      </div>

      {brandDone < 4 && (
        <Card onClick={goBrand} className="border-amber-500/40 bg-amber-500/5">
          <div className="flex items-center gap-3"><span className="text-2xl">🧠</span><div className="flex-1"><div className="font-semibold">Configura la memoria de tu marca</div><div className="text-[13px] text-zinc-400">El agente la usa en cada tarea ({brandDone}/4 campos). Tarda 2 minutos.</div></div><span>→</span></div>
        </Card>
      )}

      <div className="grid grid-cols-3 gap-2 text-center">
        {[["Biblioteca", stats.content], ["Outliers", stats.outliers], ["Esta semana", stats.planned + "/7"]].map(([l, v]) => (
          <Card key={String(l)} className="p-3"><div className="text-xl font-extrabold">{v}</div><div className="text-[11px] text-zinc-400">{l}</div></Card>
        ))}
      </div>

      <Card className="border-brand-500/40 bg-gradient-to-b from-ink-800 to-ink-900">
        <div className="mb-1 flex items-center gap-2"><span className="text-xl">⚡</span><h2 className="text-lg font-bold">Flujo completo · 1 click</h2></div>
        <p className="mb-3 text-[13px] text-zinc-400">Reel → autoevaluación de hook (reescribe si &lt; 8) → humanizador → caption SEO → biblioteca.</p>
        <div className="mb-2 flex items-center gap-2">
          <button onClick={toggleRecord} disabled={running || transcribing} aria-label={recording ? "Detener grabación" : "Dictar idea por voz"} className={`flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border text-sm font-semibold disabled:opacity-50 ${recording ? "animate-pulse border-red-500 bg-red-500/15 text-red-300" : "border-ink-600 bg-ink-800"}`}>
            {transcribing ? <><span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" /> Transcribiendo…</> : recording ? `⏹ Detener · ${String(Math.floor(secs / 60)).padStart(2, "0")}:${String(secs % 60).padStart(2, "0")}` : "🎙️ Dictar idea por voz"}
          </button>
        </div>
        <Field label="Idea">
          <Textarea value={idea} onChange={(e) => { setIdea(e.target.value); setOutlierText(null); }} placeholder="Ej: por qué tu bio no convierte" />
        </Field>
        {outliers.length > 0 && (
          <div className="mt-3">
            <div className="mb-1.5 text-xs text-zinc-400">…o parte de un outlier detectado:</div>
            <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" style={{ scrollbarWidth: "none" }}>
              {outliers.map((o) => (
                <button key={o.id} onClick={() => { setIdea(o.adapted_idea || o.reel_topic); setOutlierText(`${o.competitor_handle}: ${o.reel_topic} (${Number(o.outlier_ratio).toFixed(1)}×)`); }} className="min-h-[44px] shrink-0 rounded-xl border border-ink-600 bg-ink-800 px-3 text-left text-xs active:bg-ink-700">
                  <div className="font-semibold">{o.reel_topic.slice(0, 26)}</div><div className="text-emerald-300">{Number(o.outlier_ratio).toFixed(1)}× · {o.competitor_handle}</div>
                </button>
              ))}
            </div>
          </div>
        )}
        <Button className="mt-4" variant="primary" block loading={running} disabled={!idea.trim()} onClick={() => launch()}>🚀 Ejecutar flujo completo</Button>

        {steps.length > 0 && (
          <ol className="mt-4 space-y-2" aria-label="Progreso del flujo">
            {steps.map((s) => (
              <li key={s.id} className="flex items-start gap-3 text-sm">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px]">{s.status === "done" ? "✅" : s.status === "running" ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-brand-400 border-t-transparent" /> : s.status === "skipped" ? "⏭️" : "⚪"}</span>
                <div><div className={s.status === "pending" ? "text-zinc-500" : "text-zinc-100"}>{s.label}</div>{s.detail && <div className="text-xs text-zinc-400">{s.detail}</div>}</div>
              </li>
            ))}
          </ol>
        )}
      </Card>

      {result && (
        <div className="animate-slide-up space-y-3">
          <Card className="border-emerald-500/40">
            <div className="flex items-center gap-3"><ScoreRing score={result.hook_score} label="Hook final" /><div className="min-w-0"><div className="text-xs font-bold uppercase text-emerald-300">Paquete listo {savedItem && "· guardado ✓"}</div><div className="font-bold leading-snug">{result.reel.hook?.text}</div></div></div>
            {result.hook_attempts.length > 1 && <p className="mt-2 text-xs text-zinc-400">Evolución del hook: {result.hook_attempts.map((a) => `${a.score}/10`).join(" → ")}</p>}
          </Card>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="ghost" onClick={() => setTele(true)}>🎙️ Modo Teleprompter</Button>
            <Button variant="primary" onClick={() => openStudio({ reel: { ...result.reel, title: result.title, caption: result.caption?.full } })}>🎬 Montar Reel con IA</Button>
          </div>
          <Teleprompter open={tele} onClose={() => setTele(false)} title={result.title} segments={(result.reel.script ?? []).map((x: any) => ({ t: x.t, voice: x.voice }))} />
          <Card><div className="mb-1 text-xs font-bold uppercase text-zinc-400">Guion humanizado</div><p className="whitespace-pre-wrap text-[15px] leading-relaxed">{result.humanized}</p><Button className="mt-2" size="sm" variant="soft" onClick={() => copy(result.humanized)}>📋 Copiar guion</Button></Card>
          <Card><div className="mb-1 text-xs font-bold uppercase text-zinc-400">Caption SEO</div><p className="whitespace-pre-wrap text-[15px] leading-relaxed">{result.caption.full}</p><Button className="mt-2" size="sm" variant="soft" onClick={() => copy(result.caption.full ?? "")}>📋 Copiar caption</Button></Card>
          <Button variant="primary" block disabled={!savedItem} onClick={() => setAssignOpen(true)}>📅 Asignar a un día de la semana</Button>
        </div>
      )}

      <Card onClick={goCreate} className="flex items-center gap-3"><span className="text-2xl">🧰</span><div className="flex-1"><div className="font-semibold">Todas las skills</div><div className="text-[13px] text-zinc-400">Reels, carruseles, stories, auditorías, DMs…</div></div><span>→</span></Card>

      <Sheet open={assignOpen} onClose={() => setAssignOpen(false)} title="Elige un día libre">
        {freeDays.length === 0 ? <p className="text-sm text-zinc-400">Esta semana ya está completa.</p> : (
          <div className="grid grid-cols-2 gap-2">{freeDays.map(({ n, i }) => <Button key={i} variant="soft" onClick={() => assign(i)}>{n}<span className="text-xs text-zinc-400">{addDays(week, i).slice(5).split("-").reverse().join("/")}</span></Button>)}</div>
        )}
      </Sheet>
    </div>
  );
}
