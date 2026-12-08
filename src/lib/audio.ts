import { newAudioContext } from './caps';
// Pistas de música procedurales (sin copyright, sin descargas) + mezcla con auto-ducking vía Web Audio.
export interface Track { id: string; name: string; bpm: number; notes: number[]; wave: OscillatorType; mood: string }
export const TRACKS: Track[] = [
  { id: 'chill', name: 'Chill Horizonte', bpm: 84, notes: [57, 60, 64, 67, 64, 60], wave: 'triangle', mood: 'Relajado' },
  { id: 'upbeat', name: 'Impulso Pop', bpm: 120, notes: [60, 64, 67, 72, 67, 64, 62, 65], wave: 'square', mood: 'Energético' },
  { id: 'cine', name: 'Épica Cinemática', bpm: 70, notes: [45, 52, 57, 60, 57, 52], wave: 'sawtooth', mood: 'Épico' },
  { id: 'lofi', name: 'Lo-Fi Tarde', bpm: 76, notes: [62, 65, 69, 72, 69, 65, 60, 64], wave: 'sine', mood: 'Suave' },
  { id: 'tech', name: 'Tech Pulse', bpm: 128, notes: [48, 48, 55, 48, 51, 48, 58, 55], wave: 'sawtooth', mood: 'Tecnológico' },
];
const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

export async function renderMusic(track: Track, seconds: number): Promise<AudioBuffer> {
  const sr = 44100, ctx = new OfflineAudioContext(2, Math.ceil(sr * (seconds + 0.5)), sr);
  const master = ctx.createGain(); master.gain.value = 0.5;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = track.wave === 'sine' ? 2200 : 1800; lp.Q.value = 0.7;
  master.connect(lp); lp.connect(ctx.destination);
  const beat = 60 / track.bpm, step = beat / 2; let i = 0;
  for (let t = 0; t < seconds; t += step, i++) {
    const n = track.notes[i % track.notes.length];
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = track.wave; o.frequency.value = hz(n + (Math.floor(i / track.notes.length) % 2 ? 0 : 0));
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.28, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + step * 1.9);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + step * 2);
    if (i % 8 === 0) { // pad grave
      const p = ctx.createOscillator(), pg = ctx.createGain(); p.type = 'sine'; p.frequency.value = hz(track.notes[0] - 12);
      pg.gain.setValueAtTime(0.0001, t); pg.gain.linearRampToValueAtTime(0.4, t + beat); pg.gain.linearRampToValueAtTime(0.0001, t + step * 8); p.connect(pg); pg.connect(master); p.start(t); p.stop(t + step * 8.2);
    }
    if (i % 2 === 0 && track.bpm > 100) { // bombo
      const k = ctx.createOscillator(), kg = ctx.createGain(); k.frequency.setValueAtTime(140, t); k.frequency.exponentialRampToValueAtTime(40, t + 0.15);
      kg.gain.setValueAtTime(0.5, t); kg.gain.exponentialRampToValueAtTime(0.001, t + 0.18); k.connect(kg); kg.connect(master); k.start(t); k.stop(t + 0.2);
    }
  }
  return ctx.startRendering();
}

export interface VoiceClip { buffer: AudioBuffer; at: number }
export interface MixHandle { stream: MediaStream; start: () => void; stop: () => void; ctx: AudioContext }

/** Mezcla música + locuciones con auto-ducking programado (baja la música mientras habla la voz). */
export function buildMix(music: AudioBuffer | null, voices: VoiceClip[], opts: { duck: boolean; duckLevel: number; musicVol: number; total: number }): MixHandle {
  const ctx = newAudioContext(); const dest = ctx.createMediaStreamDestination();
  const mg = ctx.createGain(); mg.gain.value = opts.musicVol; mg.connect(dest);
  let src: AudioBufferSourceNode | null = null; const voiceSrc: AudioBufferSourceNode[] = [];
  return {
    ctx, stream: dest.stream,
    start: () => {
      const t0 = ctx.currentTime + 0.1;
      if (music) { src = ctx.createBufferSource(); src.buffer = music; src.connect(mg); src.start(t0); }
      mg.gain.setValueAtTime(opts.musicVol, t0);
      for (const v of voices) {
        const s = ctx.createBufferSource(); s.buffer = v.buffer; const vg = ctx.createGain(); vg.gain.value = 1.0; s.connect(vg); vg.connect(dest); s.start(t0 + v.at); voiceSrc.push(s);
        if (opts.duck) {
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

/** Locución sintética de prueba (Web Audio): sílabas con formantes, una por palabra aprox. Sirve cuando no hay TTS en el dispositivo. */
export async function synthVoice(text: string, rate = 1): Promise<AudioBuffer> {
  const words = text.split(/\s+/).filter(Boolean); const per = 0.3 / Math.max(0.5, rate), total = Math.max(1, words.length * per + 0.4), sr = 44100;
  const ctx = new OfflineAudioContext(1, Math.ceil(sr * total), sr);
  words.forEach((w, i) => {
    let h = 0; for (const ch of w) h = (h * 31 + ch.charCodeAt(0)) % 997;
    const syl = Math.min(3, Math.max(1, Math.round(w.length / 3))), t0 = 0.1 + i * per, d = (per * 0.85) / syl;
    for (let s = 0; s < syl; s++) {
      const t = t0 + s * d, f0 = 105 + (h % 55) + (i % 3) * 12 - s * 6;
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f0, t); o.frequency.linearRampToValueAtTime(f0 * 0.92, t + d);
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 450 + ((h + s * 130) % 900); bp.Q.value = 3.5;
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.9, t + d * 0.2); g.gain.exponentialRampToValueAtTime(0.0001, t + d * 0.95);
      o.connect(bp); bp.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + d);
    }
  });
  return ctx.startRendering();
}
