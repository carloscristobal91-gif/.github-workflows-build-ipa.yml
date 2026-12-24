import { useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import type { MScene } from '../lib/project';
import { drawCover, kenBurns, loadVisual, popCaption, captionAt, type Visual } from '../lib/compose';
import { drawDoodleScene, drawRealPlaceholder } from '../renderers/doodleRenderer';
import { EMOTION_COLOR, EMOTION_LABEL, isEmotionTone, type EmotionTone } from '../lib/hybrid';
import { presetOf, type PresetId } from '../lib/styleBible';
import { sanitizeNarration } from '../lib/text';
import { newAudioContext } from '../lib/caps';

const W = 360, H = 640;
export interface PlayerMedia { blob: Blob; kind: 'video' | 'image'; engine: string }
/** Vista previa vertical 9:16 del storyboard: escenas con su tiempo, real/ilustración alternados, subtítulos palabra a palabra y onda de la locución. */
export default function StoryboardPlayer({ scenes, durs, preset, media, clips, captions = true }: { scenes: MScene[]; durs: number[]; preset: PresetId; media: (i: number) => PlayerMedia | null; clips: (AudioBuffer | null)[] | null; captions?: boolean }) {
  const cv = useRef<HTMLCanvasElement>(null), wf = useRef<HTMLCanvasElement>(null);
  const [playing, setPlaying] = useState(false); const [t, setT] = useState(0); const tr = useRef(0); const raf = useRef(0); const t0 = useRef(0);
  const vis = useRef<(Visual | null)[]>([]); const src = useRef<AudioBufferSourceNode[]>([]); const ac = useRef<AudioContext | null>(null);
  const total = useMemo(() => durs.reduce((a, b) => a + b, 0), [durs]); const starts = useMemo(() => { let a = 0; return durs.map((d) => { const s = a; a += d; return s; }); }, [durs]);
  const sceneAt = (x: number) => { let i = 0; while (i < scenes.length - 1 && x >= starts[i] + durs[i]) i++; return i; };

  // carga de medios (foto/clip) por escena; se liberan al cambiar
  const sig = scenes.map((s, i) => { const m = media(i); return `${s.id}:${m ? m.blob.size + m.engine : '-'}`; }).join('|');
  useEffect(() => {
    let dead = false; const prev = vis.current; vis.current = []; prev.forEach((v) => v?.dispose());
    (async () => { const arr: (Visual | null)[] = []; for (let i = 0; i < scenes.length; i++) { const m = media(i); try { arr.push(m ? await loadVisual(m.blob, m.engine, m.kind) : null); } catch { arr.push(null); } } if (dead) arr.forEach((v) => v?.dispose()); else vis.current = arr; })();
    return () => { dead = true; };
  }, [sig]); // eslint-disable-line
  useEffect(() => () => { vis.current.forEach((v) => v?.dispose()); stopAudio(); cancelAnimationFrame(raf.current); }, []); // eslint-disable-line

  const draw = (x: number) => {
    const g = cv.current?.getContext('2d'); if (!g || !scenes.length) return; const i = sceneAt(x), s = scenes[i], d = durs[i], lt = Math.min(Math.max(0, x - starts[i]), d), pr = presetOf(preset); const emo: EmotionTone = isEmotionTone(s.emotionTone) ? s.emotionTone : 'hook'; const v = vis.current[i];
    g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    if (v) { if (v.kind === 'video') { const el = v.el as HTMLVideoElement; try { if (Math.abs(el.currentTime - (lt % (el.duration || 1))) > 0.4) el.currentTime = lt % (el.duration || 1); } catch { /* */ } if (playing && el.paused) el.play().catch(() => {}); if (!playing && !el.paused) el.pause(); } const kb = kenBurns(i, lt / d); drawCover(g, W, H, v.el, v.w || (v.el as any).videoWidth, v.h || (v.el as any).videoHeight, kb.zoom, kb.px, kb.py, 1, '', 'none'); }
    else if (s.visualType === 'doodle_illustration') drawDoodleScene(g, W, H, playing ? lt : Math.max(lt, Math.min(1.3, d - 0.1)), d, { emotion: emo, text: s.text, prompt: s.visual, idx: i }, pr);
    else drawRealPlaceholder(g, W, H, lt, d, s.mediaQuery || s.kw || 'foto de archivo');
    if (captions && s.text) { const c = captionAt(sanitizeNarration(s.text), lt, d, 0.25, clips?.[i]?.duration); if (c) popCaption(g, W, H, c.words, c.active, c.pop, 0.74); }
    g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(8, 8, 214, 24); g.fillStyle = '#fff'; g.font = '700 12px system-ui'; g.textAlign = 'left'; g.fillText(`${i + 1}/${scenes.length} · ${s.visualType === 'real_media' ? '📷 Real' : '✏️ Monigote'} · ${EMOTION_LABEL[emo]}`, 14, 24);
  };
  const waveform = useMemo(() => { // picos de la locución real colocada en la línea de tiempo
    const N = 240, peaks = new Float32Array(N); if (!clips || !clips.some(Boolean) || !total) return null;
    clips.forEach((b, i) => { if (!b) return; const ch = b.getChannelData(0), a = Math.floor(((starts[i] + 0.25) / total) * N), z = Math.min(N, Math.ceil(((starts[i] + 0.25 + b.duration) / total) * N)); for (let k = a; k < z; k++) { const from = Math.floor(((k - a) / Math.max(1, z - a)) * ch.length), to = Math.floor(((k - a + 1) / Math.max(1, z - a)) * ch.length); let m = 0; for (let j = from; j < to; j += 8) m = Math.max(m, Math.abs(ch[j] ?? 0)); peaks[k] = Math.max(peaks[k], m); } });
    return peaks;
  }, [clips, starts, total]);
  const drawWave = (x: number) => { const c = wf.current, g = c?.getContext('2d'); if (!c || !g) return; g.clearRect(0, 0, c.width, c.height); const N = 240, bw = c.width / N;
    if (!waveform) { g.fillStyle = 'rgba(255,255,255,.35)'; g.font = '11px system-ui'; g.fillText('Genera la voz (paso 3) para ver la onda de la locución', 8, c.height / 2 + 4); }
    else for (let k = 0; k < N; k++) { g.fillStyle = k / N <= x / total ? '#FACC15' : 'rgba(255,255,255,.4)'; const hh = Math.max(1, waveform[k] * c.height * 0.95); g.fillRect(k * bw, (c.height - hh) / 2, Math.max(1, bw - 1), hh); }
    g.fillStyle = '#fff'; g.fillRect((x / total) * c.width - 1, 0, 2, c.height); };
  function stopAudio() { src.current.forEach((n) => { try { n.stop(); } catch { /* */ } }); src.current = []; }
  const startAudio = (from: number) => { stopAudio(); if (!clips?.some(Boolean)) return; try { ac.current ??= newAudioContext(); const a = ac.current!; void a.resume(); const now = a.currentTime;
    clips.forEach((b, i) => { if (!b) return; const at = starts[i] + 0.25 - from; const n = a.createBufferSource(); n.buffer = b; n.connect(a.destination); if (at >= 0) n.start(now + at); else if (-at < b.duration) n.start(now, -at); else return; src.current.push(n); }); } catch { /* sin audio */ } };
  useEffect(() => { draw(t); drawWave(t); }); // redibuja con cada cambio (arrastrar la barra, cambiar preset…)
  useEffect(() => {
    if (!playing) { stopAudio(); vis.current.forEach((v) => { if (v?.kind === 'video') (v.el as HTMLVideoElement).pause(); }); return; }
    t0.current = performance.now() - tr.current * 1000; startAudio(tr.current);
    const loop = () => { const x = (performance.now() - t0.current) / 1000; if (x >= total) { tr.current = 0; setT(0); setPlaying(false); return; } tr.current = x; setT(x); raf.current = requestAnimationFrame(loop); };
    raf.current = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf.current);
  }, [playing]); // eslint-disable-line
  const seek = (x: number) => { tr.current = x; setT(x); if (playing) { t0.current = performance.now() - x * 1000; startAudio(x); } };

  if (!scenes.length) return null; const cur = sceneAt(t);
  return (
    <div className="space-y-2" data-testid="storyboard-player">
      <div className="mx-auto w-[220px] overflow-hidden rounded-2xl border border-white/15 bg-black" style={{ aspectRatio: '9 / 16' }}><canvas ref={cv} width={W} height={H} className="h-full w-full" aria-label="Vista previa 9:16" /></div>
      <div className="flex items-center gap-2">
        <button onClick={() => setPlaying((p) => !p)} className="grid h-11 w-11 place-items-center rounded-full bg-brand text-white" aria-label={playing ? 'Pausar' : 'Reproducir'}>{playing ? <Pause size={18} /> : <Play size={18} />}</button>
        <input type="range" min={0} max={total} step={0.05} value={t} onChange={(e) => seek(+e.target.value)} className="flex-1" aria-label="Posición" />
        <span className="w-20 text-right text-xs tabular-nums text-zinc-400">{t.toFixed(1)} / {total.toFixed(1)} s</span>
      </div>
      <div className="flex h-10 gap-px overflow-hidden rounded-lg" role="list" aria-label="Línea de tiempo de escenas">
        {scenes.map((s, i) => { const e: EmotionTone = isEmotionTone(s.emotionTone) ? s.emotionTone : 'hook'; return (
          <button key={s.id} role="listitem" onClick={() => seek(starts[i])} title={`${i + 1} · ${durs[i].toFixed(1)} s · ${EMOTION_LABEL[e]}`} style={{ flex: durs[i], background: EMOTION_COLOR[e], opacity: i === cur ? 1 : 0.45 }} className="flex min-w-0 flex-col items-center justify-center text-[10px] font-bold leading-tight text-black"><span>{s.visualType === 'real_media' ? '📷' : '✏️'}</span><span>{durs[i].toFixed(1)}s</span></button>); })}
      </div>
      <canvas ref={wf} width={480} height={44} className="h-11 w-full rounded-lg bg-ink-700" aria-label="Onda de la locución" />
    </div>
  );
}
