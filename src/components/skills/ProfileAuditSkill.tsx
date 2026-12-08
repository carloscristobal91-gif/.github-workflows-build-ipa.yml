"use client";
import { useEffect, useRef, useState } from "react";
import { filesToLLMImages } from "@/lib/media";
import { haptic } from "@/lib/native";
import { PROFILE_RUBRIC, RUBRIC_TOTAL } from "@/lib/ai/rubric";
import type { AccountAudit } from "@/lib/types";
import { timeAgo } from "@/lib/utils";
import { useApp } from "../AppContext";
import { Badge, Button, Card, Field, Input, ScoreRing, Textarea } from "../ui";
import { Section, SkillShell, useRun } from "./shared";

export default function ProfileAuditSkill() {
  const { store, toast, copy, dataVersion, bump, agent } = useApp();
  const fileRef = useRef<HTMLInputElement>(null);
  const [seeing, setSeeing] = useState(false);
  const [f, setF] = useState({ name: "", handle: "", bio: "", link: "", highlights: "" });
  const { run, loading, data } = useRun<any>("profile_audit");
  const [result, setResult] = useState<{ score: number; criteria: any[]; bios: string[]; summary: string; priorities: string[] } | null>(null);
  const [history, setHistory] = useState<AccountAudit[]>([]);
  const set = (k: keyof typeof f) => (e: any) => setF({ ...f, [k]: e.target.value });

  useEffect(() => { store.list<AccountAudit>("account_audits", { eq: { audit_type: "profile" }, order: "created_at", limit: 5 }).then(setHistory).catch(() => {}); }, [store, dataVersion]);

  const fromScreenshot = async (files: FileList | null) => {
    if (!files?.length) return;
    setSeeing(true);
    try {
      const images = await filesToLLMImages(files, 3);
      const x = await agent.run<typeof f>("profile_vision", { images });
      const next = { name: x.name ?? "", handle: x.handle ?? "", bio: x.bio ?? "", link: x.link ?? "", highlights: x.highlights ?? "" };
      if (!next.bio.trim()) { toast("No pude leer la bio en la captura. Sube una captura nítida del perfil.", "err"); return; }
      setF(next);
      toast("Perfil leído de la captura");
      await analyze(next);
    } catch (e: any) { toast(e.message, "err"); } finally { setSeeing(false); if (fileRef.current) fileRef.current.value = ""; }
  };

  const analyze = async (fields: typeof f = f) => {
    const d = await run(fields);
    if (!d) return;
    // La puntuación se calcula en código: suma de criterios acotados a su máximo (no se confía en un total del LLM).
    const criteria = PROFILE_RUBRIC.map((r) => {
      const c = (d.criteria ?? []).find((x: any) => x.id === r.id) ?? {};
      return { ...r, score: Math.max(0, Math.min(r.max, Math.round(Number(c.score) || 0))), finding: c.finding ?? "", fix: c.fix ?? "" };
    });
    const score = criteria.reduce((a, c) => a + c.score, 0);
    const res = { score, criteria, bios: (d.bios ?? []).slice(0, 3), summary: d.summary ?? "", priorities: d.top_priorities ?? [] };
    setResult(res);
    try {
      await store.insert("account_audits", { audit_type: "profile", score, input_data: fields, ai_diagnosis: { criteria, bios: res.bios, summary: res.summary, top_priorities: res.priorities } });
      haptic.success();
      toast("Auditoría guardada en tu historial");
      bump();
    } catch (e: any) { toast(e.message, "err"); }
  };

  const prev = history[0];
  const areas = ["Nombre", "Bio", "Enlace", "Destacadas"] as const;

  return (
    <SkillShell>
      <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => fromScreenshot(e.target.files)} />
      <Button variant="soft" block loading={seeing} onClick={() => fileRef.current?.click()}>📸 Analizar desde captura de pantalla</Button>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Nombre (campo)"><Input value={f.name} onChange={set("name")} placeholder="Ana | Coach de marca" /></Field>
        <Field label="@usuario"><Input value={f.handle} onChange={set("handle")} placeholder="@ana.marca" /></Field>
      </div>
      <Field label="Bio actual"><Textarea value={f.bio} onChange={set("bio")} placeholder="Pega tu bio tal cual" /></Field>
      <Field label="Enlace"><Input value={f.link} onChange={set("link")} placeholder="https://…" /></Field>
      <Field label="Destacadas" hint="nombres separados por coma"><Textarea className="min-h-[72px]" value={f.highlights} onChange={set("highlights")} placeholder="Empieza aquí, Resultados, FAQ, Cómo trabajar conmigo" /></Field>
      <Button variant="primary" block loading={loading} disabled={!f.bio.trim()} onClick={() => analyze()}>🔍 Auditar perfil</Button>

      {result && (
        <div className="animate-slide-up">
          <Card className="flex items-center gap-4 border-brand-500/40">
            <ScoreRing score={result.score} max={RUBRIC_TOTAL} size={84} label="Puntuación del perfil" />
            <div><div className="text-2xl font-extrabold">{result.score}<span className="text-base text-zinc-500">/{RUBRIC_TOTAL}</span></div>{prev && <div className="text-xs text-zinc-400">Anterior: {prev.score} ({timeAgo(prev.created_at)})</div>}<p className="mt-1 text-sm text-zinc-300">{result.summary}</p></div>
          </Card>
          {result.priorities.length > 0 && <Section title="Prioridades"><div className="flex flex-wrap gap-2">{result.priorities.map((p, i) => <Badge key={i} tone="amber">{i + 1}. {p}</Badge>)}</div></Section>}

          {areas.map((area) => (
            <Section key={area} title={`${area} · ${result.criteria.filter((c) => c.area === area).reduce((a, c) => a + c.score, 0)}/${result.criteria.filter((c) => c.area === area).reduce((a, c) => a + c.max, 0)}`}>
              <div className="space-y-2">
                {result.criteria.filter((c) => c.area === area).map((c) => (
                  <Card key={c.id} className="p-3">
                    <div className="flex items-center justify-between gap-2"><span className="text-sm font-semibold">{c.name}</span><Badge tone={c.score / c.max >= 0.7 ? "green" : c.score / c.max >= 0.4 ? "amber" : "pink"}>{c.score}/{c.max}</Badge></div>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-ink-700"><div className="h-full bg-ig-gradient" style={{ width: `${(c.score / c.max) * 100}%` }} /></div>
                    {c.finding && <p className="mt-2 text-[13px] text-zinc-300">{c.finding}</p>}
                    {c.fix && <p className="mt-1 text-[13px] text-emerald-300">→ {c.fix}</p>}
                  </Card>
                ))}
              </div>
            </Section>
          ))}

          <Section title="3 bios listas para copiar">
            <div className="space-y-2">{result.bios.map((b, i) => (
              <Card key={i}><p className="whitespace-pre-wrap text-[15px]">{b}</p><div className="mt-1 flex items-center justify-between"><span className="text-xs text-zinc-500">{b.length} caracteres (máx. 150)</span><Button size="sm" variant="soft" onClick={() => copy(b, "Bio copiada")}>📋 Copiar</Button></div></Card>
            ))}</div>
          </Section>
        </div>
      )}

      {history.length > 0 && (
        <Section title="Historial de auditorías">
          <div className="space-y-2">{history.map((h) => <Card key={h.id} className="flex items-center justify-between p-3"><span className="text-sm text-zinc-300">{new Date(h.created_at).toLocaleDateString("es")}</span><Badge tone={(h.score ?? 0) >= 70 ? "green" : "amber"}>{h.score}/100</Badge></Card>)}</div>
        </Section>
      )}
    </SkillShell>
  );
}
