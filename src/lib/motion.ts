// Motor local de motion graphics vectoriales (Canvas 2D): fondos animados multicapa, ilustraciones por palabra clave
// con trazos animados (lineDashOffset), tipografía cinética, transiciones con inercia. Sin dependencias ni descargas.
import type { Palette } from './blocks';

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const rgba = (hex: string, a: number) => { const n = parseInt(hex.replace('#', '').padEnd(6, '0').slice(0, 6), 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`; };
/** Spring subamortiguado normalizado (t 0..1) con ligero rebote. */
export const spring = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 - Math.exp(-6.2 * t) * Math.cos(9.5 * t));
/** cubic-bezier(x1,y1,x2,y2) como en CSS. */
export const bezier = (x1: number, y1: number, x2: number, y2: number) => (x: number) => {
  if (x <= 0) return 0; if (x >= 1) return 1; let lo = 0, hi = 1, t = x;
  for (let i = 0; i < 16; i++) { t = (lo + hi) / 2; const cx = 3 * (1 - t) * (1 - t) * t * x1 + 3 * (1 - t) * t * t * x2 + t * t * t; if (cx < x) lo = t; else hi = t; }
  return 3 * (1 - t) * (1 - t) * t * y1 + 3 * (1 - t) * t * t * y2 + t * t * t;
};
export const easeOut = bezier(0.22, 1, 0.36, 1); export const easeInOut = bezier(0.65, 0, 0.35, 1);
const rr = (g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) => { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); };

export type ArtId = 'coffee' | 'bars' | 'line' | 'cards' | 'bulb' | 'clock' | 'star' | 'social' | 'nodes' | 'dumbbell' | 'book' | 'coin' | 'rocket' | 'tag' | 'flask';
export const ART_LABEL: Record<ArtId, string> = { coffee: 'Café', bars: 'Barras', line: 'Gráfico', cards: 'Tarjetas', bulb: 'Idea', clock: 'Reloj', star: 'Estrella', social: 'Redes', nodes: 'Nodos', dumbbell: 'Pesas', book: 'Libro', coin: 'Moneda', rocket: 'Cohete', tag: 'Oferta', flask: 'Ciencia' };
const KEYS: [ArtId, RegExp][] = [
  ['coffee', /caf[eé]|coffee|barista|latte|espresso|taza|cafeter/i], ['dumbbell', /entren|fitness|gym|ejercicio|m[uú]sculo|fuerza|repetici|deporte|pesas/i],
  ['tag', /oferta|descuento|rebaja|precio|promo|compra|tienda|producto estrella|%/i], ['flask', /ciencia|cient[ií]fic|experiment|[aá]tomo|cerebro|laborator|qu[ií]mic|universo|f[ií]sica|curios/i],
  ['coin', /dinero|ahorr|finanz|euro|presupuesto|inversi|gast|banco|interés|interes/i], ['book', /libro|lectura|leer|aprend|educaci|curso|estudi|cita|resumen/i],
  ['social', /instagram|redes|seguidor|follow|tiktok|reel|like|viral|comunidad|s[ií]guen/i], ['nodes', /inteligencia artificial|\bia\b|neuronal|algoritm|conect|red de|tecnolog|sistema|datos|modelo/i],
  ['cards', /h[aá]bito|checklist|tarea|productiv|enfoque|lista|organiz|rutina diaria|interfaz|\bapp\b/i], ['rocket', /lanz|despeg|startup|impulso|empez|arranc|crece/i],
  ['clock', /tiempo|hora|minuto|r[aá]pid|segundos|express|ex[pr]r?[eé]s|ya\b|cada d[ií]a/i], ['bars', /ventas|resultado|estad[ií]st|m[eé]trica|gr[aá]fic|crecimiento|kpi/i],
  ['bulb', /idea|innov|creativ|consejo|truco|tip\b|sab[ií]as/i], ['star', /calidad|premium|estrella|rese[nñ]a|valor|favorit|mejor|especialidad/i],
];
const ROT: ArtId[] = ['bulb', 'cards', 'star', 'nodes', 'bars', 'rocket', 'clock', 'line'];
export function pickArt(text: string, idx = 0, art?: string): ArtId {
  if (art && ART_LABEL[art as ArtId]) return art as ArtId;
  const hit = KEYS.find(([, r]) => r.test(text)); return hit ? hit[0] : ROT[idx % ROT.length];
}

// ------------------------------------------------------------------ Fondo multicapa
function background(g: CanvasRenderingContext2D, w: number, h: number, t: number, pal: Palette, seed: number) {
  const u = Math.min(w, h) / 1080, M = Math.max(w, h);
  const lg = g.createLinearGradient(0, 0, w * 0.6, h); lg.addColorStop(0, pal.a); lg.addColorStop(1, pal.b); g.fillStyle = lg; g.fillRect(0, 0, w, h);
  // malla de degradados animada (blobs radiales)
  for (let i = 0; i < 4; i++) {
    const ph = t * (0.16 + i * 0.05) + seed + i * 1.7, x = w * (0.5 + 0.42 * Math.sin(ph)), y = h * (0.5 + 0.42 * Math.cos(ph * 0.83 + i)), r = M * (0.42 + 0.1 * Math.sin(ph * 1.3));
    const rg = g.createRadialGradient(x, y, 0, x, y, r); rg.addColorStop(0, rgba(i % 2 ? pal.acc : pal.a, i % 2 ? 0.2 : 0.55)); rg.addColorStop(1, rgba(pal.b, 0)); g.fillStyle = rg; g.fillRect(0, 0, w, h);
  }
  // formas orgánicas flotantes
  for (let i = 0; i < 5; i++) {
    const ph = t * 0.22 + i * 1.3 + seed, cx = w * (0.15 + 0.7 * ((i * 0.37 + 0.1) % 1)) + Math.sin(ph) * 40 * u, cy = h * (0.12 + 0.76 * ((i * 0.53 + 0.2) % 1)) + Math.cos(ph * 1.2) * 50 * u, r = (70 + i * 26) * u;
    g.save(); g.translate(cx, cy); g.rotate(ph * 0.5); g.beginPath();
    for (let k = 0; k <= 7; k++) { const a = (k / 7) * Math.PI * 2, rad = r * (1 + 0.18 * Math.sin(a * 3 + ph * 2)), px = Math.cos(a) * rad, py = Math.sin(a) * rad; k ? g.lineTo(px, py) : g.moveTo(px, py); }
    g.closePath(); g.fillStyle = i % 2 ? rgba(pal.acc, 0.07) : 'rgba(255,255,255,0.045)'; g.fill(); g.restore();
  }
  // cuadrícula de puntos en movimiento suave
  const sp = 56 * u, off = (t * 10 * u) % sp; g.fillStyle = 'rgba(255,255,255,0.10)';
  for (let x = -sp + off; x < w + sp; x += sp) for (let y = -sp + off * 0.6; y < h + sp; y += sp) { g.beginPath(); g.arc(x, y, 2.2 * u, 0, 7); g.fill(); }
  // viñeta suave
  const vg = g.createRadialGradient(w / 2, h / 2, M * 0.32, w / 2, h / 2, M * 0.8); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.5)'); g.fillStyle = vg; g.fillRect(0, 0, w, h);
}

// ------------------------------------------------------------------ Ilustraciones (caja de diseño 200×200)
function dash(g: CanvasRenderingContext2D, p: Path2D, len: number, prog: number, color: string, lw = 5) {
  if (prog <= 0) return; g.save(); g.setLineDash([len, len]); g.lineDashOffset = len * (1 - clamp(prog)); g.strokeStyle = color; g.lineWidth = lw; g.lineCap = 'round'; g.lineJoin = 'round'; g.stroke(p); g.restore();
}
const shadow = (g: CanvasRenderingContext2D, on = true) => { g.shadowColor = on ? 'rgba(0,0,0,0.38)' : 'transparent'; g.shadowBlur = on ? 14 : 0; g.shadowOffsetY = on ? 7 : 0; };
const star4 = (g: CanvasRenderingContext2D, x: number, y: number, r: number) => { g.beginPath(); g.moveTo(x, y - r); g.quadraticCurveTo(x, y, x + r, y); g.quadraticCurveTo(x, y, x, y + r); g.quadraticCurveTo(x, y, x - r, y); g.quadraticCurveTo(x, y, x, y - r); g.fill(); };
const grow = (t: number, delay: number, dur = 0.7) => spring(clamp((t - delay) / dur));

function art(g: CanvasRenderingContext2D, id: ArtId, t: number, pal: Palette) {
  const W = '#ffffff', A = pal.acc;
  switch (id) {
    case 'coffee': {
      g.fillStyle = 'rgba(255,255,255,0.14)'; g.beginPath(); g.ellipse(100, 168, 72, 13, 0, 0, 7); g.fill();
      const cup = new Path2D('M45 82 L55 148 Q58 165 76 165 L124 165 Q142 165 145 148 L155 82 Z'); const k = grow(t, 0.1);
      g.save(); g.translate(0, (1 - k) * 40); g.globalAlpha = clamp(k * 1.5); shadow(g); g.fillStyle = 'rgba(255,255,255,0.94)'; g.fill(cup); shadow(g, false);
      g.fillStyle = '#7b4a2a'; g.beginPath(); g.ellipse(100, 82, 55, 9, 0, 0, 7); g.fill();
      dash(g, new Path2D('M152 96 Q186 96 182 124 Q179 146 148 142'), 130, (t - 0.5) / 0.7, W, 7); g.restore();
      for (let s = 0; s < 3; s++) { const x0 = 76 + s * 24, p = new Path2D(); p.moveTo(x0, 68); for (let y = 0; y <= 52; y += 4) p.lineTo(x0 + Math.sin(y * 0.2 + t * 3 + s * 1.7) * 6, 68 - y);
        g.save(); g.globalAlpha = 0.55 * clamp((t - 0.7) / 0.5); g.setLineDash([14, 12]); g.lineDashOffset = -t * 34 - s * 6; g.strokeStyle = W; g.lineWidth = 4; g.lineCap = 'round'; g.stroke(p); g.restore(); }
      break; }
    case 'bars': {
      g.save(); shadow(g); g.fillStyle = 'rgba(255,255,255,0.10)'; rr(g, 15, 25, 170, 150, 16); g.fill(); g.restore();
      [40, 66, 50, 88, 112].forEach((hh, i) => { const k = grow(t, 0.2 + i * 0.12), x = 32 + i * 29; g.fillStyle = i === 4 ? A : 'rgba(255,255,255,0.38)'; rr(g, x, 160 - hh * k, 20, hh * k, 6); g.fill(); });
      dash(g, new Path2D('M30 108 L66 88 L98 98 L138 58 L168 46'), 160, (t - 1) / 0.9, W, 5); if (t > 1.8) { g.fillStyle = W; g.beginPath(); g.moveTo(172, 40); g.lineTo(158, 42); g.lineTo(170, 54); g.fill(); } break; }
    case 'line': {
      g.save(); shadow(g); g.fillStyle = 'rgba(255,255,255,0.08)'; rr(g, 15, 25, 170, 150, 16); g.fill(); g.restore();
      const pts: [number, number][] = [[28, 150], [58, 118], [88, 132], [118, 84], [148, 92], [176, 40]]; const p = new Path2D(); pts.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)));
      const k = clamp((t - 0.3) / 1.3); g.save(); g.beginPath(); g.rect(0, 0, 28 + 150 * easeInOut(k), 200); g.clip();
      const fill = new Path2D(p); fill.lineTo(176, 165); fill.lineTo(28, 165); fill.closePath(); const lg = g.createLinearGradient(0, 40, 0, 165); lg.addColorStop(0, rgba(A, 0.5)); lg.addColorStop(1, rgba(A, 0)); g.fillStyle = lg; g.fill(fill); g.restore();
      dash(g, p, 220, k, A, 6); if (k >= 1) { g.fillStyle = W; g.beginPath(); g.arc(176, 40, 7 + Math.sin(t * 6) * 1.6, 0, 7); g.fill(); } break; }
    case 'cards': {
      [0, 1, 2].forEach((i) => { const y = 22 + i * 56, k = grow(t, 0.1 + i * 0.22), done = clamp((t - 0.7 - i * 0.22) / 0.4);
        g.save(); g.translate((1 - k) * 130, 0); g.globalAlpha = clamp(k * 1.6); shadow(g); g.fillStyle = done > 0.9 ? rgba(A, 0.3) : 'rgba(255,255,255,0.12)'; rr(g, 22, y, 156, 46, 14); g.fill(); shadow(g, false);
        g.strokeStyle = W; g.lineWidth = 3.5; g.beginPath(); g.arc(46, y + 23, 11, 0, 7); g.stroke(); dash(g, new Path2D(`M40 ${y + 23} L45 ${y + 28} L53 ${y + 17}`), 22, done, A, 5);
        g.fillStyle = 'rgba(255,255,255,0.5)'; rr(g, 68, y + 12, 80 - i * 12, 7, 3.5); g.fill(); rr(g, 68, y + 27, 54, 6, 3); g.fillStyle = 'rgba(255,255,255,0.25)'; g.fill(); g.restore(); }); break; }
    case 'bulb': {
      const pulse = 1 + Math.sin(t * 3) * 0.08, gl = g.createRadialGradient(100, 82, 4, 100, 82, 88 * pulse); gl.addColorStop(0, rgba('#fde047', 0.6)); gl.addColorStop(1, rgba('#fde047', 0)); g.fillStyle = gl; g.fillRect(0, 0, 200, 200);
      const k = grow(t, 0.1); g.save(); g.translate(100, 82); g.scale(0.7 + 0.3 * k, 0.7 + 0.3 * k); g.translate(-100, -82); g.globalAlpha = clamp(k * 1.5);
      const b = new Path2D('M100 25 C68 25 52 50 58 78 C62 96 76 104 78 124 L122 124 C124 104 138 96 142 78 C148 50 132 25 100 25 Z'); shadow(g); g.fillStyle = rgba('#fde047', 0.92); g.fill(b); shadow(g, false);
      g.fillStyle = 'rgba(255,255,255,0.85)'; rr(g, 80, 130, 40, 9, 4.5); g.fill(); rr(g, 86, 145, 28, 9, 4.5); g.fill(); dash(g, new Path2D('M88 124 L88 98 Q100 84 112 98 L112 124'), 90, (t - 0.4) / 0.6, '#b45309', 4); g.restore();
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 - Math.PI / 2, on = 0.5 + 0.5 * Math.sin(t * 4 + i); g.save(); g.globalAlpha = clamp((t - 0.6) / 0.4) * (0.4 + 0.6 * on); g.strokeStyle = W; g.lineWidth = 4; g.lineCap = 'round'; g.beginPath(); g.moveTo(100 + Math.cos(a) * 74, 82 + Math.sin(a) * 74); g.lineTo(100 + Math.cos(a) * 88, 82 + Math.sin(a) * 88); g.stroke(); g.restore(); } break; }
    case 'clock': {
      g.save(); shadow(g); g.fillStyle = 'rgba(255,255,255,0.1)'; g.beginPath(); g.arc(100, 100, 72, 0, 7); g.fill(); g.restore();
      g.strokeStyle = W; g.lineWidth = 5; g.beginPath(); g.arc(100, 100, 72, 0, 7); g.stroke();
      for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; g.lineWidth = i % 3 ? 2.5 : 4.5; g.beginPath(); g.moveTo(100 + Math.cos(a) * 60, 100 + Math.sin(a) * 60); g.lineTo(100 + Math.cos(a) * 67, 100 + Math.sin(a) * 67); g.stroke(); }
      g.strokeStyle = A; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.arc(100, 100, 86, -Math.PI / 2, -Math.PI / 2 + 6.283 * clamp((t % 6) / 6)); g.stroke();
      const hand = (a: number, l: number, lw: number, c: string) => { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); g.moveTo(100, 100); g.lineTo(100 + Math.sin(a) * l, 100 - Math.cos(a) * l); g.stroke(); };
      hand(t * 0.5, 36, 6, W); hand(t * 3, 52, 4, A); g.fillStyle = A; g.beginPath(); g.arc(100, 100, 6, 0, 7); g.fill(); break; }
    case 'star': {
      const k = grow(t, 0.1), r = 62 * (1 + Math.sin(t * 3) * 0.04); g.save(); g.translate(100, 100); g.rotate(Math.sin(t * 1.5) * 0.1 + (1 - k) * 1.5); g.scale(k, k);
      const p = new Path2D(); for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283 - Math.PI / 2, rad = i % 2 ? r * 0.45 : r; i ? p.lineTo(Math.cos(a) * rad, Math.sin(a) * rad) : p.moveTo(Math.cos(a) * rad, Math.sin(a) * rad); } p.closePath();
      shadow(g); g.fillStyle = '#fbbf24'; g.fill(p); shadow(g, false); g.strokeStyle = '#fff7d6'; g.lineWidth = 4; g.lineJoin = 'round'; g.stroke(p); g.restore();
      [[34, 40, 10], [166, 52, 8], [150, 160, 11], [40, 150, 7]].forEach(([x, y, s], i) => { g.fillStyle = W; g.globalAlpha = 0.3 + 0.7 * Math.abs(Math.sin(t * 2.2 + i * 1.3)); star4(g, x, y, s * (0.6 + 0.6 * Math.abs(Math.sin(t * 2.2 + i * 1.3)))); }); g.globalAlpha = 1; break; }
    case 'social': {
      const k = grow(t, 0.1), s = (1 + Math.sin(t * 5) * 0.06) * k; g.save(); g.translate(100, 100); g.scale(s, s); g.translate(-100, -100); shadow(g); g.fillStyle = '#ff3b6b';
      g.fill(new Path2D('M100 150 C40 112 40 62 75 62 C90 62 100 72 100 80 C100 72 110 62 125 62 C160 62 160 112 100 150 Z')); g.restore(); shadow(g, false);
      g.save(); g.globalAlpha = clamp((t - 0.5) / 0.4); g.fillStyle = 'rgba(255,255,255,0.18)'; rr(g, 52, 14, 96, 28, 14); g.fill(); g.fillStyle = W; g.font = '700 15px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(`♥ ${(Math.min(12400, Math.floor(t * 5200))).toLocaleString('es-ES')}`, 100, 29); g.restore();
      for (let i = 0; i < 4; i++) { const ph = ((t * 0.5 + i * 0.25) % 1), x = 60 + i * 26 + Math.sin(ph * 8 + i) * 8; g.save(); g.globalAlpha = (1 - ph) * 0.8; g.fillStyle = A; g.translate(x, 175 - ph * 70); g.scale(0.14, 0.14); g.translate(-100, -100); g.fill(new Path2D('M100 150 C40 112 40 62 75 62 C90 62 100 72 100 80 C100 72 110 62 125 62 C160 62 160 112 100 150 Z')); g.restore(); }
      g.save(); g.globalAlpha = clamp((t - 0.9) / 0.4); g.fillStyle = 'rgba(255,255,255,0.9)'; rr(g, 128, 150, 52, 32, 12); g.fill(); g.fillStyle = '#334155'; for (let d = 0; d < 3; d++) { g.beginPath(); g.arc(142 + d * 12, 166, 3 + (Math.sin(t * 6 - d) > 0 ? 1 : 0), 0, 7); g.fill(); } g.restore(); break; }
    case 'nodes': {
      const N = 6, rot = t * 0.25, pos = Array.from({ length: N }, (_, i) => [100 + Math.cos(rot + (i / N) * 6.283) * 66, 100 + Math.sin(rot + (i / N) * 6.283) * 66] as [number, number]);
      pos.forEach(([x, y], i) => { const [nx, ny] = pos[(i + 1) % N]; g.strokeStyle = 'rgba(255,255,255,0.18)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke(); });
      pos.forEach(([x, y], i) => { const p = new Path2D(); p.moveTo(100, 100); p.lineTo(x, y); dash(g, p, 80, (t - 0.1 - i * 0.12) / 0.5, A, 3.5);
        const ph = (t * 0.7 + i * 0.17) % 1; if (t > 0.8) { g.fillStyle = W; g.beginPath(); g.arc(100 + (x - 100) * ph, 100 + (y - 100) * ph, 4, 0, 7); g.fill(); } });
      pos.forEach(([x, y], i) => { const k = grow(t, 0.2 + i * 0.1, 0.5); g.save(); shadow(g); g.fillStyle = i % 2 ? W : rgba(A, 1); g.beginPath(); g.arc(x, y, 11 * k, 0, 7); g.fill(); g.restore(); });
      const pulse = 1 + Math.sin(t * 4) * 0.1; g.fillStyle = rgba(A, 0.25); g.beginPath(); g.arc(100, 100, 30 * pulse, 0, 7); g.fill(); g.save(); shadow(g); g.fillStyle = A; g.beginPath(); g.arc(100, 100, 17, 0, 7); g.fill(); g.restore(); break; }
    case 'dumbbell': {
      g.strokeStyle = A; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.arc(100, 100, 88, -Math.PI / 2, -Math.PI / 2 + 6.283 * clamp((t % 4) / 4)); g.stroke();
      const k = grow(t, 0.1); g.save(); g.translate(100, 92 + Math.sin(t * 3.2) * 8); g.rotate(Math.sin(t * 3.2) * 0.1); g.scale(k, k); shadow(g); g.fillStyle = W; rr(g, -52, -5, 104, 10, 5); g.fill(); g.fillStyle = '#e2e8f0';
      [[-62, 12, 56], [-46, 12, 40], [50, 12, 40], [64, 12, 56]].forEach(([x, w2, hh]) => { rr(g, x - 6, -hh / 2, w2, hh, 5); g.fill(); }); g.fillStyle = A; rr(g, -68, -26, 12, 52, 5); g.fill(); rr(g, 56, -26, 12, 52, 5); g.fill(); g.restore(); shadow(g, false);
      g.fillStyle = W; g.font = '800 38px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(`${Math.min(30, Math.floor(t * 6))}s`, 100, 160); break; }
    case 'book': {
      const k = grow(t, 0.05); g.save(); g.translate(0, (1 - k) * 30); g.globalAlpha = clamp(k * 1.5); shadow(g); g.fillStyle = 'rgba(255,255,255,0.93)';
      g.fill(new Path2D('M100 70 Q62 54 22 64 L22 158 Q62 148 100 164 Z')); g.fill(new Path2D('M100 70 Q138 54 178 64 L178 158 Q138 148 100 164 Z')); shadow(g, false);
      g.fillStyle = 'rgba(100,116,139,0.5)'; for (let i = 0; i < 5; i++) { rr(g, 34, 82 + i * 13, 50 - (i % 2) * 10, 5, 2.5); g.fill(); rr(g, 116, 82 + i * 13, 50 - ((i + 1) % 2) * 10, 5, 2.5); g.fill(); }
      const f = (t * 0.6) % 1, c = Math.cos(f * Math.PI), x = 100 + 78 * c; g.fillStyle = rgba(A, 0.85); g.beginPath(); g.moveTo(100, 70); g.quadraticCurveTo((100 + x) / 2, 54 - Math.sin(f * Math.PI) * 12, x, 62); g.lineTo(x, 156); g.quadraticCurveTo((100 + x) / 2, 148, 100, 164); g.closePath(); g.fill(); g.restore();
      g.fillStyle = A; g.font = '900 70px Georgia,serif'; g.textAlign = 'center'; g.globalAlpha = clamp((t - 0.4) / 0.5) * (0.7 + 0.3 * Math.sin(t * 2)); g.fillText('“', 100, 62); g.globalAlpha = 1; break; }
    case 'coin': {
      const k = grow(t, 0.1), sx = Math.max(0.12, Math.abs(Math.cos(t * 2.2))) * k; g.save(); g.translate(100, 108); g.scale(sx, k); shadow(g); const cg = g.createLinearGradient(-55, -55, 55, 55); cg.addColorStop(0, '#fde68a'); cg.addColorStop(1, '#d97706'); g.fillStyle = cg; g.beginPath(); g.arc(0, 0, 55, 0, 7); g.fill(); shadow(g, false);
      g.strokeStyle = '#fff7d6'; g.lineWidth = 5; g.beginPath(); g.arc(0, 0, 44, 0, 7); g.stroke(); g.fillStyle = '#92400e'; g.font = '900 60px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('€', 0, 3); g.restore();
      dash(g, new Path2D('M24 46 L64 30 L92 40 L172 12'), 170, (t - 0.6) / 0.9, A, 5); g.save(); g.globalAlpha = clamp((t - 1.2) / 0.4); g.fillStyle = A; rr(g, 120, 160, 64, 28, 14); g.fill(); g.fillStyle = '#0a0a14'; g.font = '800 16px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(`+${Math.min(24, Math.floor((t - 1.2) * 20))}%`, 152, 175); g.restore(); break; }
    case 'rocket': {
      for (let i = 0; i < 12; i++) { const ph = (t * 0.7 + i * 0.083) % 1; g.fillStyle = `rgba(255,255,255,${0.7 * (1 - ph)})`; g.beginPath(); g.arc(14 + ((i * 53) % 172), ph * 200, 1.6 + (i % 3), 0, 7); g.fill(); }
      g.save(); g.translate(Math.sin(t * 1.5) * 4, Math.sin(t * 2.4) * 7 + (1 - grow(t, 0.05, 0.9)) * 120);
      const fl = 26 + Math.sin(t * 30) * 8; g.fillStyle = '#fb923c'; g.beginPath(); g.moveTo(88, 138); g.quadraticCurveTo(100, 138 + fl * 1.6, 112, 138); g.fill(); g.fillStyle = '#fde047'; g.beginPath(); g.moveTo(93, 138); g.quadraticCurveTo(100, 138 + fl, 107, 138); g.fill();
      shadow(g); g.fillStyle = W; g.fill(new Path2D('M100 18 C132 50 137 100 126 136 L74 136 C63 100 68 50 100 18 Z')); g.fillStyle = A; g.fill(new Path2D('M75 108 L48 146 L79 136 Z')); g.fill(new Path2D('M125 108 L152 146 L121 136 Z')); shadow(g, false);
      g.fillStyle = A; g.beginPath(); g.arc(100, 66, 13, 0, 7); g.fill(); g.strokeStyle = '#0f172a'; g.lineWidth = 3.5; g.stroke(); g.restore(); break; }
    case 'tag': {
      g.save(); g.translate(100, 18); g.rotate(Math.sin(t * 3) * 0.12 * (1 - 0.4 * clamp(t / 4))); g.translate(-100, -18); const k = grow(t, 0.1);
      g.globalAlpha = clamp(k * 1.5); g.translate(0, (1 - k) * -60);
      dash(g, new Path2D('M100 12 Q95 30 66 90'), 90, 1, W, 3); shadow(g); g.fillStyle = A; g.fill(new Path2D('M55 70 L124 70 L166 108 L124 146 L55 146 Q44 146 44 135 L44 81 Q44 70 55 70 Z')); shadow(g, false);
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.arc(64, 108, 7, 0, 7); g.fill(); g.fillStyle = '#0a0a14'; g.font = '900 36px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('-30%', 102, 110); g.restore();
      for (let i = 0; i < 5; i++) { const a = i * 1.26 + t * 0.6; g.fillStyle = W; g.globalAlpha = 0.3 + 0.7 * Math.abs(Math.sin(t * 3 + i)); star4(g, 100 + Math.cos(a) * 82, 112 + Math.sin(a) * 66, 6 + (i % 3) * 2); } g.globalAlpha = 1; break; }
    case 'flask': {
      const fp = new Path2D('M85 22 L115 22 L115 78 L156 148 Q164 168 146 170 L54 170 Q36 168 44 148 L85 78 Z'); g.fillStyle = 'rgba(255,255,255,0.08)'; g.fill(fp);
      g.save(); g.clip(fp); const ly = 130 - 18 * grow(t, 0.2, 1); g.fillStyle = rgba(A, 0.78); g.beginPath(); g.moveTo(30, 200); for (let x = 30; x <= 175; x += 6) g.lineTo(x, ly + Math.sin(x * 0.09 + t * 3) * 4); g.lineTo(175, 200); g.closePath(); g.fill();
      for (let i = 0; i < 6; i++) { const ph = (t * 0.45 + i * 0.17) % 1; g.fillStyle = 'rgba(255,255,255,0.75)'; g.beginPath(); g.arc(70 + i * 12 + Math.sin(ph * 9 + i) * 4, 165 - ph * 70, 2.5 + (i % 3), 0, 7); g.fill(); } g.restore();
      dash(g, fp, 330, (t - 0.05) / 0.9, W, 5.5); for (let i = 0; i < 3; i++) { const ph = (t * 0.5 + i * 0.33) % 1; g.fillStyle = `rgba(255,255,255,${0.7 * (1 - ph)})`; g.beginPath(); g.arc(100 + Math.sin(ph * 6 + i) * 8, 16 - ph * 14, 3 + ph * 4, 0, 7); g.fill(); } break; }
  }
}

// ------------------------------------------------------------------ Tipografía cinética
function wrap(g: CanvasRenderingContext2D, words: string[], maxW: number): string[][] {
  const lines: string[][] = [[]]; words.forEach((wd) => { const cur = lines[lines.length - 1]; const test = [...cur, wd].join(' '); if (cur.length && g.measureText(test).width > maxW) lines.push([wd]); else cur.push(wd); }); return lines;
}
function headline(g: CanvasRenderingContext2D, t: number, title: string, x: number, maxW: number, y: number, fs: number, pal: Palette, align: 'center' | 'left') {
  const words = title.trim().split(/\s+/).filter(Boolean); if (!words.length) return 0;
  g.font = `800 ${fs}px "Inter",system-ui,-apple-system,sans-serif`; g.textBaseline = 'middle'; const lines = wrap(g, words, maxW);
  let hi = -1, best = 0; words.forEach((wd, i) => { const l = wd.replace(/[^\p{L}\p{N}%€$+]/gu, '').length; if (l >= 4 && l > best) { best = l; hi = i; } }); if (hi < 0) hi = words.length - 1;
  let n = 0; const lh = fs * 1.3, sp = g.measureText(' ').width + fs * 0.22;
  lines.forEach((ln, li) => {
    const lw = ln.reduce((a, wd) => a + g.measureText(wd).width, 0) + sp * (ln.length - 1); let cx = align === 'center' ? x - lw / 2 : x;
    ln.forEach((wd) => {
      const idx = n++, k = spring(clamp((t - 0.08 - idx * 0.09) / 0.55)), ww = g.measureText(wd).width, cy = y + li * lh;
      g.save(); g.globalAlpha = clamp(k * 1.5); g.translate(cx + ww / 2, cy + (1 - k) * fs * 0.7); g.scale(0.82 + 0.18 * k, 0.82 + 0.18 * k); g.textAlign = 'center';
      if (idx === hi) { const padX = fs * 0.28, ph = fs * 1.02; g.shadowColor = 'rgba(0,0,0,0.35)'; g.shadowBlur = 16; g.shadowOffsetY = 6; g.fillStyle = pal.acc; rr(g, -ww / 2 - padX, -ph / 2, ww + padX * 2, ph, fs * 0.3); g.fill(); g.shadowColor = 'transparent'; g.fillStyle = '#0a0a14'; g.fillText(wd, 0, 2); }
      else { g.shadowColor = 'rgba(0,0,0,0.45)'; g.shadowBlur = 12; g.shadowOffsetY = 4; g.fillStyle = pal.txt; g.fillText(wd, 0, 2); }
      g.restore(); cx += ww + sp;
    });
  });
  return lines.length * lh;
}
function pill(g: CanvasRenderingContext2D, t: number, text: string, cx: number, cy: number, fs: number, delay: number, maxW: number) {
  if (!text.trim()) return; const k = spring(clamp((t - delay) / 0.6)); g.save(); g.globalAlpha = clamp(k * 1.5); g.translate(cx, cy + (1 - k) * fs); g.font = `700 ${fs}px "Inter",system-ui,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  let s = text; while (g.measureText(s).width > maxW && s.length > 6) s = s.slice(0, -2); if (s !== text) s += '…'; const w = g.measureText(s).width + fs * 1.6;
  g.fillStyle = 'rgba(255,255,255,0.16)'; g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 2; rr(g, -w / 2, -fs * 0.95, w, fs * 1.9, fs); g.fill(); g.stroke(); g.fillStyle = '#fff'; g.fillText(s, 0, 2); g.restore();
}

// ------------------------------------------------------------------ Escena completa
export interface MotionScene { title: string; sub?: string; text?: string; kw?: string; art?: string }
export interface MotionOpts { pal: Palette; idx: number; total: number }
/** Dibuja un fotograma de la escena en el instante t (segundos desde el inicio de la escena). */
export function drawMotionScene(g: CanvasRenderingContext2D, w: number, h: number, t: number, d: number, s: MotionScene, o: MotionOpts) {
  const u = Math.min(w, h) / 1080, portrait = h >= w * 0.95, a = pickArt(`${s.title} ${s.text ?? ''} ${s.kw ?? ''}`, o.idx, s.art);
  g.save(); const zoom = 1 + 0.05 * clamp(t / Math.max(d, 1)); g.translate(w / 2, h / 2); g.scale(zoom, zoom); g.translate(-w / 2, -h / 2); // Ken Burns suave
  background(g, w, h, t, o.pal, o.idx * 2.1);
  const side = portrait ? Math.min(w * 0.88, h * 0.4) : Math.min(h * 0.72, w * 0.4), sc = side / 200;
  const ax = portrait ? w / 2 : w * 0.74, ay = portrait ? h * 0.5 : h * 0.5;
  g.save(); g.translate(ax - side / 2, ay - side / 2); g.scale(sc, sc); g.lineCap = 'round'; art(g, a, t, o.pal); g.restore();
  const fs = (portrait ? 84 : 72) * u * (s.title.length > 34 ? 0.82 : 1);
  if (portrait) { const hh = headline(g, t, s.title, w / 2, w * 0.86, h * 0.11 + fs * 0.5, fs, o.pal, 'center'); pill(g, t, s.sub ?? '', w / 2, h * 0.11 + fs * 0.5 + hh + fs * 0.45, 34 * u, 0.6, w * 0.8); }
  else { const hh = headline(g, t, s.title, w * 0.07, w * 0.46, h * 0.5 - fs * 0.6, fs, o.pal, 'left'); g.save(); g.textAlign = 'left'; pill(g, t, s.sub ?? '', w * 0.07 + Math.min(w * 0.2, 260 * u), h * 0.5 - fs * 0.6 + hh + fs * 0.5, 30 * u, 0.6, w * 0.42); g.restore(); }
  // indicador de progreso de escenas
  const dots = Math.min(o.total, 8), dw = 14 * u, gap = 8 * u, x0 = w / 2 - (dots * (dw + gap)) / 2 + gap / 2;
  for (let i = 0; i < dots; i++) { g.fillStyle = i === o.idx % dots ? o.pal.acc : 'rgba(255,255,255,0.28)'; rr(g, x0 + i * (dw + gap), h * 0.035, i === o.idx % dots ? dw * 1.8 : dw, 6 * u, 3 * u); g.fill(); }
  g.restore();
}

// ------------------------------------------------------------------ Transiciones
export type MotionTrans = 'slide' | 'wipe' | 'cross';
export const transFor = (i: number): MotionTrans => (['slide', 'wipe', 'slide', 'cross'] as const)[i % 4];
const inertial = bezier(0.16, 1, 0.3, 1);
/** Combina escena saliente y entrante: deslizamiento con inercia, cortina de tarjeta o fundido. */
export function motionTransition(g: CanvasRenderingContext2D, w: number, h: number, p: number, kind: MotionTrans, drawA: () => void, drawB: () => void, acc: string) {
  const e = inertial(clamp(p));
  if (kind === 'slide') {
    g.save(); g.translate(-w * 0.28 * e, 0); g.globalAlpha = 1 - 0.55 * e; drawA(); g.restore();
    g.save(); g.translate(w * (1 - e), 0); g.shadowColor = 'rgba(0,0,0,0.5)'; g.shadowBlur = 40; g.beginPath(); g.rect(0, 0, w, h); g.clip(); drawB(); g.restore();
  } else if (kind === 'wipe') {
    drawA(); const x = w * (1 - e); g.save(); g.beginPath(); g.moveTo(x + w * 0.06, 0); g.lineTo(w, 0); g.lineTo(w, h); g.lineTo(x - w * 0.06, h); g.closePath(); g.clip(); drawB(); g.restore();
    g.save(); g.fillStyle = acc; g.globalAlpha = 0.9 * (1 - Math.abs(e - 0.5) * 2 * 0.2); g.beginPath(); g.moveTo(x + w * 0.06, 0); g.lineTo(x + w * 0.1, 0); g.lineTo(x - w * 0.02, h); g.lineTo(x - w * 0.06, h); g.closePath(); g.fill(); g.restore();
  } else { drawA(); g.save(); g.globalAlpha = e; drawB(); g.restore(); }
}

/** Miniatura estática (dataURL) de una escena para los selectores visuales. */
export function motionThumb(s: MotionScene, pal: Palette, w = 180, h = 320, t = 1.8): string {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); if (!g) return '';
  drawMotionScene(g, w, h, t, 4, s, { pal, idx: 0, total: 5 }); return c.toDataURL('image/jpeg', 0.8);
}
