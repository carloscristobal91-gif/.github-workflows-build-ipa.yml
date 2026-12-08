"use client";
import { useState } from "react";
import { Badge, Button, Card, Field, Input, Textarea } from "../ui";
import { useApp } from "../AppContext";
import { ResultActions, SkillShell, useRun } from "./shared";

export default function CommentsSkill() {
  const [account, setAccount] = useState("");
  const [post, setPost] = useState("");
  const { run, loading, data } = useRun<any>("comment");
  const { copy } = useApp();
  return (
    <SkillShell>
      <Field label="Cuenta grande del nicho"><Input value={account} onChange={(e) => setAccount(e.target.value)} placeholder="@cuentareferente" /></Field>
      <Field label="¿De qué trata su publicación?"><Textarea value={post} onChange={(e) => setPost(e.target.value)} placeholder="Resume el tema o pega el texto del post…" /></Field>
      <Button variant="primary" block loading={loading} disabled={!post.trim()} onClick={() => run({ account, post })}>💬 Generar 3 comentarios</Button>
      {data && (
        <div className="animate-slide-up space-y-3">
          {data.comments.map((c: any, i: number) => (
            <Card key={i}>
              <Badge tone="violet">{c.angle}</Badge>
              <p className="mt-2 text-[15px] leading-relaxed">{c.text}</p>
              <Button className="mt-3" size="sm" variant="soft" onClick={() => copy(c.text)}>📋 Copiar</Button>
            </Card>
          ))}
          {data.tip && <p className="rounded-xl bg-ink-800 p-3 text-sm text-zinc-300">💡 {data.tip}</p>}
          <ResultActions text={data.comments.map((c: any) => c.text).join("\n\n")} save={{ skill_type: "comment", title: `Comentarios · ${account || post.slice(0, 30)}`, raw: data }} />
        </div>
      )}
    </SkillShell>
  );
}
