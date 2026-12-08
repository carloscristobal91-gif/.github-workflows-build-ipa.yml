// Modo Frutinovela: frutas antropomórficas expresivas + escena de telenovela (fondo dramático, pétalos, cartel de capítulo, bocadillos clásicos).
import { drawBackdrop, inferBackdrop, isBackdrop } from './backdrops';
import { normChar, type CharacterDesign, type FruitEmotion, type FruitSpecies } from './characters';
import type { MotionOpts } from './motion';
import { camApply, camMap, cameraFor, enterBob, enterDx, type CameraShot } from './cinema';
import { drawKeyProp, type KeyProp } from './keyprops';

type G = CanvasRenderingContext2D;
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ease = (x: number) => { x = clamp(x); return x * x * (3 - 2 * x); };
const shade = (hex: string, k: number) => { const n = parseInt(hex.slice(1), 16); const f = (v: number) => Math.round(clamp(k < 0 ? v * (1 + k) : v + (255 - v) * k, 0, 255)); return `rgb(${f((n >> 16) & 255)},${f((n >> 8) & 255)},${f(n & 255)})`; };
interface Sp { c: string; face: [number, number]; fr: number }
const SP: Record<FruitSpecies, Sp> = { strawberry: { c: '#e5283c', face: [0, -0.1], fr: 0.55 }, banana: { c: '#f5d332', face: [0.05, -0.1], fr: 0.4 }, orange: { c: '#ff8a1e', face: [0, 0.05], fr: 0.62 }, pineapple: { c: '#f2b52a', face: [0, 0.1], fr: 0.5 }, avocado: { c: '#5d8a2e', face: [0, 0.2], fr: 0.5 }, lemon: { c: '#f6e032', face: [0, 0], fr: 0.55 }, watermelon: { c: '#3f9a45', face: [0, 0.05], fr: 0.6 }, apple: { c: '#d8202a', face: [0, 0.08], fr: 0.6 }, grape: { c: '#7a3aa8', face: [0, 0.1], fr: 0.5 } };
const leaf = (g: G, x: number, y: number, len: number, ang: number, col: string) => { g.save(); g.translate(x, y); g.rotate(ang); g.fillStyle = col; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(len * 0.35, -len * 0.28, len, 0); g.quadraticCurveTo(len * 0.35, len * 0.28, 0, 0); g.fill(); g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = len * 0.03; g.beginPath(); g.moveTo(0, 0); g.lineTo(len * 0.9, 0); g.stroke(); g.restore(); };

/** Cuerpo de la fruta en coordenadas unitarias (centro 0,0; alto ≈ 2). */
function body(g: G, sp: FruitSpecies, R: number, t: number) {
  const c = SP[sp].c, gr = (x0: number, y0: number, x1: number, y1: number, a: string, b: string) => { const l = g.createLinearGradient(x0, y0, x1, y1); l.addColorStop(0, a); l.addColorStop(1, b); return l; };
  g.lineJoin = 'round'; g.lineCap = 'round'; const O = 'rgba(40,10,10,0.55)';
  switch (sp) {
    case 'strawberry': {
      const p = () => { g.beginPath(); g.moveTo(0, -0.82); g.bezierCurveTo(0.7, -1.0, 1.0, -0.4, 0.78, 0.15); g.bezierCurveTo(0.6, 0.65, 0.2, 0.95, 0, 1.0); g.bezierCurveTo(-0.2, 0.95, -0.6, 0.65, -0.78, 0.15); g.bezierCurveTo(-1.0, -0.4, -0.7, -1.0, 0, -0.82); g.closePath(); };
      g.save(); g.scale(R, R); p(); g.fillStyle = gr(-0.8, -0.8, 0.8, 0.9, '#ff5a64', '#b3101f'); g.fill(); g.strokeStyle = O; g.lineWidth = 0.04; g.stroke(); g.restore(); g.fillStyle = 'rgba(255,230,120,0.9)'; for (const [x, y] of [[-0.55, -0.3], [0.55, -0.3], [-0.62, 0.2], [0.62, 0.2], [-0.35, 0.55], [0.35, 0.55], [0, 0.8], [-0.2, -0.65], [0.2, -0.65], [0, 0.4]]) { g.beginPath(); g.ellipse(x * R, y * R, R * 0.03, R * 0.05, 0, 0, 7); g.fill(); }
      for (let i = 0; i < 5; i++) leaf(g, 0, -0.82 * R, R * 0.55, -Math.PI / 2 + (i - 2) * 0.55 + Math.sin(t * 2 + i) * 0.03, i % 2 ? '#2f9a3a' : '#43b84c'); break; }
    case 'banana': {
      g.save(); g.scale(R, R);
      g.beginPath(); g.moveTo(-0.62, -0.95); g.bezierCurveTo(0.35, -1.12, 1.08, -0.2, 0.62, 0.68); g.bezierCurveTo(0.5, 0.95, 0.2, 1.05, 0.0, 1.0); g.bezierCurveTo(-0.55, 0.5, -0.7, -0.4, -0.62, -0.95); g.closePath(); g.fillStyle = gr(-0.6, -0.9, 0.8, 0.9, '#fff07a', '#e8b81a'); g.fill(); g.strokeStyle = 'rgba(90,60,0,0.6)'; g.lineWidth = 0.04; g.stroke(); g.restore();
      g.strokeStyle = 'rgba(140,100,0,0.35)'; g.lineWidth = R * 0.03; g.beginPath(); g.moveTo(-0.1 * R, -0.9 * R); g.bezierCurveTo(0.6 * R, -0.6 * R, 0.55 * R, 0.4 * R, 0.1 * R, 0.9 * R); g.stroke(); g.fillStyle = '#6a4a14'; g.beginPath(); g.ellipse(-0.58 * R, -0.98 * R, R * 0.1, R * 0.07, -0.3, 0, 7); g.fill(); g.fillStyle = '#3a2a0a'; g.beginPath(); g.ellipse(0.02 * R, 1.0 * R, R * 0.07, R * 0.06, 0, 0, 7); g.fill(); break; }
    case 'orange': {
      g.beginPath(); g.arc(0, 0, R * 0.95, 0, 7); g.fillStyle = g.createRadialGradient(-R * 0.3, -R * 0.35, R * 0.1, 0, 0, R * 1.0); (g.fillStyle as CanvasGradient).addColorStop(0, '#ffb04a'); (g.fillStyle as CanvasGradient).addColorStop(1, '#e8620a'); g.fill(); g.strokeStyle = O; g.lineWidth = R * 0.04; g.stroke(); g.fillStyle = 'rgba(160,60,0,0.25)'; for (let i = 0; i < 28; i++) { const a = i * 2.4, rr = R * (0.2 + ((i * 37) % 70) / 100); g.beginPath(); g.arc(Math.cos(a) * rr, Math.sin(a) * rr, R * 0.012, 0, 7); g.fill(); }
      g.fillStyle = '#5a3a14'; g.fillRect(-R * 0.03, -R * 1.0, R * 0.06, R * 0.12); leaf(g, 0, -R * 0.96, R * 0.5, -0.5, '#3aa040'); break; }
    case 'pineapple': {
      g.beginPath(); g.ellipse(0, 0.12 * R, R * 0.72, R * 0.88, 0, 0, 7); g.fillStyle = gr(-R * 0.7, -R * 0.7, R * 0.7, R, '#ffd24a', '#d9901a'); g.fill(); g.strokeStyle = O; g.lineWidth = R * 0.04; g.stroke(); g.save(); g.beginPath(); g.ellipse(0, 0.12 * R, R * 0.72, R * 0.88, 0, 0, 7); g.clip(); g.strokeStyle = 'rgba(130,70,0,0.45)'; g.lineWidth = R * 0.03; for (let k = -6; k <= 6; k++) { g.beginPath(); g.moveTo(k * R * 0.22 - R, -R); g.lineTo(k * R * 0.22 + R, R * 1.1); g.stroke(); g.beginPath(); g.moveTo(k * R * 0.22 + R, -R); g.lineTo(k * R * 0.22 - R, R * 1.1); g.stroke(); } g.restore();
      for (let i = 0; i < 7; i++) leaf(g, 0, -0.72 * R, R * (0.75 + (i % 2) * 0.15), -Math.PI / 2 + (i - 3) * 0.32 + Math.sin(t * 2.2 + i) * 0.03, i % 2 ? '#2a8a36' : '#3fae48'); break; }
    case 'avocado': {
      const p = () => { g.beginPath(); g.moveTo(0, -1.0); g.bezierCurveTo(0.35, -1.0, 0.45, -0.5, 0.75, -0.05); g.bezierCurveTo(1.05, 0.5, 0.7, 1.0, 0, 1.0); g.bezierCurveTo(-0.7, 1.0, -1.05, 0.5, -0.75, -0.05); g.bezierCurveTo(-0.45, -0.5, -0.35, -1.0, 0, -1.0); g.closePath(); };
      g.save(); g.scale(R, R); p(); g.fillStyle = '#2f5a1e'; g.fill(); g.scale(0.88, 0.9); g.translate(0, 0.02); p(); g.fillStyle = gr(0, -1, 0, 1, '#e8f0a0', '#b8d460'); g.fill(); g.restore(); g.strokeStyle = O; g.lineWidth = R * 0.04; g.save(); g.scale(R, R); p(); g.lineWidth = 0.04; g.stroke(); g.restore();
      g.beginPath(); g.arc(0, R * 0.6, R * 0.26, 0, 7); g.fillStyle = gr(-R * 0.2, R * 0.4, R * 0.2, R * 0.8, '#9a6a3a', '#5a3a1a'); g.fill(); break; }
    case 'lemon': {
      g.beginPath(); g.moveTo(-1.0 * R, 0); g.quadraticCurveTo(-0.85 * R, -0.25 * R, -0.6 * R, -0.5 * R); g.bezierCurveTo(-0.2 * R, -1.0 * R, 0.5 * R, -0.95 * R, 0.8 * R, -0.45 * R); g.quadraticCurveTo(0.95 * R, -0.2 * R, 1.05 * R, 0); g.quadraticCurveTo(0.95 * R, 0.2 * R, 0.8 * R, 0.45 * R); g.bezierCurveTo(0.5 * R, 0.95 * R, -0.2 * R, 1.0 * R, -0.6 * R, 0.5 * R); g.quadraticCurveTo(-0.85 * R, 0.25 * R, -1.0 * R, 0); g.closePath();
      g.save(); g.rotate(-Math.PI / 2); g.scale(1, 1); g.fillStyle = gr(-R, -R, R, R, '#fff27a', '#e0c010'); g.fill(); g.strokeStyle = 'rgba(100,80,0,0.55)'; g.lineWidth = R * 0.04; g.stroke(); g.restore(); leaf(g, 0, -R * 1.0, R * 0.45, -0.3, '#3aa040'); break; }
    case 'watermelon': {
      g.beginPath(); g.ellipse(0, 0.05 * R, R * 0.92, R * 0.95, 0, 0, 7); g.fillStyle = '#2f7a38'; g.fill(); g.save(); g.clip(); g.strokeStyle = '#a8d878'; g.lineWidth = R * 0.12; for (let k = -4; k <= 4; k++) { g.beginPath(); g.moveTo(k * R * 0.26, -R); g.quadraticCurveTo(k * R * 0.34, 0, k * R * 0.26, R * 1.1); g.stroke(); } g.restore(); g.strokeStyle = O; g.lineWidth = R * 0.04; g.beginPath(); g.ellipse(0, 0.05 * R, R * 0.92, R * 0.95, 0, 0, 7); g.stroke(); g.fillStyle = '#6a4a14'; g.fillRect(-R * 0.03, -R * 1.02, R * 0.06, R * 0.1); break; }
    case 'apple': {
      g.beginPath(); g.moveTo(0, -0.7 * R); g.bezierCurveTo(0.25 * R, -1.0 * R, 1.0 * R, -0.85 * R, 0.95 * R, 0); g.bezierCurveTo(0.9 * R, 0.7 * R, 0.4 * R, 1.0 * R, 0, 0.88 * R); g.bezierCurveTo(-0.4 * R, 1.0 * R, -0.9 * R, 0.7 * R, -0.95 * R, 0); g.bezierCurveTo(-1.0 * R, -0.85 * R, -0.25 * R, -1.0 * R, 0, -0.7 * R); g.closePath(); g.fillStyle = gr(-R * 0.8, -R, R * 0.8, R, '#ff4a4a', '#a8101a'); g.fill(); g.strokeStyle = O; g.lineWidth = R * 0.04; g.stroke(); g.fillStyle = 'rgba(255,255,255,0.28)'; g.beginPath(); g.ellipse(-R * 0.5, -R * 0.35, R * 0.1, R * 0.25, 0.5, 0, 7); g.fill(); g.strokeStyle = '#5a3a14'; g.lineWidth = R * 0.07; g.beginPath(); g.moveTo(0, -0.7 * R); g.quadraticCurveTo(R * 0.05, -R * 1.0, R * 0.12, -R * 1.1); g.stroke(); leaf(g, R * 0.1, -R * 0.95, R * 0.5, -0.6, '#3aa040'); break; }
    case 'grape': {
      const pts = [[0, 0.1, 0.55], [-0.55, -0.25, 0.4], [0.55, -0.25, 0.4], [-0.3, 0.55, 0.38], [0.3, 0.55, 0.38], [0, -0.55, 0.38], [0, 0.95, 0.3]]; for (const [x, y, r] of pts.slice(1)) { g.beginPath(); g.arc(x * R, y * R, r * R, 0, 7); g.fillStyle = gr((x - r) * R, (y - r) * R, (x + r) * R, (y + r) * R, '#9a5ac8', '#4a1a7a'); g.fill(); g.strokeStyle = O; g.lineWidth = R * 0.03; g.stroke(); } g.beginPath(); g.arc(0, 0.1 * R, 0.62 * R, 0, 7); g.fillStyle = gr(-R * 0.6, -R * 0.5, R * 0.6, R * 0.7, '#a866d8', '#561e8a'); g.fill(); g.strokeStyle = O; g.lineWidth = R * 0.04; g.stroke(); g.strokeStyle = '#5a3a14'; g.lineWidth = R * 0.07; g.beginPath(); g.moveTo(0, -0.8 * R); g.lineTo(R * 0.05, -R * 1.05); g.stroke(); leaf(g, R * 0.05, -R * 0.95, R * 0.55, -0.5, '#3aa040'); break; }
  }
}

export interface FruitOpts { speak: number; mirror?: boolean; emotion?: FruitEmotion; delay?: number; lean?: number; look?: number; hold?: KeyProp; celebrate?: boolean; idx?: number }
/** Dibuja una fruta con cara expresiva, brazos articulados y accesorios. Pies en (cx, feetY), alto total H. */
export function drawFruitCharacter(g: G, cx: number, feetY: number, H: number, t: number, ch: CharacterDesign, o: FruitOpts) {
  const tt = t - (o.delay ?? 0); if (tt < 0) return; const sp = ch.species ?? 'strawberry', info = SP[sp], em = o.emotion ?? ch.emotion ?? 'passionate', acc = ch.accessories ?? [];
  const R = H * 0.3, legH = H * 0.18, bodyY = feetY - legH - R * 0.95, sx = o.mirror ? -1 : 1;
  const bob = Math.sin(tt * 2.2) * H * 0.008, shake = em === 'shocked_gasp' ? Math.sin(tt * 38) * H * 0.003 : em === 'crying_dramatic' ? Math.sin(tt * 14) * H * 0.002 : 0;
  g.save(); g.translate(cx + shake, 0); g.scale(sx, 1); if (o.lean) { g.translate(0, feetY); g.rotate(o.lean); g.translate(0, -feetY); } g.fillStyle = 'rgba(0,0,0,0.32)'; g.beginPath(); g.ellipse(0, feetY, R * 0.9, R * 0.12, 0, 0, 7); g.fill();
  // piernas y zapatos
  const step = o.speak ? Math.sin(tt * 6) * 0.02 : 0; for (const sd of [-1, 1]) { const lx = sd * R * 0.32; g.strokeStyle = shade(info.c, -0.3); g.lineWidth = R * 0.14; g.lineCap = 'round'; g.beginPath(); g.moveTo(lx, bodyY + R * 0.85); g.lineTo(lx + step * sd * H, feetY - R * 0.08); g.stroke(); g.fillStyle = '#2a1a1a'; g.beginPath(); g.ellipse(lx + step * sd * H + sd * R * 0.06, feetY - R * 0.04, R * 0.2, R * 0.1, 0, 0, 7); g.fill(); }
  g.save(); g.translate(0, bodyY + bob); const squash = 1 + Math.sin(tt * 2.2) * 0.012; g.scale(1 / squash, squash);
  // brazos (detrás/delante según gesto)
  const arm = (side: number, tx: number, ty: number) => { const sx0 = side * R * 0.8, sy0 = R * 0.1, ex = tx * R, ey = ty * R, mx = (sx0 + ex) / 2 + side * R * 0.25, my = (sy0 + ey) / 2 + R * 0.2; g.strokeStyle = shade(info.c, -0.28); g.lineWidth = R * 0.13; g.beginPath(); g.moveTo(sx0, sy0); g.quadraticCurveTo(mx, my, ex, ey); g.stroke(); g.fillStyle = '#fff'; g.strokeStyle = 'rgba(0,0,0,0.4)'; g.lineWidth = R * 0.02; g.beginPath(); g.arc(ex, ey, R * 0.15, 0, 7); g.fill(); g.stroke(); return [ex, ey]; };
  const wob = Math.sin(tt * 3.4) * 0.08; let rose: number[] | null = null;
  const beatA = o.speak ? Math.sin(tt * 5.2) * 0.14 : 0; let pz: [[number, number], [number, number]] = ({ crying_dramatic: [[-0.4, -0.15 + wob], [0.4, -0.15 + wob]], shocked_gasp: [[-1.2, 0.15], [0.25, -0.3 + beatA]], jealous_glare: [[0.5, 0.35], [-0.5, 0.4]], smug_villain: acc.includes('mustache') ? [[-0.62, 0.95], [0.3, 0.12 + beatA]] : [[-0.62, 0.95], [1.15, 0.45 + beatA]], heartbroken: [[0.05, 0.3], [0.9, 0.95 + wob]], passionate: [[-0.2, 0.28], [1.35, -0.05 + beatA]] } as Record<FruitEmotion, [[number, number], [number, number]]>)[em];
  if (o.celebrate) pz = [[-1.45, -0.55 + wob], [1.45, -0.55 - wob]]; else if ((o.idx ?? 0) % 2 && em !== 'crying_dramatic' && em !== 'jealous_glare') pz = [[-pz[1][0], pz[1][1]], [-pz[0][0], pz[0][1]]];
  arm(-1, pz[0][0], pz[0][1]); const rh = arm(1, pz[1][0], pz[1][1]); if (o.hold || acc.includes('rose')) rose = rh;
  // cuerpo
  body(g, sp, R, tt);
  // lazo
  if (acc.includes('bowtie')) { g.fillStyle = '#c1121f'; g.beginPath(); g.moveTo(0, R * 0.78); g.lineTo(-R * 0.25, R * 0.65); g.lineTo(-R * 0.25, R * 0.9); g.closePath(); g.fill(); g.beginPath(); g.moveTo(0, R * 0.78); g.lineTo(R * 0.25, R * 0.65); g.lineTo(R * 0.25, R * 0.9); g.closePath(); g.fill(); g.fillStyle = '#7a0a14'; g.beginPath(); g.arc(0, R * 0.78, R * 0.06, 0, 7); g.fill(); }
  // cara
  const fx = info.face[0] * R, fy = info.face[1] * R, fr = info.fr * R, blink = tt % 3.8 > 3.7 ? 0.1 : 1; g.save(); g.translate(fx, fy);
  const eyeY = -fr * 0.12, ex = fr * 0.42, er = fr * 0.3; const lid = em === 'jealous_glare' || em === 'smug_villain' ? 0.48 : 1, wide = em === 'shocked_gasp' ? 1.3 : 1;
  for (const sd of [-1, 1]) { g.save(); g.translate(sd * ex, eyeY); g.fillStyle = '#fff'; g.beginPath(); g.ellipse(0, 0, er * wide, er * 1.25 * wide * blink, 0, 0, 7); g.fill(); g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = fr * 0.04; g.stroke();
    const side = (o.look ?? 0) ? o.look! * 0.45 : em === 'jealous_glare' ? 0.35 : em === 'passionate' ? 0 : Math.sin(tt * 0.8) * 0.12; g.save(); g.beginPath(); g.ellipse(0, 0, er * wide, er * 1.25 * wide * blink, 0, 0, 7); g.clip(); g.fillStyle = em === 'passionate' ? '#6a2a4a' : '#2a1a14'; g.beginPath(); g.arc(side * er, er * 0.1, er * 0.62, 0, 7); g.fill(); g.fillStyle = '#000'; g.beginPath(); g.arc(side * er, er * 0.1, er * 0.32, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(side * er - er * 0.2, -er * 0.15, er * 0.17, 0, 7); g.arc(side * er + er * 0.15, er * 0.28, er * 0.08, 0, 7); g.fill();
    if (em === 'passionate') { g.fillStyle = 'rgba(255,255,255,0.8)'; const k = 0.6 + 0.4 * Math.sin(tt * 6 + sd); g.beginPath(); g.arc(side * er + er * 0.25, -er * 0.3, er * 0.1 * k, 0, 7); g.fill(); }
    if (lid < 1) { g.fillStyle = shade(info.c, -0.12); g.fillRect(-er * 1.4, -er * 1.6, er * 2.8, er * (1.6 - 0.1 + (lid - 0.48) * -0) * 0.95 + er * 0.15); } g.restore();
    // cejas
    g.strokeStyle = '#2a140c'; g.lineWidth = fr * 0.09; g.lineCap = 'round'; const sad = em === 'crying_dramatic' || em === 'heartbroken', ang = sad ? -0.5 : em === 'jealous_glare' ? 0.55 : em === 'smug_villain' ? (sd < 0 ? 0.5 : -0.35) : em === 'shocked_gasp' ? -0.1 : 0.1; const by = -er * 1.7 - (em === 'shocked_gasp' ? er * 0.5 : 0) - (em === 'smug_villain' && sd > 0 ? er * 0.35 : 0);
    g.beginPath(); g.moveTo(-er * 0.9 * sd, by + Math.sin(ang * sd) * er * 0.6 * -1); g.lineTo(er * 0.9 * sd, by + Math.sin(ang * sd) * er * 0.6); g.stroke(); g.restore(); }
  // mejillas
  if (em === 'passionate' || em === 'smug_villain') { g.fillStyle = 'rgba(255,90,120,0.35)'; for (const sd of [-1, 1]) { g.beginPath(); g.ellipse(sd * fr * 0.8, fr * 0.3, fr * 0.2, fr * 0.12, 0, 0, 7); g.fill(); } }
  // boca
  const my = fr * 0.6, talk = o.speak > 0 ? clamp(Math.abs(Math.sin(tt * 10.3)) * 0.85 + Math.abs(Math.sin(tt * 6.1)) * 0.25) : 0; g.fillStyle = '#5a1018'; g.strokeStyle = '#2a0a0a'; g.lineWidth = fr * 0.06; g.lineCap = 'round';
  if (talk > 0.12) { g.beginPath(); g.ellipse(0, my, fr * (0.2 + 0.1 * talk), fr * (0.08 + 0.3 * talk), 0, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#ff8a9a'; g.beginPath(); g.ellipse(0, my + fr * 0.12 * talk, fr * 0.12, fr * 0.07 * talk, 0, 0, 7); g.fill(); }
  else if (em === 'shocked_gasp') { g.beginPath(); g.ellipse(0, my + fr * 0.1, fr * 0.2, fr * 0.3, 0, 0, 7); g.fill(); g.stroke(); }
  else if (em === 'crying_dramatic') { g.beginPath(); g.ellipse(0, my + fr * 0.12, fr * 0.3, fr * 0.22, 0, 0, 7); g.fill(); g.stroke(); }
  else if (em === 'smug_villain') { g.beginPath(); g.moveTo(-fr * 0.3, my); g.quadraticCurveTo(fr * 0.1, my + fr * 0.35, fr * 0.4, my - fr * 0.15); g.stroke(); }
  else if (em === 'jealous_glare') { g.beginPath(); g.moveTo(-fr * 0.28, my + fr * 0.05); g.quadraticCurveTo(0, my - fr * 0.12, fr * 0.28, my + fr * 0.05); g.stroke(); }
  else if (em === 'heartbroken') { g.beginPath(); g.moveTo(-fr * 0.25, my + fr * 0.1); g.quadraticCurveTo(0, my - fr * 0.15, fr * 0.25, my + fr * 0.1); g.stroke(); }
  else { g.beginPath(); g.moveTo(-fr * 0.32, my - fr * 0.05); g.quadraticCurveTo(0, my + fr * 0.4, fr * 0.32, my - fr * 0.05); g.stroke(); }
  // lágrimas animadas
  if (em === 'crying_dramatic' || em === 'heartbroken' || acc.includes('tears')) for (const sd of (em === 'heartbroken' ? [1] : [-1, 1])) for (let i = 0; i < 3; i++) { const p = ((tt * 0.9 + i / 3 + (sd > 0 ? 0.17 : 0)) % 1), x = sd * ex * 1.05 + Math.sin(p * 5) * fr * 0.03, y = eyeY + er * 1.1 + p * fr * 1.5; g.fillStyle = `rgba(120,200,255,${0.85 * (1 - p * 0.7)})`; g.beginPath(); g.moveTo(x, y - fr * 0.1); g.quadraticCurveTo(x + fr * 0.09, y + fr * 0.04, x, y + fr * 0.1); g.quadraticCurveTo(x - fr * 0.09, y + fr * 0.04, x, y - fr * 0.1); g.fill(); }
  // bigote, gafas
  if (acc.includes('mustache')) { g.fillStyle = '#2a140c'; for (const sd of [-1, 1]) { g.beginPath(); g.moveTo(0, my - fr * 0.22); g.bezierCurveTo(sd * fr * 0.35, my - fr * 0.4, sd * fr * 0.7, my - fr * 0.2, sd * fr * 0.78, my - fr * 0.42); g.bezierCurveTo(sd * fr * 0.55, my - fr * 0.05, sd * fr * 0.2, my - fr * 0.05, 0, my - fr * 0.1); g.fill(); } }
  if (acc.includes('sunglasses')) { g.fillStyle = 'rgba(8,8,12,0.94)'; for (const sd of [-1, 1]) { g.beginPath(); g.roundRect(sd * ex - er * 1.15 * (sd > 0 ? 0 : 1) - (sd > 0 ? 0 : 0) + (sd > 0 ? -er * 1.15 : -er * 1.15), eyeY - er * 0.9, er * 2.3, er * 1.9, er * 0.5); g.fill(); } g.fillRect(-ex + er * 1.0, eyeY - er * 0.2, ex * 2 - er * 2.0, er * 0.22); g.fillStyle = 'rgba(255,255,255,0.25)'; g.fillRect(-ex - er * 0.7, eyeY - er * 0.7, er * 0.4, er * 0.8); }
  g.restore();
  // tiara
  if (acc.includes('tiara')) { const ty = -R * 0.95 + (sp === 'strawberry' ? -R * 0.2 : sp === 'pineapple' ? -R * 0.35 : 0); g.save(); g.translate(0, ty); g.fillStyle = '#ffd24a'; g.strokeStyle = '#a8760a'; g.lineWidth = R * 0.03; g.beginPath(); g.moveTo(-R * 0.4, R * 0.18); g.lineTo(-R * 0.4, -R * 0.02); g.lineTo(-R * 0.2, R * 0.1); g.lineTo(0, -R * 0.18); g.lineTo(R * 0.2, R * 0.1); g.lineTo(R * 0.4, -R * 0.02); g.lineTo(R * 0.4, R * 0.18); g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#e83a6a'; g.beginPath(); g.arc(0, -R * 0.02, R * 0.06, 0, 7); g.fill(); g.fillStyle = '#4ab8ff'; for (const x of [-0.3, 0.3]) { g.beginPath(); g.arc(x * R, R * 0.08, R * 0.04, 0, 7); g.fill(); } g.restore(); }
  // rosa en la mano
  if (rose && o.hold) { g.save(); g.translate(rose[0], rose[1] - R * 0.22); drawKeyProp(g, o.hold, 0, 0, R * 0.75, tt); g.restore(); }
  else if (rose) { g.save(); g.translate(rose[0], rose[1]); g.strokeStyle = '#2f7a38'; g.lineWidth = R * 0.05; g.beginPath(); g.moveTo(0, R * 0.05); g.lineTo(R * 0.12, R * 0.55); g.stroke(); g.fillStyle = '#d4142e'; g.beginPath(); g.arc(0, -R * 0.08, R * 0.16, 0, 7); g.fill(); g.strokeStyle = '#7a0a1a'; g.lineWidth = R * 0.025; g.beginPath(); g.arc(0, -R * 0.08, R * 0.09, 0.5, 4.5); g.stroke(); g.restore(); }
  g.restore(); g.restore();
}

function petals(g: G, w: number, h: number, t: number, u: number) {
  for (let i = 0; i < 26; i++) { const p = ((t * (0.07 + (i % 5) * 0.015) + i * 0.137) % 1), x = ((i * 0.381) % 1) * w + Math.sin(p * 9 + i) * 40 * u, y = p * (h + 60 * u) - 30 * u; g.save(); g.translate(x, y); g.rotate(p * 8 + i); g.fillStyle = i % 3 ? 'rgba(220,30,60,0.85)' : 'rgba(255,120,150,0.85)'; g.beginPath(); g.ellipse(0, 0, 8 * u, 4.5 * u, 0, 0, 7); g.fill(); g.restore(); }
}
function wrap(g: G, text: string, maxW: number, maxL: number) { const ws = text.split(/\s+/); const out: string[] = []; let cur = ''; for (const w of ws) { const n = cur ? cur + ' ' + w : w; if (g.measureText(n).width > maxW && cur) { out.push(cur); cur = w; } else cur = n; } if (cur) out.push(cur); return out.slice(0, maxL); }
function speech(g: G, text: string, hx: number, hy: number, W: number, H: number, u: number, k: number, thought: boolean) {
  if (k <= 0.01) return; const fs = Math.max(26 * u, Math.min(W, H) * 0.052); g.save(); g.font = `900 ${fs}px "Comic Sans MS","Segoe Print",system-ui,sans-serif`; const lines = wrap(g, text, W * 0.5, 3), tw = Math.max(...lines.map((l) => g.measureText(l).width)), bw = tw + fs * 1.5, bh = lines.length * fs * 1.15 + fs * 1.0;
  const bx = clamp(hx + bw * 0.15, bw / 2 + 14 * u, W - bw / 2 - 14 * u), by = clamp(hy - H * 0.16, H * 0.2 + bh / 2, H * 0.55); g.translate(bx, by); g.scale(k, k); g.translate(-bx, -by); g.fillStyle = '#fff'; g.strokeStyle = '#111'; g.lineWidth = 4 * u;
  if (thought) { for (let i = 0; i < 3; i++) { const f = (i + 1) / 4; g.beginPath(); g.arc(bx + (hx - bx) * f, by + bh / 2 + (hy - by - bh / 2) * f, (10 - i * 2.5) * u, 0, 7); g.fill(); g.stroke(); } g.beginPath(); g.ellipse(bx, by, bw / 2, bh / 2, 0, 0, 7); g.fill(); g.stroke(); }
  else { g.beginPath(); g.ellipse(bx, by, bw / 2, bh / 2, 0, 0, 7); g.fill(); g.stroke(); const ax = clamp(hx, bx - bw * 0.28, bx + bw * 0.28); g.beginPath(); g.moveTo(ax - fs * 0.5, by + bh * 0.38); g.lineTo(hx, hy); g.lineTo(ax + fs * 0.3, by + bh * 0.44); g.closePath(); g.fill(); g.stroke(); g.beginPath(); g.ellipse(bx, by, bw / 2 - 2 * u, bh / 2 - 2 * u, 0, 0, 7); g.fill(); }
  g.fillStyle = '#c1121f'; g.textAlign = 'center'; g.textBaseline = 'middle'; lines.forEach((l, i) => g.fillText(l, bx, by - ((lines.length - 1) * fs * 1.15) / 2 + i * fs * 1.15)); g.restore();
}

export interface FruitScene { title: string; sub?: string; text?: string; speechBubble?: string | null; pose?: string; emotion?: string; backdropType?: string; characters?: CharacterDesign[]; mood?: string; part?: number; cameraShot?: CameraShot; cameraMove?: string; keyProp?: KeyProp; enter?: string }
const EMOS: FruitEmotion[] = ['passionate', 'shocked_gasp', 'jealous_glare', 'smug_villain', 'crying_dramatic', 'heartbroken'];
export function drawFrutinovelaScene(g: G, w: number, h: number, t: number, d: number, s: FruitScene, o: MotionOpts) {
  const u = Math.min(w, h) / 1080, portrait = h >= w * 0.95; const bd = isBackdrop(s.backdropType) ? s.backdropType : inferBackdrop(`${s.title} ${s.text ?? ''}`, 'telenovela_drama', o.idx);
  const cam = o.cam ?? cameraFor(s as any, t, d, o.idx, w, h, [0.3, 0.5]); const shot = cam.shot;
  g.save(); camApply(g, w, h, cam);
  drawBackdrop(g, w, h, t, bd, o.idx + 1);
  const roster = (s.characters?.some((c) => c.species) ? s.characters! : [normChar({ species: 'strawberry', characterName: 'Fresia', emotion: 'passionate', accessories: ['tiara', 'rose'] }, 0), normChar({ species: 'banana', characterName: 'Don Plátano', accessories: ['mustache'] }, 1)]).filter((c) => c.species);
  const em = (EMOS as string[]).includes(s.emotion ?? '') ? (s.emotion as FruitEmotion) : undefined; const feet = h * (portrait ? 0.74 : 0.92), CH = portrait ? Math.min(h * 0.4, w * 0.62) : h * 0.6; const speak = s.text && t > 0.35 && t < d - 0.25 ? 1 : 0;
  const a = roster[o.idx % roster.length]; let b = roster[(o.idx + 1) % roster.length]; const two = roster.length > 1 || s.keyProp === 'citrus_character';
  if (s.keyProp === 'citrus_character') b = normChar({ species: /lim[oó]n/i.test(`${s.title} ${s.text}`) ? 'lemon' : 'orange', characterName: 'Villano cítrico', emotion: 'smug_villain', accessories: ['sunglasses', 'mustache'] }, 2);
  const duel = shot === 'confrontation_two_shot'; const ax = duel ? w * 0.34 : two ? w * 0.3 : w * 0.5, bx = duel ? w * 0.66 : w * 0.74, ch2 = duel ? CH * 0.98 : CH * 0.88;
  const hold = s.keyProp && s.keyProp !== 'citrus_character' && shot !== 'prop_detail_insert' ? s.keyProp : undefined;
  const bEm: FruitEmotion = b.emotion ?? (o.idx % 2 ? 'smug_villain' : 'shocked_gasp'); const celebrate = /celebr|boda|fiesta|brind|triunf|bail|victoria/i.test(`${s.title} ${s.text}`);
  const ea = enterDx(t, cam.enter, w), eb = enterDx(t, cam.enter === 'left' ? 'right' : cam.enter === 'right' ? 'left' : 'none', w), ba = enterBob(t, cam.enter, h);
  if (two) drawFruitCharacter(g, bx + eb, feet - CH * 0.02 + ba, ch2, t, b, { speak: 0, mirror: true, emotion: duel ? (b.emotion ?? 'jealous_glare') : bEm, lean: duel ? 0.07 : 0, look: duel ? 1 : 0, idx: o.idx + 1 });
  drawFruitCharacter(g, ax + ea, feet + ba, CH, t, a, { speak, emotion: em ?? a.emotion, lean: duel ? 0.07 : 0, look: duel ? 1 : 0, hold, celebrate, idx: o.idx });
  petals(g, w, h, t, u);
  const vg = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.78); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(30,0,20,0.55)'); g.fillStyle = vg; g.fillRect(0, 0, w, h);
  g.restore();
  if (s.speechBubble) { const [hx, hy] = camMap(cam, w, h, ax + ea, feet - CH * 1.05); speech(g, s.speechBubble, clamp(hx, 0, w), clamp(hy, h * 0.2, h * 0.7), w, h, u, ease((t - 0.45) / 0.35), s.pose === 'intrigued'); }
  // banner de episodio + título
  const bh = 76 * u, by0 = h * 0.045, bw = w * 0.86, bx0 = (w - bw) / 2, k = ease(t / 0.5); g.save(); g.globalAlpha = k; g.translate(0, (1 - k) * -30 * u); g.fillStyle = 'rgba(120,10,40,0.93)'; g.strokeStyle = '#ffd27a'; g.lineWidth = 4 * u; g.beginPath(); g.roundRect(bx0, by0, bw, bh, 14 * u); g.fill(); g.stroke();
  g.fillStyle = '#ffe8b0'; g.font = `900 ${32 * u}px Georgia, "Times New Roman", serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(`🍓 Frutinovela · Capítulo ${s.part ?? 1}`, w / 2, by0 + bh * 0.5); g.restore();
  g.save(); g.globalAlpha = ease((t - 0.2) / 0.5); let fs = 54 * u; g.font = `900 ${fs}px Georgia, "Times New Roman", serif`; const tw = g.measureText(s.title).width; if (tw > w * 0.86) { fs *= (w * 0.86) / tw; g.font = `900 ${fs}px Georgia, serif`; } g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 8 * u; g.strokeStyle = 'rgba(40,0,20,0.9)'; g.strokeText(s.title, w / 2, by0 + bh + fs * 0.9); g.fillStyle = '#fff'; g.fillText(s.title, w / 2, by0 + bh + fs * 0.9); g.restore();
  const dots = Math.min(o.total, 8), dw = 14 * u, gap = 8 * u, x0 = w / 2 - (dots * (dw + gap)) / 2 + gap / 2; for (let i = 0; i < dots; i++) { g.fillStyle = i === o.idx % dots ? '#ffd27a' : 'rgba(255,255,255,0.3)'; g.beginPath(); g.roundRect(x0 + i * (dw + gap), by0 - 14 * u, i === o.idx % dots ? dw * 1.8 : dw, 6 * u, 3 * u); g.fill(); }
}
