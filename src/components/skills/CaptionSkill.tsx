"use client";
import { useState } from "react";
import { Badge, Button, Card, Field, Input, Textarea } from "../ui";
import { ResultActions, Section, SkillShell, useRun } from "./shared";

export default function CaptionSkill() {
  const [topic, setTopic] = useState("");
  const [keyword, setKeyword] = useState("");
  const { run, loading, data } = useRun<any>("caption");
  return (
    <SkillShell>
      <Field label="Tema del post"><Textarea value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="Ej: reel sobre cómo optimizar tu bio" /></Field>
      <Field label="Keyword principal (opcional)"><Input value={keyword} onChange={(e) => setKeyword(e.target.value)} placeholder="Ej: bio de instagram" /></Field>
      <Button variant="primary" block loading={loading} disabled={!topic.trim()} onClick={() => run({ topic, keyword })}>✍️ Generar caption SEO</Button>
      {data && (
        <div className="animate-slide-up">
          <Section title="Gancho (visible antes del «más»)"><Card className="border-brand-500/40 text-[17px] font-bold leading-snug">{data.hook}<div className="mt-2 text-xs font-normal text-zinc-500">{data.hook?.length ?? 0} caracteres · ideal ≤ 125</div></Card></Section>
          <Section title="Cuerpo escaneable"><Card><p className="whitespace-pre-wrap text-[15px] leading-relaxed">{data.body}</p></Card></Section>
          <Section title="Keywords SEO"><div className="flex flex-wrap gap-2">{(data.keywords ?? []).map((k: string) => <Badge key={k} tone="green">{k}</Badge>)}</div></Section>
          <Section title="CTA"><Card className="text-[15px]">{data.cta}</Card></Section>
          {data.hashtags?.length > 0 && <p className="mt-3 text-sm text-zinc-400">{data.hashtags.join(" ")}</p>}
          <ResultActions text={data.full || `${data.hook}\n\n${data.body}\n\n${data.cta}`} save={{ skill_type: "caption", title: data.title || topic.slice(0, 60), raw: data }} />
        </div>
      )}
    </SkillShell>
  );
}
