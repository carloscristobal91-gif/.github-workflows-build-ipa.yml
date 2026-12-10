// ⚡ Explicativo Viral (Estilo Que.Cambia): renderer 2D Canvas neo-brutalista (pegatinas cinéticas, mundos, props vectoriales, mascota y karaoke).
// Determinista: todo depende de (t, d, escena); sirve igual para la vista previa en vivo y para la exportación MP4 frame a frame.
import '@fontsource/montserrat/latin-900.css';
import '@fontsource/anton/latin-400.css';
import '@fontsource/plus-jakarta-sans/latin-800.css';

type G = CanvasRenderingContext2D;
export type WorldTheme = 'dark_spotlight' | 'yellow_pop' | 'offwhite_grid';
export type PropType = 'comparison_cards' | 'podium_123' | 'magnifier_scan' | 'journey_path' | 'stat_versus' | 'none';
export type MascotPose = 'pointing_up' | 'holding_magnifier' | 'shrugging' | 'celebrating';
export const WORLD_THEMES: WorldTheme[] = ['dark_spotlight', 'yellow_pop', 'offwhite_grid'];
export const PROP_TYPES: PropType[] = ['comparison_cards', 'podium_123', 'magnifier_scan', 'journey_path', 'stat_versus', 'none'];
export const MASCOT_POSES: MascotPose[] = ['pointing_up', 'holding_magnifier', 'shrugging', 'celebrating'];
export const PILL_TAGS = ['OBVIO', 'DATO CLAVE', 'MIRA ESTO'];
export type IconKind = 'euro' | 'clock' | 'star' | 'bolt' | 'trophy' | 'chart' | 'check' | 'flame' | 'phone' | 'heart';
export interface PropData {
  cards?: { label: string; value?: string; icon?: IconKind }[]; winner?: number;
  podium?: { label: string; icon?: IconKind }[]; // [1.º, 2.º, 3.º]
  numbers?: { label: string; value: string }[]; focus?: number;
  milestones?: { label: string; badge?: 'clock' | 'euro' }[];
  versus?: { leftLabel: string; leftValue: number; rightLabel: string; rightValue: number; unit?: string };
}
export interface ExplainerScene { text: string; stickerWords: string[]; pillTag?: string; worldTheme: WorldTheme; propType: PropType; propData: PropData; mascotPose: MascotPose; voiceDur?: number }

export const F_STICKER = '"Anton", "Montserrat", Impact, sans-serif';
export const F_HEAVY = '"Montserrat", "Arial Black", Impact, sans-serif';
export const F_SUB = '"Plus Jakarta Sans", "Montserrat", system-ui, sans-serif';
export const YELLOW = '#FACC15', JET = '#111111', GREEN = '#22C55E', INK = '#000000';
const TILTS = [-2.5, 2, -1.5, 2.5];

/** Carga de tipografías: el Canvas las usa idénticas y sin conexión (woff2 empaquetadas en la app). */
let fontsP: Promise<void> | null = null;
export function ensureExplainerFonts(): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return Promise.resolve();
  return (fontsP ??= Promise.all([document.fonts.load('400 64px Anton'), document.fonts.load('900 40px Montserrat'), document.fonts.load('800 40px "Plus Jakarta Sans"'), document.fonts.load('900 40px Montserrat', 'ÁÉÍÓÚÑ¿¡')]).then(() => document.fonts.ready).then(() => undefined).catch(() => undefined));
}
if (typeof document !== 'undefined') void ensureExplainerFonts();

const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const easeOut = (x: number) => 1 - Math.pow(1 - clamp(x), 3);
const easeInOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
/** cubic-bezier(.65,0,.35,1) por bisección. */
export function bezier(x: number, x1 = 0.65, y1 = 0, x2 = 0.35, y2 = 1) {
  const bx = (t: number) => 3 * (1 - t) * (1 - t) * t * x1 + 3 * (1 - t) * t * t * x2 + t * t * t; const by = (t: number) => 3 * (1 - t) * (1 - t) * t * y1 + 3 * (1 - t) * t * t * y2 + t * t * t;
  let lo = 0, hi = 1; for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (bx(m) < x) lo = m; else hi = m; } return by((lo + hi) / 2);
}
/** Spring con rebote para entradas de props/podio. */
export const spring = (t: number, at: number, k = 1) => { const x = t - at; if (x <= 0) return 0; const e = Math.exp(-5.2 * x) * Math.cos(11 * x); return 1 - e * k; };
/** Pop de pegatina: escala 0.55 → 1.08 → 1.0 en 220 ms. */
export function stickerPop(t: number, at: number) {
  const dt = t - at; if (dt < 0) return { s: 0, a: 0 }; const p = dt / 0.22; if (p >= 1) return { s: 1, a: 1 };
  const s = p < 0.65 ? 0.55 + 0.53 * easeOut(p / 0.65) : 1.08 - 0.08 * easeInOut((p - 0.65) / 0.35); return { s, a: clamp(dt / 0.07) };
}
const rr = (g: G, x: number, y: number, w: number, h: number, r: number) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
/** Caja neo-brutalista: sombra dura + relleno + borde grueso negro. */
function box(g: G, x: number, y: number, w: number, h: number, fill: string, u: number, r = 16, sh = 5) { g.save(); g.fillStyle = INK; rr(g, x + sh * u, y + sh * u, w, h, r * u); g.fill(); g.fillStyle = fill; rr(g, x, y, w, h, r * u); g.fill(); g.lineWidth = 3 * u; g.strokeStyle = INK; g.stroke(); g.restore(); }

// ---------------------------------------------------------------- Mundos
export const isDarkWorld = (w: WorldTheme) => w === 'dark_spotlight';
export function drawWorld(g: G, w: number, h: number, t: number, theme: WorldTheme) {
  const u = Math.min(w, h) / 1080; g.save();
  if (theme === 'dark_spotlight') {
    g.fillStyle = '#131418'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(255,255,255,0.06)'; g.lineWidth = 2 * u; const vy = h * 0.46, vx = w / 2;
    for (let i = -14; i <= 14; i++) { g.beginPath(); g.moveTo(vx + i * 12 * u, vy); g.lineTo(vx + i * 150 * u, h); g.stroke(); }
    const sc = (t * 0.35) % 1; for (let i = 0; i < 12; i++) { const k = (i + sc) / 12, y = vy + (h - vy) * k * k; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    const rg = g.createRadialGradient(w / 2, -h * 0.04, 0, w / 2, -h * 0.04, h * 0.72); rg.addColorStop(0, 'rgba(255,190,110,0.30)'); rg.addColorStop(0.5, 'rgba(255,170,90,0.08)'); rg.addColorStop(1, 'rgba(255,170,90,0)'); g.fillStyle = rg; g.fillRect(0, 0, w, h);
  } else {
    const yel = theme === 'yellow_pop'; g.fillStyle = yel ? YELLOW : '#F6F6F2'; g.fillRect(0, 0, w, h);
    g.strokeStyle = yel ? 'rgba(17,17,17,0.09)' : 'rgba(17,17,17,0.07)'; g.lineWidth = 2 * u; const s = 54 * u, o = (t * 6 * u) % s;
    for (let x = -o; x < w; x += s) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } for (let y = -o; y < h; y += s) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    g.strokeStyle = yel ? 'rgba(17,17,17,0.22)' : 'rgba(17,17,17,0.16)'; g.lineWidth = 3 * u; for (const [cx, cy] of [[0.08, 0.25], [0.92, 0.62], [0.12, 0.9]]) { g.beginPath(); g.moveTo(cx * w - 16 * u, cy * h); g.lineTo(cx * w + 16 * u, cy * h); g.moveTo(cx * w, cy * h - 16 * u); g.lineTo(cx * w, cy * h + 16 * u); g.stroke(); }
  }
  g.restore();
}

// ---------------------------------------------------------------- Pegatinas cinéticas
/** Instante (s) en que aparece cada pegatina: sigue la posición de su palabra en la locución real (proporción de caracteres × duración de la voz). */
export function stickerTimes(text: string, words: string[], d: number, voiceDur?: number): number[] {
  const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9ñ ]/g, ' ').replace(/\s+/g, ' ').trim(); const nt = norm(text); const span = Math.max(0.8, voiceDur && voiceDur > 0.2 ? voiceDur : d - 0.7); const lead = 0.18;
  let prev = -1; return words.map((wd, k) => { const key = norm(wd).split(' ')[0]; let idx = key ? nt.indexOf(key, 0) : -1; const frac = idx >= 0 ? idx / Math.max(1, nt.length) : (k + 0.5) / (words.length + 1); let at = lead + frac * span * 0.82; at = Math.max(at, prev + 0.2, lead + k * 0.18); at = Math.min(at, Math.max(lead, d - 0.6)); if (k === 0) at = Math.min(at, 0.3); prev = at; return at; }); // el primer bloque entra enseguida
}
export function drawStickers(g: G, w: number, h: number, t: number, s: ExplainerScene, d: number) {
  const u = Math.min(w, h) / 1080; const words = s.stickerWords.slice(0, 4); if (!words.length) return;
  const times = stickerTimes(s.text, words, d, s.voiceDur); const fs = (words.length > 3 ? 96 : 112) * u; g.save(); g.textBaseline = 'middle'; g.textAlign = 'center';
  g.font = `400 ${fs}px ${F_STICKER}`; const pad = 30 * u, bh = fs * 1.2; const widths = words.map((x) => g.measureText(x.toUpperCase()).width + pad * 2);
  const gap = 12 * u, total = words.length * bh + (words.length - 1) * gap; const y0 = Math.max(h * 0.075, 70 * u) + (s.pillTag ? 44 * u : 0); void total;
  if (s.pillTag) { const p = stickerPop(t, 0.05); if (p.a > 0) { const fsz = 34 * u; g.font = `900 ${fsz}px ${F_HEAVY}`; const tw = g.measureText(s.pillTag).width + 44 * u, ph = fsz * 1.6; g.save(); g.globalAlpha = p.a; g.translate(w * 0.5 - widths[0] * 0.38, y0 - 24 * u); g.rotate((-4 * Math.PI) / 180); g.scale(p.s, p.s); box(g, -tw / 2, -ph / 2, tw, ph, '#fff', u, ph / 2 / u, 4); g.fillStyle = JET; g.fillText(s.pillTag, 0, 2 * u); g.restore(); } }
  words.forEach((wd, k) => {
    const p = stickerPop(t, times[k]); if (p.a <= 0) return; const dark = k % 2 === 0; const x = w * 0.5 + (k % 2 ? 1 : -1) * Math.min(w * 0.035, 26 * u) * (k ? 1 : 0.4); const y = y0 + k * (bh + gap) + bh / 2;
    g.save(); g.globalAlpha = p.a; g.translate(x, y); g.rotate((TILTS[k % TILTS.length] * Math.PI) / 180); g.scale(p.s, p.s);
    g.font = `400 ${fs}px ${F_STICKER}`; box(g, -widths[k] / 2, -bh / 2, widths[k], bh, dark ? JET : YELLOW, u, 10, 5); g.fillStyle = dark ? '#FFFFFF' : JET; g.fillText(wd.toUpperCase(), 0, fs * 0.04); g.restore();
  });
  g.restore();
}

// ---------------------------------------------------------------- Iconos vectoriales
function icon(g: G, k: IconKind | undefined, cx: number, cy: number, r: number, u: number) {
  g.save(); g.translate(cx, cy); g.lineWidth = 3 * u; g.strokeStyle = INK; g.fillStyle = INK; g.lineJoin = 'round'; g.lineCap = 'round'; const R = r;
  switch (k) {
    case 'euro': g.font = `900 ${R * 1.5}px ${F_HEAVY}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('€', 0, R * 0.06); break;
    case 'clock': g.beginPath(); g.arc(0, 0, R * 0.78, 0, 7); g.fillStyle = '#fff'; g.fill(); g.stroke(); g.beginPath(); g.moveTo(0, -R * 0.45); g.lineTo(0, 0); g.lineTo(R * 0.34, R * 0.2); g.stroke(); break;
    case 'star': g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rad = i % 2 ? R * 0.34 : R * 0.82; g.lineTo(Math.cos(a) * rad, Math.sin(a) * rad); } g.closePath(); g.fillStyle = YELLOW; g.fill(); g.stroke(); break;
    case 'bolt': g.beginPath(); g.moveTo(R * 0.2, -R * 0.85); g.lineTo(-R * 0.5, R * 0.1); g.lineTo(-R * 0.02, R * 0.1); g.lineTo(-R * 0.2, R * 0.85); g.lineTo(R * 0.5, -R * 0.15); g.lineTo(R * 0.04, -R * 0.15); g.closePath(); g.fillStyle = YELLOW; g.fill(); g.stroke(); break;
    case 'trophy': g.beginPath(); g.moveTo(-R * 0.5, -R * 0.7); g.lineTo(R * 0.5, -R * 0.7); g.lineTo(R * 0.4, R * 0.05); g.quadraticCurveTo(0, R * 0.5, -R * 0.4, R * 0.05); g.closePath(); g.fillStyle = YELLOW; g.fill(); g.stroke(); g.beginPath(); g.moveTo(0, R * 0.3); g.lineTo(0, R * 0.65); g.moveTo(-R * 0.35, R * 0.7); g.lineTo(R * 0.35, R * 0.7); g.stroke(); break;
    case 'chart': g.fillStyle = YELLOW; for (let i = 0; i < 3; i++) { const bh = R * (0.7 + i * 0.5) * 0.9; g.beginPath(); g.rect(-R * 0.75 + i * R * 0.55, R * 0.7 - bh, R * 0.42, bh); g.fill(); g.stroke(); } break;
    case 'check': g.lineWidth = 6 * u; g.strokeStyle = GREEN; g.beginPath(); g.moveTo(-R * 0.5, 0); g.lineTo(-R * 0.1, R * 0.4); g.lineTo(R * 0.55, -R * 0.4); g.stroke(); break;
    case 'flame': g.beginPath(); g.moveTo(0, -R * 0.85); g.quadraticCurveTo(R * 0.9, 0, R * 0.3, R * 0.7); g.quadraticCurveTo(0, R * 0.95, -R * 0.3, R * 0.7); g.quadraticCurveTo(-R * 0.9, 0, 0, -R * 0.85); g.fillStyle = '#FB923C'; g.fill(); g.stroke(); break;
    case 'phone': g.beginPath(); g.roundRect(-R * 0.42, -R * 0.78, R * 0.84, R * 1.56, R * 0.14); g.fillStyle = '#fff'; g.fill(); g.stroke(); g.beginPath(); g.arc(0, R * 0.56, R * 0.07, 0, 7); g.fill(); break;
    default: g.beginPath(); g.moveTo(0, R * 0.75); g.bezierCurveTo(-R * 1.1, -R * 0.1, -R * 0.5, -R * 0.9, 0, -R * 0.3); g.bezierCurveTo(R * 0.5, -R * 0.9, R * 1.1, -R * 0.1, 0, R * 0.75); g.fillStyle = '#EF4444'; g.fill(); g.stroke();
  }
  g.restore();
}
const badge = (g: G, cx: number, cy: number, r: number, k: IconKind | undefined, u: number, fill = YELLOW) => { g.save(); g.fillStyle = INK; g.beginPath(); g.arc(cx + 4 * u, cy + 4 * u, r, 0, 7); g.fill(); g.fillStyle = fill; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill(); g.lineWidth = 3 * u; g.strokeStyle = INK; g.stroke(); g.restore(); icon(g, k, cx, cy, r * 0.8, u); };
const fit = (g: G, txt: string, maxW: number, font: (px: number) => string, px: number) => { let p = px; g.font = font(p); while (g.measureText(txt).width > maxW && p > 14) { p -= 2; g.font = font(p); } return p; };

// ---------------------------------------------------------------- Props
interface Area { x: number; y: number; w: number; h: number }
type Focus = { x: number; y: number };
const num = (v?: string) => { const m = (v ?? '').replace(/\./g, '').replace(',', '.').match(/-?\d+(\.\d+)?/); return m ? parseFloat(m[0]) : NaN; };

function cardsProp(g: G, a: Area, t: number, d: number, u: number, data: PropData, theme: WorldTheme): Focus {
  const cards = (data.cards?.length ? data.cards : [{ label: 'Opción A', value: '—', icon: 'star' as IconKind }, { label: 'Opción B', value: '—', icon: 'bolt' as IconKind }, { label: 'Opción C', value: '—', icon: 'chart' as IconKind }]).slice(0, 4); const n = cards.length;
  const vals = cards.map((c) => num(c.value)); let win = data.winner != null && data.winner >= 0 && data.winner < n ? data.winner : vals.some(Number.isFinite) ? vals.indexOf(Math.max(...vals.map((v) => (Number.isFinite(v) ? v : -Infinity)))) : n - 1; if (win === 0 && n > 1) win = n - 1 > 0 ? n - 1 : 0;
  const gap = 16 * u, ch = Math.min(150 * u, (a.h - gap * (n - 1)) / n), tSort = Math.max(1.3, d * 0.46), sp = spring(t, tSort + 0.35, 0.9), flash = clamp((t - tSort) / 0.35) * (1 - clamp((t - tSort - 0.35) / 0.45));
  const slot = (k: number) => a.y + k * (ch + gap); let fx = a.x + a.w / 2, fy = slot(win) + ch / 2;
  const order = cards.map((_, i) => i).sort((p, q) => (p === win ? -1 : q === win ? 1 : p - q)); // rango final: ganadora primero
  const draw = (i: number) => {
    const k0 = i, k1 = order.indexOf(i), y = slot(k0) + (slot(k1) - slot(k0)) * clamp(sp, 0, 1.12); const pop = spring(t, 0.25 + i * 0.16); if (pop <= 0.01) return; const isW = i === win; const lose = !isW && t > tSort + 0.3; const dim = lose ? 1 - 0.42 * clamp((t - tSort - 0.3) / 0.4) : 1;
    g.save(); g.globalAlpha = clamp(pop * 1.6) * dim; const sx = (1 - clamp(pop, 0, 1)) * -80 * u; g.translate(sx, 0);
    const x = a.x, cw = a.w; box(g, x, y, cw, ch, isW && flash > 0 ? `rgb(${Math.round(255 - 221 * flash)},255,${Math.round(255 - 161 * flash)})` : '#fff', u, 18, 5);
    if (isW && t > tSort) { g.lineWidth = (5 + 5 * flash) * u; g.strokeStyle = GREEN; rr(g, x - 3 * u, y - 3 * u, cw + 6 * u, ch + 6 * u, 20 * u); g.stroke(); }
    badge(g, x + ch * 0.55, y + ch / 2, ch * 0.33, cards[i].icon, u); g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillStyle = JET; const lx = x + ch * 1.05, mw = cw - ch * 1.1 - (cards[i].value ? cw * 0.3 : 0);
    const lp = fit(g, cards[i].label.toUpperCase(), mw, (p) => `900 ${p}px ${F_HEAVY}`, 38 * u); g.font = `900 ${lp}px ${F_HEAVY}`; g.fillText(cards[i].label.toUpperCase(), lx, y + ch / 2);
    if (cards[i].value) { g.textAlign = 'right'; const vp = fit(g, cards[i].value!, cw * 0.3, (p) => `400 ${p}px ${F_STICKER}`, 70 * u); g.font = `400 ${vp}px ${F_STICKER}`; g.fillText(cards[i].value!, x + cw - 24 * u, y + ch / 2 + 2 * u); }
    if (isW && t > tSort + 0.2) { const bp = spring(t, tSort + 0.25); g.save(); g.translate(x + cw - 28 * u, y + 6 * u); g.rotate((8 * Math.PI) / 180); g.scale(bp, bp); g.fillStyle = INK; g.beginPath(); g.arc(3 * u, 3 * u, 30 * u, 0, 7); g.fill(); g.fillStyle = GREEN; g.beginPath(); g.arc(0, 0, 30 * u, 0, 7); g.fill(); g.lineWidth = 3 * u; g.strokeStyle = INK; g.stroke(); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `400 ${34 * u}px ${F_STICKER}`; g.fillText('#1', 0, 2 * u); g.restore(); }
    g.restore(); if (isW) { fx = x + cw / 2; fy = y + ch / 2; }
  };
  const idx = cards.map((_, i) => i).sort((p, q) => (p === win ? 1 : q === win ? -1 : p - q)); idx.forEach(draw); void theme; return { x: fx, y: fy };
}

function podiumProp(g: G, a: Area, t: number, u: number, data: PropData): Focus {
  const pd = (data.podium?.length ? data.podium : [{ label: 'Ganador', icon: 'trophy' as IconKind }, { label: 'Segundo', icon: 'star' as IconKind }, { label: 'Tercero', icon: 'bolt' as IconKind }]).slice(0, 3); while (pd.length < 3) pd.push({ label: '—', icon: 'star' });
  const cw = a.w * 0.3, base = a.y + a.h, hs = [a.h * 0.62, a.h * 0.46, a.h * 0.34]; const pos = [{ rank: 2, xi: 0, col: '#fff', delay: 0.5 }, { rank: 1, xi: 1, col: YELLOW, delay: 0.75 }, { rank: 3, xi: 2, col: JET, delay: 0.3 }]; let fx = a.x + a.w / 2, fy = a.y;
  pos.forEach((p) => {
    const k = clamp(spring(t, p.delay, 0.8), 0, 1.1), bh = hs[p.rank - 1] * k, x = a.x + p.xi * (a.w - cw) / 2 + (a.w - cw * 3) / 2 * 0 + (p.xi - 1) * 0 + 0; const xx = a.x + (a.w - cw * 3 - 20 * u) / 2 + p.xi * (cw + 10 * u);
    if (k <= 0.02) return; void x; box(g, xx, base - bh, cw, bh, p.col, u, 6, 6); g.fillStyle = p.col === JET ? '#fff' : JET; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `400 ${Math.min(bh * 0.6, 130 * u)}px ${F_STICKER}`; g.fillText(String(p.rank), xx + cw / 2, base - bh / 2 + 4 * u);
    const it = pd[p.rank - 1], bob = Math.sin(t * 4 + p.rank) * 5 * u, ip = clamp(spring(t, p.delay + 0.35)); if (ip > 0.02) { g.save(); g.globalAlpha = clamp(ip * 1.5); badge(g, xx + cw / 2, base - bh - 52 * u + bob - (1 - Math.min(1, ip)) * 40 * u, 46 * u, it.icon, u, p.rank === 1 ? YELLOW : '#fff');
      g.font = `900 ${28 * u}px ${F_HEAVY}`; const tw = Math.min(cw, g.measureText(it.label.toUpperCase()).width + 24 * u); g.fillStyle = '#fff'; box(g, xx + cw / 2 - tw / 2, base - bh - 130 * u + bob, tw, 40 * u, '#fff', u, 8, 3); g.fillStyle = JET; g.fillText(it.label.toUpperCase(), xx + cw / 2, base - bh - 110 * u + bob); g.restore(); }
    if (p.rank === 1) { fx = xx + cw / 2; fy = base - bh - 52 * u; }
  });
  return { x: fx, y: fy };
}

function magnifierProp(g: G, a: Area, t: number, d: number, u: number, data: PropData): Focus {
  const nums = (data.numbers?.length ? data.numbers : [{ label: 'Antes', value: '100' }, { label: 'Ahora', value: '250' }, { label: 'Meta', value: '500' }]).slice(0, 4); const n = nums.length; const focus = clamp(data.focus ?? n - 1, 0, n - 1) | 0;
  const cw = (a.w - 18 * u * (n - 1)) / n, ch = Math.min(a.h * 0.62, 230 * u), cy = a.y + (a.h - ch) / 2;
  const row = (g2: G, alpha: number) => nums.forEach((x, i) => { const pop = spring(t, 0.2 + i * 0.14); if (pop <= 0.01) return; g2.save(); g2.globalAlpha = clamp(pop * 1.6) * alpha; const xx = a.x + i * (cw + 18 * u), yy = cy + (1 - Math.min(1, pop)) * 50 * u; box(g2, xx, yy, cw, ch, i === focus ? '#fff' : '#fff', u, 16, 5); g2.textAlign = 'center'; g2.textBaseline = 'middle'; g2.fillStyle = '#555'; g2.font = `900 ${Math.min(30 * u, cw * 0.2)}px ${F_HEAVY}`; g2.fillText(x.label.toUpperCase(), xx + cw / 2, yy + ch * 0.22); const vp = fit(g2, x.value, cw * 0.86, (p) => `400 ${p}px ${F_STICKER}`, 96 * u); g2.font = `400 ${vp}px ${F_STICKER}`; g2.fillStyle = JET; g2.fillText(x.value, xx + cw / 2, yy + ch * 0.62); g2.restore(); });
  row(g, 1);
  const t0 = 0.9, t1 = Math.max(t0 + 1.2, d * 0.62); const p = easeInOut((t - t0) / (t1 - t0)); const tx = (i: number) => a.x + i * (cw + 18 * u) + cw / 2; const lx = tx(0) + (tx(focus) - tx(0)) * p + Math.sin(t * 3) * 6 * u * (1 - p), ly = cy + ch * 0.55 + Math.sin(t * 2.2) * 10 * u * (1 - p);
  const zoom = 1 + 0.9 * easeOut((t - t1) / 0.5); const R = (86 + 24 * easeOut((t - t1) / 0.5)) * u; const show = clamp((t - t0 + 0.3) / 0.3);
  if (show > 0) { g.save(); g.globalAlpha = show; g.save(); g.beginPath(); g.arc(lx, ly, R, 0, 7); g.clip(); g.fillStyle = '#fff'; g.fillRect(lx - R, ly - R, R * 2, R * 2); g.translate(lx, ly); g.scale(zoom, zoom); g.translate(-lx, -ly); row(g, 1); g.restore();
    g.lineWidth = 9 * u; g.strokeStyle = INK; g.beginPath(); g.arc(lx, ly, R, 0, 7); g.stroke(); g.lineWidth = 3 * u; g.strokeStyle = '#fff'; g.beginPath(); g.arc(lx, ly, R - 7 * u, 0, 7); g.stroke();
    g.lineCap = 'round'; g.lineWidth = 20 * u; g.strokeStyle = INK; g.beginPath(); g.moveTo(lx + R * 0.7, ly + R * 0.7); g.lineTo(lx + R * 1.45, ly + R * 1.45); g.stroke(); g.lineWidth = 11 * u; g.strokeStyle = YELLOW; g.beginPath(); g.moveTo(lx + R * 0.78, ly + R * 0.78); g.lineTo(lx + R * 1.4, ly + R * 1.4); g.stroke(); g.restore(); }
  return { x: lx, y: ly };
}

function journeyProp(g: G, a: Area, t: number, d: number, u: number, data: PropData): Focus {
  const ms = (data.milestones?.length ? data.milestones : [{ label: 'Inicio', badge: 'clock' as const }, { label: 'Proceso', badge: 'clock' as const }, { label: 'Meta', badge: 'euro' as const }]).slice(0, 4); const n = ms.length;
  const pts = ms.map((_, i) => ({ x: a.x + a.w * (i % 2 ? 0.78 : 0.2), y: a.y + a.h * (n === 1 ? 0.5 : 0.1 + (0.8 * (n - 1 - i)) / (n - 1)) })); // de abajo hacia arriba en S
  const poly: { x: number; y: number }[] = []; const segs: [typeof pts[0], typeof pts[0], typeof pts[0], typeof pts[0]][] = [];
  for (let i = 0; i < n - 1; i++) { const p0 = pts[i], p1 = pts[i + 1]; const c1 = { x: p0.x, y: (p0.y + p1.y) / 2 + (p1.y - p0.y) * 0.1 }, c2 = { x: p1.x, y: (p0.y + p1.y) / 2 - (p1.y - p0.y) * 0.1 }; segs.push([p0, c1, c2, p1]); for (let k = 0; k <= 36; k++) { const s = k / 36, m = 1 - s; poly.push({ x: m * m * m * p0.x + 3 * m * m * s * c1.x + 3 * m * s * s * c2.x + s * s * s * p1.x, y: m * m * m * p0.y + 3 * m * m * s * c1.y + 3 * m * s * s * c2.y + s * s * s * p1.y }); } }
  const prog = easeInOut((t - 0.5) / Math.max(1.6, d * 0.6)); const cut = Math.floor(prog * (poly.length - 1));
  const path = (arr: { x: number; y: number }[]) => { g.beginPath(); arr.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); };
  g.save(); g.lineCap = 'round'; g.setLineDash([26 * u, 18 * u]); g.lineDashOffset = -t * 40 * u; g.lineWidth = 12 * u; g.strokeStyle = 'rgba(0,0,0,0.25)'; path(poly); g.stroke(); g.strokeStyle = INK; path(poly.slice(0, cut + 1)); g.stroke(); g.setLineDash([]); g.restore();
  ms.forEach((m, i) => { const reached = poly.length ? i === 0 || cut >= (i * (poly.length - 1)) / (n - 1) - 2 : true; const pop = reached ? spring(t, 0.4 + (i === 0 ? 0 : (i / (n - 1)) * Math.max(1.6, d * 0.6) * 0.8 + 0.4)) : 0; if (pop <= 0.02) return; const p = pts[i]; g.save(); g.translate(p.x, p.y); g.scale(Math.min(1.1, pop), Math.min(1.1, pop)); badge(g, 0, 0, 44 * u, m.badge === 'euro' ? 'euro' : 'clock', u, i === n - 1 ? GREEN : '#fff'); g.font = `900 ${28 * u}px ${F_HEAVY}`; const tw = g.measureText(m.label.toUpperCase()).width + 28 * u; const side = p.x > a.x + a.w / 2 ? -1 : 1; box(g, side > 0 ? 58 * u : -58 * u - tw, -22 * u, tw, 44 * u, '#fff', u, 10, 3); g.fillStyle = JET; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(m.label.toUpperCase(), (side > 0 ? 58 * u : -58 * u - tw) + 14 * u, 2 * u); g.restore(); });
  const mk = poly[Math.max(0, Math.min(poly.length - 1, cut))] ?? pts[0]; if (poly.length) { g.save(); g.translate(mk.x, mk.y - 6 * u + Math.sin(t * 8) * 3 * u); badge(g, 0, 0, 30 * u, 'bolt', u, YELLOW); g.restore(); } void segs;
  return mk;
}

function versusProp(g: G, a: Area, t: number, u: number, data: PropData, theme: WorldTheme): Focus {
  const v = data.versus ?? { leftLabel: 'ANTES', leftValue: 100, rightLabel: 'AHORA', rightValue: 250, unit: '' }; const gap = 26 * u, pw = (a.w - gap) / 2, ph = Math.min(a.h, 460 * u), y = a.y + (a.h - ph) / 2;
  const roll = (to: number, at: number) => to * easeOut((t - at) / 1.1); const fmt = (x: number) => (Math.abs(x) >= 100 || Number.isInteger(to0(x)) ? Math.round(x).toLocaleString('es-ES') : x.toFixed(1).replace('.', ',')); const to0 = (x: number) => x;
  [{ lab: v.leftLabel, val: v.leftValue, x: a.x, fill: '#fff', at: 0.55, k: 0.2 }, { lab: v.rightLabel, val: v.rightValue, x: a.x + pw + gap, fill: theme === 'yellow_pop' ? '#fff' : YELLOW, at: 0.85, k: 0.4 }].forEach((p, i) => {
    const pop = spring(t, p.k); if (pop <= 0.02) return; g.save(); g.globalAlpha = clamp(pop * 1.6); g.translate(0, (1 - Math.min(1, pop)) * 60 * u * (i ? 1 : -1)); box(g, p.x, y, pw, ph, p.fill, u, 18, 6); g.fillStyle = JET; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = INK; rr(g, p.x + pw / 2 - Math.min(pw * 0.42, 150 * u), y + 28 * u, Math.min(pw * 0.84, 300 * u), 56 * u, 12 * u); g.fill(); g.fillStyle = i ? YELLOW : '#fff'; g.font = `900 ${34 * u}px ${F_HEAVY}`; g.fillText(p.lab.toUpperCase(), p.x + pw / 2, y + 57 * u);
    const txt = fmt(roll(p.val, p.at)) + (v.unit ?? ''); const sz = fit(g, txt, pw * 0.88, (q) => `400 ${q}px ${F_STICKER}`, 150 * u); g.font = `400 ${sz}px ${F_STICKER}`; g.fillStyle = JET; g.fillText(txt, p.x + pw / 2, y + ph * 0.62); g.restore();
  });
  const vp = spring(t, 0.5); if (vp > 0.02) { g.save(); g.translate(a.x + pw + gap / 2, y + ph / 2); g.scale(Math.min(1.1, vp), Math.min(1.1, vp)); g.rotate((-8 * Math.PI) / 180); g.fillStyle = INK; g.beginPath(); g.arc(4 * u, 4 * u, 46 * u, 0, 7); g.fill(); g.fillStyle = JET; g.beginPath(); g.arc(0, 0, 46 * u, 0, 7); g.fill(); g.lineWidth = 3 * u; g.strokeStyle = '#fff'; g.stroke(); g.fillStyle = '#fff'; g.font = `400 ${46 * u}px ${F_STICKER}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('VS', 0, 3 * u); g.restore(); }
  return { x: a.x + pw * 1.5 + gap, y: y + ph * 0.6 };
}

// ---------------------------------------------------------------- Mascota
/** Silueta de tinta negra en forma de «?» con ojos blancos que parpadean y siguen la infografía. Anclada en (84 %, 76 %). */
export function drawMascot(g: G, w: number, h: number, t: number, pose: MascotPose, look: Focus, theme: WorldTheme, d: number) {
  const u = Math.min(w, h) / 1080; const S = 330 * u; const cx = w * 0.84, cy = h * 0.76; const pop = spring(t, 0.45, 0.8); if (pop <= 0.02) return;
  const bob = pose === 'celebrating' ? -Math.abs(Math.sin(t * 6)) * 0.07 * S : Math.sin(t * 3) * 0.012 * S; const rot = pose === 'shrugging' ? Math.sin(t * 5) * 0.05 : pose === 'celebrating' ? Math.sin(t * 6) * 0.06 : 0;
  g.save(); g.translate(cx, cy + bob); g.rotate(rot); g.scale(Math.min(1.1, pop), Math.min(1.1, pop)); g.lineCap = 'round'; g.lineJoin = 'round';
  const dark = isDarkWorld(theme); const stroke = (path: () => void, lw: number) => { path(); if (dark) { g.strokeStyle = '#fff'; g.lineWidth = lw + 7 * u; g.stroke(); } g.strokeStyle = INK; g.lineWidth = lw; g.stroke(); };
  const P = (x: number, y: number) => [x * S, y * S] as const;
  // cuerpo: cola curva de signo de interrogación
  const body = () => { g.beginPath(); g.moveTo(...P(0, -0.05)); g.bezierCurveTo(...P(0.22, 0.0), ...P(0.18, 0.2), ...P(0.02, 0.24)); g.bezierCurveTo(...P(-0.04, 0.26), ...P(-0.02, 0.32), ...P(0, 0.34)); }; stroke(body, 0.085 * S);
  const arm = (pts: [number, number][], lw = 0.03 * S) => stroke(() => { g.beginPath(); g.moveTo(...P(...pts[0])); for (let i = 1; i < pts.length; i++) g.lineTo(...P(...pts[i])); }, lw);
  const hand = (x: number, y: number) => { g.beginPath(); g.arc(...P(x, y), 0.032 * S, 0, 7); if (dark) { g.fillStyle = '#fff'; g.arc(...P(x, y), 0.032 * S + 3 * u, 0, 7); } g.fillStyle = INK; g.fill(); };
  const wob = Math.sin(t * 5) * 0.015;
  if (pose === 'pointing_up') { arm([[0.03, 0.12], [0.2, 0.12], [0.27 + wob, -0.1 - wob]]); hand(0.27 + wob, -0.1 - wob); arm([[0.27 + wob, -0.1 - wob], [0.27 + wob, -0.2 - wob]], 0.022 * S); arm([[0.0, 0.14], [-0.14, 0.24]]); hand(-0.14, 0.24); }
  else if (pose === 'holding_magnifier') { const mx = 0.34 + Math.sin(t * 2) * 0.02, my = 0.0; arm([[0.03, 0.12], [0.18, 0.14], [mx - 0.05, my + 0.06]]); g.save(); g.lineWidth = 0.03 * S; stroke(() => { g.beginPath(); g.moveTo(...P(mx - 0.03, my + 0.04)); g.lineTo(...P(mx + 0.02, my + 0.09)); }, 0.03 * S); g.beginPath(); g.arc(...P(mx - 0.04, my - 0.03), 0.075 * S, 0, 7); g.fillStyle = 'rgba(255,255,255,0.65)'; g.fill(); stroke(() => { g.beginPath(); g.arc(...P(mx - 0.04, my - 0.03), 0.075 * S, 0, 7); }, 0.022 * S); g.restore(); arm([[0.0, 0.14], [-0.14, 0.22]]); hand(-0.14, 0.22); }
  else if (pose === 'shrugging') { const sh = Math.sin(t * 5) * 0.02; arm([[0.03, 0.12], [0.17, 0.17], [0.27, 0.04 + sh]]); hand(0.27, 0.04 + sh); arm([[0.0, 0.12], [-0.17, 0.17], [-0.27, 0.04 + sh]]); hand(-0.27, 0.04 + sh); }
  else { const wv = Math.sin(t * 9) * 0.04; arm([[0.03, 0.1], [0.18, 0.0], [0.23, -0.27 + wv]]); hand(0.23, -0.27 + wv); arm([[0.0, 0.1], [-0.16, -0.02], [-0.22, -0.27 - wv]]); hand(-0.22, -0.27 - wv); }
  // base (punto del «?»)
  g.beginPath(); if (dark) { g.fillStyle = '#fff'; g.arc(...P(0.0, 0.44), 0.05 * S + 3.5 * u, 0, 7); g.fill(); g.beginPath(); } g.arc(...P(0.0, 0.44), 0.05 * S, 0, 7); g.fillStyle = INK; g.fill();
  // cabeza
  const hx = 0, hy = -0.22, hr = 0.2 * S; g.beginPath(); if (dark) { g.fillStyle = '#fff'; g.arc(...P(hx, hy), hr + 3.5 * u, 0, 7); g.fill(); g.beginPath(); } g.arc(...P(hx, hy), hr, 0, 7); g.fillStyle = INK; g.fill();
  // ojos: parpadeo cada ~3,2 s; pupilas hacia el foco
  const ph = (t % 3.2); const blink = ph > 3.05 ? Math.sin(((ph - 3.05) / 0.15) * Math.PI) : 0; const rx = 0.07 * S; const tx = look.x - (cx + 0.0), ty = look.y - (cy - 0.22 * S); const ang = Math.atan2(ty, tx), mag = Math.min(1, Math.hypot(tx, ty) / (w * 0.5));
  for (const ex of [-0.085, 0.085]) { const [ex0, ey0] = P(ex, hy - 0.01); g.beginPath(); g.ellipse(ex0, ey0, rx, rx * (1 - blink * 0.92), 0, 0, 7); g.fillStyle = '#fff'; g.fill(); g.lineWidth = 2 * u; g.strokeStyle = INK; g.stroke();
    if (blink < 0.6) { g.beginPath(); g.arc(ex0 + Math.cos(ang) * rx * 0.42 * mag, ey0 + Math.sin(ang) * rx * 0.42 * mag, rx * 0.46, 0, 7); g.fillStyle = INK; g.fill(); } }
  if (pose === 'celebrating') { for (let i = 0; i < 14; i++) { const ph2 = (t * 0.9 + i * 0.37) % 1, ang2 = i * 2.4; const x = Math.cos(ang2) * (0.2 + 0.5 * ph2) * S, y = -0.25 * S - ph2 * 0.35 * S + ph2 * ph2 * 0.6 * S; g.save(); g.translate(x, y); g.rotate(ang2 + t * 4); g.fillStyle = [YELLOW, GREEN, '#EC4899', '#38BDF8'][i % 4]; g.globalAlpha = 1 - ph2 * ph2; g.fillRect(-7 * u, -4 * u, 14 * u, 8 * u); g.lineWidth = 1.5 * u; g.strokeStyle = INK; g.strokeRect(-7 * u, -4 * u, 14 * u, 8 * u); g.restore(); } }
  g.restore(); void d;
}

// ---------------------------------------------------------------- Escena completa
export function drawExplainerScene(g: G, w: number, h: number, t: number, d: number, s: ExplainerScene) {
  const u = Math.min(w, h) / 1080; g.save(); drawWorld(g, w, h, t, s.worldTheme);
  const portrait = h >= w * 0.95; const a: Area = portrait ? { x: w * 0.07, y: h * 0.31, w: w * 0.86, h: h * 0.355 } : { x: w * 0.06, y: h * 0.34, w: w * 0.62, h: h * 0.46 };
  let focus: Focus = { x: a.x + a.w / 2, y: a.y + a.h / 2 };
  switch (s.propType) {
    case 'comparison_cards': focus = cardsProp(g, a, t, d, u, s.propData, s.worldTheme); break;
    case 'podium_123': focus = podiumProp(g, a, t, u, s.propData); break;
    case 'magnifier_scan': focus = magnifierProp(g, a, t, d, u, s.propData); break;
    case 'journey_path': focus = journeyProp(g, a, t, d, u, s.propData); break;
    case 'stat_versus': focus = versusProp(g, a, t, u, s.propData, s.worldTheme); break;
    default: break;
  }
  drawStickers(g, w, h, t, s, d); drawMascot(g, w, h, t, s.mascotPose, focus, s.worldTheme, d); g.restore();
}

// ---------------------------------------------------------------- Transición «whip-wipe» de 180 ms
export const WIPE_SECONDS = 0.18;
/** Bloque de color que barre la pantalla con cubic-bezier(.65,0,.35,1): la escena nueva entra deslizándose tras un borde de color (nunca un fundido). */
export function explainerWipe(g: G, w: number, h: number, p: number, idx: number, drawOld: () => void, drawNew: () => void) {
  const u = Math.min(w, h) / 1080; const e = bezier(clamp(p)); const dir = idx % 3; const band = 64 * u; drawOld();
  g.save(); g.beginPath();
  if (dir === 0) g.rect(0, 0, w * e, h); else if (dir === 1) g.rect(0, h * (1 - e), w, h * e); else g.rect(w * (1 - e), 0, w * e, h); g.clip();
  if (dir === 0) g.translate((e - 1) * w * 0.0, 0); drawNew(); g.restore();
  const col = idx % 2 ? JET : YELLOW; g.save(); g.fillStyle = col; g.strokeStyle = INK; g.lineWidth = 3 * u;
  if (dir === 0) { g.fillRect(w * e, 0, band, h); g.strokeRect(w * e, 0, band, h); } else if (dir === 1) { g.fillRect(0, h * (1 - e) - band, w, band); g.strokeRect(0, h * (1 - e) - band, w, band); } else { g.fillRect(w * (1 - e) - band, 0, band, h); g.strokeRect(w * (1 - e) - band, 0, band, h); }
  g.restore();
}

// ---------------------------------------------------------------- Subtítulos karaoke palabra a palabra
/** Tercio inferior (y = 74 %): fuente 800; píldora sólida tras la palabra que se está diciendo (#FACC15, o #111 sobre fondo amarillo). */
export function drawKaraoke(g: G, w: number, h: number, words: string[], active: number, pop: number, theme: WorldTheme, yFrac = 0.74) {
  words = words.map((x) => x.replace(/\s+/g, ' ').trim()).filter(Boolean); if (!words.length) return; const u = Math.min(w, h) / 1080; const base = Math.round(Math.min(w, h) * (w < h ? 0.072 : 0.06));
  g.save(); g.textBaseline = 'middle'; g.textAlign = 'left'; g.font = `800 ${base}px ${F_SUB}`; const sp = base * 0.3, padX = base * 0.26, maxW = w * 0.72, cxm = w * 0.43; /* texto desplazado a la izquierda: no tapa a la mascota (x=84 %) */ const wd = words.map((x) => g.measureText(x).width + padX * 2);
  const lines: number[][] = [[]]; let lw = 0; wd.forEach((x, i) => { if (lw + x > maxW && lines[lines.length - 1].length) { lines.push([]); lw = 0; } lines[lines.length - 1].push(i); lw += x + sp; });
  const lh = base * 1.5, y0 = h * yFrac - ((lines.length - 1) * lh) / 2; const yellowBg = theme === 'yellow_pop'; const pillFill = yellowBg ? JET : YELLOW, pillInk = yellowBg ? '#fff' : JET; const dark = isDarkWorld(theme);
  lines.forEach((ln, li) => {
    const tw = ln.reduce((q, i) => q + wd[i], 0) + sp * (ln.length - 1); let x = cxm - tw / 2; const y = y0 + li * lh;
    ln.forEach((i) => { const isA = i === active; const sc = isA ? 1 + 0.07 * Math.sin(clamp(pop) * Math.PI * 0.9 + 0.2) : 1; const cx = x + wd[i] / 2;
      g.save(); g.translate(cx, y); g.scale(sc, sc); g.translate(-cx, -y);
      if (isA) { g.fillStyle = pillFill; rr(g, x, y - base * 0.7, wd[i], base * 1.4, base * 0.34); g.fill(); g.lineWidth = 2 * u; g.strokeStyle = 'rgba(0,0,0,0.85)'; g.stroke(); g.fillStyle = pillInk; g.fillText(words[i], x + padX, y + base * 0.03); }
      else { g.lineJoin = 'round'; g.lineWidth = base * 0.16; g.strokeStyle = dark ? 'rgba(0,0,0,0.85)' : 'rgba(255,255,255,0.9)'; g.strokeText(words[i], x + padX, y + base * 0.03); g.fillStyle = dark ? '#fff' : JET; g.fillText(words[i], x + padX, y + base * 0.03); }
      g.restore(); x += wd[i] + sp; });
  });
  g.restore();
}
