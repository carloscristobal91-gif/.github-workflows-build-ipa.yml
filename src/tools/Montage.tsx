import { canRecord, recordError } from '../lib/caps';
import React, { useEffect, useRef, useState } from 'react';
import { Rocket, Film, Check, Loader2, Play, Square, Plus, Trash2, Share2, Scissors, Volume2, Wand2, Info, Lock, RefreshCw, AlertTriangle, ArrowLeft, FlaskConical, Settings } from 'lucide-react';
import { useApp } from '../store';
import LiveCanvas from '../components/LiveCanvas';
import { Btn, Card, Label, Pill, Progress, Slider, Switch } from '../components/ui';
import { ASPECTS, type VideoItem } from '../types';
import { catOf, type Block, type CatId } from '../lib/blocks';
import { drawBlock } from '../lib/blockRender';
import { buildMix, decode, type VoiceClip } from '../lib/audio';
import { clearMusic, loadMusic, musicBuffer, setMusic } from '../lib/music';
import { nativeSpeak, nativeTtsProblem, nativeTtsSupported, nativeVoices, type NativeVoice } from '../lib/nativeTts';
import { hasWebAudio, newAudioContext } from '../lib/caps';
import { elevenTTS, llmJSON, openaiTTS } from '../lib/apiClient';
import { ELEVEN_DEFAULT, ELEVEN_PREMADE, getSettings, hasLLM, premadeVoiceOr, useSettings } from '../lib/settings';
import { runFor, startRecording } from '../lib/recorder';
import { registerAgent } from '../lib/agents';
import { PHASES, acceptStale, addSuggestion, getProject, isStale, lockReason, markDone, resetProject, setCur, setPhase, useP, useProject, userContext, type MScene, type PhaseId as PId } from '../lib/project';
import SuggestPanel from '../components/SuggestPanel';
import { BlobVideo } from '../components/SafeVideo';
import { refinePhase } from '../lib/suggest';
import PhaseMonitor, { type PhaseView } from '../components/PhaseMonitor';
import { ApiError, explainError, logAdd, logClear } from '../lib/log';
import { localKeywords } from '../lib/providers';
import { ENG_LABEL, engineChain, fetchClip, pool, type Eng } from '../lib/footage';
import { GRADES, captionAt, drawCover, finish, kenBurns, loadVisual, popCaption, ratioOf, transition, type GradeId, type Visual } from '../lib/compose';
import { hasAIVideo, setSettings } from '../lib/settings';

const topicOf = (t: string) => t.trim().split(/\s+/).slice(0, 5).join(' ');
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
  const [idea, setIdea] = useP('concept', 'idea');
  const [aspect, setAspect] = useP('concept', 'aspect');
  const P = useProject(); const step = PHASES.findIndex((x) => x.id === P.cur);
  const goPhase = (i: number) => { const ph = PHASES[i]; const why = lockReason(ph.id); if (why) { app.toast('🔒 ' + why); return false; } setCur(ph.id); return true; };
  const setStep = (i: number) => { goPhase(i); };
  const [scenes, setScenes] = useP('script', 'scenes');
  const [engine, setEngine] = useP('style', 'engine');
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  const [lang, setLang] = useP('style', 'lang');
  const [oaVoice, setOaVoice] = useP('style', 'oaVoice');
  const [rate, setRate] = useP('style', 'rate');
  const [pitch, setPitch] = useP('style', 'pitch');
  const [nativeVoice, setNativeVoice] = useP('style', 'nativeVoice');
  const [nvoices, setNvoices] = useState<NativeVoice[]>([]);
  const [musicName, setMusicName] = useP('style', 'musicName');
  const [musicVol, setMusicVol] = useP('style', 'musicVol');
  const [duck, setDuck] = useP('style', 'duck');
  const [duckLevel, setDuckLevel] = useP('style', 'duckLevel');
  const [captions, setCaptions] = useP('style', 'captions');
  const [trans, setTrans] = useP('style', 'trans');
  const [grade, setGrade] = useP('style', 'grade');
  const [busy, setBusy] = useState<string | null>(null);
  const [prog, setProg] = useState<number | null>(null);
  const result: VideoItem | null = app.videos.find((v) => v.id === P.generate.videoId) ?? null;
  const setResult = (it: VideoItem | null) => setPhase('generate', { videoId: it?.id }, false);
  const [cv, setCv] = useState<HTMLCanvasElement | null>(null);
  const [previewing, setPreviewing] = useState<string | null>(null);
  const [phases, setPhases] = useState<PhaseView[]>(PHASES0);
  const { w, h } = ASPECTS[aspect];
  const cvRef = useRef<HTMLCanvasElement | null>(null); cvRef.current = cv;
  const rendering = useRef(false); const stopFlag = useRef({ cancelled: false });
  const S = useRef({ scenes, rate, captions, idea, aspect, engine, trans, lang, pitch, nativeVoice }); S.current = { scenes, rate, captions, idea, aspect, engine, trans, lang, pitch, nativeVoice };
  const cache = useRef<Record<string, AudioBuffer>>({}); const prevAC = useRef<AudioContext | null>(null);
  // Estado del pipeline: se conserva entre reintentos para no perder progreso (ni gastar créditos de IA dos veces)
  const pipe = useRef({ blobs: {} as Record<string, { blob: Blob; engine: string; kind: 'video' | 'image'; via: Eng }>, clips: null as (AudioBuffer | null)[] | null, durs: null as number[] | null, music: null as AudioBuffer | null, audioEng: '' });
  const alt = useRef({ script: false, media: 0, audio: false, render: false });
  const running = useRef(false);

  useEffect(() => { loadMusic().then((m) => { if (!m && getProject().style.musicName) setMusicName(''); else if (m && !getProject().style.musicName) setMusicName(m.name); }); }, []); // eslint-disable-line
  /** Motor efectivo según prioridad: ElevenLabs/OpenAI (clave + modo Cloud) → voz nativa de Android → silencio. */
  const cloudOK = st.mode === 'cloud';
  const autoEngine = (): 'eleven' | 'openai' | 'native' | 'none' => (cloudOK && st.elevenKey ? 'eleven' : cloudOK && st.openaiKey ? 'openai' : nativeTtsSupported() ? 'native' : 'none');
  const effEngine = engine === 'auto' ? autoEngine() : engine;
  const noAI = !hasLLM();
  useEffect(() => { if (!nativeTtsSupported()) return; let ok = true; nativeVoices(lang).then((v) => { if (!ok) return; setNvoices(v); if (nativeVoice && !v.find((x) => x.id === nativeVoice)) setNativeVoice(''); }); return () => { ok = false; }; }, [lang]); // eslint-disable-line

  const setPh = (id: PhaseId, p: Partial<PhaseView>) => setPhases((ps) => ps.map((x) => (x.id === id ? { ...x, ...p } : x)));
  const palIdx = () => PAL_BY.find(([r]) => r.test(S.current.idea))?.[1] ?? 6;
  const fallbackFrame = (g: CanvasRenderingContext2D, i: number, lt: number, d: number) => {
    const s = S.current.scenes[i]; const blk: Block = { id: 'm' + i, name: '', cat: s.cat, variant: (i * 2 + 1) % 5, pal: palIdx(), dur: Math.max(d, 1.5) };
    drawBlock(g, w, h, Math.min(lt, blk.dur), blk, s.title, s.sub);
  };

  // Composición de un fotograma: metraje real + Ken Burns + transición + grading + subtítulos CapCut
  const frameNo = useRef(0); const lastIdx = useRef(-1);
  const compose = (g: CanvasRenderingContext2D, t: number, durs: number[], vis: (Visual | null)[]) => {
    const sc = S.current.scenes; if (!sc.length) return; const grade = getProject().style.grade as GradeId; frameNo.current++;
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
          const r = await llmJSON('Eres guionista y director de vídeos cortos. Devuelve JSON {"scenes":[{"narration":"frase natural de locución (máx 22 palabras)","title":"texto en pantalla (máx 6 palabras)","sub":"opcional","category":"intro|text|subs|corp|social|cta|lower","visual":"English video-generation prompt: concrete cinematic shot, subject, action, camera movement, lighting, photorealistic, no text","keywords":"2-3 English words for a stock-footage search"}]} con 5 escenas: gancho, problema, solución, prueba y llamada a la acción. Locución y títulos en el mismo idioma que la idea.', text + (userContext() ? '\n' + userContext() : ''));
          sc = (r.scenes ?? r).slice(0, 8).map((x: any) => ({ id: Math.random().toString(36).slice(2), text: String(x.narration ?? ''), title: String(x.title ?? ''), sub: String(x.sub ?? ''), cat: catOf(x.category) ? x.category : 'text', visual: x.visual ? String(x.visual) : undefined, kw: x.keywords ? String(x.keywords) : undefined }));
          eng = getSettings().geminiKey ? 'Gemini' : 'OpenAI';
        } catch (e: any) { const ex = explainError(e, getSettings().geminiKey ? 'Gemini' : 'OpenAI'); logAdd('warn', 'montage', `LLM falló → guion local · ${ex.title}: ${ex.detail}`); sc = localScript(text); }
      } else { sc = localScript(text); if (!hasLLM()) { app.toast('Sin API Key de IA: se usó la plantilla básica de guion'); logAdd('warn', 'montage', 'Sin API Key de IA (Gemini/OpenAI en modo Cloud): guion generado con plantilla básica local'); } }
      setScenes(sc); S.current.scenes = sc; setResult(null); markDone('concept'); setPhase('script', { topic: topicOf(text) }, false); markDone('script'); pipe.current = { ...pipe.current, blobs: {}, clips: null, durs: null, music: null };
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
      const q = s.kw || localKeywords(s.title, s.text); const prompt = s.visual || `${s.title}. ${s.text}. Cinematic, photorealistic, natural light, shallow depth of field, smooth camera movement. ${userContext()}`;
      const clip = await fetchClip(eng, { query: q, prompt, idea: S.current.idea }, ratio, used, (x) => setPh('media', { detail: `escena ${i + 1}: ${x}` })); const { blob, engine: engLabel, kind } = clip;
      const v = await loadVisual(blob, engLabel, kind === 'image' ? 'image' : undefined); const dims = `${v.w}×${v.h}`; v.dispose(); // valida el códec ahora, no en pleno render
      pipe.current.blobs[s.id] = { blob, engine: engLabel, kind: v.kind, via: eng }; done++;
      setPh('media', { detail: `${done}/${sc.length} clips · ${(blob.size / 1048576).toFixed(1)} MB` }); logAdd('ok', 'montage', `Escena ${i + 1}: ${engLabel} · ${dims} · ${(blob.size / 1048576).toFixed(1)} MB`, engLabel);
    });
    setPh('media', { state: 'ok', engine: ENG_LABEL[eng], detail: `${done} clips listos` });
  };

  // ---------- Fase 3: voz + música
  const ttsBlob = async (text: string, eng: 'openai' | 'eleven') => (eng === 'openai' ? openaiTTS(text, oaVoice, rate) : elevenTTS(text));
  const ENGN = { openai: 'OpenAI TTS', eleven: 'ElevenLabs', native: 'Voz de Android (nativa)', none: 'Sin locución' } as const;
  const audioPhase = async () => {
    const sc = S.current.scenes; const rt = S.current.rate; const lg = S.current.lang; setVoiceNote(null);
    const pick = S.current.engine; let eng: 'eleven' | 'openai' | 'native' | 'none' = pick === 'auto' ? autoEngine() : pick;
    if (alt.current.audio) eng = 'none';
    if (pick === 'auto' && eng === 'native' && getSettings().elevenKey && getSettings().mode !== 'cloud') logAdd('warn', 'montage', 'Hay clave de ElevenLabs pero el Modo API Cloud está desactivado: se usa la voz de Android. Actívalo en Ajustes para usar ElevenLabs.');
    if ((eng === 'openai' || eng === 'eleven') && (getSettings().mode !== 'cloud' || !(eng === 'openai' ? getSettings().openaiKey : getSettings().elevenKey))) {
      if (pick === 'auto') eng = nativeTtsSupported() ? 'native' : 'none'; else throw new ApiError('nokey', 'Para usar esta voz de IA activa el Modo API Cloud e introduce su clave en Ajustes', undefined, ENGN[eng]);
    }
    let note: string | null = null;
    if (eng === 'native') {
      const prob = await nativeTtsProblem(lg);
      if (prob) { if (pick === 'auto' || alt.current.audio) { eng = 'none'; note = 'Sin voz: ' + prob; } else throw new ApiError('tts', prob, undefined, ENGN.native); }
    }
    if (eng === 'none' && !note) note = pick === 'none' ? 'Locución desactivada: el vídeo se exportará sin voz.' : alt.current.audio ? 'Modo sin locución: el vídeo se exportará sin voz.' : nativeTtsSupported() ? 'No hay voz disponible: el vídeo se exportará SIN locución.' : 'Fuera de la app Android no hay voz gratuita: añade una clave de ElevenLabs/OpenAI en Ajustes. El vídeo saldrá sin locución.';
    setVoiceNote(note);
    const name = ENGN[eng];
    setPh('audio', { state: 'run', err: undefined, engine: name, detail: 'generando…' }); logAdd('info', 'montage', `Voz con motor: ${name}`, name);
    if (eng === 'none') logAdd('warn', 'montage', 'Sin locución: no hay voz disponible o está desactivada (no se usan sonidos sintéticos)');
    const clips: (AudioBuffer | null)[] = []; const durs: number[] = [];
    for (let i = 0; i < sc.length; i++) {
      if (eng === 'none') { clips.push(null); durs.push(estDur(sc[i], rt)); }
      else {
        let b: AudioBuffer;
        try { b = eng === 'native' ? await nativeSpeak(sc[i].text, lg, rt, S.current.pitch, S.current.nativeVoice) : await decode(await ttsBlob(sc[i].text, eng)); }
        catch (e: any) { if (e instanceof ApiError) throw e; throw new ApiError('tts', `${name}: ${e?.message ?? e}`, undefined, name); }
        clips.push(b); durs.push(Math.max(2.6, b.duration + 0.9));
      }
      setPh('audio', { detail: `locución ${i + 1}/${sc.length}` }); setProg(0.3 + ((i + 1) / sc.length) * 0.2);
    }
    const total = durs.reduce((a, b) => a + b, 0); const mname = getProject().style.musicName; setPh('audio', { detail: mname ? 'preparando música…' : 'sin música' });
    let music: AudioBuffer | null = null;
    if (mname) { try { music = await musicBuffer(); } catch (e: any) { logAdd('warn', 'montage', 'No se pudo decodificar la música: ' + e?.message); } if (!music) { app.toast('⚠ No se pudo usar el archivo de música: el vídeo llevará solo la voz'); setMusicName(''); } }
    pipe.current.music = music; pipe.current.clips = clips; pipe.current.durs = durs; pipe.current.audioEng = eng;
    const hasV = clips.some(Boolean);
    setPh('audio', { state: 'ok', engine: name, detail: `${total.toFixed(0)} s · ${hasV ? 'con voz' : 'SIN VOZ'} · ${music ? mname : 'sin música'}${music && duck && hasV ? ' · auto-ducking' : ''}` }); logAdd(hasV ? 'ok' : 'warn', 'montage', `Audio listo: ${total.toFixed(1)} s, ${clips.filter(Boolean).length} locuciones${music ? ', música «' + mname + '»' : ', sin música'}${music && duck && hasV ? ', auto-ducking activo' : ''}`);
  };

  // ---------- Fase 4: composición y render
  const renderPhase = async (): Promise<VideoItem> => {
    if (!canRecord()) throw new ApiError('record', recordError());
    const sc = S.current.scenes; if (!pipe.current.durs || !pipe.current.clips) throw new Error('Falta el audio: reintenta el paso 3');
    if (!cvRef.current) { app.setTab('montage'); for (let i = 0; i < 30 && !cvRef.current; i++) await new Promise((r) => setTimeout(r, 100)); }
    const cv = cvRef.current; if (!cv) throw new Error('Abre la pestaña Montage para renderizar'); const g = cv.getContext('2d')!;
    const { durs, clips, music } = pipe.current; const total = durs.reduce((a, b) => a + b, 0); const starts: number[] = []; durs.reduce((a, d, i) => (starts[i] = a, a + d), 0);
    setPh('render', { state: 'run', err: undefined, engine: 'Canvas + MediaRecorder', detail: 'cargando clips…' }); rendering.current = true; stopFlag.current = { cancelled: false }; app.play(null); app.setBusy('montage', true); setProg(0.5);
    const vis: (Visual | null)[] = []; const timers: number[] = []; let mix: ReturnType<typeof buildMix> | null = null;
    try {
      for (const s of sc) { const b = pipe.current.blobs[s.id]; vis.push(b ? await loadVisual(b.blob, b.engine, b.kind) : null); }
      const vc: VoiceClip[] = clips.map((b, i) => (b ? { buffer: b, at: starts[i] + 0.25 } : null)).filter(Boolean) as VoiceClip[];
      mix = buildMix(music, vc, { duck, duckLevel, musicVol, total }); await mix.ctx.resume();
      const nAudio = mix.stream.getAudioTracks().length; logAdd(nAudio ? 'ok' : 'error', 'render', `Pista de audio mezclada: ${nAudio} (voz ${vc.length} + música ${music ? 'sí' : 'no'})`);
      lastIdx.current = -1; setPh('render', { detail: 'grabando…' });
      const rec = startRecording(cv, 30, mix.stream, getProject().generate.lowBitrate ? 3_000_000 : 6_000_000, alt.current.render); mix.start();
      await runFor(total + 0.3, (t) => compose(g, Math.min(t, total - 0.001), durs, vis), (p) => { setProg(0.5 + p * 0.48); setPh('render', { detail: `${Math.round(p * 100)} %` }); }, stopFlag.current);
      timers.forEach(clearTimeout); const blob = await rec.stop(); mix.stop(); mix = null;
      if (stopFlag.current.cancelled) throw new Error('Render cancelado');
      const it = await app.addVideo({ blob, name: `Montage · ${S.current.idea.slice(0, 30) || 'vídeo'}`, source: 'montage', duration: total });
      setPhase('generate', { videoId: it.id, engine: [...new Set(Object.values(pipe.current.blobs).map((b) => b.engine.split(' ')[0] + ' ' + (b.engine.split(' ')[1] ?? '')))].join(' + ') || 'Local (gráficos Canvas)', seconds: total }, false); markDone('generate'); setPhase('export', { saved: false, fileName: getProject().export.fileName || (getProject().concept.title || getProject().concept.idea).replace(/[^\p{L}\p{N} ]+/gu, '').trim().replace(/\s+/g, '_').slice(0, 40) }, false); setProg(1); setPh('render', { state: 'ok', detail: `${(blob.size / 1048576).toFixed(1)} MB · ${rec.mime.split(';')[0]}` }); logAdd('ok', 'render', `Render completo: ${(blob.size / 1048576).toFixed(2)} MB (${rec.mime})`); return it;
    } finally {
      timers.forEach(clearTimeout); try { mix?.stop(); } catch { /* */ }
      vis.forEach((v) => v?.dispose()); // libera blob URLs y decodificadores al terminar cada render
      rendering.current = false; app.setBusy('montage', false);
    }
  };

  const RUN: Record<PhaseId, () => Promise<unknown>> = { script: () => genScript(S.current.idea), media: mediaPhase, audio: audioPhase, render: renderPhase };
  const altLabelFor = (id: PhaseId): string => {
    if (id === 'script') return 'guion local';
    if (id === 'media') { const c = engineChain(); const n = c[Math.min(alt.current.media + 1, c.length - 1)]; return ENG_LABEL[n]; }
    if (id === 'audio') return 'sin locución (silencio)';
    return 'WebM VP8 · 3 Mbps';
  };
  const failPhase = (id: PhaseId, e: any) => {
    const ex = explainError(e, id === 'media' ? ENG_LABEL[engineChain()[Math.min(alt.current.media, engineChain().length - 1)]] : undefined);
    setPh(id, { state: 'err', err: ex, altLabel: altLabelFor(id) }); logAdd('error', 'montage', `Paso «${PHASES0.find((p) => p.id === id)!.label}» falló · ${ex.title} · ${ex.detail}`); setBusy(null); setProg(null);
    if (id === 'audio') app.toast('❌ ' + ex.detail.slice(0, 200));
    return new Error(id === 'audio' ? ex.detail : `${ex.title}. ${ex.fix}`);
  };
  /** Ejecuta desde `from` hasta el final. Si un paso falla se marca en rojo, se conserva todo lo hecho y el flujo queda a la espera de «reintentar» o «modo alternativo». */
  const runFrom = async (from: PhaseId): Promise<VideoItem | null> => {
    if (running.current) return null; running.current = true; let out: VideoItem | null = null;
    try {
      for (const id of ORDER.slice(ORDER.indexOf(from))) {
        try { if (id === 'media') { markDone('concept'); markDone('style'); } setBusy(PHASES0.find((p) => p.id === id)!.label); setProg(0.05 + ORDER.indexOf(id) * 0.2); const r = await RUN[id](); if (id === 'render') out = r as VideoItem; }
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
  const resetPipe = () => { markDone('script', false); markDone('style', false); markDone('generate', false); markDone('export', false); pipe.current = { blobs: {}, clips: null, durs: null, music: null, audioEng: '' }; alt.current = { script: false, media: 0, audio: false, render: false }; setPhases(PHASES0.map((p) => ({ ...p }))); logClear(); };

  const previewVoice = async () => {
    const t = scenes[0]?.text || 'Hola, así sonará la voz en off de tu vídeo.'; const e = effEngine;
    if (e === 'none') return app.toast('No hay voz disponible: el vídeo saldrá sin locución');
    setPreviewing('voz');
    try {
      let b: AudioBuffer;
      if (e === 'native') { const prob = await nativeTtsProblem(lang); if (prob) throw new Error(prob); b = await nativeSpeak(t, lang, rate, pitch, nativeVoice); } else b = await decode(await ttsBlob(t, e));
      const ac = newAudioContext(); prevAC.current?.close(); prevAC.current = ac; const src = ac.createBufferSource(); src.buffer = b; src.connect(ac.destination); src.onended = () => setPreviewing(null); src.start();
    } catch (er: any) { { const m = er?.message ? String(er.message).slice(0, 200) : explainError(er).title; app.toast('Voz: ' + m); logAdd('error', 'voz', 'Preescucha: ' + m); }; setPreviewing(null); }
  };
  const musicInput = useRef<HTMLInputElement | null>(null);
  const pickMusic = async (f?: File | null) => {
    if (!f) return; setBusy('música');
    try { await setMusic(f); setMusicName(f.name); markDone('generate', false); pipe.current.music = null; app.toast('🎵 Música cargada: ' + f.name); logAdd('ok', 'montage', `Música elegida: ${f.name} (${(f.size / 1048576).toFixed(1)} MB)`); }
    catch (e: any) { app.toast('❌ No se pudo leer ese audio (usa .mp3 o .m4a)'); logAdd('error', 'montage', 'Música no decodificable: ' + (e?.message ?? e)); }
    finally { setBusy(null); if (musicInput.current) musicInput.current.value = ''; }
  };
  const previewMusic = async () => {
    prevAC.current?.close(); prevAC.current = null; if (previewing === 'music') return setPreviewing(null);
    try { const buf = await musicBuffer(); if (!buf) return app.toast('Primero elige un archivo de música'); setPreviewing('music'); const ac = newAudioContext(); prevAC.current = ac; const src = ac.createBufferSource(); src.buffer = buf; src.connect(ac.destination); src.onended = () => setPreviewing((p) => (p === 'music' ? null : p)); src.start(0, 0, 12); } catch (e: any) { app.toast('Audio: ' + e.message); setPreviewing(null); }
  };
  useEffect(() => () => { prevAC.current?.close(); }, []);

  const renderFinal = async (): Promise<string> => {
    const sc = S.current.scenes; if (!sc.length) { app.toast('Primero crea el guion'); throw new Error('Sin guion'); }
    const it = await runFrom(pipe.current.durs ? 'render' : 'media'); if (!it) throw new Error('Hay un proceso en curso o un paso falló: revisa el monitor');
    return `Vídeo final "${it.name}" listo para revisar (${(it.duration ?? 0).toFixed(0)} s, ${pipe.current.audioEng})`;
  };
  const autopilot = async (text = idea): Promise<string> => {
    const base = text || S.current.idea; if (!base.trim()) { app.toast('Escribe tu idea primero'); throw new Error('Falta la idea'); }
    app.setTab('montage'); resetPipe(); setIdea(base); S.current.idea = base; markDone('style', false);
    const it = await runFrom('script'); if (!it) throw new Error('El proceso no terminó: revisa el monitor de fases');
    return `Vídeo final "${it.name}" listo: se abrió la pantalla de revisión para que confirmes si lo guardas en la galería`;
  };
  const aRef = useRef(autopilot); aRef.current = autopilot;
  useEffect(() => { registerAgent('montage', { autopilot: (a) => aRef.current(a?.idea) }); }, []);

  const patch = (i: number, p: Partial<MScene>) => setScenes((s) => s.map((x, k) => (k === i ? { ...x, ...p } : x)));
  const total = scenes.reduce((a, s) => a + estDur(s, rate), 0);
  const stale = (id: PId) => isStale(id, P);
  const phaseDone = (i: number) => P[PHASES[i].id].done && !stale(PHASES[i].id);
  const Header = ({ i }: { i: number }) => {
    const ph = PHASES[i]; const lock = lockReason(ph.id, P); const st2 = stale(ph.id); const on = step === i;
    const sub = i === 0 ? (P.concept.idea ? `${P.concept.aspect} · ${P.concept.idea.slice(0, 44)}` : 'Tu idea, formato y tono') : i === 1 ? (scenes.length ? `${scenes.length} escenas · ~${total.toFixed(0)} s` : 'Tarjetas editables por escena') : i === 2 ? `${GRADES.find((g) => g.id === grade)?.label} · ${musicName || 'sin música'}` : i === 3 ? (result ? `Listo · ${(result.blob.size / 1048576).toFixed(1)} MB` : 'Clips + voz + render') : (P.export.saved ? 'Guardado en galería' : 'Revisar y guardar');
    return (
      <button onClick={() => { goPhase(i); }} className="w-full min-h-[60px] flex items-center gap-3 text-left" aria-expanded={on}>
        <span className={`w-10 h-10 rounded-full grid place-items-center shrink-0 ${st2 ? 'bg-amber-500 text-black' : phaseDone(i) ? 'bg-emerald-500 text-black' : on ? 'bg-brand text-white' : 'bg-ink-600 text-zinc-400'}`}>{lock ? <Lock size={17} /> : st2 ? <RefreshCw size={17} /> : phaseDone(i) ? <Check size={19} /> : <span className="font-bold">{i + 1}</span>}</span>
        <span className="flex-1 min-w-0"><span className="block font-bold">{i + 1}. {ph.label}{st2 && <span className="ml-2 text-[10px] font-bold text-amber-300 bg-amber-500/15 rounded-full px-2 py-0.5">pendiente de actualizar</span>}</span><span className={`block text-xs truncate ${lock ? 'text-zinc-600' : 'text-zinc-400'}`}>{lock ? '🔒 ' + lock : sub}</span></span>
      </button>
    );
  };
  const rail = (i: number, children: React.ReactNode) => (
    <div className="flex gap-3"><div className="flex flex-col items-center w-10 shrink-0"><div className={`flex-1 w-0.5 ${i < 4 ? 'bg-ink-500' : ''}`} /></div><div className="flex-1 pb-4 pt-1 min-w-0 space-y-4">{children}</div></div>
  );
  /** Resumen compacto de lo heredado de las fases anteriores */
  const Inherited = ({ items }: { items: [string, string][] }) => (
    <div className="rounded-2xl bg-brand/10 border border-brand/25 p-3 text-xs space-y-1" aria-label="Heredado de fases anteriores">
      <div className="text-[10px] font-bold tracking-wider text-brand-soft uppercase">Heredado del proyecto</div>
      {items.filter(([, v]) => v).map(([k, v]) => <div key={k} className="flex gap-2"><span className="text-zinc-500 shrink-0 w-[68px]">{k}</span><span className="text-zinc-200 min-w-0 break-words">{v}</span></div>)}
    </div>
  );
  const resync = async (id: PId) => {
    setBusy('Resincronizando…');
    try {
      if (id === 'script') {
        if (hasLLM()) { await refinePhase('script', 'Adapta el guion a la idea y el tono actuales del concepto, conservando la estructura y lo que ya funciona'); }
        else { const nt = topicOf(getProject().concept.idea); const old = getProject().script.topic; setScenes((sc) => sc.map((x) => (old && old !== nt ? { ...x, text: x.text.split(old).join(nt), title: x.title.split(old).join(nt.toUpperCase() === x.title ? nt.toUpperCase() : nt) } : x))); setPhase('script', { topic: nt }, false); }
        markDone('script'); app.toast('✓ Guion resincronizado con el concepto');
      } else if (id === 'style') {
        const t = P.concept.tone; const patch: Partial<typeof P.style> = {}; if (/cinemat|épic/.test(t)) { patch.grade = 'cine'; } else if (/din[aá]mic|en[eé]rg/.test(t)) { patch.trans = 'zoom'; } else if (/divert/.test(t)) { patch.grade = 'vivid'; } else if (/profesional/.test(t)) { patch.grade = 'doc'; }
        if (Object.keys(patch).length) setPhase('style', patch); markDone('style'); app.toast('✓ Estilo ajustado al guion/tono');
      } else if (id === 'generate') { markDone('style'); pipe.current.durs = null; pipe.current.clips = null; await runFrom('media').then(() => app.toast('✓ Vídeo regenerado')); }
      else { acceptStale(id); app.toast('✓ Sincronizado'); }
    } catch (e: any) { app.toast('❌ ' + (explainError(e).title)); } finally { setBusy(null); }
  };
  const StaleBanner = ({ id }: { id: PId }) => !stale(id) ? null : (
    <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3 space-y-2" role="alert">
      <div className="text-sm font-bold text-amber-200 flex gap-2"><AlertTriangle size={16} className="mt-0.5 shrink-0" /> Pendiente de actualizar</div>
      <p className="text-xs text-zinc-300">Cambiaste «{PHASES.find((p) => p.id === PHASES[PHASES.findIndex((x) => x.id === id) - 1].id)!.label}» después de completar esta fase. Tu trabajo está intacto: puedes resincronizar o mantenerlo tal cual.</p>
      <div className="grid grid-cols-2 gap-2"><Btn variant="soft" className="!min-h-[48px] text-xs" onClick={() => resync(id)} disabled={!!busy || prog !== null}><RefreshCw size={15} /> {id === 'generate' ? 'Regenerar vídeo' : 'Resincronizar'}</Btn><Btn variant="ghost" className="!min-h-[48px] text-xs" onClick={() => { acceptStale(id); app.toast('Se mantiene tu trabajo'); }}>Mantener mi trabajo</Btn></div>
    </div>
  );
  const next = (from: number, label: string, enable = true) => <Btn variant="primary" className="w-full" onClick={() => { if (from === 0) markDone('concept'); if (from === 2) markDone('style'); if (!goPhase(from + 1)) return; }} disabled={!enable}>{label}</Btn>;
  const back = (i: number) => <Btn variant="ghost" className="w-full" onClick={() => setCur(PHASES[i - 1].id)}><ArrowLeft size={16} /> Volver a «{PHASES[i - 1].label}»</Btn>;
  const mediaInfo = P.generate.engine ?? engineChain().map((e) => ENG_LABEL[e])[0];

  return (
    <div className="p-4 space-y-4">
      <LiveCanvas active={active} width={w} height={h} setRef={setCv} />
      <Card className="space-y-3">
        <div className="flex items-center gap-2"><Label>Proyecto</Label><span className="ml-auto text-[11px] text-zinc-500 truncate">{P.sampleId ? 'Ejemplo cargado' : P.concept.title || 'Sin título'}</span></div>
        <div className="grid grid-cols-2 gap-2"><Btn variant="hot" className="min-h-[52px]" onClick={() => autopilot().catch((e) => app.toast('❌ ' + String(e.message).slice(0, 90)))} disabled={!!busy || prog !== null || !idea.trim()}>{busy && prog !== null ? <Loader2 className="animate-spin" size={18} /> : <Rocket size={18} />} Piloto automático</Btn>
          <Btn variant="soft" className="min-h-[52px]" onClick={() => app.setSamplesOpen(true)}><FlaskConical size={17} /> Cargar ejemplo</Btn></div>
        {!idea.trim() && <p className="text-[11px] text-zinc-500">Escribe tu idea en «1. Concepto» para activar el piloto automático.</p>}
        {(() => { const c = engineChain(); const e = c[0]; return <p className={`text-[11px] rounded-xl px-3 py-2 ${e === 'local' ? 'bg-amber-500/10 text-amber-200' : 'bg-emerald-500/10 text-emerald-200'}`}>{e === 'local' ? <>Sin clave de vídeo activa: se usarán gráficos Canvas básicos. Para clips reales HD añade una clave gratuita de <b>Pexels</b> (o IA Fal/Replicate) en Ajustes y activa el Modo Cloud.</> : <>Metraje: <b>{ENG_LABEL[e]}</b>{c.length > 2 ? ` → ${c.slice(1, -1).map((x) => ENG_LABEL[x]).join(' → ')}` : ''} · acabado de estudio y subtítulos dinámicos.</>}</p>; })()}
        {prog !== null && <div className="space-y-2"><Progress value={prog} label={busy ?? 'Procesando…'} /><Btn variant="danger" className="w-full" onClick={() => { stopFlag.current.cancelled = true; app.toast('Cancelando…'); }}><Square size={16} /> Cancelar</Btn></div>}
        <PhaseMonitor phases={phases} onRetry={retry} onAlt={useAlt} busy={running.current || prog !== null} />
      </Card>

      <div>
        <Header i={0} />
        {step === 0 && rail(0, <>
          <div><Label>Tu idea</Label><textarea value={idea} onChange={(e) => setIdea(e.target.value)} rows={3} placeholder="Ej: Presentar mi app de recetas saludables para estudiantes" className="w-full bg-ink-700 rounded-2xl p-3 outline-none border border-white/10 focus:border-brand resize-none text-base" /></div>
          {noAI && <div className="flex gap-2 text-xs text-amber-200 bg-amber-500/10 border border-amber-500/30 rounded-2xl p-3" role="alert"><AlertTriangle size={16} className="shrink-0 mt-0.5" /><span><b>Sin API Key de IA: se usará plantilla básica de guion.</b> {st.mode !== 'cloud' && (st.geminiKey || st.openaiKey) ? 'Tienes clave pero el Modo API Cloud está desactivado. ' : ''}Para un guion redactado por IA activa el Modo Cloud y añade tu clave de Gemini u OpenAI en Ajustes (⚙).</span></div>}
          <div className="grid grid-cols-2 gap-2"><div><Label>Título (opcional)</Label><input value={P.concept.title} onChange={(e) => setPhase('concept', { title: e.target.value })} className="w-full h-12 px-3 rounded-2xl bg-ink-700 border border-white/10 outline-none focus:border-brand text-sm" /></div>
            <div><Label>Tono</Label><input value={P.concept.tone} onChange={(e) => setPhase('concept', { tone: e.target.value })} placeholder="cinematográfico…" className="w-full h-12 px-3 rounded-2xl bg-ink-700 border border-white/10 outline-none focus:border-brand text-sm" /></div></div>
          <div><Label>Formato</Label><div className="flex gap-2">{(['9:16', '16:9', '1:1'] as const).map((a) => <Pill key={a} on={aspect === a} onClick={() => setAspect(a)} className="flex-1">{a}</Pill>)}</div></div>
          <SuggestPanel phase="concept" />
          {next(0, 'Siguiente: Guion y escenas', !!idea.trim())}
        </>)}
      </div>

      <div>
        <Header i={1} />
        {step === 1 && rail(1, <>
          <Inherited items={[['Idea', P.concept.idea.slice(0, 120)], ['Formato', P.concept.aspect], ['Tono', P.concept.tone]]} />
          <StaleBanner id="script" />
          {noAI && <div className="flex gap-2 text-xs text-amber-200 bg-amber-500/10 border border-amber-500/30 rounded-2xl p-3" role="alert"><AlertTriangle size={16} className="shrink-0 mt-0.5" /><span><b>Sin API Key de IA: se usará plantilla básica de guion.</b> {st.mode !== 'cloud' && (st.geminiKey || st.openaiKey) ? 'Tienes clave pero el Modo API Cloud está desactivado. ' : ''}Para un guion redactado por IA activa el Modo Cloud y añade tu clave de Gemini u OpenAI en Ajustes (⚙).</span></div>}
          <Btn variant="soft" className="w-full" onClick={() => genScript().catch((e) => app.toast('❌ ' + String(e.message).slice(0, 80)))} disabled={!!busy || prog !== null}>{busy === 'guion' ? <Loader2 className="animate-spin" size={17} /> : <Wand2 size={17} />} {scenes.length ? 'Regenerar guion' : 'Generar guion'} {hasLLM() ? '(IA)' : '(plantilla básica)'}</Btn>
          {scenes.map((s, i) => (
            <Card key={s.id} className="!p-3 space-y-2">
              <div className="flex items-center gap-2"><span className="w-7 h-7 rounded-full bg-brand/25 text-brand-soft text-xs font-bold grid place-items-center">{i + 1}</span><span className="flex-1 text-xs text-zinc-400">{catOf(s.cat).label} · ~{estDur(s, rate).toFixed(1)} s</span>
                <button onClick={() => { setScenes((x) => x.filter((_, k) => k !== i)); app.toast('Escena eliminada'); }} className="w-11 h-11 grid place-items-center text-red-400" aria-label="Eliminar escena"><Trash2 size={17} /></button></div>
              <textarea value={s.text} onChange={(e) => patch(i, { text: e.target.value })} rows={2} className="w-full bg-ink-700 rounded-xl p-2.5 text-[15px] outline-none border border-white/10 focus:border-brand resize-none" />
              <input value={s.title} onChange={(e) => patch(i, { title: e.target.value })} placeholder="Texto en pantalla" className="w-full h-11 px-3 rounded-xl bg-ink-700 border border-white/10 outline-none focus:border-brand text-sm" />
            </Card>
          ))}
          {!scenes.length && <p className="text-xs text-zinc-500 text-center py-3">Aún no hay escenas: pulsa «Generar guion».</p>}
          {scenes.length > 0 && <Btn variant="ghost" className="w-full" onClick={() => setScenes((x) => [...x, { id: Math.random().toString(36).slice(2), cat: 'text', text: 'Nueva escena', title: 'Título', sub: '' }])}><Plus size={17} /> Añadir escena</Btn>}
          <SuggestPanel phase="script" disabled={!scenes.length} />
          {back(1)}{next(1, 'Siguiente: Estilo, voz y música', scenes.length > 0)}
        </>)}
      </div>

      <div>
        <Header i={2} />
        {step === 2 && rail(2, <>
          <Inherited items={[['Guion', `${scenes.length} escenas · ~${total.toFixed(0)} s · «${scenes[0]?.title ?? ''}»`], ['Tono', P.concept.tone], ['Formato', P.concept.aspect]]} />
          <StaleBanner id="style" />
          <Label>Voz en off</Label>

          <div><Label>Motor de voz</Label><div className="flex gap-2 overflow-x-auto"><Pill on={engine === 'auto'} onClick={() => setEngine('auto')}>Automático</Pill><Pill on={engine === 'eleven'} onClick={() => (st.elevenKey && cloudOK ? setEngine('eleven') : app.toast('Añade tu clave ElevenLabs y activa el Modo Cloud en Ajustes'))}>ElevenLabs</Pill><Pill on={engine === 'openai'} onClick={() => (st.openaiKey && cloudOK ? setEngine('openai') : app.toast('Añade tu clave OpenAI y activa el Modo Cloud en Ajustes'))}>OpenAI TTS</Pill><Pill on={engine === 'native'} onClick={() => (nativeTtsSupported() ? setEngine('native') : app.toast('La voz nativa solo existe en la app Android'))}>Android (gratis){!nativeTtsSupported() && ' ✕'}</Pill><Pill on={engine === 'none'} onClick={() => setEngine('none')}>Sin voz</Pill></div>
</div>
          <div className={`rounded-2xl border p-3 text-sm space-y-2 ${effEngine === 'native' ? 'border-sky-500/40 bg-sky-500/10' : effEngine === 'none' ? 'border-amber-500/40 bg-amber-500/10' : 'border-emerald-500/40 bg-emerald-500/10'}`} aria-live="polite">
            <div className="font-bold flex gap-2 items-center"><Volume2 size={16} /> {effEngine === 'native' ? 'Usando voz nativa de Android (gratuita)' : effEngine === 'none' ? 'Sin voz: el vídeo saldrá sin locución' : `Usando ${effEngine === 'eleven' ? 'ElevenLabs' : 'OpenAI TTS'} (realista)`}</div>
            {effEngine !== 'eleven' && <p className="text-xs text-zinc-300">{effEngine === 'native' ? 'Es la voz del sistema: suena más robótica. ' : ''}Para voz humana realista pega tu clave de ElevenLabs en Ajustes y activa el Modo Cloud.</p>}
            {effEngine !== 'eleven' && <Btn variant="soft" className="w-full" onClick={() => app.setSettingsOpen(true)}><Settings size={16} /> Ajustes · pegar clave de ElevenLabs</Btn>}
          </div>
          {effEngine === 'none' && engine !== 'none' && <div className="flex gap-2 text-xs text-amber-200 bg-amber-500/10 border border-amber-500/30 rounded-2xl p-3" role="alert"><AlertTriangle size={16} className="shrink-0 mt-0.5" /><span><b>No hay voz disponible: el vídeo saldrá sin locución.</b> Abre la app instalada en Android (voz gratuita del sistema) o añade una clave de ElevenLabs/OpenAI en Ajustes (⚙). No se usan pitidos ni sonidos sintéticos.{!hasWebAudio() && ' Además Web Audio no está disponible en este WebView.'}</span></div>}
          {effEngine === 'native' && (<div><Label>Voz del teléfono</Label>{nvoices.length ? <select value={nativeVoice} onChange={(e) => setNativeVoice(e.target.value)} className="w-full h-12 px-3 rounded-2xl bg-ink-700 border border-white/10 outline-none"><option value="">Predeterminada del sistema</option>{nvoices.map((v) => <option key={v.id} value={v.id}>{v.name} ({v.locale}{v.quality >= 400 ? ' · alta calidad' : ''}{v.network ? ' · requiere internet' : ''})</option>)}</select> : <p className="text-xs text-zinc-500">No se pudo listar voces para este idioma. Instala voces en Ajustes › Idioma › Salida de texto a voz (motor Google recomendado).</p>}<p className="text-[11px] text-zinc-500 mt-1">Prueba varias con «Preescuchar»: las «alta calidad» o de red suenan menos robóticas.</p></div>)}
          {voiceNote && <div className="flex gap-2 text-xs text-amber-200 bg-amber-500/10 border border-amber-500/30 rounded-2xl p-3" role="alert"><AlertTriangle size={16} className="shrink-0 mt-0.5" /><span><b>Último intento:</b> {voiceNote}</span></div>}
          <div><Label>Idioma</Label><div className="flex gap-2 overflow-x-auto">{[['es', 'Español'], ['en', 'English'], ['pt', 'Português'], ['fr', 'Français']].map(([k, l]) => <Pill key={k} on={lang === k} onClick={() => setLang(k)}>{l}</Pill>)}</div></div>
          {effEngine === 'eleven' && (<div><Label>Voz de ElevenLabs (gratuitas · premade)</Label><select value={premadeVoiceOr(st.elevenVoice)} onChange={(e) => setSettings({ elevenVoice: e.target.value })} className="w-full h-12 px-3 rounded-2xl bg-ink-700 border border-white/10 outline-none">{ELEVEN_PREMADE.map((v) => <option key={v.id} value={v.id}>{v.name} ({v.desc}){v.id === ELEVEN_DEFAULT ? ' · por defecto' : ''}</option>)}</select><p className="text-[11px] text-zinc-500 mt-1">Modelo: eleven_multilingual_v2 (español natural). Solo voces premade, válidas en el plan gratuito.</p></div>)}
          {effEngine === 'openai' && (<div><Label>Voz</Label><div className="flex gap-2 overflow-x-auto">{['alloy', 'nova', 'onyx', 'shimmer', 'echo', 'fable'].map((v) => <Pill key={v} on={oaVoice === v} onClick={() => setOaVoice(v)}>{v}</Pill>)}</div></div>)}
          <Slider label="Velocidad" value={rate} min={0.7} max={1.4} step={0.05} onChange={setRate} fmt={(v) => v.toFixed(2) + '×'} />
          {effEngine === 'native' && <Slider label="Tono (pitch)" value={pitch} min={0.7} max={1.3} step={0.05} onChange={setPitch} fmt={(v) => v.toFixed(2)} />}
          <Btn variant="ghost" className="w-full" onClick={previewVoice} disabled={previewing === 'voz'}>{previewing === 'voz' ? <Loader2 className="animate-spin" size={17} /> : <Volume2 size={17} />} Preescuchar</Btn>
          <Label>Música</Label>

          <input ref={musicInput} type="file" accept="audio/*,.mp3,.m4a" className="hidden" onChange={(e) => pickMusic(e.target.files?.[0])} />
          <div className="space-y-2">
            {musicName ? (
              <div className="flex items-center gap-2 rounded-2xl pr-2 border-2 border-brand bg-brand/10">
                <div className="flex-1 min-w-0 min-h-[56px] px-4 py-2"><span className="block font-bold text-sm truncate">🎵 {musicName}</span><span className="block text-xs text-zinc-400">Tu archivo · se repite y se atenúa al final</span></div>
                <button onClick={previewMusic} className="w-11 h-11 rounded-full bg-black/40 grid place-items-center" aria-label="Preescuchar música">{previewing === 'music' ? <Square size={16} /> : <Play size={17} />}</button>
                <button onClick={() => { clearMusic(); setMusicName(''); app.toast('Música quitada: solo voz'); }} className="w-11 h-11 rounded-full bg-black/40 grid place-items-center text-red-400" aria-label="Quitar música"><Trash2 size={16} /></button>
              </div>
            ) : <p className="text-xs text-zinc-400 bg-ink-700 rounded-2xl p-3">Sin música: el vídeo llevará solo la voz limpia. Elige un .mp3/.m4a de tu teléfono si quieres música de fondo.</p>}
            <Btn variant="soft" className="w-full" onClick={() => musicInput.current?.click()} disabled={busy === 'música'}>{busy === 'música' ? <Loader2 className="animate-spin" size={17} /> : <Plus size={17} />} {musicName ? 'Cambiar archivo de música' : 'Elegir música del teléfono (.mp3 / .m4a)'}</Btn>
          </div>
          {musicName && <>
            <Slider label="Volumen de la música" value={musicVol} min={0.05} max={1} step={0.05} onChange={setMusicVol} fmt={(v) => Math.round(v * 100) + '%'} />
            <Switch on={duck} onChange={setDuck} label="Auto-Ducking" hint="Baja la música mientras habla la locución" />
            {duck && <Slider label="Nivel de la música al hablar" value={duckLevel} min={0.05} max={0.6} step={0.05} onChange={setDuckLevel} fmt={(v) => Math.round(v * 100) + '%'} />}
          </>}
          <Switch on={captions} onChange={setCaptions} label="Subtítulos dinámicos (estilo CapCut)" hint="Palabra activa resaltada al ritmo de la locución, con contorno y sombra" />
          <div><Label>Color grading</Label><div className="flex gap-2 overflow-x-auto">{GRADES.map((gr) => <Pill key={gr.id} on={grade === gr.id} onClick={() => setGrade(gr.id)}>{gr.label}</Pill>)}</div></div>
          <div><Label>Transición entre escenas</Label><div className="flex gap-2"><Pill on={trans === 'cross'} onClick={() => setTrans('cross')} className="flex-1">Fundido encadenado</Pill><Pill on={trans === 'zoom'} onClick={() => setTrans('zoom')} className="flex-1">Zoom con desenfoque</Pill></div></div>
          <SuggestPanel phase="style" />
          {back(2)}{next(2, 'Siguiente: Generación')}
        </>)}
      </div>

      <div>
        <Header i={3} />
        {step === 3 && rail(3, <>
          <Inherited items={[['Guion', `${scenes.length} escenas · ~${total.toFixed(0)} s`], ['Estilo', `${GRADES.find((g) => g.id === grade)?.label} · transición ${trans === 'zoom' ? 'zoom' : 'fundido'}${captions ? ' · subtítulos' : ''}`], ['Audio', `${{ eleven: 'ElevenLabs', openai: 'OpenAI TTS', native: 'voz de Android', none: 'sin locución' }[effEngine]} · ${musicName || 'sin música'}`], ['Look', P.style.look]]} />
          <StaleBanner id="generate" />
          <p className="text-xs text-zinc-400">Se descargan/generan los clips, se mezcla la voz con la música (auto-ducking) y se graba en tiempo real (~{total.toFixed(0)} s). Mantén la pantalla encendida.</p>
          {prog !== null && <Progress value={prog} label={busy ?? ''} />}
          <Btn variant="hot" className="w-full min-h-[52px]" onClick={() => renderFinal().catch((e) => app.toast('❌ ' + String(e.message).slice(0, 90)))} disabled={prog !== null || !scenes.length || !!busy}>{prog !== null ? <Loader2 className="animate-spin" size={18} /> : <Film size={18} />} {result ? 'Volver a generar vídeo' : 'Generar vídeo'}</Btn>
          {result && <div className="space-y-2"><div className="text-xs font-bold text-emerald-300 flex gap-1.5"><Check size={15} /> Vista previa: {result.name}</div><BlobVideo blob={result.blob} poster={result.thumb} className="rounded-2xl overflow-hidden max-h-[38dvh]" label="Vista previa" /></div>}
          <SuggestPanel phase="generate" />
          {back(3)}{next(3, 'Siguiente: Exportación', !!result)}
        </>)}
      </div>

      <div className="pb-24">
        <Header i={4} />
        {step === 4 && rail(4, <>
          <Inherited items={[['Vídeo', result ? `${(result.duration ?? P.generate.seconds ?? 0).toFixed(0)} s · ${(result.blob.size / 1048576).toFixed(2)} MB · ${result.mime.replace('video/', '')}` : '—'], ['Metraje', mediaInfo], ['Estilo', `${GRADES.find((g) => g.id === grade)?.label} · ${P.concept.aspect}`]]} />
          <StaleBanner id="export" />
          {!result ? <p className="text-sm text-zinc-500">Genera el vídeo primero.</p> : (
            <Card className="space-y-3 border-emerald-500/30">
              <div className="text-sm font-bold text-emerald-400 flex items-center gap-2"><Check size={17} /> {result.name}</div>
              <div><Label>Nombre del archivo</Label><input value={P.export.fileName} onChange={(e) => setPhase('export', { fileName: e.target.value })} className="w-full h-12 px-3 rounded-2xl bg-ink-700 border border-white/10 outline-none focus:border-brand text-sm" /></div>
              <div className="grid grid-cols-2 gap-2">
                <Btn variant="primary" onClick={() => app.openReview(result)}><Share2 size={17} /> Revisar y guardar</Btn>
                <Btn variant="soft" onClick={() => app.sendToFFmpeg(result)}><Scissors size={17} /> FFmpeg</Btn>
              </div>
              {P.export.saved && <p className="text-[11px] text-emerald-300">✓ Ya lo guardaste en tu galería.</p>}
            </Card>
          )}
          <SuggestPanel phase="export" disabled={!result} />
          {back(4)}
          <Btn variant="ghost" className="w-full text-red-300" onClick={() => { if (window.confirm('¿Empezar un proyecto nuevo? Se borrarán idea, guion y ajustes del proyecto actual (los vídeos de la galería se conservan).')) { resetProject(); resetPipe(); setPhases(PHASES0.map((p) => ({ ...p }))); app.toast('Proyecto nuevo'); } }}><Plus size={16} /> Nuevo proyecto</Btn>
        </>)}
      </div>
    </div>
  );
}
