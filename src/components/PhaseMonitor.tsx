import { useEffect, useState } from 'react';
import { Check, Loader2, AlertTriangle, Circle, RotateCcw, SkipForward, ChevronDown, Terminal, Minus } from 'lucide-react';
import { useLog, logClear, type Explained } from '../lib/log';
import { Btn } from './ui';

export interface PhaseView {
  id: string; label: string; state: 'idle' | 'run' | 'ok' | 'err' | 'skip'; engine?: string; detail?: string; err?: Explained; altLabel?: string;
}
const COL = { info: 'text-zinc-300', ok: 'text-emerald-300', warn: 'text-amber-300', error: 'text-red-300' } as const;

/** Monitor de fases en vivo + registro técnico desplegable. Un paso fallido no cierra el flujo: ofrece reintentar o usar un modo alternativo. */
export default function PhaseMonitor({ phases, onRetry, onAlt, busy }: { phases: PhaseView[]; onRetry: (id: string) => void; onAlt: (id: string) => void; busy: boolean }) {
  const log = useLog(); const [open, setOpen] = useState(false); const failed = phases.find((p) => p.state === 'err');
  useEffect(() => { if (failed) setOpen(true); }, [failed?.id]); // eslint-disable-line
  if (phases.every((p) => p.state === 'idle') && !log.length) return null;
  return (
    <div className="rounded-2xl bg-ink-800 border border-white/10 p-3 space-y-2" aria-live="polite">
      <div className="text-[11px] font-bold tracking-wider text-zinc-400 uppercase">Monitor del proceso</div>
      <ol className="space-y-1.5">
        {phases.map((p, i) => (
          <li key={p.id} className={`rounded-xl px-3 py-2 ${p.state === 'err' ? 'bg-red-500/10 border border-red-500/40' : p.state === 'run' ? 'bg-brand/15 border border-brand/40' : 'bg-ink-700/60 border border-transparent'}`}>
            <div className="flex items-center gap-2.5">
              <span className="w-6 h-6 rounded-full grid place-items-center shrink-0 bg-black/40">
                {p.state === 'ok' ? <Check size={15} className="text-emerald-400" /> : p.state === 'run' ? <Loader2 size={15} className="animate-spin text-brand-soft" /> : p.state === 'err' ? <AlertTriangle size={15} className="text-red-400" /> : p.state === 'skip' ? <Minus size={15} className="text-zinc-500" /> : <Circle size={11} className="text-zinc-600" />}
              </span>
              <div className="flex-1 min-w-0"><div className={`text-sm font-bold ${p.state === 'err' ? 'text-red-300' : ''}`}>{i + 1}. {p.label}</div>
                {(p.engine || p.detail) && <div className="text-[11px] text-zinc-400 truncate">{p.engine && <b className="text-zinc-300">{p.engine}</b>}{p.engine && p.detail ? ' · ' : ''}{p.detail}</div>}</div>
            </div>
            {p.state === 'err' && p.err && (
              <div className="mt-2 space-y-2">
                <div className="text-xs"><b className="text-red-200">{p.err.title}</b><div className="text-zinc-300 mt-0.5">{p.err.fix}</div><div className="mt-1 text-[11px] text-red-200 break-words">{p.err.detail}</div></div>
                <div className="grid grid-cols-2 gap-2">
                  <Btn variant="soft" className="!min-h-[48px] text-xs" onClick={() => onRetry(p.id)} disabled={busy}><RotateCcw size={15} /> {p.id === 'audio' ? 'Reintentar voz' : 'Reintentar solo este paso'}</Btn>
                  <Btn variant="ghost" className="!min-h-[48px] text-xs" onClick={() => onAlt(p.id)} disabled={busy}><SkipForward size={15} /> Continuar con modo alternativo{p.altLabel ? `: ${p.altLabel}` : ''}</Btn>
                </div>
              </div>
            )}
          </li>
        ))}
      </ol>
      <button onClick={() => setOpen(!open)} className="w-full min-h-[44px] flex items-center gap-2 text-xs font-bold text-zinc-300"><Terminal size={15} /> Registro técnico y errores ({log.length})<ChevronDown size={15} className={`ml-auto transition ${open ? 'rotate-180' : ''}`} /></button>
      {open && (
        <div className="rounded-xl bg-black/70 p-2 max-h-56 overflow-y-auto font-mono text-[10.5px] leading-relaxed space-y-0.5">
          {!log.length && <div className="text-zinc-600">Sin eventos todavía.</div>}
          {log.slice(-80).map((l) => (
            <div key={l.id} className={COL[l.level]}><span className="text-zinc-600">{new Date(l.t).toLocaleTimeString('es-ES')} </span>{l.engine && <span className="text-sky-300">[{l.engine}] </span>}{l.msg}</div>
          ))}
          <button onClick={() => logClear()} className="mt-1 text-zinc-500 underline">Limpiar registro</button>
        </div>
      )}
    </div>
  );
}
