// Sintetizador procedural de música de fondo (Web Audio API, sin dependencias). Programa TODAS las notas por adelantado, de forma determinista,
// así funciona igual con AudioContext (vista previa/directo) y con OfflineAudioContext (exportación MP4 determinista).
export type Mood = 'telenovela_drama' | 'horror_suspense' | 'mystery_lore' | 'epic_action' | 'tech_explainer' | 'warm_inspiring' | 'upbeat_trivia';
export type MusicTheme = 'telenovela_drama' | 'horror_suspense' | 'mystery_lore' | 'epic_action' | 'tech_explainer' | 'warm_inspiring';
export const MOODS: Mood[] = ['telenovela_drama', 'horror_suspense', 'mystery_lore', 'epic_action', 'tech_explainer', 'warm_inspiring', 'upbeat_trivia'];
export const THEMES: MusicTheme[] = ['telenovela_drama', 'horror_suspense', 'mystery_lore', 'epic_action', 'tech_explainer', 'warm_inspiring'];
export const THEME_LABEL: Record<MusicTheme, string> = { telenovela_drama: 'Telenovela / guitarra', horror_suspense: 'Terror / suspense', mystery_lore: 'Misterio / historia', epic_action: 'Épica / acción', tech_explainer: 'Tecnología / ciencia', warm_inspiring: 'Cálida / inspiradora' };
export const MOOD_LABEL: Record<Mood, string> = { telenovela_drama: 'Drama de telenovela', horror_suspense: 'Terror y suspense', mystery_lore: 'Misterio y lore', epic_action: 'Acción épica', warm_inspiring: 'Cálido e inspirador', upbeat_trivia: 'Ágil y curioso', tech_explainer: 'Tecnología y ciencia' };
export const isMood = (x: unknown): x is Mood => MOODS.includes(x as Mood);
export const themeForMood = (m: Mood): MusicTheme => (m === 'upbeat_trivia' ? 'tech_explainer' : m);

const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
function prng(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

interface X { c: BaseAudioContext; out: AudioNode; verb: AudioNode; noise: AudioBuffer; r: () => number }
interface ToneOpts { type?: OscillatorType; f: number; t: number; dur: number; vol: number; a?: number; r?: number; lp?: number; det?: number; send?: number }

function tone(x: X, o: ToneOpts) {
  const { c } = x, osc = c.createOscillator(), g = c.createGain(); osc.type = o.type ?? 'sine'; osc.frequency.value = o.f; if (o.det) osc.detune.value = o.det;
  const a = o.a ?? 0.01, r = o.r ?? 0.2; g.gain.setValueAtTime(0, o.t); g.gain.linearRampToValueAtTime(o.vol, o.t + a); g.gain.setValueAtTime(o.vol, Math.max(o.t + a, o.t + o.dur)); g.gain.setTargetAtTime(0, o.t + o.dur, r / 3);
  let node: AudioNode = osc; if (o.lp) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; osc.connect(f); node = f; }
  node.connect(g); g.connect(x.out); if (o.send) { const s = c.createGain(); s.gain.value = o.send; g.connect(s); s.connect(x.verb); }
  osc.start(o.t); osc.stop(o.t + o.dur + r + 0.1);
}
function noiseHit(x: X, t: number, dur: number, vol: number, hp: number) {
  const { c } = x, s = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter(); s.buffer = x.noise; f.type = 'highpass'; f.frequency.value = hp;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(f); f.connect(g); g.connect(x.out); s.start(t, x.r() * 0.5, dur + 0.05);
}
function thump(x: X, t: number, vol: number, f0 = 110, f1 = 42, len = 0.22) {
  const { c } = x, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len * 0.5);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(g); g.connect(x.out); o.start(t); o.stop(t + len + 0.05);
}
function bell(x: X, f: number, t: number, vol: number) { tone(x, { f, t, dur: 0.05, vol, a: 0.005, r: 3.2, send: 0.9 }); tone(x, { f: f * 2.76, t, dur: 0.03, vol: vol * 0.35, a: 0.004, r: 1.6, send: 0.9 }); tone(x, { f: f * 5.4, t, dur: 0.02, vol: vol * 0.12, a: 0.003, r: 0.8, send: 0.8 }); }
function rhodes(x: X, f: number, t: number, dur: number, vol: number) {
  tone(x, { f, t, dur, vol, a: 0.008, r: 1.4, lp: 2400, send: 0.35 }); tone(x, { f: f * 2, t, dur: dur * 0.4, vol: vol * 0.45, a: 0.004, r: 0.5, lp: 3000, send: 0.3 }); tone(x, { f: f * 4.01, t, dur: 0.08, vol: vol * 0.18, a: 0.002, r: 0.15 });
}
function chordPad(x: X, notes: number[], t: number, dur: number, vol: number, lp: number, type: OscillatorType = 'sawtooth', a = 0.8, r = 1.2) {
  for (const n of notes) for (const d of [-7, 7]) tone(x, { type, f: mtof(n), t, dur, vol: vol / 2, a, r, lp, det: d, send: 0.25 });
}

function reverbIR(c: BaseAudioContext, r: () => number) {
  const len = Math.floor(c.sampleRate * 2.2), ir = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (r() * 2 - 1) * Math.pow(1 - i / len, 2.4); }
  return ir;
}

/** Programa el tema durante `duration` s a partir de `t0` y devuelve el nodo de salida (ya conectado a `dest`). Mismo resultado en tiempo real y offline. */
export function scheduleTheme(c: BaseAudioContext, dest: AudioNode, theme: MusicTheme, duration: number, t0 = 0): GainNode {
  const r = prng(theme.length * 7919 + 13), out = c.createGain(), verb = c.createConvolver(), vg = c.createGain();
  out.gain.value = 1; verb.buffer = reverbIR(c, r); vg.gain.value = 0.6; verb.connect(vg); vg.connect(out); out.connect(dest);
  const nb = c.createBuffer(1, c.sampleRate, c.sampleRate), nd = nb.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = r() * 2 - 1;
  const bus = c.createGain(); bus.gain.value = 1; bus.connect(out);
  const x: X = { c, out: bus, verb, noise: nb, r }; const end = t0 + duration;
  if (theme === 'horror_suspense') {
    // drone grave + pad oscuro + campanas dispersas en menor + pulso de tensión
    tone(x, { f: 55, t: t0, dur: duration, vol: 0.3, a: 2, r: 2, lp: 160 }); tone(x, { f: 55.5, t: t0, dur: duration, vol: 0.22, a: 2, r: 2, lp: 160 }); tone(x, { type: 'sawtooth', f: 27.5, t: t0, dur: duration, vol: 0.12, a: 3, r: 2, lp: 90 });
    for (let t = t0, k = 0; t < end; t += 8, k++) chordPad(x, k % 2 ? [45, 48, 51, 52] : [45, 48, 52, 53], t, 9, 0.13, 420, 'sawtooth', 3, 3);
    const sc = [69, 72, 76, 70, 67, 71]; for (let t = t0 + 1.2; t < end - 1; t += 2.2 + r() * 2.4) bell(x, mtof(sc[Math.floor(r() * sc.length)]), t, 0.1);
    for (let t = t0 + 0.5, k = 0; t < end; t += 1.8, k++) thump(x, t, 0.1 + Math.min(0.1, k * 0.004), 70, 38, 0.4);
  } else if (theme === 'telenovela_drama') {
    // acordes pasionales en La menor (cadencia andaluza), arpegios de guitarra de nylon y cuerdas que respiran
    const beat = 60 / 84, ch = [[57, 60, 64], [55, 59, 62], [53, 57, 60], [52, 56, 59]], bass = [45, 43, 41, 40];
    for (let t = t0, k = 0; t < end; t += beat * 4, k++) { const c0 = ch[k % 4];
      chordPad(x, c0.map((n) => n + 12), t, beat * 4 + 0.8, 0.11, 1500, 'sawtooth', 1.4, 1.6); tone(x, { f: mtof(bass[k % 4]), t, dur: beat * 3.6, vol: 0.13, a: 0.05, r: 0.6, lp: 240 });
      const pat = [0, 1, 2, 1, 2, 1, 0, 2]; for (let i = 0; i < 8; i++) { const nn = c0[pat[i]] + 12 + (i === 7 ? 12 : 0), tt = t + i * beat / 2; tone(x, { type: 'triangle', f: mtof(nn), t: tt, dur: 0.05, vol: 0.1, a: 0.004, r: 0.55, lp: 3400, send: 0.35 }); tone(x, { type: 'sawtooth', f: mtof(nn), t: tt, dur: 0.03, vol: 0.025, a: 0.003, r: 0.3, lp: 2200 }); }
      if (k % 2 === 1) for (const n of [c0[2] + 24]) tone(x, { type: 'sine', f: mtof(n), t: t + beat * 2, dur: beat * 1.6, vol: 0.05, a: 0.4, r: 0.9, send: 0.5 });
    }
    for (let t = t0 + beat * 3.5; t < end; t += beat * 8) thump(x, t, 0.1, 90, 45, 0.3);
  } else if (theme === 'mystery_lore') {
    const beat = 60 / 70, ch = [[50, 53, 57], [46, 50, 53], [43, 46, 50], [45, 49, 52]];
    for (let t = t0, k = 0; t < end; t += beat * 4, k++) { const c0 = ch[k % 4]; chordPad(x, c0, t, beat * 4 + 1.2, 0.16, 1100, 'sawtooth', 1, 1.4); tone(x, { f: mtof(c0[0] - 12), t, dur: beat * 4, vol: 0.12, a: 0.4, r: 0.8, lp: 220 }); }
    for (let t = t0 + beat, i = 0; t < end; t += beat / 2, i++) { const c0 = ch[Math.floor((t - t0) / (beat * 4)) % 4]; tone(x, { type: 'triangle', f: mtof(c0[[0, 1, 2, 1][i % 4]] + 12), t, dur: 0.3, vol: 0.06, a: 0.01, r: 0.4, send: 0.5 }); }
    for (let t = t0 + 0.6; t < end; t += 1.7) { thump(x, t, 0.14, 80, 40, 0.2); thump(x, t + 0.28, 0.09, 80, 40, 0.2); }
  } else if (theme === 'epic_action') {
    const beat = 60 / 110, roots = [33, 29, 36, 31], pat = [0, 0, 0, 3, 0, 0, 7, 5];
    for (let t = t0, k = 0; t < end; t += beat * 4, k++) { const root = roots[k % 4]; chordPad(x, [root + 12, root + 19, root + 24], t, beat * 4, 0.16, 1000, 'sawtooth', 0.15, 0.4);
      for (let i = 0; i < 8; i++) tone(x, { type: 'sawtooth', f: mtof(root + pat[i]), t: t + i * beat / 2, dur: beat / 2 * 0.85, vol: 0.17, a: 0.01, r: 0.1, lp: 320 }); }
    for (let t = t0, i = 0; t < end; t += beat, i++) { thump(x, t, 0.24, 130, 46, 0.24); if (i % 2) thump(x, t, 0.06, 200, 120, 0.1); noiseHit(x, t + beat / 2, 0.06, 0.045, 7000); }
  } else if (theme === 'tech_explainer') {
    const beat = 60 / 100, ch = [[52, 55, 59, 62], [48, 52, 55, 59], [43, 47, 50, 55], [50, 54, 57, 62]], pent = [64, 67, 69, 71, 74, 76];
    for (let t = t0, k = 0; t < end; t += beat * 4, k++) chordPad(x, ch[k % 4], t, beat * 4, 0.16, 1300, 'triangle', 0.3, 0.8);
    for (let t = t0, i = 0; t < end; t += beat / 4, i++) if ([0, 3, 6, 8, 11, 14].includes(i % 16)) tone(x, { type: 'triangle', f: mtof(pent[Math.floor(r() * pent.length)]), t, dur: 0.1, vol: 0.075, a: 0.004, r: 0.18, lp: 3200, send: 0.3 });
    for (let t = t0, i = 0; t < end; t += beat, i++) { thump(x, t, 0.11, 90, 50, 0.18); noiseHit(x, t + beat / 2, 0.04, 0.025, 8000); }
  } else {
    const beat = 60 / 80, ch = [[60, 64, 67, 71], [57, 60, 64, 67], [53, 57, 60, 64], [55, 59, 62, 64]], bs = [36, 33, 29, 31];
    for (let t = t0, k = 0; t < end; t += beat * 4, k++) { ch[k % 4].forEach((n, i) => rhodes(x, mtof(n), t + i * 0.045, beat * 3.6, 0.07)); rhodes(x, mtof(ch[k % 4][2] + 12), t + beat * 2, beat * 1.8, 0.04); tone(x, { f: mtof(bs[k % 4]), t, dur: beat * 3.5, vol: 0.14, a: 0.05, r: 0.5, lp: 200 }); }
    for (let t = t0; t < end; t += 0.37) if (r() < 0.35) noiseHit(x, t, 0.02, 0.006, 3000);
  }
  return out;
}

/** Vista previa breve (3 s por defecto) con AudioContext real. Devuelve una función para detenerla. */
export function previewTheme(theme: MusicTheme, secs = 3, vol = 0.22): () => void {
  const AC = (window as any).AudioContext || (window as any).webkitAudioContext, ac: AudioContext = new AC(); const m = ac.createGain();
  m.gain.setValueAtTime(0, ac.currentTime); m.gain.linearRampToValueAtTime(Math.min(1, vol * 2.5), ac.currentTime + 0.15); m.gain.setValueAtTime(Math.min(1, vol * 2.5), ac.currentTime + secs - 0.5); m.gain.linearRampToValueAtTime(0, ac.currentTime + secs);
  m.connect(ac.destination); scheduleTheme(ac, m, theme, secs + 1, ac.currentTime + 0.05); void ac.resume();
  const id = window.setTimeout(() => { try { ac.close(); } catch { /* */ } }, secs * 1000 + 600);
  return () => { clearTimeout(id); try { ac.close(); } catch { /* */ } };
}

// ---------------------------------------------------------------- Efectos de sonido cinematográficos (sintetizados; mismo resultado en vivo y offline)
export type SfxKind = 'whoosh' | 'thunder' | 'lock' | 'sting' | 'pop';
export interface SfxEv { at: number; kind: SfxKind }
/** Programa efectos sutiles (whoosh de transición, trueno suave, click metálico de cerrojo, sting dramático) a partir de t0. `theme` ajusta el sting. */
export function scheduleSfx(c: BaseAudioContext, dest: AudioNode, events: SfxEv[], theme: MusicTheme | null, vol = 1, t0 = 0) {
  if (!events.length) return; const r = prng(90210), n = Math.floor(c.sampleRate * 2.5), nb = c.createBuffer(1, n, c.sampleRate), nd = nb.getChannelData(0); for (let i = 0; i < n; i++) nd[i] = r() * 2 - 1;
  const out = c.createGain(); out.gain.value = 0.55 * vol; out.connect(dest);
  const noise = (t: number, dur: number, type: BiquadFilterType, f0: number, f1: number, v: number, a = 0.01, q = 0.8) => { const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = nb; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(f); f.connect(g); g.connect(out); s.start(t, r() * 0.8, dur + 0.05); };
  const osc = (t: number, type: OscillatorType, f0: number, f1: number, dur: number, v: number, a = 0.005, lp = 0) => { const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); let node: AudioNode = o; if (lp) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; o.connect(f); node = f; } node.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.05); };
  for (const e of events) {
    const t = t0 + e.at;
    if (e.kind === 'pop') { osc(t, 'sine', 420, 980, 0.07, 0.5, 0.002); osc(t + 0.012, 'triangle', 1250, 760, 0.05, 0.18, 0.002); noise(t, 0.03, 'bandpass', 2600, 2600, 0.22, 0.002, 1.2); }
    else if (e.kind === 'whoosh') { noise(t, 0.42, 'bandpass', 500, 3800, 0.6, 0.14, 1.2); noise(t + 0.2, 0.3, 'bandpass', 3800, 700, 0.25, 0.02, 1.0); }
    else if (e.kind === 'thunder') { noise(t, 2.1, 'lowpass', 260, 50, 0.9, 0.08, 0.6); noise(t + 0.35, 1.4, 'lowpass', 180, 45, 0.55, 0.1, 0.6); osc(t, 'sine', 62, 30, 1.8, 0.5, 0.05); }
    else if (e.kind === 'lock') { noise(t, 0.035, 'highpass', 4200, 4200, 0.6, 0.002, 0.7); osc(t, 'square', 2300, 1500, 0.05, 0.12, 0.002, 4000); osc(t + 0.01, 'sine', 140, 70, 0.14, 0.35, 0.003); noise(t + 0.13, 0.04, 'highpass', 3200, 3200, 0.5, 0.002, 0.7); osc(t + 0.13, 'square', 1700, 1000, 0.06, 0.1, 0.002, 3500); osc(t + 0.14, 'sine', 100, 55, 0.2, 0.4, 0.003); }
    else {
      const tn = theme === 'telenovela_drama'; const A = tn ? [52, 59, 64, 71] : [40, 46, 52, 58]; const B = tn ? [53, 60, 65, 72] : [41, 47, 53, 59];
      for (const [hit, notes, dur] of [[0, A, 0.55], [0.5, B, 1.4]] as [number, number[], number][]) for (const m of notes) { osc(t + hit, 'sawtooth', mtof(m), mtof(m) * 0.995, dur, 0.1, 0.02, tn ? 1500 : 900); osc(t + hit, 'triangle', mtof(m + 12), mtof(m + 12), dur, 0.05, 0.02, 2200); }
      osc(t, 'sine', 90, 38, 0.5, 0.5, 0.004); osc(t + 0.5, 'sine', 80, 34, 0.7, 0.5, 0.004); noise(t, 0.2, 'bandpass', 1800, 900, 0.08, 0.004);
    }
  }
}
