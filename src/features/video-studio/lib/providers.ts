// Proveedores reales de vídeo/imagen: Fal.ai (cola + polling), Replicate (polling), Pexels y Pixabay (metraje real).
import { Capacitor, CapacitorHttp } from '@capacitor/core';
import { ApiError, httpKind, logAdd } from './log';
import { getSettings } from './settings';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const native = () => Capacitor.isNativePlatform();

async function bodyText(r: Response) { try { return (await r.text()).slice(0, 300); } catch { return ''; } }

/** fetch con timeout y errores clasificados. */
export async function http(provider: string, url: string, init: RequestInit = {}, timeoutMs = 30000): Promise<Response> {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), timeoutMs); let r: Response;
  try { r = await fetch(url, { ...init, signal: ctl.signal }); }
  catch (e: any) {
    if (e?.name === 'AbortError') throw new ApiError('timeout', `${provider}: sin respuesta en ${Math.round(timeoutMs / 1000)} s`, undefined, provider);
    throw new ApiError('network', `${provider}: ${e?.message || 'Failed to fetch'} (red o CORS)`, undefined, provider);
  } finally { clearTimeout(t); }
  if (!r.ok) { const txt = await bodyText(r); throw new ApiError(httpKind(r.status), `${provider} HTTP ${r.status}: ${txt}`, r.status, provider); }
  return r;
}

/** JSON hacia APIs sin CORS (Replicate): en Android usa el cliente HTTP nativo de Capacitor. */
async function jsonCall(provider: string, url: string, method: string, headers: Record<string, string>, body?: unknown): Promise<any> {
  if (native()) {
    let r;
    try { r = await CapacitorHttp.request({ url, method, headers: { 'Content-Type': 'application/json', ...headers }, data: body, connectTimeout: 20000, readTimeout: 60000 }); }
    catch (e: any) { throw new ApiError('network', `${provider}: ${e?.message || 'sin conexión'}`, undefined, provider); }
    if (r.status >= 400) throw new ApiError(httpKind(r.status), `${provider} HTTP ${r.status}: ${JSON.stringify(r.data).slice(0, 300)}`, r.status, provider);
    return r.data;
  }
  const r = await http(provider, url, { method, headers: { 'Content-Type': 'application/json', ...headers }, body: body ? JSON.stringify(body) : undefined });
  return r.json();
}

/** Descarga un recurso a Blob (para evitar canvas contaminado y poder liberar con revokeObjectURL). */
export async function downloadBlob(url: string, provider = 'descarga', timeoutMs = 120000): Promise<Blob> {
  try { const r = await http(provider, url, { mode: 'cors' }, timeoutMs); const b = await r.blob(); if (!b.size) throw new ApiError('empty', `${provider}: archivo vacío`, undefined, provider); return b; }
  catch (e: any) {
    if (!native()) throw e instanceof ApiError && e.kind === 'network' ? new ApiError('cors', `${provider}: el servidor no permite CORS para ${new URL(url).host}`, undefined, provider) : e;
    logAdd('warn', 'red', `${provider}: fetch falló (${e.message}); reintento con cliente nativo`);
    const r = await CapacitorHttp.request({ url, method: 'GET', responseType: 'blob', readTimeout: timeoutMs, connectTimeout: 20000 });
    if (r.status >= 400) throw new ApiError(httpKind(r.status), `${provider} HTTP ${r.status} al descargar`, r.status, provider);
    const bin = atob(String(r.data)); const u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return new Blob([u8], { type: String(r.headers?.['Content-Type'] ?? r.headers?.['content-type'] ?? 'video/mp4') });
  }
}

// ---------------------------------------------------------------- Fal.ai
export const FAL_VIDEO_PRESETS = [
  { label: 'Kling 1.6', t2v: 'fal-ai/kling-video/v1.6/standard/text-to-video', i2v: 'fal-ai/kling-video/v1.6/standard/image-to-video' },
  { label: 'Wan 2.1', t2v: 'fal-ai/wan-t2v', i2v: 'fal-ai/wan-i2v' },
  { label: 'Luma Dream Machine', t2v: 'fal-ai/luma-dream-machine', i2v: 'fal-ai/luma-dream-machine/image-to-video' },
];
export const REP_VIDEO_PRESETS = [
  { label: 'Kling 1.6', model: 'kwaivgi/kling-v1.6-standard' },
  { label: 'Wan 2.1 480p', model: 'wavespeedai/wan-2.1-t2v-480p' },
  { label: 'Luma Ray', model: 'luma/ray' },
];
export type Ratio = '9:16' | '16:9' | '1:1';

export async function falRun(model: string, input: Record<string, unknown>, onStatus?: (s: string) => void, maxMs = 12 * 60000): Promise<any> {
  const key = getSettings().falKey; if (!key) throw new ApiError('nokey', 'Falta clave Fal.ai', undefined, 'Fal.ai');
  const H = { 'Content-Type': 'application/json', Authorization: `Key ${key}` };
  const sub = await (await http('Fal.ai', `https://queue.fal.run/${model}`, { method: 'POST', headers: H, body: JSON.stringify(input) })).json();
  const statusUrl = sub.status_url ?? `https://queue.fal.run/${model}/requests/${sub.request_id}/status`;
  const respUrl = sub.response_url ?? `https://queue.fal.run/${model}/requests/${sub.request_id}`;
  logAdd('info', 'red', `Fal.ai: petición en cola (${sub.request_id ?? '?'}) · ${model}`, 'IA Cloud');
  const t0 = Date.now(); let last = '';
  for (;;) {
    if (Date.now() - t0 > maxMs) throw new ApiError('timeout', 'Fal.ai: la generación superó el tiempo máximo', undefined, 'Fal.ai');
    const st = await (await http('Fal.ai', statusUrl + '?logs=1', { headers: H })).json();
    const s = `${st.status}${st.queue_position != null ? ` · cola ${st.queue_position}` : ''}`;
    if (s !== last) { last = s; onStatus?.(s); }
    if (st.status === 'COMPLETED') break;
    if (st.status === 'FAILED' || st.error) throw new ApiError('server', `Fal.ai: ${st.error ?? 'generación fallida'}`, undefined, 'Fal.ai');
    await sleep(3000);
  }
  return (await http('Fal.ai', respUrl, { headers: H }, 60000)).json();
}
const ratioSize = (r: Ratio) => (r === '9:16' ? 'portrait_16_9' : r === '16:9' ? 'landscape_16_9' : 'square_hd');
const outUrl = (d: any): string | undefined => d?.video?.url ?? d?.videos?.[0]?.url ?? d?.images?.[0]?.url ?? d?.image?.url ?? d?.output?.[0] ?? (typeof d?.output === 'string' ? d.output : undefined);

export async function falImage(prompt: string, ratio: Ratio, onStatus?: (s: string) => void): Promise<string> {
  const s = getSettings(); const d = await falRun(s.falImageModel, { prompt, image_size: ratioSize(ratio), num_inference_steps: /schnell/.test(s.falImageModel) ? 4 : 28, num_images: 1 }, onStatus);
  const u = outUrl(d); if (!u) throw new ApiError('empty', 'Fal.ai no devolvió imagen', undefined, 'Fal.ai'); return u;
}
export async function falVideo(prompt: string, ratio: Ratio, imageUrl?: string, onStatus?: (s: string) => void): Promise<string> {
  const s = getSettings(); const model = imageUrl ? s.falI2VModel : s.falVideoModel; const input: Record<string, unknown> = { prompt, aspect_ratio: ratio };
  if (/kling/.test(model)) { input.duration = '5'; input.negative_prompt = 'blur, distort, low quality, watermark'; }
  if (/wan/.test(model)) { input.resolution = '480p'; input.num_frames = 81; }
  if (/luma/.test(model)) { input.loop = false; }
  if (imageUrl) input.image_url = imageUrl;
  const d = await falRun(model, input, onStatus); const u = outUrl(d); if (!u) throw new ApiError('empty', 'Fal.ai no devolvió vídeo', undefined, 'Fal.ai'); return u;
}

// ---------------------------------------------------------------- Replicate
export async function replicateRun(model: string, input: Record<string, unknown>, onStatus?: (s: string) => void, maxMs = 12 * 60000): Promise<string> {
  const key = getSettings().replicateKey; if (!key) throw new ApiError('nokey', 'Falta clave Replicate', undefined, 'Replicate');
  const H = { Authorization: `Bearer ${key}` };
  const isVer = model.includes(':');
  const pred = await jsonCall('Replicate', isVer ? 'https://api.replicate.com/v1/predictions' : `https://api.replicate.com/v1/models/${model}/predictions`, 'POST', H, isVer ? { version: model.split(':')[1], input } : { input });
  logAdd('info', 'red', `Replicate: predicción ${pred.id} · ${model}`, 'IA Cloud');
  const t0 = Date.now(); let p = pred; let last = '';
  while (p.status !== 'succeeded') {
    if (p.status === 'failed' || p.status === 'canceled') throw new ApiError('server', `Replicate: ${p.error ?? p.status}`, undefined, 'Replicate');
    if (Date.now() - t0 > maxMs) throw new ApiError('timeout', 'Replicate: tiempo máximo superado', undefined, 'Replicate');
    await sleep(3000); p = await jsonCall('Replicate', p.urls?.get ?? `https://api.replicate.com/v1/predictions/${p.id}`, 'GET', H);
    if (p.status !== last) { last = p.status; onStatus?.(p.status); }
  }
  const o = Array.isArray(p.output) ? p.output[0] : p.output; const u = typeof o === 'string' ? o : o?.url;
  if (!u) throw new ApiError('empty', 'Replicate no devolvió salida', undefined, 'Replicate'); return u;
}

const repImgField = (m: string) => (/kling|luma|ray/.test(m) ? 'start_image' : /minimax|hailuo/.test(m) ? 'first_frame_image' : 'image');
const toDataUri = (b: Blob) => new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => rej(r.error); r.readAsDataURL(b); });
/** Estilo real por IA: estiliza un fotograma (FLUX img2img en Fal) y lo anima con un modelo image-to-video (Kling / Wan / Luma). */
export async function aiStyleClip(frame: Blob, prompt: string, ratio: Ratio, strength: number, onStatus?: (s: string) => void): Promise<{ url: string; engine: string }> {
  const s = getSettings(); const data = await toDataUri(frame);
  if (s.aiProvider === 'replicate') {
    const m = s.repVideoModel; const u = await replicateRun(m, { prompt, [repImgField(m)]: data, aspect_ratio: ratio }, onStatus); return { url: u, engine: `IA Cloud · Replicate ${m.split('/')[1] ?? m} (img→vídeo)` };
  }
  onStatus?.('estilizando fotograma');
  const d = await falRun('fal-ai/flux/dev/image-to-image', { image_url: data, prompt, strength: Math.min(0.95, Math.max(0.2, strength)), num_inference_steps: 28 }, (x) => onStatus?.('imagen ' + x));
  const img = outUrl(d); if (!img) throw new ApiError('empty', 'Fal.ai no devolvió el fotograma estilizado', undefined, 'Fal.ai');
  return { url: await falVideo(prompt, ratio, img, (x) => onStatus?.('vídeo ' + x)), engine: `IA Cloud · Fal ${s.falI2VModel.split('/').slice(1, 2).join('')} (img→vídeo)` };
}
export { outUrl as falOutUrl };

// ---------------------------------------------------------------- Selección unificada de IA
/** Genera un clip de vídeo con el proveedor IA elegido (text-to-video o image-to-video). Devuelve la URL del resultado. */
export async function aiVideoClip(prompt: string, ratio: Ratio, onStatus?: (s: string) => void): Promise<{ url: string; engine: string }> {
  const s = getSettings();
  if (s.aiProvider === 'replicate') {
    const model = s.repVideoModel;
    if (s.aiMode === 'i2v') {
      const img = await replicateRun(s.repImageModel, { prompt, aspect_ratio: ratio }, (x) => onStatus?.('imagen ' + x));
      return { url: await replicateRun(model, { prompt, [repImgField(model)]: img, aspect_ratio: ratio }, (x) => onStatus?.('vídeo ' + x)), engine: `IA Cloud · Replicate ${model.split('/')[1] ?? model} (img→vídeo)` };
    }
    return { url: await replicateRun(model, { prompt, aspect_ratio: ratio, duration: 5 }, onStatus), engine: `IA Cloud · Replicate ${model.split('/')[1] ?? model}` };
  }
  if (s.aiMode === 'i2v') { const img = await falImage(prompt, ratio, (x) => onStatus?.('imagen ' + x)); return { url: await falVideo(prompt, ratio, img, (x) => onStatus?.('vídeo ' + x)), engine: `IA Cloud · Fal ${s.falI2VModel.split('/').slice(-3, -1).join('/')} (img→vídeo)` }; }
  return { url: await falVideo(prompt, ratio, undefined, onStatus), engine: `IA Cloud · Fal ${s.falVideoModel.split('/').slice(1, 2).join('')}` };
}
/** Imagen fotorrealista por IA (Flux). */
export async function aiImage(prompt: string, ratio: Ratio, onStatus?: (s: string) => void): Promise<{ url: string; engine: string }> {
  const s = getSettings();
  if (s.aiProvider === 'replicate') return { url: await replicateRun(s.repImageModel, { prompt, aspect_ratio: ratio, output_format: 'jpg' }, onStatus), engine: 'IA Cloud · Replicate Flux' };
  return { url: await falImage(prompt, ratio, onStatus), engine: 'IA Cloud · Fal Flux' };
}

// ---------------------------------------------------------------- Pexels / Pixabay
export interface StockHit { url: string; kind: 'video' | 'image'; engine: string; credit?: string }
const orient = (r: Ratio) => (r === '9:16' ? 'portrait' : r === '16:9' ? 'landscape' : 'square');
const targetW = (r: Ratio) => (r === '9:16' ? 720 : r === '16:9' ? 1280 : 960);

/** Modo oscuro: cuando la escena pide noche, niebla o suspense, se descartan clips soleados/alegres y se añade ambiente oscuro a la búsqueda. */
let stockDark = false; export const setStockDark = (on: boolean) => { stockDark = on; };
export const BRIGHT_TAGS = /sunny|sunshine|summer|beach|bright|sunset|holiday|party|happy|smile|colorful|flowers?|blue sky|verano|playa|soleado/i;
const darkQ = (q: string) => (stockDark && !/dark|night|fog|noche|niebla/i.test(q) ? `${q} dark night fog` : q);
export async function pexelsVideo(q: string, ratio: Ratio, skip = 0): Promise<StockHit | null> {
  const key = getSettings().pexelsKey; if (!key) throw new ApiError('nokey', 'Falta clave Pexels', undefined, 'Pexels');
  const d = await (await http('Pexels', `https://api.pexels.com/videos/search?query=${encodeURIComponent(darkQ(q))}&orientation=${orient(ratio)}&size=medium&per_page=12`, { headers: { Authorization: key } })).json();
  const vids = (d.videos ?? []).filter((v: any) => v.duration >= 3 && !(stockDark && BRIGHT_TAGS.test(String(v.url ?? '')))).slice(skip);
  for (const v of vids) {
    const files = (v.video_files ?? []).filter((f: any) => f.file_type === 'video/mp4' && f.width && f.height);
    // HD razonable: el más cercano al ancho objetivo (prefiere ≥ objetivo, ≤1080 para no saturar la RAM)
    const side = (f: any) => (ratio === '16:9' ? f.width : Math.min(f.width, f.height));
    const ok = files.filter((f: any) => side(f) >= targetW(ratio) * (ratio === '16:9' ? 1 : 0.9) && side(f) <= 1920).sort((a: any, b: any) => side(a) - side(b));
    const f = ok[0] ?? files.sort((a: any, b: any) => side(b) - side(a))[0]; if (f?.link) return { url: f.link, kind: 'video', engine: `Pexels HD ${f.width}×${f.height}`, credit: v.user?.name };
  }
  return null;
}
export async function pexelsPhoto(q: string, ratio: Ratio, skip = 0): Promise<StockHit | null> {
  const key = getSettings().pexelsKey; if (!key) throw new ApiError('nokey', 'Falta clave Pexels', undefined, 'Pexels');
  const d = await (await http('Pexels', `https://api.pexels.com/v1/search?query=${encodeURIComponent(q)}&orientation=${orient(ratio)}&per_page=10`, { headers: { Authorization: key } })).json();
  const p = (d.photos ?? [])[skip]; if (!p) return null;
  return { url: ratio === '9:16' ? p.src.portrait ?? p.src.large2x : ratio === '16:9' ? p.src.landscape ?? p.src.large2x : p.src.large2x, kind: 'image', engine: 'Pexels foto', credit: p.photographer };
}
/** Etiquetas que delatan clips de pantalla verde / plantillas: nunca deben aparecer en el vídeo. */
export const BAD_TAGS = /green\s*-?\s*screen|greenscreen|chroma|croma|template|plantilla/i;
export async function pixabayVideo(q: string, ratio: Ratio, skip = 0): Promise<StockHit | null> {
  const key = getSettings().pixabayKey; if (!key) throw new ApiError('nokey', 'Falta clave Pixabay', undefined, 'Pixabay');
  const d = await (await http('Pixabay', `https://pixabay.com/api/videos/?key=${encodeURIComponent(key)}&q=${encodeURIComponent(darkQ(q))}&per_page=20&safesearch=true`)).json();
  const want = ratio === '9:16' ? 0.56 : ratio === '16:9' ? 1.78 : 1;
  const hits = (d.hits ?? []).map((h: any) => ({ h, v: h.videos?.large?.url ? h.videos.large : h.videos?.medium })).filter((x: any) => x.v?.url && x.h.duration >= 3 && !BAD_TAGS.test(`${x.h.tags ?? ''} ${x.h.pageURL ?? ''}`) && !(stockDark && BRIGHT_TAGS.test(`${x.h.tags ?? ''}`)))
    .sort((a: any, b: any) => Math.abs(a.v.width / a.v.height - want) - Math.abs(b.v.width / b.v.height - want));
  const x = hits[skip]; return x ? { url: x.v.url, kind: 'video', engine: `Pixabay ${x.v.width}×${x.v.height}`, credit: x.h.user } : null;
}
export async function pixabayPhoto(q: string, ratio: Ratio, skip = 0): Promise<StockHit | null> {
  const key = getSettings().pixabayKey; if (!key) throw new ApiError('nokey', 'Falta clave Pixabay', undefined, 'Pixabay');
  const d = await (await http('Pixabay', `https://pixabay.com/api/?key=${encodeURIComponent(key)}&q=${encodeURIComponent(q)}&image_type=photo&orientation=${ratio === '9:16' ? 'vertical' : ratio === '16:9' ? 'horizontal' : 'all'}&per_page=10&safesearch=true`)).json();
  const h = (d.hits ?? []).filter((x: any) => !BAD_TAGS.test(String(x.tags ?? '')))[skip]; return h ? { url: h.largeImageURL, kind: 'image', engine: 'Pixabay foto', credit: h.user } : null;
}
export async function stockClip(provider: 'pexels' | 'pixabay', q: string, ratio: Ratio, skip = 0): Promise<StockHit | null> {
  const fv = provider === 'pexels' ? pexelsVideo : pixabayVideo, fp = provider === 'pexels' ? pexelsPhoto : pixabayPhoto;
  return (await fv(q, ratio, skip)) ?? (await fp(q, ratio, skip));
}

// Palabras clave locales si no hay LLM (ES/EN): solo sustantivos "núcleo" (sin verbos, pronombres ni palabras vacías).
const STOP = new Set('de la el los las un una unos unas y o a en con por para que se su sus al del lo es son más mas muy como cuando donde sin sobre entre este esta estos estas ese esa eso esos esas the and for with that this from your you are our can will have has not but all any each tiene tienen hace hacen puede pueden quiero quieres haz hacer ser estar tener todo toda todos todas cada algo nada mucho mucha muchos muchas poco pocas otro otra otros otras mismo misma tambien también aqui aquí alli allí ahora hoy siempre nunca entonces luego despues después antes primero segundo tercero cuarto paso pasos cosa cosas vez veces manera forma tipo parte gente persona personas vídeo video reel mi mis tu tus nos nuestro nuestra nuestros nuestras vuestro'.split(' '));
const VERBISH = /(ar|er|ir|ando|iendo|ado|ido|aba|aban|amos|emos|imos|an|en|ará|erá|irá|aría|ería|aron|ieron|ase|ese|ara|iera)$/;
export function localKeywords(...texts: string[]): string {
  const w = texts.join(' ').toLowerCase().normalize('NFC').replace(/[^a-záéíóúñü\s]/g, ' ').split(/\s+/).filter((x) => x.length > 3 && !STOP.has(x) && !(VERBISH.test(x) && x.length < 9));
  return [...new Set(w)].sort((a, b) => b.length - a.length).slice(0, 3).join(' ') || 'abstract background';
}
