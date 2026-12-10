// Motor Fruti-Drama 3D (Canvas 2D): frutas antropomórficas con volumen (degradados radiales multiparada, brillos especulares, luz de contorno cálida,
// oclusión ambiental), texturas botánicas, ojos brillantes estilo Pixar, lágrimas, manos articuladas y escena de telenovela con diálogo A↔B.
import { drawBackdrop, inferBackdrop, isBackdrop } from './backdrops';
import { normChar, type CharacterDesign, type FruitEmotion, type FruitSpecies } from './characters';
import type { MotionOpts } from './motion';
import { camApply, camMap, cameraFor, enterBob, enterDx, type CameraShot } from './cinema';
import { drawKeyProp, type KeyProp } from './keyprops';

type G = CanvasRenderingContext2D;
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ease = (x: number) => { x = clamp(x); return x * x * (3 - 2 * x); };
const shade = (hex: string, k: number) => { const n = parseInt(hex.slice(1), 16); const f = (v: number) => Math.round(clamp(k < 0 ? v * (1 + k) : v + (255 - v) * k, 0, 255)); return `rgb(${f((n >> 16) & 255)},${f((n >> 8) & 255)},${f(n & 255)})`; };
interface Sp { c: string; hi: string; lo: string; deep: string; face: [number, number]; fr: number }
const SP: Record<FruitSpecies, Sp> = {
  strawberry: { c: '#e0243a', hi: '#ff7a86', lo: '#a30f26', deep: '#5a0613', face: [0, -0.08], fr: 0.58 }, banana: { c: '#f2cc2b', hi: '#fff3a0', lo: '#c99a12', deep: '#7a5508', face: [0.04, -0.12], fr: 0.42 },
  orange: { c: '#ff8a1e', hi: '#ffc070', lo: '#d0560a', deep: '#7a2a02', face: [0, 0.03], fr: 0.64 }, pineapple: { c: '#f0b02a', hi: '#ffe08a', lo: '#c07a12', deep: '#6a3a06', face: [0, 0.12], fr: 0.5 },
  avocado: { c: '#4f7a2a', hi: '#86b050', lo: '#2f5018', deep: '#16300a', face: [0, 0.2], fr: 0.5 }, lemon: { c: '#f5dc2e', hi: '#fffa9a', lo: '#cfa90e', deep: '#7a6204', face: [0, 0], fr: 0.56 },
  watermelon: { c: '#3f9a45', hi: '#7ccf7a', lo: '#25702c', deep: '#10381a', face: [0, 0.05], fr: 0.6 }, apple: { c: '#d8202a', hi: '#ff7a74', lo: '#9a0f1c', deep: '#4a060e', face: [0, 0.08], fr: 0.6 },
  grape: { c: '#7a3aa8', hi: '#c08ae8', lo: '#4e1a7a', deep: '#241040', face: [0, 0.1], fr: 0.5 },
};
const rad = (g: G, x: number, y: number, r0: number, r1: number, stops: [number, string][], x1 = x, y1 = y) => { const l = g.createRadialGradient(x, y, r0, x1, y1, r1); stops.forEach(([o, c]) => l.addColorStop(o, c)); return l; };
const linG = (g: G, x0: number, y0: number, x1: number, y1: number, stops: [number, string][]) => { const l = g.createLinearGradient(x0, y0, x1, y1); stops.forEach(([o, c]) => l.addColorStop(o, c)); return l; };
/** Hoja con degradado, nervio central y brillo. */
const leaf = (g: G, x: number, y: number, len: number, ang: number, c1: string, c2: string) => {
  g.save(); g.translate(x, y); g.rotate(ang); g.fillStyle = linG(g, 0, 0, len, 0, [[0, c1], [1, c2]]); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(len * 0.35, -len * 0.3, len, 0); g.quadraticCurveTo(len * 0.35, len * 0.3, 0, 0); g.fill();
  g.strokeStyle = 'rgba(0,0,0,0.28)'; g.lineWidth = len * 0.03; g.beginPath(); g.moveTo(0, 0); g.lineTo(len * 0.92, 0); g.stroke(); g.fillStyle = 'rgba(255,255,255,0.2)'; g.beginPath(); g.moveTo(len * 0.08, -len * 0.02); g.quadraticCurveTo(len * 0.4, -len * 0.22, len * 0.85, -len * 0.02); g.quadraticCurveTo(len * 0.4, -len * 0.1, len * 0.08, -len * 0.02); g.fill(); g.restore();
};

/** Silueta de la fruta en píxeles (centro 0,0; alto ≈ 2R). Deja el trazado listo para fill/clip/stroke. */
function bodyPath(g: G, sp: FruitSpecies, R: number) {
  g.save(); g.scale(R, R); g.beginPath();
  switch (sp) {
    case 'strawberry': g.moveTo(0, -0.82); g.bezierCurveTo(0.7, -1.0, 1.0, -0.4, 0.78, 0.15); g.bezierCurveTo(0.6, 0.65, 0.2, 0.95, 0, 1.0); g.bezierCurveTo(-0.2, 0.95, -0.6, 0.65, -0.78, 0.15); g.bezierCurveTo(-1.0, -0.4, -0.7, -1.0, 0, -0.82); break;
    case 'banana': g.moveTo(-0.62, -0.95); g.bezierCurveTo(0.35, -1.12, 1.08, -0.2, 0.62, 0.68); g.bezierCurveTo(0.5, 0.95, 0.2, 1.05, 0, 1.0); g.bezierCurveTo(-0.55, 0.5, -0.7, -0.4, -0.62, -0.95); break;
    case 'orange': g.arc(0, 0, 0.95, 0, 7); break;
    case 'pineapple': g.ellipse(0, 0.12, 0.72, 0.88, 0, 0, 7); break;
    case 'avocado': g.moveTo(0, -1.0); g.bezierCurveTo(0.35, -1.0, 0.45, -0.5, 0.75, -0.05); g.bezierCurveTo(1.05, 0.5, 0.7, 1.0, 0, 1.0); g.bezierCurveTo(-0.7, 1.0, -1.05, 0.5, -0.75, -0.05); g.bezierCurveTo(-0.45, -0.5, -0.35, -1.0, 0, -1.0); break;
    case 'lemon': g.moveTo(0, -1.04); g.bezierCurveTo(0.14, -0.98, 0.32, -0.93, 0.55, -0.7); g.bezierCurveTo(0.95, -0.3, 0.95, 0.3, 0.55, 0.7); g.bezierCurveTo(0.32, 0.93, 0.14, 0.98, 0, 1.04); g.bezierCurveTo(-0.14, 0.98, -0.32, 0.93, -0.55, 0.7); g.bezierCurveTo(-0.95, 0.3, -0.95, -0.3, -0.55, -0.7); g.bezierCurveTo(-0.32, -0.93, -0.14, -0.98, 0, -1.04); break;
    case 'watermelon': g.ellipse(0, 0.05, 0.92, 0.95, 0, 0, 7); break;
    case 'apple': g.moveTo(0, -0.7); g.bezierCurveTo(0.25, -1.0, 1.0, -0.85, 0.95, 0); g.bezierCurveTo(0.9, 0.7, 0.4, 1.0, 0, 0.88); g.bezierCurveTo(-0.4, 1.0, -0.9, 0.7, -0.95, 0); g.bezierCurveTo(-1.0, -0.85, -0.25, -1.0, 0, -0.7); break;
    case 'grape': for (const [x, y, r] of [[0, 0.1, 0.62], [-0.55, -0.25, 0.4], [0.55, -0.25, 0.4], [-0.3, 0.6, 0.38], [0.3, 0.6, 0.38], [0, -0.55, 0.38], [0, 0.95, 0.3]]) { g.moveTo(x + r, y); g.arc(x, y, r, 0, 7); } break;
  }
  g.closePath(); g.restore();
}
const dot = (g: G, x: number, y: number, r: number) => { g.beginPath(); g.ellipse(x, y, r, r * 0.9, 0, 0, 7); g.fill(); };
/** Texturas botánicas (se dibujan recortadas dentro de la silueta). */
function texture(g: G, sp: FruitSpecies, R: number, info: Sp) {
  const fcx = info.face[0] * R, fcy = info.face[1] * R;
  switch (sp) {
    case 'strawberry': for (let r = 0; r < 8; r++) for (let c = -3; c <= 3; c++) { const y = -0.55 + r * 0.2, x = c * 0.27 + (r % 2 ? 0.135 : 0), lim = 0.86 * (1 - Math.max(0, y - 0.1) * 0.8); if (Math.abs(x) > lim - 0.06 || Math.hypot(x * R - fcx, y * R - fcy) < info.fr * R * 1.12) continue; const px = x * R, py = y * R;
      g.fillStyle = 'rgba(70,0,12,0.3)'; g.beginPath(); g.ellipse(px, py, R * 0.052, R * 0.07, 0, 0, 7); g.fill(); g.fillStyle = 'rgba(255,170,170,0.28)'; g.beginPath(); g.ellipse(px - R * 0.012, py - R * 0.02, R * 0.03, R * 0.035, 0, 0, 7); g.fill();
      g.fillStyle = '#f6d874'; g.beginPath(); g.ellipse(px, py + R * 0.005, R * 0.017, R * 0.03, 0, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,0.85)'; dot(g, px - R * 0.006, py - R * 0.008, R * 0.006); } break;
    case 'banana': g.strokeStyle = 'rgba(120,80,0,0.4)'; g.lineWidth = R * 0.028; for (const k of [0.3, 0.62]) { g.beginPath(); g.moveTo(-0.5 * R + k * 0.1 * R, -0.96 * R); g.bezierCurveTo((0.4 + k * 0.1) * R, (-1.0 + k * 0.3) * R, (0.95 - k * 0.12) * R, -0.1 * R, (0.52 - k * 0.1) * R, 0.72 * R); g.stroke(); }
      g.strokeStyle = 'rgba(255,250,200,0.5)'; g.lineWidth = R * 0.05; g.beginPath(); g.moveTo(-0.38 * R, -0.85 * R); g.bezierCurveTo(-0.55 * R, -0.3 * R, -0.5 * R, 0.4 * R, -0.12 * R, 0.85 * R); g.stroke(); g.fillStyle = 'rgba(100,60,10,0.4)'; for (let i = 0; i < 16; i++) dot(g, (((i * 53) % 100) / 100 - 0.4) * R * 1.2, (((i * 37) % 100) / 100 - 0.5) * R * 1.8, R * 0.012); break;
    case 'orange': case 'lemon': g.fillStyle = sp === 'orange' ? 'rgba(150,50,0,0.32)' : 'rgba(130,100,0,0.3)'; for (let i = 0; i < 90; i++) { const a = i * 2.399, rr = Math.sqrt(i / 90) * 0.95 * R; const x = Math.cos(a) * rr, y = Math.sin(a) * rr; if (Math.hypot(x - fcx, y - fcy) < info.fr * R * 1.1) continue; dot(g, x, y, R * 0.013); g.save(); g.fillStyle = 'rgba(255,255,255,0.25)'; dot(g, x - R * 0.006, y - R * 0.007, R * 0.006); g.restore(); } break;
    case 'pineapple': g.save(); for (let r = -1; r < 7; r++) for (let c = -4; c <= 4; c++) { const x = (c * 0.2 + (r % 2 ? 0.1 : 0)) * R, y = (-0.7 + r * 0.19) * R; if (Math.hypot(x - fcx, y - fcy) < info.fr * R * 1.05) continue; g.beginPath(); g.moveTo(x, y - R * 0.115); g.lineTo(x + R * 0.11, y); g.lineTo(x, y + R * 0.115); g.lineTo(x - R * 0.11, y); g.closePath(); g.fillStyle = linG(g, x - R * 0.1, y - R * 0.1, x + R * 0.1, y + R * 0.1, [[0, 'rgba(255,240,150,0.55)'], [1, 'rgba(150,80,0,0.35)']]); g.fill(); g.strokeStyle = 'rgba(110,60,0,0.55)'; g.lineWidth = R * 0.02; g.stroke(); g.fillStyle = 'rgba(90,50,0,0.5)'; dot(g, x, y + R * 0.01, R * 0.016); } g.restore(); break;
    case 'avocado': { g.save(); g.scale(R, R); g.translate(0, 0.03); g.scale(0.86, 0.88); g.beginPath(); g.moveTo(0, -1.0); g.bezierCurveTo(0.35, -1.0, 0.45, -0.5, 0.75, -0.05); g.bezierCurveTo(1.05, 0.5, 0.7, 1.0, 0, 1.0); g.bezierCurveTo(-0.7, 1.0, -1.05, 0.5, -0.75, -0.05); g.bezierCurveTo(-0.45, -0.5, -0.35, -1.0, 0, -1.0); g.closePath(); g.restore();
      g.fillStyle = rad(g, 0, -0.1 * R, 0.1 * R, 0.95 * R, [[0, '#f4f7b0'], [0.55, '#cfe27a'], [1, '#8fb040']]); g.fill(); g.fillStyle = rad(g, -R * 0.12, R * 0.52, R * 0.02, R * 0.3, [[0, '#c88a52'], [0.6, '#8a5a2c'], [1, '#4e2e12']]); g.beginPath(); g.arc(0, R * 0.62, R * 0.27, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,0.45)'; g.beginPath(); g.ellipse(-R * 0.1, R * 0.52, R * 0.07, R * 0.04, -0.6, 0, 7); g.fill(); break; }
    case 'watermelon': g.strokeStyle = 'rgba(15,60,20,0.75)'; g.lineWidth = R * 0.11; for (let k = -4; k <= 4; k++) { g.beginPath(); g.moveTo(k * R * 0.26, -R); g.quadraticCurveTo(k * R * 0.36, 0, k * R * 0.26, R * 1.1); g.stroke(); } break;
    case 'apple': g.fillStyle = 'rgba(255,230,160,0.55)'; for (let i = 0; i < 24; i++) { const x = (((i * 61) % 100) / 100 - 0.5) * 1.6 * R, y = (((i * 29) % 100) / 100 - 0.4) * 1.5 * R; if (Math.hypot(x - fcx, y - fcy) > info.fr * R * 1.1) dot(g, x, y, R * 0.012); } g.fillStyle = 'rgba(60,0,0,0.4)'; g.beginPath(); g.ellipse(0, -0.72 * R, R * 0.18, R * 0.07, 0, 0, 7); g.fill(); break;
    default: break;
  }
  if (sp === 'strawberry' || sp === 'pineapple' || sp === 'watermelon' || sp === 'orange' || sp === 'lemon') { g.fillStyle = rad(g, fcx, fcy, 0, info.fr * R * 1.25, [[0, hexA(info.c, 0.5)], [1, hexA(info.c, 0)]]); g.fillRect(-R * 1.2, -R * 1.2, R * 2.4, R * 2.4); }
}
const hexA = (hex: string, a: number) => { const n = parseInt(hex.slice(1), 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`; };
/** Cuerpo 3D: degradado base, textura, oclusión ambiental, luz de contorno cálida y brillo especular. */
function drawBody(g: G, sp: FruitSpecies, R: number, info: Sp) {
  if (sp === 'grape') { const ps = [[-0.55, -0.25, 0.4], [0.55, -0.25, 0.4], [-0.3, 0.6, 0.38], [0.3, 0.6, 0.38], [0, -0.55, 0.38], [0, 0.95, 0.3], [0, 0.1, 0.62]]; for (const [x, y, r] of ps) { g.fillStyle = rad(g, (x - r * 0.4) * R, (y - r * 0.45) * R, r * R * 0.05, r * R * 1.1, [[0, info.hi], [0.4, info.c], [1, info.deep]], x * R, y * R); g.beginPath(); g.arc(x * R, y * R, r * R, 0, 7); g.fill(); g.strokeStyle = 'rgba(20,5,40,0.55)'; g.lineWidth = R * 0.025; g.stroke(); g.fillStyle = 'rgba(255,255,255,0.55)'; g.beginPath(); g.ellipse((x - r * 0.38) * R, (y - r * 0.45) * R, r * R * 0.2, r * R * 0.12, -0.6, 0, 7); g.fill(); } return; }
  bodyPath(g, sp, R); g.fillStyle = rad(g, -0.38 * R, -0.42 * R, 0.04 * R, 1.25 * R, [[0, info.hi], [0.28, info.c], [0.7, info.lo], [1, info.deep]], -0.05 * R, 0.05 * R); g.fill();
  g.save(); bodyPath(g, sp, R); g.clip(); texture(g, sp, R, info);
  g.fillStyle = linG(g, -0.4 * R, -0.5 * R, 0.85 * R, 0.95 * R, [[0, 'rgba(0,0,0,0)'], [0.5, 'rgba(0,0,0,0.04)'], [1, 'rgba(20,0,10,0.5)']]); g.fillRect(-R * 1.3, -R * 1.3, R * 2.6, R * 2.6);
  g.fillStyle = linG(g, 0, 0.35 * R, 0, 1.05 * R, [[0, 'rgba(0,0,0,0)'], [1, 'rgba(25,0,10,0.38)']]); g.fillRect(-R * 1.3, 0.3 * R, R * 2.6, R * 0.9);
  bodyPath(g, sp, R); g.strokeStyle = linG(g, -R, 0, R, 0, [[0, 'rgba(255,200,130,0)'], [0.45, 'rgba(255,196,120,0)'], [1, 'rgba(255,190,110,0.85)']]); g.lineWidth = R * 0.17; g.stroke();
  g.fillStyle = rad(g, -0.4 * R, -0.46 * R, 0, 0.3 * R, [[0, 'rgba(255,255,255,0.8)'], [0.5, 'rgba(255,255,255,0.28)'], [1, 'rgba(255,255,255,0)']]); g.save(); g.translate(-0.4 * R, -0.46 * R); g.rotate(-0.7); g.scale(1, 0.62); g.translate(0.4 * R, 0.46 * R); g.fillRect(-R * 1.3, -R * 1.3, R * 2.6, R * 2.6); g.restore();
  g.fillStyle = 'rgba(255,255,255,0.55)'; g.beginPath(); g.ellipse(-0.58 * R, -0.18 * R, R * 0.035, R * 0.07, 0.4, 0, 7); g.fill(); g.restore();
  bodyPath(g, sp, R); g.strokeStyle = 'rgba(35,6,12,0.55)'; g.lineWidth = R * 0.024; g.stroke();
}
/** Coronas, hojas y rabillos que sobresalen de la silueta. */
function drawExtras(g: G, sp: FruitSpecies, R: number, t: number) {
  const sway = Math.sin(t * 2) * 0.03;
  switch (sp) {
    case 'strawberry': for (let i = 0; i < 6; i++) leaf(g, 0, -0.78 * R, R * 0.5, -Math.PI / 2 + (i - 2.5) * 0.62 + sway, '#1f6a2e', '#2f8a3c'); for (let i = 0; i < 5; i++) leaf(g, 0, -0.8 * R, R * 0.56, -Math.PI / 2 + (i - 2) * 0.5 + sway * 1.4, '#2f9a3c', '#63cf5a'); g.strokeStyle = '#2a6a20'; g.lineWidth = R * 0.06; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, -0.8 * R); g.lineTo(R * 0.02, -R * 0.98); g.stroke(); break;
    case 'banana': g.fillStyle = linG(g, 0, 0, 0, 1, [[0, '#8a6a2a'], [1, '#4a3410']]); g.beginPath(); g.ellipse(-0.6 * R, -0.99 * R, R * 0.11, R * 0.075, -0.35, 0, 7); g.fill(); g.fillStyle = '#2e2008'; g.beginPath(); g.ellipse(0.02 * R, 1.0 * R, R * 0.07, R * 0.055, 0, 0, 7); g.fill(); break;
    case 'orange': g.fillStyle = '#5a3a14'; g.fillRect(-R * 0.03, -R * 1.0, R * 0.06, R * 0.1); leaf(g, 0, -R * 0.96, R * 0.5, -0.5 + sway, '#2f8a36', '#6acd55'); leaf(g, 0, -R * 0.96, R * 0.36, -2.4 - sway, '#277a30', '#58bb4c'); break;
    case 'pineapple': for (let i = 0; i < 7; i++) leaf(g, 0, -0.72 * R, R * (0.7 + (i % 2) * 0.14), -Math.PI / 2 + (i - 3) * 0.36 + sway, '#1f6a2e', '#3a9a3a'); for (let i = 0; i < 6; i++) leaf(g, 0, -0.74 * R, R * (0.78 + (i % 2) * 0.1), -Math.PI / 2 + (i - 2.5) * 0.3 + sway * 1.5, '#3a9a3a', '#8adc5a'); break;
    case 'lemon': leaf(g, 0, -R * 1.02, R * 0.46, -0.3 + sway, '#2f8a36', '#6acd55'); break;
    case 'watermelon': g.fillStyle = '#6a4a14'; g.fillRect(-R * 0.03, -R * 1.04, R * 0.06, R * 0.1); break;
    case 'apple': g.strokeStyle = '#5a3a14'; g.lineWidth = R * 0.07; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, -0.7 * R); g.quadraticCurveTo(R * 0.05, -R * 1.0, R * 0.12, -R * 1.1); g.stroke(); leaf(g, R * 0.1, -R * 0.95, R * 0.5, -0.6 + sway, '#2f8a36', '#6acd55'); break;
    case 'grape': g.strokeStyle = '#5a3a14'; g.lineWidth = R * 0.07; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, -0.8 * R); g.lineTo(R * 0.05, -R * 1.05); g.stroke(); leaf(g, R * 0.05, -R * 0.95, R * 0.55, -0.5 + sway, '#2f8a36', '#6acd55'); break;
    default: break;
  }
}
/** Camisa de lino blanca a medida (plátano): recortada dentro de la silueta, con cuello, botones y pliegues. */
function drawShirt(g: G, R: number) {
  g.save(); bodyPath(g, 'banana', R); g.clip(); g.beginPath(); g.moveTo(-R * 0.9, R * 0.46); g.lineTo(-R * 0.12, R * 0.4); g.lineTo(0, R * 0.62); g.lineTo(R * 0.12, R * 0.4); g.lineTo(R * 1.2, R * 0.46); g.lineTo(R * 1.2, R * 1.3); g.lineTo(-R * 0.9, R * 1.3); g.closePath();
  g.fillStyle = linG(g, -R * 0.6, R * 0.4, R * 0.9, R * 1.1, [[0, '#fffdf7'], [0.6, '#eee7d6'], [1, '#cfc6b0']]); g.fill(); g.strokeStyle = 'rgba(120,100,70,0.5)'; g.lineWidth = R * 0.02; g.stroke();
  g.strokeStyle = 'rgba(120,100,70,0.1)'; g.lineWidth = R * 0.01; for (let y = 0.5; y < 1.2; y += 0.035) { g.beginPath(); g.moveTo(-R * 0.9, y * R); g.lineTo(R * 1.2, y * R); g.stroke(); }
  g.strokeStyle = 'rgba(120,100,70,0.45)'; g.lineWidth = R * 0.02; g.beginPath(); g.moveTo(0, R * 0.62); g.lineTo(0, R * 1.2); g.stroke(); g.fillStyle = '#e8e0cc'; for (let k = 0; k < 3; k++) { g.beginPath(); g.arc(0.0, R * (0.76 + k * 0.14), R * 0.025, 0, 7); g.fill(); g.stroke(); }
  for (const sd of [-1, 1]) { g.fillStyle = '#fffdf7'; g.beginPath(); g.moveTo(0, R * 0.62); g.lineTo(sd * R * 0.28, R * 0.38); g.lineTo(sd * R * 0.2, R * 0.58); g.closePath(); g.fill(); g.stroke(); }
  g.restore();
}
/** Mano enguantada con volumen. kind: open (palma abierta), point (índice extendido), mitt (relajada). ang = dirección del antebrazo. */
function hand(g: G, x: number, y: number, ang: number, kind: 'open' | 'point' | 'mitt', R: number) {
  g.save(); g.translate(x, y); g.rotate(ang); const pr = R * 0.15; g.lineJoin = 'round';
  const glove = (rx: number, ry: number, px: number, py: number, rot = 0) => { g.save(); g.translate(px, py); g.rotate(rot); g.fillStyle = rad(g, -rx * 0.3, -ry * 0.3, 0, Math.max(rx, ry) * 1.2, [[0, '#ffffff'], [0.6, '#f3e9d6'], [1, '#c9b894']]); g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, 7); g.fill(); g.strokeStyle = 'rgba(70,45,25,0.5)'; g.lineWidth = R * 0.018; g.stroke(); g.restore(); };
  if (kind === 'open') { for (let k = -2; k <= 2; k++) glove(pr * 0.34, pr * 0.78, pr * 1.05 + Math.abs(k) * -pr * 0.12, k * pr * 0.5, k * 0.22); glove(pr * 0.4, pr * 0.62, pr * 0.1, -pr * 1.0, -1.1); }
  else if (kind === 'point') { glove(pr * 1.0, pr * 0.34, pr * 1.55, -pr * 0.1, 0); glove(pr * 0.4, pr * 0.62, pr * 0.1, pr * 0.8, 0.9); for (let k = 0; k < 3; k++) glove(pr * 0.34, pr * 0.34, pr * 0.3 + k * pr * 0.05, pr * 0.1 + k * pr * 0.3, 0); }
  else { glove(pr * 0.6, pr * 0.72, pr * 0.2, 0, 0); glove(pr * 0.3, pr * 0.5, pr * 0.3, -pr * 0.72, -0.5); }
  glove(pr * 0.82, pr * 0.82, 0, 0, 0); g.restore();
}
/** Brazo ahusado con volumen (manga de lino para el plátano) terminado en mano. */
function arm(g: G, R: number, info: Sp, linen: boolean, side: number, tx: number, ty: number, kind: 'open' | 'point' | 'mitt') {
  const sx0 = side * R * 0.78, sy0 = R * 0.12, ex = tx * R, ey = ty * R, mx = (sx0 + ex) / 2 + side * R * 0.12, my = (sy0 + ey) / 2 + R * 0.28; const col = linen ? '#f1ead8' : info.lo, edge = linen ? '#a89c80' : info.deep;
  g.save(); g.lineCap = 'round'; g.strokeStyle = edge; g.lineWidth = R * 0.17; g.beginPath(); g.moveTo(sx0, sy0); g.quadraticCurveTo(mx, my, ex, ey); g.stroke();
  g.strokeStyle = col; g.lineWidth = R * 0.135; g.stroke(); g.strokeStyle = linen ? 'rgba(255,255,255,0.85)' : 'rgba(255,255,255,0.28)'; g.lineWidth = R * 0.045; g.beginPath(); g.moveTo(sx0, sy0 - R * 0.03); g.quadraticCurveTo(mx, my - R * 0.03, ex, ey - R * 0.03); g.stroke();
  const a = Math.atan2(ey - my, ex - mx); if (linen) { const cx = ex - Math.cos(a) * R * 0.12, cy = ey - Math.sin(a) * R * 0.12; g.save(); g.translate(cx, cy); g.rotate(a + Math.PI / 2); g.fillStyle = '#fffdf7'; g.strokeStyle = '#a89c80'; g.lineWidth = R * 0.02; g.beginPath(); g.roundRect(-R * 0.115, -R * 0.045, R * 0.23, R * 0.09, R * 0.03); g.fill(); g.stroke(); g.restore(); }
  g.restore(); hand(g, ex, ey, a, kind, R);
}

export type Gesture = 'plead' | 'recoil' | 'point' | 'turn_away' | 'heart' | 'celebrate';
export const gestureFor = (em: FruitEmotion, idx = 0): Gesture => (em === 'crying_dramatic' ? 'plead' : em === 'shocked_gasp' ? 'recoil' : em === 'jealous_glare' ? 'point' : em === 'smug_villain' ? (idx % 2 ? 'heart' : 'point') : em === 'heartbroken' ? 'turn_away' : idx % 2 ? 'heart' : 'plead');
export interface FruitOpts { speak: number; mirror?: boolean; emotion?: FruitEmotion; delay?: number; lean?: number; look?: number; hold?: KeyProp; celebrate?: boolean; idx?: number; gesture?: Gesture; turn?: number }
/** Dibuja una fruta con cara expresiva, brazos articulados y accesorios. Pies en (cx, feetY), alto total H. */
export function drawFruitCharacter(g: G, cx: number, feetY: number, H: number, t: number, ch: CharacterDesign, o: FruitOpts) {
  const tt = t - (o.delay ?? 0); if (tt < 0) return; const sp = ch.species ?? 'strawberry', info = SP[sp], em = o.emotion ?? ch.emotion ?? 'passionate', acc = ch.accessories ?? [];
  const R = H * 0.3, legH = H * 0.18, bodyY = feetY - legH - R * 0.95, sx = o.mirror ? -1 : 1, linen = sp === 'banana'; const gest: Gesture = o.celebrate ? 'celebrate' : o.gesture ?? gestureFor(em, o.idx ?? 0);
  const turn = o.turn ?? (gest === 'turn_away' ? -1 : 1), lean = (o.lean ?? 0) + (gest === 'recoil' ? -0.1 : gest === 'plead' ? 0.06 : gest === 'point' ? 0.05 : gest === 'turn_away' ? -0.05 : 0);
  const bob = Math.sin(tt * 2.2) * H * 0.008, shake = em === 'shocked_gasp' ? Math.sin(tt * 38) * H * 0.003 : em === 'crying_dramatic' ? Math.sin(tt * 14) * H * 0.002 : 0;
  // sombra de contacto (oclusión ambiental bajo los pies)
  g.save(); g.translate(cx, feetY); g.scale(1, 0.16); g.fillStyle = rad(g, 0, 0, 0, R * 1.25, [[0, 'rgba(0,0,0,0.6)'], [0.6, 'rgba(0,0,0,0.28)'], [1, 'rgba(0,0,0,0)']]); g.beginPath(); g.arc(0, 0, R * 1.25, 0, 7); g.fill(); g.restore();
  g.save(); g.translate(cx + shake, 0); g.scale(sx, 1); if (lean) { g.translate(0, feetY); g.rotate(lean); g.translate(0, -feetY); }
  const step = o.speak ? Math.sin(tt * 6) * 0.02 : 0;
  for (const sd of [-1, 1]) { const lx = sd * R * 0.32, ex = lx + step * sd * H, ey = feetY - R * 0.08; g.lineCap = 'round'; g.strokeStyle = info.deep; g.lineWidth = R * 0.17; g.beginPath(); g.moveTo(lx, bodyY + R * 0.85); g.lineTo(ex, ey); g.stroke(); g.strokeStyle = info.lo; g.lineWidth = R * 0.12; g.stroke(); g.strokeStyle = 'rgba(255,255,255,0.25)'; g.lineWidth = R * 0.035; g.beginPath(); g.moveTo(lx - R * 0.03, bodyY + R * 0.88); g.lineTo(ex - R * 0.03, ey); g.stroke();
    g.fillStyle = rad(g, ex - R * 0.05, feetY - R * 0.1, 0, R * 0.28, [[0, '#5a4038'], [0.5, '#2a1a1a'], [1, '#100808']]); g.beginPath(); g.ellipse(ex + sd * R * 0.06, feetY - R * 0.045, R * 0.22, R * 0.11, 0, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,0.4)'; g.beginPath(); g.ellipse(ex + sd * R * 0.02 - R * 0.05, feetY - R * 0.08, R * 0.08, R * 0.025, 0, 0, 7); g.fill(); }
  g.save(); g.translate(0, bodyY + bob); const squash = 1 + Math.sin(tt * 2.2) * 0.012; g.scale(1 / squash, squash);
  const wob = Math.sin(tt * 3.4) * 0.08, beat = o.speak ? Math.sin(tt * 5.2) * 0.12 : 0, flip = (o.idx ?? 0) % 2 ? 1 : 0;
  const G2: Record<Gesture, { near: [number, number, 'open' | 'point' | 'mitt']; far: [number, number, 'open' | 'point' | 'mitt'] }> = {
    plead: { near: [1.55, 0.02 + wob + beat, 'open'], far: [-0.95, 0.55, 'mitt'] }, recoil: { near: [0.85, -0.3 + wob, 'open'], far: [-1.0, -0.12 - wob, 'open'] }, point: { near: [1.95, -0.22 + beat, 'point'], far: [-0.82, 0.72, 'mitt'] },
    turn_away: { near: [0.38, -0.48 + wob * 0.5, 'open'], far: [-0.75, 0.62, 'mitt'] }, heart: { near: [0.12 + beat * 0.3, 0.38, 'mitt'], far: [-1.1, 0.12 + beat, 'open'] }, celebrate: { near: [1.5, -0.62 + wob, 'open'], far: [-1.5, -0.62 - wob, 'open'] },
  };
  const gs = G2[gest]; void flip;
  arm(g, R, info, linen, -1, gs.far[0], gs.far[1], gs.far[2]); // brazo trasero
  drawBody(g, sp, R, info); drawExtras(g, sp, R, tt); if (linen) drawShirt(g, R);
  if (acc.includes('bowtie')) { g.fillStyle = linG(g, -R * 0.25, 0, R * 0.25, 0, [[0, '#e0243a'], [1, '#8a0a18']]); for (const sd of [-1, 1]) { g.beginPath(); g.moveTo(0, R * 0.62); g.lineTo(sd * R * 0.27, R * 0.48); g.lineTo(sd * R * 0.27, R * 0.76); g.closePath(); g.fill(); g.strokeStyle = 'rgba(40,0,6,0.5)'; g.lineWidth = R * 0.015; g.stroke(); } g.fillStyle = '#7a0a14'; g.beginPath(); g.arc(0, R * 0.62, R * 0.065, 0, 7); g.fill(); }
  face(g, R, info, em, tt, o, acc, turn);
  if (acc.includes('tiara')) { const ty = -R * 0.98 + (sp === 'strawberry' ? -R * 0.22 : sp === 'pineapple' ? -R * 0.4 : 0); g.save(); g.translate(0, ty); g.fillStyle = linG(g, -R * 0.4, 0, R * 0.4, 0, [[0, '#b8860b'], [0.5, '#ffe58a'], [1, '#b8860b']]); g.strokeStyle = '#7a5a0a'; g.lineWidth = R * 0.03; g.beginPath(); g.moveTo(-R * 0.4, R * 0.18); g.lineTo(-R * 0.4, -R * 0.02); g.lineTo(-R * 0.2, R * 0.1); g.lineTo(0, -R * 0.2); g.lineTo(R * 0.2, R * 0.1); g.lineTo(R * 0.4, -R * 0.02); g.lineTo(R * 0.4, R * 0.18); g.closePath(); g.fill(); g.stroke();
    for (const [px, py, pr] of [[-0.4, -0.04, 0.05], [-0.2, 0.06, 0.045], [0, -0.24, 0.06], [0.2, 0.06, 0.045], [0.4, -0.04, 0.05]]) { g.fillStyle = rad(g, (px - 0.015) * R, (py - 0.015) * R, 0, pr * R * 1.2, [[0, '#ffffff'], [0.6, '#f0e6e6'], [1, '#b8a8a8']], px * R, py * R); g.beginPath(); g.arc(px * R, py * R, pr * R, 0, 7); g.fill(); }
    g.fillStyle = '#e83a6a'; g.beginPath(); g.arc(0, R * 0.06, R * 0.045, 0, 7); g.fill(); g.restore(); }
  arm(g, R, info, linen, 1, gs.near[0], gs.near[1], gs.near[2]); // brazo delantero
  const nearA = Math.atan2(gs.near[1] * R - (R * 0.12 + gs.near[1] * R) / 2, 1);
  if (o.hold) { g.save(); g.translate(gs.near[0] * R, gs.near[1] * R - R * 0.2); drawKeyProp(g, o.hold, 0, 0, R * 0.78, tt); g.restore(); } else if (acc.includes('rose')) { g.save(); g.translate(gs.near[0] * R, gs.near[1] * R); g.rotate(nearA * 0); g.strokeStyle = '#2f7a38'; g.lineWidth = R * 0.05; g.beginPath(); g.moveTo(0, R * 0.05); g.lineTo(R * 0.12, R * 0.55); g.stroke(); g.fillStyle = rad(g, -R * 0.04, -R * 0.12, 0, R * 0.2, [[0, '#ff4a5e'], [0.6, '#d4142e'], [1, '#7a0a1a']], 0, -R * 0.08); g.beginPath(); g.arc(0, -R * 0.08, R * 0.17, 0, 7); g.fill(); g.strokeStyle = '#7a0a1a'; g.lineWidth = R * 0.025; g.beginPath(); g.arc(0, -R * 0.08, R * 0.1, 0.5, 4.5); g.stroke(); g.restore(); }
  g.restore(); g.restore();
}
/** Cara: ojos grandes y brillantes, cejas arqueadas, boca abierta/llorosa, lágrimas en hilo, mejillas, bigote, gafas. */
function face(g: G, R: number, info: Sp, em: FruitEmotion, tt: number, o: FruitOpts, acc: string[], turn: number) {
  const fr = info.fr * R, shift = turn * fr * 0.14; g.save(); g.translate(info.face[0] * R + shift, info.face[1] * R);
  const eyeY = -fr * 0.14, ex = fr * 0.44, er = fr * 0.34, blink = tt % 3.8 > 3.7 ? 0.1 : 1, wide = em === 'shocked_gasp' ? 1.22 : 1, fem = acc.includes('tiara') || acc.includes('rose');
  const lidCover = em === 'jealous_glare' ? 0.42 : em === 'smug_villain' ? 0.36 : em === 'heartbroken' ? 0.18 : 0;
  for (const sd of [-1, 1]) {
    const far = sd * turn > 0, cs = far ? 0.84 : 1, rx = er * 0.92 * cs * wide, ry = er * 1.18 * wide * blink, px = sd * ex + (far ? -fr * 0.02 : 0); g.save(); g.translate(px, eyeY);
    g.fillStyle = 'rgba(30,5,10,0.28)'; g.beginPath(); g.ellipse(0, ry * 0.08, rx * 1.12, ry * 1.1, 0, 0, 7); g.fill();
    g.fillStyle = rad(g, -rx * 0.2, -ry * 0.25, 0, rx * 1.3, [[0, '#ffffff'], [0.7, '#f6f1f1'], [1, '#d6c8cc']]); g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, 7); g.fill();
    g.save(); g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, 7); g.clip(); const lk = o.look ?? 0, side = lk ? lk * 0.4 : em === 'jealous_glare' ? 0.34 : em === 'heartbroken' ? -0.2 : Math.sin(tt * 0.8) * 0.1 + turn * 0.12, ir = rx * 0.66, ix = side * rx * 0.55, iy = em === 'crying_dramatic' ? ry * 0.12 : ry * 0.06;
    g.fillStyle = linG(g, 0, -ry, 0, -ry * 0.2, [[0, 'rgba(20,0,10,0.32)'], [1, 'rgba(20,0,10,0)']]); g.fillRect(-rx, -ry, rx * 2, ry);
    g.fillStyle = rad(g, ix, iy, ir * 0.1, ir, [[0, em === 'passionate' ? '#c0587a' : '#b97a3c'], [0.55, em === 'passionate' ? '#7a2a4a' : '#6a3a18'], [1, '#2a1208']]); g.beginPath(); g.arc(ix, iy, ir * (em === 'shocked_gasp' ? 0.82 : 1), 0, 7); g.fill();
    g.fillStyle = '#05030a'; g.beginPath(); g.arc(ix, iy, ir * (em === 'shocked_gasp' ? 0.22 : 0.42), 0, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.97)'; g.beginPath(); g.arc(ix - ir * 0.34, iy - ir * 0.38, ir * 0.27, 0, 7); g.fill(); g.beginPath(); g.arc(ix + ir * 0.3, iy + ir * 0.34, ir * 0.13, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,0.45)'; g.beginPath(); g.arc(ix + ir * 0.05, iy + ir * 0.6, ir * 0.09, 0, 7); g.fill();
    if (em === 'crying_dramatic' || em === 'heartbroken') { g.fillStyle = 'rgba(140,210,255,0.5)'; g.beginPath(); g.ellipse(0, ry * 0.92, rx * 1.1, ry * 0.2, 0, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,0.7)'; g.beginPath(); g.ellipse(-rx * 0.2, ry * 0.8, rx * 0.35, ry * 0.05, 0, 0, 7); g.fill(); }
    if (lidCover) { g.fillStyle = shade(info.c, -0.18); g.beginPath(); g.moveTo(-rx * 1.3, -ry * 1.3); g.lineTo(rx * 1.3, -ry * 1.3); g.lineTo(rx * 1.3, -ry * (1 - lidCover * 2) + sd * ry * 0.12 * (em === 'smug_villain' ? 1 : -1)); g.lineTo(-rx * 1.3, -ry * (1 - lidCover * 2) - sd * ry * 0.12 * (em === 'smug_villain' ? 1 : -1)); g.closePath(); g.fill(); g.strokeStyle = 'rgba(30,5,10,0.7)'; g.lineWidth = fr * 0.045; g.stroke(); }
    g.restore();
    g.strokeStyle = '#1e0c0e'; g.lineWidth = fr * 0.06; g.lineCap = 'round'; g.beginPath(); g.ellipse(0, 0, rx, ry, 0, Math.PI * 1.05, Math.PI * 1.95); g.stroke(); if (fem) { g.lineWidth = fr * 0.035; for (let k = 0; k < 3; k++) { const a = -Math.PI * (0.18 + k * 0.1) * (sd > 0 ? 1 : -1) - (sd > 0 ? 0 : Math.PI * 0) ; void a; g.beginPath(); g.moveTo(sd * rx * (0.8 + k * 0.05), -ry * (0.55 - k * 0.12)); g.lineTo(sd * rx * (1.18 + k * 0.06), -ry * (0.8 - k * 0.1)); g.stroke(); } }
    g.restore();
    // ceja arqueada y expresiva
    const sad = em === 'crying_dramatic' || em === 'heartbroken', ang = sad ? -0.55 : em === 'jealous_glare' ? 0.6 : em === 'smug_villain' ? (sd < 0 ? 0.55 : -0.3) : em === 'shocked_gasp' ? -0.15 : -0.08; const bx = px, by = eyeY - ry * 1.38 - (em === 'shocked_gasp' ? er * 0.55 : 0) - (em === 'smug_villain' && sd > 0 ? er * 0.4 : 0), bw = rx * 1.05;
    const inner = -sd * bw, outer = sd * bw, iy2 = by + Math.sin(ang) * er * 0.75 * -1, oy2 = by + Math.sin(ang) * er * 0.75; g.strokeStyle = '#2a140c'; g.lineWidth = fr * 0.1; g.lineCap = 'round'; g.beginPath(); g.moveTo(bx + inner, iy2); g.quadraticCurveTo(bx, Math.min(iy2, oy2) - er * (sad ? 0.1 : 0.42), bx + outer, oy2); g.stroke(); g.strokeStyle = 'rgba(255,255,255,0.18)'; g.lineWidth = fr * 0.025; g.beginPath(); g.moveTo(bx + inner, iy2 - fr * 0.03); g.quadraticCurveTo(bx, Math.min(iy2, oy2) - er * (sad ? 0.14 : 0.46), bx + outer, oy2 - fr * 0.03); g.stroke();
  }
  if (em === 'passionate' || em === 'smug_villain' || em === 'crying_dramatic') { g.fillStyle = rad(g, 0, 0, 0, fr * 0.26, [[0, 'rgba(255,80,110,0.45)'], [1, 'rgba(255,80,110,0)']]); for (const sd of [-1, 1]) { g.save(); g.translate(sd * fr * 0.86, fr * 0.34); g.scale(1, 0.62); g.beginPath(); g.arc(0, 0, fr * 0.26, 0, 7); g.fill(); g.restore(); } }
  // boca
  const my = fr * 0.62, talk = o.speak > 0 ? clamp(Math.abs(Math.sin(tt * 10.3)) * 0.85 + Math.abs(Math.sin(tt * 6.1)) * 0.25) : 0;
  const mouth = (mw: number, c: number, open: number, teeth = false) => { const cy0 = -c * mw * 0.5; g.save(); g.translate(0, my); g.beginPath(); g.moveTo(-mw, cy0); g.quadraticCurveTo(0, cy0 + c * mw * 1.0, mw, cy0); const bc = cy0 + c * mw * 1.0 + open * mw * 1.7 + (c > 0 ? c * mw * 0.4 : 0); g.quadraticCurveTo(0, bc, -mw, cy0); g.closePath();
    if (open > 0.05) { g.fillStyle = linG(g, 0, cy0, 0, bc, [[0, '#3a0610'], [1, '#7a1424']]); g.fill(); g.save(); g.clip(); if (teeth) { g.fillStyle = '#fffaf2'; g.fillRect(-mw, cy0 - mw * 0.1, mw * 2, mw * 0.4 + open * mw * 0.1); } g.fillStyle = '#ff7a8a'; g.beginPath(); g.ellipse(0, bc - open * mw * 0.2, mw * 0.55, mw * 0.3 * Math.max(0.3, open), 0, 0, 7); g.fill(); g.restore(); } g.strokeStyle = '#3a0a10'; g.lineWidth = fr * 0.06; g.lineCap = 'round'; g.lineJoin = 'round'; g.stroke(); g.restore(); };
  if (talk > 0.12) mouth(fr * (0.22 + 0.08 * talk), em === 'crying_dramatic' || em === 'heartbroken' ? -0.5 : 0.35, 0.25 + talk * 0.9, em === 'passionate' || em === 'smug_villain');
  else if (em === 'shocked_gasp') mouth(fr * 0.2, -0.1, 1.0); else if (em === 'crying_dramatic') mouth(fr * 0.34, -0.7 + Math.sin(tt * 14) * 0.08, 0.8); else if (em === 'heartbroken') mouth(fr * 0.26, -0.6 + Math.sin(tt * 12) * 0.08, 0.35);
  else if (em === 'smug_villain') { g.save(); g.translate(0, my); g.strokeStyle = '#3a0a10'; g.lineWidth = fr * 0.07; g.lineCap = 'round'; g.beginPath(); g.moveTo(-fr * 0.3, fr * 0.02); g.quadraticCurveTo(fr * 0.08, fr * 0.34, fr * 0.42, -fr * 0.14); g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(fr * 0.12, fr * 0.2); g.lineTo(fr * 0.19, fr * 0.2); g.lineTo(fr * 0.155, fr * 0.31); g.closePath(); g.fill(); g.restore(); }
  else if (em === 'jealous_glare') mouth(fr * 0.28, -0.35, 0.05); else mouth(fr * 0.34, 0.6, 0.55, true);
  // lágrimas en hilo
  if (em === 'crying_dramatic' || em === 'heartbroken' || acc.includes('tears')) for (const sd of (em === 'heartbroken' ? [1] : [-1, 1])) {
    const x0 = sd * ex * 1.02 + (sd * turn > 0 ? -fr * 0.02 : 0), y0 = eyeY + er * 1.05, L = fr * 1.55; g.save(); g.lineCap = 'round';
    g.strokeStyle = 'rgba(150,210,255,0.28)'; g.lineWidth = fr * 0.11; g.beginPath(); g.moveTo(x0, y0); g.bezierCurveTo(x0 + sd * fr * 0.1, y0 + L * 0.35, x0 + sd * fr * 0.02, y0 + L * 0.7, x0 - sd * fr * 0.05, y0 + L); g.stroke();
    g.strokeStyle = 'rgba(235,248,255,0.55)'; g.lineWidth = fr * 0.03; g.stroke();
    for (let i = 0; i < 3; i++) { const p = ((tt * 0.8 + i / 3 + (sd > 0 ? 0.17 : 0)) % 1), x = x0 + sd * fr * 0.07 * Math.sin(p * 3) - sd * fr * 0.05 * p, y = y0 + p * L; g.globalAlpha = 0.95 * (1 - p * 0.55); g.fillStyle = rad(g, x - fr * 0.03, y - fr * 0.03, 0, fr * 0.13, [[0, '#ffffff'], [0.4, '#a8dcff'], [1, '#5aa8e8']], x, y); g.beginPath(); g.moveTo(x, y - fr * 0.14); g.quadraticCurveTo(x + fr * 0.1, y + fr * 0.02, x, y + fr * 0.1); g.quadraticCurveTo(x - fr * 0.1, y + fr * 0.02, x, y - fr * 0.14); g.fill(); g.fillStyle = 'rgba(255,255,255,0.9)'; g.beginPath(); g.arc(x - fr * 0.03, y - fr * 0.02, fr * 0.025, 0, 7); g.fill(); }
    g.restore();
  }
  if (acc.includes('mustache')) { for (const sd of [-1, 1]) { g.fillStyle = linG(g, 0, my - fr * 0.4, 0, my, [[0, '#4a2a18'], [1, '#1a0c06']]); g.beginPath(); g.moveTo(0, my - fr * 0.22); g.bezierCurveTo(sd * fr * 0.35, my - fr * 0.42, sd * fr * 0.72, my - fr * 0.22, sd * fr * 0.82, my - fr * 0.46); g.bezierCurveTo(sd * fr * 0.56, my - fr * 0.04, sd * fr * 0.2, my - fr * 0.04, 0, my - fr * 0.1); g.fill(); g.strokeStyle = 'rgba(255,255,255,0.22)'; g.lineWidth = fr * 0.02; g.beginPath(); g.moveTo(sd * fr * 0.08, my - fr * 0.2); g.bezierCurveTo(sd * fr * 0.3, my - fr * 0.34, sd * fr * 0.55, my - fr * 0.2, sd * fr * 0.7, my - fr * 0.36); g.stroke(); } }
  if (acc.includes('sunglasses')) { g.fillStyle = 'rgba(8,8,12,0.94)'; for (const sd of [-1, 1]) { g.beginPath(); g.roundRect(sd * ex - er * 1.15, eyeY - er * 0.9, er * 2.3, er * 1.9, er * 0.5); g.fill(); } g.fillRect(-ex + er * 1.0, eyeY - er * 0.2, ex * 2 - er * 2.0, er * 0.22); g.fillStyle = 'rgba(255,255,255,0.28)'; g.fillRect(-ex - er * 0.7, eyeY - er * 0.7, er * 0.4, er * 0.8); }
  g.restore();
}

function petals(g: G, w: number, h: number, t: number, u: number) {
  for (let i = 0; i < 34; i++) { const near = i % 6 === 0, p = ((t * (0.06 + (i % 5) * 0.014) * (near ? 1.5 : 1) + i * 0.137) % 1), x = ((i * 0.381) % 1) * w + Math.sin(p * 9 + i) * 44 * u, y = p * (h + 80 * u) - 40 * u, sz = (near ? 18 : 8) * u; g.save(); g.translate(x, y); g.rotate(p * 8 + i); g.scale(1, 0.45 + 0.55 * Math.abs(Math.cos(p * 7 + i))); g.globalAlpha = near ? 0.6 : 0.92; g.fillStyle = rad(g, -sz * 0.3, -sz * 0.2, 0, sz * 1.3, [[0, i % 3 ? '#ff5a72' : '#ff9ab0'], [0.7, i % 3 ? '#c4142e' : '#e8506e'], [1, '#7a0a1a']]); g.beginPath(); g.moveTo(-sz, 0); g.quadraticCurveTo(-sz * 0.2, -sz * 0.7, sz, 0); g.quadraticCurveTo(-sz * 0.2, sz * 0.7, -sz, 0); g.fill(); g.restore(); }
}
function wrap(g: G, text: string, maxW: number, maxL: number) { const ws = text.split(/\s+/); const out: string[] = []; let cur = ''; for (const w of ws) { const n = cur ? cur + ' ' + w : w; if (g.measureText(n).width > maxW && cur) { out.push(cur); cur = w; } else cur = n; } if (cur) out.push(cur); return out.slice(0, maxL); }
/** Bocadillo cómic blanco con cola apuntando a la cabeza del que habla; se coloca hacia el centro para no salirse del cuadro. */
function speech(g: G, text: string, hx: number, hy: number, W: number, H: number, u: number, k: number, thought: boolean, lift = 0.15) {
  if (k <= 0.01 || !text) return; const fs = Math.max(26 * u, Math.min(W, H) * 0.05); g.save(); g.font = `900 ${fs}px "Comic Sans MS","Segoe Print",system-ui,sans-serif`; const lines = wrap(g, text, W * 0.44, 3), tw = Math.max(...lines.map((l) => g.measureText(l).width)), bw = tw + fs * 1.5, bh = lines.length * fs * 1.15 + fs * 1.0;
  const bx = clamp(hx + (W / 2 - hx) * 0.3, bw / 2 + 14 * u, W - bw / 2 - 14 * u), by = clamp(hy - H * lift, H * 0.22 + bh / 2, H * 0.5); g.globalAlpha = Math.min(1, k * 1.4); g.translate(bx, by); g.scale(0.7 + 0.3 * Math.min(1, k), 0.7 + 0.3 * Math.min(1, k)); g.translate(-bx, -by); g.fillStyle = '#fff'; g.strokeStyle = '#111'; g.lineWidth = 4 * u; g.shadowColor = 'rgba(0,0,0,0.35)'; g.shadowBlur = 10 * u; g.shadowOffsetY = 4 * u;
  if (thought) { for (let i = 0; i < 3; i++) { const f = (i + 1) / 4; g.beginPath(); g.arc(bx + (hx - bx) * f, by + bh / 2 + (hy - by - bh / 2) * f, (10 - i * 2.5) * u, 0, 7); g.fill(); g.stroke(); } g.beginPath(); g.ellipse(bx, by, bw / 2, bh / 2, 0, 0, 7); g.fill(); g.stroke(); }
  else { g.beginPath(); g.ellipse(bx, by, bw / 2, bh / 2, 0, 0, 7); g.fill(); g.stroke(); g.shadowColor = 'transparent'; const ax = clamp(hx, bx - bw * 0.3, bx + bw * 0.3); g.beginPath(); g.moveTo(ax - fs * 0.5, by + bh * 0.36); g.lineTo(hx, hy); g.lineTo(ax + fs * 0.35, by + bh * 0.42); g.closePath(); g.fill(); g.stroke(); g.beginPath(); g.ellipse(bx, by, bw / 2 - 2 * u, bh / 2 - 2 * u, 0, 0, 7); g.fill(); }
  g.shadowColor = 'transparent'; g.fillStyle = '#b3101f'; g.textAlign = 'center'; g.textBaseline = 'middle'; lines.forEach((l, i) => g.fillText(l, bx, by - ((lines.length - 1) * fs * 1.15) / 2 + i * fs * 1.15)); g.restore();
}

export interface FruitScene { title: string; sub?: string; text?: string; speechBubble?: string | null; dialogue?: { a: string; b: string }; pose?: string; emotion?: string; backdropType?: string; characters?: CharacterDesign[]; mood?: string; part?: number; cameraShot?: CameraShot; cameraMove?: string; keyProp?: KeyProp; enter?: string }
const EMOS: FruitEmotion[] = ['passionate', 'shocked_gasp', 'jealous_glare', 'smug_villain', 'crying_dramatic', 'heartbroken'];
/** Reacción complementaria del interlocutor. */
const REACT: Record<FruitEmotion, FruitEmotion> = { crying_dramatic: 'smug_villain', shocked_gasp: 'jealous_glare', jealous_glare: 'shocked_gasp', smug_villain: 'crying_dramatic', heartbroken: 'shocked_gasp', passionate: 'heartbroken' };
export function drawFrutinovelaScene(g: G, w: number, h: number, t: number, d: number, s: FruitScene, o: MotionOpts) {
  const u = Math.min(w, h) / 1080, portrait = h >= w * 0.95; const bd = isBackdrop(s.backdropType) ? s.backdropType : inferBackdrop(`${s.title} ${s.text ?? ''}`, 'telenovela_drama', o.idx);
  const cam = o.cam ?? cameraFor(s as any, t, d, o.idx, w, h, [0.5, 0.5]); const shot = cam.shot;
  const base = s.characters?.filter((c) => c.species) ?? []; const roster = base.length >= 2 ? base : [...base, normChar({ species: base.length ? 'banana' : 'strawberry', characterName: base.length ? 'Don Plátano' : 'Fresia', accessories: base.length ? ['mustache'] : ['tiara', 'rose'] }, base.length), ...(base.length ? [] : [normChar({ species: 'banana', characterName: 'Don Plátano', accessories: ['mustache'] }, 1)])];
  const em = (EMOS as string[]).includes(s.emotion ?? '') ? (s.emotion as FruitEmotion) : undefined; let a = roster[o.idx % roster.length], b = roster[(o.idx + 1) % roster.length];
  if (s.keyProp === 'citrus_character') b = normChar({ species: /lim[oó]n/i.test(`${s.title} ${s.text}`) ? 'lemon' : 'orange', characterName: 'Villano cítrico', emotion: 'smug_villain', accessories: ['sunglasses', 'mustache'] }, 2);
  // diálogo A ↔ B: A habla en la primera mitad de la escena y B contesta en la segunda
  const dl = s.dialogue && (s.dialogue.a || s.dialogue.b) ? s.dialogue : s.speechBubble ? { a: s.speechBubble, b: '' } : { a: '', b: '' }; const half = dl.b ? d * 0.5 : d; const aOn = !!dl.a && t > 0.3 && t < half + 0.12, bOn = !!dl.b && t > half + 0.02 && t < d - 0.05; const narr = !dl.a && !dl.b && !!s.text && t > 0.35 && t < d - 0.25;
  const emA = em ?? a.emotion ?? 'passionate', emB: FruitEmotion = b.emotion ?? REACT[emA]; const celebrate = /celebr|boda|fiesta|brind|triunf|bail|victoria/i.test(`${s.title} ${s.text}`);
  const hold = s.keyProp && s.keyProp !== 'citrus_character' && shot !== 'prop_detail_insert' ? s.keyProp : undefined;
  const CH = portrait ? Math.min(h * 0.46, w * 0.7) : h * 0.62, feet = h * (portrait ? 0.79 : 0.93), ax = w * 0.3, bx = w * 0.7;
  const ea = enterDx(t, cam.enter, w), eb = enterDx(t, cam.enter === 'left' ? 'right' : cam.enter === 'right' ? 'left' : 'none', w), ba = enterBob(t, cam.enter, h);
  g.save(); camApply(g, w, h, cam); drawBackdrop(g, w, h, t, bd, o.idx + 1);
  const spot = (x: number, k: number) => { if (k <= 0.01) return; g.save(); g.globalAlpha = 0.5 * k; g.fillStyle = rad(g, x, feet - CH * 0.45, 0, CH * 0.9, [[0, 'rgba(255,214,140,0.55)'], [1, 'rgba(255,214,140,0)']]); g.fillRect(0, 0, w, h); g.restore(); };
  spot(ax + ea, aOn || narr ? 1 : 0.35); spot(bx + eb, bOn ? 1 : 0.35);
  drawFruitCharacter(g, bx + eb, feet + ba, CH * (bOn ? 1.03 : 0.98), t, b, { speak: bOn ? 1 : 0, mirror: true, emotion: emB, idx: o.idx + 1, turn: 1, look: 1 });
  drawFruitCharacter(g, ax + ea, feet + ba, CH * (aOn || narr ? 1.03 : 0.98), t, a, { speak: aOn || narr ? 1 : 0, emotion: emA, hold, celebrate, idx: o.idx, turn: 1, look: 1 });
  petals(g, w, h, t, u);
  const vg = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.28, w / 2, h / 2, Math.max(w, h) * 0.78); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(30,0,20,0.62)'); g.fillStyle = vg; g.fillRect(0, 0, w, h);
  g.restore();
  const [ha, hya] = camMap(cam, w, h, ax + ea, feet - CH * 1.0), [hb, hyb] = camMap(cam, w, h, bx + eb, feet - CH * 1.0);
  if (dl.a) speech(g, dl.a, clamp(ha, 0, w), clamp(hya, h * 0.2, h * 0.72), w, h, u, ease((t - 0.3) / 0.28) * (1 - ease((t - half - 0.05) / 0.3)), s.pose === 'intrigued' && !dl.b);
  if (dl.b) speech(g, dl.b, clamp(hb, 0, w), clamp(hyb, h * 0.2, h * 0.72), w, h, u, ease((t - half) / 0.28), false, 0.12);
  // banner de episodio + título
  const bh = 76 * u, by0 = h * 0.045, bw = w * 0.86, bx0 = (w - bw) / 2, k = ease(t / 0.5); g.save(); g.globalAlpha = k; g.translate(0, (1 - k) * -30 * u); g.fillStyle = linG(g, 0, by0, 0, by0 + bh, [[0, '#a01438'], [1, '#6a0a28']]); g.strokeStyle = '#ffd27a'; g.lineWidth = 4 * u; g.beginPath(); g.roundRect(bx0, by0, bw, bh, 14 * u); g.fill(); g.stroke(); g.strokeStyle = 'rgba(255,210,122,0.4)'; g.lineWidth = 1.5 * u; g.beginPath(); g.roundRect(bx0 + 7 * u, by0 + 7 * u, bw - 14 * u, bh - 14 * u, 9 * u); g.stroke();
  g.fillStyle = '#ffe8b0'; g.font = `900 ${32 * u}px Georgia, "Times New Roman", serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(`🍓 Frutinovela · Capítulo ${s.part ?? 1}`, w / 2, by0 + bh * 0.5); g.restore();
  g.save(); g.globalAlpha = ease((t - 0.2) / 0.5); let fs = 54 * u; g.font = `900 ${fs}px Georgia, "Times New Roman", serif`; const tw = g.measureText(s.title).width; if (tw > w * 0.86) { fs *= (w * 0.86) / tw; g.font = `900 ${fs}px Georgia, serif`; } g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 8 * u; g.strokeStyle = 'rgba(40,0,20,0.9)'; g.strokeText(s.title, w / 2, by0 + bh + fs * 0.9); g.fillStyle = '#fff'; g.fillText(s.title, w / 2, by0 + bh + fs * 0.9); g.restore();
  const dots = Math.min(o.total, 8), dw = 14 * u, gap = 8 * u, x0 = w / 2 - (dots * (dw + gap)) / 2 + gap / 2; for (let i = 0; i < dots; i++) { g.fillStyle = i === o.idx % dots ? '#ffd27a' : 'rgba(255,255,255,0.3)'; g.beginPath(); g.roundRect(x0 + i * (dw + gap), by0 - 14 * u, i === o.idx % dots ? dw * 1.8 : dw, 6 * u, 3 * u); g.fill(); }
}
