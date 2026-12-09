// 📊 Infografía & Diagramas: listas de pasos que aparecen en el compás, barras horizontales, líneas de tiempo y matrices pros/contras.
import { graphicFor } from '../lib/visual';
import { card, clamp, compareCards, editorialBg, editorialHeader, editorialTheme, ease, progressDots, rr, spring, SANS, SERIF, wrap, type Area, type EdOpts, type EdScene, type EdTheme } from './claudeEditorialRenderer';

type G = CanvasRenderingContext2D;
/** Instante de aparición del elemento i de n, repartido por la duración real de la escena (sigue el compás de la narración). */
const reveal = (i: number, n: number, d: number) => 0.55 + (i * Math.max(0.55, d - 1.9)) / Math.max(1, n);

function checklist(g: G, a: Area, t: number, d: number, th: EdTheme, u: number, items: string[]) {
  const n = items.length, rh = Math.min(a.h / n - 14 * u, 150 * u), gap = (a.h - rh * n) / Math.max(1, n - 1);
  items.forEach((txt, i) => {
    const at = reveal(i, n, d), k = spring(t, at), y = a.y + i * (rh + Math.min(gap, 24 * u)); card(g, a.x, y, a.w, rh, th, u, k, i === n - 1);
    g.save(); g.globalAlpha = clamp(k * 1.5); const cx = a.x + 56 * u, cy = y + rh / 2; g.fillStyle = th.acc; g.beginPath(); g.arc(cx, cy, 30 * u, 0, 7); g.fill(); g.fillStyle = th.dark ? '#0F1117' : '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `800 ${32 * u}px ${SANS}`; g.fillText(String(i + 1), cx, cy + 1 * u);
    const ck = ease((t - at - 0.5) / 0.3); if (ck > 0) { g.strokeStyle = th.ok; g.lineWidth = 7 * u; g.lineCap = 'round'; g.lineJoin = 'round'; const bx = a.x + a.w - 70 * u; g.beginPath(); g.moveTo(bx - 18 * u, cy); g.lineTo(bx - 4 * u, cy + 14 * u * ck); if (ck > 0.5) g.lineTo(bx - 4 * u + 28 * u * (ck - 0.5) * 2, cy + 14 * u - 40 * u * (ck - 0.5) * 2 * 0.7); g.stroke(); }
    g.fillStyle = th.ink; g.textAlign = 'left'; g.font = `700 ${38 * u}px ${SANS}`; const ln = wrap(g, txt, a.w - 230 * u, 2); ln.forEach((l, j) => g.fillText(l, a.x + 110 * u, cy + (j - (ln.length - 1) / 2) * 46 * u)); g.restore();
  });
}
function bars(g: G, a: Area, t: number, d: number, th: EdTheme, u: number, data: { label: string; value: number }[]) {
  const n = data.length, max = Math.max(...data.map((b) => b.value)), rh = Math.min(a.h / n, 150 * u); card(g, a.x, a.y, a.w, a.h * 0.96, th, u, spring(t, 0.15));
  data.forEach((b, i) => { const at = reveal(i, n, d) * 0.7, p = ease((t - at) / 0.9), y = a.y + 34 * u + i * ((a.h * 0.96 - 68 * u) / n), bw = (a.w - 80 * u) * (b.value / max); g.save(); g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.globalAlpha = clamp(p * 3); g.fillStyle = th.mute; g.font = `700 ${28 * u}px ${SANS}`; g.fillText(b.label.toUpperCase().slice(0, 22), a.x + 40 * u, y + 28 * u);
    g.fillStyle = th.dark ? 'rgba(255,255,255,0.08)' : 'rgba(30,29,26,0.07)'; rr(g, a.x + 40 * u, y + 40 * u, a.w - 80 * u, 38 * u, 19 * u); g.fill(); g.fillStyle = i % 2 ? th.acc2 : th.acc; rr(g, a.x + 40 * u, y + 40 * u, Math.max(38 * u, bw * p), 38 * u, 19 * u); g.fill();
    g.fillStyle = th.ink; g.font = `800 ${32 * u}px ${SANS}`; g.textAlign = 'right'; const v = b.value * p; g.fillText(Number.isInteger(b.value) ? Math.round(v).toLocaleString('es-ES') : v.toFixed(1).replace('.', ','), a.x + a.w - 40 * u, y + 28 * u); g.restore(); void rh; });
}
function timeline(g: G, a: Area, t: number, d: number, th: EdTheme, u: number, items: { label: string; detail?: string }[]) {
  const n = items.length, x = a.x + 64 * u, step = (a.h - 90 * u) / Math.max(1, n - 1); const prog = ease((t - 0.3) / Math.max(1.2, d - 2));
  g.save(); g.strokeStyle = th.border; g.lineWidth = 6 * u; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, a.y + 40 * u); g.lineTo(x, a.y + 40 * u + step * (n - 1)); g.stroke(); g.strokeStyle = th.acc; g.beginPath(); g.moveTo(x, a.y + 40 * u); g.lineTo(x, a.y + 40 * u + step * (n - 1) * prog); g.stroke(); g.restore();
  items.forEach((it, i) => { const at = reveal(i, n, d) * 0.9, k = spring(t, at), y = a.y + 40 * u + i * step; g.save(); g.globalAlpha = clamp(k * 1.5); g.fillStyle = th.card; g.strokeStyle = th.acc; g.lineWidth = 6 * u; g.beginPath(); g.arc(x, y, 22 * u * Math.max(0.2, k), 0, 7); g.fill(); g.stroke(); g.fillStyle = th.acc; g.beginPath(); g.arc(x, y, 8 * u, 0, 7); g.fill();
    g.translate((1 - Math.min(1, k)) * 40 * u, 0); g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillStyle = th.acc; g.font = `800 ${34 * u}px ${SANS}`; g.fillText(it.label.toUpperCase(), x + 56 * u, y - 18 * u); g.fillStyle = th.ink; g.font = `600 ${34 * u}px ${SANS}`; wrap(g, it.detail || '', a.w - 160 * u, 2).forEach((l, j) => g.fillText(l, x + 56 * u, y + 24 * u + j * 40 * u)); g.restore(); });
}
export type InfComp = 'checklist' | 'bars' | 'timeline' | 'proscons';
export function pickInfographic(s: EdScene, idx: number): InfComp {
  const gd = graphicFor({ text: s.text ?? '', title: s.title, graphicData: s.graphicData }), c = s.graphicData?.component, t = `${s.title} ${s.text}`;
  if (c === 'checklist' || c === 'bars' || c === 'timeline') return c; if (c === 'compare') return 'proscons';
  if (s.graphicData?.bars) return 'bars'; if (s.graphicData?.timeline) return 'timeline'; if (s.graphicData?.checklistItems) return 'checklist'; if (s.graphicData?.comparisonLeft && s.graphicData?.comparisonRight) return 'proscons';
  if (/pros|contras|ventaja|desventaja|mito|realidad|\bvs\b|frente a|pero\b/i.test(t) && gd.comparisonLeft) return 'proscons'; if (gd.bars && /%|millones|mil\b|veces/.test(t)) return 'bars';
  if (/\b(1[5-9]\d\d|20\d\d)\b|historia|a[ñn]os|despu[eé]s|luego|cronolog/i.test(t) && gd.timeline) return 'timeline'; if (gd.checklistItems) return idx % 3 === 2 && gd.timeline ? 'timeline' : 'checklist'; return gd.timeline ? 'timeline' : 'checklist';
}
export function drawInfographic(g: G, w: number, h: number, t: number, d: number, s: EdScene, o: EdOpts) {
  const u = Math.min(w, h) / 1080, th = editorialTheme(s.mood, s.focus), gd = graphicFor({ text: s.text ?? '', title: s.title, graphicData: s.graphicData }); g.save();
  editorialBg(g, w, h, t, th, u, o.idx + 1); const yb = editorialHeader(g, w, h, t, th, u, s.title, s.sub || 'Infografía'); const top = Math.max(yb + 36 * u, h * 0.255); const a: Area = { x: w * 0.07, y: top, w: w * 0.86, h: Math.max(h * 0.66 - top, h * 0.3) };
  const c = pickInfographic(s, o.idx);
  if (c === 'bars' && gd.bars) bars(g, a, t, d, th, u, gd.bars);
  else if (c === 'timeline' && gd.timeline) timeline(g, a, t, d, th, u, gd.timeline);
  else if (c === 'proscons' && gd.comparisonLeft && gd.comparisonRight) compareCards(g, a, t, th, u, gd.comparisonLeft, gd.comparisonRight, true);
  else checklist(g, a, t, d, th, u, gd.checklistItems ?? [s.title || 'Idea clave', (s.sub || 'Siguiente paso')]);
  progressDots(g, w, h, th, u, o.idx, o.total); g.restore(); void SERIF;
}
