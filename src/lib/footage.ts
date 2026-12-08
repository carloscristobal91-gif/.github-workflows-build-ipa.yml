// Obtención de metraje por escena: IA generativa (Fal/Replicate) → Pexels → Pixabay → local.
import { getSettings, hasAIVideo } from './settings';
import { ApiError } from './log';
import { aiVideoClip, downloadBlob, localKeywords, stockClip, type Ratio } from './providers';

export type Eng = 'ai' | 'pexels' | 'pixabay' | 'local';
export const ENG_LABEL: Record<Eng, string> = { ai: 'IA Cloud', pexels: 'Pexels HD', pixabay: 'Pixabay', local: 'Local (gráficos Canvas)' };

/** Cadena de motores de metraje según claves y preferencia (IA de pago → Pexels → Pixabay → local). */
export function engineChain(): Eng[] {
  const s = getSettings(); const c: Eng[] = []; const cloud = s.mode === 'cloud';
  if (s.footage === 'local') return ['local'];
  if (cloud && hasAIVideo() && (s.footage === 'auto' || s.footage === 'ai')) c.push('ai');
  if (cloud && s.pexelsKey && s.footage !== 'pixabay') c.push('pexels');
  if (cloud && s.pixabayKey) c.push('pixabay');
  c.push('local'); return c;
}
export async function pool<T>(items: T[], n: number, fn: (x: T, i: number) => Promise<void>) {
  let k = 0, first: unknown = null;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { for (;;) { const i = k++; if (i >= items.length) return; try { await fn(items[i], i); } catch (e) { first ??= e; } } }));
  if (first) throw first;
}
export interface Clip { blob: Blob; engine: string; kind: 'video' | 'image' }
/** Descarga (o genera) un clip para una escena con el motor indicado. `used` evita repetir el mismo clip en varias escenas. */
export async function fetchClip(eng: Exclude<Eng, 'local'>, q: { query: string; prompt: string; idea?: string }, ratio: Ratio, used: Set<string>, onStatus?: (s: string) => void): Promise<Clip> {
  let url = '', engine = '', kind: 'video' | 'image' = 'video';
  if (eng === 'ai') { const r = await aiVideoClip(q.prompt, ratio, onStatus); url = r.url; engine = r.engine; }
  else {
    let hit = null as Awaited<ReturnType<typeof stockClip>>; let any = null as typeof hit;
    for (const query of [...new Set([q.query, localKeywords(q.query), q.query.split(' ')[0], localKeywords(q.idea ?? q.query)])]) { for (let sk = 0; sk < 3 && !hit; sk++) { const h = await stockClip(eng, query, ratio, sk); if (h) { any ??= h; if (!used.has(h.url)) hit = h; } } if (hit) break; }
    hit ??= any; // si todo lo encontrado ya se usó en otra escena, se reutiliza antes que fallar
    if (!hit) throw new ApiError('empty', `${ENG_LABEL[eng]}: sin resultados para «${q.query}»`, undefined, ENG_LABEL[eng]);
    used.add(hit.url); url = hit.url; engine = hit.engine; kind = hit.kind;
  }
  return { blob: await downloadBlob(url, ENG_LABEL[eng]), engine, kind };
}
