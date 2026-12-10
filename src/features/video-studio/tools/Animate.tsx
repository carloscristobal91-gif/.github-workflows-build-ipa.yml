import { heavyBusy } from '../lib/busy';
import { PoseLab } from '../components/ClipLab';
import { canRecord, recordError } from '../lib/caps';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Upload, Dna, Sparkles, Download, Loader2, Film, Cloud, Check, Library } from 'lucide-react';
import { useApp } from '../store';
import LiveCanvas from '../components/LiveCanvas';
import { Btn, Card, Label, Progress, Slider } from '../components/ui';
import { STYLES, STYLE_PROMPTS, StyleGL, extractStyle } from '../lib/styleGL';
import { loadStyles, saveStyle } from '../lib/db';
import { uid, type CustomStyle, type VideoItem } from '../types';
import { getSettings, hasAIVideo } from '../lib/settings';
import { falStylizeFrame } from '../lib/apiClient';
import { aiStyleClip, downloadBlob } from '../lib/providers';
import { loadVisual } from '../lib/compose';
import PhaseMonitor, { type PhaseView } from '../components/PhaseMonitor';
import { explainError, logAdd, logClear } from '../lib/log';
import { startRecording } from '../lib/recorder';
import { registerAgent } from '../lib/agents';

/** Fuente de demostración procedural (sin vídeo): escena animada con formas y degradados. */
function drawDemo(c: CanvasRenderingContext2D, w: number, h: number, t: number) {
  const g = c.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#3b82f6'); g.addColorStop(0.5, '#f472b6'); g.addColorStop(1, '#fbbf24'); c.fillStyle = g; c.fillRect(0, 0, w, h);
  c.fillStyle = '#16a34a'; c.beginPath(); c.moveTo(0, h * 0.72); for (let x = 0; x <= w; x += 20) c.lineTo(x, h * 0.72 + Math.sin(x * 0.012 + t) * 24); c.lineTo(w, h); c.lineTo(0, h); c.fill();
  c.fillStyle = '#fde047'; c.beginPath(); c.arc(w * 0.78, h * 0.2 + Math.sin(t) * 10, w * 0.1, 0, 7); c.fill();
  c.fillStyle = '#7c2d12'; c.fillRect(w * 0.2, h * 0.5, w * 0.3, h * 0.24); c.fillStyle = '#dc2626'; c.beginPath(); c.moveTo(w * 0.17, h * 0.5); c.lineTo(w * 0.35, h * 0.36); c.lineTo(w * 0.53, h * 0.5); c.fill();
  c.fillStyle = '#fef3c7'; c.fillRect(w * 0.31, h * 0.58, w * 0.08, h * 0.16);
  const bx = w * 0.5 + Math.sin(t * 1.3) * w * 0.3, by = h * 0.64 + Math.abs(Math.sin(t * 3)) * -h * 0.14; c.fillStyle = '#0ea5e9'; c.beginPath(); c.arc(bx, by, w * 0.07, 0, 7); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(bx - 8, by - 6, w * 0.014, 0, 7); c.arc(bx + 12, by - 6, w * 0.014, 0, 7); c.fill();
  c.fillStyle = '#fff'; c.font = `800 ${w * 0.09}px Inter, sans-serif`; c.textAlign = 'center'; c.fillText('DEMO', w / 2, h * 0.1);
}

export default function Animate({ active }: { active: boolean }) {
  const app = useApp();
  const [style, setStyle] = useState(5);
  const [custom, setCustom] = useState<CustomStyle[]>([]);
  const [intensity, setIntensity] = useState(85);
  const [src, setSrc] = useState<{ kind: 'demo' } | { kind: 'video'; item: VideoItem | { name: string; blob: Blob } }>({ kind: 'demo' });
  const [cv, setCv] = useState<HTMLCanvasElement | null>(null);
  const [dims, setDims] = useState({ w: 540, h: 960 });
  const [prog, setProg] = useState<number | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiImg, setAiImg] = useState<string | null>(null);
  const [phases, setPhases] = useState<PhaseView[]>([{ id: 'ai', label: 'Generación IA (fotograma → vídeo)', state: 'idle' }, { id: 'render', label: 'Renderizado y mezcla', state: 'idle' }]);
  const setPh = (id: string, p: Partial<PhaseView>) => setPhases((ps) => ps.map((x) => (x.id === id ? { ...x, ...p } : x)));
  const vid = useRef<HTMLVideoElement | null>(null); const demoC = useRef<HTMLCanvasElement | null>(null);
  const state = useRef({ style, intensity, custom }); state.current = { style, intensity, custom };
  const cvRef = useRef<HTMLCanvasElement | null>(null); cvRef.current = cv;
  const rendering = useRef(false); const glRef = useRef<StyleGL | null>(null);
  const fileRef = useRef<HTMLInputElement>(null); const refFile = useRef<HTMLInputElement>(null);
  const currentCustom = useMemo(() => custom.find((c) => 'c:' + c.id === String(style)), [custom, style]);
  void currentCustom;
  const [styleKey, setStyleKey] = useState<string>('5');
  const styleRef = useRef(styleKey); styleRef.current = styleKey;

  useEffect(() => { loadStyles().then((s) => setCustom(s.sort((a, b) => b.createdAt - a.createdAt))); }, []);

  // Fuente de vídeo
  useEffect(() => {
    if (src.kind === 'demo') { vid.current = null; setDims({ w: 540, h: 960 }); return; }
    const v = document.createElement('video'); const url = URL.createObjectURL(src.item.blob); v.src = url; v.loop = true; v.muted = true; v.playsInline = true; v.crossOrigin = 'anonymous';
    v.onloadedmetadata = () => { const k = Math.min(1, 720 / Math.max(v.videoWidth, v.videoHeight)); setDims({ w: Math.round((v.videoWidth * k) / 2) * 2, h: Math.round((v.videoHeight * k) / 2) * 2 }); v.play().catch(() => {}); };
    vid.current = v; return () => { v.pause(); URL.revokeObjectURL(url); vid.current = null; };
  }, [src]);

  // Bucle WebGL
  useEffect(() => {
    if (!cv || !active) return; let gl: StyleGL; try { gl = new StyleGL(cv); glRef.current = gl; } catch (e: any) { app.toast('WebGL no disponible: ' + e.message); return; }
    if (!demoC.current) { demoC.current = document.createElement('canvas'); }
    let raf = 0; const loop = (ts: number) => {
      raf = requestAnimationFrame(loop); if (heavyBusy()) return;
      const t = ts / 1000, { intensity: I, custom: cs } = state.current, sk = styleRef.current;
      const v = vid.current; let tex: TexImageSource, sw: number, sh: number;
      if (v && v.readyState >= 2) { tex = v; sw = v.videoWidth; sh = v.videoHeight; }
      else { const d = demoC.current!; if (d.width !== cv.width) { d.width = cv.width; d.height = cv.height; } drawDemo(d.getContext('2d')!, d.width, d.height, t); tex = d; sw = d.width; sh = d.height; }
      const cst = sk.startsWith('c:') ? cs.find((c) => 'c:' + c.id === sk) : undefined;
      gl.draw(tex, sw, sh, cst ? 7 : +sk, I / 100, t, cst?.params);
    };
    raf = requestAnimationFrame(loop); return () => { cancelAnimationFrame(raf); glRef.current = null; };
  }, [cv, active]);

  const pickFile = (f?: File | null) => { if (!f) return; app.play(null); setSrc({ kind: 'video', item: { name: f.name, blob: f } }); };
  const fromGallery = async () => { const it = await app.pick(['video']); if (it) { app.play(null); setSrc({ kind: 'video', item: it }); } };

  const clone = async (f?: File | null) => {
    if (!f) return; setExtracting(true);
    const url = URL.createObjectURL(f); const v = document.createElement('video'); v.src = url; v.muted = true; v.playsInline = true;
    try {
      await new Promise<void>((r, j) => { v.onloadedmetadata = () => r(); v.onerror = () => j(new Error('No se pudo leer el vídeo')); });
      const params = await extractStyle(v);
      const cs: CustomStyle = { id: uid(), name: `Estilo clonado ${custom.length + 1}`, params, createdAt: Date.now() };
      await saveStyle(cs); setCustom((c) => [cs, ...c]); setStyleKey('c:' + cs.id); setStyle(7);
      app.toast('🧬 Estilo extraído y guardado en tu colección');
    } catch (e: any) { app.toast('Error: ' + e.message); } finally { URL.revokeObjectURL(url); setExtracting(false); }
  };

  const render = async (): Promise<string> => {
    if (!canRecord()) { app.toast(recordError()); return recordError(); }
    for (let i = 0; i < 30 && !cvRef.current; i++) await new Promise((r) => setTimeout(r, 100));
    const cv = cvRef.current; if (!cv) return 'Abre la pestaña Animate'; app.play(null); rendering.current = true; setProg(0); app.setBusy('animate', true); setPh('render', { state: 'run', err: undefined, engine: 'Shader WebGL local (bordes · grano · halación)', detail: 'grabando…' }); logAdd('info', 'animate', 'Render local con shader WebGL + MediaRecorder');
    const v = vid.current; const dur = v ? Math.min(60, v.duration || 8) : 6;
    let aud: MediaStream | null = null; try { if (v) { v.muted = false; aud = (v as any).captureStream?.() ?? null; if (aud && !aud.getAudioTracks().length) aud = null; } } catch { /* */ }
    if (v) { v.currentTime = 0; await v.play().catch(() => {}); }
    let rec; try { rec = startRecording(cv, 30, aud ? new MediaStream(aud.getAudioTracks()) : null, 7_000_000); } catch (e: any) { rendering.current = false; setProg(null); app.setBusy('animate', false); const ex = explainError(e); setPh('render', { state: 'err', err: ex }); logAdd('error', 'animate', ex.title + ' · ' + ex.detail); return ex.title; }
    const t0 = performance.now();
    await new Promise<void>((res) => { const tick = () => { const p = (performance.now() - t0) / 1000 / dur; setProg(Math.min(1, p)); if (p >= 1 || (v && v.ended)) res(); else requestAnimationFrame(tick); }; tick(); });
    let blob: Blob; try { blob = await rec.stop(); } catch (e: any) { if (v) v.muted = true; rendering.current = false; setProg(null); app.setBusy('animate', false); const ex = explainError(e); setPh('render', { state: 'err', err: ex }); logAdd('error', 'animate', ex.title + ' · ' + ex.detail); return ex.title; }
    if (v) v.muted = true; rendering.current = false; setProg(null); app.setBusy('animate', false); setPh('render', { state: 'ok', detail: `${(blob.size / 1048576).toFixed(1)} MB` });
    const nm = styleRef.current.startsWith('c:') ? custom.find((c) => 'c:' + c.id === styleRef.current)?.name ?? 'Estilo' : STYLES[+styleRef.current].name;
    const it = await app.addVideo({ blob, name: `Animate · ${nm}`, source: 'animate', duration: dur }); app.play(it); app.toast('Vídeo estilizado guardado'); return `Renderizado "${it.name}" (${dur.toFixed(1)} s)`;
  };
  const frameBlob = async (): Promise<Blob> => { if (!cv) throw new Error('Lienzo no disponible'); return new Promise((r, j) => cv.toBlob((b) => (b ? r(b) : j(new Error('No se pudo capturar el fotograma (canvas contaminado por CORS)'))), 'image/jpeg', 0.88)); };
  const stylePrompt = () => { const sk = styleRef.current; return sk.startsWith('c:') ? 'stylized illustration matching the reference palette, cinematic' : STYLE_PROMPTS[+sk]; };
  const aiFrame = async () => {
    const s = getSettings(); if (s.mode !== 'cloud' || !s.falKey) return app.toast('Activa Modo Cloud y añade tu clave Fal.ai en Ajustes');
    setAiBusy(true);
    try { setAiImg(await falStylizeFrame(await frameBlob(), stylePrompt(), intensity / 100)); }
    catch (e: any) { const ex = explainError(e, 'Fal.ai'); app.toast(ex.title); logAdd('error', 'animate', ex.title + ' · ' + ex.detail); } finally { setAiBusy(false); }
  };
  /** Transferencia de estilo real por IA: fotograma clave → estilizado (FLUX) → animación image-to-video (Kling/Wan/Luma). */
  const aiAnimate = async (): Promise<string> => {
    if (!hasAIVideo()) { app.toast('Añade una clave Fal.ai o Replicate y activa el Modo Cloud'); return 'Sin clave de IA'; }
    logClear(); setPhases((p) => p.map((x) => ({ ...x, state: 'idle', err: undefined, detail: undefined }))); setAiBusy(true); app.setBusy('animate', true);
    setPh('ai', { state: 'run', err: undefined, engine: getSettings().aiProvider === 'replicate' ? 'Replicate' : 'Fal.ai', detail: 'capturando fotograma…' });
    try {
      const frame = await frameBlob(); const dims = dims_(); const r = await aiStyleClip(frame, stylePrompt(), dims, intensity / 100, (x) => setPh('ai', { detail: x }));
      setPh('ai', { engine: r.engine, detail: 'descargando clip…' }); logAdd('info', 'animate', `Clip IA listo en ${r.engine}; descargando`, r.engine);
      const blob = await downloadBlob(r.url, 'IA'); const v = await loadVisual(blob, r.engine, 'video'); const d = (v.el as HTMLVideoElement).duration || 5; v.dispose();
      setPh('ai', { state: 'ok', detail: `${(blob.size / 1048576).toFixed(1)} MB` }); logAdd('ok', 'animate', `Clip IA ${(blob.size / 1048576).toFixed(1)} MB (${blob.type || 'video/mp4'})`, r.engine);
      const it = await app.addVideo({ blob, name: `Animate IA · ${r.engine.split('·')[1]?.trim() ?? 'IA'}`, source: 'animate', duration: d }); return `Clip IA generado: ${it.name}`;
    } catch (e: any) { const ex = explainError(e); setPh('ai', { state: 'err', err: ex, altLabel: 'fotograma estilizado' }); logAdd('error', 'animate', `${ex.title} · ${ex.detail}`); app.toast(ex.title); return ex.title; }
    finally { setAiBusy(false); app.setBusy('animate', false); }
  };
  const dims_ = (): '9:16' | '16:9' | '1:1' => { const r = dims.w / dims.h; return r > 1.3 ? '16:9' : r < 0.8 ? '9:16' : '1:1'; };
  const saveAi = async () => { if (!aiImg) return; const b = await downloadBlob(aiImg, 'Fal.ai'); await app.addVideo({ blob: b, name: 'Animate · fotograma IA', source: 'animate', kind: 'image', silent: true }); app.toast('Fotograma guardado en la galería'); };

  const rRef = useRef(render); rRef.current = render; const aiRef = useRef(aiAnimate); aiRef.current = aiAnimate;
  useEffect(() => {
    registerAgent('animate', {
      aiAnimate: () => aiRef.current(),
      apply: (a) => { const i = Math.max(0, Math.min(6, +a.style || 0)); setStyleKey(String(i)); setStyle(i); if (a.intensity != null) setIntensity(Math.max(0, Math.min(100, +a.intensity))); return `Estilo aplicado: ${STYLES[i].name}`; },
      render: async () => { await new Promise((r) => setTimeout(r, 500)); return rRef.current(); },
    });
  }, []);

  const choose = (k: string) => { setStyleKey(k); setStyle(k.startsWith('c:') ? 7 : +k); };
  const st = settingsCloud();
  return (
    <div className="p-4 space-y-5">
      <div className="px-1"><h2 className="text-lg font-extrabold">Animate</h2><p className="text-xs text-zinc-400">Anima personajes vectoriales y estiliza vídeos o fotos. El visor de personajes funciona sin conexión.</p></div>
      <LiveCanvas active={active} width={dims.w} height={dims.h} setRef={setCv} />
      <PoseLab active={active} />
      <Card className="space-y-3">
        <Label>Vídeo de origen</Label>
        <div className="flex items-center gap-3 text-sm"><Film size={18} className="text-brand-soft" /><span className="flex-1 truncate">{src.kind === 'demo' ? 'Escena demo (sandbox)' : src.item.name}</span></div>
        <div className="grid grid-cols-2 gap-2">
          <Btn variant="ghost" onClick={() => fileRef.current?.click()}><Upload size={17} /> Subir vídeo</Btn>
          <Btn variant="ghost" onClick={fromGallery}><Library size={17} /> Mi galería</Btn>
        </div>
        {src.kind === 'video' && <button onClick={() => setSrc({ kind: 'demo' })} className="text-xs text-zinc-500 underline min-h-[32px]">Volver a la escena demo</button>}
        <input ref={fileRef} type="file" accept="video/*" hidden onChange={(e) => { pickFile(e.target.files?.[0]); e.target.value = ''; }} />
      </Card>

      <div>
        <Label>7 estilos predefinidos</Label>
        <div className="grid grid-cols-2 gap-3">
          {STYLES.map((s) => {
            const on = styleKey === String(s.id);
            return (
              <button key={s.id} onClick={() => choose(String(s.id))} className={`relative min-h-[88px] rounded-3xl p-3 text-left overflow-hidden border-2 transition ${on ? 'border-white' : 'border-transparent'} bg-gradient-to-br ${s.grad}`}>
                <span className="text-2xl drop-shadow">{s.emoji}</span>
                <span className="block mt-2 text-[13px] font-extrabold text-black/85 leading-tight">{s.name}</span>
                {on && <span className="absolute top-2 right-2 w-6 h-6 rounded-full bg-black/70 grid place-items-center"><Check size={14} /></span>}
              </button>
            );
          })}
        </div>
      </div>

      <Card><Slider label="Intensidad de estilo" value={intensity} min={0} max={100} onChange={setIntensity} fmt={(v) => v + '%'} /></Card>

      <Card className="space-y-3">
        <Label>Clonador de estilo · Style Extractor</Label>
        <p className="text-xs text-zinc-400">Sube un vídeo de referencia: muestreo fotogramas en Canvas, extraigo su paleta (k-means), contraste, saturación y densidad de trazo, y lo guardo como estilo reutilizable.</p>
        <Btn variant="hot" className="w-full min-h-[56px] text-base" onClick={() => refFile.current?.click()} disabled={extracting}>{extracting ? <Loader2 className="animate-spin" size={20} /> : <Dna size={20} />} {extracting ? 'Analizando paleta y trazo…' : 'Clonar estilo desde vídeo'}</Btn>
        <input ref={refFile} type="file" accept="video/*" hidden onChange={(e) => { clone(e.target.files?.[0]); e.target.value = ''; }} />
        {custom.length > 0 && (
          <div className="space-y-2 pt-1">
            <Label>Mi colección ({custom.length})</Label>
            {custom.map((c) => (
              <button key={c.id} onClick={() => choose('c:' + c.id)} className={`w-full min-h-[56px] rounded-2xl p-2.5 flex items-center gap-3 border-2 bg-ink-700 ${styleKey === 'c:' + c.id ? 'border-brand' : 'border-transparent'}`}>
                <span className="flex rounded-lg overflow-hidden w-24 h-9 shrink-0">{c.params.palette.map((p, i) => <span key={i} className="flex-1" style={{ background: `rgb(${p.join(',')})` }} />)}</span>
                <span className="flex-1 text-left text-sm font-semibold truncate">{c.name}</span>
                <span className="text-[10px] text-zinc-500">c×{c.params.contrast.toFixed(1)}</span>
              </button>
            ))}
          </div>
        )}
      </Card>

      <div className="space-y-3 pb-24">
        {prog !== null && <Progress value={prog} label="Grabando con shader (tiempo real)…" />}
        <Btn variant="primary" className="w-full min-h-[52px]" onClick={async () => { const m = await render(); if (!/Renderizado/.test(m)) app.toast('❌ ' + m.slice(0, 100)); else app.toast('✓ Vídeo estilizado generado'); }} disabled={prog !== null}><Sparkles size={18} /> Renderizar y guardar vídeo</Btn>
        <Card className="space-y-2">
          <Label right={<span className={`text-[11px] font-bold ${st ? 'text-emerald-400' : 'text-zinc-500'}`}>{st ? '● IA lista' : 'Requiere Modo Cloud'}</span>}>Estilo real por IA (img2vid · Fal.ai / Replicate)</Label>
          <p className="text-[11px] text-zinc-500">Con clave: el fotograma actual se estiliza con FLUX y se anima con Kling/Wan/Luma (elige el modelo en Ajustes). Sin clave: shader local con bordes, grano fílmico y halación.</p>
          <Btn variant="hot" className="w-full min-h-[52px]" onClick={() => aiAnimate()} disabled={aiBusy || !st}>{aiBusy ? <Loader2 className="animate-spin" size={18} /> : <Cloud size={18} />} Animar con IA (img → vídeo)</Btn>
          <Btn variant="soft" className="w-full" onClick={aiFrame} disabled={aiBusy || !st}><Sparkles size={17} /> Solo estilizar fotograma</Btn>
          {aiImg && (<div className="space-y-2"><img src={aiImg} crossOrigin="anonymous" className="w-full rounded-2xl" /><Btn variant="ghost" className="w-full" onClick={saveAi}><Download size={17} /> Guardar en galería interna</Btn></div>)}
          <PhaseMonitor phases={phases} onRetry={(id) => (id === 'ai' ? aiAnimate() : render())} onAlt={(id) => (id === 'ai' ? aiFrame() : render())} busy={aiBusy || prog !== null} />
        </Card>
      </div>
    </div>
  );
}
function settingsCloud() { return hasAIVideo(); }
