"use client";
import { ReactNode, useCallback, useState } from "react";
import type { ContentStatus, SkillId, SkillType } from "@/lib/types";
import { haptic, shareText } from "@/lib/native";
import { useApp } from "../AppContext";
import { Button, Card } from "../ui";

export function useRun<T = any>(skill: SkillId) {
  const { agent, toast } = useApp();
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<T | null>(null);
  const run = useCallback(async (input: Record<string, any>) => {
    setLoading(true);
    try {
      const d = await agent.run<T>(skill, input);
      setData(d);
      haptic.success();
      return d;
    } catch (e: any) {
      toast(e.message || "Error del agente", "err");
      return null;
    } finally {
      setLoading(false);
    }
  }, [agent, skill, toast]);
  return { run, loading, data, setData };
}

/** Pie de acciones de cada tarjeta de resultado: Copiar · Humanizar · Guardar. */
export function ResultActions({ text, save, onHumanized }: {
  text: string;
  save?: { skill_type: SkillType; title: string; raw: Record<string, any>; hook_score?: number | null; status?: ContentStatus };
  onHumanized?: (t: string) => void;
}) {
  const { agent, copy, toast, saveContent } = useApp();
  const [busy, setBusy] = useState(false);
  const [hum, setHum] = useState<{ text: string; changes: string[] } | null>(null);
  const [saved, setSaved] = useState(false);

  const humanize = async () => {
    setBusy(true);
    try {
      const r = await agent.run<{ text: string; changes: string[] }>("human", { text });
      setHum(r);
      onHumanized?.(r.text);
    } catch (e: any) { toast(e.message, "err"); } finally { setBusy(false); }
  };

  const doShare = async () => {
    haptic.tap();
    const r = await shareText(hum?.text ?? text, save?.title);
    if (r === "copied") toast("Copiado (compartir no disponible aquí)");
    else if (r === "failed") toast("No se pudo compartir", "err");
  };

  const doSave = async () => {
    if (!save) return;
    const row = await saveContent({ skill_type: save.skill_type, title: save.title, raw_output: save.raw, humanized_output: hum?.text ?? null, hook_score: save.hook_score ?? null, status: save.status ?? "draft" });
    if (row) setSaved(true);
  };

  return (
    <div className="mt-3 space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <Button variant="soft" onClick={() => copy(hum?.text ?? text)}>📋 Copiar</Button>
        <Button variant="soft" onClick={doShare}>↗ Compartir</Button>
        <Button variant="soft" onClick={humanize} loading={busy}>✨ Humanizar</Button>
        {save ? <Button variant={saved ? "ghost" : "primary"} onClick={doSave} disabled={saved}>{saved ? "✓ Guardado" : "💾 Guardar"}</Button> : <span />}
      </div>
      {hum && (
        <Card className="animate-slide-up border-emerald-500/30 bg-emerald-500/5">
          <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-emerald-300">Versión humanizada</div>
          <p className="whitespace-pre-wrap text-[15px] leading-relaxed">{hum.text}</p>
          {hum.changes?.length > 0 && <p className="mt-2 text-xs text-zinc-400">Cambios: {hum.changes.slice(0, 5).join(" · ")}</p>}
        </Card>
      )}
    </div>
  );
}

export function Section({ title, children, right }: { title: string; children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mt-5">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">{title}</h3>
        {right}
      </div>
      {children}
    </div>
  );
}

export const SkillShell = ({ children }: { children: ReactNode }) => <div className="animate-fade-in space-y-4 pb-6">{children}</div>;
