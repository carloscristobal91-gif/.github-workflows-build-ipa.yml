"use client";
import { useState } from "react";
import { getFormula, HOOK_CATEGORY_LABEL } from "@/data/hookFormulas";
import { reelToText } from "@/lib/reel";
import { Badge, Button, Card, Field, Input, ScoreRing, Textarea } from "../ui";
import { ResultActions, Section, SkillShell, useRun } from "./shared";
import Teleprompter from "../Teleprompter";
import { useApp } from "../AppContext";

export default function ReelSkill({ initialIdea = "" }: { initialIdea?: string }) {
  const [idea, setIdea] = useState(initialIdea);
  const [angle, setAngle] = useState("");
  const { run, loading, data, setData } = useRun<any>("reel");
  const rewrite = useRun<any>("hook_rewrite");
  const [tried, setTried] = useState<number[]>([]);
  const [tele, setTele] = useState(false);
  const { openStudio } = useApp();
  const formula = data?.hook?.formula_id ? getFormula(Number(data.hook.formula_id)) : null;

  const improve = async () => {
    const t = data?.hook?.formula_id ? [...tried, Number(data.hook.formula_id)] : tried;
    const r = await rewrite.run({ idea, reel: data, hook: data.hook?.text, score: data.hook_score, tried: t });
    if (r) { setData(r); setTried(t); }
  };

  return (
    <SkillShell>
      <Field label="Idea o tema del reel"><Textarea value={idea} onChange={(e) => setIdea(e.target.value)} placeholder="Ej: cómo escribir una bio que convierta visitas en clientes" /></Field>
      <Field label="Ángulo (opcional)"><Input value={angle} onChange={(e) => setAngle(e.target.value)} placeholder="Ej: error común, historia personal…" /></Field>
      <Button variant="primary" block loading={loading} disabled={!idea.trim()} onClick={() => { setTried([]); run({ idea, angle }); }}>🎬 Generar guion</Button>

      {data && (
        <div className="animate-slide-up">
          <Card className="border-brand-500/40">
            <div className="flex items-start gap-3">
              <ScoreRing score={Number(data.hook_score) || 0} label="Hook" />
              <div className="min-w-0 flex-1">
                <div className="mb-1 flex flex-wrap gap-1.5"><Badge tone="violet">Hook · 0-3 s</Badge>{formula && <Badge tone="pink">#{formula.id} {formula.name} · {HOOK_CATEGORY_LABEL[formula.category]}</Badge>}</div>
                <p className="text-lg font-bold leading-snug">{data.hook?.text}</p>
                <p className="mt-1 text-xs text-zinc-400">{data.score_reason}</p>
              </div>
            </div>
            {Number(data.hook_score) < 8 && (
              <Button className="mt-3" variant="soft" block loading={rewrite.loading} onClick={improve}>🔁 Reescribir hook con otra fórmula</Button>
            )}
          </Card>

          <Section title="Guion por segundos">
            <div className="space-y-2">
              {(data.script ?? []).map((s: any, i: number) => (
                <Card key={i} className="p-3">
                  <div className="mb-1 flex items-center gap-2"><Badge>{s.t}</Badge></div>
                  <p className="text-[15px]">🎙️ {s.voice}</p>
                  {s.onscreen && <p className="mt-1 text-sm text-amber-300">🔤 {s.onscreen}</p>}
                  {s.visual && <p className="mt-1 text-xs text-zinc-400">🎥 {s.visual}</p>}
                </Card>
              ))}
            </div>
          </Section>

          <Section title="Texto en pantalla">
            <div className="flex flex-wrap gap-2">{(data.onscreen_text ?? []).map((t: string, i: number) => <span key={i} className="rounded-lg bg-ink-700 px-2.5 py-1.5 text-[13px]">{t}</span>)}</div>
          </Section>

          <Section title="Beat sheet">
            <Card className="p-0">
              {(data.beat_sheet ?? []).map((b: any, i: number) => (
                <div key={i} className="flex gap-3 border-b border-ink-700 px-4 py-3 last:border-0">
                  <div className="w-16 shrink-0 text-xs font-bold text-brand-400">{b.beat}<div className="font-normal text-zinc-500">{b.t}</div></div>
                  <div className="text-sm text-zinc-300">{b.purpose}</div>
                </div>
              ))}
            </Card>
          </Section>

          <div className="mt-4 grid grid-cols-2 gap-2">
            <Button variant="ghost" onClick={() => setTele(true)}>🎙️ Modo Teleprompter</Button>
            <Button variant="primary" onClick={() => openStudio({ reel: data })}>🎬 Montar Reel con IA</Button>
          </div>
          <Teleprompter open={tele} onClose={() => setTele(false)} segments={(data.script ?? []).map((s: any) => ({ t: s.t, voice: s.voice }))} title={data.title} />

          <ResultActions text={reelToText(data)} save={{ skill_type: "reel", title: data.title || idea.slice(0, 60), raw: data, hook_score: Number(data.hook_score) || null }} />
        </div>
      )}
    </SkillShell>
  );
}
