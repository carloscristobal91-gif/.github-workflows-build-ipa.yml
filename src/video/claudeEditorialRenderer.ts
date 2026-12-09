// ✨ Claude Editorial: motion graphics limpios (papel cálido u obsidiana), componentes con física de muelle y tipografía cinética.
// Determinista: solo depende de t. Usado también por Infografía (kit compartido).
import { graphicFor, type GraphicData } from '../lib/visual';

type G = CanvasRenderingContext2D;
export interface EdTheme { dark: boolean; bg: string; ink: string; acc: string; acc2: string; card: string; border: string; mute: string; ok: string; bad: string }
export const PAPER: EdTheme = { dark: false, bg: '#F5F2EB', ink: '#1E1D1A', acc: '#D97757', acc2: '#B4553A', card: '#FFFFFF', border: 'rgba(30,29,26,0.13)', mute: '#6B675F', ok: '#4E8F6A', bad: '#C4523E' };
export const OBSIDIAN: EdTheme = { dark: true, bg: '#0F1117', ink: '#F8FAFC', acc: '#818CF8', acc2: '#38BDF8', card: '#171A23', border: 'rgba(248,250,252,0.12)', mute: '#94A3B8', ok: '#34D399', bad: '#FB7185' };
/** Paleta editorial: obsidiana para tecnología, misterio, terror o acción; papel cálido para el resto. */
export const editorialTheme = (mood = '', focus = ''): EdTheme => (['horror_suspense', 'mystery_lore', 'tech_explainer', 'epic_action'].includes(mood) || focus === 'ficcion' ? OBSIDIAN : PAPER);
export const SERIF = 'Georgia, "Iowan Old Style", "Times New Roman", serif', SANS = 'Inter, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const ease = (x: number) => { x = clamp(x); return x * x * (3 - 2 * x); };
/** Muelle subamortiguado: 0 → ~1 con ligero rebote. */
export const spring = (t: number, delay = 0, k = 1) => { const x = (t - delay) * k; return x <= 0 ? 0 : 1 - Math.exp(-6 * x) * Math.cos(11 * x); };
export const rr = (g: G, x: number, y: number, w: number, h: number, r: number) => { r = Math.min(r, w / 2, h / 2); g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
export function wrap(g: G, text: string, maxW: number, maxLines: number): string[] { const ws = text.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean), out: string[] = []; let cur = ''; for (const w of ws) { const t = cur ? cur + ' ' + w : w; if (g.measureText(t).width > maxW && cur) { out.push(cur); cur = w; } else cur = t; } if (cur) out.push(cur); if (out.length > maxLines) { out.length = maxLines; out[maxLines - 1] = out[maxLines - 1].replace(/[.,;:\s]*$/, '') + '…'; } return out; }
export function card(g: G, x: number, y: number, w: number, h: number, th: EdTheme, u: number, k = 1, accent = false) {
  g.save(); g.translate(x + w / 2, y + h / 2); g.scale(k, k); g.globalAlpha = clamp(k * 1.4); g.translate(-w / 2, -h / 2);
  g.shadowColor = th.dark ? 'rgba(0,0,0,0.5)' : 'rgba(60,40,20,0.14)'; g.shadowBlur = 28 * u; g.shadowOffsetY = 10 * u; g.fillStyle = th.card; rr(g, 0, 0, w, h, 26 * u); g.fill(); g.shadowColor = 'transparent';
  g.strokeStyle = accent ? th.acc : th.border; g.lineWidth = (accent ? 3 : 1.5) * u; g.stroke(); g.restore();
}
/** Fondo: color sólido + (obsidiana) rejilla de puntos / (papel) grano suave y círculo de acento. */
export function editorialBg(g: G, w: number, h: number, t: number, th: EdTheme, u: number, seed = 0) {
  g.fillStyle = th.bg; g.fillRect(0, 0, w, h);
  if (th.dark) { g.fillStyle = 'rgba(248,250,252,0.09)'; const s = 54 * u, ox = (t * 6 * u) % s; for (let x = -s + ox; x < w + s; x += s) for (let y = -s; y < h + s; y += s) { g.beginPath(); g.arc(x, y + ((t * 3 * u) % s), 1.7 * u, 0, 7); g.fill(); } const gl = g.createRadialGradient(w * 0.85, h * 0.1, 0, w * 0.85, h * 0.1, w * 0.8); gl.addColorStop(0, 'rgba(129,140,248,0.22)'); gl.addColorStop(1, 'rgba(129,140,248,0)'); g.fillStyle = gl; g.fillRect(0, 0, w, h); }
  else { const gl = g.createRadialGradient(w * (0.15 + (seed % 3) * 0.3), h * 0.08, 0, w * 0.5, h * 0.1, w * 0.9); gl.addColorStop(0, 'rgba(217,119,87,0.16)'); gl.addColorStop(1, 'rgba(217,119,87,0)'); g.fillStyle = gl; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(30,29,26,0.045)'; g.lineWidth = 1 * u; const s = 72 * u; for (let x = 0; x < w; x += s) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } }
}
/** Cabecera editorial: chip de etiqueta + titular serif con revelado palabra a palabra. Devuelve la y inferior del bloque. */
export function editorialHeader(g: G, w: number, h: number, t: number, th: EdTheme, u: number, title: string, chip: string): number {
  const x0 = w * 0.07, maxW = w * 0.86, cy = h * 0.075; const k = spring(t, 0.05);
  g.save(); g.globalAlpha = clamp(k * 1.5); g.font = `700 ${24 * u}px ${SANS}`; const label = (chip || 'Idea').toUpperCase().slice(0, 28); const tw = g.measureText(label).width + 26 * u + 30 * u;
  g.fillStyle = th.dark ? 'rgba(129,140,248,0.16)' : 'rgba(217,119,87,0.14)'; rr(g, x0, cy - 24 * u, tw, 48 * u, 24 * u); g.fill(); g.fillStyle = th.acc; g.beginPath(); g.arc(x0 + 24 * u, cy, 7 * u, 0, 7); g.fill(); g.fillStyle = th.dark ? th.acc2 : th.acc2; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(label, x0 + 42 * u, cy + 1 * u); g.restore();
  let fs = 74 * u; g.font = `700 ${fs}px ${SERIF}`; let lines = wrap(g, title, maxW, 2); while (lines.length >= 2 && lines.some((l) => g.measureText(l).width > maxW) && fs > 40 * u) { fs *= 0.92; g.font = `700 ${fs}px ${SERIF}`; lines = wrap(g, title, maxW, 2); }
  const sp = g.measureText(' ').width * 1.05; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; let wi = 0; const y0 = h * 0.075 + 70 * u + fs * 0.75;
  lines.forEach((ln, li) => { let x = x0; for (const wd of ln.split(' ')) { const a = ease((t - 0.18 - wi * 0.07) / 0.35); g.save(); g.globalAlpha = a; g.fillStyle = th.ink; g.fillText(wd, x, y0 + li * fs * 1.12 + (1 - a) * fs * 0.35); g.restore(); x += g.measureText(wd).width + sp; wi++; } });
  const ul = ease((t - 0.5) / 0.5); g.fillStyle = th.acc; g.fillRect(x0, y0 + (lines.length - 1) * fs * 1.12 + fs * 0.28, Math.min(maxW * 0.22, 190 * u) * ul, 7 * u);
  return y0 + (lines.length - 1) * fs * 1.12 + fs * 0.28 + 7 * u;
}
export function progressDots(g: G, w: number, h: number, th: EdTheme, u: number, idx: number, total: number) { const n = Math.min(total, 8), dw = 14 * u, gap = 8 * u, x0 = w / 2 - (n * (dw + gap)) / 2 + gap / 2; for (let i = 0; i < n; i++) { g.fillStyle = i === idx % n ? th.acc : th.dark ? 'rgba(255,255,255,0.22)' : 'rgba(30,29,26,0.18)'; rr(g, x0 + i * (dw + gap), h * 0.965, i === idx % n ? dw * 1.8 : dw, 6 * u, 3 * u); g.fill(); } }
export interface Area { x: number; y: number; w: number; h: number }

// ---------------------------------------------------------------- metáforas geométricas
export type Metaphor = 'brain' | 'hourglass' | 'rocket' | 'lock' | 'coffee' | 'gamepad' | 'bulb';
export const pickMetaphor = (txt: string, hint = ''): Metaphor => { const t = `${hint} ${txt}`.toLowerCase(); return /cerebro|mente|neur|\bia\b|inteligencia|memoria|pens|sue[ñn]/.test(t) ? 'brain' : /tiempo|reloj|enfoque|h[aá]bito|minuto|hora|d[ií]a|paciencia|esper/.test(t) ? 'hourglass' : /crec|cohete|lanz|negocio|[eé]xito|venta|empez|proyecto|escal|meta/.test(t) ? 'rocket' : /seguro|candado|privacidad|proteg|secreto|clave|miedo|puerta|cerr/.test(t) ? 'lock' : /caf[eé]|taza|desayuno|barista/.test(t) ? 'coffee' : /juego|gamer|videojuego|consola|jugar|mando/.test(t) ? 'gamepad' : 'bulb'; };
export function drawMetaphor(g: G, kind: Metaphor, cx: number, cy: number, s: number, t: number, th: EdTheme) {
  g.save(); g.translate(cx, cy); g.lineCap = 'round'; g.lineJoin = 'round'; const lw = s * 0.045; g.lineWidth = lw; g.strokeStyle = th.ink; g.fillStyle = th.acc; const p = ease(t / 0.9), bob = Math.sin(t * 2) * s * 0.012;
  switch (kind) {
    case 'brain': { g.translate(0, bob); for (const sd of [-1, 1]) { g.fillStyle = sd < 0 ? th.acc : th.acc2; g.beginPath(); g.arc(sd * s * 0.17, -s * 0.12, s * 0.2, 0, 7); g.arc(sd * s * 0.23, s * 0.08, s * 0.17, 0, 7); g.arc(sd * s * 0.12, s * 0.2, s * 0.15, 0, 7); g.fill(); } g.beginPath(); g.moveTo(0, -s * 0.32); g.lineTo(0, s * 0.34); g.stroke(); for (let i = 0; i < 6; i++) { const a = i * 1.05 + t * 1.5, f = (Math.sin(t * 5 + i * 2) + 1) / 2; g.globalAlpha = 0.25 + f * 0.75; g.beginPath(); g.moveTo(Math.cos(a) * s * 0.42, Math.sin(a) * s * 0.42); g.lineTo(Math.cos(a) * s * 0.52, Math.sin(a) * s * 0.52); g.stroke(); } g.globalAlpha = 1; break; }
    case 'hourglass': { const hw = s * 0.28, hh = s * 0.42, fill = ((t * 0.18) % 1); g.beginPath(); g.moveTo(-hw, -hh); g.lineTo(hw, -hh); g.lineTo(0, 0); g.closePath(); g.moveTo(-hw, hh); g.lineTo(hw, hh); g.lineTo(0, 0); g.closePath(); g.stroke(); g.fillStyle = th.acc; g.beginPath(); g.moveTo(-hw * (1 - fill) * 0.8, -hh * 0.85 + hh * 0.7 * fill); g.lineTo(hw * (1 - fill) * 0.8, -hh * 0.85 + hh * 0.7 * fill); g.lineTo(0, -hh * 0.1); g.closePath(); g.fill(); g.beginPath(); g.moveTo(-hw * 0.7 * fill, hh); g.lineTo(hw * 0.7 * fill, hh); g.lineTo(0, hh - hh * 0.75 * fill); g.closePath(); g.fill(); g.strokeStyle = th.acc; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, hh * 0.85); g.stroke(); break; }
    case 'rocket': { const up = Math.sin(t * 2) * s * 0.02 - p * s * 0.02; g.translate(0, up); g.rotate(0.6); g.fillStyle = th.card; g.beginPath(); g.moveTo(0, -s * 0.42); g.quadraticCurveTo(s * 0.2, -s * 0.15, s * 0.14, s * 0.22); g.lineTo(-s * 0.14, s * 0.22); g.quadraticCurveTo(-s * 0.2, -s * 0.15, 0, -s * 0.42); g.fill(); g.stroke(); g.fillStyle = th.acc; g.beginPath(); g.arc(0, -s * 0.1, s * 0.07, 0, 7); g.fill(); g.stroke(); g.beginPath(); g.moveTo(-s * 0.14, s * 0.1); g.lineTo(-s * 0.26, s * 0.28); g.lineTo(-s * 0.14, s * 0.22); g.moveTo(s * 0.14, s * 0.1); g.lineTo(s * 0.26, s * 0.28); g.lineTo(s * 0.14, s * 0.22); g.fill(); g.stroke(); const fl = 0.7 + 0.3 * Math.sin(t * 24); g.fillStyle = th.acc2; g.beginPath(); g.moveTo(-s * 0.08, s * 0.24); g.quadraticCurveTo(0, s * (0.24 + 0.3 * fl), s * 0.08, s * 0.24); g.fill(); break; }
    case 'lock': { const open = 1 - ease((t - 0.3) / 0.6); g.strokeStyle = th.ink; g.beginPath(); g.arc(0, -s * 0.08 - open * s * 0.1, s * 0.2, Math.PI, 0); g.lineTo(s * 0.2, -s * 0.02 - open * s * 0.1 * 0); g.moveTo(-s * 0.2, -s * 0.08 - open * s * 0.1); g.lineTo(-s * 0.2, 0); g.stroke(); g.fillStyle = th.acc; rr(g, -s * 0.3, 0, s * 0.6, s * 0.4, s * 0.06); g.fill(); g.stroke(); g.fillStyle = th.card; g.beginPath(); g.arc(0, s * 0.17, s * 0.05, 0, 7); g.fill(); g.fillRect(-s * 0.012, s * 0.17, s * 0.024, s * 0.1); break; }
    case 'coffee': { g.fillStyle = th.card; g.beginPath(); g.moveTo(-s * 0.26, -s * 0.06); g.lineTo(s * 0.26, -s * 0.06); g.quadraticCurveTo(s * 0.24, s * 0.3, 0, s * 0.3); g.quadraticCurveTo(-s * 0.24, s * 0.3, -s * 0.26, -s * 0.06); g.fill(); g.stroke(); g.beginPath(); g.arc(s * 0.3, s * 0.08, s * 0.1, -1.4, 1.4); g.stroke(); g.fillStyle = th.acc; g.beginPath(); g.ellipse(0, -s * 0.06, s * 0.26, s * 0.045, 0, 0, 7); g.fill(); g.strokeStyle = th.acc; for (let i = -1; i <= 1; i++) { g.beginPath(); for (let y = 0; y <= 1; y += 0.1) g.lineTo(i * s * 0.1 + Math.sin(y * 6 + t * 3 + i) * s * 0.03, -s * 0.12 - y * s * 0.28); g.stroke(); } g.strokeStyle = th.ink; g.beginPath(); g.moveTo(-s * 0.36, s * 0.36); g.lineTo(s * 0.36, s * 0.36); g.stroke(); break; }
    case 'gamepad': { const pr = 1 + Math.sin(t * 6) * 0.08; g.fillStyle = th.acc; rr(g, -s * 0.4, -s * 0.2, s * 0.8, s * 0.4, s * 0.17); g.fill(); g.stroke(); g.fillStyle = th.card; g.fillRect(-s * 0.26, -s * 0.03, s * 0.16, s * 0.06); g.fillRect(-s * 0.21, -s * 0.08, s * 0.06, s * 0.16); for (const [x, y, k] of [[0.2, -0.06, 1], [0.28, 0.02, pr], [0.12, 0.02, 1], [0.2, 0.09, 1]] as [number, number, number][]) { g.beginPath(); g.arc(s * x, s * y, s * 0.04 * k, 0, 7); g.fill(); } break; }
    default: { g.translate(0, bob); const gl = 0.5 + 0.5 * Math.sin(t * 3); g.fillStyle = th.dark ? `rgba(56,189,248,${0.12 + gl * 0.12})` : `rgba(217,119,87,${0.12 + gl * 0.12})`; g.beginPath(); g.arc(0, -s * 0.06, s * 0.42, 0, 7); g.fill(); g.fillStyle = th.acc; g.beginPath(); g.arc(0, -s * 0.1, s * 0.22, 0, 7); g.fill(); g.stroke(); g.fillStyle = th.card; rr(g, -s * 0.11, s * 0.1, s * 0.22, s * 0.14, s * 0.03); g.fill(); g.stroke(); for (let i = 0; i < 8; i++) { const a = i * 0.785; g.beginPath(); g.moveTo(Math.cos(a) * s * 0.3, -s * 0.1 + Math.sin(a) * s * 0.3); g.lineTo(Math.cos(a) * s * 0.38, -s * 0.1 + Math.sin(a) * s * 0.38); g.stroke(); } }
  }
  g.restore();
}

// ---------------------------------------------------------------- componentes
function statCard(g: G, a: Area, t: number, th: EdTheme, u: number, gd: GraphicData) {
  const k = spring(t, 0.25); card(g, a.x, a.y + a.h * 0.04, a.w, a.h * 0.9, th, u, k, true); const raw = gd.statValue ?? '—'; const m = raw.match(/^([^\d]*)([\d.,]+)(.*)$/); let shown = raw;
  if (m) { const numStr = m[2], dec = /[.,]\d{1,2}$/.test(numStr) ? numStr.split(/[.,]/).pop()!.length : 0; const val = parseFloat(numStr.replace(/\.(?=\d{3}\b)/g, '').replace(',', '.')); if (Number.isFinite(val)) { const v = val * ease((t - 0.35) / 1.1); shown = m[1] + (dec ? v.toFixed(dec).replace('.', ',') : Math.round(v).toLocaleString('es-ES')) + m[3]; } }
  g.save(); g.textAlign = 'center'; g.textBaseline = 'middle'; let fs = Math.min(a.h * 0.42, 260 * u); g.font = `800 ${fs}px ${SERIF}`; while (g.measureText(shown).width > a.w * 0.86 && fs > 40 * u) { fs *= 0.93; g.font = `800 ${fs}px ${SERIF}`; }
  g.translate(a.x + a.w / 2, a.y + a.h * 0.4); g.scale(0.9 + 0.1 * k, 0.9 + 0.1 * k); g.fillStyle = th.acc; g.globalAlpha = clamp(k * 2); g.fillText(shown, 0, 0); g.restore();
  if (gd.statLabel) { g.save(); g.textAlign = 'center'; g.textBaseline = 'top'; g.font = `600 ${40 * u}px ${SANS}`; g.fillStyle = th.ink; g.globalAlpha = ease((t - 0.7) / 0.4); const ln = wrap(g, gd.statLabel, a.w * 0.8, 2); ln.forEach((l, i) => g.fillText(l, a.x + a.w / 2, a.y + a.h * 0.64 + i * 50 * u)); g.restore(); }
  g.fillStyle = th.acc; g.fillRect(a.x + a.w * 0.36, a.y + a.h * 0.58, a.w * 0.28 * ease((t - 0.5) / 0.5), 6 * u);
}
function flowDiagram(g: G, a: Area, t: number, th: EdTheme, u: number, nodes: string[]) {
  const n = nodes.length, bw = a.w * 0.6, bh = Math.min(a.h / n * 0.66, 150 * u), step = (a.h - bh) / Math.max(1, n - 1); const pos = nodes.map((_, i) => ({ x: a.x + (i % 2 ? a.w - bw : 0), y: a.y + i * step }));
  for (let i = 0; i < n - 1; i++) { const p0 = pos[i], p1 = pos[i + 1], sx = p0.x + bw / 2, sy = p0.y + bh, ex = p1.x + bw / 2, ey = p1.y; const pr = ease((t - 0.45 - i * 0.45) / 0.45); if (pr <= 0) continue; const len = 700 * u; g.save(); g.strokeStyle = th.acc; g.lineWidth = 5 * u; g.lineCap = 'round'; g.setLineDash([len, len]); g.lineDashOffset = len * (1 - pr); g.beginPath(); g.moveTo(sx, sy); g.bezierCurveTo(sx, sy + (ey - sy) * 0.6, ex, ey - (ey - sy) * 0.6, ex, ey - 12 * u); g.stroke(); g.setLineDash([]); if (pr > 0.95) { g.fillStyle = th.acc; g.beginPath(); g.moveTo(ex, ey); g.lineTo(ex - 11 * u, ey - 20 * u); g.lineTo(ex + 11 * u, ey - 20 * u); g.closePath(); g.fill(); } g.restore(); }
  nodes.forEach((txt, i) => { const k = spring(t, 0.2 + i * 0.45), p = pos[i]; card(g, p.x, p.y, bw, bh, th, u, k, i === n - 1); g.save(); g.globalAlpha = clamp(k * 1.6); g.fillStyle = th.acc; g.beginPath(); g.arc(p.x + 34 * u, p.y + bh / 2, 20 * u, 0, 7); g.fill(); g.fillStyle = th.dark ? '#0F1117' : '#fff'; g.font = `800 ${24 * u}px ${SANS}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(i + 1), p.x + 34 * u, p.y + bh / 2 + 1 * u); g.fillStyle = th.ink; g.textAlign = 'left'; g.font = `700 ${36 * u}px ${SANS}`; const ln = wrap(g, txt, bw - 100 * u, 2); ln.forEach((l, j) => g.fillText(l, p.x + 66 * u, p.y + bh / 2 + (j - (ln.length - 1) / 2) * 42 * u)); g.restore(); });
}
export function compareCards(g: G, a: Area, t: number, th: EdTheme, u: number, L: { title: string; points: string[] }, R: { title: string; points: string[] }, marks = false) {
  const gap = 28 * u, cw = (a.w - gap) / 2, ch = a.h * 0.92;
  [L, R].forEach((c, i) => { const k = spring(t, 0.2 + i * 0.3), x = a.x + i * (cw + gap), y = a.y + a.h * 0.04; card(g, x, y, cw, ch, th, u, k, i === 1); g.save(); g.globalAlpha = clamp(k * 1.5); g.textAlign = 'left'; g.textBaseline = 'middle';
    g.fillStyle = i === 1 ? th.acc : th.mute; g.font = `800 ${30 * u}px ${SANS}`; g.fillText((c.title || (i ? 'B' : 'A')).toUpperCase().slice(0, 14), x + 28 * u, y + 52 * u); g.fillStyle = i === 1 ? th.acc : th.border; g.fillRect(x + 28 * u, y + 84 * u, cw - 56 * u, 4 * u);
    c.points.slice(0, 3).forEach((p, j) => { const pa = ease((t - 0.7 - i * 0.2 - j * 0.35) / 0.35); g.globalAlpha = pa; g.font = `600 ${32 * u}px ${SANS}`; g.fillStyle = th.ink; const ln = wrap(g, p, cw - (marks ? 100 : 60) * u, 3); const yy = y + 130 * u + j * ((ch - 160 * u) / 3); if (marks) { g.fillStyle = i ? th.ok : th.bad; g.font = `800 ${34 * u}px ${SANS}`; g.fillText(i ? '✓' : '✕', x + 28 * u, yy + 6 * u); g.fillStyle = th.ink; g.font = `600 ${32 * u}px ${SANS}`; } ln.forEach((l, q) => g.fillText(l, x + (marks ? 76 : 28) * u, yy + q * 40 * u)); }); g.restore(); });
  const vk = spring(t, 0.55); g.save(); g.translate(a.x + a.w / 2, a.y + a.h * 0.04 + 52 * u); g.scale(vk, vk); g.fillStyle = th.acc; g.beginPath(); g.arc(0, 0, 30 * u, 0, 7); g.fill(); g.fillStyle = th.dark ? '#0F1117' : '#fff'; g.font = `800 ${24 * u}px ${SANS}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('VS', 0, 1 * u); g.restore();
}
function quoteCard(g: G, a: Area, t: number, th: EdTheme, u: number, text: string, by: string) {
  const k = spring(t, 0.2), ch = a.h * 0.86, y = a.y + a.h * 0.07; card(g, a.x, y, a.w, ch, th, u, k); g.save(); g.globalAlpha = clamp(k * 1.5); g.fillStyle = th.acc; rr(g, a.x + 26 * u, y + 30 * u, 9 * u, ch - 60 * u, 4 * u); g.fill();
  g.font = `800 ${130 * u}px ${SERIF}`; g.fillStyle = th.acc; g.globalAlpha *= 0.35; g.textAlign = 'left'; g.textBaseline = 'top'; g.fillText('“', a.x + 62 * u, y + 6 * u); g.globalAlpha = clamp(k * 1.5); let fs = 50 * u; g.font = `italic 600 ${fs}px ${SERIF}`; let ln = wrap(g, text, a.w - 140 * u, 7); while (ln.length * fs * 1.25 > ch - 150 * u && fs > 28 * u) { fs *= 0.92; g.font = `italic 600 ${fs}px ${SERIF}`; ln = wrap(g, text, a.w - 140 * u, 8); }
  const total = ln.join(' ').length, shown = Math.floor(total * ease((t - 0.45) / Math.max(0.8, 0.045 * total))); let c = 0; g.fillStyle = th.ink; ln.forEach((l, i) => { const part = l.slice(0, Math.max(0, shown - c)); c += l.length + 1; g.fillText(part, a.x + 62 * u, y + 130 * u + i * fs * 1.25); });
  if (by) { g.font = `700 ${28 * u}px ${SANS}`; g.fillStyle = th.mute; g.textBaseline = 'alphabetic'; g.fillText('— ' + by.slice(0, 40), a.x + 62 * u, y + ch - 36 * u); } g.restore();
}
function metaphorCard(g: G, a: Area, t: number, th: EdTheme, u: number, kind: Metaphor, label: string) {
  const k = spring(t, 0.2), s = Math.min(a.w * 0.7, a.h * 0.62); card(g, a.x + a.w / 2 - s * 0.62, a.y + a.h * 0.02, s * 1.24, s * 1.0, th, u, k); g.save(); g.translate(a.x + a.w / 2, a.y + a.h * 0.02 + s * 0.5); g.scale(0.85 + 0.15 * k, 0.85 + 0.15 * k); drawMetaphor(g, kind, 0, 0, s * 0.85, t, th); g.restore();
  if (label) { g.save(); g.globalAlpha = ease((t - 0.6) / 0.4); g.textAlign = 'center'; g.textBaseline = 'top'; g.font = `700 ${42 * u}px ${SERIF}`; g.fillStyle = th.ink; wrap(g, label, a.w * 0.9, 2).forEach((l, i) => g.fillText(l, a.x + a.w / 2, a.y + s * 1.08 + 16 * u + i * 52 * u)); g.restore(); }
}

export interface EdScene { title: string; sub?: string; text?: string; kw?: string; graphicData?: GraphicData; mood?: string; focus?: string }
export interface EdOpts { idx: number; total: number }
export type EdComp = 'stat' | 'flow' | 'compare' | 'quote' | 'metaphor';
export function pickComponent(s: EdScene, idx: number): EdComp {
  const g = graphicFor({ text: s.text ?? '', title: s.title, graphicData: s.graphicData }), c = s.graphicData?.component; if (c === 'stat' || c === 'flow' || c === 'compare' || c === 'quote' || c === 'metaphor') return c;
  if (s.graphicData?.statValue || (idx === 0 && g.statValue)) return 'stat'; if (s.graphicData?.comparisonLeft && s.graphicData?.comparisonRight) return 'compare'; if (s.graphicData?.diagramNodes) return 'flow';
  const t = `${s.title} ${s.text}`; if (g.statValue && /\d/.test(s.text ?? '') && idx % 2 === 0) return 'stat'; if (/mito|realidad|vs\b|frente a|en cambio/i.test(t) && g.comparisonLeft) return 'compare'; if (pickMetaphor(t, s.graphicData?.metaphor) !== 'bulb') return 'metaphor';
  if (/\b(porque|entonces|luego|despu[eé]s|causa|resultado|as[ií])\b/i.test(t) && g.diagramNodes) return 'flow'; return (['metaphor', 'quote', 'flow', 'metaphor'] as EdComp[])[idx % 4] === 'flow' && !g.diagramNodes ? 'metaphor' : (['metaphor', 'quote', 'flow', 'metaphor'] as EdComp[])[idx % 4];
}
/** Escena ✨ Claude Editorial completa. Los subtítulos los pinta el compositor (zona inferior libre desde y ≈ 0.68 h). */
export function drawClaudeEditorial(g: G, w: number, h: number, t: number, d: number, s: EdScene, o: EdOpts) {
  const u = Math.min(w, h) / 1080, th = editorialTheme(s.mood, s.focus), gd = graphicFor({ text: s.text ?? '', title: s.title, graphicData: s.graphicData }); g.save();
  const z = 1 + 0.015 * ease(t / Math.max(d, 1)); g.translate(w / 2, h / 2); g.scale(z, z); g.translate(-w / 2, -h / 2);
  editorialBg(g, w, h, t, th, u, o.idx); const yb = editorialHeader(g, w, h, t, th, u, s.title, s.sub || 'Idea clave'); const top = Math.max(yb + 36 * u, h * 0.255); const a: Area = { x: w * 0.07, y: top, w: w * 0.86, h: Math.max(h * 0.66 - top, h * 0.3) };
  const comp = pickComponent(s, o.idx);
  if (comp === 'stat' && gd.statValue) statCard(g, a, t, th, u, gd);
  else if (comp === 'compare' && gd.comparisonLeft && gd.comparisonRight) compareCards(g, a, t, th, u, gd.comparisonLeft, gd.comparisonRight);
  else if (comp === 'flow' && gd.diagramNodes && gd.diagramNodes.length >= 2) flowDiagram(g, a, t, th, u, gd.diagramNodes);
  else if (comp === 'quote') quoteCard(g, a, t, th, u, gd.quote || s.text || s.title, s.sub || '');
  else metaphorCard(g, a, t, th, u, pickMetaphor(`${s.title} ${s.text ?? ''}`, gd.metaphor), gd.statLabel || s.sub || '');
  progressDots(g, w, h, th, u, o.idx, o.total); g.restore();
}
/** Rótulo editorial (lower-third) sobre metraje de stock. */
export function drawLowerThird(g: G, w: number, h: number, t: number, d: number, title: string, sub: string, th: EdTheme = PAPER, idx = 0, total = 1) {
  const u = Math.min(w, h) / 1080, k = spring(t, 0.15), out = 1 - ease((t - (d - 0.4)) / 0.4); const bw = w * 0.84, bh = (sub ? 150 : 110) * u, x = w * 0.08, y = h * 0.1; g.save(); g.globalAlpha = clamp(k * 1.5) * out; g.translate((1 - Math.min(1, k)) * -60 * u, 0);
  g.shadowColor = 'rgba(0,0,0,0.35)'; g.shadowBlur = 24 * u; g.fillStyle = th.dark ? 'rgba(15,17,23,0.86)' : 'rgba(245,242,235,0.92)'; rr(g, x, y, bw, bh, 20 * u); g.fill(); g.shadowColor = 'transparent'; g.fillStyle = th.acc; rr(g, x, y, 12 * u, bh, 6 * u); g.fill();
  g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillStyle = th.ink; let fs = 52 * u; g.font = `700 ${fs}px ${SERIF}`; while (g.measureText(title).width > bw - 70 * u && fs > 28 * u) { fs *= 0.94; g.font = `700 ${fs}px ${SERIF}`; } g.fillText(title, x + 40 * u, y + (sub ? bh * 0.36 : bh / 2)); if (sub) { g.font = `600 ${28 * u}px ${SANS}`; g.fillStyle = th.acc2; g.fillText(sub.toUpperCase().slice(0, 38), x + 40 * u, y + bh * 0.72); } g.restore(); progressDots(g, w, h, th, u, idx, total);
}
