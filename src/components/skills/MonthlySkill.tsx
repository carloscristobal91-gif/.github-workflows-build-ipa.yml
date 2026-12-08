"use client";
import { useEffect, useState } from "react";
import type { AccountAudit } from "@/lib/types";
import { fmtNum } from "@/lib/utils";
import { useApp } from "../AppContext";
import { Badge, Button, Card, Field, Input, ScoreRing } from "../ui";
import { Section, SkillShell, useRun } from "./shared";

const METRICS = [
  { k: "reach", label: "Alcance", unit: "cuentas" },
  { k: "retention", label: "Retención media", unit: "%" },
  { k: "saves", label: "Guardados", unit: "" },
  { k: "shares", label: "Compartidos", unit: "" },
  { k: "followers", label: "Seguidores nuevos", unit: "" },
] as const;

type Key = (typeof METRICS)[number]["k"];

export default function MonthlySkill() {
  const { store, toast, dataVersion, bump } = useApp();
  const [vals, setVals] = useState<Record<Key, string>>({ reach: "", retention: "", saves: "", shares: "", followers: "" });
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const [prev, setPrev] = useState<AccountAudit | null>(null);
  const [out, setOut] = useState<{ score: number; comparison: any[]; ai: any } | null>(null);
  const { run, loading } = useRun<any>("monthly_audit");

  useEffect(() => { store.list<AccountAudit>("account_audits", { eq: { audit_type: "monthly_metrics" }, order: "created_at", limit: 1 }).then((r) => setPrev(r[0] ?? null)).catch(() => {}); }, [store, dataVersion]);

  const analyze = async () => {
    const current: Record<string, number> = {};
    METRICS.forEach((m) => (current[m.k] = Number(vals[m.k].replace(",", ".")) || 0));
    const previous = prev?.input_data?.metrics as Record<string, number> | undefined;
    // Comparativa calculada en código contra el mes anterior guardado.
    const comparison = METRICS.map((m) => {
      const p = previous?.[m.k];
      const delta = p && p > 0 ? Math.round(((current[m.k] - p) / p) * 1000) / 10 : null;
      return { metric: m.k, label: m.label, current: current[m.k], previous: p ?? null, delta_pct: delta };
    });
    const d = await run({ current: { month, ...current }, previous: previous ? { month: prev?.input_data?.month, ...previous } : null, comparison });
    if (!d) return;
    const score = Math.max(0, Math.min(100, Math.round(Number(d.score) || 0)));
    setOut({ score, comparison, ai: d });
    try {
      await store.insert("account_audits", { audit_type: "monthly_metrics", score, input_data: { month, metrics: current, comparison }, ai_diagnosis: d });
      toast("Auditoría mensual guardada");
      bump();
    } catch (e: any) { toast(e.message, "err"); }
  };

  return (
    <SkillShell>
      <Field label="Mes"><Input type="month" value={month} onChange={(e) => setMonth(e.target.value)} /></Field>
      <div className="grid grid-cols-2 gap-3">
        {METRICS.map((m) => (
          <Field key={m.k} label={m.label} hint={m.unit}><Input inputMode="decimal" value={vals[m.k]} onChange={(e) => setVals({ ...vals, [m.k]: e.target.value })} placeholder="0" /></Field>
        ))}
      </div>
      {prev ? <p className="text-xs text-zinc-400">Se comparará con el mes anterior guardado ({prev.input_data?.month ?? "—"}).</p> : <p className="text-xs text-zinc-500">Primera auditoría: no hay mes anterior con el que comparar todavía.</p>}
      <Button variant="primary" block loading={loading} disabled={!vals.reach} onClick={analyze}>📈 Analizar mes</Button>

      {out && (
        <div className="animate-slide-up">
          <Card className="flex items-center gap-4 border-brand-500/40">
            <ScoreRing score={out.score} max={100} size={72} label="Puntuación mensual" />
            <p className="text-sm text-zinc-300">{out.ai.diagnosis}</p>
          </Card>
          <Section title="Comparativa vs mes anterior">
            <Card className="p-0">
              {out.comparison.map((c) => (
                <div key={c.metric} className="flex items-center justify-between border-b border-ink-700 px-4 py-3 last:border-0">
                  <div><div className="text-sm font-medium">{c.label}</div><div className="text-xs text-zinc-500">{c.previous !== null ? `${fmtNum(c.previous)} → ` : ""}{fmtNum(c.current)}</div></div>
                  {c.delta_pct === null ? <Badge>sin datos</Badge> : <Badge tone={c.delta_pct >= 0 ? "green" : "pink"}>{c.delta_pct >= 0 ? "▲" : "▼"} {Math.abs(c.delta_pct)}%</Badge>}
                </div>
              ))}
            </Card>
          </Section>
          <Section title="3 ajustes accionables">
            <div className="space-y-2">{(out.ai.adjustments ?? []).slice(0, 3).map((a: any, i: number) => (
              <Card key={i}><div className="flex gap-3"><span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-ig-gradient text-sm font-bold">{i + 1}</span><div><div className="font-semibold">{a.title}</div><p className="mt-1 text-[13px] text-zinc-400">{a.why}</p><p className="mt-1 text-[14px] text-emerald-300">→ {a.action}</p></div></div></Card>
            ))}</div>
          </Section>
        </div>
      )}
    </SkillShell>
  );
}
