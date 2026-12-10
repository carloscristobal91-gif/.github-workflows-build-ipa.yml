// Mezcla final: locuciones decodificadas (AudioBuffer) colocadas en su marca exacta + música (tema procedural o archivo) con auto-ducking.
import { scheduleTheme, scheduleSfx, type MusicTheme, type SfxEv } from './thematicMusicEngine';

export interface VoiceWin { buffer: AudioBuffer; at: number }
export interface MixOpts { total: number; vol: number; theme: MusicTheme | null; musicFile: AudioBuffer | null; sceneStarts: number[]; duck: boolean; sfx?: SfxEv[]; sfxVol?: number }

/** Ducking suave: la música baja a ~12 % mientras habla la voz, sube a ~28 % en las transiciones y en el cierre (relativo a un volumen base del 22 %). */
export function applyDucking(p: AudioParam, t0: number, voices: VoiceWin[], o: { total: number; vol: number; duck: boolean }) {
  const base = o.vol, speak = o.duck ? base * (0.12 / 0.22) : base, swell = o.duck ? Math.min(1, base * (0.28 / 0.22)) : base;
  p.setValueAtTime(0, t0); p.linearRampToValueAtTime(swell, t0 + 0.8); // arranque suave
  const w = [...voices].sort((a, b) => a.at - b.at);
  w.forEach((v, i) => {
    const a = t0 + v.at, b = a + v.buffer.duration; p.setTargetAtTime(speak, Math.max(t0 + 0.8, a - 0.15), 0.1);
    const nextA = i + 1 < w.length ? t0 + w[i + 1].at : t0 + o.total - 0.7;
    if (nextA - b > 0.25) { p.setTargetAtTime(swell, b + 0.05, 0.14); p.setTargetAtTime(base, Math.min(b + 0.6, nextA - 0.2), 0.2); }
  });
  p.setTargetAtTime(0, t0 + o.total - 0.8, 0.25); // fade-out final
}

/** Conecta música (archivo o tema) a `dest` con su envolvente de ducking. Sirve para AudioContext y OfflineAudioContext. */
export function addMusic(c: BaseAudioContext, dest: AudioNode, voices: VoiceWin[], o: MixOpts, t0 = 0) {
  if (o.vol <= 0 || (!o.theme && !o.musicFile)) return;
  const mg = c.createGain(); mg.connect(dest); applyDucking(mg.gain, t0, voices, o);
  if (o.musicFile) { const s = c.createBufferSource(); s.buffer = o.musicFile; s.loop = true; s.connect(mg); s.start(t0); s.stop(t0 + o.total + 0.1); }
  else if (o.theme) scheduleTheme(c, mg, o.theme, o.total, t0);
}

/** Efectos de sonido (whoosh, trueno, cerrojo, sting) a un volumen sutil, independiente del ducking de la música. */
export function addSfx(c: BaseAudioContext, dest: AudioNode, o: { sfx?: SfxEv[]; sfxVol?: number; theme?: MusicTheme | null }, t0 = 0) { if (o.sfx?.length && (o.sfxVol ?? 1) > 0) scheduleSfx(c, dest, o.sfx, o.theme ?? null, o.sfxVol ?? 1, t0); }

/** Render offline determinista de TODA la pista de audio (voces + música) a 48 kHz estéreo. */
export async function renderMixOffline(voices: VoiceWin[], o: MixOpts, sampleRate = 48000): Promise<AudioBuffer> {
  const len = Math.ceil(o.total * sampleRate), OAC = (window as any).OfflineAudioContext || (window as any).webkitOfflineAudioContext;
  const c: OfflineAudioContext = new OAC(2, len, sampleRate); const master = c.createGain(); master.connect(c.destination);
  for (const v of voices) { const s = c.createBufferSource(); s.buffer = v.buffer; const g = c.createGain(); g.gain.value = 1; s.connect(g); g.connect(master); s.start(v.at); }
  addMusic(c, master, voices, o, 0); addSfx(c, master, o, 0);
  return c.startRendering();
}
