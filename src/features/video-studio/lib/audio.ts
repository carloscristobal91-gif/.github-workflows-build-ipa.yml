import { newAudioContext } from './caps';
import { addMusic, addSfx } from '../audio/mixer';
import type { MusicTheme } from '../audio/thematicMusicEngine';
// Mezcla de locuciones + música elegida por el usuario (archivo) con auto-ducking vía Web Audio. Sin generación sintética.
export interface VoiceClip { buffer: AudioBuffer; at: number }
export interface MixHandle { stream: MediaStream; start: () => void; stop: () => void; ctx: AudioContext; ended: (maxMs?: number) => Promise<void> }

/** Mezcla en tiempo real (vista previa / respaldo MediaRecorder): voces + música (archivo o tema procedural) con auto-ducking. */
export function buildMix(music: AudioBuffer | null, voices: VoiceClip[], opts: { duck: boolean; duckLevel: number; musicVol: number; total: number; theme?: MusicTheme | null; sfx?: import('../audio/thematicMusicEngine').SfxEv[] }): MixHandle {
  const ctx = newAudioContext(); const dest = ctx.createMediaStreamDestination();
  const voiceSrc: AudioBufferSourceNode[] = [];
  let pending = voices.length; let doneEnd!: () => void; const endedP = new Promise<void>((r) => { doneEnd = r; }); if (!pending) doneEnd();
  return {
    ctx, stream: dest.stream,
    ended: (maxMs = 4000) => Promise.race([endedP, new Promise<void>((r) => setTimeout(r, maxMs))]),
    start: () => {
      const t0 = ctx.currentTime + 0.1; // reloj real del AudioContext
      addMusic(ctx, dest, voices, { total: opts.total, vol: opts.musicVol, theme: opts.theme ?? null, musicFile: music, sceneStarts: [], duck: opts.duck }, t0); addSfx(ctx, dest, { sfx: opts.sfx, theme: opts.theme ?? null }, t0);
      for (const v of voices) {
        const s = ctx.createBufferSource(); s.buffer = v.buffer; const vg = ctx.createGain(); vg.gain.value = 1.0; s.connect(vg); vg.connect(dest); s.onended = () => { if (--pending <= 0) doneEnd(); }; s.start(t0 + v.at); voiceSrc.push(s);
      }
    },
    stop: () => { try { voiceSrc.forEach((s) => s.stop()); } catch { /* */ } ctx.close(); },
  };
}

export async function decode(blob: Blob): Promise<AudioBuffer> {
  const ctx = newAudioContext(); const b = await ctx.decodeAudioData((await blob.arrayBuffer()).slice(0)); ctx.close(); return b; // slice(0): decodeAudioData desconecta el ArrayBuffer; la duración real sale de AudioBuffer.duration
}

/** Detecta tramos con voz (RMS por ventanas). Devuelve segmentos [inicio, fin] a conservar. */
export async function speechSegments(blob: Blob, thresholdDb = -38, minSilence = 0.45, pad = 0.1): Promise<{ segs: [number, number][]; duration: number }> {
  const buf = await decode(blob);
  const ch = buf.getChannelData(0), win = Math.floor(buf.sampleRate * 0.03), thr = Math.pow(10, thresholdDb / 20);
  const loud: boolean[] = [];
  for (let i = 0; i + win < ch.length; i += win) { let s = 0; for (let j = 0; j < win; j += 4) s += ch[i + j] * ch[i + j]; loud.push(Math.sqrt(s / (win / 4)) > thr); }
  const dt = win / buf.sampleRate, segs: [number, number][] = []; let st = -1, last = -1;
  loud.forEach((l, i) => {
    if (l) { if (st < 0) st = i; last = i; }
    else if (st >= 0 && (i - last) * dt >= minSilence) { segs.push([Math.max(0, st * dt - pad), Math.min(buf.duration, (last + 1) * dt + pad)]); st = -1; }
  });
  if (st >= 0) segs.push([Math.max(0, st * dt - pad), Math.min(buf.duration, (last + 1) * dt + pad)]);
  const merged: [number, number][] = [];
  for (const s of segs) { const p = merged[merged.length - 1]; if (p && s[0] - p[1] < 0.05) p[1] = s[1]; else merged.push([...s]); }
  return { segs: merged, duration: buf.duration };
}

/** Cambia el tono (factor `p`, 0,85–1,15) remuestreando el AudioBuffer; para conservar la velocidad, pide al motor speed/p. */
export function applyPitch(b: AudioBuffer, p: number): AudioBuffer {
  if (Math.abs(p - 1) < 0.015) return b; const n = Math.max(1, Math.floor(b.length / p)); const ctx = newAudioContext(); const out = ctx.createBuffer(b.numberOfChannels, n, b.sampleRate); ctx.close();
  for (let c = 0; c < b.numberOfChannels; c++) { const src = b.getChannelData(c), dst = out.getChannelData(c); for (let i = 0; i < n; i++) { const x = i * p, i0 = Math.floor(x), f = x - i0; dst[i] = (src[i0] ?? 0) * (1 - f) + (src[i0 + 1] ?? src[i0] ?? 0) * f; } }
  return out;
}
