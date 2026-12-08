import { useEffect, useMemo, useRef, useState } from 'react';
import { Mic, Wand2, Plus, Trash2, ChevronUp, ChevronDown, Play, Square, Download, Loader2, Pin, Sparkles, Film } from 'lucide-react';
import { useApp } from '../store';
import LiveCanvas from '../components/LiveCanvas';
import { Btn, Card, Label, Pill, Progress } from '../components/ui';
import { ASPECTS, type Aspect } from '../types';
import { BLOCKS, FILTERS, blockById, catOf, planFromLLM, planLocal, type Block, type CatId, type Scene } from '../lib/blocks';
import { drawBlock, drawTimeline, totalDuration } from '../lib/blockRender';
import { hasLLM } from '../lib/settings';
import { llmJSON } from '../lib/apiClient';
import { runFor, startRecording, pickMime } from '../lib/recorder';
import { dbGet, dbPut } from '../lib/db';
import { registerAgent } from '../lib/agents';

function BlockThumb({ b }: { b: Block }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = ref.current!; let done = false;
    const io = new IntersectionObserver((es) => { if (es[0].isIntersecting && !done) { done = true; drawBlock(el.getContext('2d')!, 180, 320, b.dur * 0.7, b, '', ''); io.disconnect(); } }, { rootMargin: '200px' });
    io.observe(el); return () => io.disconnect();
  }, [b]);
  return <canvas ref={ref} width={180} height={320} className="w-full aspect-[9/16] bg-ink-700 object-cover" />;
}

type Mode = { t: 'block'; b: Block; t0: number } | { t: 'timeline'; t0: number } | { t: 'idle' };

export default function Hyperframes({ active }: { active: boolean }) {
  const app = useApp();
  const [prompt, setPrompt] = useState('');
  const [aspect, setAspect] = useState<Aspect>('9:16');
  const [filter, setFilter] = useState<'all' | CatId>('all');
  const [scenes, setScenes] = useState<Scene[]>([]);
  const [sel, setSel] = useState<Block | null>(null);
  const [planning, setPlanning] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [listening, setListening] = useState(false);
  const [cv, setCv] = useState<HTMLCanvasElement | null>(null);
  const mode = useRef<Mode>({ t: 'idle' });
  const scenesRef = useRef(scenes); scenesRef.current = scenes;
  const cvRef = useRef<HTMLCanvasElement | null>(null); cvRef.current = cv;
  const exporting = useRef(false); const cancel = useRef({ cancelled: false });
  const { w, h } = ASPECTS[aspect];
  const list = useMemo(() => BLOCKS.filter((b) => filter === 'all' || b.cat === filter), [filter]);

  // Persistencia del proyecto en IndexedDB
  useEffect(() => { dbGet<any>('projects', 'hyperframes').then((p) => { if (p) { setScenes(p.scenes ?? []); setPrompt(p.prompt ?? ''); setAspect(p.aspect ?? '9:16'); } }); }, []);
  useEffect(() => { const t = setTimeout(() => dbPut('projects', { id: 'hyperframes', scenes, prompt, aspect }), 500); return () => clearTimeout(t); }, [scenes, prompt, aspect]);

  // Bucle de render en vivo
  useEffect(() => {
    if (!cv || !active) return; const g = cv.getContext('2d')!; let raf = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop); if (exporting.current) return;
      const m = mode.current; const now = performance.now() / 1000;
      if (m.t === 'block') drawBlock(g, w, h, (now - m.t0) % (m.b.dur + 0.6) > m.b.dur ? m.b.dur : (now - m.t0) % (m.b.dur + 0.6), m.b, '', '');
      else if (m.t === 'timeline') { const T = totalDuration(scenesRef.current); const tt = (now - m.t0) % (T + 0.8); drawTimeline(g, w, h, Math.min(tt, T - 0.001), scenesRef.current); }
      else { const first = blockById('intro-0-0')!; drawBlock(g, w, h, (now % 3.2), first, 'AI VIDEO STUDIO', 'toca un bloque'); }
    };
    loop(); return () => cancelAnimationFrame(raf);
  }, [cv, active, w, h]);

  const previewBlock = (b: Block) => { setSel(b); app.play(null); mode.current = { t: 'block', b, t0: performance.now() / 1000 }; };
  const previewAll = () => { if (!scenes.length) return app.toast('Añade bloques primero'); app.play(null); mode.current = { t: 'timeline', t0: performance.now() / 1000 }; };

  const generate = async (p = prompt, asp?: Aspect) => {
    if (!p.trim()) { app.toast('Escribe una frase para tu vídeo'); return 'Falta el prompt'; }
    if (asp) setAspect(asp);
    setPlanning(true);
    try {
      let sc: Scene[];
      if (hasLLM()) {
        try {
          const r = await llmJSON(`Eres director de vídeo corto. Devuelve JSON {"scenes":[{"category":"intro|text|lower|social|cta|subs|corp","text":"texto en pantalla (máx 8 palabras)","sub":"subtítulo opcional","palette":0-9}]} con 4-6 escenas en el idioma del usuario. Empieza con intro y termina con cta. Paletas: 0 neón,1 atardecer,2 océano,3 bosque,4 corporativo,5 mono,6 pop,7 oro,8 menta,9 energía.`, p);
          sc = planFromLLM(r.scenes ?? r);
        } catch (e: any) { app.toast('LLM falló, uso planificador local'); sc = planLocal(p); }
      } else sc = planLocal(p);
      setScenes(sc); app.play(null); mode.current = { t: 'timeline', t0: performance.now() / 1000 };
      return `Composición con ${sc.length} escenas (${totalDuration(sc).toFixed(1)} s)`;
    } finally { setPlanning(false); }
  };
  const pin = (b: Block) => { setScenes((s) => [...s, { id: Math.random().toString(36).slice(2), blockId: b.id, text: '', sub: '' }]); app.toast(`Fijado: ${b.name}`); };
  const move = (i: number, d: number) => setScenes((s) => { const n = [...s]; const j = i + d; if (j < 0 || j >= n.length) return n; [n[i], n[j]] = [n[j], n[i]]; return n; });
  const patch = (i: number, p: Partial<Scene>) => setScenes((s) => s.map((x, k) => (k === i ? { ...x, ...p } : x)));

  const exportVideo = async (): Promise<string> => {
    const sc = scenesRef.current; if (!sc.length) { app.toast('No hay escenas que exportar'); return 'Sin escenas'; }
    if (!cvRef.current) { app.setTab('hyperframes'); for (let i = 0; i < 30 && !cvRef.current; i++) await new Promise((r) => setTimeout(r, 100)); }
    const cv = cvRef.current; if (!cv) { app.toast('Abre la pestaña para exportar'); return 'Lienzo no disponible'; }
    app.play(null); exporting.current = true; cancel.current = { cancelled: false }; setProgress(0); app.setBusy('hyperframes', true);
    const T = totalDuration(sc); const g = cv.getContext('2d')!; const rec = startRecording(cv, 30, null, 6_000_000);
    try {
      await runFor(T + 0.15, (t) => drawTimeline(g, w, h, Math.min(t, T - 0.001), sc), setProgress, cancel.current);
      const blob = await rec.stop();
      const it = await app.addVideo({ blob, name: `Hyperframes ${new Date().toLocaleTimeString()}`, source: 'hyperframes', duration: T });
      app.toast(`Vídeo guardado (${pickMime().ext.toUpperCase()})`); app.play(it); return `Vídeo exportado: ${it.name} (${T.toFixed(1)} s, ${pickMime().ext})`;
    } finally { exporting.current = false; setProgress(null); app.setBusy('hyperframes', false); }
  };
  const genRef = useRef(generate); genRef.current = generate; const expRef = useRef(exportVideo); expRef.current = exportVideo;
  useEffect(() => { registerAgent('hyperframes', { generate: (a) => genRef.current(a.prompt, a.aspect), export: async () => { await new Promise((r) => setTimeout(r, 400)); return expRef.current(); } }); }, []);

  const dictate = () => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) return app.toast('Tu navegador no soporta dictado; usa el micrófono del teclado');
    const r = new SR(); r.lang = navigator.language || 'es-ES'; r.interimResults = false; setListening(true);
    r.onresult = (e: any) => setPrompt((p) => (p ? p + ' ' : '') + e.results[0][0].transcript);
    r.onend = () => setListening(false); r.onerror = () => setListening(false); r.start();
  };

  return (
    <div className="p-4 space-y-5">
      <LiveCanvas active={active} width={w} height={h} setRef={setCv} />
      <Card className="space-y-3">
        <Label right={<span className="text-[11px] text-zinc-500">{hasLLM() ? '✨ LLM activo' : 'Planificador local'}</span>}>Pide tu vídeo en una frase</Label>
        <div className="relative">
          <textarea value={prompt} onChange={(e) => setPrompt(e.target.value)} rows={3} placeholder="Ej: Reel de lanzamiento de mi cafetería con estilo neón, y llamada a seguir en Instagram"
            className="w-full bg-ink-700 rounded-2xl p-3 pr-14 text-base outline-none border border-white/10 focus:border-brand resize-none" />
          <button onClick={dictate} aria-label="Dictar" className={`absolute right-2 bottom-2 w-11 h-11 rounded-full grid place-items-center ${listening ? 'bg-red-500 animate-pulse' : 'bg-ink-500'}`}><Mic size={19} /></button>
        </div>
        <div className="flex gap-2">
          {(['9:16', '16:9', '1:1'] as Aspect[]).map((a) => <Pill key={a} on={aspect === a} onClick={() => setAspect(a)} className="flex-1">{a}{a === '9:16' && ' ★'}</Pill>)}
        </div>
        <Btn variant="hot" className="w-full min-h-[52px]" onClick={() => generate()} disabled={planning}>{planning ? <Loader2 className="animate-spin" size={19} /> : <Wand2 size={19} />} Generar composición</Btn>
      </Card>

      <div>
        <Label right={<span className="text-xs text-zinc-500">{list.length} / {BLOCKS.length} bloques</span>}>Catálogo de bloques</Label>
        <div className="flex gap-2 overflow-x-auto -mx-4 px-4 pb-3">{FILTERS.map((f) => <Pill key={f.id} on={filter === f.id} onClick={() => setFilter(f.id)}>{f.label}</Pill>)}</div>
        <div className="flex gap-3 overflow-x-auto -mx-4 px-4 pb-2 snap-x">
          {list.map((b) => (
            <div key={b.id} className={`snap-start shrink-0 w-[118px] rounded-2xl overflow-hidden bg-ink-800 border-2 ${sel?.id === b.id ? 'border-brand' : 'border-transparent'}`} style={{ contentVisibility: 'auto' }}>
              <button onClick={() => previewBlock(b)} className="block w-full relative"><BlockThumb b={b} /><span className="absolute inset-0 grid place-items-center bg-black/0 active:bg-black/30"><Play size={22} className="opacity-0" /></span></button>
              <div className="p-2"><div className="text-[11px] font-bold leading-tight line-clamp-2 h-[28px]">{b.name}</div>
                <button onClick={() => pin(b)} className="mt-1.5 w-full h-11 rounded-xl bg-brand/20 text-brand-soft text-xs font-bold flex items-center justify-center gap-1"><Pin size={14} /> Fijar</button></div>
            </div>
          ))}
        </div>
        {sel && <p className="text-xs text-zinc-400 mt-1">Previsualizando: <b className="text-zinc-200">{sel.name}</b> · {catOf(sel.cat).label}</p>}
      </div>

      <div>
        <Label right={<span className="text-xs text-zinc-500">{scenes.length} escenas · {totalDuration(scenes).toFixed(1)} s</span>}>Línea de tiempo</Label>
        {!scenes.length && <Card className="text-center text-sm text-zinc-500 py-8"><Film className="mx-auto mb-2 opacity-50" />Genera una composición o fija bloques del catálogo.</Card>}
        <div className="space-y-2.5">
          {scenes.map((s, i) => {
            const b = blockById(s.blockId); if (!b) return null; const c = catOf(b.cat);
            return (
              <Card key={s.id} className="!p-3">
                <div className="flex items-center gap-2 mb-2">
                  <span className="w-7 h-7 rounded-full bg-brand/25 text-brand-soft text-xs font-bold grid place-items-center">{i + 1}</span>
                  <button onClick={() => previewBlock(b)} className="flex-1 text-left min-h-[44px]"><div className="text-sm font-bold leading-tight">{b.name}</div><div className="text-[11px] text-zinc-500">{c.label} · {b.dur}s</div></button>
                  <button onClick={() => move(i, -1)} className="w-11 h-11 grid place-items-center text-zinc-400"><ChevronUp size={19} /></button>
                  <button onClick={() => move(i, 1)} className="w-11 h-11 grid place-items-center text-zinc-400"><ChevronDown size={19} /></button>
                  <button onClick={() => setScenes((x) => x.filter((_, k) => k !== i))} className="w-11 h-11 grid place-items-center text-red-400"><Trash2 size={18} /></button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input value={s.text} onChange={(e) => patch(i, { text: e.target.value })} placeholder={c.sample[0] || 'Texto'} className="h-11 px-3 rounded-xl bg-ink-700 border border-white/10 text-sm outline-none focus:border-brand" />
                  <input value={s.sub} onChange={(e) => patch(i, { sub: e.target.value })} placeholder={c.sample[1] || 'Subtítulo'} className="h-11 px-3 rounded-xl bg-ink-700 border border-white/10 text-sm outline-none focus:border-brand" />
                </div>
              </Card>
            );
          })}
        </div>
      </div>

      <div className="space-y-3 pb-24">
        {progress !== null && <Progress value={progress} label="Grabando en el teléfono (tiempo real)…" />}
        <div className="grid grid-cols-2 gap-3">
          <Btn variant="ghost" onClick={previewAll} disabled={progress !== null}><Play size={18} /> Previsualizar</Btn>
          {progress === null ? <Btn variant="primary" onClick={exportVideo} disabled={!scenes.length}><Download size={18} /> Exportar .{pickMime().ext}</Btn> : <Btn variant="danger" onClick={() => (cancel.current.cancelled = true)}><Square size={17} /> Parar</Btn>}
        </div>
        <p className="text-[11px] text-zinc-500 flex items-center gap-1"><Sparkles size={12} /> Render 100 % local con Canvas + MediaRecorder; mantén la pantalla encendida durante la exportación.</p>
      </div>
    </div>
  );
}
