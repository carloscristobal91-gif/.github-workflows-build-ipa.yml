// Monigotes expresivos en Canvas 2D (estilo minimalista): rig articulado con muelle, poses, accesorios por tema y bocadillos.
import type { Palette } from './blocks';

export type Pose = 'pointing' | 'shocked' | 'thinking' | 'running' | 'celebrating' | 'comparing';
export type Prop = 'flashlight' | 'biohazard' | 'umbrella' | 'controller' | 'magnifier' | 'question' | 'atom' | 'beaker' | 'brain' | 'gears' | 'trophy' | 'chart' | 'film' | 'moon' | 'book' | 'coffee' | 'none';
export const POSES: Pose[] = ['pointing', 'shocked', 'thinking', 'running', 'celebrating', 'comparing'];
export const PROPS: Prop[] = ['none', 'flashlight', 'biohazard', 'umbrella', 'controller', 'magnifier', 'question', 'atom', 'beaker', 'brain', 'gears', 'trophy', 'chart', 'film', 'moon', 'book', 'coffee'];
export const POSE_LABEL: Record<Pose, string> = { pointing: 'Señalando', shocked: 'Sorprendido', thinking: 'Pensando', running: 'Corriendo', celebrating: 'Celebrando', comparing: 'Comparando (2)' };
export const PROP_LABEL: Record<Prop, string> = { none: 'Sin objeto', flashlight: 'Linterna', biohazard: 'Biohazard', umbrella: 'Paraguas', controller: 'Mando retro', magnifier: 'Lupa', question: 'Interrogantes', atom: 'Átomo', beaker: 'Probeta', brain: 'Cerebro', gears: 'Engranajes', trophy: 'Trofeo', chart: 'Gráfico', film: 'Claqueta', moon: 'Luna', book: 'Libro', coffee: 'Café' };
export const isPose = (x: unknown): x is Pose => POSES.includes(x as Pose);
export const isProp = (x: unknown): x is Prop => PROPS.includes(x as Prop);
const HELD = new Set<Prop>(['flashlight', 'magnifier', 'beaker', 'trophy', 'controller', 'book', 'coffee']);
export const BUBBLE: Record<Pose, string> = { pointing: '¡Mira!', shocked: '¡¿QUÉ?!', thinking: '¿Y por qué?', running: '¡Corre!', celebrating: '¡Eureka!', comparing: 'VS' };

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const spring = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 - Math.exp(-6.2 * t) * Math.cos(9.5 * t));
const L = (a: number, b: number, k: number) => a + (b - a) * k;

/** Ángulos en radianes medidos desde "colgando hacia abajo". [hombro, codo] / [cadera, rodilla]. Lado derecho (s=+1) = hacia donde mira. */
interface Rig { ra: [number, number]; la: [number, number]; rl: [number, number]; ll: [number, number]; lean: number; tilt: number; brow: number; mouth: 'smile' | 'o' | 'flat' | 'grin'; eyes: number }
const RIG: Record<Pose, Rig> = {
  pointing: { ra: [1.5, 0.0], la: [-0.3, -0.25], rl: [0.14, 0.0], ll: [-0.14, 0.0], lean: 0.05, tilt: 0.05, brow: 0.25, mouth: 'smile', eyes: 1 },
  shocked: { ra: [2.5, 0.4], la: [-2.5, -0.4], rl: [0.3, 0.1], ll: [-0.3, -0.1], lean: -0.12, tilt: -0.1, brow: 1, mouth: 'o', eyes: 1.45 },
  thinking: { ra: [0.5, 2.5], la: [-0.55, -0.9], rl: [0.1, 0.0], ll: [-0.12, 0.0], lean: 0.02, tilt: 0.16, brow: -0.35, mouth: 'flat', eyes: 0.9 },
  running: { ra: [0.9, 1.6], la: [-0.9, -1.6], rl: [0.9, -0.9], ll: [-0.9, 0.0], lean: 0.2, tilt: 0.04, brow: 0.2, mouth: 'o', eyes: 1.1 },
  celebrating: { ra: [2.8, 0.2], la: [-2.8, -0.2], rl: [0.2, 0.0], ll: [-0.2, 0.0], lean: 0, tilt: 0, brow: 0.6, mouth: 'grin', eyes: 1.1 },
  comparing: { ra: [1.25, -0.5], la: [-0.4, -0.2], rl: [0.14, 0.0], ll: [-0.14, 0.0], lean: 0.03, tilt: 0.08, brow: 0.1, mouth: 'smile', eyes: 1 },
};

export interface CharOpts { pal: Palette; speak: number; prop: Prop; mirror?: boolean; delay?: number; tone?: string; bubble?: string | null; thought?: boolean; alt?: boolean }

/** Dibuja un personaje con los pies en (cx, feetY) y altura total H. t = segundos desde el inicio de la escena. */
export function drawCharacter(g: CanvasRenderingContext2D, cx: number, feetY: number, H: number, t: number, pose: Pose, o: CharOpts) {
  const tt = t - (o.delay ?? 0); if (tt < 0) return;
  const sx = o.mirror ? -1 : 1, rig = RIG[pose];
  const k = spring(clamp(tt / 0.9)); // entrada con muelle: del reposo a la pose
  const rest: Rig = { ra: [0.1, 0.1], la: [-0.1, -0.1], rl: [0.08, 0], ll: [-0.08, 0], lean: 0, tilt: 0, brow: 0, mouth: 'smile', eyes: 1 };
  const m = (a: [number, number], b: [number, number]): [number, number] => [L(a[0], b[0], k), L(a[1], b[1], k)];
  let ra = m(rest.ra, rig.ra), la = m(rest.la, rig.la), rl = m(rest.rl, rig.rl), ll = m(rest.ll, rig.ll);
  const lean = L(0, rig.lean, k), tilt = L(0, rig.tilt, k);
  // movimiento continuo por pose
  const w = tt * (pose === 'running' ? 10 : 3); let bob = Math.sin(tt * 2.4) * 0.006, jump = 0, shake = 0;
  if (pose === 'running') { const s1 = Math.sin(w), s2 = Math.sin(w + Math.PI); rl = [0.95 * s1, -Math.max(0, -s1) * 1.4 - 0.2]; ll = [0.95 * s2, -Math.max(0, -s2) * 1.4 - 0.2]; ra = [0.9 * s2 + 0.3, 1.5]; la = [0.9 * s1 - 0.3, 1.5]; la = [-la[0], -la[1]]; bob = -Math.abs(Math.sin(w)) * 0.035; }
  else if (pose === 'celebrating') { jump = Math.abs(Math.sin(tt * 5)) * 0.07; ra = [2.7 + Math.sin(tt * 9) * 0.3, 0.25]; la = [-2.7 - Math.sin(tt * 9 + 1) * 0.3, -0.25]; }
  else if (pose === 'shocked') { shake = Math.sin(tt * 38) * 0.004 * (tt < 1.4 ? 1 : 0.25); }
  else if (pose === 'pointing') { ra = [1.5 + Math.sin(tt * 4) * 0.06, 0]; }
  else if (pose === 'thinking') { ra = [0.5, 2.5 + Math.sin(tt * 2) * 0.08]; }
  else if (pose === 'comparing') { const a = Math.sin(tt * 2.2) * 0.12; ra = [1.25 + a, -0.5]; la = [-0.4 - a, -0.2]; }
  if (o.alt && pose === 'comparing') { ra = [1.05 - Math.sin(tt * 2.2) * 0.12, -0.2]; }

  const lw = Math.max(2.5, H * 0.036), ink = o.pal.txt, fill = 'rgba(255,255,255,0.1)';
  g.save(); g.translate(cx + shake * H, feetY); g.scale(sx, 1); g.lineCap = 'round'; g.lineJoin = 'round';
  // sombra de suelo
  g.save(); g.fillStyle = 'rgba(0,0,0,0.28)'; g.beginPath(); g.ellipse(0, 0, H * (0.2 - jump * 0.6), H * 0.03, 0, 0, Math.PI * 2); g.fill(); g.restore();
  g.translate(0, -(jump + bob) * H);
  const U = H, hipY = -0.43 * U, neckY = hipY - 0.27 * U, shY = neckY + 0.03 * U;
  // desplazamiento de inclinación del torso
  const lx = Math.sin(lean) * 0.27 * U, neckX = lx;
  const limb = (x0: number, y0: number, a: number, e: number, l1: number, l2: number, col: string, wd: number) => {
    const x1 = x0 + Math.sin(a) * l1 * U, y1 = y0 + Math.cos(a) * l1 * U, x2 = x1 + Math.sin(a + e) * l2 * U, y2 = y1 + Math.cos(a + e) * l2 * U;
    g.strokeStyle = col; g.lineWidth = wd; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.lineTo(x2, y2); g.stroke(); return [x2, y2] as const;
  };
  const back = 'rgba(255,255,255,0.62)';
  // piernas
  limb(0, hipY, ll[0], ll[1], 0.215, 0.215, back, lw); limb(0, hipY, rl[0], rl[1], 0.215, 0.215, ink, lw);
  // brazo trasero
  const [lhx, lhy] = limb(neckX, shY, la[0], la[1], 0.17, 0.16, back, lw);
  // torso
  g.strokeStyle = ink; g.lineWidth = lw * 1.25; g.beginPath(); g.moveTo(0, hipY); g.lineTo(neckX, neckY); g.stroke();
  // brazo delantero + objeto en mano
  const [rhx, rhy] = limb(neckX, shY, ra[0], ra[1], 0.17, 0.16, ink, lw);
  g.fillStyle = o.pal.acc; g.beginPath(); g.arc(rhx, rhy, lw * 0.75, 0, Math.PI * 2); g.fill(); g.beginPath(); g.arc(lhx, lhy, lw * 0.6, 0, Math.PI * 2); g.fill();
  if (pose === 'pointing') { g.strokeStyle = o.pal.acc; g.lineWidth = lw * 0.7; g.beginPath(); g.moveTo(rhx, rhy); g.lineTo(rhx + H * 0.07, rhy - H * 0.01); g.stroke(); }
  if (HELD.has(o.prop)) drawProp(g, o.prop, rhx + H * 0.02, rhy, H * 0.3, tt, o.pal, true);
  // cabeza
  const hr = 0.118 * U, hx = neckX + Math.sin(tilt) * 0.05 * U, hy = neckY - hr - 0.012 * U;
  g.save(); g.translate(hx, hy); g.rotate(tilt);
  g.fillStyle = fill; g.strokeStyle = ink; g.lineWidth = lw * 1.2; g.beginPath(); g.arc(0, 0, hr, 0, Math.PI * 2); g.fill(); g.stroke();
  // ojos con parpadeo
  const blinkPh = (tt % 3.2); const blink = blinkPh > 3.05 ? 0.12 : 1, ex = hr * 0.38, ey = -hr * 0.1, er = hr * 0.17 * rig.eyes;
  for (const sgn of [-1, 1]) {
    g.fillStyle = ink; g.beginPath(); g.ellipse(sgn * ex + hr * 0.1, ey, er * 0.8, er * blink, 0, 0, Math.PI * 2); g.fill();
    if (blink > 0.5) { g.fillStyle = '#0b0b14'; g.beginPath(); g.arc(sgn * ex + hr * 0.1 + er * 0.2, ey, er * 0.38, 0, Math.PI * 2); g.fill(); }
    // cejas expresivas (sorpresa arriba / duda inclinada)
    const b = rig.brow * k; g.strokeStyle = ink; g.lineWidth = lw * 0.62; g.beginPath();
    const by = ey - er * 1.9 - b * hr * 0.28, tiltB = (pose === 'thinking' ? (sgn > 0 ? -1 : 1) * 0.2 : pose === 'shocked' ? 0 : -sgn * b * 0.12) * hr;
    g.moveTo(sgn * ex + hr * 0.1 - er, by + tiltB * (sgn > 0 ? 1 : -1) * 0.5); g.lineTo(sgn * ex + hr * 0.1 + er, by - tiltB * (sgn > 0 ? 1 : -1) * 0.5); g.stroke();
  }
  // boca sincronizada con la locución
  const my = hr * 0.5, mouth = rig.mouth; const talk = o.speak > 0 ? clamp(Math.abs(Math.sin(tt * 11.3)) * 0.75 + Math.abs(Math.sin(tt * 6.1 + 1)) * 0.35) : 0;
  g.strokeStyle = ink; g.lineWidth = lw * 0.62; g.fillStyle = '#12121c';
  if (talk > 0.12) { g.beginPath(); g.ellipse(hr * 0.1, my, hr * (0.2 + 0.1 * talk), hr * (0.06 + 0.2 * talk), 0, 0, Math.PI * 2); g.fill(); g.stroke(); }
  else if (mouth === 'o') { g.beginPath(); g.ellipse(hr * 0.1, my, hr * 0.17, hr * 0.24, 0, 0, Math.PI * 2); g.fill(); g.stroke(); }
  else if (mouth === 'grin') { g.beginPath(); g.moveTo(-hr * 0.3, my - hr * 0.1); g.quadraticCurveTo(hr * 0.1, my + hr * 0.55, hr * 0.5, my - hr * 0.1); g.closePath(); g.fillStyle = '#fff'; g.fill(); g.stroke(); }
  else if (mouth === 'flat') { g.beginPath(); g.moveTo(-hr * 0.15, my + hr * 0.05); g.lineTo(hr * 0.35, my - hr * 0.02); g.stroke(); }
  else { g.beginPath(); g.moveTo(-hr * 0.25, my - hr * 0.05); g.quadraticCurveTo(hr * 0.1, my + hr * 0.3, hr * 0.45, my - hr * 0.05); g.stroke(); }
  g.restore();
  g.restore();
  // fuera del rig (sin espejo): efectos y objetos flotantes
  const hxW = cx + (hx + shake * H) * sx, hyW = feetY - (jump + bob) * H + hy;
  if (pose === 'running') speedLines(g, cx - sx * H * 0.22, feetY - H * 0.5, H, tt, o.pal, sx);
  if (pose === 'celebrating') confetti(g, cx, feetY - H * 0.95, H, tt, o.pal);
  if (o.prop !== 'none' && !HELD.has(o.prop)) drawProp(g, o.prop, cx + sx * H * 0.5, feetY - H * 0.78 + Math.sin(tt * 2.2) * H * 0.02, H * 0.34, tt, o.pal, false);
  if (o.bubble) bubble(g, hxW + sx * hr * 1.0, hyW - hr * 1.1, H, tt, o.bubble, o.pal, !!o.thought, sx, o.speak > 0);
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
  const fs = H * 0.115, bob = Math.sin(t * 2.2) * H * 0.012;
  g.save(); g.font = `800 ${fs}px system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif`; const tw = g.measureText(text).width, bw = tw + fs * 1.1, bh = fs * 1.7;
  const bx = x + sx * (H * 0.06) - (sx < 0 ? bw : 0), by = y - bh - H * 0.06 + bob;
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
