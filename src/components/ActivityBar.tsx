"use client";
import { useEffect, useState } from "react";
import { diag } from "@/lib/diag";
import { useSyncExternalStore } from "react";
import { phaseText } from "@/lib/phases";
import { Button, Spinner } from "./ui";

export interface Activity { id: number; skill: string; startedAt: number; override?: string }

/** Indicador flotante de generación: fase dinámica, segundos transcurridos y botón Cancelar. */
export default function ActivityBar({ activities, onCancel }: { activities: Activity[]; onCancel: () => void }) {
  const [now, setNow] = useState(() => Date.now());
  const act = activities[activities.length - 1];
  const d = useSyncExternalStore(diag.subscribe, diag.get, diag.get);
  useEffect(() => {
    if (!act) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, [act?.id]);
  if (!act) return null;
  const secs = Math.max(0, Math.floor((now - act.startedAt) / 1000));
  return (
    <div className="pointer-events-none fixed inset-x-0 z-[58] px-4" style={{ bottom: "calc(4.75rem + var(--sab))" }} role="status" aria-live="polite">
      <div className="pointer-events-auto animate-slide-up mx-auto flex max-w-xl items-center gap-3 rounded-2xl border border-brand-500/40 bg-ink-800/95 py-2 pl-4 pr-2 shadow-2xl backdrop-blur">
        <Spinner className="h-5 w-5 shrink-0 border-brand-400/40 border-t-brand-400" />
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium">{act.override ?? phaseText(act.skill, secs)}</div>
          <div className="text-[11px] tabular-nums text-zinc-500">{secs} s</div>
          {d.line && <div className="select-text break-all font-mono text-[10px] leading-tight text-brand-300/80" data-testid="diag-line">{d.line}</div>}
        </div>
        <Button size="sm" variant="ghost" onClick={onCancel} aria-label="Cancelar generación">✕ Cancelar</Button>
      </div>
    </div>
  );
}
