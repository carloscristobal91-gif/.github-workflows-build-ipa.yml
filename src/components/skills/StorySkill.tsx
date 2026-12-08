"use client";
import { useState } from "react";
import { Badge, Button, Card, Field, Input } from "../ui";
import { ResultActions, SkillShell, useRun } from "./shared";

const STICKER: Record<string, { icon: string; label: string; tone: "pink" | "violet" | "green" | "amber" | "zinc" }> = {
  poll: { icon: "📊", label: "Encuesta", tone: "violet" },
  question: { icon: "❓", label: "Pregunta", tone: "pink" },
  link: { icon: "🔗", label: "Enlace", tone: "green" },
  quiz: { icon: "🧠", label: "Quiz", tone: "amber" },
  slider: { icon: "😍", label: "Slider", tone: "amber" },
  none: { icon: "", label: "Sin sticker", tone: "zinc" },
};

export default function StorySkill() {
  const [topic, setTopic] = useState("");
  const [screens, setScreens] = useState(5);
  const { run, loading, data } = useRun<any>("story");
  const text = data ? data.screens.map((s: any) => `Pantalla ${s.n}: ${s.text}${s.sticker?.type !== "none" ? ` [${s.sticker.type}: ${s.sticker.label}]` : ""}`).join("\n") : "";

  return (
    <SkillShell>
      <Field label="Objetivo o tema de la secuencia"><Input value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="Ej: lanzar mi guía gratuita" /></Field>
      <Field label={`Pantallas: ${screens}`}><input type="range" min={4} max={7} value={screens} onChange={(e) => setScreens(+e.target.value)} className="h-11 w-full accent-fuchsia-500" /></Field>
      <Button variant="primary" block loading={loading} disabled={!topic.trim()} onClick={() => run({ topic, screens })}>📱 Crear secuencia</Button>
      {data && (
        <div className="animate-slide-up">
          <p className="mb-3 text-sm text-zinc-400">🎯 {data.goal}</p>
          <div className="space-y-3">
            {data.screens.map((s: any) => {
              const st = STICKER[s.sticker?.type] ?? STICKER.none;
              return (
                <Card key={s.n} className="flex gap-3">
                  <div className="flex h-24 w-14 shrink-0 flex-col items-center justify-center rounded-xl bg-ig-gradient text-lg font-extrabold">{s.n}</div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[15px] font-medium">{s.text}</p>
                    <p className="mt-1 text-xs text-zinc-400">🎥 {s.visual}</p>
                    {s.sticker?.type !== "none" && <div className="mt-2"><Badge tone={st.tone}>{st.icon} {st.label}{s.sticker?.label ? `: ${s.sticker.label}` : ""}</Badge></div>}
                  </div>
                </Card>
              );
            })}
          </div>
          <ResultActions text={text} save={{ skill_type: "story", title: data.title || topic, raw: data }} />
        </div>
      )}
    </SkillShell>
  );
}
