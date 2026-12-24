// 📦 Bundle del reel híbrido: timeline.json + assets + voces + script FFmpeg + plantilla Remotion → edición y MP4 final en segundos.
import type { MScene, Project } from './project';
import { isEmotionTone, doodlePrompt, type EmotionTone } from './hybrid';
import { presetOf, styleBiblePrompt, type PresetId } from './styleBible';
import { drawDoodleScene, drawRealPlaceholder } from '../renderers/doodleRenderer';
import { kenBurns } from './compose';
import { makeZip } from './zip';
import { sanitizeNarration } from './text';

export interface BundleMedia { blob: Blob; kind: 'video' | 'image'; name?: string }
const pad = (n: number) => String(n + 1).padStart(2, '0');
const extOf = (b: Blob, kind: string) => (b.type.includes('png') ? 'png' : b.type.includes('webp') ? 'webp' : b.type.includes('jpeg') || b.type.includes('jpg') ? 'jpg' : kind === 'video' ? (b.type.includes('webm') ? 'webm' : 'mp4') : 'jpg');

/** Tiempos por palabra (misma regla que los subtítulos del reproductor y del render). */
export function wordTimes(text: string, d: number, voiceDur?: number, lead = 0.25) {
  const ws = text.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean); if (!ws.length) return [];
  const len = ws.map((w) => w.length + 1), tot = len.reduce((a, b) => a + b, 0); const span = Math.max(0.5, voiceDur && voiceDur > 0.2 ? voiceDur : d - lead - 0.45); let acc = 0;
  return ws.map((w, i) => { const s = lead + (acc / tot) * span; acc += len[i]; return { w, start: +s.toFixed(2), end: +(lead + (acc / tot) * span).toFixed(2) }; });
}
export function audioBufferToWav(b: AudioBuffer): Blob {
  const n = b.length, ch = 1, out = new DataView(new ArrayBuffer(44 + n * 2)); const w = (o: number, s: string) => { for (let i = 0; i < s.length; i++) out.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); out.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, ch, true); out.setUint32(24, b.sampleRate, true); out.setUint32(28, b.sampleRate * 2, true); out.setUint16(32, 2, true); out.setUint16(34, 16, true); w(36, 'data'); out.setUint32(40, n * 2, true);
  const d = new Float32Array(n); for (let c = 0; c < b.numberOfChannels; c++) { const x = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] += x[i] / b.numberOfChannels; }
  for (let i = 0; i < n; i++) out.setInt16(44 + i * 2, Math.max(-1, Math.min(1, d[i])) * 0x7fff, true);
  return new Blob([out.buffer], { type: 'audio/wav' });
}
const snapshot = (draw: (g: CanvasRenderingContext2D, w: number, h: number) => void): Promise<Blob> => new Promise((res, rej) => { const c = document.createElement('canvas'); c.width = 1080; c.height = 1920; const g = c.getContext('2d')!; draw(g, 1080, 1920); c.toBlob((b) => (b ? res(b) : rej(new Error('PNG'))), 'image/png'); });

const REMOTION = `// Plantilla Remotion (v4): npm i remotion @remotion/cli react react-dom · npx remotion render src/index.ts HybridReel out.mp4
import React from 'react';
import { AbsoluteFill, Audio, Img, OffthreadVideo, Sequence, interpolate, registerRoot, Composition, useCurrentFrame, useVideoConfig, staticFile } from 'remotion';
import timeline from './timeline.json';
const FPS = timeline.fps;
const Scene: React.FC<{ s: any }> = ({ s }) => {
  const f = useCurrentFrame(); const { durationInFrames } = useVideoConfig(); const p = f / durationInFrames;
  const zoom = interpolate(p, [0, 1], [s.motion.from.zoom, s.motion.to.zoom]); const tx = interpolate(p, [0, 1], [s.motion.from.px, s.motion.to.px]) * 20;
  const t = f / FPS; const active = s.captions.findIndex((w: any, i: number) => t >= w.start && (i === s.captions.length - 1 || t < s.captions[i + 1].start));
  const g0 = Math.floor(Math.max(0, active) / 4) * 4; const group = s.captions.slice(g0, g0 + 4);
  return (<AbsoluteFill style={{ background: '#000' }}>
    {s.asset && (s.assetKind === 'video' ? <OffthreadVideo src={staticFile(s.asset)} loop muted style={{ width: '100%', height: '100%', objectFit: 'cover', transform: 'scale(' + zoom + ') translateX(' + tx + 'px)' }} /> : <Img src={staticFile(s.asset)} style={{ width: '100%', height: '100%', objectFit: 'cover', transform: 'scale(' + zoom + ') translateX(' + tx + 'px)' }} />)}
    {s.voice && <Audio src={staticFile(s.voice)} />}
    <div style={{ position: 'absolute', left: 40, right: 40, top: '70%', textAlign: 'center', fontFamily: 'Montserrat, system-ui', fontWeight: 900, fontSize: 78, color: '#fff', textShadow: '0 4px 18px #000' }}>
      {group.map((w: any, i: number) => <span key={i} style={{ color: g0 + i === active ? '#FACC15' : '#fff', margin: '0 10px' }}>{w.w}</span>)}
    </div></AbsoluteFill>);
};
const Reel: React.FC = () => (<AbsoluteFill>{timeline.scenes.map((s: any) => (<Sequence key={s.index} from={Math.round(s.startSec * FPS)} durationInFrames={Math.max(1, Math.round(s.durationSec * FPS))}><Scene s={s} /></Sequence>))}</AbsoluteFill>);
registerRoot(() => <Composition id="HybridReel" component={Reel} width={timeline.width} height={timeline.height} fps={FPS} durationInFrames={Math.round(timeline.totalSec * FPS)} />);
`;

export async function buildHybridBundle(P: Project, scenes: MScene[], durs: number[], preset: PresetId, media: (i: number) => BundleMedia | null, clips: (AudioBuffer | null)[] | null): Promise<{ blob: Blob; name: string; missing: number }> {
  const pr = presetOf(preset); const files: { name: string; data: Blob | string }[] = []; let start = 0; let missing = 0; const out: any[] = []; const srt: string[] = []; const sh: string[] = [];
  const ts = (x: number) => { const h = Math.floor(x / 3600), m = Math.floor((x % 3600) / 60), s = x % 60; return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${s.toFixed(3).padStart(6, '0').replace('.', ',')}`; };
  for (let i = 0; i < scenes.length; i++) {
    const s = scenes[i], d = durs[i], emo: EmotionTone = isEmotionTone(s.emotionTone) ? s.emotionTone : 'hook'; const m = media(i); let asset: string | null = null, kind: 'video' | 'image' | null = null;
    if (m) { kind = m.kind; asset = `assets/scene-${pad(i)}.${extOf(m.blob, m.kind)}`; files.push({ name: asset, data: m.blob }); }
    else if (s.visualType === 'doodle_illustration') { kind = 'image'; asset = `assets/scene-${pad(i)}.png`; files.push({ name: asset, data: await snapshot((g, w, h) => drawDoodleScene(g, w, h, 1.6, d, { emotion: emo, text: s.text, prompt: s.visual, idx: i }, pr)) }); }
    else { missing++; kind = 'image'; asset = `assets/scene-${pad(i)}.png`; files.push({ name: asset, data: await snapshot((g, w, h) => drawRealPlaceholder(g, w, h, 0, d, s.mediaQuery || s.kw || '')) }); }
    let voice: string | null = null; const vb = clips?.[i]; if (vb) { voice = `voice/scene-${pad(i)}.wav`; files.push({ name: voice, data: audioBufferToWav(vb) }); }
    const text = sanitizeNarration(s.text); const caps = wordTimes(text, d, vb?.duration); const a = kenBurns(i, 0), b = kenBurns(i, 1);
    out.push({ index: i, startSec: +start.toFixed(2), endSec: +(start + d).toFixed(2), durationSec: +d.toFixed(2), narrationText: text, emotionTone: emo, visualType: s.visualType ?? 'real_media', imagePrompt: s.visualType === 'doodle_illustration' ? doodlePrompt(s, preset) : null, mediaQuery: s.visualType === 'real_media' ? s.mediaQuery ?? s.kw ?? null : null, asset, assetKind: kind, needsRealMedia: !m && s.visualType === 'real_media', motion: { type: kind === 'video' ? 'loop' : 'kenburns', from: a, to: b }, captions: caps, voice });
    for (let k = 0; k < caps.length; k += 4) { const g = caps.slice(k, k + 4); srt.push(`${srt.length + 1}\n${ts(start + g[0].start)} --> ${ts(start + g[g.length - 1].end)}\n${g.map((x) => x.w).join(' ')}\n`); }
    sh.push(`# Escena ${i + 1} (${emo}, ${s.visualType})`);
    if (kind === 'video') sh.push(`ffmpeg -y -stream_loop -1 -t ${d.toFixed(2)} -i "${asset}" -vf "scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30" -an -c:v libx264 -pix_fmt yuv420p seg_${pad(i)}.mp4`);
    else sh.push(`ffmpeg -y -loop 1 -t ${d.toFixed(2)} -i "${asset}" -vf "scale=2160:3840:force_original_aspect_ratio=increase,crop=2160:3840,zoompan=z='${i % 2 ? 'max(1.0,1.12-0.0007*on)' : 'min(1.12,1.0+0.0007*on)'}':d=${Math.round(d * 30)}:s=1080x1920:fps=30" -an -c:v libx264 -pix_fmt yuv420p seg_${pad(i)}.mp4`);
    start += d;
  }
  const timeline = { version: 1, generator: 'IG Agent Studio · Historia Híbrida', title: P.concept.title || P.script.topic || 'Reel', width: 1080, height: 1920, fps: 30, totalSec: +start.toFixed(2), styleBible: { preset, label: pr.label, prompt: styleBiblePrompt(pr), palette: { bg: pr.bg, line: pr.line, accent: pr.accent } }, scenes: out };
  files.unshift({ name: 'timeline.json', data: JSON.stringify(timeline, null, 2) }, { name: 'captions.srt', data: srt.join('\n') }, { name: 'remotion/HybridReel.tsx', data: REMOTION });
  const vo = out.filter((s) => s.voice);
  const concat = out.map((s) => `file 'seg_${pad(s.index)}.mp4'`).join('\n');
  const audio = vo.length ? `ffmpeg -y ${vo.map((s) => `-i "${s.voice}"`).join(' ')} -filter_complex "${vo.map((s, k) => `[${k}]adelay=${Math.round((s.startSec + 0.25) * 1000)}:all=1[a${k}]`).join(';')};${vo.map((_, k) => `[a${k}]`).join('')}amix=inputs=${vo.length}:normalize=0[aout]" -map "[aout]" voice_all.wav` : '# (sin voces en el bundle: genera la voz en la app antes de exportar para incluirlas)';
  files.push({ name: 'render.sh', data: `#!/usr/bin/env bash\n# Render del reel con FFmpeg (≈ segundos). Requiere ffmpeg con libx264 y libass.\nset -euo pipefail\ncd "$(dirname "$0")"\n${sh.join('\n')}\ncat > concat.txt <<'EOF'\n${concat}\nEOF\nffmpeg -y -f concat -safe 0 -i concat.txt -c copy video_raw.mp4\n${audio}\n${vo.length ? 'ffmpeg -y -i video_raw.mp4 -i voice_all.wav -vf "subtitles=captions.srt:force_style=\'FontName=Montserrat,Bold=1,FontSize=22,Alignment=2,MarginV=380,Outline=3\'" -c:v libx264 -pix_fmt yuv420p -c:a aac -shortest reel.mp4' : 'ffmpeg -y -i video_raw.mp4 -vf "subtitles=captions.srt:force_style=\'FontName=Montserrat,Bold=1,FontSize=22,Alignment=2,MarginV=380,Outline=3\'" -c:v libx264 -pix_fmt yuv420p reel.mp4'}\necho "Listo: reel.mp4"\n` });
  files.push({ name: 'prompts.txt', data: out.map((s) => `[Escena ${s.index + 1} · ${s.emotionTone} · ${s.visualType}]\n${s.visualType === 'doodle_illustration' ? s.imagePrompt : 'Buscar: ' + (s.mediaQuery ?? '')}\nLocución: ${s.narrationText}\n`).join('\n') });
  files.push({ name: 'LEEME.txt', data: `Bundle de Historia Híbrida (${out.length} escenas, ${timeline.totalSec}s, 9:16).\n\n• timeline.json — línea de tiempo completa (escenas, tiempos, palabras, prompts, movimiento).\n• assets/ — foto/clip de cada escena. Las ilustraciones de monigote son fotogramas PNG renderizados con el preset «${pr.label}»${missing ? `; ${missing} escena(s) real(es) aún no tienen foto/clip (marcadas needsRealMedia): sustituye assets/scene-XX.png por tu medio con el mismo nombre` : ''}.\n• voice/ — locuciones por escena (si se generaron).\n• captions.srt — subtítulos por grupos de 4 palabras.\n• render.sh — render con FFmpeg. remotion/HybridReel.tsx — plantilla Remotion que lee timeline.json.\n` });
  if (!files.some((f) => f.name.startsWith('voice/'))) void 0;
  const slug = (timeline.title as string).replace(/[^\p{L}\p{N}]+/gu, '_').slice(0, 28) || 'reel';
  return { blob: await makeZip(files), name: `hybrid_${slug}.zip`, missing };
}
