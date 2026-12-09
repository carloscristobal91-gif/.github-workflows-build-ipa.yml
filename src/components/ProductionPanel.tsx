import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Copy, Share2, Check, X, Play, Pause, Mic, FileText, Minus, Plus as PlusI, RotateCcw } from 'lucide-react';
import { Btn, Card } from './ui';
import { useApp } from '../store';
import { getProject, type MScene } from '../lib/project';
import VoiceEngine from './VoiceEngine';
import VoiceStudio from './VoiceStudio';
import { shareFile } from '../lib/voice';
import { buildExport, copyText, fmtT, narrationOnly, plan, readSecs, shareText, videoPrompt, type ExportFmt } from '../lib/production';

/** Botón de copiar con confirmación visual de 1,5 s. */
export function CopyBtn({ get, label = 'Copiar', done = 'Copiado', className = '' }: { get: () => string; label?: string; done?: string; className?: string }) {
  const app = useApp(); const [ok, setOk] = useState(false);
  return <Btn variant={ok ? 'primary' : 'soft'} className={`!min-h-[44px] text-xs flex-1 ${className}`} onClick={async () => { const r = await copyText(get()); setOk(r); app.toast(r ? '📋 ' + done : '❌ No se pudo copiar'); setTimeout(() => setOk(false), 1500); }}>{ok ? <Check size={15} /> : <Copy size={15} />} {ok ? done : label}</Btn>;
}
export function ShareBtn({ get, title, label = 'Compartir' }: { get: () => string; title: string; label?: string }) {
  const app = useApp();
  return <Btn variant="ghost" className="!min-h-[44px] text-xs flex-1" onClick={async () => { const r = await shareText(get(), title); if (r === 'copied') app.toast('📋 Compartir no disponible: copiado al portapapeles'); else if (r === 'fail') app.toast('❌ No se pudo compartir'); }}><Share2 size={15} /> {label}</Btn>;
}

/** Prompt de vídeo de una escena con Copiar prompt / Compartir. */
export function ScenePrompt({ sc, i }: { sc: MScene; i: number }) {
  const P = getProject(); const t = videoPrompt(sc, i, P);
  return (
    <div className="rounded-xl bg-white/5 p-2 space-y-1.5">
      <div className="text-[10px] font-bold tracking-wider text-zinc-500 uppercase">Prompt de vídeo · {P.concept.aspect}</div>
      <div className="text-xs text-zinc-300 leading-relaxed select-text">{t}</div>
      <div className="flex gap-2"><CopyBtn get={() => videoPrompt(sc, i, getProject())} label="Copiar prompt" done="Prompt copiado" /><ShareBtn get={() => videoPrompt(sc, i, getProject())} title={`Prompt escena ${i + 1}`} /></div>
    </div>
  );
}

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return createPortal(
    <div className="fixed inset-0 z-[80] bg-black/70 flex items-end" role="dialog" aria-label={title} onClick={onClose}>
      <div className="w-full max-h-[88vh] overflow-y-auto bg-ink-900 border-t border-white/10 rounded-t-3xl p-4 pb-8 space-y-3" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center"><h3 className="flex-1 font-bold text-lg">{title}</h3><button onClick={onClose} className="w-11 h-11 grid place-items-center" aria-label="Cerrar"><X size={20} /></button></div>
        {children}
      </div>
    </div>, document.body);
}

/** Teleprompter a pantalla completa: tamaño, velocidad, play/pausa y marcadores de escena. */
function Teleprompter({ scenes, rate, onClose }: { scenes: MScene[]; rate: number; onClose: () => void }) {
  const rows = plan(getProject(), scenes).scenes.filter((r) => r.narration);
  const [size, setSize] = useState(() => +(localStorage.getItem('avs.tp.size') || 34)); const [speed, setSpeed] = useState(() => +(localStorage.getItem('avs.tp.speed') || 40)); const [play, setPlay] = useState(false); const [mirror, setMirror] = useState(false);
  const box = useRef<HTMLDivElement>(null); const pos = useRef(0); const sp = useRef(speed); sp.current = speed;
  useEffect(() => { localStorage.setItem('avs.tp.size', String(size)); localStorage.setItem('avs.tp.speed', String(speed)); }, [size, speed]);
  useEffect(() => {
    if (!play) return; let raf = 0, last = performance.now(); pos.current = box.current?.scrollTop ?? 0;
    const tick = (n: number) => { const el = box.current; if (!el) return; pos.current += ((n - last) / 1000) * sp.current; last = n; el.scrollTop = pos.current; if (el.scrollTop + el.clientHeight >= el.scrollHeight - 1) { setPlay(false); return; } raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick); return () => cancelAnimationFrame(raf);
  }, [play]);
  useEffect(() => { let wl: any; (navigator as any).wakeLock?.request?.('screen').then((w: any) => (wl = w)).catch(() => {}); return () => { wl?.release?.().catch(() => {}); }; }, []);
  const total = rows.reduce((a, r) => a + r.read, 0);
  return createPortal(
    <div className="fixed inset-0 z-[90] bg-black text-white flex flex-col" role="dialog" aria-label="Modo Teleprompter">
      <div className="flex items-center gap-2 px-3 py-2 bg-ink-900 border-b border-white/10"><span className="flex-1 text-xs text-zinc-400">Teleprompter · {rows.length} escenas · ~{fmtT(total)}</span><button onClick={() => setMirror((m) => !m)} className={`h-11 px-3 rounded-xl text-xs font-bold ${mirror ? 'bg-brand text-white' : 'bg-ink-700'}`} aria-pressed={mirror}>Espejo</button><button onClick={onClose} className="w-11 h-11 grid place-items-center" aria-label="Cerrar teleprompter"><X size={22} /></button></div>
      <div ref={box} className="flex-1 overflow-y-auto px-5 select-none" onTouchStart={() => setPlay(false)} style={{ transform: mirror ? 'scaleX(-1)' : undefined }}>
        <div style={{ height: '35vh' }} />
        {rows.map((r) => (<div key={r.n} className="mb-8"><div className="inline-block text-xs font-bold tracking-wider px-3 py-1 rounded-full bg-brand/25 text-brand-soft mb-3">ESCENA {r.n} · ~{Math.round(r.read)} s</div><p className="font-semibold leading-snug" style={{ fontSize: size, lineHeight: 1.35 }}>{r.narration}</p></div>))}
        <div className="text-center text-zinc-500 py-6">— Fin —</div><div style={{ height: '60vh' }} />
      </div>
      <div className="px-3 py-3 bg-ink-900 border-t border-white/10 space-y-2">
        <div className="flex items-center gap-2"><span className="w-20 text-[11px] text-zinc-400">Letra {size}</span><button className="w-11 h-11 rounded-xl bg-ink-700 grid place-items-center" onClick={() => setSize((s) => Math.max(18, s - 4))} aria-label="Letra más pequeña"><Minus size={18} /></button><input type="range" min={18} max={72} value={size} onChange={(e) => setSize(+e.target.value)} className="flex-1" aria-label="Tamaño de letra" /><button className="w-11 h-11 rounded-xl bg-ink-700 grid place-items-center" onClick={() => setSize((s) => Math.min(72, s + 4))} aria-label="Letra más grande"><PlusI size={18} /></button></div>
        <div className="flex items-center gap-2"><span className="w-20 text-[11px] text-zinc-400">Velocidad {speed}</span><input type="range" min={10} max={160} value={speed} onChange={(e) => setSpeed(+e.target.value)} className="flex-1" aria-label="Velocidad de desplazamiento" />
          <button className="w-11 h-11 rounded-xl bg-ink-700 grid place-items-center" onClick={() => { if (box.current) box.current.scrollTop = 0; pos.current = 0; setPlay(false); }} aria-label="Volver al inicio"><RotateCcw size={18} /></button>
          <button className="h-11 px-5 rounded-xl bg-brand font-bold inline-flex items-center gap-2" onClick={() => setPlay((p) => !p)} aria-label={play ? 'Pausar' : 'Reproducir'}>{play ? <Pause size={18} /> : <Play size={18} />}{play ? 'Pausa' : 'Play'}</button></div>
      </div>
    </div>, document.body);
}

/** Botón de cabecera del storyboard: abre «Exportar guion y prompts». */
export function HeaderExport({ scenes }: { scenes: MScene[] }) { return <ProductionPanel scenes={scenes} only="export" />; }

/** Acceso a Locución + Exportar guion y prompts dentro del storyboard. */
export default function ProductionPanel({ scenes, only }: { scenes: MScene[]; only?: 'export' }) {
  const [view, setView] = useState<null | 'voice' | 'export' | 'tp'>(null); const [fmt, setFmt] = useState<ExportFmt>('markdown');
  const P = getProject(); const rate = P.style.rate; const empty = !scenes.length;
  const rows = plan(P, scenes).scenes; const total = rows.reduce((a, r) => a + r.read, 0);
  const title = plan(P, scenes).title;
  const Outer: any = only ? 'div' : Card;
  return (
    <Outer {...(only ? {} : { className: 'space-y-2' })}>
      {!only && <div className="text-[12px] uppercase tracking-wider font-bold text-zinc-400">Producción móvil</div>}
      <div className={only ? '' : 'grid grid-cols-2 gap-2'}>
        {!only && <Btn variant="soft" disabled={empty} className="text-sm" onClick={() => setView('voice')}><Mic size={16} /> Locución</Btn>}
        <Btn variant="soft" disabled={empty} className={only ? 'text-sm w-full' : 'text-sm'} onClick={() => setView('export')}><FileText size={16} /> Exportar guion y prompts</Btn>
      </div>
      {view === 'voice' && (
        <Sheet title="Locución" onClose={() => setView(null)}>
          <div className="text-xs text-zinc-400">Solo texto hablado · {rows.length} escenas · lectura total ~{fmtT(total)}</div>
          <VoiceEngine compact />
          <VoiceStudio scenes={scenes} onTeleprompter={() => setView('tp')} />
          <div className="flex gap-2"><CopyBtn get={() => narrationOnly(getProject(), scenes)} label="Copiar locución" done="Locución copiada" /><ShareBtn get={() => narrationOnly(getProject(), scenes)} title={`Locución · ${title}`} /></div>
          <Btn variant="primary" className="w-full" onClick={() => setView('tp')}><Play size={16} /> Modo Teleprompter</Btn>
        </Sheet>)}
      {view === 'export' && (
        <Sheet title="Exportar guion y prompts" onClose={() => setView(null)}>
          <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Formato">{([['text', 'Texto'], ['markdown', 'Markdown'], ['json', 'JSON']] as [ExportFmt, string][]).map(([k, l]) => <button key={k} role="radio" aria-checked={fmt === k} onClick={() => setFmt(k)} className={`min-h-[44px] rounded-full text-sm font-semibold border ${fmt === k ? 'bg-brand text-white border-brand' : 'bg-ink-800 border-white/10 text-zinc-300'}`}>{l}</button>)}</div>
          <pre className="text-[11px] leading-relaxed bg-ink-800 border border-white/5 rounded-2xl p-3 max-h-[45vh] overflow-auto whitespace-pre-wrap break-words select-text">{buildExport(P, scenes, fmt)}</pre>
          <div className="flex gap-2"><CopyBtn get={() => buildExport(getProject(), scenes, fmt)} label="Copiar todo" done="Guion copiado" /><ShareBtn get={() => buildExport(getProject(), scenes, fmt)} title={`Guion y prompts · ${title}`} label="Compartir (Android)" /><Btn variant="ghost" className="!min-h-[44px] text-xs flex-1" onClick={async () => { const t = buildExport(getProject(), scenes, fmt); await shareFile(new Blob([t], { type: fmt === 'json' ? 'application/json' : 'text/plain' }), `guion_${(title || 'storyboard').replace(/[^\p{L}\p{N}]+/gu, '_').slice(0, 30)}.${fmt === 'json' ? 'json' : fmt === 'markdown' ? 'md' : 'txt'}`, title); }}>Compartir archivo</Btn></div>
        </Sheet>)}
      {view === 'tp' && <Teleprompter scenes={scenes} rate={rate} onClose={() => setView(only ? null : 'voice')} />}
    </Outer>
  );
}
