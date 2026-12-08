"use client";
import { useState } from "react";
import { Button, Card, Field, Textarea } from "../ui";
import { useApp } from "../AppContext";
import { SkillShell, useRun } from "./shared";

export default function HumanizerSkill() {
  const [text, setText] = useState("");
  const { run, loading, data } = useRun<{ text: string; changes: string[] }>("human");
  const { copy } = useApp();
  return (
    <SkillShell>
      <Field label="Texto a humanizar" hint="Respeta tus palabras prohibidas"><Textarea className="min-h-[160px]" value={text} onChange={(e) => setText(e.target.value)} placeholder="Pega aquí un guion, caption o DM que suene a IA…" /></Field>
      <Button variant="primary" block loading={loading} disabled={!text.trim()} onClick={() => run({ text })}>✨ Humanizar</Button>
      {data && (
        <Card className="animate-slide-up border-emerald-500/30 bg-emerald-500/5">
          <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-emerald-300">Resultado</div>
          <p className="whitespace-pre-wrap text-[15px] leading-relaxed">{data.text}</p>
          {data.changes?.length > 0 && <ul className="mt-3 list-disc space-y-1 pl-5 text-xs text-zinc-400">{data.changes.map((c, i) => <li key={i}>{c}</li>)}</ul>}
          <div className="mt-3 grid grid-cols-2 gap-2"><Button onClick={() => copy(data.text)}>📋 Copiar</Button><Button variant="ghost" onClick={() => setText(data.text)}>↩︎ Usar como entrada</Button></div>
        </Card>
      )}
    </SkillShell>
  );
}
