import { canRecord, recordError } from '../lib/caps';
import { useEffect, useRef, useState } from 'react';
import { Rocket, FileText, Mic2, Music2, Film, Check, Loader2, Play, Square, Plus, Trash2, Share2, Scissors, Volume2, Wand2, Info } from 'lucide-react';
import { useApp } from '../store';
import LiveCanvas from '../components/LiveCanvas';
import { Btn, Card, Label, Pill, Progress, Slider, Switch } from '../components/ui';
import { ASPECTS, type Aspect, type VideoItem } from '../types';
import { catOf, type Block, type CatId } from '../lib/blocks';
import { drawBlock } from '../lib/blockRender';
import { TRACKS, buildMix, decode, renderMusic, synthVoice, type VoiceClip } from '../lib/audio';
import { cancelSpeech, getVoices, hasTTS, hasWebAudio, newAudioContext, onVoices, speak } from '../lib/caps';
import { elevenTTS, llmJSON, openaiTTS } from '../lib/apiClient';
import { getSettings, hasLLM, useSettings } from '../lib/settings';
import { runFor, startRecording } from '../lib/recorder';
import { registerAgent } from '../lib/agents';
import PhaseMonitor, { type PhaseView } from '../components/PhaseMonitor';
import { ApiError, explainError, logAdd, logClear } from '../lib/log';
import { localKeywords } from '../lib/providers';
import { ENG_LABEL, engineChain, fetchClip, pool, type Eng } from '../lib/footage';
import { GRADES, captionAt, drawCover, finish, kenBurns, loadVisual, popCaption, ratioOf, transition, type GradeId, type Visual } from '../lib/compose';
import { hasAIVideo, setSettings } from '../lib/settings';

interface MScene { id: string; text: string; title: string; sub: string; cat: CatId; visual?: string; kw?: string }
const wc = (s: string) => s.split(/\s+/).filter(Boolean).length;
const estDur = (s: MScene, rate: number) => Math.max(2.8, wc(s.text) / (2.6 * rate) + 0.9);
const PAL_BY: [RegExp, number][] = [[/neón|neon|tecno|gaming|app/i, 0], [/viaje|playa|verano/i, 1], [/mar|agua/i, 2], [/natur|eco|verde/i, 3], [/empresa|negocio|startup|ventas/i, 4], [/lujo|oro|premium/i, 7], [/fitness|deporte|energ|oferta/i, 9], [/fiesta|música|musica|moda/i, 6]];
const TR = 0.55; // duración de la transición entre escenas
const PHASES0: PhaseView[] = [
  { id: 'script', label: 'Guion', state: 'idle' }, { id: 'media', label: 'Obtención / generación de clips', state: 'idle' },
  { id: 'audio', label: 'Voz y mezcla de audio', state: 'idle' }, { id: 'render', label: 'Composición y renderizado final', state: 'idle' },
];
const ORDER = ['script', 'media', 'audio', 'render'] as const; type PhaseId = (typeof ORDER)[number];

function localScript(idea: string): MScene[] {
  const topic = idea.trim().split(/\s+/).slice(0, 7).join(' ') || 'tu idea';
  const T = topic.charAt(0).toUpperCase() + topic.slice(1);
  const kw = localKeywords(idea);
  const mk = (cat: CatId, text: string, title: string, sub = ''): MScene => ({ id: Math.random().toString(36).slice(2), cat, text, title, sub, kw });
  return [
    mk('intro', `¿Y si ${topic} pudiera cambiarlo todo?`, T.toUpperCase(), 'Descúbrelo'),
    mk('text', `Mucha gente todavía no aprovecha ${topic}, y se pierde lo mejor.`, 'El problema', ''),
    mk('subs', `Con un enfoque simple, ${topic} se vuelve fácil, rápido y mucho más divertido.`, 'Así de fácil con ' + topic, ''),
    mk('corp', `Miles de personas ya lo usan cada día y los resultados hablan por sí solos.`, '+10.000 usuarios felices', 'Resultados reales'),
    mk('cta', `Sigue esta cuenta y empieza hoy mismo. ¡Te esperamos!`, 'Síguenos', 'y empieza hoy'),
  ];
}

export default function Montage({ active }: { active: boolean }) {
  const app = useApp(); const st = useSettings();
  const [idea, setIdea] = useState('');
  const [aspect, setAspect] = useState<Aspect>('9:16');
  const [step, setStep] = useState(0);
  const [scenes, setScenes] = useState<MScene[]>([]);
  const [engine, setEngine] = useState<'web' | 'openai' | 'eleven' | 'tone'>(hasTTS() ? 'web' : 'tone');
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [lang, setLang] = useState('es');
  const [voiceURI, setVoiceURI] = useState('');
  const [oaVoice, setOaVoice] = useState('nova');
  const [rate, setRate] = useState(1);
  const [track, setTrack] = useState('chill');
  const [musicVol, setMusicVol] = useState(0.45);
  const [duck, setDuck] = useState(true);
  const [duckLevel, setDuckLevel] = useState(0.25);
  const [captions, setCaptions] = useState(true);
  const [speakLive, setSpeakLive] = useState(true);
  const [trans, setTrans] = useState<'cross' | 'zoom'>('cross');
  const [busy, setBusy] = useState<string | null>(null);
  const [prog, setProg] = useState<number | null>(null);
  const [result, setResult] = useState<VideoItem | null>(null);
  const [cv, setCv] = useState<HTMLCanvasElement | null>(null);
  const [previewing, setPreviewing] = useState<string | null>(null);
  const [phases, setPhases] = useState<PhaseView[]>(PHASES0);
  const { w, h } = ASPECTS[aspect];
  const cvRef = useRef<HTMLCanvasElement | null>(null); cvRef.current = cv;
  const rendering = useRef(false); const stopFlag = useRef({ cancelled: false });
  const S = useRef({ scenes, rate, captions, idea, aspect, engine, trans }); S.current = { scenes, rate, captions, idea, aspect, engine, trans };
  const cache = useRef<Record<string, AudioBuffer>>({}); const prevAC = useRef<AudioContext | null>(null);
  // Estado del pipeline: se conserva entre reintentos para no perder progreso (ni gastar créditos de IA dos veces)
  const pipe = useRef({ blobs: {} as Record<string, { blob: Blob; engine: string; kind: 'video' | 'image'; via: Eng }>, clips: null as (AudioBuffer | null)[] | null, durs: null as number[] | null, music: null as AudioBuffer | null, audioEng: '' });
  const alt = useRef({ script: false, media: 0, audio: false, render: false });
  const running = useRef(false);

  useEffect(() => { const load = () => setVoices(getVoices()); load(); return onVoices(load); }, []);
  const vlist = voices.filter((v) => v.lang.toLowerCase().startsWith(lang));
  useEffect(() => { if (!vlist.find((v) => v.voiceURI === voiceURI)) setVoiceURI(vlist[0]?.voiceURI ?? ''); }, [lang, voices]); // eslint-disable-line
  useEffect(() => { if (engine === 'web' && !hasTTS()) setEngine('tone'); if (engine === 'openai' && !st.openaiKey) setEngine('web'); if (engine === 'eleven' && !st.elevenKey) setEngine('web'); }, [st, engine]);

  const setPh = (id: PhaseId, p: Partial<PhaseView>) => setPhases((ps) => ps.map((x) => (x.id === id ? { ...x, ...p } : x)));
  const palIdx = () => PAL_BY.find(([r]) => r.test(S.current.idea))?.[1] ?? 6;
  const fallbackFrame = (g: CanvasRenderingContext2D, i: number, lt: number, d: number) => {
    const s = S.current.scenes[i]; const blk: Block = { id: 'm' + i, name: '', cat: s.cat, variant: (i * 2 + 1) % 5, pal: palIdx(), dur: Math.max(d, 1.5) };
    drawBlock(g, w, h, Math.min(lt, blk.dur), blk, s.title, s.sub);
  };

  // Composición de un fotograma: metraje real + Ken Burns + transición + grading + subtítulos CapCut
  const frameNo = useRef(0); const lastIdx = useRef(-1);
  const compose = (g: CanvasRenderingContext2D, t: number, durs: number[], vis: (Visual | null)[]) => {
    const sc = S.current.scenes; if (!sc.length) return; const grade = getSettings().grade as GradeId; frameNo.current++;
    let acc = 0, i = 0; while (i < sc.length - 1 && t >= acc + durs[i]) { acc += durs[i]; i++; }
    const d = durs[i], lt = Math.min(t - acc, d);
    const play = (v: Visual | null, restart = false) => { if (v?.kind === 'video') { const el = v.el as HTMLVideoElement; if (restart) { try { el.currentTime = 0; } catch { /* */ } } if (el.paused) el.play().catch(() => {}); } };
    if (i !== lastIdx.current) { play(vis[i], true); lastIdx.current = i; }
    if (i + 1 < sc.length && lt > d - TR - 0.4) play(vis[i + 1], true);
    const one = (k: number, ltk: number, o: { zoomMul: number; blur: number; alpha: number }) => {
      const v = vis[k];
      if (v) { const kb = kenBurns(k, ltk / durs[k]); drawCover(g, w, h, v.el, v.w || (v.el as any).videoWidth, v.h || (v.el as any).videoHeight, kb.zoom * o.zoomMul, kb.px, kb.py, o.alpha, o.blur ? `blur(${o.blur.toFixed(1)}px)` : '', grade); }
      else { g.save(); g.globalAlpha = o.alpha; fallbackFrame(g, k, ltk, durs[k]); g.restore(); }
    };
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    if (i > 0 && lt < TR) transition(g, w, h, S.current.trans, lt / TR, (o) => one(i - 1, durs[i - 1] + lt, o), (o) => one(i, lt, o));
    else one(i, lt, { zoomMul: 1, blur: 0, alpha: 1 });
    if (vis[i] || vis.some(Boolean)) finish(g, w, h, grade, frameNo.current);
    const s = sc[i];
    if (S.current.captions && s.text && !(i > 0 && lt < 0.15)) { const c = captionAt(s.text, lt, d); if (c) popCaption(g, w, h, c.words, c.active, c.pop); }
    if (!vis[i] && s.cat !== 'subs' && false) void 0;
    const fi = Math.min(t / 0.35, 1), fo = Math.min((durs.reduce((a, b) => a + b, 0) - t) / 0.45, 1); const f = Math.min(fi, fo);
    if (f < 1) { g.save(); g.globalAlpha = 1 - Math.max(0, f); g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.restore(); }
  };

  // vista previa en vivo (gráficos locales hasta que se obtiene el metraje)
  useEffect(() => {
    if (!cv || !active) return; const g = cv.getContext('2d')!; let raf = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop); if (rendering.current) return; const sc = S.current.scenes;
      if (!sc.length) { drawBlock(g, w, h, (performance.now() / 1000) % 3, { id: 'x', name: '', cat: 'intro', variant: 0, pal: 0, dur: 3 } as Block, 'OPEN MONTAGE', 'tu idea → vídeo completo'); return; }
      const durs = sc.map((s) => estDur(s, S.current.rate)), T = durs.reduce((a, b) => a + b, 0); const t = (performance.now() / 1000) % T;
      let acc = 0, i = 0; while (i < sc.length - 1 && t >= acc + durs[i]) { acc += durs[i]; i++; }
      fallbackFrame(g, i, t - acc, durs[i]);
    }; raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
  }, [cv, active, w, h]); // eslint-disable-line

  // ---------- Fase 1: guion
  const genScript = async (text = idea): Promise<string> => {
    if (!text.trim()) { app.toast('Escribe tu idea'); throw new Error('Falta la idea'); }
    setIdea(text); S.current.idea = text; setBusy('guion'); setPh('script', { state: 'run', err: undefined, engine: undefined, detail: undefined });
    try {
      let sc: MScene[]; let eng = 'Local';
      if (hasLLM() && !alt.current.script) {
        try {
          const r = await llmJSON('Eres guionista y director de vídeos cortos. Devuelve JSON {"scenes":[{"narration":"frase natural de locución (máx 22 palabras)","title":"texto en pantalla (máx 6 palabras)","sub":"opcional","category":"intro|text|subs|corp|social|cta|lower","visual":"English video-generation prompt: concrete cinematic shot, subject, action, camera movement, lighting, photorealistic, no text","keywords":"2-3 English words for a stock-footage search"}]} con 5 escenas: gancho, problema, solución, prueba y llamada a la acción. Locución y títulos en el mismo idioma que la idea.', text);
          sc = (r.scenes ?? r).slice(0, 8).map((x: any) => ({ id: Math.random().toString(36).slice(2), text: String(x.narration ?? ''), title: String(x.title ?? ''), sub: String(x.sub ?? ''), cat: catOf(x.category) ? x.category : 'text', visual: x.visual ? String(x.visual) : undefined, kw: x.keywords ? String(x.keywords) : undefined }));
          eng = getSettings().geminiKey ? 'Gemini' : 'OpenAI';
        } catch (e: any) { const ex = explainError(e, getSettings().geminiKey ? 'Gemini' : 'OpenAI'); logAdd('warn', 'montage', `LLM falló → guion local · ${ex.title}: ${ex.detail}`); sc = localScript(text); }
      } else sc = localScript(text);
      setScenes(sc); S.current.scenes = sc; setResult(null); pipe.current = { ...pipe.current, blobs: {}, clips: null, durs: null, music: null };
      setPh('script', { state: 'ok', engine: eng, detail: `${sc.length} escenas` }); logAdd('ok', 'montage', `Guion listo: ${sc.length} escenas (${eng})`, eng);
      return `Guion de ${sc.length} escenas`;
    } finally { setBusy(null); }
  };

  // ---------- Fase 2: clips (IA Cloud → Pexels → Pixabay → local)
  const mediaPhase = async () => {
    const sc = S.current.scenes; const chain = engineChain(); const eng = chain[Math.min(alt.current.media, chain.length - 1)]; const ratio = ratioOf(S.current.aspect); const cur = getSettings();
    setPh('media', { state: 'run', err: undefined, engine: ENG_LABEL[eng], detail: 'preparando…' }); logAdd('info', 'montage', `Obtención de clips con motor: ${ENG_LABEL[eng]}`, ENG_LABEL[eng]);
    if (eng === 'local') {
      if (cur.mode !== 'cloud') logAdd('warn', 'montage', 'Modo Local activo: sin llamadas de red. Activa «Modo API Cloud» en Ajustes para usar clips reales (Pexels/IA).');
      else if (!cur.pexelsKey && !cur.pixabayKey && !hasAIVideo()) logAdd('warn', 'montage', 'No hay clave de vídeo (IA, Pexels o Pixabay): se usan gráficos Canvas básicos. Consigue una clave gratuita de Pexels en pexels.com/api y pégala en Ajustes.');
      sc.forEach((s) => { delete pipe.current.blobs[s.id]; }); setPh('media', { state: 'ok', engine: ENG_LABEL.local, detail: 'gráficos generados en el dispositivo' }); return;
    }
    let done = 0; const used = new Set<string>(Object.values(pipe.current.blobs).map((b) => b.engine));
    if (eng === 'ai') logAdd('warn', 'montage', `Generando ${sc.length} clips con IA (${cur.aiProvider === 'replicate' ? 'Replicate' : 'Fal.ai'}); consume créditos y puede tardar varios minutos.`, 'IA Cloud');
    await pool(sc, eng === 'ai' ? 3 : 2, async (s, i) => {
      const have = pipe.current.blobs[s.id]; if (have && have.via === eng) { done++; return; }
      const q = s.kw || localKeywords(s.title, s.text); const prompt = s.visual || `${s.title}. ${s.text}. Cinematic, photorealistic, natural light, shallow depth of field, smooth camera movement`;
      const clip = await fetchClip(eng, { query: q, prompt, idea: S.current.idea }, ratio, used, (x) => setPh('media', { detail: `escena ${i + 1}: ${x}` })); const { blob, engine: engLabel, kind } = clip;
      const v = await loadVisual(blob, engLabel, kind === 'image' ? 'image' : undefined); const dims = `${v.w}×${v.h}`; v.dispose(); // valida el códec ahora, no en pleno render
      pipe.current.blobs[s.id] = { blob, engine: engLabel, kind: v.kind, via: eng }; done++;
      setPh('media', { detail: `${done}/${sc.length} clips · ${(blob.size / 1048576).toFixed(1)} MB` }); logAdd('ok', 'montage', `Escena ${i + 1}: ${engLabel} · ${dims} · ${(blob.size / 1048576).toFixed(1)} MB`, engLabel);
    });
    setPh('media', { state: 'ok', engine: ENG_LABEL[eng], detail: `${done} clips listos` });
  };

  // ---------- Fase 3: voz + música
  const speakWeb = (text: string, onEnd?: () => void) => speak(text, { voiceURI, lang, rate, onEnd });
  const ttsBlob = async (text: string, eng = S.current.engine) => (eng === 'openai' ? openaiTTS(text, oaVoice, rate) : elevenTTS(text));
  const audioPhase = async () => {
    const sc = S.current.scenes; let eng = S.current.engine as 'web' | 'openai' | 'eleven' | 'tone' | 'none'; if (alt.current.audio) eng = eng === 'tone' ? 'none' : 'tone';
    const name = { web: 'Voz del sistema (solo en directo)', openai: 'OpenAI TTS', eleven: 'ElevenLabs', tone: 'Locución sintetizada (Web Audio)', none: 'Sin locución' }[eng];
    setPh('audio', { state: 'run', err: undefined, engine: name, detail: 'generando…' }); logAdd('info', 'montage', `Voz con motor: ${name}`, name);
    if ((eng === 'openai' || eng === 'eleven') && getSettings().mode !== 'cloud') throw new ApiError('nokey', 'Activa el Modo API Cloud en Ajustes para usar voces de IA', undefined, name);
    const clips: (AudioBuffer | null)[] = []; const durs: number[] = [];
    for (let i = 0; i < sc.length; i++) {
      if (eng === 'web' || eng === 'none') { clips.push(null); durs.push(estDur(sc[i], rate)); }
      else if (eng === 'tone') { const b = await synthVoice(sc[i].text, rate); clips.push(b); durs.push(Math.max(2.6, b.duration + 0.9)); }
      else { const b = await decode(await ttsBlob(sc[i].text, eng)); clips.push(b); durs.push(Math.max(2.6, b.duration + 0.9)); }
      setPh('audio', { detail: `locución ${i + 1}/${sc.length}` }); setProg(0.3 + ((i + 1) / sc.length) * 0.2);
    }
    const total = durs.reduce((a, b) => a + b, 0); const tr = TRACKS.find((t) => t.id === track); setPh('audio', { detail: 'mezclando música…' });
    pipe.current.music = tr ? await renderMusic(tr, total + 1) : null; pipe.current.clips = clips; pipe.current.durs = durs; pipe.current.audioEng = eng;
    setPh('audio', { state: 'ok', engine: name, detail: `${total.toFixed(0)} s · ${tr ? tr.name : 'sin música'}${duck ? ' · auto-ducking' : ''}` }); logAdd('ok', 'montage', `Audio listo: ${total.toFixed(1)} s, ${clips.filter(Boolean).length} locuciones${duck ? ', auto-ducking activo' : ''}`);
  };

  // ---------- Fase 4: composición y render
  const renderPhase = async (): Promise<VideoItem> => {
    if (!canRecord()) throw new ApiError('record', recordError());
    const sc = S.current.scenes; if (!pipe.current.durs || !pipe.current.clips) throw new Error('Falta el audio: reintenta el paso 3');
    if (!cvRef.current) { app.setTab('montage'); for (let i = 0; i < 30 && !cvRef.current; i++) await new Promise((r) => setTimeout(r, 100)); }
    const cv = cvRef.current; if (!cv) throw new Error('Abre la pestaña Montage para renderizar'); const g = cv.getContext('2d')!;
    const { durs, clips, music, audioEng } = pipe.current; const total = durs.reduce((a, b) => a + b, 0); const starts: number[] = []; durs.reduce((a, d, i) => (starts[i] = a, a + d), 0);
    setPh('render', { state: 'run', err: undefined, engine: 'Canvas + MediaRecorder', detail: 'cargando clips…' }); rendering.current = true; stopFlag.current = { cancelled: false }; app.play(null); app.setBusy('montage', true); setProg(0.5);
    const vis: (Visual | null)[] = []; const timers: number[] = []; let mix: ReturnType<typeof buildMix> | null = null;
    try {
      for (const s of sc) { const b = pipe.current.blobs[s.id]; vis.push(b ? await loadVisual(b.blob, b.engine, b.kind) : null); }
      const vc: VoiceClip[] = clips.map((b, i) => (b ? { buffer: b, at: starts[i] + 0.25 } : null)).filter(Boolean) as VoiceClip[];
      mix = buildMix(music, vc, { duck, duckLevel, musicVol, total }); await mix.ctx.resume();
      const nAudio = mix.stream.getAudioTracks().length; logAdd(nAudio ? 'ok' : 'error', 'render', `Pista de audio mezclada: ${nAudio} (voz ${vc.length} + música ${music ? 'sí' : 'no'})`);
      lastIdx.current = -1; setPh('render', { detail: 'grabando…' });
      const rec = startRecording(cv, 30, mix.stream, 6_000_000, alt.current.render); mix.start();
      if (audioEng === 'web' && speakLive && hasTTS()) sc.forEach((s, i) => timers.push(window.setTimeout(() => speakWeb(s.text), (starts[i] + 0.25) * 1000)));
      await runFor(total + 0.3, (t) => compose(g, Math.min(t, total - 0.001), durs, vis), (p) => { setProg(0.5 + p * 0.48); setPh('render', { detail: `${Math.round(p * 100)} %` }); }, stopFlag.current);
      timers.forEach(clearTimeout); cancelSpeech(); const blob = await rec.stop(); mix.stop(); mix = null;
      if (stopFlag.current.cancelled) throw new Error('Render cancelado');
      const it = await app.addVideo({ blob, name: `Montage · ${S.current.idea.slice(0, 30) || 'vídeo'}`, source: 'montage', duration: total });
      setResult(it); setProg(1); setPh('render', { state: 'ok', detail: `${(blob.size / 1048576).toFixed(1)} MB · ${rec.mime.split(';')[0]}` }); logAdd('ok', 'render', `Render completo: ${(blob.size / 1048576).toFixed(2)} MB (${rec.mime})`); return it;
    } finally {
      timers.forEach(clearTimeout); cancelSpeech(); try { mix?.stop(); } catch { /* */ }
      vis.forEach((v) => v?.dispose()); // libera blob URLs y decodificadores al terminar cada render
      rendering.current = false; app.setBusy('montage', false);
    }
  };

  const RUN: Record<PhaseId, () => Promise<unknown>> = { script: () => genScript(S.current.idea), media: mediaPhase, audio: audioPhase, render: renderPhase };
  const altLabelFor = (id: PhaseId): string => {
    if (id === 'script') return 'guion local';
    if (id === 'media') { const c = engineChain(); const n = c[Math.min(alt.current.media + 1, c.length - 1)]; return ENG_LABEL[n]; }
    if (id === 'audio') return S.current.engine === 'tone' ? 'sin locución' : 'voz sintetizada';
    return 'WebM VP8 · 3 Mbps';
  };
  const failPhase = (id: PhaseId, e: any) => {
    const ex = explainError(e, id === 'media' ? ENG_LABEL[engineChain()[Math.min(alt.current.media, engineChain().length - 1)]] : undefined);
    setPh(id, { state: 'err', err: ex, altLabel: altLabelFor(id) }); logAdd('error', 'montage', `Paso «${PHASES0.find((p) => p.id === id)!.label}» falló · ${ex.title} · ${ex.detail}`); setBusy(null); setProg(null);
    return new Error(`${ex.title}. ${ex.fix}`);
  };
  /** Ejecuta desde `from` hasta el final. Si un paso falla se marca en rojo, se conserva todo lo hecho y el flujo queda a la espera de «reintentar» o «modo alternativo». */
  const runFrom = async (from: PhaseId): Promise<VideoItem | null> => {
    if (running.current) return null; running.current = true; let out: VideoItem | null = null;
    try {
      for (const id of ORDER.slice(ORDER.indexOf(from))) {
        try { setBusy(PHASES0.find((p) => p.id === id)!.label); setProg(0.05 + ORDER.indexOf(id) * 0.2); const r = await RUN[id](); if (id === 'render') out = r as VideoItem; }
        catch (e: any) { throw failPhase(id, e); }
      }
    } finally { running.current = false; setBusy(null); setProg(null); }
    return out;
  };
  const retry = (id: string) => { runFrom(id as PhaseId).catch(() => {}); };
  const useAlt = (id: string) => {
    const k = id as PhaseId; if (k === 'script') alt.current.script = true; else if (k === 'media') alt.current.media++; else if (k === 'audio') alt.current.audio = true; else alt.current.render = true;
    logAdd('warn', 'montage', `Modo alternativo en «${PHASES0.find((p) => p.id === id)!.label}»: ${altLabelFor(k)}`); runFrom(k).catch(() => {});
  };
  const resetPipe = () => { pipe.current = { blobs: {}, clips: null, durs: null, music: null, audioEng: '' }; alt.current = { script: false, media: 0, audio: false, render: false }; setPhases(PHASES0.map((p) => ({ ...p }))); logClear(); };

  const previewVoice = async () => {
    const t = scenes[0]?.text || 'Hola, así sonará la voz en off de tu vídeo.';
    if (engine === 'web') { if (!hasTTS()) { setEngine('tone'); return app.toast('Este dispositivo no tiene voz local; uso la pista sintetizada de prueba'); } setPreviewing('voz'); if (!speakWeb(t, () => setPreviewing(null))) setPreviewing(null); return; }
    if (engine === 'tone') { setPreviewing('voz'); try { const b = await synthVoice(t, rate); const ac = newAudioContext(); const src = ac.createBufferSource(); src.buffer = b; src.connect(ac.destination); src.onended = () => { setPreviewing(null); ac.close(); }; src.start(); } catch (e: any) { app.toast('Audio: ' + e.message); setPreviewing(null); } return; }
    setPreviewing('voz'); try { const b = await ttsBlob(t); const url = URL.createObjectURL(b); const a = new Audio(url); a.onended = () => { setPreviewing(null); URL.revokeObjectURL(url); }; await a.play(); } catch (e: any) { app.toast('TTS: ' + explainError(e).title); setPreviewing(null); }
  };
  const previewMusic = async (id: string) => {
    prevAC.current?.close(); prevAC.current = null; if (previewing === 'm' + id) return setPreviewing(null);
    setPreviewing('m' + id); const tr = TRACKS.find((t) => t.id === id)!; const buf = cache.current[id] ?? (cache.current[id] = await renderMusic(tr, 10));
    const ac = newAudioContext(); prevAC.current = ac; const s = ac.createBufferSource(); s.buffer = buf; s.connect(ac.destination); s.onended = () => setPreviewing((p) => (p === 'm' + id ? null : p)); s.start();
  };
  useEffect(() => () => { prevAC.current?.close(); cancelSpeech(); }, []);

  const renderFinal = async (): Promise<string> => {
    const sc = S.current.scenes; if (!sc.length) { app.toast('Primero crea el guion'); throw new Error('Sin guion'); }
    const it = await runFrom(pipe.current.durs ? 'render' : 'media'); if (!it) throw new Error('Hay un proceso en curso o un paso falló: revisa el monitor');
    return `Vídeo final "${it.name}" listo para revisar (${(it.duration ?? 0).toFixed(0)} s, ${pipe.current.audioEng})`;
  };
  const autopilot = async (text = idea): Promise<string> => {
    const base = text || S.current.idea; if (!base.trim()) { app.toast('Escribe tu idea primero'); throw new Error('Falta la idea'); }
    app.setTab('montage'); resetPipe(); setIdea(base); S.current.idea = base;
    const it = await runFrom('script'); if (!it) throw new Error('El proceso no terminó: revisa el monitor de fases');
    return `Vídeo final "${it.name}" listo: se abrió la pantalla de revisión para que confirmes si lo guardas en la galería`;
  };
  const aRef = useRef(autopilot); aRef.current = autopilot;
  useEffect(() => { registerAgent('montage', { autopilot: (a) => aRef.current(a?.idea) }); }, []);

  const patch = (i: number, p: Partial<MScene>) => setScenes((s) => s.map((x, k) => (k === i ? { ...x, ...p } : x)));
  const total = scenes.reduce((a, s) => a + estDur(s, rate), 0);
  const stepState = (i: number) => (i === 0 ? scenes.length > 0 : i === 3 ? !!result : step > i);
  const Header = ({ i, icon: I, title, sub }: { i: number; icon: typeof FileText; title: string; sub: string }) => (
    <button onClick={() => setStep(i)} className="w-full min-h-[60px] flex items-center gap-3 text-left">
      <span className={`w-10 h-10 rounded-full grid place-items-center shrink-0 ${stepState(i) ? 'bg-emerald-500 text-black' : step === i ? 'bg-brand text-white' : 'bg-ink-600 text-zinc-400'}`}>{stepState(i) ? <Check size={19} /> : <I size={19} />}</span>
      <span className="flex-1"><span className="block font-bold">{i + 1}. {title}</span><span className="block text-xs text-zinc-400">{sub}</span></span>
    </button>
  );
  const rail = (i: number, children: React.ReactNode) => (
    <div className="flex gap-3"><div className="flex flex-col items-center w-10 shrink-0"><div className={`flex-1 w-0.5 ${i < 3 ? 'bg-ink-500' : ''}`} /></div><div className="flex-1 pb-4 pt-1 min-w-0 space-y-4">{children}</div></div>
  );

  return (
    <div className="p-4 space-y-4">
      <LiveCanvas active={active} width={w} height={h} setRef={setCv} />
      <Card className="space-y-3">
        <Label>Tu idea</Label>
        <textarea value={idea} onChange={(e) => setIdea(e.target.value)} rows={2} placeholder="Ej: Presentar mi app de recetas saludables para estudiantes" className="w-full bg-ink-700 rounded-2xl p-3 outline-none border border-white/10 focus:border-brand resize-none text-base" />
        <div className="flex gap-2">{(['9:16', '16:9', '1:1'] as Aspect[]).map((a) => <Pill key={a} on={aspect === a} onClick={() => setAspect(a)} className="flex-1">{a}</Pill>)}</div>
        <Btn variant="hot" className="w-full min-h-[56px] text-base" onClick={() => autopilot().catch(() => {})} disabled={!!busy || prog !== null}><Rocket size={20} /> Piloto automático</Btn>
        {(() => { const c = engineChain(); const e = c[0]; return <p className={`text-[11px] rounded-xl px-3 py-2 ${e === 'local' ? 'bg-amber-500/10 text-amber-200' : 'bg-emerald-500/10 text-emerald-200'}`}>{e === 'local' ? <>Sin clave de vídeo activa: se usarán gráficos Canvas básicos. Para clips reales HD añade una clave gratuita de <b>Pexels</b> (o IA Fal/Replicate) en Ajustes y activa el Modo Cloud.</> : <>Metraje: <b>{ENG_LABEL[e]}</b>{c.length > 2 ? ` → ${c.slice(1, -1).map((x) => ENG_LABEL[x]).join(' → ')}` : ''} · acabado de estudio y subtítulos dinámicos.</>}</p>; })()}
        {prog !== null && <div className="space-y-2"><Progress value={prog} label={busy ?? 'Procesando…'} /><Btn variant="danger" className="w-full" onClick={() => (stopFlag.current.cancelled = true)}><Square size={16} /> Cancelar</Btn></div>}
        <PhaseMonitor phases={phases} onRetry={retry} onAlt={useAlt} busy={running.current || prog !== null} />
      </Card>

      <div>
        <Header i={0} icon={FileText} title="Guion" sub={scenes.length ? `${scenes.length} escenas · ~${total.toFixed(0)} s` : 'Tarjetas editables por escena'} />
        {step === 0 && rail(0, <>
          <Btn variant="soft" className="w-full" onClick={() => genScript().catch(() => {})} disabled={!!busy}>{busy === 'guion' ? <Loader2 className="animate-spin" size={17} /> : <Wand2 size={17} />} {scenes.length ? 'Regenerar guion' : 'Generar guion'} {hasLLM() ? '(IA)' : '(local)'}</Btn>
          {scenes.map((s, i) => (
            <Card key={s.id} className="!p-3 space-y-2">
              <div className="flex items-center gap-2"><span className="w-7 h-7 rounded-full bg-brand/25 text-brand-soft text-xs font-bold grid place-items-center">{i + 1}</span><span className="flex-1 text-xs text-zinc-400">{catOf(s.cat).label} · ~{estDur(s, rate).toFixed(1)} s</span>
                <button onClick={() => setScenes((x) => x.filter((_, k) => k !== i))} className="w-11 h-11 grid place-items-center text-red-400"><Trash2 size={17} /></button></div>
              <textarea value={s.text} onChange={(e) => patch(i, { text: e.target.value })} rows={2} className="w-full bg-ink-700 rounded-xl p-2.5 text-[15px] outline-none border border-white/10 focus:border-brand resize-none" />
              <input value={s.title} onChange={(e) => patch(i, { title: e.target.value })} placeholder="Texto en pantalla" className="w-full h-11 px-3 rounded-xl bg-ink-700 border border-white/10 outline-none focus:border-brand text-sm" />
            </Card>
          ))}
          {scenes.length > 0 && <Btn variant="ghost" className="w-full" onClick={() => setScenes((x) => [...x, { id: Math.random().toString(36).slice(2), cat: 'text', text: 'Nueva escena', title: 'Título', sub: '' }])}><Plus size={17} /> Añadir escena</Btn>}
          <Btn variant="primary" className="w-full" onClick={() => setStep(1)} disabled={!scenes.length}>Siguiente: Voz en off</Btn>
        </>)}
      </div>

      <div>
        <Header i={1} icon={Mic2} title="Voz en off" sub={engine === 'web' ? 'Voz nativa del móvil (gratis)' : engine === 'tone' ? 'Pista sintetizada de prueba' : engine === 'openai' ? 'OpenAI TTS' : 'ElevenLabs'} />
        {step === 1 && rail(1, <>
          <div><Label>Motor de voz</Label><div className="flex gap-2 overflow-x-auto"><Pill on={engine === 'web'} onClick={() => (hasTTS() ? setEngine('web') : app.toast('La voz local no está disponible en este dispositivo'))}>Nativa (Web Speech){!hasTTS() && ' ✕'}</Pill><Pill on={engine === 'tone'} onClick={() => setEngine('tone')}>Tono de prueba</Pill><Pill on={engine === 'openai'} onClick={() => (st.openaiKey ? setEngine('openai') : app.toast('Añade tu clave OpenAI en Ajustes'))}>OpenAI TTS</Pill><Pill on={engine === 'eleven'} onClick={() => (st.elevenKey ? setEngine('eleven') : app.toast('Añade tu clave ElevenLabs en Ajustes'))}>ElevenLabs</Pill></div></div>
          {!hasTTS() && <div className="flex gap-2 text-xs text-amber-200 bg-amber-500/10 border border-amber-500/30 rounded-2xl p-3"><Info size={16} className="shrink-0 mt-0.5" /><span><b>La voz local del navegador no está disponible en este dispositivo</b> (Android WebView no incluye <code>speechSynthesis</code>). Opciones: añade tu clave de <b>OpenAI TTS</b> o <b>ElevenLabs</b> en Ajustes (⚙) para una voz real incrustada en el vídeo, o usa el <b>Tono de prueba</b> (locución sintetizada con Web Audio) para comprobar el montaje y el auto-ducking.{!hasWebAudio() && ' Además Web Audio tampoco está disponible: el vídeo saldrá sin audio.'}</span></div>}
          <div><Label>Idioma</Label><div className="flex gap-2 overflow-x-auto">{[['es', 'Español'], ['en', 'English'], ['pt', 'Português'], ['fr', 'Français']].map(([k, l]) => <Pill key={k} on={lang === k} onClick={() => setLang(k)}>{l}</Pill>)}</div></div>
          {engine === 'web' && (<div><Label>Voz del dispositivo</Label>{vlist.length ? <select value={voiceURI} onChange={(e) => setVoiceURI(e.target.value)} className="w-full h-12 px-3 rounded-2xl bg-ink-700 border border-white/10 outline-none">{vlist.map((v) => <option key={v.voiceURI} value={v.voiceURI}>{v.name} ({v.lang})</option>)}</select> : <p className="text-xs text-zinc-500">No hay voces para este idioma en tu dispositivo.</p>}</div>)}
          {engine === 'openai' && (<div><Label>Voz</Label><div className="flex gap-2 overflow-x-auto">{['alloy', 'nova', 'onyx', 'shimmer', 'echo', 'fable'].map((v) => <Pill key={v} on={oaVoice === v} onClick={() => setOaVoice(v)}>{v}</Pill>)}</div></div>)}
          <Slider label="Velocidad" value={rate} min={0.7} max={1.4} step={0.05} onChange={setRate} fmt={(v) => v.toFixed(2) + '×'} />
          <Btn variant="ghost" className="w-full" onClick={previewVoice} disabled={previewing === 'voz'}>{previewing === 'voz' ? <Loader2 className="animate-spin" size={17} /> : <Volume2 size={17} />} Preescuchar</Btn>
          {engine === 'web' && <div className="flex gap-2 text-[11px] text-amber-300/90 bg-amber-500/10 rounded-xl p-2.5"><Info size={14} className="shrink-0 mt-0.5" /><span>Los navegadores no permiten grabar la voz nativa dentro del archivo. Sonará en directo durante el render; para incrustarla usa OpenAI o ElevenLabs.</span></div>}
          {engine === 'web' && <Switch on={speakLive} onChange={setSpeakLive} label="Hablar durante el render" />}
          <Btn variant="primary" className="w-full" onClick={() => setStep(2)}>Siguiente: Música</Btn>
        </>)}
      </div>

      <div>
        <Header i={2} icon={Music2} title="Música" sub={`${TRACKS.find((t) => t.id === track)?.name ?? 'Sin música'}${duck ? ' · auto-ducking' : ''}`} />
        {step === 2 && rail(2, <>
          <div className="grid grid-cols-1 gap-2">
            <button onClick={() => setTrack('none')} className={`min-h-[52px] rounded-2xl px-4 text-left font-semibold border-2 ${track === 'none' ? 'border-brand bg-brand/10' : 'border-transparent bg-ink-700'}`}>Sin música</button>
            {TRACKS.map((t) => (
              <div key={t.id} className={`flex items-center gap-2 rounded-2xl pr-2 border-2 ${track === t.id ? 'border-brand bg-brand/10' : 'border-transparent bg-ink-700'}`}>
                <button onClick={() => setTrack(t.id)} className="flex-1 min-h-[56px] text-left px-4"><span className="block font-bold text-sm">{t.name}</span><span className="block text-xs text-zinc-400">{t.mood} · {t.bpm} BPM</span></button>
                <button onClick={() => previewMusic(t.id)} className="w-11 h-11 rounded-full bg-black/40 grid place-items-center">{previewing === 'm' + t.id ? <Square size={16} /> : <Play size={17} />}</button>
              </div>
            ))}
          </div>
          <Slider label="Volumen de la música" value={musicVol} min={0.05} max={1} step={0.05} onChange={setMusicVol} fmt={(v) => Math.round(v * 100) + '%'} />
          <Switch on={duck} onChange={setDuck} label="Auto-Ducking" hint="Baja la música mientras habla la locución" />
          {duck && <Slider label="Nivel de la música al hablar" value={duckLevel} min={0.05} max={0.6} step={0.05} onChange={setDuckLevel} fmt={(v) => Math.round(v * 100) + '%'} />}
          <Switch on={captions} onChange={setCaptions} label="Subtítulos dinámicos (estilo CapCut)" hint="Palabra activa resaltada al ritmo de la locución, con contorno y sombra" />
          <div><Label>Color grading</Label><div className="flex gap-2 overflow-x-auto">{GRADES.map((gr) => <Pill key={gr.id} on={st.grade === gr.id} onClick={() => setSettings({ grade: gr.id })}>{gr.label}</Pill>)}</div></div>
          <div><Label>Transición entre escenas</Label><div className="flex gap-2"><Pill on={trans === 'cross'} onClick={() => setTrans('cross')} className="flex-1">Fundido encadenado</Pill><Pill on={trans === 'zoom'} onClick={() => setTrans('zoom')} className="flex-1">Zoom con desenfoque</Pill></div></div>
          <Btn variant="primary" className="w-full" onClick={() => setStep(3)}>Siguiente: Render final</Btn>
        </>)}
      </div>

      <div className="pb-24">
        <Header i={3} icon={Film} title="Render final" sub="Vídeo + voz + música + subtítulos" />
        {step === 3 && rail(3, <>
          <p className="text-xs text-zinc-400">Se ensamblan escenas, locución, música y subtítulos en un único archivo grabado en tiempo real (~{total.toFixed(0)} s). Mantén la pantalla encendida.</p>
          {prog !== null && <Progress value={prog} label={busy ?? ''} />}
          <Btn variant="hot" className="w-full min-h-[52px]" onClick={() => renderFinal().catch(() => {})} disabled={prog !== null || !scenes.length}><Film size={18} /> Renderizar vídeo final</Btn>
          {result && (
            <Card className="space-y-2 border-emerald-500/30">
              <div className="text-sm font-bold text-emerald-400 flex items-center gap-2"><Check size={17} /> {result.name}</div>
              <div className="grid grid-cols-2 gap-2">
                <Btn variant="primary" onClick={() => app.openReview(result)}><Share2 size={17} /> Revisar y guardar</Btn>
                <Btn variant="soft" onClick={() => app.sendToFFmpeg(result)}><Scissors size={17} /> FFmpeg</Btn>
              </div>
            </Card>
          )}
        </>)}
      </div>
    </div>
  );
}
