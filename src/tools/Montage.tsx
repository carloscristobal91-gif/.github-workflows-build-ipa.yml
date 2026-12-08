import { canRecord, recordError } from '../lib/caps';
import { useEffect, useRef, useState } from 'react';
import { Rocket, FileText, Mic2, Music2, Film, Check, Loader2, Play, Square, Plus, Trash2, Share2, Scissors, Volume2, Wand2, Info } from 'lucide-react';
import { useApp } from '../store';
import LiveCanvas from '../components/LiveCanvas';
import { Btn, Card, Label, Pill, Progress, Slider, Switch } from '../components/ui';
import { ASPECTS, type Aspect, type VideoItem } from '../types';
import { catOf, type Block, type CatId } from '../lib/blocks';
import { drawBlock } from '../lib/blockRender';
import { drawCaption } from '../lib/blockRender';
import { PALETTES } from '../lib/blocks';
import { TRACKS, buildMix, decode, renderMusic, synthVoice, type VoiceClip } from '../lib/audio';
import { cancelSpeech, getVoices, hasTTS, hasWebAudio, newAudioContext, onVoices, speak } from '../lib/caps';
import { elevenTTS, llmJSON, openaiTTS } from '../lib/apiClient';
import { getSettings, hasLLM, useSettings } from '../lib/settings';
import { runFor, shareOrDownload, startRecording } from '../lib/recorder';
import { registerAgent } from '../lib/agents';

interface MScene { id: string; text: string; title: string; sub: string; cat: CatId }
const wc = (s: string) => s.split(/\s+/).filter(Boolean).length;
const estDur = (s: MScene, rate: number) => Math.max(2.8, wc(s.text) / (2.6 * rate) + 0.9);
const PAL_BY: [RegExp, number][] = [[/neón|neon|tecno|gaming|app/i, 0], [/viaje|playa|verano/i, 1], [/mar|agua/i, 2], [/natur|eco|verde/i, 3], [/empresa|negocio|startup|ventas/i, 4], [/lujo|oro|premium/i, 7], [/fitness|deporte|energ|oferta/i, 9], [/fiesta|música|musica|moda/i, 6]];

function localScript(idea: string): MScene[] {
  const topic = idea.trim().split(/\s+/).slice(0, 7).join(' ') || 'tu idea';
  const T = topic.charAt(0).toUpperCase() + topic.slice(1);
  const mk = (cat: CatId, text: string, title: string, sub = ''): MScene => ({ id: Math.random().toString(36).slice(2), cat, text, title, sub });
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
  const [busy, setBusy] = useState<string | null>(null);
  const [prog, setProg] = useState<number | null>(null);
  const [result, setResult] = useState<VideoItem | null>(null);
  const [cv, setCv] = useState<HTMLCanvasElement | null>(null);
  const [previewing, setPreviewing] = useState<string | null>(null);
  const { w, h } = ASPECTS[aspect];
  const cvRef = useRef<HTMLCanvasElement | null>(null); cvRef.current = cv;
  const rendering = useRef(false); const stopFlag = useRef({ cancelled: false });
  const S = useRef({ scenes, rate, captions, idea }); S.current = { scenes, rate, captions, idea };
  const cache = useRef<Record<string, AudioBuffer>>({}); const prevAC = useRef<AudioContext | null>(null);

  useEffect(() => {
    const load = () => setVoices(getVoices()); load(); return onVoices(load);
  }, []);
  const vlist = voices.filter((v) => v.lang.toLowerCase().startsWith(lang));
  useEffect(() => { if (!vlist.find((v) => v.voiceURI === voiceURI)) setVoiceURI(vlist[0]?.voiceURI ?? ''); }, [lang, voices]); // eslint-disable-line
  useEffect(() => { if (engine === 'web' && !hasTTS()) setEngine('tone'); if (engine === 'openai' && !st.openaiKey) setEngine('web'); if (engine === 'eleven' && !st.elevenKey) setEngine('web'); }, [st, engine]);

  const palIdx = () => PAL_BY.find(([r]) => r.test(S.current.idea))?.[1] ?? 6;
  const frame = (g: CanvasRenderingContext2D, t: number, durs: number[], total: number) => {
    const sc = S.current.scenes; if (!sc.length) return; let acc = 0, i = 0; while (i < sc.length - 1 && t >= acc + durs[i]) { acc += durs[i]; i++; }
    const s = sc[i], d = durs[i], lt = Math.min(t - acc, d); const blk: Block = { id: 'm' + i, name: '', cat: s.cat, variant: (i * 2 + 1) % 5, pal: palIdx(), dur: Math.max(d, 1.5) };
    drawBlock(g, w, h, Math.min(lt, blk.dur), blk, s.title, s.sub);
    if (S.current.captions && s.cat !== 'subs' && s.text) { const ws = s.text.split(/\s+/).filter(Boolean); const ai = Math.min(ws.length - 1, Math.floor((lt / Math.max(0.5, d - 0.6)) * ws.length)); const a = Math.max(0, ai - (ai % 4)); drawCaption(g, w, h, ws.slice(a, a + 4), ai - a, PALETTES[palIdx()], 1, 1, 0.84); }
    const f = Math.min(lt, d - lt, 0.2) / 0.2; if (f < 1) { g.save(); g.globalAlpha = 1 - Math.max(0, f); g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.restore(); }
    void total;
  };

  // vista previa en vivo
  useEffect(() => {
    if (!cv || !active) return; const g = cv.getContext('2d')!; let raf = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop); if (rendering.current) return; const sc = S.current.scenes;
      if (!sc.length) { drawBlock(g, w, h, (performance.now() / 1000) % 3, { id: 'x', name: '', cat: 'intro', variant: 0, pal: 0, dur: 3 } as Block, 'OPEN MONTAGE', 'tu idea → vídeo completo'); return; }
      const durs = sc.map((s) => estDur(s, S.current.rate)), T = durs.reduce((a, b) => a + b, 0); frame(g, (performance.now() / 1000) % T, durs, T);
    }; raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
  }, [cv, active, w, h]); // eslint-disable-line

  const genScript = async (text = idea): Promise<string> => {
    if (!text.trim()) { app.toast('Escribe tu idea'); throw new Error('Falta la idea'); }
    setIdea(text); S.current.idea = text; setBusy('guion');
    try {
      let sc: MScene[];
      if (hasLLM()) {
        try {
          const r = await llmJSON('Eres guionista de vídeos cortos. Devuelve JSON {"scenes":[{"narration":"frase de locución (máx 22 palabras)","title":"texto en pantalla (máx 6 palabras)","sub":"opcional","category":"intro|text|subs|corp|social|cta|lower"}]} con 5 escenas: gancho, problema, solución, prueba y llamada a la acción. Mismo idioma que la idea.', text);
          sc = (r.scenes ?? r).slice(0, 8).map((x: any) => ({ id: Math.random().toString(36).slice(2), text: String(x.narration ?? ''), title: String(x.title ?? ''), sub: String(x.sub ?? ''), cat: catOf(x.category) ? x.category : 'text' }));
        } catch { app.toast('LLM falló: guion local'); sc = localScript(text); }
      } else sc = localScript(text);
      setScenes(sc); S.current.scenes = sc; setResult(null); return `Guion de ${sc.length} escenas`;
    } finally { setBusy(null); }
  };

  const speakWeb = (text: string, onEnd?: () => void) => speak(text, { voiceURI, lang, rate, onEnd });
  const ttsBlob = async (text: string) => (engine === 'openai' ? openaiTTS(text, oaVoice, rate) : elevenTTS(text));
  const previewVoice = async () => {
    const t = scenes[0]?.text || 'Hola, así sonará la voz en off de tu vídeo.';
    if (engine === 'web') { if (!hasTTS()) { setEngine('tone'); return app.toast('Este dispositivo no tiene voz local; uso la pista sintetizada de prueba'); } setPreviewing('voz'); if (!speakWeb(t, () => setPreviewing(null))) setPreviewing(null); return; }
    if (engine === 'tone') { setPreviewing('voz'); try { const b = await synthVoice(t, rate); const ac = newAudioContext(); const src = ac.createBufferSource(); src.buffer = b; src.connect(ac.destination); src.onended = () => { setPreviewing(null); ac.close(); }; src.start(); } catch (e: any) { app.toast('Audio: ' + e.message); setPreviewing(null); } return; }
    setPreviewing('voz'); try { const b = await ttsBlob(t); const a = new Audio(URL.createObjectURL(b)); a.onended = () => setPreviewing(null); await a.play(); } catch (e: any) { app.toast('TTS: ' + e.message); setPreviewing(null); }
  };
  const previewMusic = async (id: string) => {
    prevAC.current?.close(); prevAC.current = null; if (previewing === 'm' + id) return setPreviewing(null);
    setPreviewing('m' + id); const tr = TRACKS.find((t) => t.id === id)!; const buf = cache.current[id] ?? (cache.current[id] = await renderMusic(tr, 10));
    const ac = newAudioContext(); prevAC.current = ac; const s = ac.createBufferSource(); s.buffer = buf; s.connect(ac.destination); s.onended = () => setPreviewing((p) => (p === 'm' + id ? null : p)); s.start();
  };
  useEffect(() => () => { prevAC.current?.close(); cancelSpeech(); }, []);

  const renderFinal = async (): Promise<string> => {
    if (!canRecord()) { app.toast(recordError()); throw new Error(recordError()); }
    const sc = S.current.scenes; if (!sc.length) { app.toast('Primero crea el guion'); throw new Error('Sin guion'); }
    if (!cvRef.current) { app.setTab('montage'); for (let i = 0; i < 30 && !cvRef.current; i++) await new Promise((r) => setTimeout(r, 100)); }
    const cv = cvRef.current; if (!cv) { app.toast('Abre la pestaña Montage para renderizar'); throw new Error('Lienzo no disponible'); }
    rendering.current = true; stopFlag.current = { cancelled: false }; setResult(null); app.play(null); app.setBusy('montage', true); setStep(3); setProg(0);
    try {
      const clips: (AudioBuffer | null)[] = []; const durs: number[] = [];
      for (let i = 0; i < sc.length; i++) {
        if (engine === 'web') { clips.push(null); durs.push(estDur(sc[i], rate)); }
        else if (engine === 'tone') { const b = await synthVoice(sc[i].text, rate); clips.push(b); durs.push(Math.max(2.4, b.duration + 0.8)); }
        else { setBusy(`Voz IA ${i + 1}/${sc.length}`); const b = await decode(await ttsBlob(sc[i].text)); clips.push(b); durs.push(Math.max(2.4, b.duration + 0.8)); }
        setProg((i + 1) / sc.length * 0.25);
      }
      const total = durs.reduce((a, b) => a + b, 0); setBusy('Mezclando audio (auto-ducking)…');
      const tr = TRACKS.find((t) => t.id === track); const music = tr ? await renderMusic(tr, total + 1) : null;
      const starts: number[] = []; durs.reduce((a, d, i) => (starts[i] = a, a + d), 0);
      const vc: VoiceClip[] = clips.map((b, i) => (b ? { buffer: b, at: starts[i] + 0.25 } : null)).filter(Boolean) as VoiceClip[];
      const mix = buildMix(music, vc, { duck, duckLevel, musicVol, total }); await mix.ctx.resume();
      const g = cv.getContext('2d')!; setBusy('Grabando vídeo final…');
      const rec = startRecording(cv, 30, mix.stream, 6_000_000); mix.start();
      const timers: number[] = [];
      if (engine === 'web' && speakLive && hasTTS()) sc.forEach((s, i) => timers.push(window.setTimeout(() => speakWeb(s.text), (starts[i] + 0.25) * 1000)));
      await runFor(total + 0.3, (t) => frame(g, Math.min(t, total - 0.001), durs, total), (p) => setProg(0.25 + p * 0.72), stopFlag.current);
      timers.forEach(clearTimeout); cancelSpeech(); const blob = await rec.stop(); mix.stop();
      const it = await app.addVideo({ blob, name: `Montage · ${S.current.idea.slice(0, 30) || 'vídeo'}`, source: 'montage', duration: total });
      setResult(it); app.play(it); setProg(1); app.toast('🎬 Vídeo final listo'); return `Vídeo final "${it.name}" de ${total.toFixed(0)} s${engine === 'web' ? ' (voz del sistema solo en directo, no incrustada)' : engine === 'tone' ? ' con voz sintetizada de prueba y auto-ducking' : ' con voz IA y música con auto-ducking'}`;
    } finally { rendering.current = false; setBusy(null); setProg(null); app.setBusy('montage', false); }
  };
  const autopilot = async (text = idea): Promise<string> => {
    const base = text || S.current.idea; if (!base.trim()) { app.toast('Escribe tu idea primero'); throw new Error('Falta la idea'); }
    app.setTab('montage'); setStep(0); await genScript(base); await new Promise((r) => setTimeout(r, 500)); setStep(1); await new Promise((r) => setTimeout(r, 300)); setStep(2); await new Promise((r) => setTimeout(r, 300)); return renderFinal();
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
        {prog !== null && <div className="space-y-2"><Progress value={prog} label={busy ?? 'Procesando…'} /><Btn variant="danger" className="w-full" onClick={() => (stopFlag.current.cancelled = true)}><Square size={16} /> Cancelar</Btn></div>}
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
          <Switch on={captions} onChange={setCaptions} label="Subtítulos de la locución" hint="Quemados en el vídeo" />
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
                <Btn variant="primary" onClick={async () => app.toast((await shareOrDownload(result.blob, `montage.${result.mime.includes('mp4') ? 'mp4' : 'webm'}`)) === 'shared' ? 'Compartido' : 'Guardado en descargas')}><Share2 size={17} /> Guardar / Compartir</Btn>
                <Btn variant="soft" onClick={() => app.sendToFFmpeg(result)}><Scissors size={17} /> FFmpeg</Btn>
              </div>
            </Card>
          )}
        </>)}
      </div>
    </div>
  );
}
