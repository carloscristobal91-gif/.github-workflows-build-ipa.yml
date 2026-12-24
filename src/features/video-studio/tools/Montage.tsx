import { canRecord, recordError } from '../lib/caps';
import React, { useEffect, useRef, useState } from 'react';
import { Rocket, Film, Check, Loader2, Play, Square, Plus, Trash2, Share2, Scissors, Volume2, Wand2, Info, Lock, RefreshCw, AlertTriangle, ArrowLeft, FlaskConical, Settings, Sparkles, Mic } from 'lucide-react';
import { useApp } from '../store';
import LiveCanvas from '../components/LiveCanvas';
import { Btn, Card, Label, Pill, Progress, Slider, Switch } from '../components/ui';
import { ASPECTS, type VideoItem } from '../types';
import { catOf, PALETTES, type Block, type CatId } from '../lib/blocks';
import { drawBlock } from '../lib/blockRender';
import { drawMotionScene, motionTransition, transFor, ART_LABEL, ART_DESC, pickArt } from '../lib/motion';
import { exportDeterministicMp4, canEncodeMp4 } from '../video/deterministicMp4Exporter';
import { themeForMood, THEMES, THEME_LABEL, previewTheme, type Mood, type MusicTheme } from '../audio/thematicMusicEngine';
import { setStockDark } from '../lib/providers';
import { inferBackdrop, isBackdrop } from '../lib/backdrops';
import { fruitDialogue, normDialogue, bubbleFor, moodFor, defaultCharacters, defaultVocal, offlineContinuation, rosterText, isMood } from '../lib/story';
import { normChar, type CharacterDesign } from '../lib/characters';
import { sanitizeNarration } from '../lib/text';
import { applyPitch, buildMix, decode, type VoiceClip } from '../lib/audio';
import { clearMusic, loadMusic, musicBuffer, setMusic } from '../lib/music';
import { nativeSpeak, nativeTtsProblem, nativeTtsSupported, nativeVoices, type NativeVoice } from '../lib/nativeTts';
import { hasWebAudio, newAudioContext } from '../lib/caps';
import { elevenTTS, geminiTTS, llmJSON, openaiTTS, useAiStatus } from '../lib/apiClient';
import { castVoice, GEMINI_VOICES, ELEVEN_DEFAULT, ELEVEN_PREMADE, getSettings, hasLLMKey, llmProviderNow, premadeVoiceOr, useSettings } from '../lib/settings';
import { lastRecording, runFor, startRecording } from '../lib/recorder';
import { registerAgent } from '../lib/agents';
import BlenderBridge from '../components/BlenderBridge';
import { EngineOptions } from '../components/TtsEnginesPanel';
import { TONE_LIST, TONE_SHORT, toneProfile, type VoiceTone } from '../lib/tones';
import { normExplainerFields, explainerFor, withExplainer } from '../lib/explainer';
import { drawExplainerScene, drawKaraoke, explainerWipe, ensureExplainerFonts, WIPE_SECONDS, MASCOT_POSES, PROP_TYPES, WORLD_THEMES } from '../renderers/explainerMotionRenderer';
import { nanoBananaImage, imagePrompt, promptSig } from '../lib/nanoBanana';
import { withHybrid, sceneSeconds, doodlePrompt, isEmotionTone, isHybridVisual, EMOTIONS, EMOTION_LABEL } from '../lib/hybrid';
import { DOODLE_PRESETS, presetOf, setHybrid, hybridSettings, useHybrid } from '../lib/styleBible';
import { drawDoodleScene, drawRealPlaceholder } from '../renderers/doodleRenderer';
import { buildHybridBundle } from '../lib/hybridExport';
import { shareFiles } from '../lib/voice';
import StoryboardPlayer from '../components/StoryboardPlayer';
import { geminiPromptPack } from '../lib/geminiFlow';
import { copyText } from '../lib/production';
import { heavyBusy } from '../lib/busy';
import { checkVoiceStudio } from '../lib/voicestudio';
import { ENGINE_LABEL, ENGINE_PILL, bridgeSynth, checkBridge, engineProblem, isBridgeEngine, BRIDGE_ENGINES, type BridgeEngine } from '../lib/ttsEngines';
import { buildJob, drawSpeech, exportBlenderPackage, jobSig, renderOnBlender } from '../lib/blender';
import ProductionPanel, { HeaderExport, ScenePrompt } from '../components/ProductionPanel';
import { PHASES, acceptStale, addSuggestion, getProject, isStale, lockReason, markDone, resetProject, setCur, setPhase, useP, useProject, userContext, type MScene, type Focus, type PhaseId as PId } from '../lib/project';
import SuggestPanel from '../components/SuggestPanel';
import { BlobVideo } from '../components/SafeVideo';
import { refinePhase } from '../lib/suggest';
import PhaseMonitor, { type PhaseView } from '../components/PhaseMonitor';
import { ApiError, explainError, logAdd, logClear } from '../lib/log';
import { localKeywords } from '../lib/providers';
import { analyzeLocal, CATEGORIES } from '../lib/structurer';
import { orchestratorPrompt } from '../lib/orchestratorPrompt';
import { FOCUS_LABEL, FOCUS_HINT, FOCUS_PAL } from '../lib/intents';
import { POSES, PROPS, STYLES, POSE_LABEL, PROP_LABEL, STYLE_LABEL, isPose, isProp, isStyle } from '../lib/characters';
import { startDictation, dictationSupported } from '../lib/nativeSpeech';
import { ENG_LABEL, engineChain, fetchClip, pool, type Eng } from '../lib/footage';
import { drawFotonovelaScene } from '../lib/fotonovela';
import { drawFrutinovelaScene } from '../lib/fruit';
import { cameraFor, drawCinemaOverlay, planCinema, sfxPlan, isShot } from '../lib/cinema';
import { isKeyProp } from '../lib/keyprops';
import { MODE_LIST, STYLE_BADGE, VISUAL_STYLES, applyMode, isVisualMode, isVisualStyle, normGraphic, styleOf, type VisualMode, type VisualStyle } from '../lib/visual';
import { drawClaudeEditorial, drawLowerThird, editorialTheme } from '../video/claudeEditorialRenderer';
import { drawInfographic } from '../video/infographicRenderer';
import { detectFocus } from '../lib/intents';
import { drawPollCard } from '../lib/poll';
import { GRADES, captionAt, drawCover, finish, kenBurns, loadVisual, popCaption, ratioOf, transition, type GradeId, type Visual } from '../lib/compose';
import { hasAIVideo, setSettings } from '../lib/settings';

const topicOf = (t: string) => t.trim().split(/\s+/).slice(0, 5).join(' ');
const wc = (s: string) => s.split(/\s+/).filter(Boolean).length;
/** Caché en memoria de locuciones ya generadas: clave `${motor}_${voz}_${texto}`. Editar una sola escena solo regenera esa. */
const ttsCache = new Map<string, AudioBuffer>();
const waitMs = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Reintenta ante HTTP 429/503 con esperas cortas (1,5 s y 3 s). */
async function retryTts<T>(fn: () => Promise<T>): Promise<T> {
  for (let a = 0; ; a++) { try { return await fn(); } catch (e: any) { if ((e?.status === 429 || e?.status === 503) && a < 2) { await waitMs(a === 0 ? 1500 : 3000); continue; } throw e; } }
}
/** Ejecuta tareas en paralelo con un máximo de `limit` simultáneas (Promise.all sobre un pool); falla con el primer error. */
async function runPool(tasks: (() => Promise<unknown>)[], limit: number) {
  let next = 0; const worker = async () => { while (next < tasks.length) { const t = tasks[next++]; await t(); } };
  await Promise.all(Array.from({ length: Math.min(limit, tasks.length) }, worker));
}
const estDur = (s: MScene, rate: number) => (s.visualStyle === 'hybrid_story' ? sceneSeconds(s, rate) : Math.max(2.8, wc(s.text) / (2.6 * rate) + 0.9));
const PAL_BY: [RegExp, number][] = [[/neón|neon|tecno|gaming|app/i, 0], [/viaje|playa|verano/i, 1], [/mar|agua/i, 2], [/natur|eco|verde/i, 3], [/empresa|negocio|startup|ventas/i, 4], [/lujo|oro|premium/i, 7], [/fitness|deporte|energ|oferta/i, 9], [/fiesta|música|musica|moda/i, 6]];
const TR = 0.7; // duración de la transición entre escenas
const PHASES0: PhaseView[] = [
  { id: 'script', label: 'Guion', state: 'idle' }, { id: 'media', label: 'Obtención / generación de clips', state: 'idle' },
  { id: 'audio', label: 'Voz y mezcla de audio', state: 'idle' }, { id: 'render', label: 'Composición y renderizado final', state: 'idle' },
];
const ORDER = ['script', 'media', 'audio', 'render'] as const; type PhaseId = (typeof ORDER)[number];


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
  const [rate, setRate] = useP('style', 'rate'); const [delivery, setDelivery] = useP('style', 'delivery');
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
  const [ui, setUi] = useState(() => (getProject().script.scenes.length ? 1 : 0)); const firstId = useRef(true);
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

  useEffect(() => { void ensureExplainerFonts(); }, []);
  useEffect(() => { loadMusic().then((m) => { if (!m && getProject().style.musicName) setMusicName(''); else if (m && !getProject().style.musicName) setMusicName(m.name); }); }, []); // eslint-disable-line
  /** Motor efectivo según prioridad: ElevenLabs/OpenAI (clave + modo Cloud) → voz nativa de Android → silencio. */
  const cloudOK = st.mode === 'cloud';
  const autoEngine = (): 'gemini' | 'eleven' | 'openai' | 'native' | 'none' => (st.geminiKey ? 'gemini' : st.elevenKey ? 'eleven' : cloudOK && st.openaiKey ? 'openai' : nativeTtsSupported() ? 'native' : 'none');
  const effEngine = engine === 'auto' ? autoEngine() : engine;
  const aiStatus = useAiStatus(); const aiBusyMsg = aiStatus && <p role="status" className="text-[11px] text-amber-300 text-center flex items-center justify-center gap-1.5"><Loader2 className="animate-spin" size={12} />{aiStatus}</p>; const noAI = !hasLLMKey(); const [aiErr, setAiErr] = useState<{ title: string; detail: string; text: string } | null>(null);
  useEffect(() => { if (!nativeTtsSupported()) return; let ok = true; nativeVoices(lang).then((v) => { if (!ok) return; setNvoices(v); if (nativeVoice && !v.find((x) => x.id === nativeVoice)) setNativeVoice(''); }); return () => { ok = false; }; }, [lang]); // eslint-disable-line

  useEffect(() => { pipe.current = { blobs: {}, clips: null, durs: null, music: null, audioEng: '' }; alt.current = { script: false, media: 0, audio: false, render: false }; setPhases(PHASES0.map((p) => ({ ...p }))); if (firstId.current) firstId.current = false; else setUi(P.script.scenes.length ? 1 : 0); }, [P.id]); // eslint-disable-line
  const setPh = (id: PhaseId, p: Partial<PhaseView>) => setPhases((ps) => ps.map((x) => (x.id === id ? { ...x, ...p } : x)));
  const palIdx = () => { const f = getProject().concept.focus ?? 'auto'; const cat = getProject().concept.category; const fp = f !== 'auto' ? FOCUS_PAL[f] : (FOCUS_PAL as Record<string, number>)[cat] ?? -1; return fp >= 0 ? fp : PAL_BY.find(([r]) => r.test(S.current.idea))?.[1] ?? 6; };
  const curPal = () => { const pi = getProject().style.pal; return PALETTES[pi >= 0 && pi < PALETTES.length ? pi : palIdx()]; };
  /** Motion graphics vectoriales locales (fondo animado + ilustración + tipografía cinética) */
  /** Modo visual del proyecto (compatibilidad con proyectos antiguos: fotonovela / frutinovela). */
  const modeNow = (): VisualMode => { const P0 = getProject(), m = P0.style.visualMode; if (P0.concept.focus === 'frutinovela') return 'frutinovela'; return isVisualMode(m) ? m : P0.style.fotonovela ? 'photonovel' : 'mixto'; };
  const sty = (i: number): VisualStyle => (getProject().concept.focus === 'frutinovela' ? 'frutinovela' : styleOf(S.current.scenes[i], modeNow()));
  const fallbackFrame = (g: CanvasRenderingContext2D, i: number, lt: number, d: number) => {
    const s = S.current.scenes[i], P0 = getProject(), vs = sty(i), portrait = h >= w * 0.95, n = S.current.scenes.length;
    const cam = cameraFor(s, lt, d, i, w, h, vs === 'frutinovela' ? [0.5, 0.5] : vs === 'photonovel' ? [0.36, 0.55] : portrait ? [0.28, 0.44] : [0.58, 0.5]); const o = { pal: curPal(), idx: i, total: n, cam }; const title = s.title || s.text.split(/\s+/).slice(0, 5).join(' ');
    const fiction = ['historia', 'ficcion'].includes(P0.concept.focus ?? '') || ['horror_suspense', 'mystery_lore'].includes(P0.concept.mood);
    if (vs === 'claude_editorial' || vs === 'stock_realistic') { drawClaudeEditorial(g, w, h, lt, d, { title, sub: s.sub, text: s.text, kw: s.kw, graphicData: s.graphicData, mood: P0.concept.mood, focus: P0.concept.focus }, { idx: i, total: n }); return; }
    if (vs === 'hybrid_story') { if (s.visualType === 'real_media') drawRealPlaceholder(g, w, h, lt, d, s.mediaQuery || s.kw || 'foto de archivo'); else drawDoodleScene(g, w, h, lt, d, { emotion: isEmotionTone(s.emotionTone) ? s.emotionTone : 'hook', text: s.text, prompt: s.visual, idx: i }, presetOf(hybridSettings().preset)); return; }
    if (vs === 'explainer_viral') { drawExplainerScene(g, w, h, lt, d, explainerFor(s, i, n, pipe.current.clips?.[i]?.duration)); return; }
    if (vs === 'infographic') { drawInfographic(g, w, h, lt, d, { title, sub: s.sub, text: s.text, kw: s.kw, graphicData: s.graphicData, mood: P0.concept.mood, focus: P0.concept.focus }, { idx: i, total: n }); return; }
    if (vs === 'frutinovela') drawFrutinovelaScene(g, w, h, lt, d, { title, sub: s.sub, text: s.text, speechBubble: s.speechBubble ?? null, dialogue: s.dialogue, pose: s.pose, emotion: s.emotion, backdropType: s.backdropType, characters: s.characters, part: P0.concept.part || 1, cameraShot: cam.shot, keyProp: s.keyProp }, o);
    else if (vs === 'photonovel') drawFotonovelaScene(g, w, h, lt, d, { title, sub: s.sub, text: s.text, kw: s.kw, art: s.art, pose: s.pose, prop: s.prop, cstyle: s.cstyle, characters: s.characters, backdropType: s.backdropType, speechBubble: s.speechBubble ?? null, cartela: s.cartela, focus: P0.concept.focus, fiction, mood: P0.concept.mood, cameraShot: cam.shot }, o);
    else drawMotionScene(g, w, h, lt, d, { title, sub: s.sub, text: s.text, kw: s.kw, art: s.art, pose: s.pose, prop: s.prop, cstyle: s.cstyle, characters: s.characters, backdropType: s.backdropType, speechBubble: s.speechBubble ?? null, fiction, mood: P0.concept.mood }, o);
    drawCinemaOverlay(g, w, h, lt, cam, s, vs === 'frutinovela');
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
      if (v) { const kb = sty(k) === 'blender_3d' ? { zoom: 1, px: 0, py: 0 } : kenBurns(k, ltk / durs[k]); drawCover(g, w, h, v.el, v.w || (v.el as any).videoWidth, v.h || (v.el as any).videoHeight, kb.zoom * o.zoomMul, kb.px, kb.py, o.alpha, o.blur ? `blur(${o.blur.toFixed(1)}px)` : '', grade); }
      else { g.save(); g.globalAlpha = o.alpha; fallbackFrame(g, k, ltk, durs[k]); g.restore(); }
    };
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    const foto = sty(i) === 'photonovel' || sty(i) === 'frutinovela', expl = sty(i) === 'explainer_viral', TRf = expl ? 0 : foto ? (i % 2 ? 0.35 : 0) : TR; // fotonovela: corte seco o fundido corto, nunca deslizamientos
    if (expl && i > 0 && lt < WIPE_SECONDS && !vis[i - 1] && !vis[i]) explainerWipe(g, w, h, lt / WIPE_SECONDS, i, () => fallbackFrame(g, i - 1, durs[i - 1] + lt, durs[i - 1]), () => fallbackFrame(g, i, lt, d)); // whip-wipe de 180 ms
    else if (foto && i > 0 && lt < TRf && !vis[i - 1] && !vis[i]) motionTransition(g, w, h, lt / TRf, 'cross', () => fallbackFrame(g, i - 1, durs[i - 1] + lt, durs[i - 1]), () => fallbackFrame(g, i, lt, d), curPal().acc);
    else if (i > 0 && lt < TR && !foto && !expl && !vis[i - 1] && !vis[i]) motionTransition(g, w, h, lt / TR, sty(i) === 'hybrid_story' ? 'cross' : transFor(i), () => fallbackFrame(g, i - 1, durs[i - 1] + lt, durs[i - 1]), () => fallbackFrame(g, i, lt, d), curPal().acc);
    else if (i > 0 && lt < TRf) transition(g, w, h, S.current.trans, lt / TR, (o) => one(i - 1, durs[i - 1] + lt, o), (o) => one(i, lt, o));
    else one(i, lt, { zoomMul: 1, blur: 0, alpha: 1 });
    if (vis[i]) finish(g, w, h, grade, frameNo.current);
    const s = sc[i]; const vsi = sty(i), edTh = editorialTheme(getProject().concept.mood, getProject().concept.focus);
    if (vis[i] && vsi === 'blender_3d') { const sb = s.dialogue?.a || s.speechBubble; if (sb) drawSpeech(g, w, h, sb, lt); }
    if (vis[i] && vsi === 'stock_realistic') drawLowerThird(g, w, h, lt, d, s.title || s.text.split(/\s+/).slice(0, 5).join(' '), s.sub || '', edTh, i, sc.length);
    if (S.current.captions && s.text && !(i > 0 && lt < 0.15)) { const vd = pipe.current.clips?.[i]?.duration; const c = captionAt(sanitizeNarration(s.text), lt, d, 0.25, vd); if (c && vsi === 'explainer_viral') drawKaraoke(g, w, h, c.words, c.active, c.pop, explainerFor(s, i, sc.length).worldTheme); else if (c) { const ed = (vsi === 'claude_editorial' || vsi === 'infographic' || (vsi === 'stock_realistic' && !vis[i])); popCaption(g, w, h, c.words, c.active, c.pop, 0.74, '#FACC15', ed ? { bg: edTh.dark ? 'rgba(15,17,23,0.88)' : 'rgba(245,242,235,0.95)', ink: edTh.ink, acc: edTh.acc, accInk: edTh.dark ? '#0F1117' : '#fff' } : undefined); } }
    { const pj = getProject().concept; const op = (pj.options ?? []).filter((x) => x.trim()); if (pj.interactive && op.length >= 2 && i === sc.length - 1) drawPollCard(g, w, h, lt, d, op, curPal().acc); }
    if (!vis[i] && s.cat !== 'subs' && false) void 0;
    const fi = Math.min(t / 0.35, 1), fo = Math.min((durs.reduce((a, b) => a + b, 0) - t) / 0.45, 1); const f = Math.min(fi, fo);
    if (f < 1) { g.save(); g.globalAlpha = 1 - Math.max(0, f); g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.restore(); }
  };

  // vista previa en vivo (gráficos locales hasta que se obtiene el metraje)
  useEffect(() => {
    if (!cv || !active) return; const g = cv.getContext('2d')!; let raf = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop); if (rendering.current || heavyBusy()) return; const sc = S.current.scenes; // pausa mientras Kokoro se inicializa
      if (!sc.length) { drawMotionScene(g, w, h, (performance.now() / 1000) % 4, 4, { title: 'Tu idea en vídeo', sub: 'Elige un ejemplo', art: 'rocket' }, { pal: curPal(), idx: 0, total: 1 }); return; }
      const durs = sc.map((s) => estDur(s, S.current.rate)), T = durs.reduce((a, b) => a + b, 0); const t = (performance.now() / 1000) % T;
      let acc = 0, i = 0; while (i < sc.length - 1 && t >= acc + durs[i]) { acc += durs[i]; i++; }
      fallbackFrame(g, i, t - acc, durs[i]);
    }; raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
  }, [cv, active, w, h]); // eslint-disable-line

  // ---------- Fase 1: guion
  /** ETAPA 1 · Analizar idea: propone un storyboard editable. No renderiza ni guarda nada. */
  const [pick, setPick] = useState(false); const [custom, setCustom] = useState('');
  const askNext = () => { const c = getProject().concept; if (c.interactive && (c.options ?? []).some((x) => x.trim())) { setCustom(''); setPick(true); } else continueStory(); };
  const continueStory = (chosen = '') => genScript(S.current.idea || idea, true, chosen).then(() => { setUi(1); app.toast(`Parte ${getProject().concept.part} lista para revisar`); }).catch((e) => app.toast('❌ ' + String(e.message).slice(0, 80)));
  useEffect(() => { const h = () => { app.closeReview(); askNext(); }; window.addEventListener('avs:continue-story', h); return () => window.removeEventListener('avs:continue-story', h); }); // eslint-disable-line
  const who0 = (r: CharacterDesign[]) => r[0]?.name ?? 'el protagonista';
  /** Normaliza el arco: completo = cierre definitivo sin «continuará»; por partes = gancho con las opciones del usuario en la escena final. */
  const finishArc = (sc: MScene[], scope: 'full' | 'chapters', interactive: boolean, opts: string[], mood: Mood, chosen: string, part: number, who: string): MScene[] => {
    const o = (opts ?? []).map((x) => x.trim()).filter(Boolean).slice(0, 3); const out = sc.map((x) => ({ ...x })); const last = out[out.length - 1]; if (!last) return out;
    const CONT = /contin[uú]ar[aá]|continuar[aá]\.{0,3}|pr[oó]xima parte|siguiente parte|parte \d+ (llega|pronto)|cliffhanger/i;
    if (scope === 'full') {
      out.forEach((x) => { x.text = x.text.replace(CONT, '').replace(/\s{2,}/g, ' ').trim(); x.title = CONT.test(x.title) ? 'Final' : x.title; x.sub = CONT.test(x.sub) ? 'Desenlace' : x.sub; });
      if (/\?\s*$/.test(last.text.trim()) && out.length < 8) out.push({ id: Math.random().toString(36).slice(2), text: `Y así termina todo: ${who} cierra esta historia, con lo aprendido y sin cabos sueltos.`, title: 'El final', sub: 'Desenlace', cat: 'text' as CatId, pose: 'explaining', characters: last.characters, backdropType: last.backdropType, vocalDirection: defaultVocal(mood, 4), speechBubble: null });
    }
    if (interactive) {
      const ab = o.length ? o : ['', ''].map((_, i) => `Opción ${'AB'[i]}`); const letters = ab.map((_, i) => 'ABC'[i]).join(' o ');
      if (!/comenta/i.test(last.text)) last.text = `${last.text.replace(/[.!…]+\s*$/, '')}. ${o.length ? ab.map((x, i) => `${'ABC'[i]}: ${x}`).join('. ') + '. ' : ''}¿Qué harías tú? Comenta ${letters}.`;
      last.sub = 'Tú decides'; last.pose = last.pose ?? 'intrigued';
    }
    void part;
    void chosen; return out;
  };
  const suggestOptions = async () => {
    const c = getProject().concept; const base = (S.current.idea || idea).trim(); if (!base) { app.toast('Escribe primero tu idea'); return; }
    const FOC: Record<string, string[]> = { ficcion: ['Entrar a investigar', 'Huir y pedir ayuda'], historia: ['Confiar en el aliado', 'Seguir solo'], negocio: ['Invertir en publicidad', 'Mejorar el producto'], explicativo: ['Ver un ejemplo práctico', 'Profundizar en la teoría'], curiosidades: ['Más datos sorprendentes', 'Mitos y verdades'], reflexion: ['Cambiarlo hoy', 'Esperar y observar'] };
    const off = FOC[c.focus ?? ''] ?? ['Opción A: seguir adelante', 'Opción B: tomar otro camino'];
    if (!hasLLMKey()) { setOptions(off.concat([''])); app.toast('Sugerencias creadas (sin IA)'); return; }
    setBusy('analizando');
    try { const r = await llmJSON('Eres guionista de Reels interactivos. Devuelve SOLO JSON {"options":["…","…","…"]} con 2 o 3 opciones MUY breves (máx. 6 palabras, en español) para que la audiencia vote en comentarios qué pasa después. Deben ser contextuales al tema y claramente distintas entre sí.', `Tema: ${base}\nEnfoque: ${c.focus}\nResumen previo: ${c.summary || '-'}`, { temperature: 0.9 }); const a = (r.options ?? []).map((x: any) => String(x).slice(0, 60)).filter(Boolean).slice(0, 3); if (a.length < 2) throw new Error('sin opciones'); setOptions([...a, '', ''].slice(0, 3)); }
    catch (e: any) { setOptions(off.concat([''])); app.toast('IA no disponible: opciones sugeridas offline'); logAdd('warn', 'montage', 'Sugerir opciones: ' + (e?.message ?? e)); } finally { setBusy(null); }
  };
  const exportPkg = async () => {
    const sc = S.current.scenes, idx = sc.map((_, k) => k).filter((k) => sty(k) === 'blender_3d'); if (!idx.length) return app.toast('Ninguna escena usa 🧊 Blender 3D');
    const durs = sc.map((x, k) => pipe.current.durs?.[k] ?? estDur(x, S.current.rate)); const r = await exportBlenderPackage(buildJob(getProject(), sc, durs, idx), getProject().concept.title || S.current.idea.slice(0, 30));
    app.toast(r === 'fail' ? '❌ No se pudo exportar el paquete' : r === 'saved' ? '⬇️ Paquete descargado: job.json + render_job.py' : '📦 Paquete listo para Blender');
  };
  const chooseMode = (m: VisualMode) => {
    const fr = m === 'frutinovela'; if (fr) setPhase('concept', { focus: 'frutinovela' }, false); else if (getProject().concept.focus === 'frutinovela') setPhase('concept', { focus: 'auto' }, false);
    setPhase('style', { visualMode: m, fotonovela: m === 'photonovel' }, false); if (m === 'stock_realistic' || m === 'hybrid_story') setSettings({ footage: getSettings().footage === 'local' ? 'pixabay' : getSettings().footage });
    if (S.current.scenes.length) setScenes((x) => (m === 'explainer_viral' ? withExplainer(applyMode(x, m, 'auto')) : m === 'hybrid_story' ? withHybrid(applyMode(x, m, 'auto'), S.current.rate) : applyMode(x, m, getProject().concept.focus ?? 'auto')));
    app.toast(m === 'mixto' ? '🔀 Estilos repartidos entre escenas' : `${MODE_LIST.find((k) => k.id === m)?.label} aplicado a todas las escenas`);
  };
  const fruitBadge = P.concept.focus === 'frutinovela' ? <div className="rounded-2xl bg-pink-500/15 border border-pink-400/40 px-3 py-2 text-xs font-bold text-pink-200" role="status">⚡ Modo Frutinovela activo: Historias dramáticas de frutas</div> : null;
  const setOptions = (o: string[]) => setPhase('concept', { options: [o[0] ?? '', o[1] ?? '', o[2] ?? ''] }, false);
  const interactiveToggle = <Switch on={!!P.concept.interactive} onChange={(v) => setPhase('concept', { interactive: v }, false)} label="🗳️ Cierre interactivo (opciones para el público)" hint="Opcional: el final invita a votar y se dibuja la tarjeta de opciones" />;
  const optionsPanel = <>{interactiveToggle}{P.concept.interactive && (<div className="rounded-2xl bg-ink-700 p-3 space-y-2"><Label>Opciones interactivas para la audiencia (final del vídeo)</Label>
    {[0, 1, 2].map((i) => <div key={i} className="flex items-center gap-2"><span className="w-8 h-8 rounded-full bg-brand/25 text-brand-soft text-sm font-bold grid place-items-center shrink-0">{'ABC'[i]}</span><input value={P.concept.options?.[i] ?? ''} onChange={(e) => setOptions(['0', '1', '2'].map((_, k) => (k === i ? e.target.value : P.concept.options?.[k] ?? '')))} maxLength={60} placeholder={i === 2 ? `Opción ${'ABC'[i]} (opcional)` : `Opción ${'ABC'[i]}`} aria-label={`Opción ${'ABC'[i]}`} className="flex-1 h-11 px-3 rounded-xl bg-ink-800 border border-white/10 outline-none focus:border-brand text-sm" /></div>)}
    <Btn variant="soft" className="w-full !min-h-[44px] text-sm" onClick={suggestOptions} disabled={!!busy}>✨ Sugerir opciones con IA</Btn>
    <p className="text-[11px] text-zinc-500">Se muestran como tarjeta de votación en la escena final y la narración invita a comentar la letra elegida.</p></div>)}</>;
  const genScript = async (text = idea, cont = false, chosen = ''): Promise<string> => {
    if (!text.trim()) { app.toast('Escribe o dicta tu idea'); throw new Error('Falta la idea'); }
    setIdea(text); S.current.idea = text; if (!cont && getProject().concept.focus !== 'frutinovela' && detectFocus(text) === 'frutinovela' && ((getProject().concept.focus ?? 'auto') === 'auto' || /frutinovela|telenovela de (las )?frutas/i.test(text))) { setPhase('concept', { focus: 'frutinovela' }, false); setPhase('style', { visualMode: 'frutinovela', fotonovela: false }, false); app.toast('🍓 Modo Frutinovela activado'); } setBusy('analizando'); setPh('script', { state: 'run', err: undefined, engine: undefined, detail: undefined });
    try {
      let sc: MScene[]; let eng = 'Estructurador local'; let cat = ''; let tone = ''; setAiErr(null); const c0 = getProject().concept; const part = cont ? (c0.part || 1) + 1 : 1; let mood: Mood = moodFor(text, c0.focus ?? 'auto', c0.category); let roster: CharacterDesign[] = cont ? c0.roster : []; let summary = ''; let plot = ''; let aiOpts: string[] = [];
      if (cont) mood = c0.mood;
      const prov = llmProviderNow();
      if (prov && !alt.current.script) {
        const provName = prov === 'gemini' ? 'Gemini' : 'OpenAI'; eng = provName;
        try {
          const arts = Object.keys(ART_LABEL).join('|'), poses = POSES.join('|'), styles = STYLES.join('|'), props = PROPS.filter((x) => x !== 'none').join('|');
          const r = await llmJSON(orchestratorPrompt(getProject().concept.focus ?? 'auto', { arts, poses, styles, props, cont: cont ? { part, summary: c0.summary || c0.analyzed, state: c0.storyState || 'continúa la historia', roster: rosterText(c0.roster), chosen } : undefined, scope: c0.scope === 'chapters' ? 'chapters' : 'full', options: c0.interactive && !cont ? c0.options : undefined, interactive: !!c0.interactive, visual: modeNow() }), `PETICIÓN DEL USUARIO: ${text}` + (userContext() ? '\n' + userContext() : ''), { temperature: 0.9 });
          const arr = (r.scenes ?? r.escenas ?? r); if (!Array.isArray(arr) || !arr.length) throw new Error('La IA no devolvió escenas');
          sc = arr.slice(0, modeNow() === 'hybrid_story' ? 16 : 8).map((x: any, i: number) => ({ id: Math.random().toString(36).slice(2), text: String(x.narration ?? x.narracion ?? ''), title: String(x.title ?? x.titulo ?? ''), sub: String(x.sub ?? ''), cat: (i === 0 ? 'intro' : 'text') as CatId, art: ART_LABEL[x.art as keyof typeof ART_LABEL] ? String(x.art) : undefined, pose: isPose(x.characterPose) ? x.characterPose : undefined, prop: isProp(x.sceneProp) ? x.sceneProp : undefined, cstyle: isStyle(x.characterStyle) ? x.characterStyle : undefined, kw: x.keywords ? String(x.keywords) : undefined, emotion: typeof x.emotion === 'string' ? x.emotion : undefined, dialogue: normDialogue(x.dialogue ?? { a: x.lineA, b: x.lineB }), visualStyle: isVisualStyle(x.visualStyle) ? x.visualStyle : undefined, ...normExplainerFields(x), visualType: isHybridVisual(x.visualType) ? x.visualType : undefined, emotionTone: isEmotionTone(x.emotionTone) ? x.emotionTone : undefined, mediaQuery: typeof x.mediaQuery === 'string' && x.mediaQuery.trim() ? x.mediaQuery.trim().slice(0, 80) : undefined, durationSec: Number.isFinite(+x.durationSec) ? +x.durationSec : undefined, visual: typeof x.imagePrompt === 'string' && x.imagePrompt.trim() ? x.imagePrompt.trim().slice(0, 600) : undefined, graphicData: normGraphic(x.graphicData), cameraShot: isShot(x.cameraShot) ? x.cameraShot : undefined, keyProp: isKeyProp(x.keyProp) ? x.keyProp : undefined }));
          cat = String(r.category ?? ''); tone = String(r.tone ?? ''); if (!cont && isMood(r.mood)) mood = r.mood; summary = String(r.summary ?? ''); plot = String(r.plotState ?? ''); aiOpts = Array.isArray(r.options) ? r.options.map((x: any) => String(x).slice(0, 60)).filter(Boolean).slice(0, 3) : [];
          if (Array.isArray(r.characters) && r.characters.length) roster = r.characters.slice(0, 3).map((c: any, k: number) => normChar(c, k)); else if (!roster.length) roster = defaultCharacters(text, mood);
          sc.forEach((x, i) => { const ai: any = arr[i]; x.vocalDirection = String(ai?.vocalDirection ?? '') || defaultVocal(mood, i); x.characters = roster; x.cartela = typeof ai?.cartela === 'string' ? ai.cartela.trim().slice(0, 90) : undefined; x.backdropType = isBackdrop(ai?.backdropType) ? ai.backdropType : inferBackdrop(`${x.text} ${x.title}`, mood, i); x.speechBubble = ai && 'speechBubble' in ai ? (typeof ai.speechBubble === 'string' && ai.speechBubble.trim() && ai.speechBubble !== 'null' ? ai.speechBubble.trim().slice(0, 32) : null) : bubbleFor(x.text, x.pose, i, mood === 'telenovela_drama'); });
        } catch (e: any) {
          const ex = explainError(e, provName); const raw = String(e?.message ?? e);
          logAdd('error', 'montage', `Analizar idea · ${provName} falló: ${raw}`, provName);
          const detail = (e?.status ? `HTTP ${e.status} · ` : '') + raw;
          setAiErr({ title: `${provName} no pudo analizar la idea`, detail, text }); setPh('script', { state: 'err', err: ex, engine: provName });
          app.toast('❌ ' + detail.slice(0, 90)); throw new Error(detail);
        }
      } else {
        const a = analyzeLocal(text, undefined, getProject().concept.focus ?? 'auto'); sc = a.scenes; cat = a.category; tone = a.tone; eng = a.engine; if (!cont) mood = moodFor(text, c0.focus ?? 'auto', cat); else sc = offlineContinuation(part, c0.summary || c0.analyzed, c0.storyState, c0.roster, mood, chosen);
        if (!roster.length) roster = defaultCharacters(text, mood); sc.forEach((x, i) => { x.vocalDirection = x.vocalDirection || defaultVocal(mood, i); x.characters = roster; x.backdropType = x.backdropType || inferBackdrop(`${x.text} ${x.title}`, mood, i); if (x.speechBubble === undefined) x.speechBubble = bubbleFor(x.text, x.pose, i, mood === 'telenovela_drama'); }); summary = summary || sc.map((x) => x.text).join(' ').slice(0, 220); plot = plot || sc[sc.length - 1]?.text || '';
        if (!prov) { app.toast('Sin clave de IA: uso el generador offline de curiosidades'); logAdd('warn', 'montage', 'No hay clave de Gemini/OpenAI guardada en Ajustes: storyboard creado con el generador offline (curiosidades por tema)'); }
        else logAdd('info', 'montage', 'Generador offline elegido manualmente (hay clave de IA, pero esta vez no se usa)');
      }
      let opts = !c0.interactive ? [] : cont ? [] : (c0.options ?? []).filter((x) => x.trim()); if (c0.interactive && opts.length < 2 && aiOpts.length >= 2) { opts = aiOpts; setOptions(aiOpts); } sc = finishArc(sc, c0.scope === 'chapters' ? 'chapters' : 'full', !!c0.interactive, opts, mood, chosen, part, who0(roster)); sc = planCinema(sc, { mood, focus: getProject().concept.focus ?? 'auto', bubble: (tx, k) => bubbleFor(tx, undefined, k, mood === 'telenovela_drama'), emotions: mood === 'telenovela_drama' ? ['crying_dramatic', 'smug_villain', 'shocked_gasp', 'jealous_glare', 'heartbroken', 'passionate'] : undefined }); { const md = modeNow(), fc0 = getProject().concept.focus ?? 'auto'; sc = applyMode(sc, md, fc0 === 'auto' ? detectFocus(text) : fc0, md === 'mixto'); if (md === 'explainer_viral') sc = withExplainer(sc); if (md === 'hybrid_story') sc = withHybrid(sc, S.current.rate); } if (getProject().concept.focus === 'frutinovela') { mood = 'telenovela_drama'; sc.forEach((x, k) => { x.dialogue = x.dialogue ?? fruitDialogue(`${x.title} ${x.text}`, k); x.speechBubble = x.dialogue.a || x.speechBubble; if (!x.vocalDirection) x.vocalDirection = defaultVocal(mood, k); }); } setScenes(sc); S.current.scenes = sc; setResult(null); markDone('concept'); setPhase('concept', { category: cat, analyzed: text, mood, part, chosen: '', ...(cont ? { options: ['', '', ''] } : {}), summary: summary || sc.map((x) => x.text).join(' ').slice(0, 220), storyState: plot || sc[sc.length - 1]?.text || '', roster, ...(tone ? { tone } : {}) }, false); setPhase('script', { topic: topicOf(text) }, false); markDone('script'); pipe.current = { ...pipe.current, blobs: {}, clips: null, durs: null, music: null };
      setPh('script', { state: 'ok', engine: eng, detail: `${sc.length} escenas` }); logAdd('ok', 'montage', `Storyboard listo: ${sc.length} escenas (${eng}) · categoría ${cat || 'general'}`, eng);
      return `Storyboard de ${sc.length} escenas`;
    } finally { setBusy(null); }
  };

  // ---------- Fase 2: clips (IA Cloud → Pexels → Pixabay → local)
  const nanoWanted = (k: number) => sty(k) === 'nano_banana' || (sty(k) === 'hybrid_story' && S.current.scenes[k]?.visualType === 'doodle_illustration' && hybridSettings().engine === 'nano');
  const stockPhase = async () => {
    { const mo = getProject().concept.mood; setStockDark(mo === 'horror_suspense' || mo === 'mystery_lore' || /noche|oscur|niebla|terror|sombr|tormenta|miedo|nocturn/i.test(S.current.scenes.map((x) => x.text).join(' '))); }
    const sc = S.current.scenes; const chain = engineChain(); const needsStock = (k: number) => sty(k) === 'stock_realistic' || (sty(k) === 'hybrid_story' && sc[k].visualType === 'real_media'); const keepBlob = (k: number) => sty(k) === 'nano_banana' || nanoWanted(k); const stockN = sc.filter((_, k) => needsStock(k)).length; const eng = !stockN ? 'local' as const : chain[Math.min(alt.current.media, chain.length - 1)]; const ratio = ratioOf(S.current.aspect); const cur = getSettings();
    setPh('media', { state: 'run', err: undefined, engine: ENG_LABEL[eng], detail: 'preparando…' }); logAdd('info', 'montage', `Obtención de clips con motor: ${ENG_LABEL[eng]}`, ENG_LABEL[eng]);
    if (eng === 'local') {
      if (cur.mode !== 'cloud') logAdd('warn', 'montage', 'Modo Local activo: sin llamadas de red. Activa «Modo API Cloud» en Ajustes para usar clips reales (Pexels/IA).');
      else if (!cur.pexelsKey && !cur.pixabayKey && !hasAIVideo()) logAdd('warn', 'montage', 'No hay clave de vídeo (IA, Pexels o Pixabay): se usan gráficos Canvas básicos. Consigue una clave gratuita de Pexels en pexels.com/api y pégala en Ajustes.');
      sc.forEach((s, k) => { if (!keepBlob(k)) delete pipe.current.blobs[s.id]; }); setPh('media', { state: 'ok', engine: ENG_LABEL.local, detail: 'gráficos generados en el dispositivo' }); return;
    }
    let done = 0; const used = new Set<string>(Object.values(pipe.current.blobs).map((b) => b.engine));
    if (eng === 'ai') logAdd('warn', 'montage', `Generando ${sc.length} clips con IA (${cur.aiProvider === 'replicate' ? 'Replicate' : 'Fal.ai'}); consume créditos y puede tardar varios minutos.`, 'IA Cloud');
    sc.forEach((s, k) => { if (!needsStock(k) && !keepBlob(k)) delete pipe.current.blobs[s.id]; });
    await pool(sc.map((s, k) => ({ s, k })).filter((x) => needsStock(x.k) && !userClips.current.has(x.s.id)).map((x) => x.s), eng === 'ai' ? 3 : 2, async (s) => {
      const i = sc.indexOf(s); const have = pipe.current.blobs[s.id]; if (have && have.via === eng) { done++; return; }
      const q = s.kw || localKeywords(s.title, s.text); const prompt = s.visual || `${s.title}. ${s.text}. Cinematic, photorealistic, natural light, shallow depth of field, smooth camera movement. ${userContext()}`;
      const clip = await fetchClip(eng, { query: q, prompt, idea: S.current.idea }, ratio, used, (x) => setPh('media', { detail: `escena ${i + 1}: ${x}` })); const { blob, engine: engLabel, kind } = clip;
      const v = await loadVisual(blob, engLabel, kind === 'image' ? 'image' : undefined); const dims = `${v.w}×${v.h}`; v.dispose(); // valida el códec ahora, no en pleno render
      pipe.current.blobs[s.id] = { blob, engine: engLabel, kind: v.kind, via: eng }; done++;
      setPh('media', { detail: `${done}/${sc.length} clips · ${(blob.size / 1048576).toFixed(1)} MB` }); logAdd('ok', 'montage', `Escena ${i + 1}: ${engLabel} · ${dims} · ${(blob.size / 1048576).toFixed(1)} MB`, engLabel);
    });
    setPh('media', { state: 'ok', engine: ENG_LABEL[eng], detail: `${done} clips listos` });
  };

  /** 🍌 Nano Banana: una imagen 9:16 por escena con gemini-2.5-flash-image (clave Gemini del usuario). Sin Veo. Se cachea por prompt. */
  const nanoPhase = async () => {
    const sc = S.current.scenes; const idx = sc.map((_, k) => k).filter((k) => nanoWanted(k) && !userClips.current.has(sc[k].id)); if (!idx.length) return;
    if (!getSettings().geminiKey) { logAdd('warn', 'montage', 'Nano Banana: falta la clave de Gemini (Ajustes · BYOK); se usan gráficos locales.', 'Nano Banana'); app.toast('🍌 Falta tu clave de Gemini en Ajustes · BYOK: uso gráficos locales'); return; }
    const ratio = S.current.aspect === '16:9' ? '16:9' : S.current.aspect === '1:1' ? '1:1' : '9:16'; let n = 0; let fail = 0;
    setPh('media', { state: 'run', engine: '🍌 Nano Banana', detail: `imágenes 0/${idx.length}` });
    for (const k of idx) {
      const s = sc[k]; const pr = sty(k) === 'hybrid_story' ? doodlePrompt(s, hybridSettings().preset) : imagePrompt(s, k, getProject()); const sig = 'Nano Banana|' + promptSig(ratio + pr); const have = pipe.current.blobs[s.id];
      if (have && have.engine === sig) { n++; continue; }
      try {
        const blob = await nanoBananaImage(pr, ratio, (x) => setPh('media', { detail: `escena ${k + 1}: ${x}` })); const v = await loadVisual(blob, 'Nano Banana', 'image'); v.dispose();
        pipe.current.blobs[s.id] = { blob, engine: sig, kind: 'image', via: 'local' }; n++; setPh('media', { detail: `imágenes ${n}/${idx.length}` }); logAdd('ok', 'montage', `Escena ${k + 1}: imagen Nano Banana (${(blob.size / 1024).toFixed(0)} KB)`, 'Nano Banana');
      } catch (e: any) { fail++; delete pipe.current.blobs[s.id]; logAdd('error', 'montage', `Escena ${k + 1}: ${String(e?.message ?? e)}`, 'Nano Banana'); app.toast(`🍌 ${String(e?.message ?? e).slice(0, 140)}`); if (e?.kind === 'quota' || e?.kind === 'nokey' || e?.kind === 'auth') break; }
      await new Promise((r) => setTimeout(r, 1500)); // respeta el límite por minuto del plan gratuito
    }
    setPh('media', { state: 'ok', engine: '🍌 Nano Banana', detail: `${n}/${idx.length} imágenes${fail ? ` · ${fail} con gráficos locales` : ''}` });
  };
  const mediaPhase = async () => { await stockPhase(); await nanoPhase(); };

  // ---------- Fase 3: voz + música
  const geminiVoiceNow = () => { const v = getProject().style.geminiVoice; return !v || v === 'auto' ? castVoice(getProject().concept.mood) : v; };
  /** Tono efectivo de una escena (i<0: el del proyecto): override por escena → proyecto → Auto (mood del orquestador). */
  const toneFor = (i: number): VoiceTone => (i >= 0 ? S.current.scenes[i]?.voiceTone : undefined) ?? getProject().style.voiceTone ?? 'auto';
  const ttsBlob = async (text: string, eng: 'gemini' | 'openai' | 'eleven', i = -1, toneOver?: VoiceTone) => {
    const tn = toneOver ?? toneFor(i), mood = getProject().concept.mood;
    if (eng === 'gemini') return geminiTTS(text, geminiVoiceNow(), { delivery: getProject().style.delivery ?? 'dynamic', mood, vocalDirection: i >= 0 ? S.current.scenes[i]?.vocalDirection : undefined, toneInstr: tn === 'auto' ? undefined : toneProfile(tn, mood).instr });
    if (eng === 'openai') return openaiTTS(text, oaVoice, rate);
    const sc = S.current.scenes; const st0 = getProject().style; // previous_text / next_text = locución de las escenas vecinas (entonación continua)
    return elevenTTS(text, undefined, { previous_text: i > 0 ? sc[i - 1]?.text : undefined, next_text: i >= 0 ? sc[i + 1]?.text : undefined, delivery: st0.delivery ?? 'dynamic', rate: st0.rate ?? 1 });
  };
  /** TODOS los motores devuelven un Blob/ArrayBuffer que pasa por decodeAudioData(arrayBuffer.slice(0)): AudioBuffer.duration manda en tiempos, subtítulos, ducking y exportación. */
  const ttsBuf = async (text: string, eng: 'gemini' | 'openai' | 'eleven' | BridgeEngine, i = -1, toneOver?: VoiceTone): Promise<AudioBuffer> => {
    if (!isBridgeEngine(eng)) return decode(await ttsBlob(text, eng, i, toneOver));
    const r = await bridgeSynth(eng, text, { tone: toneOver ?? toneFor(i), mood: getProject().concept.mood, rate: S.current.rate, lang: S.current.lang });
    return applyPitch(await decode(r.blob), r.pitch);
  };
  const ENGN = { gemini: 'Gemini TTS (expresiva)', openai: 'OpenAI TTS', eleven: 'ElevenLabs', native: 'Voz de Android (nativa)', none: 'Sin locución', kokoro: ENGINE_LABEL.kokoro, qwen3: ENGINE_LABEL.qwen3, chatterbox: ENGINE_LABEL.chatterbox, ttsopen: ENGINE_LABEL.ttsopen, voicestudio: ENGINE_LABEL.voicestudio } as const; type TEng = keyof typeof ENGN;
  /** Duración = AudioBuffer.duration (decodeAudioData) + 0,35 s. Nunca HTMLAudioElement.duration. */
  const sceneDur = (b: AudioBuffer, i: number) => { const d = Number.isFinite(b.duration) && b.duration > 0.2 ? b.duration + 0.35 : estDur(S.current.scenes[i], S.current.rate); return d; };
  const audioPhase = async () => {
    const sc = S.current.scenes; const rt = S.current.rate; const lg = S.current.lang; setVoiceNote(null);
    const pick = S.current.engine; let eng: TEng = pick === 'auto' ? autoEngine() : pick;
    if (alt.current.audio) eng = 'none';
    if (pick === 'auto' && eng === 'native' && getSettings().elevenKey) eng = 'eleven'; // con clave de ElevenLabs nunca se cae a la voz robótica de Android sin avisar
    if ((eng === 'openai' || eng === 'eleven') && (getSettings().mode !== 'cloud' || !(eng === 'openai' ? getSettings().openaiKey : getSettings().elevenKey))) {
      if (pick === 'auto' && eng !== 'eleven') eng = nativeTtsSupported() ? 'native' : 'none'; else throw new ApiError('nokey', 'Para usar esta voz de IA activa el Modo API Cloud e introduce su clave en Ajustes', undefined, ENGN[eng]);
    }
    if (eng === 'gemini' && !getSettings().geminiKey) throw new ApiError('nokey', 'Para la voz Gemini pega tu clave de Gemini en Ajustes', undefined, ENGN.gemini);
    let note: string | null = null;
    const fbFor = (): TEng => (getSettings().geminiKey ? 'gemini' : eng !== 'kokoro' ? 'kokoro' : nativeTtsSupported() ? 'native' : 'none');
    if (isBridgeEngine(eng)) { // motor abierto: comprueba configuración y que el servidor responda; si no, respaldo automático
      let why = engineProblem(eng);
      if (!why && eng === 'voicestudio') { const v = await checkVoiceStudio(true); why = v.ok ? '' : v.msg; }
      else if (!why && eng === 'kokoro' && !getSettings().kokoroUrl) { /* local: se carga bajo demanda en la primera síntesis */ }
      else if (!why && !(eng === 'ttsopen' && getSettings().ttsopenUrl)) { const c = await checkBridge(eng === 'kokoro' ? getSettings().kokoroUrl : undefined); const info = c.engines?.[eng]; why = !c.ok ? c.msg : eng === 'ttsopen' ? (info?.configured ? '' : 'TTSOpen no está configurado en el servidor (TTSOPEN_URL)') : info?.installed ? '' : `${ENGINE_LABEL[eng]} no está instalado en el servidor (usa la imagen «-tts»)`; }
      if (why) { const fb = fbFor(); logAdd('warn', 'montage', `${ENGINE_LABEL[eng]} no disponible: ${why}. Respaldo: ${ENGN[fb]}`, ENGINE_LABEL[eng]); note = `${ENGINE_LABEL[eng]} no disponible (${why}). Se usa ${ENGN[fb]}.`; app.toast(`⚠️ ${ENGINE_LABEL[eng]} no responde. Se usa ${ENGN[fb]}.`); eng = fb; }
    }
    if (eng === 'native') {
      const prob = await nativeTtsProblem(lg);
      if (prob) { if (pick === 'auto' || alt.current.audio || isBridgeEngine(pick)) { eng = 'none'; note = 'Sin voz: ' + prob; } else throw new ApiError('tts', prob, undefined, ENGN.native); }
    }
    if (eng === 'none' && !note) note = pick === 'none' ? 'Locución desactivada: el vídeo se exportará sin voz.' : alt.current.audio ? 'Modo sin locución: el vídeo se exportará sin voz.' : nativeTtsSupported() ? 'No hay voz disponible: el vídeo se exportará SIN locución.' : 'Fuera de la app Android no hay voz gratuita: añade una clave de ElevenLabs/OpenAI en Ajustes. El vídeo saldrá sin locución.';
    setVoiceNote(note);
    let name: string = ENGN[eng];
    setPh('audio', { state: 'run', err: undefined, engine: name, detail: 'generando…' }); logAdd('info', 'montage', `Voz con motor: ${name}`, name);
    if (eng === 'none') logAdd('warn', 'montage', 'Sin locución: no hay voz disponible o está desactivada (no se usan sonidos sintéticos)');
    const clips: (AudioBuffer | null)[] = new Array(sc.length).fill(null); const durs: number[] = new Array(sc.length).fill(0);
    const runGen = async () => {
    if (eng === 'none') sc.forEach((s0, i) => { durs[i] = estDur(s0, rt); });
    else if (eng === 'native') { // el motor de Android sintetiza en cola: se mantiene secuencial
      for (let i = 0; i < sc.length; i++) {
        if (!sanitizeNarration(sc[i].text)) { durs[i] = userClips.current.get(sc[i].id)?.dur ?? 4; continue; }
        let b: AudioBuffer;
        try { const pf = toneProfile(toneFor(i), getProject().concept.mood); b = await nativeSpeak(sanitizeNarration(sc[i].text), lg, rt * pf.speed, S.current.pitch * pf.pitch, S.current.nativeVoice); } catch (e: any) { if (e instanceof ApiError) throw e; throw new ApiError('tts', `${name}: ${e?.message ?? e}`, undefined, name); }
        clips[i] = b; durs[i] = sceneDur(b, i); setPh('audio', { detail: `locución ${i + 1}/${sc.length}` }); setProg(0.3 + ((i + 1) / sc.length) * 0.2);
      }
    } else { // Gemini / ElevenLabs / OpenAI: todas las escenas EN PARALELO, con caché en memoria y reintento ante 429/503
      const stl = getProject().style; const gs = getSettings(); const voice = eng === 'gemini' ? geminiVoiceNow() : eng === 'eleven' ? premadeVoiceOr(gs.elevenVoice) : eng === 'kokoro' ? gs.kokoroVoice : eng === 'ttsopen' ? gs.ttsopenVoice : eng === 'qwen3' ? 'q' + gs.qwenRef : eng === 'chatterbox' ? 'c' + gs.chatterboxRef : stl.oaVoice;
      let done = 0, hits = 0; const n = sc.length; const tick = () => { setPh('audio', { detail: `Generando locuciones en paralelo (${done}/${n})...${hits ? ` · ${hits} desde caché` : ''}` }); setProg(0.3 + (done / n) * 0.2); }; tick();
      const one = async (i: number) => {
        const text = sanitizeNarration(sc[i].text); if (!text) { durs[i] = userClips.current.get(sc[i].id)?.dur ?? 4; done++; tick(); return; } const key = `${eng}_${voice}|${toneFor(i)}|${stl.delivery ?? 'dynamic'}|${stl.rate ?? 1}|${getProject().concept.mood}|${sc[i].vocalDirection ?? ''}_${text}`; let b = ttsCache.get(key);
        if (b) hits++;
        else { try { b = await retryTts(async () => ttsBuf(text, eng as 'gemini' | 'eleven' | 'openai' | BridgeEngine, i)); } catch (e: any) { if (e instanceof ApiError) throw e; throw new ApiError('tts', `${name}: ${e?.message ?? e}`, undefined, name); } ttsCache.set(key, b); }
        clips[i] = b; durs[i] = sceneDur(b, i); done++; tick();
      };
      await runPool(sc.map((_, i) => () => one(i)), eng === 'gemini' ? 8 : eng === 'ttsopen' ? 2 : isBridgeEngine(eng) ? 1 : 3);
    }
    };
    try { await runGen(); } catch (e: any) { // un motor abierto que cae a mitad de camino: se reintenta todo con el respaldo (nunca se queda a medias)
      if (!isBridgeEngine(eng) || e?.kind === 'other') throw e; const bad = eng, fb = fbFor(); app.toast(`⚠️ ${ENGINE_LABEL[bad]} falló a mitad de render. Se usa ${ENGN[fb]}.`); logAdd('warn', 'montage', `${ENGINE_LABEL[bad]} falló (${e?.message}). Respaldo: ${ENGN[fb]}`, ENGINE_LABEL[bad]);
      eng = fb; if (eng === 'native' && (await nativeTtsProblem(lg))) eng = 'none'; name = ENGN[eng]; setVoiceNote(`${ENGINE_LABEL[bad]} falló (${String(e?.message ?? e).slice(0, 120)}). Se usó ${name}.`); setPh('audio', { engine: name, detail: 'reintentando con el respaldo…' }); clips.fill(null); durs.fill(0); await runGen();
    }
    { const tot0 = durs.reduce((a, b) => a + b, 0), minTot = Math.max(12, sc.length * 2.4); if (tot0 < minTot && clips.some(Boolean)) { const k = minTot / tot0; logAdd('warn', 'montage', `Duración total ${tot0.toFixed(1)}s < mínimo ${minTot.toFixed(1)}s: se amplía`); for (let i = 0; i < durs.length; i++) durs[i] *= k; } }
    const total = durs.reduce((a, b) => a + b, 0); durs.forEach((d, i) => logAdd('info', 'montage', `Escena ${i + 1}: ${(clips[i]?.duration ?? d).toFixed(1)}s`)); logAdd('info', 'montage', `Total: ${total.toFixed(1)}s`); const mname = getProject().style.musicName; setPh('audio', { detail: mname ? 'preparando música…' : 'sin música' });
    let music: AudioBuffer | null = null;
    if (mname) { try { music = await musicBuffer(); } catch (e: any) { logAdd('warn', 'montage', 'No se pudo decodificar la música: ' + e?.message); } if (!music) { app.toast('⚠ No se pudo usar el archivo de música: el vídeo llevará solo la voz'); setMusicName(''); } }
    pipe.current.music = music; pipe.current.clips = clips; pipe.current.durs = durs; pipe.current.audioEng = eng;
    const hasV = clips.some(Boolean);
    setPh('audio', { state: 'ok', engine: name, detail: `${total.toFixed(0)} s · ${hasV ? 'con voz' : 'SIN VOZ'} · ${music ? mname : 'sin música'}${music && duck && hasV ? ' · auto-ducking' : ''}` }); logAdd(hasV ? 'ok' : 'warn', 'montage', `Audio listo: ${total.toFixed(1)} s, ${clips.filter(Boolean).length} locuciones${music ? ', música «' + mname + '»' : ', sin música'}${music && duck && hasV ? ', auto-ducking activo' : ''}`);
  };

  // ---------- Fase 4: composición y render
  const userClips = useRef<Map<string, { blob: Blob; name: string; kind: 'video' | 'image'; dur: number }>>(new Map());
  useEffect(() => { const h = (e: Event) => { const it: any = (e as CustomEvent).detail; if (!it?.blob) return; const id = Math.random().toString(36).slice(2); userClips.current.set(id, { blob: it.blob, name: it.name, kind: it.kind === 'image' ? 'image' : 'video', dur: it.duration || 4 }); setScenes((x) => [...x, { id, text: '', title: String(it.name).slice(0, 40), sub: 'Clip propio', cat: 'text' as CatId, vocalDirection: '' }]); app.setTab('montage'); setUi(1); app.toast('Clip añadido como nueva escena de Montage (añade texto de locución si quieres voz)'); }; window.addEventListener('avs:use-in-montage', h); return () => window.removeEventListener('avs:use-in-montage', h); }); // eslint-disable-line
  const stopThemePrev = useRef<(() => void) | null>(null);
  const themeNow = (): MusicTheme | null => { const t = getProject().style.musicTheme; if (t === 'none') return null; if (t && t !== 'auto' && getProject().concept.focus !== 'frutinovela') return t; return getProject().concept.focus === 'frutinovela' ? 'telenovela_drama' : themeForMood(getProject().concept.mood); };
  const renderPhase = async (): Promise<VideoItem> => {
    if (!canRecord()) throw new ApiError('record', recordError()); await ensureExplainerFonts(); // tipografías cargadas antes del primer fotograma
    const sc = S.current.scenes; if (!pipe.current.durs || !pipe.current.clips) throw new Error('Falta el audio: reintenta el paso 3');
    if (!cvRef.current) { app.setTab('montage'); for (let i = 0; i < 30 && !cvRef.current; i++) await new Promise((r) => setTimeout(r, 100)); }
    const cv = cvRef.current; if (!cv) throw new Error('Abre la pestaña Montage para renderizar'); const g = cv.getContext('2d')!;
    const { durs, clips, music } = pipe.current; const total = durs.reduce((a, b) => a + b, 0); const starts: number[] = []; durs.reduce((a, d, i) => (starts[i] = a, a + d), 0);
    setPh('render', { state: 'run', err: undefined, engine: 'Canvas + MediaRecorder', detail: 'cargando clips…' }); rendering.current = true; stopFlag.current = { cancelled: false }; app.play(null); app.setBusy('montage', true); setProg(0.5);
    const vis: (Visual | null)[] = []; const timers: number[] = []; let mix: ReturnType<typeof buildMix> | null = null;
    try {
      { // 🧊 Blender 3D: duraciones ya decodificadas con decodeAudioData → trabajo en el servidor GPU → clips .mp4
        const eng0 = getSettings().blenderEngine, idx = sc.map((_, k) => k).filter((k) => sty(k) === 'blender_3d' && !userClips.current.has(sc[k].id));
        if (idx.length) {
          const job = buildJob(getProject(), sc, durs, idx, eng0), sigs = new Map(job.scenes.map((x) => [x.index, jobSig(x, eng0)])); const todo = job.scenes.filter((x) => pipe.current.blobs[sc[x.index].id]?.engine !== 'Blender 3D|' + sigs.get(x.index));
          if (todo.length) {
            setPh('render', { engine: 'Blender 3D (' + eng0 + ' · GPU cloud)', detail: 'enviando storyboard…' }); logAdd('info', 'render', `Blender 3D: ${todo.length} escenas con duraciones de audio ${todo.map((x) => x.durationSeconds.toFixed(2) + ' s').join(', ')}`, 'Blender');
            const got = await renderOnBlender({ ...job, scenes: todo }, { onProgress: (p, m) => { setProg(0.5 + p * 0.0008); setPh('render', { detail: m }); }, cancelled: () => stopFlag.current.cancelled });
            for (const x of todo) { const id = sc[x.index].id; pipe.current.blobs[id] = { blob: got[x.index], engine: 'Blender 3D|' + sigs.get(x.index), kind: 'video', via: 'local' }; }
          } else logAdd('info', 'render', 'Blender 3D: clips ya renderizados (reutilizados)', 'Blender');
          setPh('render', { engine: 'Canvas + MediaRecorder', detail: 'componiendo audio, subtítulos y música…' });
        }
      }
      for (const s of sc) { const uc = userClips.current.get(s.id); const b = uc ? { blob: uc.blob, engine: 'Clip propio', kind: uc.kind } : pipe.current.blobs[s.id]; vis.push(b ? await loadVisual(b.blob, b.engine, b.kind) : null); }
      const vc: VoiceClip[] = clips.map((b, i) => (b ? { buffer: b, at: starts[i] + 0.25 } : null)).filter(Boolean) as VoiceClip[];
      const theme = music ? null : themeNow(); let blob: Blob, mimeOut = 'video/mp4', outSecs = total;
      const useDet = !alt.current.render && (await canEncodeMp4(cv.width, cv.height));
      if (useDet) {
        setPh('render', { engine: 'WebCodecs H.264 + AAC (MP4 determinista)', detail: 'codificando…' }); logAdd('info', 'render', 'Exportador determinista: 30 fps, avc1.42001f + mp4a.40.2');
        const hasVid = vis.some((v) => v?.kind === 'video');
        const r = await exportDeterministicMp4({ canvas: cv, width: cv.width, height: cv.height, total, voices: vc, mix: { total, vol: musicVol, theme, musicFile: music, sceneStarts: starts, duck, sfx: sfxPlan(sc, starts, clips.map((b) => b?.duration)) },
          drawFrame: async (t) => { if (hasVid) { let acc = 0, i = 0; while (i < sc.length - 1 && t >= acc + durs[i]) { acc += durs[i]; i++; } const v = vis[i]; if (v?.kind === 'video') { const el = v.el as HTMLVideoElement; const tt = (t - acc) % Math.max(0.1, el.duration || 1); await new Promise<void>((res) => { const to = setTimeout(res, 250); el.onseeked = () => { clearTimeout(to); res(); }; try { el.currentTime = tt; } catch { res(); } }); } } compose(g, Math.min(t, total - 0.001), durs, vis); },
          onProgress: (p, m) => { setProg(0.5 + p * 0.48); setPh('render', { detail: m }); }, log: (m) => logAdd('info', 'render', m) });
        blob = r.blob; outSecs = r.seconds; mimeOut = 'video/mp4'; lastRecording.mime = 'video/mp4;codecs=avc1.42001f,mp4a.40.2'; lastRecording.audio = 'mix'; lastRecording.w = cv.width; lastRecording.h = cv.height;
      } else {
        logAdd('warn', 'render', 'WebCodecs H.264/AAC no disponible: se usa MediaRecorder (se guarda con la extensión real del formato grabado)');
        mix = buildMix(music, vc, { duck, duckLevel, musicVol, total, theme, sfx: sfxPlan(sc, starts, clips.map((b) => b?.duration)) }); await mix.ctx.resume();
        const nAudio = mix.stream.getAudioTracks().length; logAdd(nAudio ? 'ok' : 'error', 'render', `Pista de audio mezclada: ${nAudio} (voz ${vc.length} + música ${music ? 'archivo' : theme ?? 'no'})`);
        lastIdx.current = -1; setPh('render', { engine: 'Canvas + MediaRecorder (respaldo)', detail: 'grabando…' });
        const rec = startRecording(cv, 30, mix.stream, getProject().generate.lowBitrate ? 3_000_000 : 6_000_000, alt.current.render); mix.start(); const c0 = mix.ctx.currentTime;
        // reloj verdadero del AudioContext (no performance.now): el vídeo no se desfasa del audio
        await new Promise<void>((res) => { const loop = () => { const t = mix!.ctx.currentTime - c0 - 0.1; if (stopFlag.current.cancelled || t >= total + 0.3) { res(); return; } if (t >= 0) { compose(g, Math.min(t, total - 0.001), durs, vis); setProg(0.5 + Math.min(1, t / total) * 0.48); setPh('render', { detail: `${Math.round(Math.min(1, t / total) * 100)} %` }); } requestAnimationFrame(loop); }; requestAnimationFrame(loop); });
        setPh('render', { detail: 'terminando audio…' }); await mix.ended(4000); await new Promise((r) => setTimeout(r, 400));
        blob = await rec.stop(); mix.stop(); mix = null; mimeOut = rec.mime.split(';')[0] || 'video/webm';
      }
      timers.forEach(clearTimeout);
      if (stopFlag.current.cancelled) throw new Error('Render cancelado');
      const it = await app.addVideo({ blob, name: `Montage · ${S.current.idea.slice(0, 30) || 'vídeo'}`, source: 'montage', duration: outSecs });
      setPhase('generate', { videoId: it.id, engine: [...new Set(Object.values(pipe.current.blobs).map((b) => b.engine.split(' ')[0] + ' ' + (b.engine.split(' ')[1] ?? '')))].join(' + ') || 'Local (gráficos Canvas)', seconds: total }, false); markDone('generate'); setPhase('export', { saved: false, fileName: getProject().export.fileName || (getProject().concept.title || getProject().concept.idea).replace(/[^\p{L}\p{N} ]+/gu, '').trim().replace(/\s+/g, '_').slice(0, 40) }, false); setProg(1); setPh('render', { state: 'ok', detail: `${outSecs.toFixed(1)}s · ${(blob.size / 1048576).toFixed(1)} MB · ${mimeOut}` }); logAdd('ok', 'render', `Render completo: ${(blob.size / 1048576).toFixed(2)} MB (${mimeOut})`); return it;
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

  const previewVoice = async (sample?: string, toneOver?: VoiceTone) => {
    const t = sample ?? 'Hola, así sonará la voz de tu vídeo.'; const e = effEngine;
    if (e === 'none') return app.toast('No hay voz disponible: el vídeo saldrá sin locución');
    setPreviewing(sample ? 'tono' : 'voz');
    try {
      let b: AudioBuffer;
      if (e === 'native') { const prob = await nativeTtsProblem(lang); if (prob) throw new Error(prob); const pf = toneProfile(toneOver ?? toneFor(-1), getProject().concept.mood); b = await nativeSpeak(t, lang, rate * pf.speed, pitch * pf.pitch, nativeVoice); }
      else { if (isBridgeEngine(e) && engineProblem(e)) throw new Error(engineProblem(e)); b = await ttsBuf(t, e, -1, toneOver); }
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

  /** ETAPA 2 · Generar vídeo: solo con un storyboard ya analizado y revisado. */
  const renderFinal = async (): Promise<string> => {
    if (!S.current.scenes.length) { app.toast('Primero pulsa «Analizar idea» y revisa las escenas'); throw new Error('Falta analizar la idea'); }
    const it = await runFrom('media'); if (!it) throw new Error('Hay un proceso en curso o un paso falló: revisa el monitor');
    return `Vídeo final "${it.name}" listo para revisar (${(it.duration ?? 0).toFixed(0)} s, ${pipe.current.audioEng})`;
  };
  /** Para el asistente de chat: solo ejecuta la ETAPA 1 (analizar). El usuario revisa y pulsa «Generar vídeo». */
  const autopilot = async (text = idea): Promise<string> => {
    const base = text || S.current.idea; if (!base.trim()) { app.toast('Escribe o dicta tu idea primero'); throw new Error('Falta la idea'); }
    app.setTab('montage'); resetPipe(); setIdea(base); S.current.idea = base; setUi(1); const r = await genScript(base);
    return `${r} listo para revisar. Abre Montage, ajusta las escenas y pulsa «Generar vídeo» (no se renderiza ni se guarda nada automáticamente).`;
  };
  const aRef = useRef(autopilot); aRef.current = autopilot;
  useEffect(() => { registerAgent('montage', { autopilot: (a) => aRef.current(a?.idea) }); }, []);

  const [clipTick, setClipTick] = useState(0); const hy = useHybrid(); const [showPlayer, setShowPlayer] = useState(false); const [hyBusy, setHyBusy] = useState('');
  const mediaOf = (i: number) => { const sc = S.current.scenes[i]; if (!sc) return null; const uc = userClips.current.get(sc.id); if (uc) return { blob: uc.blob, kind: uc.kind, engine: 'Clip propio' }; const b = pipe.current.blobs[sc.id]; return b ? { blob: b.blob, kind: b.kind, engine: b.engine } : null; };
  const hyDurs = () => S.current.scenes.map((x, k) => pipe.current.clips?.[k] ? pipe.current.clips[k]!.duration + 0.35 : userClips.current.get(x.id)?.dur && !sanitizeNarration(x.text) ? userClips.current.get(x.id)!.dur : estDur(x, S.current.rate));
  const findReal = async () => { setHyBusy('media'); try { await mediaPhase(); setClipTick((x) => x + 1); const n = S.current.scenes.filter((x, k) => x.visualType === 'real_media' && !mediaOf(k)).length; app.toast(n ? `🔎 ${n} escena(s) real(es) sin medio: adjunta tu foto/clip o configura Pexels/Pixabay en Ajustes` : '🔎 Fotos/clips reales listos'); } catch (e: any) { app.toast('❌ ' + String(e?.message ?? e).slice(0, 100)); } finally { setHyBusy(''); } };
  const exportHybrid = async () => { setHyBusy('zip'); try { const r = await buildHybridBundle(getProject(), S.current.scenes, hyDurs(), hybridSettings().preset, (i) => { const m = mediaOf(i); return m ? { blob: m.blob, kind: m.kind } : null; }, pipe.current.clips); const res = await shareFiles([{ blob: r.blob, name: r.name }], 'Bundle del reel'); app.toast(res === 'fail' ? '❌ No se pudo exportar el bundle' : `📦 Bundle ${res === 'saved' ? 'descargado' : 'listo'}: timeline.json + assets${r.missing ? ` · faltan ${r.missing} medios reales` : ''}`); } catch (e: any) { app.toast('❌ ' + String(e?.message ?? e).slice(0, 100)); } finally { setHyBusy(''); } };
  const attachClip = async (i: number, f: File) => {
    const sc = S.current.scenes[i]; if (!sc) return; const isImg = /^image\//.test(f.type) || /\.(jpe?g|png|webp)$/i.test(f.name); const isVid = /^video\//.test(f.type) || /\.(mp4|mov|webm|m4v)$/i.test(f.name);
    if (!isImg && !isVid) { app.toast('Formato no soportado: usa .mp4, .jpg o .png'); return; }
    try {
      const blob = f.slice(0, f.size, f.type || (isImg ? 'image/png' : 'video/mp4')); const v = await loadVisual(blob, 'Clip propio', isImg ? 'image' : 'video'); const dur = v.kind === 'video' ? ((v.el as HTMLVideoElement).duration || 4) : 0; const kind = v.kind === 'video' ? 'video' as const : 'image' as const; v.dispose();
      userClips.current.set(sc.id, { blob, name: f.name, kind, dur }); delete pipe.current.blobs[sc.id]; patch(i, { clip: { name: f.name, kind, dur } }); setClipTick((x) => x + 1);
      app.toast(kind === 'video' ? `🎬 Clip adjuntado a la escena ${i + 1}: se recorta/repite al ritmo de la locución` : `🖼️ Imagen adjuntada a la escena ${i + 1}: Ken Burns + subtítulos`);
    } catch (e: any) { app.toast(`No se pudo leer el clip: ${String(e?.message ?? e).slice(0, 100)}`); }
  };
  const removeClip = (i: number) => { const sc = S.current.scenes[i]; if (!sc) return; userClips.current.delete(sc.id); patch(i, { clip: undefined }); setClipTick((x) => x + 1); };
  const copyGeminiPrompts = async () => { const sc = S.current.scenes; if (!sc.length) { app.toast('No hay escenas'); return; } const ok = await copyText(geminiPromptPack(getProject(), sc, sc.map((x) => estDur(x, S.current.rate)))); app.toast(ok ? `📋 ${sc.length} prompts 9:16 copiados: pégalos en Gemini Pro o Flow` : 'No se pudo copiar al portapapeles'); };
  const patch = (i: number, p: Partial<MScene>) => setScenes((s) => s.map((x, k) => (k === i ? { ...x, ...p } : x)));
  const total = scenes.reduce((a, s) => a + estDur(s, rate), 0);
  const modeSel = st.footage === 'local' ? 'local' : st.footage === 'pixabay' ? 'pix' : 'other';
  const pixOk = st.mode === 'cloud' && !!st.pixabayKey;
  const stepBtn = (i: number, label: string) => (
    <button key={i} onClick={() => setUi(i)} className={`flex-1 min-h-[52px] rounded-2xl px-2 text-[12px] font-bold border-2 flex items-center gap-2 justify-center ${ui === i ? 'border-brand bg-brand/15 text-white' : 'border-transparent bg-ink-700 text-zinc-400'}`} aria-current={ui === i}>
      <span className={`w-6 h-6 rounded-full grid place-items-center text-xs ${ui > i ? 'bg-emerald-500 text-black' : ui === i ? 'bg-brand text-white' : 'bg-ink-600'}`}>{ui > i ? <Check size={14} /> : i + 1}</span>{label}
    </button>
  );
  const Note = ({ children, tone = 'amber' }: { children: React.ReactNode; tone?: 'amber' | 'sky' }) => <div className={`flex gap-2 text-xs rounded-2xl p-3 border ${tone === 'amber' ? 'text-amber-200 bg-amber-500/10 border-amber-500/30' : 'text-sky-200 bg-sky-500/10 border-sky-500/30'}`}><Info size={15} className="shrink-0 mt-0.5" /><span>{children}</span></div>;

  // ---------- Dictado por voz (SpeechRecognizer nativo)
  const [listening, setListening] = useState(false); const stopDict = useRef<null | (() => void)>(null); const dictBase = useRef('');
  const toggleDict = async () => {
    if (listening) { stopDict.current?.(); return; }
    dictBase.current = idea.trim() ? idea.trimEnd() + ' ' : '';
    try {
      stopDict.current = await startDictation(lang, { onPartial: (t) => setIdea(dictBase.current + t), onFinal: (t) => { if (t) { dictBase.current = dictBase.current + t + ' '; setIdea(dictBase.current.trimEnd()); } }, onError: (m) => { app.toast('🎤 ' + m); logAdd('warn', 'dictado', m); setListening(false); }, onState: setListening });
    } catch (e: any) { app.toast('🎤 ' + String(e?.message ?? e).slice(0, 160)); logAdd('error', 'dictado', String(e?.message ?? e)); setListening(false); }
  };
  useEffect(() => () => { stopDict.current?.(); }, []);
  const aiErrCard = aiErr && (<div role="alert" className="rounded-2xl p-3 border border-red-500/40 bg-red-500/10 space-y-2"><div className="text-sm font-bold text-red-300">❌ {aiErr.title}</div><div className="text-xs text-red-200 break-words">{aiErr.detail}</div><div className="grid grid-cols-2 gap-2"><Btn variant="soft" className="!min-h-[46px] text-xs" onClick={() => genScript(aiErr.text).then(() => setUi(1)).catch(() => {})} disabled={!!busy}><RefreshCw size={15} /> Reintentar</Btn><Btn variant="ghost" className="!min-h-[46px] text-xs" onClick={() => { alt.current.script = true; genScript(aiErr.text).then(() => setUi(1)).catch(() => {}).finally(() => { alt.current.script = false; }); }} disabled={!!busy}>Usar generador offline</Btn></div></div>);
  const analyzed = !!scenes.length; const ideaChanged = analyzed && P.concept.analyzed && P.concept.analyzed.trim() !== idea.trim();

  return (
    <div className="p-4 space-y-4 pb-28">
      <LiveCanvas active={active} width={w} height={h} setRef={setCv} />
      <div className="flex gap-2">{stepBtn(0, 'Idea')}{stepBtn(1, 'Escenas')}{stepBtn(2, 'Generar')}</div>

      {pick && (<div role="dialog" aria-label="Elegir opción ganadora" className="fixed inset-0 z-[80] bg-black/70 grid place-items-end sm:place-items-center p-3"><div className="w-full max-w-md rounded-3xl bg-ink-800 p-4 space-y-3 border border-white/10">
        <h3 className="text-base font-extrabold">¿Qué opción ganó la votación?</h3><p className="text-xs text-zinc-400">La Parte {(P.concept.part || 1) + 1} empezará directamente desde ese desenlace, con los mismos personajes, voz y música (o continúa sin elegir).</p>
        {(P.concept.options ?? []).map((o, i) => o.trim() ? <Btn key={i} variant="soft" className="w-full !min-h-[48px] text-sm text-left" onClick={() => { setPick(false); continueStory(o.trim()); }}>Opción {'ABC'[i]} · {o}</Btn> : null)}
        <input value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="O escribe otra opción / giro propio" maxLength={120} className="w-full h-11 px-3 rounded-xl bg-ink-700 border border-white/10 outline-none focus:border-brand text-sm" />
        <div className="grid grid-cols-2 gap-2"><Btn variant="ghost" onClick={() => { setPick(false); continueStory(); }}>Continuar sin elegir</Btn><Btn variant="hot" disabled={!custom.trim()} onClick={() => { setPick(false); continueStory(custom.trim()); }}>Usar mi opción</Btn></div></div></div>)}
      {ui === 0 && (
        <div className="space-y-4">
          <h2 className="text-lg font-extrabold">1 · Escribe o dicta tu idea <span className="text-zinc-400 font-semibold">(o elige un ejemplo)</span></h2>
          <div className="relative">
            <textarea value={idea} onChange={(e) => setIdea(e.target.value)} rows={4} placeholder="Ej: Por qué el cielo es azul · La historia del café · Cómo funciona un motor eléctrico" className={`w-full bg-ink-700 rounded-2xl p-3 pr-16 outline-none border resize-none text-base ${listening ? 'border-red-500 ring-2 ring-red-500/40' : 'border-white/10 focus:border-brand'}`} aria-label="Tu idea" />
            <button onClick={toggleDict} className={`absolute right-2 top-2 w-12 h-12 rounded-full grid place-items-center ${listening ? 'bg-red-500 text-white' : 'bg-brand/80 text-white'}`} aria-label={listening ? 'Parar dictado' : 'Dictar idea por voz'} aria-pressed={listening}>
              {listening && <span className="absolute inset-0 rounded-full bg-red-500/60 animate-ping" />}<Mic size={22} className="relative" />
            </button>
          </div>
          {listening && <div className="flex items-center gap-2 text-sm font-bold text-red-300" role="status" aria-live="polite"><span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse" /> Escuchando… habla ahora <span className="ml-auto text-[11px] font-normal text-zinc-400">toca el micro para parar</span></div>}
          {!dictationSupported() && <p className="text-[11px] text-zinc-500">El dictado por voz funciona en la app de Android.</p>}
          <div><Label>Enfoque creativo <span className="text-zinc-500 normal-case font-normal">(opcional)</span></Label>
            <div className="flex gap-2 overflow-x-auto pb-1" role="radiogroup" aria-label="Enfoque creativo">{(Object.keys(FOCUS_LABEL) as Focus[]).map((f) => <Pill key={f} on={(P.concept.focus ?? 'auto') === f} onClick={() => { setPhase('concept', { focus: f }); if (f === 'frutinovela') setPhase('style', { visualMode: 'frutinovela', fotonovela: false }, false); else if (modeNow() === 'frutinovela') setPhase('style', { visualMode: 'mixto' }, false); }}>{FOCUS_LABEL[f]}</Pill>)}</div>
            {fruitBadge}
            <p className="text-[11px] text-zinc-500 mt-1">{FOCUS_HINT[P.concept.focus ?? 'auto']}. Es solo una guía: puedes escribir cualquier cosa.</p></div>
          <div><Label>Formato / Extensión</Label><div className="grid grid-cols-1 gap-2" role="radiogroup" aria-label="Formato / Extensión"><Pill on={P.concept.scope !== 'chapters'} onClick={() => setPhase('concept', { scope: 'full', part: 1 })}>📖 Completo (en un solo vídeo)</Pill><Pill on={P.concept.scope === 'chapters'} onClick={() => setPhase('concept', { scope: 'chapters', part: 1 })}>🎬 Por capítulos (Parte 1, 2, 3...)</Pill></div>
            <p className="text-[11px] text-zinc-500 mt-1">{P.concept.scope === 'chapters' ? 'Serie por capítulos (Parte 1, 2, 3…): cada vídeo cierra con un gancho natural y puedes continuar con «Continuar Parte 2».' : 'Principio, desarrollo y final cerrados en este vídeo, sin «continuará». Puede usar hasta 8 escenas.'}</p></div>
          {optionsPanel}
          <Btn variant="soft" className="w-full min-h-[52px]" onClick={() => app.setSamplesOpen(true)}><Sparkles size={18} /> Elegir un ejemplo</Btn>
          {noAI ? <Note><b>Sin clave de IA:</b> «Analizar idea» usará el generador offline de curiosidades (videojuegos, cine, ciencia, espacio, psicología, historia). Para un guion redactado por IA con datos reales de tu tema, pega tu clave de Gemini u OpenAI en Ajustes (⚙) y pulsa «Probar conexión IA».</Note> : <Note tone="sky"><b>IA activa:</b> «Analizar idea» llamará a {llmProviderNow() === 'gemini' ? `Gemini (${st.geminiModel})` : `OpenAI (${st.openaiModel})`}{st.mode !== 'cloud' ? ' aunque estés en modo Local' : ''}.</Note>}
          {aiErrCard}
          {aiBusyMsg}
          <Btn variant="hot" className="w-full min-h-[58px] text-base" onClick={() => genScript().then(() => setUi(1)).catch((e) => app.toast('❌ ' + String(e.message).slice(0, 80)))} disabled={!!busy || prog !== null || !idea.trim() || listening}>{busy === 'analizando' ? <Loader2 className="animate-spin" size={19} /> : <Wand2 size={19} />} {busy === 'analizando' ? 'Analizando…' : 'Analizar idea'}</Btn>
          <p className="text-[11px] text-zinc-500 text-center">Analizar solo propone un storyboard para que lo revises. No se genera ni se guarda ningún vídeo todavía.</p>
          {analyzed && <Btn variant="ghost" className="w-full" onClick={() => setUi(1)}>Ya tengo escenas · ir a revisarlas</Btn>}
        </div>
      )}

      {ui === 1 && (
        <div className="space-y-4">
          <h2 className="text-lg font-extrabold">2 · Revisa y ajusta las escenas</h2>
          {!analyzed ? (
            <Card className="space-y-3 text-center"><p className="text-sm text-zinc-400">Todavía no hay storyboard. Escribe tu idea y pulsa «Analizar idea».</p><Btn variant="primary" className="w-full" onClick={() => setUi(0)}><ArrowLeft size={16} /> Volver a la idea</Btn></Card>
          ) : (<>
            <Card className="space-y-3">
              <div className="text-xs text-zinc-500">Idea analizada</div><div className="text-sm text-zinc-200 line-clamp-2">{P.concept.analyzed || idea}</div>
              <Btn variant="ghost" className="w-full" onClick={copyGeminiPrompts} data-testid="copy-gemini-prompts">📋 Copiar prompts 9:16 para Gemini Pro</Btn>
              <div className="grid grid-cols-2 gap-2">
                <div><Label>Categoría detectada</Label><select value={P.concept.category || 'general'} onChange={(e) => setPhase('concept', { category: e.target.value })} className="w-full h-12 px-3 rounded-2xl bg-ink-700 border border-white/10 outline-none text-sm">{CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select></div>
                <div><Label>Tono</Label><input value={P.concept.tone} onChange={(e) => setPhase('concept', { tone: e.target.value })} className="w-full h-12 px-3 rounded-2xl bg-ink-700 border border-white/10 outline-none text-sm" /></div>
              </div>
              <div className="text-xs text-zinc-400">{scenes.length} escenas · duración estimada ~{total.toFixed(0)} s</div>
              {aiErrCard}
              {aiBusyMsg}
              {optionsPanel}
              {P.concept.scope === 'chapters' && <Btn variant="hot" className="w-full !min-h-[52px]" onClick={() => askNext()} disabled={!!busy || prog !== null}>{busy === 'analizando' ? <Loader2 className="animate-spin" size={17} /> : <Plus size={17} />} ➕ Continuar Parte {(P.concept.part || 1) + 1} (Siguiente capítulo)</Btn>}
              {ideaChanged && <Note>Has cambiado la idea desde el análisis. Pulsa «Volver a analizar» para actualizar el storyboard (o ignora este aviso para mantenerlo).</Note>}
              <div className="grid grid-cols-2 gap-2"><Btn variant="soft" className="!min-h-[48px] text-xs" onClick={() => genScript().catch((e) => app.toast('❌ ' + String(e.message).slice(0, 80)))} disabled={!!busy}>{busy === 'analizando' ? <Loader2 className="animate-spin" size={16} /> : <RefreshCw size={15} />} Volver a analizar</Btn><Btn variant="ghost" className="!min-h-[48px] text-xs" onClick={() => { const a = analyzeLocal(idea, P.concept.category || 'general'); setScenes(a.scenes); S.current.scenes = a.scenes; setPhase('concept', { tone: a.tone, analyzed: idea }, false); app.toast('Estructura de «' + a.label + '» aplicada'); }} disabled={!!busy}>Usar estructura de esta categoría</Btn></div>
            </Card>
            {modeNow() !== 'hybrid_story' ? (
              <Btn variant="soft" className="w-full !min-h-[48px] text-sm" onClick={() => chooseMode('hybrid_story')} data-testid="to-hybrid">📖 Convertir a Historia Híbrida (imágenes reales + monigotes)</Btn>
            ) : (
              <div data-testid="hybrid-panel"><Card className="space-y-3">
                <div className="text-sm font-extrabold">📖 Historia Híbrida · Monigote Studio</div>
                <div><Label>Style Bible (todo el reel, 1 toque)</Label><div className="flex flex-wrap gap-2">{DOODLE_PRESETS.map((p) => <button key={p.id} onClick={() => setHybrid({ preset: p.id })} aria-pressed={hy.preset === p.id} data-testid={`preset-${p.id}`} title={p.hint} className={`min-h-[44px] rounded-xl border px-3 text-xs font-bold ${hy.preset === p.id ? 'border-brand bg-brand/20 text-white' : 'border-white/15 bg-ink-700 text-zinc-300'}`}>{p.label}</button>)}</div></div>
                <div><Label>Ilustraciones</Label><div className="grid grid-cols-2 gap-2">{([['local', '✏️ Monigote local (gratis, sin red)'], ['nano', '🍌 Nano Banana (IA, tu clave Gemini)']] as const).map(([id, l]) => <button key={id} onClick={() => setHybrid({ engine: id })} aria-pressed={hy.engine === id} className={`min-h-[44px] rounded-xl border px-2 text-xs font-bold ${hy.engine === id ? 'border-brand bg-brand/20' : 'border-white/15 bg-ink-700 text-zinc-300'}`}>{l}</button>)}</div>
                  <p className="mt-1 text-[11px] text-zinc-500">Con Nano Banana el prompt de cada escena incluye la Style Bible completa para mantener el mismo personaje, trazo y paleta.</p></div>
                <div className="grid grid-cols-3 gap-2">
                  <Btn variant="soft" className="!min-h-[48px] text-xs" onClick={() => setShowPlayer((v) => !v)} data-testid="toggle-player">{showPlayer ? '✖ Cerrar vista' : '▶ Vista previa 9:16'}</Btn>
                  <Btn variant="soft" className="!min-h-[48px] text-xs" onClick={findReal} disabled={!!hyBusy}>{hyBusy === 'media' ? <Loader2 className="animate-spin" size={14} /> : '🔎'} Buscar medios reales</Btn>
                  <Btn variant="soft" className="!min-h-[48px] text-xs" onClick={exportHybrid} disabled={!!hyBusy} data-testid="export-bundle">{hyBusy === 'zip' ? <Loader2 className="animate-spin" size={14} /> : '📦'} Exportar bundle</Btn>
                </div>
                {showPlayer && <StoryboardPlayer scenes={scenes} durs={hyDurs()} preset={hy.preset} media={mediaOf} clips={pipe.current.clips} captions={S.current.captions} />}
              </Card></div>
            )}
            <div className="space-y-2">
              <HeaderExport scenes={scenes} />
              {scenes.map((sc, i) => (
                <Card key={sc.id} className="!p-3 space-y-2">
                  <div className="flex items-center gap-2"><span className="w-7 h-7 rounded-full bg-brand/25 text-brand-soft text-xs font-bold grid place-items-center">{i + 1}</span><span className="flex-1 text-xs text-zinc-400">~{estDur(sc, rate).toFixed(1)} s</span>
                    <label className="relative"><span className="sr-only">Estilo visual de la escena</span><select value={styleOf(sc, modeNow())} onChange={(e) => { const v = e.target.value as VisualStyle; patch(i, { visualStyle: v }); if (v === 'stock_realistic' && getSettings().footage === 'local') { setSettings({ footage: 'pixabay' }); app.toast('🎬 Stock necesita clave de Pexels/Pixabay en Ajustes'); } }} disabled={P.concept.focus === 'frutinovela'} aria-label={`Estilo visual de la escena ${i + 1}`} className="appearance-none h-9 pl-3 pr-3 rounded-full bg-brand/20 text-brand-soft text-[11px] font-bold border border-brand/40 outline-none">{VISUAL_STYLES.map((v) => <option key={v} value={v}>{STYLE_BADGE[v]}</option>)}</select></label>
                    <label className="relative"><span className="sr-only">Tono de voz de la escena</span><select value={sc.voiceTone ?? 'auto'} onChange={(e) => patch(i, { voiceTone: e.target.value as VoiceTone })} aria-label={`Tono de voz de la escena ${i + 1}`} className="appearance-none h-9 pl-3 pr-3 rounded-full bg-white/10 text-zinc-200 text-[11px] font-bold border border-white/15 outline-none max-w-[110px]">{TONE_LIST.map((t) => <option key={t.id} value={t.id}>{TONE_SHORT[t.id]}</option>)}</select></label>
                    <button onClick={() => { setScenes((x) => x.filter((_, k) => k !== i)); app.toast('Escena eliminada'); }} className="w-11 h-11 grid place-items-center text-red-400" aria-label="Eliminar escena"><Trash2 size={17} /></button></div>
                  <div><div className="text-[10px] font-bold tracking-wider text-zinc-500 uppercase mb-1">Locución</div><textarea value={sc.text} onChange={(e) => patch(i, { text: e.target.value })} rows={3} className="w-full bg-ink-700 rounded-xl p-2.5 text-[15px] outline-none border border-white/10 focus:border-brand resize-none" aria-label="Texto de la locución" /></div>
                  <div className="flex items-center gap-2 flex-wrap" data-clip-tick={clipTick}>
                    <label className="h-10 px-3 rounded-xl bg-white/10 border border-white/15 text-xs font-bold text-zinc-100 inline-flex items-center gap-1.5 cursor-pointer active:scale-95">🎬 Adjuntar clip/imagen (.mp4 / .jpg / .png)<input type="file" data-testid={`attach-${i}`} accept="video/mp4,video/*,image/jpeg,image/png,image/webp,image/*,.mp4,.mov,.webm,.jpg,.jpeg,.png,.webp" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void attachClip(i, f); }} /></label>
                    {sc.clip && (() => { const has = userClips.current.has(sc.id); return <span className={`text-[11px] rounded-full px-2.5 py-1 border ${has ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300' : 'bg-amber-500/15 border-amber-500/40 text-amber-300'}`}>{has ? `${sc.clip.kind === 'video' ? '🎞️' : '🖼️'} ${sc.clip.name.slice(0, 26)}${sc.clip.kind === 'video' ? ` · ${sc.clip.dur.toFixed(1)} s → se ajusta a la voz` : ''}` : `⚠️ ${sc.clip.name.slice(0, 22)}: vuelve a adjuntarlo`}</span>; })()}
                    {sc.clip && <button onClick={() => removeClip(i)} className="w-9 h-9 grid place-items-center text-red-400" aria-label="Quitar clip adjunto">✕</button>}
                  </div>
                  {styleOf(sc, modeNow()) === 'hybrid_story' && (
                    <div className="space-y-2 rounded-xl bg-white/5 p-2" data-testid={`hybrid-scene-${i}`}>
                      <div className="grid grid-cols-2 gap-2">{([['real_media', '📷 Imagen real'], ['doodle_illustration', '✏️ Monigote']] as const).map(([id, l]) => <button key={id} onClick={() => patch(i, { visualType: id, kw: id === 'real_media' ? sc.mediaQuery || sc.kw : sc.kw })} aria-pressed={sc.visualType === id} className={`min-h-[40px] rounded-lg border text-xs font-bold ${sc.visualType === id ? 'border-brand bg-brand/20' : 'border-white/15 text-zinc-300'}`}>{l}</button>)}</div>
                      <select value={sc.emotionTone ?? 'hook'} onChange={(e) => patch(i, { emotionTone: e.target.value as any })} aria-label="Emoción" className="h-10 w-full rounded-xl border border-white/10 bg-ink-700 px-2 text-xs">{EMOTIONS.map((e) => <option key={e} value={e}>{EMOTION_LABEL[e]}</option>)}</select>
                      {sc.visualType === 'real_media' ? <input value={sc.mediaQuery ?? ''} onChange={(e) => patch(i, { mediaQuery: e.target.value, kw: e.target.value })} placeholder="Búsqueda de foto/clip real (ej. vieja casa de pueblo)" aria-label="Consulta de medio real" className="h-10 w-full rounded-xl border border-white/10 bg-ink-700 px-3 text-xs outline-none" />
                        : <textarea value={sc.visual ?? ''} onChange={(e) => patch(i, { visual: e.target.value })} rows={2} placeholder="Qué hace el monigote en esta escena" aria-label="Prompt de la ilustración" className="w-full resize-none rounded-xl border border-white/10 bg-ink-700 p-2 text-xs outline-none" />}
                      <div className="text-[10px] text-zinc-500">{sc.durationSec ? `~${sc.durationSec.toFixed(1)} s · ` : ''}{sc.visualType === 'real_media' ? 'Sube tu foto/clip abajo para sustituir la búsqueda automática.' : 'La Style Bible del preset se añade sola al prompt.'}</div>
                    </div>)}
                  {styleOf(sc, modeNow()) === 'explainer_viral' && (() => { const ex = explainerFor(sc, i, scenes.length); const sel = 'h-10 px-2 rounded-xl bg-ink-700 border border-white/10 text-xs outline-none w-full';
                    return <details className="rounded-xl bg-white/5 p-2"><summary className="text-xs font-bold text-zinc-300 min-h-[36px] flex items-center">⚡ Pegatinas, mundo, prop y mascota</summary>
                      <div className="space-y-2 pt-2">
                        <div><div className="text-[10px] font-bold tracking-wider text-zinc-500 uppercase mb-1">Pegatinas (2–4 bloques separados por coma)</div><input defaultValue={ex.stickerWords.join(', ')} key={sc.id + ex.stickerWords.join('|')} onBlur={(e) => patch(i, { stickerWords: e.target.value.split(',').map((x) => x.trim().toUpperCase()).filter(Boolean).slice(0, 4) })} className="w-full h-11 px-3 rounded-xl bg-ink-700 border border-white/10 text-sm outline-none focus:border-brand uppercase" aria-label="Palabras de las pegatinas" /></div>
                        <div className="grid grid-cols-2 gap-2">
                          <select value={ex.pillTag ?? ''} onChange={(e) => patch(i, { pillTag: e.target.value || undefined })} className={sel} aria-label="Etiqueta"><option value="">Sin etiqueta</option>{['OBVIO', 'DATO CLAVE', 'MIRA ESTO'].map((t) => <option key={t}>{t}</option>)}</select>
                          <select value={ex.worldTheme} onChange={(e) => patch(i, { worldTheme: e.target.value as any })} className={sel} aria-label="Mundo">{WORLD_THEMES.map((t) => <option key={t} value={t}>{({ dark_spotlight: '🌑 Oscuro (gancho)', yellow_pop: '🟨 Amarillo pop', offwhite_grid: '⬜ Blanco técnico' } as Record<string, string>)[t]}</option>)}</select>
                          <select value={ex.propType} onChange={(e) => patch(i, { propType: e.target.value as any, propData: undefined })} className={sel} aria-label="Prop">{PROP_TYPES.map((t) => <option key={t} value={t}>{({ comparison_cards: '🏆 Tarjetas que se reordenan', podium_123: '🥇 Podio 1-2-3', magnifier_scan: '🔍 Lupa', journey_path: '🛣️ Camino', stat_versus: '⚔️ Antes vs Ahora', none: 'Sin prop' } as Record<string, string>)[t]}</option>)}</select>
                          <select value={ex.mascotPose} onChange={(e) => patch(i, { mascotPose: e.target.value as any })} className={sel} aria-label="Pose de la mascota">{MASCOT_POSES.map((t) => <option key={t} value={t}>{({ pointing_up: '☝️ Señalando', holding_magnifier: '🔍 Con lupa', shrugging: '🤷 Duda', celebrating: '🎉 Celebrando' } as Record<string, string>)[t]}</option>)}</select>
                        </div></div></details>; })()}
                  <input value={sc.title} onChange={(e) => patch(i, { title: e.target.value })} placeholder="Titular en pantalla" className="w-full h-11 px-3 rounded-xl bg-ink-700 border border-white/10 outline-none focus:border-brand text-sm" aria-label="Titular en pantalla" />
                  <div className="rounded-xl bg-white/5 p-2 space-y-1.5"><div className="text-[10px] font-bold tracking-wider text-zinc-500 uppercase">Ilustración de la escena</div><div className="text-xs text-zinc-300">{ART_DESC[pickArt(`${sc.title} ${sc.text} ${sc.kw ?? ''}`, i, sc.art)]}</div>
                    <select value={sc.art ?? ''} onChange={(e) => patch(i, { art: e.target.value || undefined })} className="w-full h-11 px-3 rounded-xl bg-ink-700 border border-white/10 outline-none text-sm" aria-label="Cambiar ilustración"><option value="">Automática según el texto</option>{Object.entries(ART_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
                  <div className="rounded-xl bg-white/5 p-2 space-y-1.5"><div className="text-[10px] font-bold tracking-wider text-zinc-500 uppercase">Personaje, vestuario y objeto</div>
                    <div className="grid grid-cols-2 gap-2"><select value={sc.pose ?? ''} onChange={(e) => patch(i, { pose: e.target.value || undefined })} className="h-11 px-2 rounded-xl bg-ink-700 border border-white/10 outline-none text-sm" aria-label="Pose del personaje"><option value="">Pose automática</option>{POSES.map((p) => <option key={p} value={p}>{POSE_LABEL[p]}</option>)}</select>
                    <select value={sc.prop ?? ''} onChange={(e) => patch(i, { prop: e.target.value || undefined })} className="h-11 px-2 rounded-xl bg-ink-700 border border-white/10 outline-none text-sm" aria-label="Objeto de la escena"><option value="">Sin objeto</option>{PROPS.filter((x) => x !== 'none').map((p) => <option key={p} value={p}>{PROP_LABEL[p]}</option>)}</select></div>
                    <select value={sc.cstyle ?? ''} onChange={(e) => patch(i, { cstyle: e.target.value || undefined })} className="w-full h-11 px-2 rounded-xl bg-ink-700 border border-white/10 outline-none text-sm" aria-label="Vestuario del personaje"><option value="">Vestuario automático según el tema</option>{STYLES.map((p) => <option key={p} value={p}>{STYLE_LABEL[p]}</option>)}</select></div>
                  <ScenePrompt sc={sc} i={i} />
                </Card>
              ))}
              <Btn variant="ghost" className="w-full" onClick={() => setScenes((x) => [...x, { id: Math.random().toString(36).slice(2), cat: 'text', text: 'Nueva escena', title: 'Título', sub: '' }])}><Plus size={17} /> Añadir escena</Btn>
            </div>
            {(modeNow() === 'blender_3d' || scenes.some((_, k) => sty(k) === 'blender_3d')) && <Card className="!p-3 space-y-2"><BlenderBridge onExport={exportPkg} />{!st.blenderUrl && <p className="text-[11px] text-amber-300">Sin URL de servidor: el render fallará. Pega la URL arriba, o usa «Exportar paquete» para renderizar tú en Blender.</p>}</Card>}
            <ProductionPanel scenes={scenes} />
            {fruitBadge}
            <SuggestPanel phase="script" disabled={!scenes.length} />
            <div className="grid grid-cols-2 gap-2"><Btn variant="ghost" onClick={() => setUi(0)}><ArrowLeft size={16} /> Atrás</Btn><Btn variant="primary" onClick={() => { markDone('script'); setUi(2); }} disabled={!scenes.length}>Siguiente</Btn></div>
          </>)}
        </div>
      )}

      {ui === 2 && (
        <div className="space-y-4">
          <h2 className="text-lg font-extrabold">3 · Elige voz y estilo, y genera</h2>
          <div>
            <Label>Estilo visual</Label>{fruitBadge}
            <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Estilo visual">
              {MODE_LIST.map((m, k) => { const on = modeNow() === m.id; return <button key={m.id} role="radio" aria-checked={on} onClick={() => chooseMode(m.id)} className={`min-h-[72px] rounded-2xl p-3 text-left border-2 ${k === 0 ? 'col-span-2' : ''} ${on ? 'border-brand bg-brand/10' : 'border-transparent bg-ink-700'}`}><span className="block font-bold text-sm">{m.label}</span><span className="block text-[11px] text-zinc-400">{m.hint}</span></button>; })}
            </div>
            <p className="text-[11px] text-zinc-500 mt-1.5">Puedes cambiar el estilo de cada escena con la etiqueta de su tarjeta en el storyboard.</p>
            {modeSel === 'pix' && !pixOk && scenes.some((_, k) => sty(k) === 'stock_realistic') && <div className="mt-2 space-y-2"><Note>Para usar clips de Pixabay necesitas activar el <b>Modo API Cloud</b> y pegar tu clave de Pixabay en Ajustes. Mientras tanto se usará la animación ilustrada.</Note><Btn variant="soft" className="w-full" onClick={() => app.setSettingsOpen(true)}><Settings size={16} /> Abrir Ajustes</Btn></div>}
            {modeSel === 'other' && scenes.some((_, k) => sty(k) === 'stock_realistic') && <p className="text-[11px] text-zinc-500 mt-1.5">Ahora se usa el origen avanzado elegido en Ajustes: {engineChain().map((e) => ENG_LABEL[e]).join(' → ')}.</p>}
          </div>
          <Label>Voz</Label>

          <div><Label>Motor de voz</Label><div className="flex gap-2 overflow-x-auto"><Pill on={engine === 'auto'} onClick={() => setEngine('auto')}>Automático</Pill><Pill on={engine === 'gemini'} onClick={() => (st.geminiKey ? setEngine('gemini') : app.toast('Pega tu clave de Gemini en Ajustes (⚙)'))}>Gemini (gratis)</Pill><Pill on={engine === 'eleven'} onClick={() => (st.elevenKey && cloudOK ? setEngine('eleven') : app.toast('Añade tu clave ElevenLabs y activa el Modo Cloud en Ajustes'))}>ElevenLabs</Pill><Pill on={engine === 'openai'} onClick={() => (st.openaiKey && cloudOK ? setEngine('openai') : app.toast('Añade tu clave OpenAI y activa el Modo Cloud en Ajustes'))}>OpenAI TTS</Pill>{BRIDGE_ENGINES.map((k) => <Pill key={k} on={engine === k} onClick={() => { setEngine(k); const pr = engineProblem(k); if (pr) app.toast(pr); }}>{ENGINE_PILL[k]}</Pill>)}<Pill on={engine === 'native'} onClick={() => (nativeTtsSupported() ? setEngine('native') : app.toast('La voz nativa solo existe en la app Android'))}>Android (gratis){!nativeTtsSupported() && ' ✕'}</Pill><Pill on={engine === 'none'} onClick={() => setEngine('none')}>Sin voz</Pill></div>
</div>
          <div className={`rounded-2xl border p-3 text-sm space-y-2 ${effEngine === 'native' ? 'border-sky-500/40 bg-sky-500/10' : effEngine === 'none' ? 'border-amber-500/40 bg-amber-500/10' : 'border-emerald-500/40 bg-emerald-500/10'}`} aria-live="polite">
            <div className="font-bold flex gap-2 items-center"><Volume2 size={16} /> {effEngine === 'native' ? 'Usando voz nativa de Android (gratuita)' : effEngine === 'none' ? 'Sin voz: el vídeo saldrá sin locución' : `Usando ${effEngine === 'gemini' ? 'Gemini TTS (expresiva, gratis con tu clave)' : effEngine === 'eleven' ? 'ElevenLabs' : isBridgeEngine(effEngine) ? ENGINE_LABEL[effEngine] + (engineProblem(effEngine) ? ' · sin configurar: se usará un respaldo' : '') : 'OpenAI TTS'} (realista)`}</div>
            {effEngine !== 'eleven' && effEngine !== 'gemini' && !isBridgeEngine(effEngine) && <p className="text-xs text-zinc-300">{effEngine === 'native' ? 'Es la voz del sistema: suena más robótica. ' : ''}Para voz expresiva gratis pega tu clave de Gemini en Ajustes (o usa ElevenLabs con el Modo Cloud).</p>}
            {(isBridgeEngine(effEngine) ? !!engineProblem(effEngine) : effEngine !== 'eleven' && effEngine !== 'gemini') && <Btn variant="soft" className="w-full" onClick={() => app.setSettingsOpen(true)}><Settings size={16} /> Ajustes · pegar clave de Gemini o ElevenLabs</Btn>}
          </div>
          <div><Label>🎭 Tono / Actuación de voz</Label><div className="flex gap-2"><select value={P.style.voiceTone ?? 'auto'} onChange={(e) => setPhase('style', { voiceTone: e.target.value as VoiceTone })} className="flex-1 min-w-0 h-12 px-3 rounded-2xl bg-ink-700 border border-white/10 outline-none text-sm" aria-label="Tono de voz">{TONE_LIST.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</select><Btn variant="soft" className="!px-3 shrink-0" aria-label="Escuchar muestra de tono" onClick={() => previewVoice(toneProfile(P.style.voiceTone, P.concept.mood).sample)} disabled={!!previewing}>{previewing === 'tono' ? <Loader2 className="animate-spin" size={17} /> : '▶️'}<span className="text-xs">Muestra</span></Btn></div>
            <p className="text-[11px] text-zinc-500 mt-1">{(P.style.voiceTone ?? 'auto') === 'auto' ? `Auto sigue el ánimo del guion: ${TONE_SHORT[toneProfile('auto', P.concept.mood).id]}. ` : ''}Se aplica a todos los motores: instrucciones de actuación (Gemini, Qwen3), exaggeration (Chatterbox) y velocidad/tono (Kokoro, TTSOpen, Android). Puedes cambiarlo por escena en el guion.</p></div>
          {isBridgeEngine(effEngine) && <EngineOptions engine={effEngine} tone={P.style.voiceTone ?? 'auto'} mood={P.concept.mood} />}
          {(effEngine === 'eleven' || effEngine === 'gemini') && (<div><Label>Velocidad / tono de la narración</Label><div className="grid grid-cols-2 gap-2"><Pill on={(delivery ?? 'dynamic') === 'dynamic'} onClick={() => setDelivery('dynamic')}>Narración dinámica</Pill><Pill on={delivery === 'calm'} onClick={() => setDelivery('calm')}>Pausada</Pill></div>
            <p className="text-[11px] text-zinc-500 mt-1">{delivery === 'calm' ? 'Más estable y serena (estabilidad 0,42, estilo 0,50, velocidad ~0,97×).' : 'Más expresiva y con energía (estabilidad 0,26, estilo 0,68, velocidad ~1,04×).'} {effEngine === 'gemini' ? 'En Gemini cambia la dirección de estilo del texto.' : 'Ajusta la velocidad exacta con el control de ritmo.'}</p></div>)}
          {effEngine === 'none' && engine !== 'none' && <div className="flex gap-2 text-xs text-amber-200 bg-amber-500/10 border border-amber-500/30 rounded-2xl p-3" role="alert"><AlertTriangle size={16} className="shrink-0 mt-0.5" /><span><b>No hay voz disponible: el vídeo saldrá sin locución.</b> Abre la app instalada en Android (voz gratuita del sistema) o añade una clave de ElevenLabs/OpenAI en Ajustes (⚙). No se usan pitidos ni sonidos sintéticos.{!hasWebAudio() && ' Además Web Audio no está disponible en este WebView.'}</span></div>}
          {effEngine === 'native' && (<div><Label>Voz del teléfono</Label>{nvoices.length ? <select value={nativeVoice} onChange={(e) => setNativeVoice(e.target.value)} className="w-full h-12 px-3 rounded-2xl bg-ink-700 border border-white/10 outline-none"><option value="">Predeterminada del sistema</option>{nvoices.map((v) => <option key={v.id} value={v.id}>{v.name} ({v.locale}{v.quality >= 400 ? ' · alta calidad' : ''}{v.network ? ' · requiere internet' : ''})</option>)}</select> : <p className="text-xs text-zinc-500">No se pudo listar voces para este idioma. Instala voces en Ajustes › Idioma › Salida de texto a voz (motor Google recomendado).</p>}<p className="text-[11px] text-zinc-500 mt-1">Prueba varias con «Preescuchar»: las «alta calidad» o de red suenan menos robóticas.</p></div>)}
          {voiceNote && <div className="flex gap-2 text-xs text-amber-200 bg-amber-500/10 border border-amber-500/30 rounded-2xl p-3" role="alert"><AlertTriangle size={16} className="shrink-0 mt-0.5" /><span><b>Último intento:</b> {voiceNote}</span></div>}
          <div><Label>Idioma</Label><div className="flex gap-2 overflow-x-auto">{[['es', 'Español'], ['en', 'English'], ['pt', 'Português'], ['fr', 'Français']].map(([k, l]) => <Pill key={k} on={lang === k} onClick={() => setLang(k)}>{l}</Pill>)}</div></div>
          {effEngine === 'gemini' && (<div><Label>Voz de Gemini</Label><div className="grid grid-cols-2 gap-2"><Pill on={(P.style.geminiVoice || 'auto') === 'auto'} onClick={() => setPhase('style', { geminiVoice: 'auto' })}>🎭 Auto (según temática) · {castVoice(P.concept.mood)}</Pill>{GEMINI_VOICES.map((v) => <Pill key={v.id} on={P.style.geminiVoice === v.id} onClick={() => setPhase('style', { geminiVoice: v.id })}>{v.name} · {v.desc}</Pill>)}</div></div>)}
          {effEngine === 'eleven' && (<div><Label>Voz de ElevenLabs (gratuitas · premade)</Label><select value={premadeVoiceOr(st.elevenVoice)} onChange={(e) => setSettings({ elevenVoice: e.target.value })} className="w-full h-12 px-3 rounded-2xl bg-ink-700 border border-white/10 outline-none">{ELEVEN_PREMADE.map((v) => <option key={v.id} value={v.id}>{v.name} ({v.desc}){v.id === ELEVEN_DEFAULT ? ' · por defecto' : ''}</option>)}</select><p className="text-[11px] text-zinc-500 mt-1">Modelo: eleven_multilingual_v2 (español natural). Solo voces premade, válidas en el plan gratuito.</p></div>)}
          {effEngine === 'openai' && (<div><Label>Voz</Label><div className="flex gap-2 overflow-x-auto">{['alloy', 'nova', 'onyx', 'shimmer', 'echo', 'fable'].map((v) => <Pill key={v} on={oaVoice === v} onClick={() => setOaVoice(v)}>{v}</Pill>)}</div></div>)}
          <Slider label="Velocidad" value={rate} min={0.7} max={1.4} step={0.05} onChange={setRate} fmt={(v) => v.toFixed(2) + '×'} />
          {effEngine === 'native' && <Slider label="Tono (pitch)" value={pitch} min={0.7} max={1.3} step={0.05} onChange={setPitch} fmt={(v) => v.toFixed(2)} />}
          <Btn variant="ghost" className="w-full" onClick={() => previewVoice()} disabled={previewing === 'voz'}>{previewing === 'voz' ? <Loader2 className="animate-spin" size={17} /> : <Volume2 size={17} />} Probar voz</Btn>
          <div><Label>Formato</Label><div className="flex gap-2">{([['9:16', '9:16 Reels'], ['1:1', '1:1 Cuadrado'], ['16:9', '16:9 Horizontal']] as const).map(([a, l]) => <Pill key={a} on={aspect === a} onClick={() => setAspect(a)} className="flex-1">{l}</Pill>)}</div></div>
          <div><Label>Paleta de colores</Label>
            <div className="grid grid-cols-5 gap-2">
              <button onClick={() => setPhase('style', { pal: -1 })} className={`min-h-[64px] rounded-2xl border-2 text-[10px] font-bold grid place-items-center ${P.style.pal < 0 ? 'border-brand bg-brand/10' : 'border-transparent bg-ink-700'}`}>Auto</button>
              {PALETTES.map((pl, i) => <button key={pl.n} onClick={() => setPhase('style', { pal: i })} aria-label={`Paleta ${pl.n}`} className={`min-h-[64px] rounded-2xl border-2 p-1 flex flex-col items-center justify-center gap-1 ${P.style.pal === i ? 'border-brand' : 'border-transparent'}`} style={{ background: `linear-gradient(135deg, ${pl.a}, ${pl.b})` }}><span className="w-5 h-5 rounded-full" style={{ background: pl.acc }} /><span className="text-[9px] font-bold text-white/90">{pl.n}</span></button>)}
            </div></div>
          <details open className="rounded-2xl bg-ink-800/60 p-2"><summary className="min-h-[44px] flex items-center px-2 text-sm font-bold cursor-pointer">Más ajustes · música, subtítulos y transición</summary>
            <div className="space-y-4 mt-3">
          <Label>Música</Label>

          <input ref={musicInput} type="file" accept="audio/*,.mp3,.m4a" className="hidden" onChange={(e) => pickMusic(e.target.files?.[0])} />
          {!musicName && (<div className="space-y-2"><Label>Música de fondo</Label>
            <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Tema de música">
              {([['auto', '🎯 Auto según historia'], ...THEMES.map((t) => [t, THEME_LABEL[t]]), ['none', '🔇 Sin música']] as [string, string][]).map(([id, l]) => <Pill key={id} on={(P.style.musicTheme || 'auto') === id} onClick={() => setPhase('style', { musicTheme: id as any })}>{l}</Pill>)}
            </div>
            {P.concept.focus === 'frutinovela' && themeNow() && <div className="rounded-2xl bg-pink-500/15 border border-pink-400/40 px-3 py-2 text-xs font-bold text-pink-200" role="status">🎻 Música: Telenovela ({P.style.duck ? 'Auto-Duck' : 'sin ducking'}) · BSO Drama de Pasión: guitarras y cuerdas</div>}
            <p className="text-[11px] text-zinc-500">Tema aplicado: <b>{themeNow() ? THEME_LABEL[themeNow()!] : 'ninguno'}</b> · se compone en tu dispositivo, sin descargas.</p>
            <Btn variant="soft" className="w-full" disabled={!themeNow()} onClick={() => { stopThemePrev.current?.(); const th = themeNow(); if (th) stopThemePrev.current = previewTheme(th, 3, musicVol); }}><Play size={16} /> Probar música (3 s)</Btn>
          </div>)}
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
          {(musicName || themeNow()) && <>
            <Slider label="Volumen de la música" value={musicVol} min={0.05} max={1} step={0.05} onChange={setMusicVol} fmt={(v) => Math.round(v * 100) + '%'} />
            <Switch on={duck} onChange={setDuck} label="Auto-Ducking" hint="Baja la música mientras habla la locución" />
            {duck && <Slider label="Nivel de la música al hablar" value={duckLevel} min={0.05} max={0.6} step={0.05} onChange={setDuckLevel} fmt={(v) => Math.round(v * 100) + '%'} />}
          </>}
          <Switch on={captions} onChange={setCaptions} label="Subtítulos dinámicos (estilo CapCut)" hint="Palabra activa resaltada al ritmo de la locución, con contorno y sombra" />
          <div><Label>Color grading</Label><div className="flex gap-2 overflow-x-auto">{GRADES.map((gr) => <Pill key={gr.id} on={grade === gr.id} onClick={() => setGrade(gr.id)}>{gr.label}</Pill>)}</div></div>
          <div><Label>Transición entre escenas</Label><div className="flex gap-2"><Pill on={trans === 'cross'} onClick={() => setTrans('cross')} className="flex-1">Fundido encadenado</Pill><Pill on={trans === 'zoom'} onClick={() => setTrans('zoom')} className="flex-1">Zoom con desenfoque</Pill></div></div>
            </div></details>
          <Card className="space-y-1 text-sm"><div className="text-zinc-300 truncate">«{P.concept.title || idea.slice(0, 50) || 'Sin título'}»</div>
            <div className="text-xs text-zinc-500">{scenes.length ? `${scenes.length} escenas · ~${total.toFixed(0)} s` : 'Primero analiza la idea'} · {aspect} · {modeSel === 'pix' && pixOk ? 'Clips Pixabay' : modeSel === 'other' ? ENG_LABEL[engineChain()[0]] : 'Animación ilustrada'} · {({ gemini: 'Gemini TTS', eleven: 'ElevenLabs', openai: 'OpenAI TTS', native: 'voz de Android', none: 'sin voz', ...ENGINE_LABEL } as Record<string, string>)[effEngine]}</div></Card>
          {voiceNote && <Note>{voiceNote}</Note>}
          <Btn variant="hot" className="w-full min-h-[60px] text-base" onClick={() => renderFinal().catch((e) => app.toast('❌ ' + String(e.message).slice(0, 90)))} disabled={prog !== null || !!busy || !scenes.length}>{prog !== null ? <Loader2 className="animate-spin" size={19} /> : <Rocket size={19} />} {result ? 'Generar de nuevo' : 'Generar vídeo'}</Btn>
          {prog !== null && <div className="space-y-2"><Progress value={prog} label={busy ?? 'Procesando…'} /><Btn variant="danger" className="w-full" onClick={() => { stopFlag.current.cancelled = true; app.toast('Cancelando…'); }}><Square size={16} /> Cancelar</Btn><p className="text-[11px] text-zinc-500 text-center">Mantén la pantalla encendida mientras se graba (~{total.toFixed(0)} s).</p></div>}
          <PhaseMonitor phases={phases} onRetry={retry} onAlt={useAlt} busy={running.current || prog !== null} />
          {result && prog === null && (
            <Card className="space-y-3 border-emerald-500/30">
              <div className="text-sm font-bold text-emerald-400 flex items-center gap-2"><Check size={17} /> Tu vídeo está listo · {(result.blob.size / 1048576).toFixed(1)} MB</div>
              <Btn variant="primary" className="w-full" onClick={() => app.openReview(result)}><Play size={17} /> Ver vídeo y guardar</Btn>
              <Btn variant="ghost" className="w-full" onClick={() => { resetProject(); resetPipe(); setUi(0); app.toast('Proyecto nuevo'); }}><Plus size={16} /> Crear otro vídeo</Btn>
              <p className="text-[11px] text-zinc-500">No se guarda nada en tu teléfono hasta que pulses «Guardar en galería» en la vista previa.</p>
            </Card>
          )}
          <Btn variant="ghost" className="w-full" onClick={() => setUi(1)}><ArrowLeft size={16} /> Volver a las escenas</Btn>
        </div>
      )}
    </div>
  );
}
