import { useState } from 'react';
import { Loader2, Play, FlaskConical } from 'lucide-react';
import { BottomSheet, Btn } from './ui';
import { useApp } from '../store';
import { SAMPLES, loadSample } from '../lib/samples';
import { explainError } from '../lib/log';

export default function SamplesSheet() {
  const app = useApp(); const [busy, setBusy] = useState(''); const [err, setErr] = useState('');
  const go = async (id: string) => {
    const s = SAMPLES.find((x) => x.id === id)!; setBusy(id); setErr('');
    try { const it = await loadSample(s, app.addVideo); app.setSamplesOpen(false); app.setTab('montage'); app.play(it); app.toast(`✓ Ejemplo «${s.title}» cargado en todas las fases`); }
    catch (e: any) { const ex = explainError(e); setErr(`${ex.title}. ${e.message}`); app.toast('❌ No se pudo cargar el ejemplo'); } finally { setBusy(''); }
  };
  return (
    <BottomSheet open={app.samplesOpen} onClose={() => app.setSamplesOpen(false)} title="Vídeos y proyectos de ejemplo" tall>
      <p className="text-xs text-zinc-400 mb-3 flex gap-2"><FlaskConical size={15} className="shrink-0" /> Cada ejemplo reproduce un vídeo real y rellena Concepto, Guion, Estilo y Generación para que pruebes sugerencias y exportación. Funcionan sin conexión (archivos locales H.264).</p>
      {err && <div className="mb-3 rounded-2xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200">{err}</div>}
      <div className="space-y-3 pb-4">
        {SAMPLES.map((s) => (
          <div key={s.id} className="flex gap-3 bg-ink-800 rounded-2xl p-2.5 border border-white/5">
            <img src={s.poster} alt="" className="w-[72px] h-[128px] object-cover rounded-xl bg-black shrink-0" onError={(e) => { (e.currentTarget as HTMLImageElement).style.visibility = 'hidden'; }} />
            <div className="flex-1 min-w-0 flex flex-col"><div className="font-bold">{s.title}</div><div className="text-xs text-zinc-400">{s.blurb}</div><div className="text-[11px] text-zinc-500 mt-1 line-clamp-2">{s.idea}</div>
              <Btn variant="hot" className="mt-auto w-full" onClick={() => go(s.id)} disabled={!!busy}>{busy === s.id ? <Loader2 className="animate-spin" size={17} /> : <Play size={17} />} {busy === s.id ? 'Cargando…' : 'Cargar ejemplo'}</Btn></div>
          </div>
        ))}
      </div>
    </BottomSheet>
  );
}
