// Modo «Fotonovela»: cada escena es una viñeta fotográfica/novela gráfica con borde, grano, luz dirigida, etalonaje, planos de cámara lentos,
// cartela del narrador y bocadillos clásicos. Determinista (solo depende de t), apto para la exportación fotograma a fotograma.
import { enterDx } from './cinema';
import { drawBackdrop, inferBackdrop, isBackdrop } from './backdrops';
import { drawCharacter, drawProp, isPose, isProp, type Pose, type Prop } from './characters';
import { drawSceneArtFramed, isSceneArt } from './sceneArt';
import { pickArt, type MotionScene, type MotionOpts } from './motion';

type G = CanvasRenderingContext2D;
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ease = (x: number) => { x = clamp(x); return x * x * (3 - 2 * x); };
export type Shot = 'medium' | 'closeup' | 'ots' | 'detail';
export type Grade = 'sepia' | 'noir' | 'editorial';
const SHOTS: Shot[] = ['medium', 'closeup', 'ots', 'medium', 'detail', 'closeup'];
export const gradeFor = (mood = '', focus = ''): Grade => (mood === 'horror_suspense' || mood === 'mystery_lore' || focus === 'ficcion' ? 'noir' : mood === 'warm_inspiring' || focus === 'historia' || focus === 'reflexion' ? 'sepia' : 'editorial');

let grainCv: HTMLCanvasElement | null = null;
function grain(): HTMLCanvasElement | null {
  if (grainCv || typeof document === 'undefined') return grainCv; const c = document.createElement('canvas'); c.width = c.height = 192; const g = c.getContext('2d')!; const im = g.createImageData(192, 192); let a = 1234567;
  for (let i = 0; i < im.data.length; i += 4) { a = (a * 1664525 + 1013904223) >>> 0; const v = (a >>> 24); im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; } g.putImageData(im, 0, 0); return (grainCv = c);
}
function wrapLines(g: G, text: string, maxW: number, maxLines = 4): string[] {
  const ws = text.replace(/\s+/g, ' ').trim().split(' '), out: string[] = []; let cur = '';
  for (const w of ws) { const t = cur ? cur + ' ' + w : w; if (g.measureText(t).width > maxW && cur) { out.push(cur); cur = w; } else cur = t; } if (cur) out.push(cur); return out.slice(0, maxLines);
}
function bubbleOval(g: G, text: string, hx: number, hy: number, W: number, H: number, u: number, k: number, thought: boolean) {
  if (k <= 0.01) return; const fs = Math.max(20 * u, Math.min(W, H) * 0.045); g.save(); g.font = `800 ${fs}px "Comic Sans MS", "Segoe Print", system-ui, sans-serif`;
  const lines = wrapLines(g, text, W * 0.46, 3), tw = Math.max(...lines.map((l) => g.measureText(l).width)), bw = tw + fs * 1.6, bh = lines.length * fs * 1.15 + fs * 1.1;
  const bx = clamp(hx + fs * 0.4, bw / 2 + 12 * u, W - bw / 2 - 12 * u), by = clamp(hy - H * 0.2, bh / 2 + 14 * u + H * 0.1, H * 0.5);
  g.translate(bx, by + bh / 2); g.scale(k, k); g.translate(-bx, -(by + bh / 2)); g.fillStyle = '#fff'; g.strokeStyle = '#111'; g.lineWidth = 3 * u;
  if (thought) { for (let i = 0; i < 3; i++) { const f = (i + 1) / 4, cx = bx + (hx - bx) * f * 0.9, cy = by + bh / 2 + (hy - by - bh / 2) * f * 0.8, r = (4 + (2 - i) * -1.5 + 6 - i * 1.5) * u; g.beginPath(); g.arc(cx, cy, Math.max(3 * u, r), 0, 7); g.fill(); g.stroke(); } g.beginPath(); for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; g.arc(bx + Math.cos(a) * bw * 0.4, by + Math.sin(a) * bh * 0.36, bh * 0.28, 0, 7); } g.fill(); g.stroke(); g.beginPath(); g.ellipse(bx, by, bw * 0.46, bh * 0.46, 0, 0, 7); g.fillStyle = '#fff'; g.fill(); }
  else { g.beginPath(); g.ellipse(bx, by, bw / 2, bh / 2, 0, 0, 7); g.fill(); g.stroke(); const ax = clamp(hx, bx - bw * 0.3, bx + bw * 0.3); g.beginPath(); g.moveTo(ax - fs * 0.45, by + bh * 0.4); g.lineTo(hx, hy); g.lineTo(ax + fs * 0.35, by + bh * 0.46); g.closePath(); g.fillStyle = '#fff'; g.fill(); g.stroke(); g.beginPath(); g.ellipse(bx, by, bw / 2 - 1.5 * u, bh / 2 - 1.5 * u, 0, 0, 7); g.fillStyle = '#fff'; g.fill(); }
  g.fillStyle = '#111'; g.textAlign = 'center'; g.textBaseline = 'middle'; lines.forEach((l, i) => g.fillText(l, bx, by - ((lines.length - 1) * fs * 1.15) / 2 + i * fs * 1.15 + fs * 0.04)); g.restore();
}
function cartela(g: G, text: string, x: number, y: number, W: number, u: number, noir: boolean, k: number) {
  if (!text || k <= 0.01) return; const fs = Math.max(18 * u, W * 0.036); g.save(); g.font = `800 ${fs}px Georgia, "Times New Roman", serif`; const lines = wrapLines(g, text.toUpperCase(), W * 0.56, 3), tw = Math.max(...lines.map((l) => g.measureText(l).width)), bw = tw + fs * 1.2, bh = lines.length * fs * 1.2 + fs * 0.8;
  g.globalAlpha = k; g.translate(0, (1 - k) * -10 * u); g.fillStyle = noir ? '#12121a' : '#f6e3a8'; g.strokeStyle = noir ? '#f1ebdc' : '#2a1d0b'; g.lineWidth = 3 * u; g.fillRect(x, y, bw, bh); g.strokeRect(x, y, bw, bh);
  g.fillStyle = noir ? '#f1ebdc' : '#2a1d0b'; g.textAlign = 'left'; g.textBaseline = 'middle'; lines.forEach((l, i) => g.fillText(l, x + fs * 0.6, y + fs * 0.4 + fs * 0.6 + i * fs * 1.2 - fs * 0.0)); g.restore();
}

/** Dibuja la viñeta completa (incluye marco/gutter). Devuelve nada; los subtítulos cinéticos los pinta después el compositor. */
export function drawFotonovelaScene(g: G, w: number, h: number, t: number, d: number, s: MotionScene & { cartela?: string; focus?: string; cameraShot?: import('./cinema').CameraShot }, o: MotionOpts) {
  const u = Math.min(w, h) / 1080, grade = gradeFor(s.mood, s.focus), noir = grade === 'noir';
  g.save(); g.fillStyle = noir ? '#07070b' : '#efe8d6'; g.fillRect(0, 0, w, h);
  const m = Math.round(Math.min(w, h) * 0.04), px = m, py = m * 1.4, pw = w - m * 2, ph = h - py - m * 2.2;
  const bd = isBackdrop(s.backdropType) ? s.backdropType : inferBackdrop(`${s.title} ${s.text ?? ''}`, s.mood, o.idx);
  const pose: Pose = isPose(s.pose) ? s.pose : (['investigating', 'intrigued', 'surprised', 'explaining', 'action'] as Pose[])[o.idx % 5];
  let shot = SHOTS[o.idx % SHOTS.length]; const art = pickArt(`${s.title} ${s.text ?? ''} ${s.kw ?? ''}`, o.idx, s.art, !!s.fiction, bd);
  if (s.cameraShot) shot = ({ wide_establishing: 'medium', dramatic_closeup: 'closeup', confrontation_two_shot: 'ots', prop_detail_insert: 'medium' } as const)[s.cameraShot] ?? shot; else if (pose === 'dialogue') shot = 'ots'; if (shot === 'detail' && !isSceneArt(art)) shot = 'closeup';
  const dz = s.characters?.[0], dz2 = s.characters?.[1] ?? s.characters?.[0], hp = (dz?.heldProp || '').toLowerCase();
  const prop: Prop = isProp(s.prop) && s.prop !== 'none' ? s.prop : /linterna|flash/.test(hp) ? 'flashlight' : 'none';
  const speak = s.text && t > 0.35 && t < d - 0.25 ? 1 : 0, kb = ease(t / Math.max(d, 1));
  // geometría de la escena dentro de la viñeta (coordenadas locales pw×ph)
  const cx = pw * 0.36, feet = ph * 0.9, CH = ph * 0.66, headY = feet - CH * 0.9;
  let fx = pw / 2, fy = ph / 2, z = 1;
  if (shot === 'closeup') { fx = cx + pw * 0.02; fy = headY + CH * 0.12; z = 1.6; } else if (shot === 'ots') { fx = pw * 0.5; fy = ph * 0.52; z = 1.25; } else if (shot === 'detail') { fx = pw / 2; fy = ph * 0.5; z = 1.0; }
  z *= o.cam ? o.cam.mv : 1 + 0.08 * kb; fx += Math.sin(o.idx * 1.7) * pw * 0.03 * kb - (o.cam ? o.cam.dx / z : 0); fy -= ph * 0.015 * kb + (o.cam ? o.cam.dy / z : 0);
  g.save(); g.beginPath(); g.rect(px, py, pw, ph); g.clip(); g.translate(px, py);
  const flt = noir ? 'saturate(0.5) contrast(1.28) brightness(0.9)' : grade === 'sepia' ? 'sepia(0.5) contrast(1.1) saturate(1.2)' : 'contrast(1.12) saturate(1.05)'; try { g.filter = flt; } catch { /* sin soporte */ }
  g.save(); g.translate(pw / 2, ph / 2); g.scale(z, z); g.translate(-fx, -fy);
  drawBackdrop(g, pw, ph, t * 0.6, bd, o.idx + 1);
  const pal = o.pal; let headScr: [number, number] = [cx, headY];
  if (shot === 'ots') {
    g.save(); g.globalAlpha = 1; drawCharacter(g, pw * 0.12, feet + ph * 0.1, ph * 0.95, t, 'dialogue', { pal, speak: 0, prop: 'none', design: dz, variant: o.idx, bubble: null, mirror: false }); g.fillStyle = 'rgba(0,0,0,0.38)'; g.fillRect(0, 0, pw * 0.3, ph * 1.2); g.restore();
    drawCharacter(g, pw * 0.7, feet, ph * 0.64, t, 'dialogue', { pal, speak, prop: 'none', design: dz2, variant: o.idx + 2, bubble: null, mirror: true, alt: true }); headScr = [pw * 0.7, feet - ph * 0.64 * 0.9];
  } else if (shot === 'detail') {
    if (isSceneArt(art)) { const sz = ph * 0.82; g.save(); g.translate(pw / 2 - sz / 2, ph / 2 - sz / 2); g.scale(sz / 200, sz / 200); drawSceneArtFramed(g, art, t, 1); g.restore(); }
  } else {
    if (shot === 'medium' && isSceneArt(art)) { const sz = ph * 0.46; g.save(); g.translate(pw * 0.62, ph * 0.12); g.scale(sz / 200, sz / 200); drawSceneArtFramed(g, art, t, Math.min(1, t / 0.6)); g.restore(); }
    drawCharacter(g, cx + (o.cam ? enterDx(t, o.cam.enter, pw) : 0), feet, CH, t, pose, { pal, speak, prop, propAt: [pw * 0.78, ph * 0.72, ph * 0.14], design: dz, variant: o.idx, bubble: null });
    if (prop !== 'none' && shot !== 'closeup') void drawProp;
  }
  g.restore();
  g.filter = 'none'; // etalonaje terminado: luz dirigida, viñeta y grano
  const lg = g.createLinearGradient(0, 0, pw, ph); lg.addColorStop(0, noir ? 'rgba(255,60,60,0.14)' : 'rgba(255,215,140,0.2)'); lg.addColorStop(0.55, 'rgba(0,0,0,0)'); lg.addColorStop(1, noir ? 'rgba(0,0,0,0.5)' : 'rgba(40,20,0,0.3)'); g.fillStyle = lg; g.fillRect(0, 0, pw, ph);
  const vg = g.createRadialGradient(pw / 2, ph / 2, Math.min(pw, ph) * 0.3, pw / 2, ph / 2, Math.max(pw, ph) * 0.75); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, `rgba(0,0,0,${noir ? 0.72 : 0.5})`); g.fillStyle = vg; g.fillRect(0, 0, pw, ph);
  const gr = grain(); if (gr) { const f = Math.floor(t * 12); g.save(); g.globalAlpha = 0.11; g.globalCompositeOperation = 'overlay'; const ox = (f * 53) % 192, oy = (f * 97) % 192; for (let x = -ox; x < pw; x += 192) for (let y = -oy; y < ph; y += 192) g.drawImage(gr, x, y); g.restore(); }
  // cartela y bocadillo (en coordenadas de viñeta, fuera del movimiento de cámara)
  const scrHead: [number, number] = [pw / 2 + (headScr[0] - fx) * z, ph / 2 + (headScr[1] - fy) * z];
  cartela(g, s.cartela || [s.title, s.sub].filter(Boolean).join(' · '), 14 * u, 14 * u, pw, u, noir, ease((t - 0.1) / 0.4));
  if (s.speechBubble) bubbleOval(g, s.speechBubble, clamp(scrHead[0], 0, pw), clamp(scrHead[1], 0, ph * 0.8), pw, ph, u, ease((t - 0.5) / 0.4), pose === 'intrigued' && shot !== 'ots');
  g.restore();
  // borde de la viñeta
  g.strokeStyle = noir ? '#f1ebdc' : '#1a1410'; g.lineWidth = 5 * u; g.strokeRect(px, py, pw, ph); g.strokeStyle = noir ? 'rgba(241,235,220,0.35)' : 'rgba(26,20,16,0.4)'; g.lineWidth = 1.5 * u; g.strokeRect(px - 8 * u, py - 8 * u, pw + 16 * u, ph + 16 * u);
  // número de viñeta
  g.fillStyle = noir ? 'rgba(241,235,220,0.7)' : 'rgba(26,20,16,0.7)'; g.font = `700 ${22 * u}px Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(`${o.idx + 1} / ${o.total}`, w / 2, h - m * 0.9);
  g.restore();
}
