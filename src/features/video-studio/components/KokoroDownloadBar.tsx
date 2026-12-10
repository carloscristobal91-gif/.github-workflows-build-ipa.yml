import { Loader2 } from 'lucide-react';
import { useKokoroState } from '../lib/kokoroLocal';

/** Barra flotante con el progreso de la descarga del modelo Kokoro (solo la primera vez). */
export default function KokoroDownloadBar() {
  const k = useKokoroState(); if (k.phase !== 'loading') return null;
  return (
    <div role="status" aria-live="polite" className="fixed left-3 right-3 top-[calc(env(safe-area-inset-top,0px)+64px)] z-[90] rounded-2xl border border-brand/50 bg-ink-800/95 p-3 shadow-xl">
      <div className="flex items-center gap-2 text-xs font-bold text-zinc-100"><Loader2 size={14} className="animate-spin" /> {k.msg}{k.pct ? ` · ${k.pct}%` : ''}{k.mb ? ` (${k.mb} MB)` : ''}</div>
      <div className="mt-2 h-1.5 rounded-full bg-white/10 overflow-hidden"><div className="h-full bg-brand transition-all" style={{ width: `${Math.max(3, k.pct)}%` }} /></div>
    </div>
  );
}
