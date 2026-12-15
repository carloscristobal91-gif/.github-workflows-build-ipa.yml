"use client";
import { useSyncExternalStore } from "react";
import { uploadPreviewCurrent, uploadPreviewSubscribe } from "@/security/ramFile";

/** Vista previa de lo que se va a enviar tras limpiar metadatos/PII. Montado una sola vez en la raíz. */
export default function AnonymizationPreviewModal() {
  const p = useSyncExternalStore(uploadPreviewSubscribe, uploadPreviewCurrent, () => null);
  if (!p) return null;
  return (
    <div className="fixed inset-0 z-[190] flex items-end justify-center bg-black/70 p-3 sm:items-center" role="alertdialog" aria-modal="true">
      <div className="max-h-[90dvh] w-full max-w-md space-y-3 overflow-y-auto rounded-3xl border border-ink-600 bg-ink-900 p-5">
        <h2 className="text-lg font-extrabold">🧼 Vista previa anonimizada · {p.title}</h2>
        <p className="text-sm text-zinc-300">Esto es lo que saldrá del dispositivo. El original se procesó solo en memoria y se descarta al terminar.</p>
        <div className="space-y-2">
          {p.items.map((i, k) => (
            <div key={k} className="rounded-2xl bg-ink-800 p-3 text-sm">
              <div className="truncate font-semibold">{i.name}</div>
              {i.thumb && <img src={i.thumb} alt="" className="mt-2 max-h-48 w-full rounded-xl object-contain" />}
              {i.text && <pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-ink-900 p-2 text-[11px] text-zinc-300">{i.text}</pre>}
              {i.note && <div className="mt-1 text-xs text-zinc-400">{i.note}</div>}
            </div>))}
        </div>
        <ul className="space-y-1 text-xs text-emerald-300">{p.notes.filter(Boolean).map((n, k) => <li key={k}>✔ {n}</li>)}</ul>
        <div className="grid grid-cols-2 gap-2">
          <button onClick={() => p.resolve(false)} className="min-h-[48px] rounded-xl border border-ink-600 text-sm font-bold text-zinc-200">Cancelar</button>
          <button onClick={() => p.resolve(true)} data-testid="upload-ok" className="min-h-[48px] rounded-xl bg-ig-gradient text-sm font-bold text-white">Continuar</button>
        </div>
      </div>
    </div>
  );
}
