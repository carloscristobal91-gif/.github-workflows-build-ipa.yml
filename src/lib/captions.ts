import { PALETTES } from './blocks';
import { drawCaption } from './blockRender';
import type { Seg } from './apiClient';

export const SUB_STYLES = ['Karaoke', 'Caja resaltada', 'Contorno grueso', 'Pop por palabra', 'Cuadro mecanografiado'];

export interface CapItem { start: number; end: number; words: string[]; active: number }

/** Segmentos → elementos de subtítulo dinámicos (una "palabra activa" por tramo). */
export function toCapItems(segs: Seg[], style: number, maxItems = 90): CapItem[] {
  const total = segs.reduce((a, s) => a + s.text.split(/\s+/).filter(Boolean).length, 0);
  const perWord = total <= maxItems;
  const out: CapItem[] = [];
  for (const s of segs) {
    const ws = s.text.split(/\s+/).filter(Boolean); if (!ws.length) continue;
    const size = style === 3 ? 1 : 3;
    for (let i = 0; i < ws.length; i += size) {
      const chunk = ws.slice(i, i + size);
      const a = s.start + ((s.end - s.start) * i) / ws.length, b = s.start + ((s.end - s.start) * (i + chunk.length)) / ws.length;
      if (perWord && style !== 3) chunk.forEach((_, k) => out.push({ start: a + ((b - a) * k) / chunk.length, end: a + ((b - a) * (k + 1)) / chunk.length, words: chunk, active: k }));
      else out.push({ start: a, end: b, words: chunk, active: style === 3 ? 0 : -1 });
    }
  }
  return out;
}

export function capBand(w: number, h: number) { const bh = Math.round(Math.min(h * 0.5, w * 0.55)); return { bh, y: Math.round(h * 0.7 - bh / 2) }; }
export async function capPNG(item: CapItem, w: number, h: number, style: number, pal = 6): Promise<Uint8Array> {
  const { bh } = capBand(w, h); const c = document.createElement('canvas'); c.width = w; c.height = bh;
  drawCaption(c.getContext('2d')!, w, bh, item.words, item.active, PALETTES[pal], style, 1, 0.5);
  return new Uint8Array(await (await new Promise<Blob>((r) => c.toBlob((b) => r(b!), 'image/png'))).arrayBuffer());
}
export async function textPNG(text: string, w: number, h: number, pos: 'top' | 'corner'): Promise<{ png: Uint8Array; x: number; y: number }> {
  const c = document.createElement('canvas'); const px = Math.round(w * (pos === 'top' ? 0.07 : 0.035));
  const x2 = c.getContext('2d')!; x2.font = `800 ${px}px Inter, system-ui, sans-serif`;
  const tw = Math.min(w * 0.94, Math.ceil(x2.measureText(text).width + px)); c.width = tw; c.height = Math.round(px * 1.6);
  const g = c.getContext('2d')!; g.font = `800 ${px}px Inter, system-ui, sans-serif`; g.textBaseline = 'middle'; g.textAlign = 'center';
  if (pos === 'top') { g.lineJoin = 'round'; g.lineWidth = px * 0.2; g.strokeStyle = '#000'; g.strokeText(text, tw / 2, c.height / 2); g.fillStyle = '#fff'; } else { g.globalAlpha = 0.7; g.fillStyle = '#fff'; g.shadowColor = '#000'; g.shadowBlur = 6; }
  g.fillText(text, tw / 2, c.height / 2);
  const png = new Uint8Array(await (await new Promise<Blob>((r) => c.toBlob((b) => r(b!), 'image/png'))).arrayBuffer());
  return { png, x: pos === 'top' ? Math.round((w - tw) / 2) : Math.round(w - tw - w * 0.03), y: pos === 'top' ? Math.round(h * 0.08) : Math.round(h - c.height - h * 0.03) };
}

export function parseSRT(s: string): Seg[] {
  const out: Seg[] = []; const tm = (x: string) => { const m = x.trim().match(/(\d+):(\d+):(\d+)[,.](\d+)/); return m ? +m[1] * 3600 + +m[2] * 60 + +m[3] + +m[4] / 1000 : 0; };
  for (const b of s.replace(/\r/g, '').split(/\n\n+/)) {
    const l = b.split('\n').filter(Boolean); const i = l.findIndex((x) => x.includes('-->')); if (i < 0) continue;
    const [a, c] = l[i].split('-->'); out.push({ start: tm(a), end: tm(c), text: l.slice(i + 1).join(' ') });
  }
  return out;
}
export function toSRT(segs: Seg[]): string {
  const f = (t: number) => { const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = Math.floor(t % 60), ms = Math.round((t % 1) * 1000); return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(ms).padStart(3, '0')}`; };
  return segs.map((s, i) => `${i + 1}\n${f(s.start)} --> ${f(s.end)}\n${s.text}\n`).join('\n');
}
/** Modo local (sin STT): reparte el texto pegado sobre los tramos con voz detectados. */
export function syncText(text: string, speech: [number, number][], dur: number): Seg[] {
  const words = text.split(/\s+/).filter(Boolean); if (!words.length) return [];
  const sp = speech.length ? speech : [[0, dur] as [number, number]];
  const tot = sp.reduce((a, s) => a + (s[1] - s[0]), 0); const segs: Seg[] = []; let wi = 0;
  sp.forEach(([a, b], i) => {
    const n = i === sp.length - 1 ? words.length - wi : Math.round((words.length * (b - a)) / tot); const part = words.slice(wi, wi + n); wi += n;
    for (let k = 0; k < part.length; k += 6) { const sl = part.slice(k, k + 6); segs.push({ start: a + ((b - a) * k) / part.length, end: a + ((b - a) * (k + sl.length)) / part.length, text: sl.join(' ') }); }
  });
  return segs;
}
