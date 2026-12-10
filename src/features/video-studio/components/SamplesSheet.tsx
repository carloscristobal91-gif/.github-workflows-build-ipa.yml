import { useMemo } from 'react';
import { Sparkles } from 'lucide-react';
import { BottomSheet, Btn } from './ui';
import { useApp } from '../store';
import { TEMPLATES, applyTemplate, paletteOf } from '../lib/templates';
import { motionThumb } from '../lib/motion';

/** Selector visual de plantillas: miniaturas generadas con el mismo motor vectorial local que renderiza el vídeo. */
export default function SamplesSheet() {
  const app = useApp();
  const thumbs = useMemo(() => (app.samplesOpen ? TEMPLATES.map((t) => { try { const s = t.scenes[0]; return motionThumb({ title: s.title, sub: s.sub, text: s.text, art: s.art, pose: s.pose, prop: s.prop, cstyle: s.cstyle }, paletteOf(t.pal), 135, 240, 2.2); } catch { return ''; } }) : []), [app.samplesOpen]);
  const pick = (id: string) => { const t = TEMPLATES.find((x) => x.id === id)!; applyTemplate(t); app.setSamplesOpen(false); app.setTab('montage'); app.toast(`✓ Plantilla «${t.title}» cargada. Revisa las escenas y genera cuando quieras`); };
  return (
    <BottomSheet open={app.samplesOpen} onClose={() => app.setSamplesOpen(false)} title="Ejemplos para empezar" tall>
      <p className="text-xs text-zinc-400 mb-3 flex gap-2"><Sparkles size={15} className="shrink-0 mt-0.5" /> Elige un ejemplo: se carga la idea y un storyboard con ilustraciones animadas, que podrás editar. No se genera ni guarda nada hasta que tú lo pidas.</p>
      <div className="grid grid-cols-2 gap-3 pb-4">
        {TEMPLATES.map((t, i) => (
          <button key={t.id} onClick={() => pick(t.id)} className="text-left bg-ink-800 rounded-2xl p-2 border border-white/5 active:scale-[0.98] transition">
            <div className="aspect-[9/16] w-full rounded-xl overflow-hidden bg-black">{thumbs[i] ? <img src={thumbs[i]} alt="" className="w-full h-full object-cover" /> : null}</div>
            <div className="text-[10px] font-bold text-brand-soft uppercase tracking-wider mt-2">{t.kind}</div>
            <div className="font-bold text-[13px] leading-tight">{t.title}</div>
            <div className="text-[11px] text-zinc-500 mt-0.5">{t.blurb} · {t.scenes.length} escenas</div>
          </button>
        ))}
      </div>
      <Btn variant="ghost" className="w-full" onClick={() => app.setSamplesOpen(false)}>Cerrar</Btn>
    </BottomSheet>
  );
}
