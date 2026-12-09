"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import { diag } from "@/lib/diag";

/** Error de red/API persistente: código HTTP y cuerpo JSON completo hasta que se descarta. */
export default function ErrorPanel() {
  const d = useSyncExternalStore(diag.subscribe, diag.get, diag.get);
  const [hidden, setHidden] = useState<string | null>(null);
  const err = d.error;
  useEffect(() => { if (!err) setHidden(null); }, [err]);
  if (!err || hidden === err.detail) return null;
  return (
    <div className="fixed inset-x-0 z-[59] px-3" style={{ bottom: "calc(4.75rem + var(--sab))" }} role="alert">
      <div className="mx-auto max-h-[45vh] max-w-xl overflow-auto rounded-2xl border border-red-500/60 bg-red-950/95 p-3 text-red-100 shadow-2xl">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1 select-text break-words text-sm font-semibold">❌ {err.title}</div>
          <button onClick={() => setHidden(err.detail)} className="min-h-[44px] min-w-[44px] rounded-lg text-lg" aria-label="Cerrar error">✕</button>
        </div>
        <pre className="mt-1 select-text whitespace-pre-wrap break-all font-mono text-[11px] leading-snug text-red-200/90">{err.detail}</pre>
      </div>
    </div>
  );
}
