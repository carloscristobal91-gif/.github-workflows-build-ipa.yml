import { useState } from 'react';
import { Lightbulb, Loader2, Send, Check } from 'lucide-react';
import { useProject, type PhaseId } from '../lib/project';
import { chipsFor, refinePhase } from '../lib/suggest';
import { explainError } from '../lib/log';
import { useApp } from '../store';
import { Btn } from './ui';

/** Sugerencias de una fase: chips contextuales (adaptados a fases previas) + caja de refinamiento libre. Lo aplicado queda guardado en la fase y alimenta las siguientes. */
export default function SuggestPanel({ phase, disabled }: { phase: PhaseId; disabled?: boolean }) {
  const app = useApp(); const p = useProject(); const [text, setText] = useState(''); const [busy, setBusy] = useState(false); const [last, setLast] = useState('');
  const chips = chipsFor(phase, p); const applied = p[phase].suggestions.slice(-4);
  const run = async () => {
    if (!text.trim()) return app.toast('Escribe qué quieres ajustar'); setBusy(true);
    try { const m = await refinePhase(phase, text); setLast(m); app.toast('✓ ' + m); setText(''); } catch (e: any) { app.toast('❌ ' + explainError(e).title); } finally { setBusy(false); }
  };
  return (
    <div className="rounded-2xl bg-ink-800/70 border border-white/10 p-3 space-y-2.5">
      <div className="text-[11px] font-bold tracking-wider text-zinc-400 uppercase flex items-center gap-1.5"><Lightbulb size={13} className="text-amber-300" /> Sugerencias</div>
      {chips.length > 0 && <div className="flex flex-wrap gap-2">{chips.map((c) => (
        <button key={c.id} disabled={disabled || busy} onClick={() => { c.apply(); app.toast('✓ ' + c.label); }} className="min-h-[44px] px-3.5 rounded-full text-[13px] font-semibold bg-ink-700 border border-white/10 active:bg-brand/30 disabled:opacity-40">{c.label}</button>))}</div>}
      <div className="flex gap-2 items-end">
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={2} disabled={disabled || busy} placeholder="Refina esta fase: «hazlo más dinámico», «acorta la intro», «tono cinematográfico»…" className="flex-1 min-w-0 bg-ink-700 rounded-2xl p-3 text-[14px] outline-none border border-white/10 focus:border-brand resize-none" />
        <Btn variant="primary" className="!w-12 !px-0 shrink-0" onClick={run} disabled={disabled || busy || !text.trim()} aria-label="Aplicar sugerencia">{busy ? <Loader2 className="animate-spin" size={18} /> : <Send size={18} />}</Btn>
      </div>
      {last && <p className="text-[11px] text-emerald-300 flex gap-1"><Check size={13} className="shrink-0 mt-0.5" />{last}</p>}
      {applied.length > 0 && <p className="text-[11px] text-zinc-500">Aplicadas (influyen en las fases siguientes): {applied.map((a) => `«${a.text.slice(0, 32)}»`).join(' · ')}</p>}
    </div>
  );
}
