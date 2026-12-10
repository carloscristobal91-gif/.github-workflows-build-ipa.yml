import { heavyBusy } from '../lib/busy';
import { canRecord, recordError } from '../lib/caps';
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
import { dictate as dictateSafe } from '../lib/caps';
import PhaseMonitor, { type PhaseView } from '../components/PhaseMonitor';
import { ApiError, explainError, logAdd, logClear } from '../lib/log';
import { ENG_LABEL, engineChain, fetchClip, pool } from '../lib/footage';
import { localKeywords } from '../lib/providers';
import { drawCover, finish, kenBurns, loadVisual, ratioOf, type GradeId, type Visual } from '../lib/compose';
import { getSettings } from '../lib/settings';
import { markDone, useP } from '../lib/project';
import { MotionLab } from '../components/ClipLab';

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
  const [prompt, setPrompt] = useP('concept', 'idea');
  const [aspect, setAspect] = useP('concept', 'aspect');
  const [filter, setFilter] = useState<'all' | CatId>('all');
  const [scenes, setScenes] = useState<Scene[]>([]);
  const [sel, setSel] = useState<Block | null>(null);
  const [planning, setPlanning] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [listening, setListening] = useState(false);
  const [realBg, setRealBg] = useState(true);
  const [phases, setPhases] = useState<PhaseView[]>([{ id: 'media', label: 'Obtención de clips (fondos reales)', state: 'idle' }, { id: 'render', label: 'Composición y renderizado final', state: 'idle' }]);
  const setPh = (id: string, p: Partial<PhaseView>) => setPhases((ps) => ps.map((x) => (x.id === id ? { ...x, ...p } : x)));
  const clipsRef = useRef<Record<string, { blob: Blob; engine: string; kind: 'video' | 'image' }>>({}); const altMedia = useRef(0); const altRender = useRef(false); const lastIdx = useRef(-1); const fNo = useRef(0);
  const [cv, setCv] = useState<HTMLCanvasElement | null>(null);
  const mode = useRef<Mode>({ t: 'idle' });
  const scenesRef = useRef(scenes); scenesRef.current = scenes;
  const cvRef = useRef<HTMLCanvasElement | null>(null); cvRef.current = cv;
  const exporting = useRef(false); const cancel = useRef({ cancelled: false });
  const { w, h } = ASPECTS[aspect];
  const list = useMemo(() => BLOCKS.filter((b) => filter === 'all' || b.cat === filter), [filter]);

  // Persistencia del proyecto en IndexedDB
  useEffect(() => { dbGet<any>('projects', 'hyperframes').then((p) => { if (p) { setScenes(p.scenes ?? []); } }); }, []);
  useEffect(() => { const t = setTimeout(() => dbPut('projects', { id: 'hyperframes', scenes }), 500); return () => clearTimeout(t); }, [scenes]);

  // Bucle de render en vivo
  useEffect(() => {
    if (!cv || !active) return; const g = cv.getContext('2d')!; let raf = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop); if (exporting.current || heavyBusy()) return;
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
      setScenes(sc); markDone('concept'); app.play(null); mode.current = { t: 'timeline', t0: performance.now() / 1000 };
      return `Composición con ${sc.length} escenas (${totalDuration(sc).toFixed(1)} s)`;
    } finally { setPlanning(false); }
  };
  const pin = (b: Block) => { setScenes((s) => [...s, { id: Math.random().toString(36).slice(2), blockId: b.id, text: '', sub: '' }]); app.toast(`Fijado: ${b.name}`); };
  const move = (i: number, d: number) => setScenes((s) => { const n = [...s]; const j = i + d; if (j < 0 || j >= n.length) return n; [n[i], n[j]] = [n[j], n[i]]; return n; });
  const patch = (i: number, p: Partial<Scene>) => setScenes((s) => s.map((x, k) => (k === i ? { ...x, ...p } : x)));

  const sceneQuery = (sc: Scene, i: number) => localKeywords(sc.text, sc.sub) !== 'abstract background' ? localKeywords(sc.text, sc.sub) : localKeywords(prompt) || `background ${i}`;
  const mediaStep = async (sc: Scene[]) => {
    const chain = engineChain(); const eng = chain[Math.min(altMedia.current, chain.length - 1)]; const ratio = ratioOf(aspect);
    setPh('media', { state: 'run', err: undefined, engine: ENG_LABEL[eng], detail: 'preparando…' }); logAdd('info', 'hyperframes', `Fondos reales con motor: ${ENG_LABEL[eng]}`, ENG_LABEL[eng]);
    if (eng === 'local') { clipsRef.current = {}; logAdd('warn', 'hyperframes', 'Sin clave de vídeo/Modo Cloud: se usan los fondos de bloque locales. Añade una clave gratuita de Pexels en Ajustes para fondos reales.'); setPh('media', { state: 'ok', engine: ENG_LABEL.local, detail: 'fondos de bloque' }); return; }
    const used = new Set<string>(); let done = 0;
    await pool(sc, 2, async (s, i) => {
      const key = s.id + ':' + eng; if (clipsRef.current[key]) { done++; return; }
      const q = sceneQuery(s, i); const c = await fetchClip(eng, { query: q, prompt: `${s.text || prompt}. Cinematic, photorealistic, smooth camera movement, no text`, idea: prompt }, ratio, used, (x) => setPh('media', { detail: `escena ${i + 1}: ${x}` }));
      const v = await loadVisual(c.blob, c.engine, c.kind === 'image' ? 'image' : undefined); v.dispose(); clipsRef.current[key] = c; done++;
      setPh('media', { detail: `${done}/${sc.length} clips` }); logAdd('ok', 'hyperframes', `Escena ${i + 1}: ${c.engine} · ${(c.blob.size / 1048576).toFixed(1)} MB`, c.engine);
    });
    setPh('media', { state: 'ok', engine: ENG_LABEL[eng], detail: `${done} clips` });
  };
  const renderStep = async (sc: Scene[]): Promise<string> => {
    if (!cvRef.current) { app.setTab('hyperframes'); for (let i = 0; i < 30 && !cvRef.current; i++) await new Promise((r) => setTimeout(r, 100)); }
    const cv = cvRef.current; if (!cv) throw new Error('Abre la pestaña para exportar');
    const chain = engineChain(); const eng = chain[Math.min(altMedia.current, chain.length - 1)]; const vis: (Visual | null)[] = []; const grade = getSettings().grade as GradeId;
    app.play(null); exporting.current = true; cancel.current = { cancelled: false }; setProgress(0); app.setBusy('hyperframes', true); setPh('render', { state: 'run', err: undefined, engine: 'Canvas + MediaRecorder', detail: 'cargando clips…' });
    const T = totalDuration(sc); const g = cv.getContext('2d')!;
    try {
      for (const s of sc) { const c = realBg ? clipsRef.current[s.id + ':' + eng] : undefined; vis.push(c ? await loadVisual(c.blob, c.engine, c.kind) : null); }
      lastIdx.current = -1;
      const backdrop = (i: number, lt: number, d: number) => {
        const v = vis[i]; if (!v) return false; fNo.current++;
        if (i !== lastIdx.current) { lastIdx.current = i; if (v.kind === 'video') { const el = v.el as HTMLVideoElement; try { el.currentTime = 0; } catch { /* */ } el.play().catch(() => {}); } }
        const kb = kenBurns(i, lt / d); drawCover(g, w, h, v.el, v.w, v.h, kb.zoom, kb.px, kb.py, 1, '', grade); finish(g, w, h, grade, fNo.current);
        const sh = g.createLinearGradient(0, 0, 0, h); sh.addColorStop(0, 'rgba(0,0,0,.25)'); sh.addColorStop(0.5, 'rgba(0,0,0,.15)'); sh.addColorStop(1, 'rgba(0,0,0,.55)'); g.fillStyle = sh; g.fillRect(0, 0, w, h); return true;
      };
      const rec = startRecording(cv, 30, null, 6_000_000, altRender.current); setPh('render', { detail: 'grabando…' });
      await runFor(T + 0.15, (t) => drawTimeline(g, w, h, Math.min(t, T - 0.001), sc, backdrop), (p) => { setProgress(p); setPh('render', { detail: `${Math.round(p * 100)} %` }); }, cancel.current);
      const blob = await rec.stop();
      const it = await app.addVideo({ blob, name: `Hyperframes ${new Date().toLocaleTimeString()}`, source: 'hyperframes', duration: T });
      setPh('render', { state: 'ok', detail: `${(blob.size / 1048576).toFixed(1)} MB` }); logAdd('ok', 'hyperframes', `Render completo ${(blob.size / 1048576).toFixed(2)} MB (${rec.mime})`); app.play(it);
      return `Vídeo exportado: ${it.name} (${T.toFixed(1)} s) — pantalla de revisión abierta`;
    } finally { vis.forEach((v) => v?.dispose()); exporting.current = false; setProgress(null); app.setBusy('hyperframes', false); }
  };
  const fail = (id: string, e: any) => { const ex = explainError(e); setPh(id, { state: 'err', err: ex, altLabel: id === 'media' ? ENG_LABEL[engineChain()[Math.min(altMedia.current + 1, engineChain().length - 1)]] : 'WebM VP8 · 3 Mbps' }); logAdd('error', 'hyperframes', `${ex.title} · ${ex.detail}`); return new Error(`${ex.title}. ${ex.fix}`); };
  const runExport = async (from: 'media' | 'render'): Promise<string> => {
    if (!canRecord()) { app.toast(recordError()); return recordError(); }
    const sc = scenesRef.current; if (!sc.length) { app.toast('No hay escenas que exportar'); return 'Sin escenas'; }
    let out = '';
    if (from === 'media') { if (realBg) { try { await mediaStep(sc); } catch (e) { throw fail('media', e); } } else setPh('media', { state: 'skip', detail: 'desactivado', err: undefined }); }
    try { out = await renderStep(sc); } catch (e) { throw fail('render', e); }
    return out;
  };
  const exportVideo = async (): Promise<string> => { logClear(); altMedia.current = 0; altRender.current = false; clipsRef.current = {}; setPhases((p) => p.map((x) => ({ ...x, state: 'idle', err: undefined, detail: undefined, engine: undefined }))); try { return await runExport('media'); } catch (e: any) { return String(e.message); } };
  const retry = (id: string) => { runExport(id as 'media' | 'render').catch(() => {}); };
  const useAlt = (id: string) => { if (id === 'media') altMedia.current++; else altRender.current = true; logAdd('warn', 'hyperframes', 'Modo alternativo activado'); runExport(id as 'media' | 'render').catch(() => {}); };
  const genRef = useRef(generate); genRef.current = generate; const expRef = useRef(exportVideo); expRef.current = exportVideo;
  useEffect(() => { registerAgent('hyperframes', { generate: (a) => genRef.current(a.prompt, a.aspect), export: async () => { await new Promise((r) => setTimeout(r, 400)); return expRef.current(); } }); }, []);

  const dictate = () => {
    setListening(true);
    if (!dictateSafe((t) => setPrompt((p) => (p ? p + ' ' : '') + t), () => setListening(false))) { setListening(false); app.toast('Dictado no disponible en este dispositivo; usa el micrófono del teclado'); }
  };

  return (
    <div className="p-4 space-y-5">
      <div className="px-1"><h2 className="text-lg font-extrabold">Hyperframes</h2><p className="text-xs text-zinc-400">Componer vídeos con bloques animados y fotogramas clave; todo se genera en tu dispositivo.</p></div>
      <LiveCanvas active={active} width={w} height={h} setRef={setCv} />
      <MotionLab active={active} />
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
        <label className="flex items-center gap-3 min-h-[48px] text-sm"><input type="checkbox" checked={realBg} onChange={(e) => setRealBg(e.target.checked)} className="w-5 h-5 accent-violet-500" /> <span><b>Fondos de vídeo real</b> (IA / Pexels / Pixabay) con grading y movimiento de cámara{engineChain()[0] === 'local' ? <i className="text-amber-300"> · sin clave: se usarán fondos locales</i> : ''}</span></label>
        {progress !== null && <Progress value={progress} label="Grabando en el teléfono (tiempo real)…" />}
        <PhaseMonitor phases={phases} onRetry={retry} onAlt={useAlt} busy={progress !== null} />
        <div className="grid grid-cols-2 gap-3">
          <Btn variant="ghost" onClick={previewAll} disabled={progress !== null}><Play size={18} /> Previsualizar</Btn>
          {progress === null ? <Btn variant="primary" onClick={async () => { const m = await exportVideo(); if (!/pantalla de revisión/.test(m)) app.toast('❌ ' + m.slice(0, 100)); }} disabled={!scenes.length}><Download size={18} /> Exportar .{pickMime().ext}</Btn> : <Btn variant="danger" onClick={() => { cancel.current.cancelled = true; app.toast('Parando…'); }}><Square size={17} /> Parar</Btn>}
        </div>
        <p className="text-[11px] text-zinc-500 flex items-center gap-1"><Sparkles size={12} /> Render 100 % local con Canvas + MediaRecorder; mantén la pantalla encendida durante la exportación.</p>
      </div>
    </div>
  );
}
