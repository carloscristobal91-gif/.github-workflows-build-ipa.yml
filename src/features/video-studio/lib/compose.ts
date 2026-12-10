// Acabado de estudio sobre metraje real: Ken Burns, transiciones, color grading, viñeteo, grano y subtítulos estilo CapCut.
import { ApiError } from './log';
import type { Ratio } from './providers';

type C = CanvasRenderingContext2D;
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ease = (x: number) => { x = clamp(x); return x * x * (3 - 2 * x); };

export interface Visual {
  kind: 'video' | 'image'; el: HTMLVideoElement | ImageBitmap | HTMLImageElement; engine: string; w: number; h: number; url?: string; dispose: () => void;
}

/** Convierte el Blob descargado en un elemento dibujable. crossOrigin anónimo + blob URL ⇒ el canvas nunca queda "tainted". */
export async function loadVisual(blob: Blob, engine: string, kindHint?: 'video' | 'image'): Promise<Visual> {
  const isVideo = kindHint ? kindHint === 'video' : blob.type.startsWith('video');
  if (isVideo) {
    const url = URL.createObjectURL(blob); const v = document.createElement('video');
    v.crossOrigin = 'anonymous'; v.muted = true; v.loop = true; v.playsInline = true; v.preload = 'auto'; v.setAttribute('playsinline', ''); v.src = url;
    try {
      await new Promise<void>((res, rej) => {
        const t = setTimeout(() => rej(new ApiError('codec', 'El clip no cargó en 25 s (códec no soportado o archivo corrupto)')), 25000);
        v.onloadeddata = () => { clearTimeout(t); res(); };
        v.onerror = () => { clearTimeout(t); rej(new ApiError('codec', `El WebView no puede decodificar este vídeo (${blob.type || 'tipo desconocido'}, MEDIA_ERR ${v.error?.code ?? '?'})`)); };
      });
    } catch (e) { URL.revokeObjectURL(url); throw e; }
    return { kind: 'video', el: v, engine, w: v.videoWidth, h: v.videoHeight, url, dispose: () => { v.pause(); v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url); } };
  }
  try {
    const bm = await createImageBitmap(blob);
    return { kind: 'image', el: bm, engine, w: bm.width, h: bm.height, dispose: () => bm.close() };
  } catch {
    const url = URL.createObjectURL(blob); const im = new Image(); im.crossOrigin = 'anonymous';
    await new Promise<void>((res, rej) => { im.onload = () => res(); im.onerror = () => rej(new ApiError('codec', 'No se pudo decodificar la imagen')); im.src = url; });
    return { kind: 'image', el: im, engine, w: im.naturalWidth, h: im.naturalHeight, url, dispose: () => URL.revokeObjectURL(url) };
  }
}

// ---------------------------------------------------------------- Color grading
export type GradeId = 'none' | 'cine' | 'doc' | 'moody' | 'vivid';
export const GRADES: { id: GradeId; label: string }[] = [{ id: 'cine', label: 'Cine' }, { id: 'doc', label: 'Documental' }, { id: 'moody', label: 'Moody' }, { id: 'vivid', label: 'Vibrante' }, { id: 'none', label: 'Sin grading' }];
const FILTER: Record<GradeId, string> = {
  none: '', cine: 'contrast(1.12) saturate(1.1) sepia(0.1) hue-rotate(-6deg)', doc: 'contrast(1.05) saturate(0.82) brightness(1.02)',
  moody: 'brightness(0.86) contrast(1.22) saturate(0.78)', vivid: 'saturate(1.4) contrast(1.1) brightness(1.04)',
};
let filterOK: boolean | null = null;
const canFilter = (g: C) => (filterOK ??= 'filter' in g);

/** Dibuja `el` recortado a cobertura total con zoom/paneo (Ken Burns). */
export function drawCover(g: C, W: number, H: number, el: CanvasImageSource, sw: number, sh: number, zoom = 1, px = 0, py = 0, alpha = 1, extraFilter = '', grade: GradeId = 'none') {
  if (!sw || !sh) return;
  const k = Math.max(W / sw, H / sh) * zoom; const dw = sw * k, dh = sh * k;
  const ox = (W - dw) / 2 + px * (dw - W) / 2, oy = (H - dh) / 2 + py * (dh - H) / 2;
  g.save(); g.globalAlpha = alpha;
  if (canFilter(g)) g.filter = [FILTER[grade], extraFilter].filter(Boolean).join(' ') || 'none';
  try { g.drawImage(el, ox, oy, dw, dh); } catch { /* fotograma aún no listo */ }
  g.restore();
}
/** Movimiento de cámara suave por escena: alterna zoom-in, zoom-out y paneos. */
export function kenBurns(i: number, p: number) {
  const e = ease(p); const m = i % 4;
  if (m === 0) return { zoom: 1.04 + 0.12 * e, px: 0, py: 0 };
  if (m === 1) return { zoom: 1.16 - 0.12 * e, px: 0, py: 0 };
  if (m === 2) return { zoom: 1.12, px: -0.8 + 1.6 * e, py: 0.1 };
  return { zoom: 1.12, px: 0.8 - 1.6 * e, py: -0.1 };
}

// ---------------------------------------------------------------- Acabado
const vigCache = new Map<string, HTMLCanvasElement>(); let grain: HTMLCanvasElement | null = null;
function vignette(W: number, H: number, strength: number) {
  const key = `${W}x${H}x${strength}`; let c = vigCache.get(key);
  if (!c) {
    c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d')!;
    const r = x.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.hypot(W, H) * 0.55);
    r.addColorStop(0, 'rgba(0,0,0,0)'); r.addColorStop(1, `rgba(0,0,0,${strength})`); x.fillStyle = r; x.fillRect(0, 0, W, H); vigCache.set(key, c);
  }
  return c;
}
function grainTile() {
  if (grain) return grain; grain = document.createElement('canvas'); grain.width = grain.height = 160; const x = grain.getContext('2d')!; const d = x.createImageData(160, 160);
  for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; } x.putImageData(d, 0, 0); return grain;
}
export function finish(g: C, W: number, H: number, grade: GradeId, frameNo: number) {
  g.save();
  if (grade === 'cine') { // teal en sombras / naranja en luces (soft-light)
    g.globalCompositeOperation = 'soft-light'; const l = g.createLinearGradient(0, 0, 0, H); l.addColorStop(0, 'rgba(20,110,140,.40)'); l.addColorStop(1, 'rgba(255,150,70,.34)'); g.fillStyle = l; g.fillRect(0, 0, W, H);
  } else if (grade === 'moody') { g.globalCompositeOperation = 'multiply'; g.fillStyle = 'rgba(70,90,140,.30)'; g.fillRect(0, 0, W, H); }
  else if (grade === 'doc') { g.globalCompositeOperation = 'soft-light'; g.fillStyle = 'rgba(200,190,170,.18)'; g.fillRect(0, 0, W, H); }
  g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  if (grade !== 'none') g.drawImage(vignette(W, H, grade === 'moody' ? 0.7 : 0.45), 0, 0);
  if (grade !== 'none') { // grano fílmico sutil
    g.globalCompositeOperation = 'overlay'; g.globalAlpha = grade === 'doc' ? 0.05 : 0.09; const t = grainTile(); const ox = (frameNo * 37) % 160, oy = (frameNo * 91) % 160;
    for (let x = -ox; x < W; x += 160) for (let y = -oy; y < H; y += 160) g.drawImage(t, x, y);
  }
  g.restore();
}

/** Transición entre escenas: 'cross' = fundido encadenado, 'zoom' = zoom con desenfoque. p∈[0,1] */
export function transition(g: C, W: number, H: number, kind: 'cross' | 'zoom', p: number, drawPrev: (o: { zoomMul: number; blur: number; alpha: number }) => void, drawCur: (o: { zoomMul: number; blur: number; alpha: number }) => void) {
  const e = ease(p);
  if (kind === 'cross') { drawPrev({ zoomMul: 1, blur: 0, alpha: 1 }); drawCur({ zoomMul: 1, blur: 0, alpha: e }); }
  else {
    drawPrev({ zoomMul: 1 + 0.35 * e, blur: 14 * e, alpha: 1 });
    drawCur({ zoomMul: 1.3 - 0.3 * e, blur: 14 * (1 - e), alpha: e });
  }
  void W; void H;
}

// ---------------------------------------------------------------- Subtítulos estilo CapCut
const FONT = 'Inter, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
/** Muestra un grupo de palabras, con la activa resaltada (pop). Contorno grueso + sombra. */
export function popCaption(g: C, W: number, H: number, words: string[], active: number, pop: number, yFrac = 0.74, hi = '#FACC15', pill?: { bg: string; ink: string; acc: string; accInk: string }) {
  if (!words.length) return;
  const base = Math.round(Math.min(W, H) * (W < H ? 0.085 : 0.075)); g.save(); g.textAlign = 'left'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.miterLimit = 2;
  g.font = `900 ${base}px ${FONT}`; const sp = Math.max(g.measureText(' ').width, base * 0.3); const maxW = W * 0.86; words = words.map((w) => w.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const raw = words.map((w) => g.measureText(w.toUpperCase()).width);
  const wd = raw.map((w) => w * 1.12 + base * 0.16); // hueco reservado: la palabra activa crece (pop) y el contorno ocupa espacio, así nunca se pegan
  const lines: number[][] = [[]]; let lw = 0;
  wd.forEach((w, i) => { if (lw + w > maxW && lines[lines.length - 1].length) { lines.push([]); lw = 0; } lines[lines.length - 1].push(i); lw += w + sp; });
  const lh = base * 1.22; const y0 = H * yFrac - ((lines.length - 1) * lh) / 2;
  if (pill) lines.forEach((ln, li) => { const tw = ln.reduce((a, i) => a + wd[i], 0) + sp * (ln.length - 1), y = y0 + li * lh; g.fillStyle = pill.bg; g.beginPath(); g.roundRect((W - tw) / 2 - base * 0.5, y - base * 0.78, tw + base, base * 1.56, base * 0.42); g.fill(); });
  lines.forEach((ln, li) => {
    const tw = ln.reduce((a, i) => a + wd[i], 0) + sp * (ln.length - 1); let x = (W - tw) / 2; const y = y0 + li * lh;
    ln.forEach((i) => {
      const isA = i === active; const sc = isA ? 1 + 0.1 * Math.sin(clamp(pop) * Math.PI * 0.9 + 0.2) : 1; const txt = words[i].toUpperCase(); const cx = x + wd[i] / 2; const tx = cx - raw[i] / 2;
      g.save(); g.translate(cx, y); g.scale(sc, sc); g.translate(-cx, -y);
      if (pill) { if (isA) { g.fillStyle = pill.acc; g.beginPath(); g.roundRect(tx - base * 0.22, y - base * 0.6, raw[i] + base * 0.44, base * 1.2, base * 0.3); g.fill(); } g.fillStyle = isA ? pill.accInk : pill.ink; g.fillText(txt, tx, y); g.restore(); x += wd[i] + sp; return; }
      g.shadowColor = 'rgba(0,0,0,.65)'; g.shadowBlur = base * 0.18; g.shadowOffsetY = base * 0.07;
      g.lineWidth = base * 0.2; g.strokeStyle = '#000'; g.strokeText(txt, tx, y); g.shadowColor = 'transparent';
      g.fillStyle = isA ? hi : '#fff'; g.fillText(txt, tx, y); g.restore(); x += wd[i] + sp;
    });
  });
  g.restore();
}
/** Calcula, para un instante lt de una escena de duración d, el grupo de palabras visible y la palabra activa (temporizado por longitud de palabra). */
/** Resalta palabra a palabra según la proporción real de la locución (tiempo transcurrido / duración de voz) ponderada por longitud de palabra. */
export function captionAt(text: string, lt: number, d: number, lead = 0.25, voiceDur?: number) {
  const ws = text.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean); if (!ws.length) return null;
  const len = ws.map((w) => w.length + 1), tot = len.reduce((a, b) => a + b, 0); const span = Math.max(0.5, voiceDur && voiceDur > 0.2 ? voiceDur : d - lead - 0.45);
  let acc = 0; const starts = len.map((l) => { const s = acc; acc += l; return lead + (s / tot) * span; });
  let ai = 0; for (let i = 0; i < ws.length; i++) if (lt >= starts[i]) ai = i;
  const G = 4, gs = Math.floor(ai / G) * G; const t0 = starts[ai]; const pop = clamp((lt - t0) / 0.22);
  return { words: ws.slice(gs, gs + G), active: ai - gs, pop };
}

export const ratioOf = (a: string): Ratio => (a === '16:9' ? '16:9' : a === '1:1' ? '1:1' : '9:16');
