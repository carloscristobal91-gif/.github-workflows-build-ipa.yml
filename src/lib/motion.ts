// Motor local de motion graphics vectoriales (Canvas 2D): fondos animados multicapa, ilustraciones por palabra clave
// con trazos animados (lineDashOffset), tipografía cinética, transiciones con inercia. Sin dependencias ni descargas.
import { camApply, enterDx } from './cinema';
import type { Palette } from './blocks';
import { drawBackdrop, inferBackdrop, isBackdrop } from './backdrops';
import { SCENE_ART, SCENE_LABEL, SCENE_DESC, drawSceneArtFramed, isSceneArt, type SceneArtId } from './sceneArt';
import { BUBBLE, drawCharacter, drawProp, bubble, isPose, isProp, isStyle, styleFor, type Pose, type Prop, type CharStyle } from './characters';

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

type BaseArt = 'espresso' | 'latte' | 'cafe' | 'neural' | 'atom' | 'code' | 'timeline' | 'callout' | 'dream' | 'orbit' | 'moonfade' | 'scale' | 'steps' | 'film' | 'bread' | 'coffee' | 'bars' | 'line' | 'cards' | 'bulb' | 'clock' | 'star' | 'social' | 'nodes' | 'dumbbell' | 'book' | 'coin' | 'rocket' | 'tag' | 'flask' | 'storefront' | 'roadmap' | 'door' | 'badge' | 'files';
export type ArtId = BaseArt | SceneArtId;
const BASE_LABEL: Record<BaseArt, string> = { espresso: 'Espresso (portafiltro)', latte: 'Latte art', cafe: 'Cafetería artesanal', neural: 'Red neuronal', atom: 'Átomo', code: 'Código / interfaz', timeline: 'Línea de tiempo', callout: 'Tarjeta destacada', dream: 'Sueño y ondas', orbit: 'Órbita Tierra-Luna', moonfade: 'Luna desapareciendo', scale: 'Balanza de decisiones', steps: 'Escalera de pasos', film: 'Storyboard / película', bread: 'Pan de masa madre', coffee: 'Café', bars: 'Barras', line: 'Gráfico', cards: 'Tarjetas', bulb: 'Idea', clock: 'Reloj', star: 'Estrella', social: 'Redes', nodes: 'Nodos', dumbbell: 'Pesas', book: 'Libro', coin: 'Moneda', rocket: 'Cohete', tag: 'Oferta', flask: 'Ciencia', storefront: 'Local y ubicación', roadmap: 'Hoja de ruta / crecimiento', door: 'Puerta misteriosa', badge: 'Placa de policía', files: 'Expedientes' };
export const ART_LABEL: Record<ArtId, string> = { ...BASE_LABEL, ...SCENE_LABEL };
const BASE_DESC: Record<BaseArt, string> = {
  espresso: 'Portafiltro vertiendo espresso con gotas de crema y manómetro', latte: 'Taza con rosetta de leche y volutas de vapor', cafe: 'Barra de madera con bombillas Edison colgantes y taza humeante', coffee: 'Taza de café con vapor ascendente',
  neural: 'Red neuronal por capas con pulsos de datos', atom: 'Átomo con electrones orbitando', code: 'Ventana de código escribiéndose y gráfico', timeline: 'Línea de tiempo con hitos que aparecen', callout: 'Tarjeta con frase y subrayado resaltador',
  dream: 'Luna, estrellas, “zzz” y ondas cerebrales', orbit: 'La Tierra con la Luna en órbita y mareas', moonfade: 'La Luna desvaneciéndose de su órbita', scale: 'Balanza que sopesa dos opciones', steps: 'Escalera de pequeños pasos con progreso', film: 'Tira de película con fotogramas dibujados',
  bread: 'Hogaza de masa madre con cortes, trigo y vapor', bars: 'Gráfico de barras creciendo', line: 'Gráfico de línea con área', cards: 'Tarjetas de lista con checks', bulb: 'Bombilla encendida con rayos', clock: 'Reloj con progreso', star: 'Estrella con destellos', social: 'Corazón, contador y comentarios',
  storefront: 'Fachada con toldo y marcador de ubicación', roadmap: 'Tarjetas de hoja de ruta con crecimiento', door: 'Puerta entreabierta al final de un pasillo con luz', badge: 'Placa de policía con estrella', files: 'Carpetas de expedientes con sello',
  nodes: 'Nodos conectados con pulsos', dumbbell: 'Pesa con contador de repeticiones', book: 'Libro abierto pasando página', coin: 'Moneda girando con subida', rocket: 'Cohete despegando', tag: 'Etiqueta de precio oscilante', flask: 'Matraz con líquido y burbujas',
};
export const ART_DESC: Record<ArtId, string> = { ...BASE_DESC, ...SCENE_DESC };
const KEYS: [ArtId, RegExp][] = [
  ['wooden_cabin', /cabaña|cabana|cabin|refugio|caba[nñ]a de madera|casa de campo/i], ['fireplace_ashes', /chimenea|brasas|cenizas?|hogar\b|fogata|apagad[oa] el fuego/i], ['coat_rack', /perchero|abrigo|chaqueta colgad|colgador/i],
  ['car_crash', /accidente|choque|siniestr|estrell|volc[oó]|coche (abandonad|destrozad)|veh[ií]culo/i], ['zombie_shadows', /zombi|zombie|sombras|infectad|no.?muert|monstruo|criatura|figuras en la niebla/i], ['police_station', /comisar[ií]a|r\.?p\.?d\.?\b|estaci[oó]n de polic/i], ['dark_corridor', /pasillo|corredor|escalera|s[oó]tano|t[uú]nel|escaleras/i], ['flashlight_beam', /linterna|a oscuras|oscuridad|haz de luz/i], ['umbrella_emblem', /umbrella|paraguas/i], ['retro_controller', /videojuego|mando|consola|arcade|gamer/i],
  ['storefront', /cafeter[ií]a|local\b|tienda f[ií]sica|ubicaci|abrir (un|una|mi)|apertura|barrio|fachada/i], ['roadmap', /hoja de ruta|roadmap|crecer|crecimiento del negocio|plan de negocio|modelo de negocio|fase\b|expandir/i], ['door', /puerta|pasillo|entrada|umbral|abri[oó] la/i], ['badge', /polic[ií]a|comisar[ií]a|agente|placa|rpd\b|detective/i], ['files', /expediente|archivo|informe|caso\b|investigaci[oó]n|evidencia/i],
  ['moonfade', /luna desapare|sin (la )?luna|si la luna/i], ['espresso', /espresso|portafiltro|extracci[oó]n|molienda/i], ['latte', /latte|rosetta|capuchino|leche espumada/i], ['cafe', /cafeter|barra de caf|tostador|caf[eé] de especialidad/i],
  ['neural', /red(es)? neuronal|neurona|deep learning|aprendizaje autom|machine learning|\bia\b|inteligencia artificial/i], ['atom', /[aá]tomo|part[ií]cula|electr[oó]n|cu[aá]ntic|mol[eé]cula/i], ['code', /c[oó]digo|program|software|algoritmo|desarroll|inform[aá]tic/i],
  ['dream', /sue[nñ]|dormir|dormid|insomnio|\brem\b|nocturn/i], ['orbit', /\bluna\b|[oó]rbita|planeta|\btierra\b|sat[eé]lite|astronom|espacio|sistema solar|mareas/i], ['scale', /sesgo|decisi|dilema|equilibr|pros y contras|sopes/i],
  ['steps', /kaizen|paso a paso|progreso|peque[nñ]os pasos|mejora continua|pereza|procrastin|constancia/i], ['film', /pel[ií]cula|animaci[oó]n|fotograma|storyboard|\bcine\b|dibujos? animad/i], ['bread', /\bpan\b|panader|masa madre|hornear|horno|fermenta|harina|levadura/i],
  ['timeline', /historia|siglo|antig|origen|evoluci|cronolog|l[ií]nea de tiempo|[eé]poca|imperio|leyenda/i], ['callout', /\bcita\b|frase|mensaje|lecci[oó]n|resumen|idea clave|reflexi/i],
  ['coffee', /caf[eé]|coffee|barista|latte|espresso|taza|cafeter/i], ['dumbbell', /entren|fitness|gym|ejercicio|m[uú]sculo|fuerza|repetici|deporte|pesas/i],
  ['tag', /oferta|descuento|rebaja|precio|promo|compra|tienda|producto estrella|%/i], ['flask', /ciencia|cient[ií]fic|experiment|[aá]tomo|cerebro|laborator|qu[ií]mic|universo|f[ií]sica|curios/i],
  ['coin', /dinero|ahorr|finanz|euro|presupuesto|inversi|gast|banco|interés|interes/i], ['book', /libro|lectura|leer|aprend|educaci|curso|estudi|cita|resumen/i],
  ['social', /instagram|redes|seguidor|follow|tiktok|reel|like|viral|comunidad|s[ií]guen/i], ['nodes', /inteligencia artificial|\bia\b|neuronal|algoritm|conect|red de|tecnolog|sistema|datos|modelo/i],
  ['cards', /h[aá]bito|checklist|tarea|productiv|enfoque|lista|organiz|rutina diaria|interfaz|\bapp\b/i], ['rocket', /lanz|despeg|startup|impulso|empez|arranc|crece/i],
  ['clock', /tiempo|hora|minuto|r[aá]pid|segundos|express|ex[pr]r?[eé]s|ya\b|cada d[ií]a/i], ['bars', /ventas|resultado|estad[ií]st|m[eé]trica|gr[aá]fic|crecimiento|kpi/i],
  ['bulb', /idea|innov|creativ|consejo|truco|tip\b|sab[ií]as/i], ['star', /calidad|premium|estrella|rese[nñ]a|valor|favorit|mejor|especialidad/i],
];
const ART_ALIAS: Record<string, ArtId> = { police_badge: 'badge', clock_midnight: 'clock', coffee_shop: 'cafe', neural_nodes: 'nodes', growth_chart: 'bars', film_reel: 'film' };
const FICTION_OK = new Set<string>([...SCENE_ART, 'door', 'badge', 'clock', 'moonfade', 'dream', 'orbit', 'timeline', 'book', 'star']);
const BD_ART: Record<string, ArtId> = { cabin_interior: 'fireplace_ashes', forest_fog: 'wooden_cabin', city_night: 'police_station', highway_night: 'car_crash', mountain_storm: 'wooden_cabin', laboratory_tech: 'flashlight_beam', cozy_cafe: 'cafe' };
const ROT: ArtId[] = ['bulb', 'callout', 'timeline', 'cards', 'star', 'steps', 'nodes', 'line'];
export function pickArt(text: string, idx = 0, art?: string, fiction = false, backdrop?: string): ArtId {
  const al = art ? ART_ALIAS[art] ?? (art as ArtId) : undefined;
  if (al && ART_LABEL[al] && (!fiction || FICTION_OK.has(al))) return al;
  const hit = KEYS.find(([id, r]) => r.test(text) && (!fiction || FICTION_OK.has(id)));
  if (hit) return hit[0];
  if (fiction) return BD_ART[backdrop ?? ''] ?? (['flashlight_beam', 'zombie_shadows', 'wooden_cabin', 'fireplace_ashes'] as ArtId[])[idx % 4];
  return ROT[idx % ROT.length];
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
    case 'espresso': {
      const k = grow(t, 0.05); g.save(); g.globalAlpha = clamp(k * 1.5); shadow(g); const sg = g.createLinearGradient(40, 20, 160, 54); sg.addColorStop(0, '#e2e8f0'); sg.addColorStop(1, '#94a3b8'); g.fillStyle = sg; rr(g, 38, 16, 124, 36, 10); g.fill();
      g.fillStyle = '#475569'; rr(g, 56, 52, 88, 24, 7); g.fill(); shadow(g, false); g.strokeStyle = '#7c4a21'; g.lineWidth = 11; g.lineCap = 'round'; g.beginPath(); g.moveTo(142, 62); g.lineTo(188, 48); g.stroke(); g.fillStyle = '#334155'; g.beginPath(); g.moveTo(90, 76); g.lineTo(110, 76); g.lineTo(105, 90); g.lineTo(95, 90); g.fill(); g.restore();
      const lvl = clamp((t - 0.6) / 3.4), cup = new Path2D('M62 124 L69 168 Q71 178 82 178 L118 178 Q129 178 131 168 L138 124 Z'); g.fillStyle = 'rgba(255,255,255,0.94)'; g.fill(cup);
      g.save(); g.clip(cup); g.fillStyle = '#6b3f1f'; g.fillRect(50, 172 - lvl * 40, 100, 60); g.fillStyle = '#d6a066'; g.beginPath(); g.ellipse(100, 172 - lvl * 40, 36, 4, 0, 0, 7); g.fill(); g.restore();
      if (t > 0.5 && lvl < 1) { g.save(); g.setLineDash([7, 5]); g.lineDashOffset = -t * 40; g.strokeStyle = '#8a5a2b'; g.lineWidth = 3.5; g.lineCap = 'round'; g.beginPath(); g.moveTo(100, 90); g.lineTo(100, 172 - lvl * 40); g.stroke(); g.restore(); for (let i = 0; i < 3; i++) { const ph = (t * 1.6 + i / 3) % 1; g.fillStyle = '#d6a066'; g.beginPath(); g.arc(100 + (i - 1) * 3, 92 + ph * 60, 3.2 - ph, 0, 7); g.fill(); } }
      g.fillStyle = 'rgba(255,255,255,0.9)'; g.beginPath(); g.arc(172, 26, 13, 0, 7); g.fill(); g.strokeStyle = '#334155'; g.lineWidth = 3; g.beginPath(); g.moveTo(172, 26); g.lineTo(172 + Math.cos(-2.2 + Math.min(1, t / 1.5) * 2.4 + Math.sin(t * 8) * 0.04) * 9, 26 + Math.sin(-2.2 + Math.min(1, t / 1.5) * 2.4) * 9); g.stroke(); break; }
    case 'latte': {
      g.fillStyle = 'rgba(255,255,255,0.14)'; g.beginPath(); g.ellipse(100, 160, 84, 20, 0, 0, 7); g.fill();
      const k = grow(t, 0.05); g.save(); g.translate(0, (1 - k) * 30); g.globalAlpha = clamp(k * 1.5); shadow(g); g.fillStyle = 'rgba(255,255,255,0.96)'; g.fill(new Path2D('M42 112 Q46 160 82 164 L118 164 Q154 160 158 112 Z')); g.beginPath(); g.ellipse(100, 112, 58, 22, 0, 0, 7); g.fill(); shadow(g, false);
      g.strokeStyle = 'rgba(255,255,255,0.95)'; g.lineWidth = 8; g.beginPath(); g.moveTo(156, 122); g.quadraticCurveTo(186, 124, 178, 144); g.quadraticCurveTo(172, 156, 146, 152); g.stroke();
      g.fillStyle = '#6b3f1f'; g.beginPath(); g.ellipse(100, 112, 50, 17, 0, 0, 7); g.fill();
      g.save(); g.translate(100, 112); g.scale(1, 0.34); g.strokeStyle = '#f5e6d3'; g.lineCap = 'round'; g.lineWidth = 8;
      for (let i = 0; i < 6; i++) { const y = 36 - i * 13, w2 = 36 - i * 4.5; dash(g, new Path2D(`M${-w2} ${y} Q0 ${y - 22} ${w2} ${y}`), 120, (t - 0.5 - i * 0.18) / 0.4, '#f5e6d3', 9); }
      dash(g, new Path2D('M0 44 L0 -42'), 90, (t - 0.4) / 1, '#f5e6d3', 6); g.restore(); g.restore();
      for (let c = 0; c < 3; c++) { const x0 = 78 + c * 22, p = new Path2D(); p.moveTo(x0, 96); p.bezierCurveTo(x0 - 14, 80, x0 + 14, 66, x0, 50); p.bezierCurveTo(x0 - 10, 38, x0 + 8, 30, x0 + 2, 18);
        g.save(); g.globalAlpha = 0.6 * clamp((t - 1.2) / 0.5); g.setLineDash([16, 10]); g.lineDashOffset = -t * 32 - c * 9; g.strokeStyle = '#fff'; g.lineWidth = 4; g.lineCap = 'round'; g.stroke(p); g.restore(); } break; }
    case 'cafe': {
      const k = grow(t, 0.05); g.save(); g.globalAlpha = clamp(k * 1.5);
      g.fillStyle = 'rgba(255,255,255,0.06)'; rr(g, 8, 62, 184, 70, 10); g.fill(); g.fillStyle = '#d6b48a'; rr(g, 22, 72, 156, 5, 2); g.fill();
      [[34, 66], [54, 66], [150, 66], [170, 66]].forEach(([x, y]) => { g.fillStyle = 'rgba(255,255,255,0.85)'; rr(g, x - 7, y - 10, 14, 11, 3); g.fill(); });
      g.fillStyle = '#334155'; shadow(g); rr(g, 22, 96, 60, 44, 7); g.fill(); shadow(g, false); g.fillStyle = A; rr(g, 30, 104, 14, 8, 2); g.fill(); g.fillStyle = 'rgba(255,255,255,0.25)'; g.beginPath(); g.arc(66, 112, 8, 0, 7); g.fill();
      const wd = g.createLinearGradient(0, 138, 0, 200); wd.addColorStop(0, '#a8692a'); wd.addColorStop(1, '#6b3f1a'); g.fillStyle = wd; g.fillRect(0, 138, 200, 62); g.fillStyle = '#d19a5a'; g.fillRect(0, 134, 200, 8);
      g.strokeStyle = 'rgba(0,0,0,0.22)'; g.lineWidth = 1.6; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(0, 154 + i * 14); g.lineTo(200, 154 + i * 14); g.stroke(); }
      g.fillStyle = '#fff'; shadow(g); g.fill(new Path2D('M118 112 L121 132 Q122 136 127 136 L143 136 Q148 136 149 132 L152 112 Z')); shadow(g, false); g.strokeStyle = '#fff'; g.lineWidth = 3.5; g.beginPath(); g.moveTo(151, 117); g.quadraticCurveTo(164, 118, 160, 128); g.quadraticCurveTo(158, 132, 149, 130); g.stroke(); g.restore();
      for (let c = 0; c < 2; c++) { const x0 = 128 + c * 14, p = new Path2D(); p.moveTo(x0, 106); p.bezierCurveTo(x0 - 8, 96, x0 + 8, 88, x0, 78); g.save(); g.globalAlpha = 0.55 * clamp((t - 0.9) / 0.4); g.setLineDash([10, 8]); g.lineDashOffset = -t * 28 - c * 7; g.strokeStyle = '#fff'; g.lineWidth = 3; g.lineCap = 'round'; g.stroke(p); g.restore(); }
      [45, 100, 155].forEach((x, i) => { const sw = Math.sin(t * 1.4 + i * 1.7) * 3, kk = grow(t, 0.2 + i * 0.18), by = 6 + kk * (30 + (i % 2) * 8); g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 1.8; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + sw, by); g.stroke();
        const fl = 0.85 + 0.15 * Math.sin(t * 9 + i * 3), gl = g.createRadialGradient(x + sw, by + 8, 1, x + sw, by + 8, 34 * fl); gl.addColorStop(0, rgba('#fbbf24', 0.65)); gl.addColorStop(1, rgba('#fbbf24', 0)); g.fillStyle = gl; g.fillRect(x - 40, by - 30, 80, 90);
        g.fillStyle = '#fde68a'; g.beginPath(); g.arc(x + sw, by + 8, 7.5, 0, 7); g.fill(); g.fillStyle = '#78350f'; rr(g, x + sw - 3.5, by - 3, 7, 7, 2); g.fill(); }); break; }
    case 'neural': {
      const L = [3, 5, 5, 2], X = [26, 78, 128, 176], pos = L.map((n, li) => Array.from({ length: n }, (_, i) => [X[li], 100 + (i - (n - 1) / 2) * 28] as [number, number])); const act = Math.floor(t * 2.2) % 4;
      g.lineWidth = 1.3; for (let l = 0; l < 3; l++) pos[l].forEach(([x1, y1], a) => pos[l + 1].forEach(([x2, y2], b) => { g.strokeStyle = `rgba(255,255,255,${0.1 + (act === l ? 0.16 : 0)})`; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
        if ((a + b) % 3 === 0 && t > 0.8) { const ph = (t * 1.3 + (a * 7 + b * 3 + l * 5) * 0.11) % 1; g.fillStyle = A; g.globalAlpha = 0.9; g.beginPath(); g.arc(x1 + (x2 - x1) * ph, y1 + (y2 - y1) * ph, 2.4, 0, 7); g.fill(); g.globalAlpha = 1; } }));
      pos.forEach((ly, li) => ly.forEach(([x, y], i) => { const kk = grow(t, 0.1 + li * 0.16 + i * 0.04, 0.5), on = act === li; g.save(); g.shadowColor = on ? A : 'transparent'; g.shadowBlur = on ? 14 : 0; g.fillStyle = on ? A : li === 3 ? '#fde68a' : '#fff'; g.beginPath(); g.arc(x, y, (on ? 8.5 : 7) * kk, 0, 7); g.fill(); g.restore(); })); break; }
    case 'atom': {
      [0, 1, 2].forEach((i) => { g.save(); g.translate(100, 100); g.rotate((i * Math.PI) / 3 + t * 0.15); const p = new Path2D(); p.ellipse(0, 0, 78, 28, 0, 0, 7); dash(g, p, 420, (t - i * 0.2) / 0.9, 'rgba(255,255,255,0.55)', 3);
        if (t > 0.6) { const a = t * (2.2 + i * 0.6) + i * 2; g.shadowColor = A; g.shadowBlur = 12; g.fillStyle = A; g.beginPath(); g.arc(Math.cos(a) * 78, Math.sin(a) * 28, 6.5, 0, 7); g.fill(); } g.restore(); });
      const pu = 1 + Math.sin(t * 4) * 0.06; [[0, 0], [7, -5], [-6, 6], [6, 7], [-7, -6]].forEach(([x, y], i) => { g.fillStyle = i % 2 ? '#fda4af' : '#fff'; g.beginPath(); g.arc(100 + x * pu, 100 + y * pu, 8, 0, 7); g.fill(); }); break; }
    case 'code': {
      const k = grow(t, 0.05); g.save(); g.translate(0, (1 - k) * 30); g.globalAlpha = clamp(k * 1.5); shadow(g); g.fillStyle = 'rgba(15,23,42,0.94)'; rr(g, 12, 26, 176, 148, 12); g.fill(); shadow(g, false);
      ['#f87171', '#fbbf24', '#4ade80'].forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.arc(28 + i * 14, 40, 4.4, 0, 7); g.fill(); });
      const rows: [number, number, string][][] = [[[0, 40, '#c084fc'], [46, 30, '#fff']], [[10, 28, '#60a5fa'], [42, 52, '#a3e635']], [[10, 60, '#fff']], [[10, 22, '#c084fc'], [36, 44, '#fbbf24']], [[0, 18, '#c084fc']]];
      rows.forEach((row, ri) => { const rev = clamp((t - 0.4 - ri * 0.45) / 0.45); row.forEach(([x, w2, c]) => { g.fillStyle = c; rr(g, 26 + x, 58 + ri * 16, Math.max(0, w2 * rev), 7, 3.5); g.fill(); }); });
      if (Math.floor(t * 2) % 2 === 0) { g.fillStyle = '#fff'; g.fillRect(26 + 4 + 40 * clamp((t - 0.4) / 2), 58 + Math.min(4, Math.floor((t - 0.4) / 0.45)) * 16 - 1, 3, 10); }
      g.fillStyle = 'rgba(255,255,255,0.08)'; rr(g, 110, 112, 66, 50, 8); g.fill(); [14, 26, 20, 36].forEach((hh, i) => { const kk = grow(t, 1.6 + i * 0.12); g.fillStyle = i === 3 ? A : 'rgba(255,255,255,0.45)'; rr(g, 118 + i * 14, 154 - hh * kk, 9, hh * kk, 3); g.fill(); }); g.restore(); break; }
    case 'timeline': {
      dash(g, new Path2D('M16 100 L184 100'), 170, t / 1.1, 'rgba(255,255,255,0.7)', 4);
      [32, 76, 124, 168].forEach((x, i) => { const kk = grow(t, 0.4 + i * 0.4), up = i % 2 === 0; g.save(); g.globalAlpha = clamp(kk * 1.4); g.fillStyle = i === 3 ? A : '#fff'; g.beginPath(); g.arc(x, 100, 7 * kk, 0, 7); g.fill();
        g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, 100 + (up ? -7 : 7)); g.lineTo(x, 100 + (up ? -22 : 22) * kk); g.stroke(); shadow(g); g.fillStyle = 'rgba(255,255,255,0.14)'; rr(g, x - 22, up ? 38 - (1 - kk) * 10 : 124 + (1 - kk) * 10, 44, 34, 8); g.fill(); shadow(g, false);
        g.fillStyle = i === 3 ? A : 'rgba(255,255,255,0.7)'; rr(g, x - 15, (up ? 38 : 124) + 8, 30, 6, 3); g.fill(); g.fillStyle = 'rgba(255,255,255,0.35)'; rr(g, x - 15, (up ? 38 : 124) + 19, 20, 5, 2.5); g.fill(); g.restore(); });
      g.fillStyle = A; g.beginPath(); g.arc(16 + 168 * ((t * 0.25) % 1), 100, 4, 0, 7); g.fill(); break; }
    case 'callout': {
      const k = grow(t, 0.05); g.save(); g.translate(0, (1 - k) * 34); g.globalAlpha = clamp(k * 1.5); shadow(g); g.fillStyle = 'rgba(255,255,255,0.95)'; rr(g, 20, 44, 160, 112, 16); g.fill(); shadow(g, false);
      g.fillStyle = A; g.font = '900 54px Georgia,serif'; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillText('“', 30, 90);
      g.fillStyle = 'rgba(100,116,139,0.55)'; rr(g, 34, 100, 132, 7, 3.5); g.fill(); rr(g, 34, 118, 100, 7, 3.5); g.fill(); rr(g, 34, 136, 118, 7, 3.5); g.fill();
      g.fillStyle = rgba('#fde047', 0.8); rr(g, 32, 114, 108 * easeInOut(clamp((t - 0.8) / 0.8)), 15, 5); g.fill(); g.restore();
      const sk = grow(t, 1.2); g.save(); g.translate(158, 34); g.rotate(0.14 + Math.sin(t * 2) * 0.02); g.scale(sk, sk); shadow(g); g.fillStyle = '#fde047'; rr(g, -22, -18, 44, 40, 5); g.fill(); shadow(g, false); dash(g, new Path2D('M-10 2 L-3 9 L10 -8'), 34, (t - 1.5) / 0.5, '#92400e', 4); g.restore(); break; }
    case 'dream': {
      [[26, 30, 8], [164, 22, 6], [150, 62, 9], [44, 78, 6], [118, 18, 5]].forEach(([x, y, r], i) => { g.fillStyle = '#fff'; g.globalAlpha = 0.3 + 0.7 * Math.abs(Math.sin(t * 2 + i)); star4(g, x, y, r * (0.7 + 0.5 * Math.abs(Math.sin(t * 2 + i)))); }); g.globalAlpha = 1;
      const k = grow(t, 0.05); g.save(); g.translate(100, 68); g.rotate(-0.25 + Math.sin(t) * 0.04); g.scale(k, k); g.translate(-100, -68); const gl = g.createRadialGradient(100, 68, 10, 100, 68, 60); gl.addColorStop(0, rgba('#fde68a', 0.45)); gl.addColorStop(1, rgba('#fde68a', 0)); g.fillStyle = gl; g.fillRect(30, 0, 140, 140);
      shadow(g); g.fillStyle = '#fde68a'; g.fill(new Path2D('M118 34 A38 38 0 1 0 118 102 A30 30 0 1 1 118 34 Z')); shadow(g, false); g.restore();
      g.fillStyle = '#fff'; g.font = '800 22px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; for (let i = 0; i < 3; i++) { const ph = (t * 0.45 + i / 3) % 1; g.globalAlpha = Math.sin(ph * Math.PI); g.font = `800 ${14 + i * 5}px system-ui,sans-serif`; g.fillText('z', 138 + i * 12 + ph * 8, 96 - ph * 40 - i * 4); } g.globalAlpha = 1;
      const wv = new Path2D(); for (let x = 12; x <= 188; x += 3) { const amp = 7 + 12 * Math.abs(Math.sin(x * 0.03 + t * 0.8)), y = 150 + Math.sin(x * 0.22 - t * 6) * amp * 0.8; x === 12 ? wv.moveTo(x, y) : wv.lineTo(x, y); }
      g.save(); g.shadowColor = A; g.shadowBlur = 10; dash(g, wv, 600, t / 1.2, A, 3.5); g.restore(); break; }
    case 'orbit':
    case 'moonfade': {
      const fade = id === 'moonfade', a = t * 0.9 - 0.8, mx = 100 + Math.cos(a) * 74, my = 100 + Math.sin(a) * 52, vis = fade ? Math.max(0, 0.5 + 0.5 * Math.cos(t * 1.1)) : 1;
      const op = new Path2D(); op.ellipse(100, 100, 74, 52, 0, 0, 7); g.save(); g.setLineDash([3, 7]); g.lineDashOffset = -t * 10; g.strokeStyle = 'rgba(255,255,255,0.45)'; g.lineWidth = 2.5; g.stroke(op); g.restore();
      g.save(); g.translate(100, 100); g.rotate(a); g.fillStyle = rgba('#60a5fa', 0.28 * vis); g.beginPath(); g.ellipse(0, 0, 40, 32, 0, 0, 7); g.fill(); g.restore();
      const eg = g.createRadialGradient(92, 92, 4, 100, 100, 30); eg.addColorStop(0, '#60a5fa'); eg.addColorStop(1, '#1d4ed8'); shadow(g); g.fillStyle = eg; g.beginPath(); g.arc(100, 100, 27, 0, 7); g.fill(); shadow(g, false);
      g.fillStyle = '#4ade80'; g.beginPath(); g.ellipse(92, 96, 9, 6, 0.6, 0, 7); g.fill(); g.beginPath(); g.ellipse(110, 108, 7, 5, -0.4, 0, 7); g.fill();
      g.save(); g.globalAlpha = 0.25 + 0.75 * vis; shadow(g); g.fillStyle = '#e2e8f0'; g.beginPath(); g.arc(mx, my, 10, 0, 7); g.fill(); shadow(g, false); g.fillStyle = 'rgba(100,116,139,0.45)'; g.beginPath(); g.arc(mx - 3, my - 2, 2.6, 0, 7); g.fill(); g.beginPath(); g.arc(mx + 3, my + 3, 1.8, 0, 7); g.fill(); g.restore();
      if (fade) { g.fillStyle = '#fff'; g.globalAlpha = 1 - vis; g.font = '800 26px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('?', mx, my); g.globalAlpha = 1; } break; }
    case 'scale': {
      const tilt = Math.sin(t * 1.5) * 0.16 * grow(t, 0.4), k = grow(t, 0.05); g.save(); g.globalAlpha = clamp(k * 1.5);
      g.strokeStyle = '#fff'; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.moveTo(100, 54); g.lineTo(100, 162); g.stroke(); g.fillStyle = '#fff'; rr(g, 66, 160, 68, 10, 5); g.fill();
      g.save(); g.translate(100, 56); g.rotate(tilt); g.strokeStyle = A; g.lineWidth = 6; g.beginPath(); g.moveTo(-70, 0); g.lineTo(70, 0); g.stroke();
      [-70, 70].forEach((x, i) => { g.save(); g.translate(x, 0); g.rotate(-tilt); g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, 0); g.lineTo(-22, 50); g.moveTo(0, 0); g.lineTo(22, 50); g.stroke(); shadow(g); g.fillStyle = i ? 'rgba(255,255,255,0.92)' : '#fff'; g.beginPath(); g.moveTo(-28, 50); g.lineTo(28, 50); g.quadraticCurveTo(0, 74, -28, 50); g.fill(); shadow(g, false);
        g.fillStyle = i ? A : '#f87171'; for (let c = 0; c < (i ? 2 : 3); c++) { g.beginPath(); g.arc(-8 + c * 16, 42 - (c % 2) * 6, 8, 0, 7); g.fill(); } g.restore(); }); g.restore(); g.restore(); break; }
    case 'steps': {
      const n = 5, st = Math.floor(t * 1.1) % (n + 1), fr = (t * 1.1) % 1;
      for (let i = 0; i < n; i++) { const kk = grow(t, 0.1 + i * 0.14, 0.5), x = 18 + i * 32, hh = 22 * (i + 1); g.globalAlpha = clamp(kk * 1.4); g.fillStyle = i < st ? rgba(A, 0.9) : 'rgba(255,255,255,0.2)'; rr(g, x, 172 - hh * kk, 30, hh * kk, 4); g.fill();
        if (i < st) { dash(g, new Path2D(`M${x + 8} ${172 - hh - 10} L${x + 14} ${172 - hh - 4} L${x + 23} ${172 - hh - 17}`), 28, 1, '#fff', 3.5); } } g.globalAlpha = 1;
      const si = Math.min(st, n - 1), jx = 18 + si * 32 + 15, jy = 172 - 22 * (si + 1) - 14 - Math.sin(fr * Math.PI) * 14; g.save(); shadow(g); g.fillStyle = '#fde047'; g.beginPath(); g.arc(jx, jy, 9, 0, 7); g.fill(); g.restore(); g.fillStyle = A; g.font = '800 15px system-ui,sans-serif'; g.textAlign = 'left'; g.fillText(`${Math.min(100, (st + 0) * 20)}%`, 18, 30);
      dash(g, new Path2D('M170 70 L170 30 L190 38 L170 46'), 90, (t - 1) / 0.8, '#fff', 3); break; }
    case 'film': {
      const k = grow(t, 0.05); g.save(); g.translate(0, (1 - k) * 24); g.globalAlpha = clamp(k * 1.5); shadow(g); g.fillStyle = '#111827'; rr(g, 6, 50, 188, 92, 8); g.fill(); shadow(g, false);
      g.fillStyle = 'rgba(255,255,255,0.75)'; for (let i = -1; i < 12; i++) { const x = 12 + i * 17 + ((t * 12) % 17); [56, 130].forEach((y) => { rr(g, x, y, 8, 6, 2); g.fill(); }); }
      const cur = Math.floor(t * 1.4) % 3;
      [0, 1, 2].forEach((f) => { const x = 16 + f * 58, rev = clamp((t - 0.3 - f * 0.4) / 0.5); g.fillStyle = f === cur ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.09)'; rr(g, x, 68, 50, 56, 4); g.fill(); if (f === cur) { g.strokeStyle = A; g.lineWidth = 3; rr(g, x, 68, 50, 56, 4); g.stroke(); }
        const by = 108 - Math.abs(Math.sin((f / 3) * Math.PI + 0.3)) * 28, sq = f === 2 ? 1.25 : 1; g.fillStyle = A; g.globalAlpha = rev; g.beginPath(); g.ellipse(x + 25, by, 8 * sq, 8 / sq, 0, 0, 7); g.fill(); g.strokeStyle = 'rgba(255,255,255,0.4)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x + 8, 118); g.lineTo(x + 42, 118); g.stroke(); g.globalAlpha = 1; });
      g.restore(); const px = 150 + Math.sin(t * 3) * 6; g.save(); g.translate(px, 168); g.rotate(-0.8); g.fillStyle = '#fbbf24'; rr(g, -4, -26, 8, 40, 2); g.fill(); g.fillStyle = '#f8fafc'; g.beginPath(); g.moveTo(-4, 14); g.lineTo(4, 14); g.lineTo(0, 23); g.fill(); g.restore(); break; }
    case 'bread': {
      const gl = g.createRadialGradient(100, 120, 10, 100, 120, 100); gl.addColorStop(0, rgba('#fb923c', 0.4 + Math.sin(t * 3) * 0.04)); gl.addColorStop(1, rgba('#fb923c', 0)); g.fillStyle = gl; g.fillRect(0, 20, 200, 180);
      const k = grow(t, 0.05); g.save(); g.translate(100, 124); g.scale(k, k); g.translate(-100, -124); g.fillStyle = '#7c4a21'; rr(g, 20, 162, 160, 12, 5); g.fill(); shadow(g); const bg = g.createLinearGradient(30, 70, 170, 170); bg.addColorStop(0, '#e0b06a'); bg.addColorStop(1, '#a8692a'); g.fillStyle = bg; g.beginPath(); g.ellipse(100, 128, 72, 46, 0, 0, 7); g.fill(); shadow(g, false);
      dash(g, new Path2D('M62 112 Q82 94 104 100'), 70, (t - 0.5) / 0.5, '#fbe9c6', 6); dash(g, new Path2D('M84 104 Q108 84 132 98'), 80, (t - 0.8) / 0.5, '#fbe9c6', 6); dash(g, new Path2D('M108 112 Q130 100 144 118'), 60, (t - 1.1) / 0.5, '#fbe9c6', 6);
      g.fillStyle = 'rgba(255,255,255,0.5)'; for (let i = 0; i < 7; i++) { g.beginPath(); g.arc(60 + i * 14, 140 + ((i * 7) % 12), 1.6, 0, 7); g.fill(); } g.restore();
      g.strokeStyle = '#d6b48a'; g.lineWidth = 3; g.lineCap = 'round'; g.beginPath(); g.moveTo(22, 168); g.quadraticCurveTo(14, 110, 24, 60); g.stroke(); for (let i = 0; i < 5; i++) { g.fillStyle = '#e9c46a'; g.save(); g.translate(22 + (i % 2 ? 5 : -5), 62 + i * 12); g.rotate(i % 2 ? 0.6 : -0.6); g.beginPath(); g.ellipse(0, 0, 3.4, 7, 0, 0, 7); g.fill(); g.restore(); }
      for (let c = 0; c < 3; c++) { const x0 = 80 + c * 20, p = new Path2D(); p.moveTo(x0, 84); p.bezierCurveTo(x0 - 10, 70, x0 + 10, 58, x0, 40); g.save(); g.globalAlpha = 0.5 * clamp((t - 1.2) / 0.5); g.setLineDash([12, 9]); g.lineDashOffset = -t * 30 - c * 8; g.strokeStyle = '#fff'; g.lineWidth = 3.5; g.lineCap = 'round'; g.stroke(p); g.restore(); } break; }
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
    case 'storefront': {
      const k = grow(t, 0.05); g.save(); g.globalAlpha = clamp(k * 1.5); g.translate(0, (1 - k) * 24); shadow(g);
      g.fillStyle = 'rgba(255,255,255,0.95)'; rr(g, 34, 84, 132, 88, 6); g.fill(); shadow(g, false);
      g.fillStyle = '#7a4a21'; rr(g, 84, 116, 32, 56, 4); g.fill(); g.fillStyle = '#ffe9b0'; rr(g, 44, 98, 30, 30, 4); g.fill(); rr(g, 126, 98, 30, 30, 4); g.fill();
      for (let i = 0; i < 6; i++) { g.fillStyle = i % 2 ? '#ffffff' : A; g.beginPath(); g.moveTo(26 + i * 24.6, 56); g.lineTo(26 + (i + 1) * 24.6, 56); g.lineTo(34 + (i + 1) * 22.5, 86); g.lineTo(34 + i * 22.5, 86); g.closePath(); g.fill(); }
      g.fillStyle = '#3a2410'; rr(g, 70, 36, 60, 18, 5); g.fill(); g.fillStyle = '#fff'; g.font = '700 12px system-ui'; g.textAlign = 'center'; g.fillText('ABIERTO', 100, 49);
      const by = 14 + Math.sin(t * 3) * 3 * clamp((t - 0.6) / 0.4); g.fillStyle = '#ef4444'; g.beginPath(); g.arc(166, by + 12, 12, Math.PI, 0); g.lineTo(166, by + 34); g.closePath(); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(166, by + 12, 4.5, 0, 7); g.fill(); g.restore(); return;
    }
    case 'roadmap': {
      const pts = [[30, 150], [78, 120], [122, 96], [168, 52]]; g.save(); g.lineCap = 'round';
      dash(g, new Path2D('M30 150 Q76 140 78 120 T122 96 T168 52'), 260, (t - 0.1) / 1.2, A, 6);
      pts.forEach(([x, y], i) => { const k = grow(t, 0.5 + i * 0.25); g.save(); g.translate(x, y); g.scale(k, k); shadow(g); g.fillStyle = '#fff'; rr(g, -22, -30, 44, 26, 6); g.fill(); shadow(g, false); g.fillStyle = i === 3 ? '#34d399' : A; g.fillRect(-15, -23, 22 + i * 3, 4); g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(-15, -15, 28, 3); g.beginPath(); g.arc(0, 4, 5, 0, 7); g.fillStyle = '#fff'; g.fill(); g.restore(); });
      g.restore(); return;
    }
    case 'door': {
      const k = grow(t, 0.05); g.save(); g.globalAlpha = clamp(k * 1.5); g.fillStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.moveTo(10, 190); g.lineTo(60, 120); g.lineTo(140, 120); g.lineTo(190, 190); g.closePath(); g.fill();
      const open = 0.35 + 0.15 * Math.sin(t * 1.4); const gl = g.createLinearGradient(100, 40, 100, 160); gl.addColorStop(0, 'rgba(255,230,150,0.95)'); gl.addColorStop(1, 'rgba(255,200,90,0.15)'); g.fillStyle = gl; rr(g, 66, 28, 68, 100, 4); g.fill();
      g.save(); g.beginPath(); g.moveTo(134, 28); g.lineTo(190, 190); g.lineTo(130, 190); g.closePath(); g.fillStyle = 'rgba(255,225,140,0.18)'; g.fill(); g.restore();
      g.fillStyle = '#2b2118'; g.beginPath(); g.moveTo(66, 28); g.lineTo(66 + 68 * (1 - open), 34); g.lineTo(66 + 68 * (1 - open), 124); g.lineTo(66, 128); g.closePath(); g.fill(); g.fillStyle = '#d4a017'; g.beginPath(); g.arc(66 + 68 * (1 - open) - 8, 80, 3.5, 0, 7); g.fill();
      g.strokeStyle = W; g.lineWidth = 5; g.lineJoin = 'round'; g.strokeRect(62, 24, 76, 108); g.restore(); return;
    }
    case 'badge': {
      const k = grow(t, 0.05); g.save(); g.translate(100, 100); g.scale(k, k); g.rotate(Math.sin(t * 1.2) * 0.04); shadow(g);
      const star = new Path2D(); for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2 - Math.PI / 2, r = i % 2 ? 56 : 84; star.lineTo(Math.cos(a) * r, Math.sin(a) * r); } star.closePath();
      const bg = g.createLinearGradient(-80, -80, 80, 80); bg.addColorStop(0, '#f4d36b'); bg.addColorStop(1, '#b8860b'); g.fillStyle = bg; g.fill(star); shadow(g, false);
      g.fillStyle = '#1e3a8a'; g.beginPath(); g.arc(0, 0, 40, 0, 7); g.fill(); g.strokeStyle = '#f4d36b'; g.lineWidth = 3; g.stroke(); g.fillStyle = '#f4d36b'; g.font = '800 17px system-ui'; g.textAlign = 'center'; g.fillText('POLICE', 0, -4); g.font = '700 10px system-ui'; g.fillText('★ ★ ★', 0, 14); g.restore(); return;
    }
    case 'files': {
      for (let i = 0; i < 3; i++) { const k = grow(t, 0.1 + i * 0.2); g.save(); g.translate(100 + (i - 1) * 8, 112 - i * 6 + (1 - k) * 40); g.rotate((i - 1) * 0.1); g.globalAlpha = clamp(k * 1.5); shadow(g); g.fillStyle = ['#e8c872', '#d9b45a', '#f1dc9a'][i]; rr(g, -56, -64, 112, 124, 6); g.fill(); shadow(g, false); g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(-56, -64, 38, 12); g.restore(); }
      const k2 = grow(t, 0.9); g.save(); g.translate(104, 96); g.rotate(-0.28); g.scale(k2, k2); g.strokeStyle = '#dc2626'; g.lineWidth = 5; g.strokeRect(-40, -14, 80, 28); g.fillStyle = '#dc2626'; g.font = '800 16px system-ui'; g.textAlign = 'center'; g.fillText('CONFIDENCIAL', 0, 6); g.restore(); return;
    }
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
    const padX = fs * 0.28, li0 = n; // la palabra resaltada (píldora) reserva su relleno a ambos lados para no pegarse a las vecinas
    const lw = ln.reduce((a, wd, j) => a + g.measureText(wd).width + (li0 + j === hi ? padX * 2 : 0), 0) + sp * (ln.length - 1); let cx = align === 'center' ? x - lw / 2 : x;
    ln.forEach((wd) => {
      if (n === hi) cx += padX;
      const idx = n++, k = spring(clamp((t - 0.08 - idx * 0.09) / 0.55)), ww = g.measureText(wd).width, cy = y + li * lh;
      g.save(); g.globalAlpha = clamp(k * 1.5); g.translate(cx + ww / 2, cy + (1 - k) * fs * 0.7); g.scale(0.82 + 0.18 * k, 0.82 + 0.18 * k); g.textAlign = 'center';
      if (idx === hi) { const padX = fs * 0.28, ph = fs * 1.02; g.shadowColor = 'rgba(0,0,0,0.35)'; g.shadowBlur = 16; g.shadowOffsetY = 6; g.fillStyle = pal.acc; rr(g, -ww / 2 - padX, -ph / 2, ww + padX * 2, ph, fs * 0.3); g.fill(); g.shadowColor = 'transparent'; g.fillStyle = '#0a0a14'; g.fillText(wd, 0, 2); }
      else { g.shadowColor = 'rgba(0,0,0,0.45)'; g.shadowBlur = 12; g.shadowOffsetY = 4; g.fillStyle = pal.txt; g.fillText(wd, 0, 2); }
      g.restore(); cx += ww + sp + (idx === hi ? padX : 0);
    });
  });
  return lines.length * lh;
}
function pill(g: CanvasRenderingContext2D, t: number, text: string, cx: number, cy: number, fs: number, delay: number, maxW: number) {
  if (!text.trim()) return; const k = spring(clamp((t - delay) / 0.6)); g.save(); g.globalAlpha = clamp(k * 1.5); g.translate(cx, cy + (1 - k) * fs); g.font = `700 ${fs}px "Inter",system-ui,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  let s = text; while (g.measureText(s).width > maxW && s.length > 6) s = s.slice(0, -2); if (s !== text) s += '…'; const w = g.measureText(s).width + fs * 1.6;
  g.fillStyle = 'rgba(255,255,255,0.16)'; g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 2; rr(g, -w / 2, -fs * 0.95, w, fs * 1.9, fs); g.fill(); g.stroke(); g.fillStyle = '#fff'; g.fillText(s, 0, 2); g.restore();
}

/** Ambiente de terror/suspense: niebla, haz de linterna que parpadea y viñeta que pulsa. */
function horror(g: CanvasRenderingContext2D, w: number, h: number, t: number) {
  const M = Math.max(w, h), flick = 0.85 + 0.15 * Math.sin(t * 23) * Math.sin(t * 3.1) + (Math.sin(t * 1.7) > 0.96 ? -0.4 : 0);
  for (let i = 0; i < 3; i++) { const x = ((t * 14 + i * w * 0.4) % (w * 1.4)) - w * 0.2, y = h * (0.3 + i * 0.22); const fg = g.createRadialGradient(x, y, 0, x, y, M * 0.35); fg.addColorStop(0, 'rgba(200,210,225,0.10)'); fg.addColorStop(1, 'rgba(200,210,225,0)'); g.fillStyle = fg; g.fillRect(0, 0, w, h); }
  g.save(); g.translate(w * 0.06, h * 0.78); g.rotate(-0.55); const bg = g.createLinearGradient(0, 0, M * 0.9, 0); bg.addColorStop(0, `rgba(255,236,170,${0.32 * flick})`); bg.addColorStop(1, 'rgba(255,236,170,0)'); g.fillStyle = bg; g.beginPath(); g.moveTo(0, -4); g.lineTo(M * 0.9, -M * 0.2); g.lineTo(M * 0.9, M * 0.2); g.lineTo(0, 4); g.closePath(); g.fill(); g.restore();
  const pulse = 0.55 + 0.12 * Math.sin(t * 2.2), vg = g.createRadialGradient(w / 2, h / 2, M * 0.2, w / 2, h / 2, M * 0.75); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, `rgba(0,0,0,${pulse})`); g.fillStyle = vg; g.fillRect(0, 0, w, h);
}

// ------------------------------------------------------------------ Escena completa
export interface MotionScene { title: string; sub?: string; text?: string; kw?: string; art?: string; pose?: string; prop?: string; cstyle?: string; characters?: import('./characters').CharacterDesign[]; backdropType?: string; speechBubble?: string | null; fiction?: boolean; mood?: string }
export interface MotionOpts { pal: Palette; idx: number; total: number; cam?: import('./cinema').Cam }
/** Dibuja un fotograma de la escena en el instante t (segundos desde el inicio de la escena). */
export function drawMotionScene(g: CanvasRenderingContext2D, w: number, h: number, t: number, d: number, s: MotionScene, o: MotionOpts) {
  const u = Math.min(w, h) / 1080, portrait = h >= w * 0.95, txt = `${s.title} ${s.text ?? ''} ${s.kw ?? ''}`, bd = isBackdrop(s.backdropType) ? s.backdropType : inferBackdrop(txt, s.mood, o.idx), a = pickArt(txt, o.idx, s.art, !!s.fiction, bd);
  g.save(); if (o.cam) camApply(g, w, h, o.cam); else { const zoom = 1 + 0.05 * clamp(t / Math.max(d, 1)); g.translate(w / 2, h / 2); g.scale(zoom, zoom); g.translate(-w / 2, -h / 2); } // cámara dirigida (push_in/pan/shake) o Ken Burns suave
  background(g, w, h, t, o.pal, o.idx * 2.1); drawBackdrop(g, w, h, t, bd, o.idx + 1); g.fillStyle = rgba(o.pal.acc, 0.07); g.fillRect(0, 0, w, h);
  if (o.pal.n === 'Niebla') horror(g, w, h, t);
  const defPose: Pose[] = ['explaining', 'surprised', 'intrigued', 'investigating', 'action'];
  let pose: Pose = isPose(s.pose) ? s.pose : defPose[o.idx % defPose.length]; if (o.cam?.shot === 'confrontation_two_shot' && (s.characters?.length ?? 0) >= 1) pose = 'dialogue'; else if (o.cam?.shot === 'dramatic_closeup' && pose === 'dialogue') pose = 'explaining';
  const ea = o.cam ? enterDx(t, o.cam.enter, w) : 0, eb = o.cam ? enterDx(t, o.cam.enter === 'left' ? 'right' : o.cam.enter === 'right' ? 'left' : 'none', w) : 0;
  const hp = (s.characters?.[0]?.heldProp || '').toLowerCase(); const heldProp: Prop = /linterna|flash/.test(hp) ? 'flashlight' : /lupa|magnif/.test(hp) ? 'magnifier' : /libro|book/.test(hp) ? 'book' : /mando|control/.test(hp) ? 'controller' : /probeta|beaker/.test(hp) ? 'beaker' : /caf[eé]|taza/.test(hp) ? 'coffee' : /paraguas|umbrella/.test(hp) ? 'umbrella' : /trofeo/.test(hp) ? 'trophy' : 'none';
  const prop: Prop = isProp(s.prop) && s.prop !== 'none' ? s.prop : heldProp;
  const cst: CharStyle = isStyle(s.cstyle) ? s.cstyle : styleFor(`${s.title} ${s.text ?? ''} ${s.kw ?? ''}`);
  const speak = s.text && t > 0.35 && t < d - 0.25 ? 1 : 0;
  const side = portrait ? Math.min(w * 0.42, h * 0.23) : Math.min(h * 0.4, w * 0.2), sc = side / 200;
  // Cajas sin solape: personaje (columna izquierda), tarjeta/ilustración (derecha arriba) y objeto flotante (derecha abajo)
  const ax = portrait ? w * 0.76 : w * 0.86, ay = portrait ? h * 0.40 : h * 0.3;
  const propBox: [number, number, number] = portrait ? [w * 0.77, h * 0.585, Math.min(w * 0.3, h * 0.15)] : [w * 0.86, h * 0.68, Math.min(h * 0.3, w * 0.16)];
  if (pose !== 'dialogue') { g.save(); g.lineCap = 'round'; if (isSceneArt(a)) { const s2 = side * (portrait ? 1.3 : 1.15); g.translate(ax - s2 / 2 - (portrait ? w * 0.04 : 0), ay - s2 / 2); g.scale(s2 / 200, s2 / 200); drawSceneArtFramed(g, a, t, Math.min(1, t / 0.6)); } else { g.globalAlpha = 0.95; g.translate(ax - side / 2, ay - side / 2); g.scale(sc, sc); art(g, a as BaseArt, t, o.pal); } g.restore(); }
  // personajes editoriales
  const CH = portrait ? Math.min(h * 0.48, w * 0.72) : h * 0.7, feet = portrait ? h * 0.73 : h * 0.92;
  if (pose === 'dialogue') {
    const CH2 = portrait ? Math.min(h * 0.4, w * 0.6) : h * 0.62, x1 = portrait ? w * 0.26 : w * 0.56, x2 = portrait ? w * 0.74 : w * 0.88, who = Math.sin(t * 1.3) > 0;
    drawCharacter(g, x1 + ea, feet, CH2, t, 'dialogue', { pal: o.pal, speak: speak && who ? 1 : 0, prop: 'none', style: cst, design: s.characters?.[0], variant: o.idx, bubble: who ? s.speechBubble ?? null : null });
    drawCharacter(g, x2 + eb, feet, CH2, t, 'dialogue', { pal: o.pal, speak: speak && !who ? 1 : 0, prop: 'none', style: cst === 'casual' ? 'hoodie' : 'casual', design: s.characters?.[1] ?? s.characters?.[0], variant: o.idx + 2, mirror: true, delay: 0.25, alt: true, bubble: null });
    if (prop !== 'none') drawProp(g, prop, (x1 + x2) / 2, feet - CH2 * 0.62 + Math.sin(t * 2) * CH2 * 0.02, CH2 * 0.42, t, o.pal, false);
  } else {
    drawCharacter(g, (portrait ? w * 0.28 : w * 0.58) + ea, feet, CH, t, pose, { pal: o.pal, speak, prop, propAt: propBox, style: cst, design: s.characters?.[0], variant: o.idx, bubble: s.speechBubble ?? null, thought: pose === 'intrigued' });
  }
  g.restore(); g.save(); // titulares y marcadores fuera de la cámara (no se recortan con el zoom)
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
    void acc;
  } else { drawA(); g.save(); g.globalAlpha = e; drawB(); g.restore(); }
}

/** Miniatura estática (dataURL) de una escena para los selectores visuales. */
export function motionThumb(s: MotionScene, pal: Palette, w = 180, h = 320, t = 1.8): string {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); if (!g) return '';
  drawMotionScene(g, w, h, t, 4, s, { pal, idx: 0, total: 5 }); return c.toDataURL('image/jpeg', 0.8);
}
