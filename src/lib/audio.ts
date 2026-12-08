import { newAudioContext } from './caps';
// Mezcla de locuciones + música elegida por el usuario (archivo) con auto-ducking vía Web Audio. Sin generación sintética.
export interface VoiceClip { buffer: AudioBuffer; at: number }
export interface MixHandle { stream: MediaStream; start: () => void; stop: () => void; ctx: AudioContext; ended: (maxMs?: number) => Promise<void> }

/** Mezcla música + locuciones con auto-ducking programado (baja la música mientras habla la voz). */
export function buildMix(music: AudioBuffer | null, voices: VoiceClip[], opts: { duck: boolean; duckLevel: number; musicVol: number; total: number }): MixHandle {
  const ctx = newAudioContext(); const dest = ctx.createMediaStreamDestination();
  const mg = ctx.createGain(); mg.gain.value = opts.musicVol; mg.connect(dest);
  let src: AudioBufferSourceNode | null = null; const voiceSrc: AudioBufferSourceNode[] = [];
  let pending = voices.length; let doneEnd!: () => void; const endedP = new Promise<void>((r) => { doneEnd = r; }); if (!pending) doneEnd();
  return {
    ctx, stream: dest.stream,
    ended: (maxMs = 4000) => Promise.race([endedP, new Promise<void>((r) => setTimeout(r, maxMs))]),
    start: () => {
      const t0 = ctx.currentTime + 0.1;
      if (music) { src = ctx.createBufferSource(); src.buffer = music; src.loop = true; src.connect(mg); src.start(t0); }
      mg.gain.setValueAtTime(opts.musicVol, t0);
      for (const v of voices) {
        const s = ctx.createBufferSource(); s.buffer = v.buffer; const vg = ctx.createGain(); vg.gain.value = 1.0; s.connect(vg); vg.connect(dest); s.onended = () => { if (--pending <= 0) doneEnd(); }; s.start(t0 + v.at); voiceSrc.push(s);
        if (opts.duck && music) {
          const a = t0 + v.at, b = a + v.buffer.duration;
          mg.gain.setTargetAtTime(opts.musicVol * opts.duckLevel, Math.max(t0, a - 0.15), 0.12);
          mg.gain.setTargetAtTime(opts.musicVol, b + 0.1, 0.35);
        }
      }
      mg.gain.setTargetAtTime(0, t0 + opts.total - 0.7, 0.25); // fade-out final
    },
    stop: () => { try { src?.stop(); voiceSrc.forEach((s) => s.stop()); } catch { /* */ } ctx.close(); },
  };
}

export async function decode(blob: Blob): Promise<AudioBuffer> {
  const ctx = newAudioContext(); const b = await ctx.decodeAudioData(await blob.arrayBuffer()); ctx.close(); return b;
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
