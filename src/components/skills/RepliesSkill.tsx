"use client";
import { useState } from "react";
import { Badge, Button, Card, Field, Input, Textarea } from "../ui";
import { useApp } from "../AppContext";
import { SkillShell, useRun } from "./shared";

const TONE: Record<string, "violet" | "green" | "amber" | "pink"> = { Pregunta: "violet", Lead: "green", "Palabra clave": "amber", Comunidad: "pink" };
const ICON: Record<string, string> = { Pregunta: "❓", Lead: "🔥", "Palabra clave": "🔑", Comunidad: "🤝" };

export default function RepliesSkill() {
  const [comments, setComments] = useState("");
  const [keyword, setKeyword] = useState("");
  const { run, loading, data } = useRun<any>("reply");
  const { copy } = useApp();
  const counts = data ? (data.items as any[]).reduce((a, i) => ({ ...a, [i.category]: (a[i.category] ?? 0) + 1 }), {} as Record<string, number>) : {};
  return (
    <SkillShell>
      <Field label="Comentarios pegados" hint="uno por línea"><Textarea className="min-h-[140px]" value={comments} onChange={(e) => setComments(e.target.value)} placeholder={"¿Cuánto cuesta?\nQUIERO\nQué buen contenido 🔥\n¿Sirve para tiendas online?"} /></Field>
      <Field label="Palabra clave de tu CTA" hint="opcional"><Input value={keyword} onChange={(e) => setKeyword(e.target.value)} placeholder="QUIERO" /></Field>
      <Button variant="primary" block loading={loading} disabled={!comments.trim()} onClick={() => run({ comments, keyword })}>🗂️ Clasificar y responder</Button>
      {data && (
        <div className="animate-slide-up space-y-3">
          <div className="flex flex-wrap gap-2">{Object.entries(counts).map(([k, v]) => <Badge key={k} tone={TONE[k] ?? "zinc" as any}>{ICON[k]} {k}: {v as number}</Badge>)}</div>
          {data.items.map((it: any, i: number) => (
            <Card key={i}>
              <div className="flex items-start justify-between gap-2"><p className="text-sm italic text-zinc-400">“{it.original}”</p><Badge tone={TONE[it.category] ?? "pink"}>{ICON[it.category]} {it.category}</Badge></div>
              <p className="mt-2 text-[15px] leading-relaxed">{it.reply}</p>
              <p className="mt-2 text-xs text-zinc-500">➡️ {it.next_action}</p>
              <Button className="mt-2" size="sm" variant="soft" onClick={() => copy(it.reply)}>📋 Copiar respuesta</Button>
            </Card>
          ))}
        </div>
      )}
    </SkillShell>
  );
}
