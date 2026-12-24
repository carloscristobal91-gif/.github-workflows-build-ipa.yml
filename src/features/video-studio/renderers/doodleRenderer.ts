// ✏️ Monigote Studio · render Canvas 2D de ilustraciones de monigote (siempre el mismo personaje, trazo y paleta según el Style Bible).
import type { DoodlePreset } from '../lib/styleBible';
import type { EmotionTone } from '../lib/hybrid';

type Pt = [number, number]; interface Stroke { p: Pt[]; c?: string; w?: number; fill?: boolean }
const W0 = 1000, H0 = 1778; const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const ease = (t: number) => 1 - Math.pow(1 - clamp(t), 3);
const circle = (cx: number, cy: number, r: number, n = 28): Pt[] => Array.from({ length: n + 1 }, (_, i) => [cx + Math.cos((i / n) * Math.PI * 2) * r, cy + Math.sin((i / n) * Math.PI * 2) * r] as Pt);
const arc = (cx: number, cy: number, r: number, a0: number, a1: number, n = 14): Pt[] => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r] as Pt; });
const rnd = (seed: number) => { const x = Math.sin(seed * 127.1) * 43758.5453; return x - Math.floor(x); };

// ---- objetos clave por palabra clave ----
type PropId = 'heart' | 'sun' | 'moon' | 'clock' | 'house' | 'coin' | 'question' | 'letter' | 'photo' | 'bolt' | 'star' | 'exclaim';
const PROP_RE: [PropId, RegExp][] = [['heart', /amor|coraz|famil|abuel|mam[aá]|pap[aá]|hij|quer/i], ['house', /casa|hogar|barrio|pueblo|cocina|habitaci/i], ['coin', /dinero|euro|pag|deuda|caro|precio|ahorr|sueldo|trabaj/i], ['clock', /tiempo|a[ñn]os|hora|reloj|d[ií]as|tarde|esper|nunca|siempre|antes/i], ['moon', /noche|sue[ñn]o|dormi|oscur|soledad|silencio/i], ['sun', /ma[ñn]ana|luz|esperanza|verano|nuevo|empez|despert/i], ['letter', /carta|mensaje|llamad|noticia|correo|escrib/i], ['question', /por qu[eé]|pregunt|duda|secreto|misterio|c[oó]mo/i], ['bolt', /miedo|error|problema|crisis|perd|ca[ií]da|golpe|susto/i]];
const DEFAULT_PROP: Record<EmotionTone, PropId> = { hook: 'exclaim', nostalgia: 'photo', tension: 'clock', resolution: 'sun' };
function propFor(text: string, emo: EmotionTone): PropId { for (const [id, re] of PROP_RE) if (re.test(text)) return id; return DEFAULT_PROP[emo]; }
function propStrokes(id: PropId, cx: number, cy: number, s: number, accent: string[], t: number): Stroke[] {
  const A = accent, k = s;
  switch (id) {
    case 'heart': { const p: Pt[] = []; for (let i = 0; i <= 40; i++) { const a = (i / 40) * Math.PI * 2; p.push([cx + (16 * Math.pow(Math.sin(a), 3) * k) / 32, cy - ((13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) * k) / 32]); } return [{ p, c: A[1] }]; }
    case 'sun': { const r: Stroke[] = [{ p: circle(cx, cy, k * 0.42), c: A[0] }]; for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 + t * 0.4; r.push({ p: [[cx + Math.cos(a) * k * 0.6, cy + Math.sin(a) * k * 0.6], [cx + Math.cos(a) * k * 0.85, cy + Math.sin(a) * k * 0.85]], c: A[0] }); } return r; }
    case 'moon': return [{ p: [...arc(cx, cy, k * 0.5, -1.2, 1.2, 18), ...arc(cx + k * 0.22, cy, k * 0.4, 1.0, -1.0, 18)], c: A[0] }, { p: circle(cx + k * 0.55, cy - k * 0.45, k * 0.04, 8), c: A[2] }, { p: circle(cx + k * 0.75, cy - k * 0.1, k * 0.035, 8), c: A[2] }];
    case 'clock': return [{ p: circle(cx, cy, k * 0.5), c: A[2] }, { p: [[cx, cy], [cx, cy - k * 0.32]], c: A[2] }, { p: [[cx, cy], [cx + Math.cos(t * 1.5 - 1.57) * k * 0.26, cy + Math.sin(t * 1.5 - 1.57) * k * 0.26]], c: A[1] }];
    case 'house': return [{ p: [[cx - k * 0.5, cy + k * 0.45], [cx - k * 0.5, cy - k * 0.05], [cx, cy - k * 0.5], [cx + k * 0.5, cy - k * 0.05], [cx + k * 0.5, cy + k * 0.45], [cx - k * 0.5, cy + k * 0.45]], c: A[0] }, { p: [[cx - k * 0.12, cy + k * 0.45], [cx - k * 0.12, cy + k * 0.12], [cx + k * 0.14, cy + k * 0.12], [cx + k * 0.14, cy + k * 0.45]], c: A[2] }];
    case 'coin': return [{ p: circle(cx, cy, k * 0.45), c: A[0] }, { p: circle(cx, cy, k * 0.33), c: A[0] }, { p: [[cx - k * 0.1, cy - k * 0.16], [cx + k * 0.1, cy - k * 0.16], [cx - k * 0.1, cy + k * 0.16], [cx + k * 0.1, cy + k * 0.16]], c: A[0] }];
    case 'question': return [{ p: [...arc(cx, cy - k * 0.15, k * 0.3, -3.3, 0.9, 16), [cx, cy + k * 0.28]], c: A[2] }, { p: circle(cx, cy + k * 0.5, k * 0.04, 8), c: A[2], fill: true }];
    case 'letter': return [{ p: [[cx - k * 0.5, cy - k * 0.3], [cx + k * 0.5, cy - k * 0.3], [cx + k * 0.5, cy + k * 0.3], [cx - k * 0.5, cy + k * 0.3], [cx - k * 0.5, cy - k * 0.3]], c: A[2] }, { p: [[cx - k * 0.5, cy - k * 0.3], [cx, cy + k * 0.05], [cx + k * 0.5, cy - k * 0.3]], c: A[2] }];
    case 'photo': return [{ p: [[cx - k * 0.5, cy - k * 0.5], [cx + k * 0.5, cy - k * 0.5], [cx + k * 0.5, cy + k * 0.5], [cx - k * 0.5, cy + k * 0.5], [cx - k * 0.5, cy - k * 0.5]], c: A[0] }, { p: [[cx - k * 0.4, cy + k * 0.35], [cx - k * 0.1, cy - k * 0.05], [cx + k * 0.1, cy + k * 0.2], [cx + k * 0.25, cy + k * 0.02], [cx + k * 0.4, cy + k * 0.35]], c: A[2] }, { p: circle(cx + k * 0.2, cy - k * 0.28, k * 0.07, 10), c: A[0] }];
    case 'bolt': return [{ p: [[cx + k * 0.1, cy - k * 0.55], [cx - k * 0.25, cy + k * 0.05], [cx, cy + k * 0.05], [cx - k * 0.1, cy + k * 0.55], [cx + k * 0.3, cy - k * 0.1], [cx + k * 0.05, cy - k * 0.1], [cx + k * 0.1, cy - k * 0.55]], c: A[0] }];
    case 'star': { const p: Pt[] = []; for (let i = 0; i <= 10; i++) { const a = (i / 10) * Math.PI * 2 - Math.PI / 2, r = i % 2 ? k * 0.22 : k * 0.5; p.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } return [{ p, c: A[0] }]; }
    default: return [{ p: [[cx, cy - k * 0.5], [cx, cy + k * 0.1]], c: A[1], w: 1.8 }, { p: circle(cx, cy + k * 0.38, k * 0.05, 8), c: A[1], fill: true }];
  }
}

// ---- el monigote ----
function figure(emo: EmotionTone, t: number, tx: string): Stroke[] {
  const bob = Math.sin(t * 2.2) * 5; const S: Pt = [500, 880 + bob], H: Pt = [500, 1060 + bob]; let lean = 0; if (emo === 'tension') lean = 22; if (emo === 'nostalgia') lean = -10;
  const sw = Math.sin(t * 6) * 14; let hx = 500 + lean + (emo === 'tension' ? Math.sin(t * 30) * 4 : 0); const hy = 765 + bob; const strokes: Stroke[] = [];
  const upper: Pt = [S[0] + lean * 0.6, S[1]];
  strokes.push({ p: [[hx, hy + 70], upper, H] });
  let aL: Pt[], aR: Pt[], lL: Pt[], lR: Pt[];
  if (emo === 'hook') { aL = [upper, [380, 800 + sw], [330, 650 + sw]]; aR = [upper, [620, 800 - sw], [670, 650 - sw]]; lL = [H, [440, 1160 + bob], [420, 1290]]; lR = [H, [560, 1160 + bob], [580, 1290]]; }
  else if (emo === 'nostalgia') { aL = [upper, [440, 990], [455, 1075]]; aR = [upper, [585, 930], [540, 840 + Math.sin(t * 2) * 4]]; lL = [H, [480, 1170], [470, 1290]]; lR = [H, [530, 1170], [545, 1290]]; }
  else if (emo === 'tension') { aL = [upper, [420, 850], [455, 740 + Math.sin(t * 25) * 3]]; aR = [upper, [585, 850], [560, 740 + Math.sin(t * 25 + 1) * 3]]; lL = [H, [455, 1170], [430, 1290]]; lR = [H, [565, 1170], [590, 1290]]; }
  else { aL = [upper, [385, 790 + sw * 0.6], [335, 665]]; aR = [upper, [615, 790 - sw * 0.6], [665, 665]]; lL = [H, [420, 1165], [380, 1290]]; lR = [H, [580, 1165], [620, 1290]]; }
  [aL, aR, lL, lR].forEach((p) => strokes.push({ p }));
  strokes.push({ p: circle(hx, hy, 70) });
  // cara
  const ey = hy - 14; const look = emo === 'nostalgia' ? -8 : 0;
  const eyeR = emo === 'hook' ? 9 : 6;
  strokes.push({ p: circle(hx - 24, ey + look, eyeR, 10), fill: true }, { p: circle(hx + 24, ey + look, eyeR, 10), fill: true });
  if (emo === 'hook') { strokes.push({ p: [[hx - 40, ey - 24], [hx - 14, ey - 32]] }, { p: [[hx + 40, ey - 24], [hx + 14, ey - 32]] }, { p: circle(hx, hy + 30, 15, 14) }); }
  else if (emo === 'nostalgia') strokes.push({ p: arc(hx, hy + 12, 30, 0.3, Math.PI - 0.3, 12) });
  else if (emo === 'tension') { strokes.push({ p: [[hx - 42, ey - 22], [hx - 14, ey - 12]] }, { p: [[hx + 42, ey - 22], [hx + 14, ey - 12]] }); const m: Pt[] = []; for (let i = 0; i <= 10; i++) m.push([hx - 25 + i * 5, hy + 36 + Math.sin(i * 1.6 + t * 10) * 5]); strokes.push({ p: m }); }
  else strokes.push({ p: arc(hx, hy + 6, 38, 0.15, Math.PI - 0.15, 14) });
  void tx; return strokes;
}
function extras(emo: EmotionTone, t: number, accent: string[]): Stroke[] {
  const o: Stroke[] = [];
  if (emo === 'hook') { for (const [dx, dy, a] of [[-150, -110, -0.5], [150, -110, 0.5], [0, -170, 0]] as const) { const x = 500 + dx, y = 730 + dy + Math.sin(t * 5 + dx) * 6; o.push({ p: [[x, y - 24], [x + Math.sin(a) * 6, y + 6]], c: accent[0], w: 1.4 }, { p: circle(x + Math.sin(a) * 8, y + 26, 3.5, 6), c: accent[0], fill: true }); } }
  if (emo === 'tension') { for (let i = 0; i < 3; i++) { const dy = ((t * 70 + i * 40) % 120); o.push({ p: [[600, 700 + dy], [596, 716 + dy], [604, 716 + dy], [600, 700 + dy]], c: accent[2], fill: true }); } o.push({ p: [[380, 690], [360, 670], [372, 662], [350, 640]], c: accent[1] }, { p: [[640, 690], [662, 670], [650, 662], [672, 640]], c: accent[1] }); }
  if (emo === 'resolution') for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + t; const r = 200 + Math.sin(t * 3 + i) * 12; const x = 500 + Math.cos(a) * r, y = 740 + Math.sin(a) * r * 0.8; o.push({ p: [[x - 12, y], [x + 12, y]], c: accent[i % 3] }, { p: [[x, y - 12], [x, y + 12]], c: accent[i % 3] }); }
  if (emo === 'nostalgia') for (let i = 0; i < 3; i++) o.push({ p: circle(640 + i * 28, 790 - i * 40, 8 + i * 8, 14), c: accent[2], w: 0.7 });
  return o;
}

function background(g: CanvasRenderingContext2D, w: number, h: number, pr: DoodlePreset, idx: number) {
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, pr.bg); gr.addColorStop(1, pr.bg2); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.save(); if (pr.grid) { g.strokeStyle = 'rgba(255,255,255,.05)'; g.lineWidth = 1; const st = w / 14; for (let x = 0; x < w; x += st) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } for (let y = 0; y < h; y += st) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); } }
  if (pr.paper) { for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(90,60,20,${0.03 + rnd(i + idx) * 0.05})`; g.fillRect(rnd(i * 3.1) * w, rnd(i * 7.7 + idx) * h, 1.5, 1.5); } g.strokeStyle = 'rgba(120,90,50,.10)'; g.lineWidth = 1; for (let y = h * 0.12; y < h; y += h * 0.045) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); } const v = g.createRadialGradient(w / 2, h / 2, w * 0.4, w / 2, h / 2, h * 0.75); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(80,50,10,.28)'); g.fillStyle = v; g.fillRect(0, 0, w, h); }
  if (pr.glow) { const hz = g.createRadialGradient(w / 2, h * 0.72, 10, w / 2, h * 0.72, w * 0.8); hz.addColorStop(0, 'rgba(255,46,166,.16)'); hz.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = hz; g.fillRect(0, 0, w, h); }
  g.restore();
}

export interface DoodleScene { emotion: EmotionTone; text: string; prompt?: string; idx: number }
/** Dibuja la escena (el trazo "se dibuja solo" durante ~1,1 s y luego el monigote respira/gesticula). */
export function drawDoodleScene(g: CanvasRenderingContext2D, w: number, h: number, lt: number, _d: number, sc: DoodleScene, pr: DoodlePreset) {
  background(g, w, h, pr, sc.idx);
  const k = Math.min(w / W0, h / H0), ox = (w - W0 * k) / 2, oy = (h - H0 * k) / 2; const t = lt; const frame = Math.floor(lt * 9);
  const strokes: Stroke[] = [{ p: [[260, 1292], [740, 1292]], c: pr.line, w: 0.7 }, ...figure(sc.emotion, t, sc.text), ...propStrokes(propFor(`${sc.text} ${sc.prompt ?? ''}`, sc.emotion), 745, 560, 200, pr.accent, t), ...extras(sc.emotion, t, pr.accent)];
  const len = (p: Pt[]) => { let L = 0; for (let i = 1; i < p.length; i++) L += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return L; };
  const lens = strokes.map((s) => (s.fill ? 6 : len(s.p))); const total = lens.reduce((a, b) => a + b, 0); const reveal = ease(lt / 1.1) * total;
  g.save(); g.translate(ox, oy - 120 * k); g.scale(k, k); g.lineCap = 'round'; g.lineJoin = 'round';
  let acc = 0; strokes.forEach((s, si) => {
    if (acc >= reveal) { acc += lens[si]; return; } const frac = s.fill ? 1 : clamp((reveal - acc) / Math.max(1, lens[si])); acc += lens[si];
    const col = s.c ?? pr.line; g.strokeStyle = col; g.fillStyle = col; g.lineWidth = pr.lineW * W0 * (s.w ?? 1); if (pr.glow) { g.shadowColor = col; g.shadowBlur = 18; }
    const wob = (i: number) => (rnd(si * 31 + i * 7 + frame * 13) - 0.5) * 3.2; // "temblor" de rotulador a 9 fps
    g.beginPath(); let drawn = 0; const target = lens[si] * frac;
    for (let i = 0; i < s.p.length; i++) {
      const [x, y] = s.p[i]; const px = x + wob(i), py = y + wob(i + 50);
      if (i === 0) { g.moveTo(px, py); continue; } const [qx, qy] = s.p[i - 1]; const seg = Math.hypot(x - qx, y - qy);
      if (s.fill || drawn + seg <= target) { g.lineTo(px, py); drawn += seg; } else { const r = (target - drawn) / Math.max(1e-6, seg); g.lineTo(qx + (x - qx) * r + wob(i), qy + (y - qy) * r + wob(i + 50)); break; }
    }
    if (s.fill) { g.fill(); } g.stroke(); g.shadowBlur = 0;
  });
  g.restore();
}

/** Marcador de "foto o clip real" cuando aún no hay medio: polaroid de archivo con la consulta sugerida. */
export function drawRealPlaceholder(g: CanvasRenderingContext2D, w: number, h: number, lt: number, d: number, query: string) {
  const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#3b2f24'); gr.addColorStop(1, '#14100c'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  const z = 1 + 0.05 * clamp(lt / Math.max(1, d)); g.save(); g.translate(w / 2, h * 0.42); g.rotate(-0.04); g.scale(z, z);
  const pw = w * 0.72, ph = pw * 1.15; g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(-pw / 2 + 10, -ph / 2 + 14, pw, ph); g.fillStyle = '#f3ecdc'; g.fillRect(-pw / 2, -ph / 2, pw, ph);
  const ig = g.createLinearGradient(0, -ph / 2, 0, ph / 2); ig.addColorStop(0, '#b79d7b'); ig.addColorStop(1, '#6f5a43'); g.fillStyle = ig; g.fillRect(-pw / 2 + pw * 0.06, -ph / 2 + pw * 0.06, pw * 0.88, ph * 0.76);
  g.fillStyle = 'rgba(243,236,220,.85)'; g.fillRect(-pw * 0.18, -ph / 2 - 14, pw * 0.36, 34); g.textAlign = 'center'; g.fillStyle = 'rgba(255,255,255,.85)'; g.font = `${Math.round(pw * 0.22)}px system-ui, sans-serif`; g.fillText('📷', 0, -ph * 0.04);
  g.fillStyle = '#2b2118'; g.font = `700 ${Math.round(pw * 0.058)}px system-ui, sans-serif`; const q = query.length > 34 ? query.slice(0, 33) + '…' : query; g.fillText(q, 0, ph / 2 - pw * 0.09); g.restore();
  g.textAlign = 'center'; g.fillStyle = 'rgba(255,255,255,.75)'; g.font = `600 ${Math.round(w * 0.034)}px system-ui, sans-serif`; g.fillText('Foto/clip de archivo: súbelo en esta escena', w / 2, h * 0.93);
}
