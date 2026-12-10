"use client";
import { useEffect, useRef, useState } from "react";
import { filesToLLMImages } from "@/lib/media";
import { haptic } from "@/lib/native";
import { computeOutliers, MAX_ACCOUNTS, MIN_ACCOUNTS, OUTLIER_MIN_RATIO, parseReelLines, AccountInput, OutlierResult } from "@/lib/outliers";
import type { ViralOutlier } from "@/lib/types";
import { cn, fmtNum } from "@/lib/utils";
import { useApp } from "../AppContext";
import { Badge, Button, Card, Empty, Field, Input, Textarea } from "../ui";
import { Section, SkillShell } from "./shared";

interface Row { handle: string; reels: string }
const blank = (): Row => ({ handle: "", reels: "" });

export default function OutliersSkill({ onUseIdea }: { onUseIdea?: (idea: string) => void }) {
  const { agent, store, toast, dataVersion, bump, openStudio } = useApp();
  const [mode, setMode] = useState<"form" | "text">("form");
  const [rows, setRows] = useState<Row[]>(Array.from({ length: MIN_ACCOUNTS }, blank));
  const [free, setFree] = useState("");
  const [busy, setBusy] = useState<"" | "parse" | "analyze" | "vision">("");
  const fileRef = useRef<HTMLInputElement>(null);
  const [calc, setCalc] = useState<{ all: OutlierResult[]; winners: OutlierResult[]; medians: Record<string, number> } | null>(null);
  const [saved, setSaved] = useState<ViralOutlier[]>([]);
  const [adapting, setAdapting] = useState<string | null>(null);
  const [mounting, setMounting] = useState<string | null>(null);

  useEffect(() => { store.list<ViralOutlier>("viral_outliers", { order: "outlier_ratio", limit: 30 }).then(setSaved).catch(() => {}); }, [store, dataVersion]);

  const setRow = (i: number, patch: Partial<Row>) => setRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  const parseFree = async () => {
    setBusy("parse");
    try {
      const d = await agent.run<{ accounts: AccountInput[] }>("outlier_parse", { text: free });
      if (!d.accounts?.length) { toast("No pude extraer cuentas. Usa «@cuenta» y líneas «tema - 12k».", "err"); return; }
      const next = d.accounts.slice(0, MAX_ACCOUNTS).map((a) => ({ handle: a.handle, reels: a.reels.map((r) => `${r.topic} - ${r.views}`).join("\n") }));
      while (next.length < MIN_ACCOUNTS) next.push(blank());
      setRows(next);
      setMode("form");
      toast(`${d.accounts.length} cuentas interpretadas`);
    } catch (e: any) { toast(e.message, "err"); } finally { setBusy(""); }
  };

  const rowsToAccounts = (rs: Row[]): AccountInput[] =>
    rs.map((r) => ({ handle: "@" + r.handle.trim().replace(/^@/, ""), reels: parseReelLines(r.reels) })).filter((a) => a.handle.length > 1 && a.reels.length > 0);

  const runAnalysis = async (accounts: AccountInput[], min: number) => {
    if (accounts.length < min) { toast(`Necesitas al menos ${min} cuentas con vistas (tienes ${accounts.length})`, "err"); return; }
    // Mediana por cuenta y ratio: siempre calculados en código.
    const res = computeOutliers(accounts);
    setCalc(res);
    if (!res.winners.length) { toast(`Ningún reel supera ${OUTLIER_MIN_RATIO}× la mediana de su cuenta`, "info"); return; }
    setBusy("analyze");
    try {
      const top = res.winners.slice(0, 8);
      const d = await agent.run<{ items: any[] }>("outlier_analyze", { winners: top });
      let n = 0;
      for (const w of top) {
        const a = d.items?.find((i) => i.handle === w.handle && i.topic === w.topic) ?? d.items?.[top.indexOf(w)] ?? {};
        await store.insert("viral_outliers", { competitor_handle: w.handle, reel_topic: w.topic, views: w.views, account_median_views: w.median, outlier_ratio: w.ratio, detected_hook_formula: a.detected_hook_formula ?? null, adapted_idea: a.adapted_idea ?? null });
        n++;
      }
      haptic.success();
      toast(`${n} outliers guardados`);
      bump();
    } catch (e: any) { toast(e.message, "err"); } finally { setBusy(""); }
  };

  const analyze = () => runAnalysis(rowsToAccounts(rows), MIN_ACCOUNTS);

  /** Captura(s) de pantalla → LLM multimodal extrae cuentas y vistas → medianas/ratios en código. */
  const fromScreenshots = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy("vision");
    try {
      const images = await filesToLLMImages(files, 4);
      const d = await agent.run<{ accounts: AccountInput[] }>("outlier_vision", { images });
      const found = (d.accounts ?? []).filter((a) => a.reels?.length);
      if (!found.length) { toast("No encontré vistas en la captura. Prueba con la pestaña Reels a pantalla completa.", "err"); return; }
      const newRows = found.map((a) => ({ handle: a.handle, reels: a.reels.map((r) => `${r.topic} - ${r.views}`).join("\n") }));
      const merged = [...rows.filter((r) => r.handle.trim() || r.reels.trim()), ...newRows].slice(0, MAX_ACCOUNTS);
      while (merged.length < MIN_ACCOUNTS) merged.push(blank());
      setRows(merged);
      setMode("form");
      toast(`${found.length} cuenta(s) leída(s) de la captura`);
      await runAnalysis(rowsToAccounts(merged), 1);
    } catch (e: any) { toast(e.message, "err"); } finally { setBusy(""); if (fileRef.current) fileRef.current.value = ""; }
  };

  /** Outlier → guion de reel (agente) → storyboard del Estudio de Vídeo con la memoria de marca. */
  const mountReel = async (o: ViralOutlier) => {
    setMounting(o.id);
    try {
      const reel = await agent.run<any>("reel", { idea: o.adapted_idea || o.reel_topic, outlier: `${o.competitor_handle} · "${o.reel_topic}" · ${o.views} vistas (${Number(o.outlier_ratio).toFixed(1)}× su mediana)` });
      await openStudio({ reel });
    } catch (e: any) { toast(e.message, "err"); } finally { setMounting(null); }
  };
  const adapt = async (o: ViralOutlier) => {
    setAdapting(o.id);
    try {
      const d = await agent.run<any>("outlier_adapt", { handle: o.competitor_handle, topic: o.reel_topic, views: o.views, ratio: o.outlier_ratio, previous: o.adapted_idea });
      await store.update("viral_outliers", o.id, { detected_hook_formula: d.detected_hook_formula ?? o.detected_hook_formula, adapted_idea: d.adapted_idea });
      toast("Nueva versión adaptada guardada");
      bump();
    } catch (e: any) { toast(e.message, "err"); } finally { setAdapting(null); }
  };

  return (
    <SkillShell>
      <div className="grid grid-cols-2 gap-2 rounded-xl bg-ink-800 p-1">
        {(["form", "text"] as const).map((m) => (
          <button key={m} onClick={() => setMode(m)} className={cn("min-h-[44px] rounded-lg text-sm font-semibold", mode === m ? "bg-ink-600" : "text-zinc-400")}>{m === "form" ? "Por cuentas" : "Pegar texto libre"}</button>
        ))}
      </div>

      <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => fromScreenshots(e.target.files)} />
      <Button variant="soft" block loading={busy === "vision"} onClick={() => fileRef.current?.click()}>📸 Analizar desde captura de pantalla</Button>

      {mode === "text" ? (
        <>
          <Field label="Pega tus datos" hint="la IA los estructura"><Textarea className="min-h-[200px]" value={free} onChange={(e) => setFree(e.target.value)} placeholder={"@cuenta1\nCómo escribir tu bio - 120k\nErrores de stories - 8k\n@cuenta2: 12k, 9k, 85k, 11k"} /></Field>
          <Button variant="primary" block loading={busy === "parse"} disabled={!free.trim()} onClick={parseFree}>🪄 Interpretar texto</Button>
        </>
      ) : (
        <>
          <p className="text-[13px] text-zinc-400">Introduce de {MIN_ACCOUNTS} a {MAX_ACCOUNTS} cuentas referentes. Por cuenta, una línea por reel: <code className="rounded bg-ink-700 px-1">tema - vistas</code> o solo vistas separadas por coma (ej. <code className="rounded bg-ink-700 px-1">12k, 8k, 95k</code>). La mediana y el ratio se calculan en código.</p>
          {rows.map((r, i) => (
            <Card key={i} className="space-y-2 p-3">
              <div className="flex items-center gap-2">
                <Input value={r.handle} onChange={(e) => setRow(i, { handle: e.target.value })} placeholder={`@referente${i + 1}`} aria-label={`Cuenta ${i + 1}`} />
                {rows.length > MIN_ACCOUNTS && <button onClick={() => setRows(rows.filter((_, j) => j !== i))} aria-label="Quitar cuenta" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-ink-700">🗑</button>}
              </div>
              <Textarea className="min-h-[72px] text-[15px]" value={r.reels} onChange={(e) => setRow(i, { reels: e.target.value })} placeholder={"Tema del reel - 12k\nOtro reel - 95k"} aria-label={`Reels de la cuenta ${i + 1}`} />
            </Card>
          ))}
          {rows.length < MAX_ACCOUNTS && <Button variant="ghost" block onClick={() => setRows([...rows, blank()])}>＋ Añadir cuenta ({rows.length}/{MAX_ACCOUNTS})</Button>}
          <Button variant="primary" block loading={busy === "analyze"} onClick={analyze}>🚀 Detectar outliers</Button>
        </>
      )}

      {calc && (
        <Section title={`Resultado · ${calc.winners.length} outlier(s) ≥ ${OUTLIER_MIN_RATIO}×`}>
          <Card className="p-0">
            {calc.all.slice(0, 10).map((r, i) => (
              <div key={i} className="flex items-center justify-between gap-3 border-b border-ink-700 px-4 py-3 last:border-0">
                <div className="min-w-0"><div className="truncate text-sm font-medium">{r.topic}</div><div className="text-xs text-zinc-500">{r.handle} · {fmtNum(r.views)} vistas · mediana {fmtNum(r.median)}</div></div>
                <Badge tone={r.ratio >= OUTLIER_MIN_RATIO ? "green" : "zinc"}>{r.ratio.toFixed(1)}×</Badge>
              </div>
            ))}
          </Card>
        </Section>
      )}

      <Section title="Outliers guardados">
        {saved.length === 0 ? <Empty icon="📡" title="Aún no hay outliers">Analiza tus referentes para guardar los reels que rinden muy por encima de su mediana.</Empty> : (
          <div className="space-y-3">
            {saved.map((o) => (
              <Card key={o.id}>
                <div className="flex items-start justify-between gap-2"><div><div className="font-semibold">{o.reel_topic}</div><div className="text-xs text-zinc-500">{o.competitor_handle} · {fmtNum(o.views)} vistas · mediana {fmtNum(o.account_median_views)}</div></div><Badge tone="green">{Number(o.outlier_ratio).toFixed(1)}×</Badge></div>
                {o.detected_hook_formula && <p className="mt-2 text-xs text-brand-400">🪝 {o.detected_hook_formula}</p>}
                {o.adapted_idea && <p className="mt-2 rounded-xl bg-ink-800 p-3 text-[14px] leading-relaxed">💡 {o.adapted_idea}</p>}
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <Button size="sm" variant="soft" loading={adapting === o.id} onClick={() => adapt(o)}>🔄 Versión adaptada</Button>
                  <Button size="sm" variant="soft" onClick={() => onUseIdea?.(o.adapted_idea || o.reel_topic)}>✍️ Crear guion</Button>
                </div>
                <Button className="mt-2" size="sm" variant="primary" block loading={mounting === o.id} onClick={() => mountReel(o)}>🎬 Montar Reel con IA</Button>
              </Card>
            ))}
          </div>
        )}
      </Section>
    </SkillShell>
  );
}
