import { useEffect, useRef, useState } from 'react';
import { Upload, Library, Scissors, MessageSquareText, VolumeX, ListTree, Terminal, Loader2, Play, Repeat, Cpu, Search } from 'lucide-react';
import { explainError, logAdd } from '../lib/log';
import { useApp } from '../store';
import { Accordion, BottomSheet, Btn, Card, Code, Label, Pill, Progress, Slider, fmtTime } from '../components/ui';
import { CAT_LIST, TOOLS, toolById, type Field, type ToolDef, type Cat } from '../lib/tools41';
import { runTool, type RunResult } from '../lib/runTool';
import { mediaDuration } from '../lib/recorder';
import { SUB_STYLES } from '../lib/captions';
import { registerAgent } from '../lib/agents';
import { ffFailed } from '../lib/ffmpegRunner';
import type { VideoItem } from '../types';

const defaults = (t: ToolDef, dur: number) => {
  const o: Record<string, any> = {}; t.fields?.forEach((f) => (o[f.key] = f.def));
  if (t.id === 'trim') { o.start = 0; o.end = +Math.min(dur || 5, 5).toFixed(1); }
  if (t.id === 'frame') o.t = +Math.min(1, dur / 2).toFixed(1);
  return o;
};

function FieldInput({ f, v, set, dur }: { f: Field; v: any; set: (x: any) => void; dur: number }) {
  const { pick, videos } = useApp(); void videos;
  if (f.type === 'range') {
    const max = f.key === 'start' || f.key === 'end' || f.key === 't' ? Math.max(1, +dur.toFixed(1)) : f.max!;
    return <Slider label={f.label} value={+v} min={f.min!} max={max} step={f.step} onChange={set} fmt={(x) => (['start', 'end', 't'].includes(f.key) ? fmtTime(x) + ` (${x.toFixed(1)}s)` : String(x))} />;
  }
  if (f.type === 'select') return (<div><Label>{f.label}</Label>{f.options!.length > 1 ? <div className="flex flex-wrap gap-2">{f.options!.map((o, i) => <Pill key={o} on={String(v) === String(i)} onClick={() => set(String(i))}>{o}</Pill>)}</div> : <span className="text-sm text-zinc-400">{f.options![0]}</span>}</div>);
  if (f.type === 'textarea') return (<div><Label>{f.label}</Label><textarea rows={4} value={v} onChange={(e) => set(e.target.value)} placeholder="Pega aquí tu guion o un SRT…" className="w-full bg-ink-700 rounded-2xl p-3 outline-none border border-white/10 focus:border-brand text-base" /></div>);
  if (f.type === 'clip') return (<div><Label>{f.label}</Label><Btn variant="ghost" className="w-full" onClick={async () => { const it = await pick(['video']); if (it) set(it.id); }}><Library size={17} />{v ? 'Clip elegido ✓ (cambiar)' : 'Elegir de la galería'}</Btn></div>);
  return (<div><Label>{f.label}</Label><input value={v} onChange={(e) => set(e.target.value)} className="w-full h-12 px-3 rounded-2xl bg-ink-700 border border-white/10 outline-none focus:border-brand text-base" /></div>);
}

export default function FFmpegSkill({ active }: { active: boolean }) {
  const app = useApp();
  const { ffInput, setFfInput, videos } = app;
  const [dur, setDur] = useState(0);
  const [tool, setTool] = useState<ToolDef | null>(null);
  const [params, setParams] = useState<Record<string, any>>({});
  const [sheetAll, setSheetAll] = useState(false);
  const [cat, setCat] = useState<Cat>('Audio');
  const [q, setQ] = useState('');
  const [prog, setProg] = useState<number | null>(null);
  const [log, setLog] = useState<string[]>([]);
  const [last, setLast] = useState<{ r: RunResult; item: VideoItem; tool: string } | null>(null);
  const [subStyle, setSubStyle] = useState('0');
  const fileRef = useRef<HTMLInputElement>(null);
  const ffRef = useRef(ffInput); ffRef.current = ffInput;
  const appRef = useRef(app); appRef.current = app;

  useEffect(() => { if (ffInput) mediaDuration(ffInput.blob).then(setDur); else setDur(0); }, [ffInput]);
  useEffect(() => { if (active && ffInput) app.play(ffInput); }, [active, ffInput]); // eslint-disable-line

  const run = async (t: ToolDef, p: Record<string, any>, input = ffRef.current ?? appRef.current.videos.find((v) => v.kind === 'video') ?? null): Promise<string> => {
    if (!input) { app.toast('Elige primero un vídeo'); throw new Error('No hay vídeo de entrada'); }
    if (input !== ffRef.current) setFfInput(input);
    setProg(0); setLog([]); app.setBusy('ffmpeg', true);
    try {
      const r = await runTool(t, input, p, { onProgress: setProg, onLog: (l) => setLog((x) => [...x.slice(-60), l]), getClip: (id) => appRef.current.videos.find((v) => v.id === id) });
      const it = await app.addVideo({ blob: r.blob, name: `${t.name} · ${input.name}`.slice(0, 60), source: 'ffmpeg', kind: r.kind, cmd: r.cmd, silent: true });
      setLast({ r, item: it, tool: t.name }); app.play(it); setTool(null); app.toast(`✅ ${t.name} (${r.engine})`);
      return `${t.name} aplicado con ${r.engine}: ${it.name}`;
    } catch (e: any) { const ex = explainError(e); app.toast('❌ ' + ex.title); setLog((x) => [...x, `❌ ${ex.title}\n${ex.fix}\n${String(e.message)}`]); logAdd('error', 'ffmpeg', `${ex.title} · ${ex.detail}`, 'ffmpeg.wasm'); throw e; }
    finally { setProg(null); app.setBusy('ffmpeg', false); }
  };
  const runRef = useRef(run); runRef.current = run;
  useEffect(() => {
    registerAgent('ffmpeg', {
      run: async (a) => {
        const t = TOOLS.find((x) => x.id === a.tool); if (!t) throw new Error('Herramienta FFmpeg desconocida: ' + a.tool);
        const inp = appRef.current.videos.find((v) => v.kind === 'video') ?? ffRef.current; const d = inp ? await mediaDuration(inp.blob) : 0;
        const p = { ...defaults(t, d), ...(a.params ?? {}) }; if (t.id === 'trim') p.end = Math.min(p.end, d || p.end);
        return runRef.current(t, p, inp ?? null);
      },
    });
  }, []); // eslint-disable-line

  const open = (t: ToolDef, over: Record<string, any> = {}) => { setParams({ ...defaults(t, dur), ...over }); setTool(t); setSheetAll(false); };
  const onFile = (f?: File | null) => { if (!f) return; app.addVideo({ blob: f, name: f.name, source: 'upload', silent: true }).then((it) => setFfInput(it)); };
  const pickGallery = async () => { const it = await app.pick(['video']); if (it) setFfInput(it); };
  const needs = (fn: () => void) => () => (ffInput ? fn() : app.toast('Elige primero un vídeo'));
  const filtered = TOOLS.filter((t) => (q ? (t.name + t.desc).toLowerCase().includes(q.toLowerCase()) : t.cat === cat));
  const engineErr = ffFailed();

  return (
    <div className="p-4 space-y-5">
      <div className="px-1"><h2 className="text-lg font-extrabold">FFmpeg Skill</h2><p className="text-xs text-zinc-400">Recorta, cambia la velocidad y aplica filtros a tus clips sin conexión. El resultado se guarda en galería o se manda a Montage.</p></div>
      <Card className="space-y-3">
        <Label right={<span className="text-[11px] text-zinc-500 flex items-center gap-1"><Cpu size={12} /> {engineErr ? 'Respaldo Canvas' : 'ffmpeg.wasm'}</span>}>Vídeo de entrada</Label>
        {ffInput ? (
          <button onClick={() => app.play(ffInput)} className="w-full flex items-center gap-3 bg-ink-700 rounded-2xl p-2 text-left min-h-[64px]">
            <span className="w-12 h-16 rounded-lg bg-black overflow-hidden shrink-0">{ffInput.thumb && <img src={ffInput.thumb} className="w-full h-full object-cover" />}</span>
            <span className="flex-1 min-w-0"><span className="block text-sm font-bold truncate">{ffInput.name}</span><span className="block text-xs text-zinc-400">{fmtTime(dur)} · {ffInput.source}</span></span><Play size={18} className="text-zinc-400 mr-2" />
          </button>
        ) : <div className="text-sm text-zinc-500 text-center py-4">Sube un vídeo o envía uno creado en las otras pestañas.</div>}
        <div className="grid grid-cols-2 gap-2">
          <Btn variant="ghost" onClick={() => fileRef.current?.click()}><Upload size={17} /> Del móvil</Btn>
          <Btn variant="ghost" onClick={pickGallery}><Library size={17} /> Galería app</Btn>
        </div>
        <input ref={fileRef} type="file" accept="video/*,audio/*" hidden onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ''; }} />
      </Card>

      <div className="space-y-3">
        <Label>Acciones rápidas de 1 toque</Label>
        <button onClick={needs(() => open(toolById('silence')))} className="w-full min-h-[76px] rounded-3xl bg-gradient-to-br from-violet-600 to-fuchsia-600 p-4 flex items-center gap-4 text-left shadow-lg shadow-fuchsia-900/30"><VolumeX size={30} /><span><span className="block text-lg font-extrabold">Quitar silencios</span><span className="block text-xs text-white/80">Detecta el volumen y corta las pausas</span></span></button>
        <button onClick={needs(() => open(toolById('trim'), { start: 0, end: +Math.min(dur, 5).toFixed(1) }))} className="w-full min-h-[76px] rounded-3xl bg-gradient-to-br from-sky-600 to-cyan-500 p-4 flex items-center gap-4 text-left shadow-lg shadow-cyan-900/30"><Scissors size={30} /><span><span className="block text-lg font-extrabold">Cortar clips</span><span className="block text-xs text-white/80">Elige inicio y fin con el dedo</span></span></button>
        <div className="rounded-3xl bg-gradient-to-br from-amber-500 to-rose-500 p-4 space-y-3 shadow-lg shadow-rose-900/30">
          <div className="flex items-center gap-4"><MessageSquareText size={30} /><span><span className="block text-lg font-extrabold">Subtítulos automáticos</span><span className="block text-xs text-white/90">Transcribe y quema subtítulos dinámicos</span></span></div>
          <div className="flex gap-2 overflow-x-auto -mx-1 px-1">{SUB_STYLES.map((s, i) => <button key={s} onClick={() => setSubStyle(String(i))} className={`min-h-[44px] px-4 rounded-full text-sm font-bold shrink-0 ${subStyle === String(i) ? 'bg-white text-black' : 'bg-black/30 text-white'}`}>{s}</button>)}</div>
          <button onClick={needs(() => open(toolById('subs-auto'), { style: subStyle }))} className="w-full min-h-[48px] rounded-2xl bg-black/40 font-bold">Configurar y aplicar</button>
        </div>
        <Btn variant="soft" className="w-full min-h-[52px]" onClick={() => setSheetAll(true)}><ListTree size={19} /> Ver las {TOOLS.length} herramientas FFmpeg</Btn>
      </div>

      {prog !== null && <Card><Progress value={prog} label="Procesando en el teléfono…" /></Card>}
      <Accordion title="Comando FFmpeg generado" icon={<Terminal size={17} />} defaultOpen={!!last}>
        {last ? <div className="space-y-2"><div className="text-xs text-zinc-400">{last.tool} · motor <b className="text-zinc-200">{last.r.engine}</b></div><Code>{last.r.cmd}</Code><div className="grid grid-cols-2 gap-2"><Btn variant="hot" className="!min-h-[48px] text-sm" onClick={() => app.openReview(last.item)}>💾 Guardar en galería</Btn>{last.item.kind === 'video' && <Btn variant="soft" className="!min-h-[48px] text-sm" onClick={() => window.dispatchEvent(new CustomEvent('avs:use-in-montage', { detail: last.item }))}>🎬 Usar en Montage</Btn>}</div></div> : <p className="text-sm text-zinc-500">Aquí verás el comando exacto de cada acción.</p>}
        {log.length > 0 && <details className="mt-3"><summary className="text-xs text-zinc-500 min-h-[36px]">Registro</summary><Code>{log.join('\n')}</Code></details>}
      </Accordion>
      {last && <div className="pb-24"><Btn variant="ghost" className="w-full" onClick={() => { setFfInput(last.item); app.toast('Resultado como nueva entrada'); }}><Repeat size={17} /> Usar resultado como entrada</Btn></div>}
      <div className="h-20" />

      <BottomSheet open={sheetAll} onClose={() => setSheetAll(false)} title={`${TOOLS.length} herramientas FFmpeg`} tall>
        <div className="relative mb-3"><Search size={17} className="absolute left-3.5 top-3.5 text-zinc-500" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar herramienta…" className="w-full h-12 pl-10 pr-3 rounded-2xl bg-ink-700 border border-white/10 outline-none focus:border-brand" /></div>
        {!q && <div className="flex gap-2 overflow-x-auto -mx-5 px-5 pb-3">{CAT_LIST.map((c) => <Pill key={c} on={cat === c} onClick={() => setCat(c)}>{c} · {TOOLS.filter((t) => t.cat === c).length}</Pill>)}</div>}
        <div className="space-y-2 pb-6">
          {filtered.map((t) => (
            <button key={t.id} onClick={needs(() => open(t))} className="w-full min-h-[60px] bg-ink-800 rounded-2xl px-4 py-2.5 flex items-center gap-3 text-left border border-white/5">
              <span className="text-2xl w-9 text-center">{t.icon}</span><span className="flex-1"><span className="block text-[15px] font-bold">{t.name}</span><span className="block text-xs text-zinc-400">{t.desc}</span></span><span className="text-[10px] uppercase text-zinc-600 font-bold">{t.out}</span>
            </button>
          ))}
        </div>
      </BottomSheet>

      <BottomSheet open={!!tool} onClose={() => prog === null && setTool(null)} title={tool ? `${tool.icon} ${tool.name}` : ''}>
        {tool && (
          <div className="space-y-4 pb-6">
            <p className="text-sm text-zinc-400">{tool.desc}</p>
            {tool.id === 'silence' && <p className="text-xs text-zinc-500">El análisis usa WebAudio en tu móvil y luego ffmpeg.wasm hace el corte.</p>}
            {tool.fields?.map((f) => <FieldInput key={f.key} f={f} v={params[f.key]} set={(x) => setParams((p) => ({ ...p, [f.key]: x }))} dur={dur} />)}
            {tool.id === 'trim' && params.end <= params.start && <p className="text-xs text-amber-400">El fin debe ser mayor que el inicio.</p>}
            {prog !== null && <Progress value={prog} label="Procesando…" />}
            <Btn variant="hot" className="w-full min-h-[52px]" disabled={prog !== null || (tool.id === 'trim' && params.end <= params.start)} onClick={() => run(tool, params).catch(() => {})}>{prog !== null ? <Loader2 className="animate-spin" size={19} /> : <Play size={19} />} Aplicar</Btn>
            {log.length > 0 && <Code>{log.slice(-6).join('\n')}</Code>}
          </div>
        )}
      </BottomSheet>
    </div>
  );
}
