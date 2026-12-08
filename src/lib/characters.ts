// Personajes editoriales vectoriales (semirrealistas) en Canvas 2D: proporciones humanas, ropa por capas, pelo, sombreado, parpadeo,
// respiración, labios sincronizados y gestos con muelle. Poses, vestuario y objetos dependen del tema.
import type { Palette } from './blocks';

export type Pose = 'explaining' | 'intrigued' | 'surprised' | 'investigating' | 'action' | 'dialogue';
export type CharStyle = 'tactical' | 'labcoat' | 'hoodie' | 'casual' | 'trench';
export type Prop = 'flashlight' | 'biohazard' | 'umbrella' | 'controller' | 'magnifier' | 'question' | 'atom' | 'beaker' | 'brain' | 'gears' | 'trophy' | 'chart' | 'film' | 'moon' | 'book' | 'coffee' | 'none';
export const POSES: Pose[] = ['explaining', 'intrigued', 'surprised', 'investigating', 'action', 'dialogue'];
export const STYLES: CharStyle[] = ['tactical', 'labcoat', 'hoodie', 'casual', 'trench'];
export const PROPS: Prop[] = ['none', 'flashlight', 'biohazard', 'umbrella', 'controller', 'magnifier', 'question', 'atom', 'beaker', 'brain', 'gears', 'trophy', 'chart', 'film', 'moon', 'book', 'coffee'];
export const POSE_LABEL: Record<Pose, string> = { explaining: 'Explicando', intrigued: 'Intrigado', surprised: 'Sorprendido', investigating: 'Investigando', action: 'Acción', dialogue: 'Diálogo (2)' };
export const STYLE_LABEL: Record<CharStyle, string> = { tactical: 'Chaleco táctico', labcoat: 'Bata de laboratorio', hoodie: 'Sudadera creador', casual: 'Camiseta casual', trench: 'Gabardina detective' };
export const PROP_LABEL: Record<Prop, string> = { none: 'Sin objeto', flashlight: 'Linterna', biohazard: 'Biohazard', umbrella: 'Paraguas', controller: 'Mando retro', magnifier: 'Lupa', question: 'Interrogantes', atom: 'Átomo', brain: 'Cerebro', beaker: 'Matraz brillante', gears: 'Engranajes', trophy: 'Trofeo', chart: 'Gráfico', film: 'Claqueta', moon: 'Luna', book: 'Libro', coffee: 'Café' };
export const isPose = (x: unknown): x is Pose => POSES.includes(x as Pose);
export const isStyle = (x: unknown): x is CharStyle => STYLES.includes(x as CharStyle);
export const isProp = (x: unknown): x is Prop => PROPS.includes(x as Prop);
const HELD = new Set<Prop>(['flashlight', 'magnifier', 'beaker', 'trophy', 'controller', 'book', 'coffee']);
export const BUBBLE: Record<Pose, string> = { explaining: '¡Mira esto!', intrigued: 'Mmm…', surprised: '¡¿QUÉ?!', investigating: '¿Qué es esto?', action: '¡Cuidado!', dialogue: '¿Me sigues?' };
/** Vestuario por defecto según el tema detectado. */
export function styleFor(text: string): CharStyle {
  if (/resident|biohazard|zombi|terror|miedo|umbrella|survival|soldado|guerra|militar|t[aá]ctic/i.test(text)) return 'tactical';
  if (/ciencia|cient[ií]fic|qu[ií]mic|f[ií]sica|laborator|biolog|[aá]tomo|experiment|pulpo|animal|espacio|astronom|planeta|universo/i.test(text)) return 'labcoat';
  if (/tecnolog|\bia\b|inteligencia|c[oó]digo|app\b|productiv|h[aá]bito|negocio|marketing|redes|creador|programa|datos|videojuego|gaming|consola/i.test(text)) return 'hoodie';
  if (/misterio|detective|crimen|historia|antigu|leyenda|cine|pel[ií]cula|enigma/i.test(text)) return 'trench';
  return 'casual';
}

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const spring = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 - Math.exp(-6.2 * t) * Math.cos(9.5 * t));
const L = (a: number, b: number, k: number) => a + (b - a) * k;
const shade = (hex: string, f: number) => { const n = parseInt(hex.slice(1), 16), r = (n >> 16) & 255, gg = (n >> 8) & 255, b = n & 255, m = (v: number) => Math.round(clamp(f < 0 ? v * (1 + f) : v + (255 - v) * f, 0, 255)); return `rgb(${m(r)},${m(gg)},${m(b)})`; };

/** Ángulos (rad) desde "colgando hacia abajo": [hombro, codo] / [cadera, rodilla]. Derecha = hacia donde mira. */
interface Rig { ra: [number, number]; la: [number, number]; rl: [number, number]; ll: [number, number]; lean: number; tilt: number; look: number; brow: number; browL: number; eyes: number; mouth: 'smile' | 'o' | 'flat' | 'smirk' | 'grin' }
const RIG: Record<Pose, Rig> = {
  explaining: { ra: [1.45, -0.15], la: [-0.28, -0.3], rl: [0.12, 0], ll: [-0.1, 0], lean: 0.03, tilt: 0.05, look: 0.4, brow: 0.3, browL: 0.3, eyes: 1, mouth: 'smile' },
  intrigued: { ra: [0.5, 2.55], la: [-0.3, 1.9], rl: [0.1, 0], ll: [-0.12, 0], lean: 0.0, tilt: 0.14, look: 0.5, brow: 0.1, browL: 0.95, eyes: 0.95, mouth: 'smirk' },
  surprised: { ra: [2.45, 0.35], la: [-2.45, -0.35], rl: [0.26, 0.05], ll: [-0.26, -0.05], lean: -0.1, tilt: -0.08, look: 0, brow: 1, browL: 1, eyes: 1.4, mouth: 'o' },
  investigating: { ra: [1.85, -0.25], la: [0.5, -1.2], rl: [0.2, 0], ll: [-0.14, 0], lean: 0.12, tilt: 0.1, look: 0.7, brow: -0.15, browL: 0.15, eyes: 0.85, mouth: 'flat' },
  action: { ra: [1.95, 0.1], la: [-1.0, -0.7], rl: [0.55, -0.55], ll: [-0.45, 0.25], lean: 0.24, tilt: 0.05, look: 0.5, brow: -0.25, browL: -0.25, eyes: 1.05, mouth: 'grin' },
  dialogue: { ra: [1.0, -0.8], la: [-0.3, -0.3], rl: [0.12, 0], ll: [-0.1, 0], lean: 0.02, tilt: 0.06, look: 0.5, brow: 0.35, browL: 0.35, eyes: 1, mouth: 'smile' },
};
const SKIN = ['#f1c7a3', '#d9a27a', '#a96f48', '#7b4c31'];
const HAIR = ['#2b2118', '#5a3a22', '#b5651d', '#1b1b22', '#8a8a92'];

export interface CharOpts { pal: Palette; speak: number; prop: Prop; style?: CharStyle; variant?: number; mirror?: boolean; delay?: number; bubble?: string | null; thought?: boolean; alt?: boolean; propAt?: [number, number, number]; design?: CharacterDesign }

/** Dibuja un personaje con los pies en (cx, feetY) y altura total H. t = segundos desde el inicio de la escena. */
export function drawCharacter(g: CanvasRenderingContext2D, cx: number, feetY: number, H: number, t: number, pose: Pose, o: CharOpts) {
  const tt = t - (o.delay ?? 0); if (tt < 0) return;
  const dz = o.design; const sx = o.mirror ? -1 : 1, rig = RIG[pose], style: CharStyle = dz ? OUTFIT_BASE[dz.outfitType] : o.style ?? 'casual', v = o.variant ?? 0;
  const k = 1; // la pose final está activa desde el primer fotograma (sin reinicio a brazos caídos en transiciones)
  const rest: Rig = { ...rig, ra: [0.12, 0.1], la: [-0.12, -0.1], rl: [0.07, 0], ll: [-0.07, 0], lean: 0, tilt: 0, brow: 0, browL: 0, eyes: 1, mouth: 'smile' };
  const m = (a: [number, number], b: [number, number]): [number, number] => [L(a[0], b[0], k), L(a[1], b[1], k)];
  let ra = m(rest.ra, rig.ra), la = m(rest.la, rig.la); const rl = m(rest.rl, rig.rl), ll = m(rest.ll, rig.ll);
  let lean = L(0, rig.lean, k), tilt = L(0, rig.tilt, k) + Math.sin(tt * 1.3) * 0.015;
  const beat = o.speak > 0 ? Math.sin(tt * 3.4) * 0.5 + Math.sin(tt * 5.3 + 1) * 0.35 : Math.sin(tt * 1.4) * 0.2; // gestos al ritmo de la locución
  const breathe = Math.sin(tt * 2.1) * 0.5 + 0.5; let shake = 0, bounce = 0;
  if (pose === 'explaining') { ra = [1.45 + beat * 0.16, -0.15 + beat * 0.25]; la = [-0.28 - beat * 0.05, -0.3]; }
  else if (pose === 'intrigued') { ra = [0.5, 2.55 + beat * 0.05]; }
  else if (pose === 'surprised') { shake = Math.sin(tt * 34) * 0.0035 * (tt < 1.4 ? 1 : 0.2); ra = [2.45 + Math.sin(tt * 6) * 0.08, 0.35]; la = [-2.45 - Math.sin(tt * 6 + 1) * 0.08, -0.35]; }
  else if (pose === 'investigating') { ra = [1.85 + Math.sin(tt * 1.6) * 0.07, -0.25]; lean += Math.sin(tt * 1.6) * 0.02; }
  else if (pose === 'action') { bounce = Math.abs(Math.sin(tt * 4)) * 0.012; ra = [1.95 + beat * 0.1, 0.1]; lean += beat * 0.02; }
  else if (pose === 'dialogue') { ra = [1.0 + beat * 0.35, -0.8 + beat * 0.3]; if (o.alt) la = [-0.4 - beat * 0.3, -0.3]; }

  const skin = dz?.skinTone ?? SKIN[v % SKIN.length], hairC = dz?.hairColor ?? HAIR[(v * 2 + 1) % HAIR.length], ink = '#1a1722'; const vh = dz ? ({ parted_bangs: 0, long_wavy: 1, short_spiky: 2, ponytail: 3, bald: -1, hooded: -1 } as const)[dz.hairStyle] : v % 4;
  const C0 = { tactical: { top: '#33403d', under: '#d8d6cc', bot: '#3a3f4a', shoe: '#1c1c21' }, labcoat: { top: '#f3f5fa', under: '#4f93e0', bot: '#2e3447', shoe: '#23232b' }, hoodie: { top: '#6a5cf0', under: '#6a5cf0', bot: '#34507a', shoe: '#eeeeee' }, casual: { top: '#f0824f', under: '#f0824f', bot: '#3b4f73', shoe: '#2a2a33' }, trench: { top: '#b18a58', under: '#e9e2d3', bot: '#3a3a40', shoe: '#2a2018' } }[style];
  const C = dz ? { ...C0, top: dz.outfitPrimaryColor, under: dz.outfitSecondaryColor } : C0;
  const U = H, hipY = -0.45 * U, shY = -0.745 * U, hw = 0.1 * U, ww = 0.082 * U;
  g.save(); g.translate(cx + shake * H, feetY); g.scale(sx, 1); g.lineCap = 'round'; g.lineJoin = 'round';
  g.fillStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); g.ellipse(0, 0, H * 0.2, H * 0.03, 0, 0, Math.PI * 2); g.fill();
  g.translate(0, -bounce * H);
  const limb = (x0: number, y0: number, a: number, e: number, l1: number, l2: number, c1: string, c2: string, w1: number, w2: number, hand?: string) => {
    const x1 = x0 + Math.sin(a) * l1 * U, y1 = y0 + Math.cos(a) * l1 * U, x2 = x1 + Math.sin(a + e) * l2 * U, y2 = y1 + Math.cos(a + e) * l2 * U;
    g.lineWidth = w1 * U; g.strokeStyle = c1; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
    g.lineWidth = w2 * U; g.strokeStyle = c2; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
    g.fillStyle = c1; g.beginPath(); g.arc(x1, y1, w1 * U * 0.5, 0, 7); g.fill(); // codo/rodilla redondeado
    if (hand) { const ux = Math.sin(a + e), uy = Math.cos(a + e); g.fillStyle = hand; g.beginPath(); g.ellipse(x2 + ux * 0.018 * U, y2 + uy * 0.018 * U, 0.024 * U, 0.03 * U, -(a + e), 0, 7); g.fill(); }
    return [x2, y2] as const;
  };
  // piernas y zapatos
  const leg = (a: [number, number], back: boolean) => { const col = back ? shade(C.bot, -0.22) : C.bot; const [fx, fy] = limb(back ? -ww * 0.45 : ww * 0.45, hipY, a[0], a[1], 0.23, 0.22, col, col, 0.082, 0.07); g.fillStyle = back ? shade(C.shoe, -0.1) : C.shoe; g.beginPath(); g.ellipse(fx + 0.025 * U, fy, 0.05 * U, 0.021 * U, 0, 0, 7); g.fill(); };
  leg(ll, true); leg(rl, false);
  // cuerpo superior (rota con la inclinación alrededor de la cadera) + respiración
  g.save(); g.translate(0, hipY); g.rotate(lean); g.translate(0, -hipY); g.translate(0, hipY); g.scale(1 + breathe * 0.012, 1 + breathe * 0.014); g.translate(0, -hipY);
  const sleeve = style === 'casual' ? C.top : C.top, fore = style === 'casual' ? skin : sleeve;
  const sh = [-hw * 0.92, shY + 0.02 * U], shR = [hw * 0.92, shY + 0.02 * U];
  // brazo trasero
  const [lhx, lhy] = limb(sh[0], sh[1], la[0], la[1], 0.15, 0.14, shade(sleeve, -0.28), style === 'casual' ? shade(skin, -0.2) : shade(fore, -0.28), 0.062, 0.052, shade(skin, -0.15));
  // torso con gradiente (luz arriba-izquierda)
  const tg = g.createLinearGradient(-hw, 0, hw, 0); tg.addColorStop(0, shade(C.top, 0.1)); tg.addColorStop(0.55, C.top); tg.addColorStop(1, shade(C.top, -0.24));
  const body = () => { g.beginPath(); g.moveTo(-hw, shY + 0.03 * U); g.quadraticCurveTo(-hw, shY - 0.005 * U, -hw * 0.6, shY - 0.008 * U); g.lineTo(hw * 0.6, shY - 0.008 * U); g.quadraticCurveTo(hw, shY - 0.005 * U, hw, shY + 0.03 * U); g.lineTo(ww + 0.006 * U, hipY + 0.015 * U); g.quadraticCurveTo(0, hipY + 0.035 * U, -ww - 0.006 * U, hipY + 0.015 * U); g.closePath(); };
  g.fillStyle = C.under; body(); g.fill();
  // cuello y camiseta interior
  g.fillStyle = shade(skin, -0.08); g.fillRect(-0.022 * U, shY - 0.045 * U, 0.044 * U, 0.06 * U);
  g.fillStyle = tg; body(); g.fill(); g.strokeStyle = tg; g.lineWidth = 0.014 * U; g.stroke();
  g.save(); body(); g.clip();
  if (style === 'labcoat') { g.fillStyle = C.under; g.beginPath(); g.moveTo(-0.025 * U, shY); g.lineTo(0.025 * U, shY); g.lineTo(0.03 * U, hipY + 0.04 * U); g.lineTo(-0.03 * U, hipY + 0.04 * U); g.fill(); g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(hw * 0.35, shY + 0.1 * U, 0.05 * U, 0.04 * U); g.fillStyle = '#e04f5f'; g.fillRect(hw * 0.45, shY + 0.085 * U, 0.008 * U, 0.03 * U); }
  if (style === 'tactical') { g.fillStyle = '#26302d'; g.fillRect(-hw, shY + 0.035 * U, hw * 2, 0.22 * U); g.fillStyle = '#313d39'; for (const px of [-0.062, 0.016]) { g.fillRect(px * U, shY + 0.1 * U, 0.046 * U, 0.05 * U); g.fillStyle = '#1d2523'; g.fillRect(px * U, shY + 0.1 * U, 0.046 * U, 0.008 * U); g.fillStyle = '#313d39'; } g.fillStyle = '#d8d6cc'; g.fillRect(-0.02 * U, shY, 0.04 * U, 0.04 * U); g.fillStyle = '#e0243a'; g.beginPath(); g.arc(-0.055 * U, shY + 0.065 * U, 0.016 * U, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(-0.055 * U, shY + 0.065 * U, 0.008 * U, 0, 7); g.fill(); }
  if (style === 'hoodie') { g.fillStyle = shade(C.top, -0.18); g.fillRect(-0.06 * U, hipY - 0.1 * U, 0.12 * U, 0.075 * U); g.strokeStyle = '#fff'; g.lineWidth = 0.007 * U; g.beginPath(); g.moveTo(-0.018 * U, shY + 0.02 * U); g.lineTo(-0.02 * U, shY + 0.09 * U); g.moveTo(0.018 * U, shY + 0.02 * U); g.lineTo(0.02 * U, shY + 0.1 * U); g.stroke(); }
  if (style === 'trench') { g.strokeStyle = shade(C.top, -0.35); g.lineWidth = 0.008 * U; g.beginPath(); g.moveTo(0, shY + 0.03 * U); g.lineTo(0, hipY + 0.03 * U); g.stroke(); g.fillStyle = '#5b4126'; g.fillRect(-ww, hipY - 0.045 * U, ww * 2, 0.02 * U); g.fillStyle = '#d9b04c'; g.fillRect(-0.008 * U, hipY - 0.047 * U, 0.016 * U, 0.024 * U); g.fillStyle = shade(C.top, -0.2); g.beginPath(); g.moveTo(-0.03 * U, shY); g.lineTo(-0.075 * U, shY + 0.08 * U); g.lineTo(-0.01 * U, shY + 0.05 * U); g.fill(); g.beginPath(); g.moveTo(0.03 * U, shY); g.lineTo(0.075 * U, shY + 0.08 * U); g.lineTo(0.01 * U, shY + 0.05 * U); g.fill(); }
  if (style === 'casual' && !dz) { g.fillStyle = 'rgba(255,255,255,0.9)'; g.font = `900 ${0.04 * U}px system-ui`; g.textAlign = 'center'; g.fillText('★', 0, shY + 0.11 * U); }
  if (dz) drawOutfitDetail(g, dz, U, shY, hipY, hw, ww);
  g.fillStyle = 'rgba(255,255,255,0.1)'; g.fillRect(-hw, shY, hw * 0.45, 0.3 * U); // brillo
  g.restore();
  // brazo delantero
  const [rhx, rhy] = limb(sh[0] * -1, shR[1], ra[0], ra[1], 0.15, 0.14, sleeve, fore, 0.066, 0.055, skin);
  if (HELD.has(o.prop)) drawProp(g, o.prop, rhx + U * 0.03, rhy - U * 0.02, U * 0.28, tt, o.pal, true);
  void lhx; void lhy;
  // cabeza
  const hr = 0.067 * U, hrv = 0.079 * U, hx = Math.sin(lean) * 0.0 + (rig.look * 0.004 * U), hy = shY - 0.05 * U - hrv;
  g.save(); g.translate(hx, hy); g.rotate(tilt); const lk = rig.look * k * 0.012 * U;
  // pelo (parte trasera)
  g.fillStyle = hairC; if (vh === 1) { g.beginPath(); g.ellipse(0, hrv * 0.35, hr * 1.18, hrv * 1.25, 0, 0, 7); g.fill(); } if (vh === 3) { if (dz) { g.beginPath(); g.ellipse(-hr * 1.15, hrv * 0.35 + Math.sin(tt * 2) * hr * 0.05, hr * 0.28, hrv * 0.8, 0.25, 0, 7); g.fill(); } g.beginPath(); g.arc(-hr * 0.95, -hrv * 0.55, hr * 0.38, 0, 7); g.fill(); }
  if (style === 'hoodie') { g.fillStyle = shade(C.top, -0.25); g.beginPath(); g.ellipse(0, hrv * 1.05, hr * 1.3, hr * 0.5, 0, 0, 7); g.fill(); }
  // orejas y cara
  g.fillStyle = shade(skin, -0.1); g.beginPath(); g.ellipse(-hr * 0.98, 0.1 * hrv, hr * 0.18, hrv * 0.18, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(hr * 0.98, 0.1 * hrv, hr * 0.18, hrv * 0.18, 0, 0, 7); g.fill();
  const fg = g.createLinearGradient(-hr, -hrv, hr, hrv); fg.addColorStop(0, shade(skin, 0.12)); fg.addColorStop(0.6, skin); fg.addColorStop(1, shade(skin, -0.2));
  g.fillStyle = fg; g.beginPath(); g.ellipse(0, 0, hr, hrv, 0, 0, 7); g.fill();
  // pelo frontal por variante
  g.fillStyle = hairC; g.beginPath();
  if (vh === 0) { g.moveTo(-hr * 1.02, -hrv * 0.1); g.quadraticCurveTo(-hr * 1.05, -hrv * 1.25, 0, -hrv * 1.12); g.quadraticCurveTo(hr * 1.1, -hrv * 1.2, hr * 1.02, -hrv * 0.1); g.quadraticCurveTo(hr * 0.6, -hrv * 0.55, hr * 0.1, -hrv * 0.62); g.quadraticCurveTo(-hr * 0.5, -hrv * 0.45, -hr * 1.02, -hrv * 0.1); }
  else if (vh === 1) { g.moveTo(-hr * 1.1, hrv * 0.2); g.quadraticCurveTo(-hr * 1.1, -hrv * 1.3, 0, -hrv * 1.15); g.quadraticCurveTo(hr * 1.1, -hrv * 1.3, hr * 1.1, hrv * 0.2); g.quadraticCurveTo(hr * 0.9, -hrv * 0.35, hr * 0.1, -hrv * 0.5); g.quadraticCurveTo(-hr * 0.7, -hrv * 0.2, -hr * 1.1, hrv * 0.2); }
  else if (vh === 2) { for (let i = 0; i < 7; i++) { const aa = Math.PI + (i / 6) * Math.PI; g.moveTo(Math.cos(aa) * hr * 1.12 + hr * 0.3, Math.sin(aa) * hrv * 1.12); g.arc(Math.cos(aa) * hr * 0.98, Math.sin(aa) * hrv * 1.0, hr * 0.34, 0, 7); } }
  else if (vh === 3) { g.moveTo(-hr * 1.02, -hrv * 0.05); g.quadraticCurveTo(-hr * 1.0, -hrv * 1.25, 0, -hrv * 1.1); g.quadraticCurveTo(hr * 1.05, -hrv * 1.25, hr * 1.02, -hrv * 0.05); g.quadraticCurveTo(hr * 0.5, -hrv * 0.6, -hr * 0.2, -hrv * 0.55); g.quadraticCurveTo(-hr * 0.7, -hrv * 0.5, -hr * 1.02, -hrv * 0.05); }
  g.fill();
  if (style === 'trench' && !dz) { g.fillStyle = '#5b4126'; g.beginPath(); g.ellipse(0, -hrv * 0.78, hr * 1.35, hr * 0.22, 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(-hr * 0.85, -hrv * 0.75); g.quadraticCurveTo(0, -hrv * 1.55, hr * 0.85, -hrv * 0.75); g.fill(); }
  if (style === 'hoodie') { g.strokeStyle = '#222'; g.lineWidth = 0.011 * U; g.beginPath(); g.arc(0, -hrv * 0.15, hr * 1.12, Math.PI * 1.02, Math.PI * 1.98); g.stroke(); g.fillStyle = '#222'; g.beginPath(); g.ellipse(-hr * 1.1, hrv * 0.1, hr * 0.2, hr * 0.32, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(hr * 1.1, hrv * 0.1, hr * 0.2, hr * 0.32, 0, 0, 7); g.fill(); }
  // ojos con párpadeo, cejas y mirada
  const bl = (tt % 3.6) > 3.48 ? 0.1 : 1, ey = hrv * 0.02;
  for (const sg of [-1, 1]) {
    const exx = sg * hr * 0.4 + hr * 0.1 + lk * 0.4, er = hr * 0.19 * rig.eyes;
    g.fillStyle = '#fff'; g.beginPath(); g.ellipse(exx, ey, er * 1.25, er * 0.95 * bl, 0, 0, 7); g.fill();
    if (bl > 0.5) { g.fillStyle = '#3b2a1f'; g.beginPath(); g.arc(exx + lk * 0.9, ey, er * 0.62, 0, 7); g.fill(); g.fillStyle = '#0e0b10'; g.beginPath(); g.arc(exx + lk * 0.9, ey, er * 0.3, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(exx + lk * 0.9 - er * 0.22, ey - er * 0.22, er * 0.14, 0, 7); g.fill(); }
    else { g.strokeStyle = ink; g.lineWidth = hr * 0.07; g.beginPath(); g.moveTo(exx - er, ey); g.lineTo(exx + er, ey); g.stroke(); }
    const bv = (sg < 0 ? rig.browL : rig.brow) * k; g.strokeStyle = hairC === '#8a8a92' ? '#555' : hairC; g.lineWidth = hr * 0.11; g.beginPath();
    const by = ey - er * 1.9 - bv * hr * 0.32, tl = (pose === 'action' || pose === 'investigating' ? sg * -0.35 : pose === 'surprised' ? 0 : sg * 0.12 * bv) * hr * 0.5;
    g.moveTo(exx - er * 1.4, by + tl + (sg < 0 ? hr * 0.04 : 0)); g.quadraticCurveTo(exx, by - hr * 0.05 - (sg < 0 && pose === 'intrigued' ? hr * 0.1 : 0), exx + er * 1.4, by - tl + (sg > 0 ? hr * 0.02 : 0)); g.stroke();
  }
  if (dz?.hairStyle === 'hooded') { g.fillStyle = shade(dz.outfitPrimaryColor, -0.2); g.beginPath(); g.moveTo(-hr * 1.25, hrv * 0.5); g.quadraticCurveTo(-hr * 1.35, -hrv * 1.5, 0, -hrv * 1.4); g.quadraticCurveTo(hr * 1.35, -hrv * 1.5, hr * 1.25, hrv * 0.5); g.quadraticCurveTo(hr * 0.9, -hrv * 0.55, 0, -hrv * 0.5); g.quadraticCurveTo(-hr * 0.9, -hrv * 0.55, -hr * 1.25, hrv * 0.5); g.fill(); }
  // nariz
  g.strokeStyle = shade(skin, -0.28); g.lineWidth = hr * 0.07; g.beginPath(); g.moveTo(hr * 0.14 + lk * 0.4, hrv * 0.12); g.quadraticCurveTo(hr * 0.28 + lk * 0.4, hrv * 0.3, hr * 0.12 + lk * 0.4, hrv * 0.36); g.stroke();
  if (dz?.glasses || (!dz && style === 'labcoat')) { g.strokeStyle = '#222'; g.lineWidth = hr * 0.07; for (const sg of [-1, 1]) { g.beginPath(); g.arc(sg * hr * 0.4 + hr * 0.1 + lk * 0.4, ey, hr * 0.27, 0, 7); g.stroke(); } g.beginPath(); g.moveTo(hr * 0.1 - hr * 0.13 + lk * 0.4, ey); g.lineTo(hr * 0.1 + hr * 0.13 + lk * 0.4, ey); g.stroke(); }
  if (false) { g.strokeStyle = '#222'; g.lineWidth = hr * 0.07; for (const sg of [-1, 1]) { g.beginPath(); g.arc(sg * hr * 0.4 + hr * 0.1 + lk * 0.4, ey, hr * 0.27, 0, 7); g.stroke(); } g.beginPath(); g.moveTo(hr * 0.1 - hr * 0.13 + lk * 0.4, ey); g.lineTo(hr * 0.1 + hr * 0.13 + lk * 0.4, ey); g.stroke(); }
  // boca con visemas
  const my = hrv * 0.58, mx = hr * 0.1 + lk * 0.5, talk = o.speak > 0 ? clamp(Math.abs(Math.sin(tt * 10.7)) * 0.8 + Math.abs(Math.sin(tt * 6.3 + 1)) * 0.3) : 0; const vis = Math.floor(tt * 9.5) % 4;
  g.fillStyle = '#4a1a22'; g.strokeStyle = '#7d2f3a'; g.lineWidth = hr * 0.08;
  if (talk > 0.15) { g.beginPath(); if (vis === 0) g.ellipse(mx, my, hr * 0.2, hr * (0.07 + 0.2 * talk), 0, 0, 7); else if (vis === 1) g.ellipse(mx, my, hr * 0.13, hr * (0.1 + 0.12 * talk), 0, 0, 7); else if (vis === 2) g.ellipse(mx, my, hr * 0.28, hr * (0.05 + 0.1 * talk), 0, 0, 7); else g.ellipse(mx, my, hr * 0.17, hr * (0.06 + 0.17 * talk), 0, 0, 7); g.fill(); g.stroke(); if (talk > 0.5 && vis !== 1) { g.fillStyle = '#fff'; g.fillRect(mx - hr * 0.13, my - hr * 0.06 - hr * 0.04, hr * 0.26, hr * 0.07); } }
  else if (rig.mouth === 'o') { g.beginPath(); g.ellipse(mx, my, hr * 0.16, hr * 0.22, 0, 0, 7); g.fill(); g.stroke(); }
  else if (rig.mouth === 'grin') { g.beginPath(); g.moveTo(mx - hr * 0.32, my - hr * 0.08); g.quadraticCurveTo(mx, my + hr * 0.42, mx + hr * 0.34, my - hr * 0.08); g.closePath(); g.fillStyle = '#fff'; g.fill(); g.stroke(); }
  else if (rig.mouth === 'flat') { g.beginPath(); g.moveTo(mx - hr * 0.2, my); g.lineTo(mx + hr * 0.24, my - hr * 0.02); g.stroke(); }
  else if (rig.mouth === 'smirk') { g.beginPath(); g.moveTo(mx - hr * 0.2, my + hr * 0.02); g.quadraticCurveTo(mx + hr * 0.1, my + hr * 0.12, mx + hr * 0.32, my - hr * 0.1); g.stroke(); }
  else { g.beginPath(); g.moveTo(mx - hr * 0.26, my - hr * 0.04); g.quadraticCurveTo(mx + hr * 0.04, my + hr * 0.28, mx + hr * 0.34, my - hr * 0.04); g.stroke(); }
  if (dz && dz.facialHair !== 'none') { const fh = shade(hairC, -0.1); g.fillStyle = fh; g.globalAlpha = dz.facialHair === 'stubble' ? 0.38 : 0.95; g.beginPath(); g.moveTo(-hr * 0.98, hrv * 0.1); g.quadraticCurveTo(-hr * 1.0, hrv * (dz.facialHair === 'beard' ? 1.3 : 0.95), 0, hrv * (dz.facialHair === 'beard' ? 1.25 : 1.0)); g.quadraticCurveTo(hr * 1.0, hrv * (dz.facialHair === 'beard' ? 1.3 : 0.95), hr * 0.98, hrv * 0.1); g.quadraticCurveTo(hr * 0.6, hrv * 0.5, mx + hr * 0.3, hrv * 0.5); g.quadraticCurveTo(mx, hrv * 0.42, mx - hr * 0.3, hrv * 0.5); g.quadraticCurveTo(-hr * 0.6, hrv * 0.5, -hr * 0.98, hrv * 0.1); g.fill(); g.globalAlpha = 1; if (dz.facialHair === 'beard') { g.strokeStyle = '#4a1a22'; g.lineWidth = hr * 0.08; g.beginPath(); g.moveTo(mx - hr * 0.2, my + hr * 0.02); g.quadraticCurveTo(mx + hr * 0.05, my + hr * 0.14, mx + hr * 0.24, my + hr * 0.02); g.stroke(); } }
  if (style === 'hoodie') { /* auriculares al cuello */ g.strokeStyle = '#222'; g.lineWidth = hr * 0.14; g.beginPath(); g.arc(0, hrv * 0.3, hr * 1.12, Math.PI * 0.12, Math.PI * 0.88); g.stroke(); }
  g.restore();
  g.restore(); // fin cuerpo superior
  g.restore();
  const hxW = cx + (hx + shake * H) * sx, hyW = feetY - bounce * H + hy - hrv;
  if (pose === 'action') speedLines(g, cx - sx * H * 0.24, feetY - H * 0.5, H, tt, o.pal, sx);
  if (o.prop !== 'none' && !HELD.has(o.prop)) { const [px, py, ps] = o.propAt ?? [cx + sx * H * 0.5, feetY - H * 0.8, H * 0.34]; drawProp(g, o.prop, px, py + Math.sin(tt * 2.2) * ps * 0.06, ps, tt, o.pal, false); }
  if (o.bubble) bubble(g, hxW + sx * hr * 1.0, hyW + hrv * 0.2, H, tt, o.bubble, o.pal, !!o.thought, sx, o.speak > 0);
}

function speedLines(g: CanvasRenderingContext2D, x: number, y: number, H: number, t: number, pal: Palette, sx: number) {
  g.save(); g.strokeStyle = pal.acc; g.lineCap = 'round'; g.lineWidth = Math.max(2, H * 0.014); g.globalAlpha = 0.8;
  for (let i = 0; i < 4; i++) { const ph = (t * 3 + i * 0.27) % 1, yy = y + (i - 1.5) * H * 0.11, len = H * (0.12 + 0.1 * (i % 2)); g.globalAlpha = 0.85 * (1 - ph); g.beginPath(); g.moveTo(x - sx * ph * H * 0.2, yy); g.lineTo(x - sx * (ph * H * 0.2 + len), yy); g.stroke(); }
  g.restore();
}
function confetti(g: CanvasRenderingContext2D, x: number, y: number, H: number, t: number, pal: Palette) {
  const cols = [pal.acc, '#ff5d73', '#ffd166', '#7cf0a5', '#8ab4ff', '#ffffff'];
  g.save(); for (let i = 0; i < 22; i++) { const ph = (t * 0.55 + i * 0.137) % 1, a = i * 2.399, r = H * (0.15 + 0.5 * ph) * (0.6 + (i % 5) * 0.12); g.globalAlpha = 1 - ph * ph; g.fillStyle = cols[i % cols.length]; g.save(); g.translate(x + Math.cos(a) * r * 1.1, y + Math.sin(a) * r * 0.7 + ph * ph * H * 0.5); g.rotate(t * 4 + i); g.fillRect(-H * 0.014, -H * 0.007, H * 0.03, H * 0.015); g.restore(); } g.restore();
}

/** Bocadillo de diálogo o de pensamiento que aparece con muelle y flota. */
export function bubble(g: CanvasRenderingContext2D, x: number, y: number, H: number, t: number, text: string, pal: Palette, thought: boolean, sx = 1, talking = false) {
  const k = spring(clamp((t - 0.5) / 0.6)); if (k <= 0.01) return;
  let fs = H * 0.085; const bob = Math.sin(t * 2.2) * H * 0.012;
  g.save(); g.font = `800 ${fs}px system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif`; { const w0 = g.measureText(text).width, maxW = H * 0.8; if (w0 > maxW) { fs *= maxW / w0; g.font = `800 ${fs}px system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif`; } } const tw = g.measureText(text).width, bw = tw + fs * 1.1, bh = fs * 1.7;
  const cw = g.canvas?.width ?? 1e5, bx = clamp(x + sx * (H * 0.06) - (sx < 0 ? bw : 0), 8, Math.max(8, cw - bw - 8)), by = y - bh - H * 0.06 + bob;
  g.translate(bx + bw / 2, by + bh); g.scale(k, k); g.translate(-(bx + bw / 2), -(by + bh));
  g.fillStyle = '#ffffff'; g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 2; g.shadowColor = 'rgba(0,0,0,0.35)'; g.shadowBlur = H * 0.05;
  g.beginPath(); g.roundRect ? g.roundRect(bx, by, bw, bh, bh * 0.5) : g.rect(bx, by, bw, bh); g.fill(); g.shadowBlur = 0;
  if (thought) { for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(x + sx * (H * 0.015 * (2 - i)), y + H * 0.01 - i * H * 0.02 + H * 0.03, (1 + i) * H * 0.011, 0, Math.PI * 2); g.fill(); } }
  else { g.beginPath(); g.moveTo(bx + (sx > 0 ? bh * 0.55 : bw - bh * 0.55), by + bh - 1); g.lineTo(x + sx * H * 0.01, y + H * 0.02); g.lineTo(bx + (sx > 0 ? bh * 1.0 : bw - bh * 1.0), by + bh - 1); g.fill(); }
  g.fillStyle = '#14141f'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, bx + bw / 2, by + bh / 2 + fs * 0.04); g.restore(); void talking; void pal;
}

/** Objetos temáticos: en mano (held) o flotando junto al personaje. Se dibujan en un cuadrado de lado S centrado en (x, y). */
export function drawProp(g: CanvasRenderingContext2D, p: Prop, x: number, y: number, S: number, t: number, pal: Palette, held: boolean) {
  const lw = Math.max(2, S * 0.07), acc = pal.acc, ink = pal.txt;
  g.save(); g.translate(x, y); g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = lw;
  const pop = spring(clamp((t - 0.35) / 0.6)); g.scale(pop, pop);
  switch (p) {
    case 'flashlight': { g.rotate(-0.5); const grad = g.createLinearGradient(S * 0.2, 0, S * 1.5, 0); grad.addColorStop(0, 'rgba(255,240,170,0.55)'); grad.addColorStop(1, 'rgba(255,240,170,0)'); g.fillStyle = grad; g.beginPath(); g.moveTo(S * 0.2, -S * 0.06); g.lineTo(S * 1.5, -S * 0.5); g.lineTo(S * 1.5, S * 0.5); g.lineTo(S * 0.2, S * 0.06); g.closePath(); g.fill(); g.fillStyle = '#2b2f3a'; g.strokeStyle = ink; rrect(g, -S * 0.25, -S * 0.09, S * 0.35, S * 0.18, S * 0.04); g.fill(); g.stroke(); g.fillStyle = '#ffe58a'; g.beginPath(); g.moveTo(S * 0.1, -S * 0.15); g.lineTo(S * 0.24, -S * 0.2); g.lineTo(S * 0.24, S * 0.2); g.lineTo(S * 0.1, S * 0.15); g.closePath(); g.fill(); break; }
    case 'magnifier': { g.strokeStyle = acc; g.lineWidth = lw * 1.2; g.beginPath(); g.arc(S * 0.2, -S * 0.2, S * 0.26, 0, Math.PI * 2); g.fillStyle = 'rgba(255,255,255,0.14)'; g.fill(); g.stroke(); g.strokeStyle = ink; g.beginPath(); g.moveTo(S * 0.02, -S * 0.02); g.lineTo(-S * 0.18, S * 0.18); g.stroke(); break; }
    case 'beaker': { g.strokeStyle = ink; g.beginPath(); g.moveTo(-S * 0.1, -S * 0.3); g.lineTo(-S * 0.1, -S * 0.05); g.lineTo(-S * 0.26, S * 0.22); g.lineTo(S * 0.26, S * 0.22); g.lineTo(S * 0.1, -S * 0.05); g.lineTo(S * 0.1, -S * 0.3); g.stroke(); g.fillStyle = acc; g.globalAlpha = 0.85; g.beginPath(); g.moveTo(-S * 0.17, S * 0.06); g.quadraticCurveTo(0, S * 0.0 + Math.sin(t * 3) * S * 0.03, S * 0.17, S * 0.06); g.lineTo(S * 0.26, S * 0.22); g.lineTo(-S * 0.26, S * 0.22); g.closePath(); g.fill(); g.globalAlpha = 1; for (let i = 0; i < 3; i++) { const ph = (t * 0.8 + i / 3) % 1; g.fillStyle = 'rgba(255,255,255,0.8)'; g.beginPath(); g.arc(Math.sin(i * 2) * S * 0.07, S * 0.05 - ph * S * 0.4, S * 0.03, 0, Math.PI * 2); g.fill(); } break; }
    case 'trophy': { g.strokeStyle = '#ffd166'; g.fillStyle = '#ffd166'; g.beginPath(); g.moveTo(-S * 0.2, -S * 0.3); g.lineTo(S * 0.2, -S * 0.3); g.quadraticCurveTo(S * 0.2, S * 0.05, 0, S * 0.08); g.quadraticCurveTo(-S * 0.2, S * 0.05, -S * 0.2, -S * 0.3); g.fill(); g.fillRect(-S * 0.04, S * 0.08, S * 0.08, S * 0.12); g.fillRect(-S * 0.15, S * 0.2, S * 0.3, S * 0.07); g.fillStyle = 'none' as any; g.beginPath(); g.arc(-S * 0.22, -S * 0.2, S * 0.09, Math.PI * 0.5, Math.PI * 1.5); g.stroke(); g.beginPath(); g.arc(S * 0.22, -S * 0.2, S * 0.09, -Math.PI * 0.5, Math.PI * 0.5); g.stroke(); g.fillStyle = '#fff'; g.globalAlpha = 0.35 + 0.3 * Math.sin(t * 5); g.beginPath(); g.arc(-S * 0.08, -S * 0.2, S * 0.04, 0, Math.PI * 2); g.fill(); break; }
    case 'controller': { g.rotate(-0.1); g.fillStyle = '#b9bcc8'; g.strokeStyle = '#15151f'; rrect(g, -S * 0.3, -S * 0.14, S * 0.6, S * 0.28, S * 0.1); g.fill(); g.stroke(); g.fillStyle = '#15151f'; g.fillRect(-S * 0.22, -S * 0.025, S * 0.15, S * 0.05); g.fillRect(-S * 0.175, -S * 0.07, S * 0.05, S * 0.15); g.fillStyle = '#e03e52'; g.beginPath(); g.arc(S * 0.12, S * 0.03, S * 0.045, 0, 7); g.fill(); g.beginPath(); g.arc(S * 0.22, -S * 0.03, S * 0.045, 0, 7); g.fill(); break; }
    case 'book': { g.fillStyle = acc; g.strokeStyle = ink; rrect(g, -S * 0.22, -S * 0.28, S * 0.44, S * 0.5, S * 0.04); g.fill(); g.stroke(); g.fillStyle = 'rgba(255,255,255,0.9)'; g.fillRect(-S * 0.15, -S * 0.2, S * 0.3, S * 0.05); g.fillRect(-S * 0.15, -S * 0.1, S * 0.22, S * 0.04); break; }
    case 'coffee': { g.fillStyle = '#f5efe6'; g.strokeStyle = ink; g.beginPath(); g.moveTo(-S * 0.2, -S * 0.12); g.lineTo(S * 0.2, -S * 0.12); g.quadraticCurveTo(S * 0.18, S * 0.2, 0, S * 0.2); g.quadraticCurveTo(-S * 0.18, S * 0.2, -S * 0.2, -S * 0.12); g.fill(); g.beginPath(); g.arc(S * 0.22, 0, S * 0.1, -Math.PI / 2, Math.PI / 2); g.stroke(); for (let i = 0; i < 3; i++) { const ph = (t * 0.7 + i / 3) % 1; g.globalAlpha = 1 - ph; g.beginPath(); g.moveTo((i - 1) * S * 0.1, -S * 0.17 - ph * S * 0.25); g.quadraticCurveTo((i - 1) * S * 0.1 + S * 0.05, -S * 0.25 - ph * S * 0.25, (i - 1) * S * 0.1, -S * 0.32 - ph * S * 0.25); g.stroke(); } break; }
    case 'biohazard': { g.rotate(t * 0.5); g.strokeStyle = '#ffd400'; g.fillStyle = '#ffd400'; g.shadowColor = '#ffd400'; g.shadowBlur = S * 0.2; for (let i = 0; i < 3; i++) { g.save(); g.rotate((i * Math.PI * 2) / 3); g.beginPath(); g.arc(0, -S * 0.2, S * 0.17, 0.35 * Math.PI, 2.65 * Math.PI); g.lineWidth = S * 0.07; g.stroke(); g.restore(); } g.beginPath(); g.arc(0, 0, S * 0.07, 0, 7); g.fill(); g.lineWidth = lw; g.beginPath(); g.arc(0, 0, S * 0.4, 0, 7); g.stroke(); break; }
    case 'umbrella': { g.rotate(Math.sin(t * 1.5) * 0.08); const r = S * 0.4; for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? '#fff' : '#e0243a'; g.beginPath(); g.moveTo(0, -S * 0.05); g.arc(0, -S * 0.05, r, Math.PI + (i * Math.PI) / 4, Math.PI + ((i + 1) * Math.PI) / 4); g.closePath(); g.fill(); } g.strokeStyle = ink; g.beginPath(); g.moveTo(0, -S * 0.05); g.lineTo(0, S * 0.35); g.arc(-S * 0.07, S * 0.35, S * 0.07, 0, Math.PI); g.stroke(); break; }
    case 'question': { g.fillStyle = acc; g.textAlign = 'center'; g.textBaseline = 'middle'; for (let i = 0; i < 3; i++) { const ph = Math.sin(t * 2 + i * 1.7); g.globalAlpha = 0.95; g.font = `900 ${S * (0.55 - i * 0.12)}px system-ui, sans-serif`; g.fillText('?', (i - 1) * S * 0.38, -i * S * 0.12 + ph * S * 0.06); } break; }
    case 'atom': { g.strokeStyle = acc; g.lineWidth = lw * 0.7; for (let i = 0; i < 3; i++) { g.save(); g.rotate((i * Math.PI) / 3); g.beginPath(); g.ellipse(0, 0, S * 0.4, S * 0.15, 0, 0, 7); g.stroke(); const a = t * 3 + i * 2; g.fillStyle = ink; g.beginPath(); g.arc(Math.cos(a) * S * 0.4, Math.sin(a) * S * 0.15, S * 0.04, 0, 7); g.fill(); g.restore(); } g.fillStyle = '#ffd166'; g.beginPath(); g.arc(0, 0, S * 0.07, 0, 7); g.fill(); break; }
    case 'brain': { g.strokeStyle = '#ff9ec4'; g.fillStyle = 'rgba(255,158,196,0.28)'; g.lineWidth = lw * 0.8; const pu = 1 + Math.sin(t * 4) * 0.03; g.scale(pu, pu); g.beginPath(); g.moveTo(0, -S * 0.3); g.bezierCurveTo(-S * 0.5, -S * 0.4, -S * 0.55, S * 0.1, -S * 0.2, S * 0.18); g.bezierCurveTo(-S * 0.1, S * 0.35, S * 0.1, S * 0.35, S * 0.2, S * 0.18); g.bezierCurveTo(S * 0.55, S * 0.1, S * 0.5, -S * 0.4, 0, -S * 0.3); g.fill(); g.stroke(); g.beginPath(); g.moveTo(0, -S * 0.3); g.lineTo(0, S * 0.22); g.moveTo(-S * 0.3, -S * 0.1); g.quadraticCurveTo(-S * 0.15, -S * 0.02, -S * 0.05, -S * 0.1); g.moveTo(S * 0.3, -S * 0.1); g.quadraticCurveTo(S * 0.15, -S * 0.02, S * 0.05, S * 0.02); g.stroke(); break; }
    case 'gears': { for (const [gx, gy, r, dir] of [[-S * 0.14, S * 0.05, S * 0.26, 1], [S * 0.2, -S * 0.17, S * 0.17, -1]] as const) { g.save(); g.translate(gx, gy); g.rotate(t * 0.9 * dir); g.fillStyle = acc; g.beginPath(); for (let i = 0; i < 8; i++) { g.save(); g.rotate((i * Math.PI) / 4); g.rect(-r * 0.14, -r * 1.2, r * 0.28, r * 0.4); g.restore(); } g.arc(0, 0, r, 0, Math.PI * 2); g.moveTo(r * 0.4, 0); g.arc(0, 0, r * 0.4, 0, Math.PI * 2, true); g.fill('evenodd'); g.restore(); } break; }
    case 'chart': { g.strokeStyle = ink; g.beginPath(); g.moveTo(-S * 0.35, -S * 0.3); g.lineTo(-S * 0.35, S * 0.28); g.lineTo(S * 0.38, S * 0.28); g.stroke(); const hs = [0.25, 0.42, 0.34, 0.6]; hs.forEach((v, i) => { const hh = v * S * clamp((t - 0.4 - i * 0.12) / 0.5); g.fillStyle = i === 3 ? '#7cf0a5' : acc; g.fillRect(-S * 0.28 + i * S * 0.17, S * 0.28 - hh, S * 0.12, hh); }); break; }
    case 'film': { g.fillStyle = '#1a1a24'; g.strokeStyle = ink; rrect(g, -S * 0.33, -S * 0.12, S * 0.66, S * 0.38, S * 0.03); g.fill(); g.stroke(); g.save(); g.translate(-S * 0.33, -S * 0.12); g.rotate(-0.25 + Math.sin(t * 3) * 0.05); g.fillStyle = '#fff'; g.fillRect(0, -S * 0.12, S * 0.66, S * 0.12); g.fillStyle = '#1a1a24'; for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(i * S * 0.14, -S * 0.12); g.lineTo(i * S * 0.14 + S * 0.07, -S * 0.12); g.lineTo(i * S * 0.14 + S * 0.03, 0); g.lineTo(i * S * 0.14 - S * 0.04, 0); g.fill(); } g.restore(); break; }
    case 'moon': { g.save(); g.beginPath(); g.rect(-S, -S, S * 2, S * 2); g.arc(S * 0.16, -S * 0.08, S * 0.26, 0, Math.PI * 2); g.clip('evenodd'); g.fillStyle = '#f5f0c8'; g.shadowColor = '#fff7b0'; g.shadowBlur = S * 0.3; g.beginPath(); g.arc(0, 0, S * 0.3, 0, Math.PI * 2); g.fill(); g.restore(); break; }
    default: break;
  }
  g.restore(); void held;
}
function rrect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); }

export type HairStyle = 'parted_bangs' | 'ponytail' | 'short_spiky' | 'long_wavy' | 'bald' | 'hooded';
export type OutfitType = 'tactical_police_vest' | 'biker_jacket' | 'lab_coat' | 'suit' | 'hoodie' | 'medieval_armor' | 'casual';
export interface CharacterDesign { name: string; role: 'primary' | 'secondary'; genderPresentation: string; skinTone: string; hairStyle: HairStyle; hairColor: string; outfitType: OutfitType; outfitPrimaryColor: string; outfitSecondaryColor: string; facialHair: 'none' | 'stubble' | 'beard'; glasses: boolean; heldProp: string; species?: FruitSpecies; characterName?: string; emotion?: FruitEmotion; accessories?: string[] }
export type FruitSpecies = 'strawberry' | 'banana' | 'orange' | 'pineapple' | 'avocado' | 'lemon' | 'watermelon' | 'apple' | 'grape';
export type FruitEmotion = 'crying_dramatic' | 'shocked_gasp' | 'jealous_glare' | 'smug_villain' | 'heartbroken' | 'passionate';
export const FRUITS: FruitSpecies[] = ['strawberry', 'banana', 'orange', 'pineapple', 'avocado', 'lemon', 'watermelon', 'apple', 'grape'];
export const EMOTIONS: FruitEmotion[] = ['crying_dramatic', 'shocked_gasp', 'jealous_glare', 'smug_villain', 'heartbroken', 'passionate'];
export const ACCESSORIES = ['mustache', 'tiara', 'rose', 'sunglasses', 'bowtie', 'tears'];
export const HAIR_STYLES: HairStyle[] = ['parted_bangs', 'ponytail', 'short_spiky', 'long_wavy', 'bald', 'hooded'];
export const OUTFITS: OutfitType[] = ['tactical_police_vest', 'biker_jacket', 'lab_coat', 'suit', 'hoodie', 'medieval_armor', 'casual'];
const hex = (x: any, d: string) => (typeof x === 'string' && /^#[0-9a-f]{6}$/i.test(x.trim()) ? x.trim() : d);
const SKINS: Record<string, string> = { light: '#f1c7a5', fair: '#f1c7a5', medium: '#d9a073', tan: '#c68a5b', brown: '#9a6240', dark: '#6b4128' };
/** Valida/normaliza un personaje devuelto por la IA (nunca rompe el render). */
export function normChar(c: any, i = 0): CharacterDesign {
  const pick = <T extends string>(v: any, list: readonly T[], d: T): T => (list.includes(v) ? v : d);
  const sk = String(c?.skinTone ?? '').toLowerCase();
  return { name: String(c?.name || (i ? 'Secundario' : 'Protagonista')).slice(0, 30), role: c?.role === 'secondary' ? 'secondary' : i ? 'secondary' : 'primary', genderPresentation: String(c?.genderPresentation || 'neutral'), skinTone: /^#[0-9a-f]{6}$/i.test(sk) ? sk : SKINS[sk] ?? SKINS.medium, hairStyle: pick(c?.hairStyle, HAIR_STYLES, 'short_spiky'), hairColor: hex(c?.hairColor, '#3a2a1e'), outfitType: pick(c?.outfitType, OUTFITS, 'casual'), outfitPrimaryColor: hex(c?.outfitPrimaryColor, '#3b6fb6'), outfitSecondaryColor: hex(c?.outfitSecondaryColor, '#1f2937'), facialHair: pick(c?.facialHair, ['none', 'stubble', 'beard'] as const, 'none'), glasses: !!c?.glasses, heldProp: String(c?.heldProp || ''), ...(FRUITS.includes(c?.species) ? { species: c.species as FruitSpecies, characterName: String(c?.characterName || c?.name || '').slice(0, 30), emotion: EMOTIONS.includes(c?.emotion) ? c.emotion : 'passionate', accessories: Array.isArray(c?.accessories) ? c.accessories.filter((a: any) => ACCESSORIES.includes(a)) : [] } : {}) };
}

export const OUTFIT_BASE: Record<OutfitType, CharStyle> = { tactical_police_vest: 'tactical', biker_jacket: 'casual', lab_coat: 'labcoat', suit: 'trench', hoodie: 'hoodie', medieval_armor: 'tactical', casual: 'casual' };
/** Detalles de ropa del characterDesign (capas, insignias, rayas, solapas). Se dibuja dentro del clip del torso. */
function drawOutfitDetail(g: CanvasRenderingContext2D, d: CharacterDesign, U: number, shY: number, hipY: number, hw: number, ww: number) {
  const P = d.outfitPrimaryColor, S = d.outfitSecondaryColor;
  g.save();
  if (d.outfitType === 'tactical_police_vest') { g.fillStyle = P; g.fillRect(-hw, shY + 0.03 * U, hw * 2, 0.24 * U); g.fillStyle = S; g.fillRect(-hw, shY + 0.1 * U, hw * 2, 0.012 * U); g.fillRect(-hw, shY + 0.18 * U, hw * 2, 0.012 * U); g.beginPath(); const bx = hw * 0.4, by = shY + 0.075 * U, r = 0.026 * U; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r; g.lineTo(bx + Math.cos(a) * rr, by + Math.sin(a) * rr); } g.closePath(); g.fill(); g.fillStyle = shade(P, -0.25); for (const px of [-0.07, 0.01]) g.fillRect(px * U, shY + 0.13 * U, 0.05 * U, 0.06 * U); }
  else if (d.outfitType === 'biker_jacket') { g.strokeStyle = S; g.lineWidth = 0.009 * U; g.beginPath(); g.moveTo(0.012 * U, shY + 0.02 * U); g.lineTo(-0.006 * U, hipY + 0.04 * U); g.stroke(); g.fillStyle = shade(P, -0.22); g.beginPath(); g.moveTo(-0.01 * U, shY + 0.02 * U); g.lineTo(-hw * 0.9, shY + 0.14 * U); g.lineTo(-0.0 * U, shY + 0.12 * U); g.fill(); g.beginPath(); g.moveTo(0.02 * U, shY + 0.02 * U); g.lineTo(hw * 0.9, shY + 0.14 * U); g.lineTo(0.0, shY + 0.12 * U); g.fill(); g.fillStyle = S; for (const [x, y] of [[-hw * 0.7, shY + 0.1 * U], [hw * 0.7, shY + 0.1 * U], [-hw * 0.5, shY + 0.2 * U]]) { g.beginPath(); g.arc(x, y, 0.007 * U, 0, 7); g.fill(); } g.fillRect(-hw, hipY - 0.03 * U, hw * 2, 0.012 * U); }
  else if (d.outfitType === 'suit') { g.fillStyle = P; g.fillRect(-hw, shY + 0.02 * U, hw * 2, 0.32 * U); g.fillStyle = '#f2f2f2'; g.beginPath(); g.moveTo(-0.032 * U, shY + 0.02 * U); g.lineTo(0.032 * U, shY + 0.02 * U); g.lineTo(0, shY + 0.17 * U); g.fill(); g.fillStyle = S; g.beginPath(); g.moveTo(-0.01 * U, shY + 0.03 * U); g.lineTo(0.01 * U, shY + 0.03 * U); g.lineTo(0.013 * U, shY + 0.17 * U); g.lineTo(0, shY + 0.2 * U); g.lineTo(-0.013 * U, shY + 0.17 * U); g.fill(); g.fillStyle = shade(P, -0.25); g.beginPath(); g.moveTo(-0.03 * U, shY + 0.02 * U); g.lineTo(-hw * 0.9, shY + 0.12 * U); g.lineTo(-0.012 * U, shY + 0.19 * U); g.lineTo(-0.012 * U, shY + 0.03 * U); g.fill(); g.beginPath(); g.moveTo(0.03 * U, shY + 0.02 * U); g.lineTo(hw * 0.9, shY + 0.12 * U); g.lineTo(0.012 * U, shY + 0.19 * U); g.lineTo(0.012 * U, shY + 0.03 * U); g.fill(); }
  else if (d.outfitType === 'medieval_armor') { g.fillStyle = P; g.fillRect(-hw, shY + 0.02 * U, hw * 2, 0.3 * U); const gr = g.createLinearGradient(-hw, 0, hw, 0); gr.addColorStop(0, 'rgba(255,255,255,0.35)'); gr.addColorStop(0.5, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.25)'); g.fillStyle = gr; g.fillRect(-hw, shY + 0.02 * U, hw * 2, 0.3 * U); g.fillStyle = S; g.beginPath(); g.moveTo(-0.04 * U, shY + 0.17 * U); g.lineTo(0.04 * U, shY + 0.17 * U); g.lineTo(0.03 * U, hipY + 0.06 * U); g.lineTo(0, hipY + 0.09 * U); g.lineTo(-0.03 * U, hipY + 0.06 * U); g.fill(); g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 0.005 * U; for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(-hw, shY + (0.08 + k * 0.07) * U); g.lineTo(hw, shY + (0.08 + k * 0.07) * U); g.stroke(); } g.fillStyle = '#e8e8ee'; for (const sx of [-hw * 0.8, hw * 0.8]) { g.beginPath(); g.arc(sx, shY + 0.05 * U, 0.01 * U, 0, 7); g.fill(); } }
  else if (d.outfitType === 'lab_coat') { g.fillStyle = S; g.beginPath(); g.moveTo(-0.025 * U, shY); g.lineTo(0.025 * U, shY); g.lineTo(0.03 * U, hipY + 0.04 * U); g.lineTo(-0.03 * U, hipY + 0.04 * U); g.fill(); g.fillStyle = shade(P, -0.12); g.fillRect(hw * 0.35, shY + 0.15 * U, 0.04 * U, 0.04 * U); g.fillStyle = S; g.fillRect(hw * 0.42, shY + 0.13 * U, 0.008 * U, 0.04 * U); }
  else if (d.outfitType === 'hoodie') { g.fillStyle = S; g.fillRect(-0.05 * U, hipY - 0.1 * U, 0.1 * U, 0.06 * U); g.fillRect(-hw, hipY - 0.01 * U, hw * 2, 0.016 * U); }
  else { g.fillStyle = S; g.fillRect(-hw, shY + 0.14 * U, hw * 2, 0.025 * U); g.fillRect(-hw, shY + 0.19 * U, hw * 2, 0.012 * U); }
  void ww; g.restore();
}
