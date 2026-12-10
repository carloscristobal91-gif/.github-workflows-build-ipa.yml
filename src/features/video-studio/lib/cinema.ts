// Dirección de cine para TODOS los modos: ritmo (6–8 escenas cortas), planos variados, movimientos de cámara, entradas, objetos clave y plan de efectos de sonido.
import { explainerFor } from './explainer';
import { stickerTimes } from '../renderers/explainerMotionRenderer';
import type { MScene } from './project';
import { BACKDROPS, inferBackdrop, isBackdrop, type BackdropType } from './backdrops';
import { drawKeyProp, isKeyProp, type KeyProp } from './keyprops';

export type CameraShot = 'wide_establishing' | 'dramatic_closeup' | 'confrontation_two_shot' | 'prop_detail_insert';
export type CameraMove = 'push_in' | 'pan' | 'impact_shake';
export type Sfx = 'thunder' | 'lock' | 'sting' | 'none';
export const CAMERA_SHOTS: CameraShot[] = ['wide_establishing', 'dramatic_closeup', 'confrontation_two_shot', 'prop_detail_insert'];
export const isShot = (x: unknown): x is CameraShot => CAMERA_SHOTS.includes(x as CameraShot);
const isMove = (x: unknown): x is CameraMove => x === 'push_in' || x === 'pan' || x === 'impact_shake';
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ease = (x: number) => { x = clamp(x); return x * x * (3 - 2 * x); };
const FRUIT_BD: BackdropType[] = ['hacienda_candlelit_hall', 'rainy_balcony_drama', 'hacienda_courtyard', 'orchard_sunset', 'luxury_kitchen_mansion'];
const RX = {
  env: /sobre|carta\b|lacre|cera negra/i, lock: /cerrojo|cerradura|candado|pestillo|cerr[oó] (la puerta|con llave)|con llave|echar la llave/i, light: /linterna/i,
  money: /malet[ií]n|maleta|billetes|fortuna|herencia|millon|dinero en efectivo/i, phone: /m[oó]vil|tel[eé]fono|mensaje|pantalla|llamada|notificaci/i, coffee: /\bcaf[eé]\b|taza/i, citrus: /naranja|lim[oó]n|c[ií]trico|mandarina/i,
  impact: /trueno|rayo|rel[aá]mpago|golpe|portazo|grit|explot|de repente|de pronto|traici|cerr[oó]|cerrojo|estall|¡[^!]{2,}!/i, thunder: /trueno|tormenta|rayo|rel[aá]mpago|lluvia/i, twist: /secreto|traici|giro|revel|descubr|heredero|mentira|enga[ñn]/i,
  duel: /discut|enfrent|frente a|cara a cara|confes|pelea|acus|exig|reclam|gritó|le dijo|me dijo|responde/i,
};
/** Objeto clave de la escena a partir de su texto (o el que indique el orquestador). */
export function detectKeyProp(text: string): KeyProp | undefined {
  return RX.env.test(text) ? 'sealed_envelope' : RX.lock.test(text) ? 'door_lock' : RX.light.test(text) ? 'flashlight' : RX.money.test(text) ? 'money_case' : RX.citrus.test(text) ? 'citrus_character' : RX.phone.test(text) ? 'phone_screen' : RX.coffee.test(text) ? 'espresso_cup' : undefined;
}
const words = (t: string) => t.trim().split(/\s+/).filter(Boolean);
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const rid = () => Math.random().toString(36).slice(2);

function splitScene(x: MScene, bubble?: (t: string, i: number) => string | null): MScene[] {
  const ws = words(x.text); if (ws.length < 8) return [x];
  const mid = ws.length / 2; let best = -1, bd = 1e9;
  ws.forEach((w, i) => { if (i < 3 || i > ws.length - 4) return; const e = /[.!?…]+["»”)]*$/.test(w) ? 0 : /[,;:—–]$/.test(w) ? 2 : 99; const sc = Math.abs(i + 1 - mid) + e; if (sc < bd && e < 99) { bd = sc; best = i + 1; } });
  if (best < 0) best = Math.round(mid);
  const a = ws.slice(0, best).join(' '), b = ws.slice(best).join(' ');
  const ttl = cap(words(b.replace(/^[¿¡"«\s]+/, '')).slice(0, 4).join(' ').replace(/[.,;:!?…]+$/, ''));
  return [{ ...x, text: a, cameraShot: undefined, cameraMove: undefined, keyProp: x.keyProp, sfx: undefined, graphicData: undefined, dialogue: undefined }, { ...x, id: rid(), text: b, title: ttl || x.title, sub: x.sub, speechBubble: bubble ? bubble(b, 1) : null, art: x.art, cartela: undefined, cameraShot: undefined, cameraMove: undefined, keyProp: undefined, sfx: undefined, emotion: undefined, graphicData: undefined, dialogue: undefined }];
}

export interface PlanOpts { mood: string; focus: string; bubble?: (t: string, i: number) => string | null; emotions?: string[] }
/** Ritmo y dirección de cámara: 6–8 escenas, sin fondo repetido en escenas contiguas, plano/movimiento/objeto/SFX por escena. */
export function planCinema(input: MScene[], o: PlanOpts): MScene[] {
  const fruit = o.mood === 'telenovela_drama' || o.focus === 'frutinovela';
  let sc = input.map((x) => ({ ...x })); const longest = () => { let k = -1, m = 0; sc.forEach((x, i) => { const n = words(x.text).length; if (n > m) { m = n; k = i; } }); return [k, m] as const; };
  for (let g = 0; g < 8 && sc.length < 8; g++) { const [k, m] = longest(); if (k < 0 || m < 8) break; if (sc.length >= 6 && m <= 17) break; const p = splitScene(sc[k], o.bubble); if (p.length < 2) break; sc.splice(k, 1, ...p); }
  if (o.emotions?.length) sc.forEach((x, i) => { if (!x.emotion) x.emotion = o.emotions![i % o.emotions!.length]; });
  const pool = fruit ? FRUIT_BD : BACKDROPS.filter((b) => !FRUIT_BD.includes(b));
  sc.forEach((x, i) => {
    const txt = `${x.title} ${x.text}`; let bd = isBackdrop(x.backdropType) ? x.backdropType : inferBackdrop(txt, o.mood, i); const prev = i ? sc[i - 1].backdropType : '';
    if (bd === prev) { const alts: BackdropType[] = [1, 2, 3, 4, 5, 6].map((k) => inferBackdrop(txt, o.mood, i + k)).concat(pool.slice(i % pool.length), pool); bd = alts.find((b) => b !== prev && (fruit ? FRUIT_BD.includes(b) : !FRUIT_BD.includes(b))) ?? bd; }
    x.backdropType = bd;
    const kp = isKeyProp(x.keyProp) ? x.keyProp : detectKeyProp(txt); x.keyProp = kp && !(fruit && kp === 'flashlight') ? kp : undefined;
  });
  // planos
  const n = sc.length; const base: CameraShot[] = ['wide_establishing', 'dramatic_closeup', 'confrontation_two_shot', 'dramatic_closeup', 'wide_establishing', 'confrontation_two_shot', 'dramatic_closeup', 'wide_establishing'];
  let insertUsed = 0;
  sc.forEach((x, i) => {
    let s: CameraShot = isShot(x.cameraShot) ? x.cameraShot : i === 0 ? 'wide_establishing' : i === n - 1 ? 'dramatic_closeup' : x.keyProp && i > 0 && insertUsed < 3 ? 'prop_detail_insert' : RX.duel.test(x.text) || x.pose === 'dialogue' ? 'confrontation_two_shot' : base[i % base.length];
    if (s === 'prop_detail_insert') { if (!x.keyProp) x.keyProp = undefined; if (!x.keyProp) s = 'dramatic_closeup'; else insertUsed++; }
    if (i > 0 && s === sc[i - 1].cameraShot) s = s === 'wide_establishing' ? 'dramatic_closeup' : s === 'dramatic_closeup' ? 'confrontation_two_shot' : 'wide_establishing';
    x.cameraShot = s;
  });
  // movimiento, entrada y efectos
  sc.forEach((x, i) => {
    const txt = `${x.title} ${x.text}`; const prevShake = i > 0 && sc[i - 1].cameraMove === 'impact_shake';
    x.cameraMove = isMove(x.cameraMove) ? x.cameraMove : (RX.impact.test(txt) && !prevShake && i > 0) || x.keyProp === 'door_lock' && !prevShake && x.cameraShot !== 'prop_detail_insert' ? 'impact_shake' : i % 2 === 0 ? 'push_in' : 'pan';
    if (i === 0) x.cameraMove = 'push_in';
    x.enter = x.cameraShot === 'wide_establishing' || x.cameraShot === 'confrontation_two_shot' ? (i % 2 ? 'right' : 'left') : 'none';
    const prevSfx = i > 0 ? sc[i - 1].sfx : 'none';
    x.sfx = x.sfx && ['thunder', 'lock', 'sting', 'none'].includes(x.sfx) ? x.sfx : x.keyProp === 'door_lock' || /cerr[oó] (con )?(llave|cerrojo|la puerta)|cerrojo|candado/i.test(txt) ? 'lock' : RX.thunder.test(txt) ? 'thunder' : (x.cameraMove === 'impact_shake' || RX.twist.test(txt) || i === n - 1 || (fruit && ['shocked_gasp', 'heartbroken', 'smug_villain'].includes(x.emotion ?? ''))) && prevSfx !== 'sting' ? 'sting' : 'none';
  });
  return sc;
}

export interface Cam { shot: CameraShot; move: CameraMove; z: number; mv: number; fx: number; fy: number; ax: number; ay: number; dx: number; dy: number; enter: 'left' | 'right' | 'none'; shake: number }
const BASEZ: Record<CameraShot, number> = { wide_establishing: 1.0, dramatic_closeup: 1.55, confrontation_two_shot: 1.1, prop_detail_insert: 1.12 };
const fit = (f: number, z: number) => { const lo = 1 - (1 - f) * z, hi = f * z; return lo > hi ? 0.5 : clamp(0.5, lo + 0.025, hi - 0.025); };
/** Cámara de una escena en el instante t (determinista). `focal` = posición normalizada de la cara del personaje activo. */
export function cameraFor(s: Partial<MScene>, t: number, d: number, idx: number, w: number, h: number, focal: [number, number] = [0.3, 0.46]): Cam {
  const shot: CameraShot = isShot(s.cameraShot) ? s.cameraShot : CAMERA_SHOTS[(idx % 3 === 1 ? 1 : idx % 3 === 2 ? 2 : 0)];
  const move: CameraMove = isMove(s.cameraMove) ? s.cameraMove : idx % 2 ? 'pan' : 'push_in'; const p = ease(t / Math.max(d, 0.5)); const u = Math.min(w, h) / 1080;
  const mv = move === 'push_in' ? 1 + 0.12 * p : move === 'pan' ? 1.05 : 1.04 + 0.02 * p; const z = BASEZ[shot] * mv;
  const close = shot === 'dramatic_closeup'; const fx = close ? focal[0] : shot === 'confrontation_two_shot' ? 0.5 : 0.5, fy = close ? focal[1] : 0.5;
  let dx = 0, dy = 0, shake = 0; if (move === 'pan') dx = (p - 0.5) * w * (close ? 0.02 : 0.05) * (idx % 2 ? -1 : 1);
  if (move === 'impact_shake') { const e = Math.exp(-t * 6.5); shake = e; dx = Math.sin(t * 61) * 16 * u * e; dy = Math.cos(t * 47) * 12 * u * e; }
  return { shot, move, z, mv, fx, fy, ax: close ? fit(fx, z) : 0.5, ay: close ? fit(fy, z) : 0.5, dx, dy, enter: s.enter === 'left' || s.enter === 'right' ? s.enter : 'none', shake };
}
export function camApply(g: CanvasRenderingContext2D, w: number, h: number, c: Cam) { g.translate(w * c.ax + c.dx, h * c.ay + c.dy); g.scale(c.z, c.z); g.translate(-w * c.fx, -h * c.fy); }
export const camMap = (c: Cam, w: number, h: number, x: number, y: number): [number, number] => [(x - c.fx * w) * c.z + c.ax * w + c.dx, (y - c.fy * h) * c.z + c.ay * h + c.dy];
/** Desplazamiento horizontal de entrada (primeros 0.8 s) para que el personaje entre en cuadro caminando. */
export const enterDx = (t: number, side: 'left' | 'right' | 'none', w: number) => (side === 'none' ? 0 : (1 - ease(t / 0.8)) * (side === 'left' ? -1 : 1) * w * 0.55);
/** Pequeño rebote de pasos mientras entra. */
export const enterBob = (t: number, side: 'left' | 'right' | 'none', h: number) => (side === 'none' || t > 0.8 ? 0 : -Math.abs(Math.sin(t * 16)) * h * 0.012);

export interface SfxEvent { at: number; kind: 'whoosh' | 'thunder' | 'lock' | 'sting' | 'pop' }
/** Plan de efectos de sonido: whoosh en cada corte y golpes dramáticos sincronizados con el inicio de cada escena. */
export function sfxPlan(sc: MScene[], starts: number[], voiceDurs: (number | undefined)[] = []): SfxEvent[] {
  const ev: SfxEvent[] = []; sc.forEach((x, i) => { const a = starts[i] ?? 0; if (i > 0) ev.push({ at: Math.max(0, a - 0.14), kind: 'whoosh' });
    /* pop de cada pegatina, sincronizado con su palabra */ if (x.visualStyle === 'explainer_viral') { const e = explainerFor(x, i, sc.length, voiceDurs[i]); const d = (starts[i + 1] ?? a + 6) - a; if (i > 0) ev.push({ at: a + 0.03, kind: 'pop' }); stickerTimes(e.text, e.stickerWords, d, voiceDurs[i]).forEach((st) => ev.push({ at: a + st, kind: 'pop' })); } if (x.sfx === 'thunder') ev.push({ at: a + 0.04, kind: 'thunder' }); else if (x.sfx === 'lock') ev.push({ at: a + 0.58, kind: 'lock' }); else if (x.sfx === 'sting') ev.push({ at: a + 0.04, kind: 'sting' }); });
  return ev;
}

/** Capa final de cada escena: objeto clave (primer plano / inserto de detalle) y destello de trueno. Se dibuja encima del render y debajo de los subtítulos. */
export function drawCinemaOverlay(g: CanvasRenderingContext2D, w: number, h: number, t: number, cam: Cam, s: { keyProp?: KeyProp; sfx?: string }, fruit: boolean) {
  const u = Math.min(w, h) / 1080;
  if (s.keyProp && cam.shot === 'prop_detail_insert') {
    const k = ease(t / 0.35), over = 1 + 0.08 * Math.sin(clamp(t / 0.35) * Math.PI), size = Math.min(w * 0.7, h * 0.32), cy = h * 0.5 + Math.sin(t * 2) * 6 * u;
    g.save(); g.globalAlpha = 0.6 * k; const dg = g.createRadialGradient(w / 2, cy, size * 0.2, w / 2, cy, Math.max(w, h) * 0.7); dg.addColorStop(0, 'rgba(0,0,0,0.15)'); dg.addColorStop(1, 'rgba(0,0,0,0.85)'); g.fillStyle = dg; g.fillRect(0, 0, w, h); g.restore();
    g.save(); g.globalAlpha = k; const gl = g.createRadialGradient(w / 2, cy, 0, w / 2, cy, size * 0.8); gl.addColorStop(0, 'rgba(255,220,150,0.28)'); gl.addColorStop(1, 'rgba(255,220,150,0)'); g.fillStyle = gl; g.fillRect(0, cy - size, w, size * 2); g.translate(w / 2, cy); g.scale(k * over, k * over); drawKeyProp(g, s.keyProp, 0, 0, size, t); g.restore();
  } else if (s.keyProp && !fruit && cam.shot !== 'dramatic_closeup') {
    const k = ease((t - 0.2) / 0.4); g.save(); g.globalAlpha = k; const size = Math.min(w, h) * 0.24; drawKeyProp(g, s.keyProp, w * 0.78, h * 0.6 + Math.sin(t * 2.2) * 5 * u, size, t); g.restore();
  }
  if (s.sfx === 'thunder') { const a = Math.max(0, 1 - t / 0.22) * 0.55 + (t > 0.32 && t < 0.45 ? (1 - (t - 0.32) / 0.13) * 0.35 : 0); if (a > 0.01) { g.save(); g.fillStyle = `rgba(235,240,255,${a})`; g.fillRect(0, 0, w, h); g.restore(); } }
}
