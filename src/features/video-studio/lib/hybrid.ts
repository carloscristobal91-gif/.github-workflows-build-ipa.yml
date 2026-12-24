// 📖 Historia Híbrida: guion → storyboard de escenas de 3-5 s (imagen real / monigote) con emoción, prompt y consulta de medios.
import type { MScene } from './project';
import { presetOf, styleBiblePrompt, type PresetId } from './styleBible';

export type EmotionTone = 'hook' | 'nostalgia' | 'tension' | 'resolution';
export type HybridVisual = 'real_media' | 'doodle_illustration';
export const EMOTIONS: EmotionTone[] = ['hook', 'nostalgia', 'tension', 'resolution'];
export const EMOTION_LABEL: Record<EmotionTone, string> = { hook: '🎣 Gancho', nostalgia: '🕰️ Nostalgia', tension: '⚡ Tensión', resolution: '🌅 Resolución' };
export const EMOTION_COLOR: Record<EmotionTone, string> = { hook: '#f59e0b', nostalgia: '#a78bfa', tension: '#ef4444', resolution: '#22c55e' };
export const isEmotionTone = (x: unknown): x is EmotionTone => EMOTIONS.includes(x as EmotionTone);
export const isHybridVisual = (x: unknown): x is HybridVisual => x === 'real_media' || x === 'doodle_illustration';

const WPS = 2.6; // palabras por segundo a velocidad 1
const MIN_W = 8, MAX_W = 13; // ≈ 3-5 s de locución
const STOP = new Set('de la el los las un una unos unas y o en que con por para del al se su sus es era fue como más pero muy ya lo le les me mi tu te nos este esta eso esa ese sin sobre entre cuando donde todo toda cada hay'.split(' '));
const words = (t: string) => t.trim().split(/\s+/).filter(Boolean);

/** Parte un texto en trozos de MIN_W..MAX_W palabras respetando frases y comas. */
export function chunkNarration(text: string): string[] {
  const sents = text.replace(/\s+/g, ' ').trim().split(/(?<=[.!?…])\s+/).filter(Boolean); const pieces: string[] = [];
  for (const s of sents) {
    if (words(s).length <= MAX_W) { pieces.push(s); continue; }
    const parts = s.split(/(?<=[,;:])\s+/); let buf = '';
    for (const p of parts) { if (buf && words(buf + ' ' + p).length > MAX_W) { pieces.push(buf); buf = p; } else buf = buf ? buf + ' ' + p : p; }
    if (buf) pieces.push(buf);
  }
  const out: string[] = [];
  for (const p of pieces.flatMap((q) => { const w = words(q); if (w.length <= MAX_W + 2) return [q]; const r: string[] = []; for (let i = 0; i < w.length; i += MAX_W) r.push(w.slice(i, i + MAX_W).join(' ')); return r; })) {
    const last = out[out.length - 1]; if (last && words(last).length < MIN_W && words(last + ' ' + p).length <= MAX_W + 2) out[out.length - 1] = last + ' ' + p; else out.push(p);
  }
  if (out.length > 1 && words(out[out.length - 1]).length < 4) { const l = out.pop()!; out[out.length - 1] += ' ' + l; }
  return out;
}
export const queryFrom = (text: string) => words(text.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ')).filter((w) => w.length > 4 && !STOP.has(w)).slice(0, 3).join(' ') || 'recuerdo familiar';
const emotionAt = (i: number, n: number): EmotionTone => (i === 0 ? 'hook' : i === n - 1 ? 'resolution' : i / (n - 1) < 0.4 ? 'nostalgia' : i / (n - 1) < 0.8 ? 'tension' : 'resolution');
const EMO_DESC: Record<EmotionTone, string> = { hook: 'sorprendido, brazos en alto, boca abierta y signos de exclamación', nostalgia: 'pensativo y sonriente mirando hacia arriba con una mano en la barbilla', tension: 'encorvado, con las manos en la cabeza, gotas de sudor y líneas de estrés', resolution: 'aliviado y feliz, brazos en V, gran sonrisa y destellos' };
export const defaultImagePrompt = (text: string, emo: EmotionTone) => `El monigote protagonista, ${EMO_DESC[emo]}. Escena: ${text.replace(/\s+/g, ' ').trim().slice(0, 220)}`;
export const sceneSeconds = (s: MScene, rate = 1) => Math.min(5, Math.max(3, words(s.text).length / (WPS * rate) + 0.35));

/** Normaliza el guion a escenas de 3-5 s y rellena tipo visual, emoción, consulta de medios y prompt de ilustración (sin pisar lo que ya trae la IA). */
export function withHybrid(sc: MScene[], rate = 1): MScene[] {
  const out: MScene[] = [];
  for (const s of sc) {
    const parts = s.text ? chunkNarration(s.text) : [''];
    parts.forEach((p, k) => out.push({ ...s, id: k === 0 ? s.id : Math.random().toString(36).slice(2), text: p, visualType: k === 0 ? s.visualType : s.visualType ? (s.visualType === 'real_media' ? 'doodle_illustration' : 'real_media') : undefined, mediaQuery: k === 0 ? s.mediaQuery : undefined, visual: k === 0 ? s.visual : undefined, cat: k === 0 ? s.cat : 'text' }));
  }
  const cut = out.slice(0, 16); const n = cut.length;
  return cut.map((s, i) => {
    const emo = isEmotionTone(s.emotionTone) ? s.emotionTone : emotionAt(i, n); const vt: HybridVisual = isHybridVisual(s.visualType) ? s.visualType : i % 2 === 0 ? 'real_media' : 'doodle_illustration';
    const mq = (s.mediaQuery || s.kw || queryFrom(s.text)).slice(0, 80);
    return { ...s, visualStyle: 'hybrid_story', emotionTone: emo, visualType: vt, mediaQuery: mq, kw: vt === 'real_media' ? mq : s.kw, visual: s.visual?.trim() ? s.visual : defaultImagePrompt(s.text, emo), durationSec: +sceneSeconds(s, rate).toFixed(1) } as MScene;
  });
}

/** Prompt FINAL de una escena ilustrada: contenido de la escena + Style Bible bloqueada del preset elegido. */
export const doodlePrompt = (s: MScene, preset: PresetId) => `${(s.visual || defaultImagePrompt(s.text, isEmotionTone(s.emotionTone) ? s.emotionTone : 'hook')).trim()} ${styleBiblePrompt(presetOf(preset))}`;
