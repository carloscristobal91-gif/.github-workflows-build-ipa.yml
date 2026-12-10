import { canRecord, recordError } from '../lib/caps';
import { useEffect, useRef, useState } from 'react';
import { Wand2, Video, Loader2, Copy, RotateCcw, Box, Code2, Square } from 'lucide-react';
import { useApp } from '../store';
import LiveCanvas from '../components/LiveCanvas';
import { Accordion, Btn, Card, Code, Label, Pill, Progress, Slider, Switch } from '../components/ui';
import { Studio3D as Engine, parseLocal, parseWithLLM, type SceneSpec } from '../lib/scene3d';
import { hasLLM } from '../lib/settings';
import { startRecording, runFor } from '../lib/recorder';
import { explainError, logAdd } from '../lib/log';
import { getProject } from '../lib/project';
import { ASPECTS, type Aspect } from '../types';
import { registerAgent } from '../lib/agents';
import { copyText } from '../lib/caps';

const SKIES = [['studio', 'Estudio'], ['sunset', 'Atardecer'], ['night', 'Noche'], ['day', 'Día'], ['neon', 'Neón']] as const;
const CAMS = [['orbit', 'Órbita'], ['dolly', 'Dolly'], ['crane', 'Grúa'], ['static', 'Fija']] as const;
const EXAMPLES = ['Un nudo toroidal dorado y metálico flotando al atardecer', 'Tres esferas de cristal azul, rosa y verde con luz de neón', 'Cubo rojo mate que rebota sobre un suelo, cámara dolly'];

export default function Studio3D({ active }: { active: boolean }) {
  const app = useApp();
  const [prompt, setPrompt] = useState(EXAMPLES[0]);
  const [spec, setSpec] = useState<SceneSpec>(() => parseLocal(EXAMPLES[0]));
  const [aspect, setAspect] = useState<Aspect>('9:16');
  const [shadows, setShadows] = useState(true);
  const [fps, setFps] = useState<30 | 60>(30);
  const [quality, setQuality] = useState(1);
  const [light, setLight] = useState(1);
  const [exposure, setExposure] = useState(1);
  const [secs, setSecs] = useState(8);
  const [busy, setBusy] = useState(false);
  const [prog, setProg] = useState<number | null>(null);
  const [cv, setCv] = useState<HTMLCanvasElement | null>(null);
  const cvRef = useRef<HTMLCanvasElement | null>(null); cvRef.current = cv;
  const eng = useRef<Engine | null>(null); const specRef = useRef(spec); specRef.current = spec;
  const opts = useRef({ shadows, fps, quality, light, exposure }); opts.current = { shadows, fps, quality, light, exposure };
  const { w, h } = ASPECTS[aspect];
  const dims = quality === 0 ? { w: Math.round(w * 0.6), h: Math.round(h * 0.6) } : quality === 2 ? { w: Math.round(w * 1.25), h: Math.round(h * 1.25) } : { w, h };
  const [code, setCode] = useState('');

  useEffect(() => {
    if (!cv || !active) return; let e: Engine;
    try { e = new Engine(cv); } catch (er: any) { app.toast('WebGL no disponible'); return; }
    eng.current = e; const o = opts.current; e.q = { shadows: o.shadows, fps: o.fps, pixelRatio: o.quality === 2 ? 2 : 1, light: o.light, exposure: o.exposure };
    e.setSize(dims.w, dims.h); e.build(specRef.current); e.start(); setCode(e.exportCode());
    return () => { e.dispose(); eng.current = null; };
  }, [cv, active]); // eslint-disable-line
  const [wire, setWire] = useState(false);
  useEffect(() => { eng.current?.build(spec); eng.current?.setWireframe(wire); setCode(eng.current?.exportCode() ?? ''); }, [spec]); // eslint-disable-line
  useEffect(() => { eng.current?.setWireframe(wire); }, [wire]);
  useEffect(() => { const e = eng.current; if (!e) return; e.q = { shadows, fps, pixelRatio: quality === 2 ? 2 : 1, light, exposure }; e.setSize(dims.w, dims.h); e.apply(); }, [shadows, fps, quality, light, exposure, aspect]); // eslint-disable-line

  const generate = async (p = prompt): Promise<string> => {
    if (!p.trim()) { app.toast('Describe una escena'); return 'Falta el prompt'; }
    setBusy(true); setPrompt(p);
    try {
      let s: SceneSpec;
      if (hasLLM()) { try { s = await parseWithLLM(p); } catch { app.toast('LLM falló: uso intérprete local'); s = parseLocal(p); } } else s = parseLocal(p);
      app.play(null); setSpec(s); return `Escena con ${s.objects.length} objetos (${s.objects.map((o) => o.shape).join(', ')}), cielo ${s.sky}, cámara ${s.camera}`;
    } finally { setBusy(false); }
  };
  const record = async (seconds = secs): Promise<string> => {
    if (!canRecord()) { app.toast(recordError()); return recordError(); }
    for (let i = 0; i < 30 && !(cvRef.current && eng.current); i++) await new Promise((r) => setTimeout(r, 100));
    const c = cvRef.current; const e = eng.current; if (!c || !e) { app.toast('Abre la pestaña Estudio 3D'); return 'Visor no disponible'; }
    app.play(null); e.resetCamera(); setProg(0); app.setBusy('studio3d', true);
    try {
      const rec = startRecording(c, fps, null, 8_000_000);
      await runFor(seconds, () => {}, setProg); const blob = await rec.stop();
      const it = await app.addVideo({ blob, name: `Estudio 3D · ${prompt.slice(0, 28)}`, source: 'studio3d', duration: seconds }); app.play(it); return `Grabado ${seconds}s: ${it.name} (pantalla de revisión abierta)`;
    } catch (er: any) { const ex = explainError(er); logAdd('error', 'studio3d', ex.title + ' · ' + ex.detail); app.toast(ex.title); return ex.title + '. ' + ex.fix; } finally { setProg(null); app.setBusy('studio3d', false); }
  };
  const gRef = useRef(generate); gRef.current = generate; const rRef = useRef(record); rRef.current = record;
  useEffect(() => { registerAgent('studio3d', { generate: (a) => gRef.current(a.prompt), record: async (a) => { await new Promise((r) => setTimeout(r, 900)); return rRef.current(+a?.seconds || 8); } }); }, []);

  return (
    <div className="p-4 space-y-5">
      <LiveCanvas active={active} width={dims.w} height={dims.h} setRef={setCv} touch />
      <div className="px-1"><h2 className="text-lg font-extrabold">Estudio 3D</h2><p className="text-xs text-zinc-400">Crea una escena 3D describiéndola, gírala con el dedo, actívale la malla (wireframe) y grábala a vídeo. Todo funciona sin conexión.</p></div>
      <Card className="space-y-3">
        <Label right={<span className="text-[11px] text-zinc-500">{hasLLM() ? '✨ LLM activo' : 'Intérprete local'}</span>}>Describe tu escena 3D</Label>
        <textarea value={prompt} onChange={(e) => setPrompt(e.target.value)} rows={3} placeholder="Objetos, materiales, luces y movimiento de cámara…" className="w-full bg-ink-700 rounded-2xl p-3 outline-none border border-white/10 focus:border-brand resize-none text-base" />
        {getProject().concept.idea.trim() && <button onClick={() => { const pj = getProject(); setPrompt(`Escena 3D para: ${pj.concept.idea}. ${pj.concept.tone ? 'Tono ' + pj.concept.tone + '.' : ''} ${pj.style.look}`.trim()); app.toast('✓ Prompt heredado del concepto del proyecto'); }} className="w-full min-h-[44px] rounded-xl bg-brand/15 border border-brand/30 text-brand-soft text-xs font-bold">Usar la idea del proyecto como prompt</button>}
        <div className="flex gap-2 overflow-x-auto -mx-1 px-1">{EXAMPLES.map((e) => <button key={e} onClick={() => setPrompt(e)} className="shrink-0 max-w-[230px] text-left text-[11px] leading-tight bg-ink-700 rounded-xl p-2.5 text-zinc-300 min-h-[44px]">{e}</button>)}</div>
        <Btn variant="hot" className="w-full min-h-[52px]" onClick={() => generate()} disabled={busy}>{busy ? <Loader2 className="animate-spin" size={19} /> : <Wand2 size={19} />} Generar escena</Btn>
      </Card>

      <Card className="space-y-4">
        <div><Label>Iluminación HDRI</Label><div className="flex gap-2 overflow-x-auto -mx-1 px-1">{SKIES.map(([k, l]) => <Pill key={k} on={spec.sky === k} onClick={() => setSpec({ ...spec, sky: k })}>{l}</Pill>)}</div></div>
        <Switch on={wire} onChange={setWire} label="Vista de malla (wireframe)" hint="Muestra la estructura de los objetos" />
        <div><Label>Cámara</Label><div className="flex gap-2 overflow-x-auto -mx-1 px-1">{CAMS.map(([k, l]) => <Pill key={k} on={spec.camera === k} onClick={() => { setSpec({ ...spec, camera: k }); eng.current?.resetCamera(); }}>{l}</Pill>)}</div></div>
        <div><Label>Formato</Label><div className="flex gap-2">{(['9:16', '16:9', '1:1'] as Aspect[]).map((a) => <Pill key={a} on={aspect === a} onClick={() => setAspect(a)} className="flex-1">{a}</Pill>)}</div></div>
        <div><Label>Calidad de render</Label><div className="flex gap-2">{['Baja', 'Media', 'Alta'].map((l, i) => <Pill key={l} on={quality === i} onClick={() => setQuality(i)} className="flex-1">{l}</Pill>)}</div></div>
        <div><Label>FPS</Label><div className="flex gap-2">{([30, 60] as const).map((f) => <Pill key={f} on={fps === f} onClick={() => setFps(f)} className="flex-1">{f} fps</Pill>)}</div></div>
        <Switch on={shadows} onChange={setShadows} label="Sombras suaves" hint="Desactívalas si tu móvil va justo" />
        <Slider label="Intensidad de luz" value={light} min={0.2} max={2.5} step={0.1} onChange={setLight} fmt={(v) => v.toFixed(1) + '×'} />
        <Slider label="Exposición" value={exposure} min={0.4} max={2} step={0.1} onChange={setExposure} fmt={(v) => v.toFixed(1)} />
        <Btn variant="ghost" className="w-full" onClick={() => eng.current?.resetCamera()}><RotateCcw size={17} /> Reanudar movimiento de cámara</Btn>
        <p className="text-[11px] text-zinc-500">Arrastra con un dedo para rotar y pellizca para hacer zoom en el visor superior.</p>
      </Card>

      <Card className="space-y-3 pb-3">
        <Slider label="Duración de grabación" value={secs} min={3} max={30} onChange={setSecs} fmt={(v) => v + ' s'} />
        {prog !== null && <Progress value={prog} label="Grabando escena…" />}
        <Btn variant="primary" className="w-full min-h-[52px]" onClick={() => record()} disabled={prog !== null}>{prog !== null ? <Square size={17} /> : <Video size={19} />} Grabar escena a vídeo</Btn>
      </Card>

      <div className="space-y-3 pb-24">
        <Accordion title="Código de escena (Three.js)" icon={<Code2 size={17} />}>
          <Code>{code || '// genera una escena'}</Code>
          <Btn variant="ghost" className="w-full mt-2" onClick={async () => app.toast((await copyText(code)) ? 'Código copiado' : 'No se pudo copiar')}><Copy size={16} /> Copiar código</Btn>
        </Accordion>
        <Accordion title="Especificación JSON de la escena" icon={<Box size={17} />}><Code>{JSON.stringify(spec, null, 2)}</Code></Accordion>
      </div>
    </div>
  );
}
