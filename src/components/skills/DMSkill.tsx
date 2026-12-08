"use client";
import { useState } from "react";
import { Badge, Button, Card, Field, Input, Textarea } from "../ui";
import { useApp } from "../AppContext";
import { ResultActions, SkillShell, useRun } from "./shared";

export default function DMSkill() {
  const [scenario, setScenario] = useState("");
  const [link, setLink] = useState("");
  const { run, loading, data } = useRun<any>("dm");
  const { copy } = useApp();
  return (
    <SkillShell>
      <Field label="¿Quién te escribe y por qué?"><Textarea value={scenario} onChange={(e) => setScenario(e.target.value)} placeholder="Ej: comentó la palabra GUÍA en mi reel sobre bios" /></Field>
      <Field label="Enlace u oferta a entregar" hint="opcional"><Input value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://…" /></Field>
      <Button variant="primary" block loading={loading} disabled={!scenario.trim()} onClick={() => run({ scenario, link })}>📩 Crear secuencia de DM</Button>
      {data && (
        <div className="animate-slide-up">
          <div className="relative space-y-4 border-l-2 border-ink-600 pl-4">
            {data.steps.map((s: any, i: number) => (
              <div key={i} className="relative">
                <span className="absolute -left-[25px] top-1 flex h-4 w-4 items-center justify-center rounded-full bg-ig-gradient text-[9px] font-bold">{i + 1}</span>
                <Badge tone={i === 0 ? "violet" : i === data.steps.length - 1 ? "green" : "amber"}>{s.stage}</Badge>
                <div className="mt-2 ml-auto max-w-[92%] rounded-2xl rounded-tr-sm bg-brand-600 px-4 py-3 text-[15px] leading-relaxed">{s.message}</div>
                <p className="mt-2 text-xs text-zinc-400">↳ Si responde: {s.if_reply}</p>
                {s.wait && <p className="text-xs text-zinc-500">⏱ {s.wait}</p>}
                <Button className="mt-2" size="sm" variant="soft" onClick={() => copy(s.message)}>📋 Copiar mensaje</Button>
              </div>
            ))}
          </div>
          <ResultActions text={data.steps.map((s: any) => `${s.stage}:\n${s.message}`).join("\n\n")} save={{ skill_type: "dm", title: data.title || "Secuencia DM", raw: data }} />
        </div>
      )}
    </SkillShell>
  );
}
