// Puente Blender 3D: cliente del servidor `blender-bridge/` (FastAPI + Blender headless en GPU cloud).
import { Capacitor, CapacitorHttp } from '@capacitor/core';
import { ApiError, httpKind, logAdd } from './log';
import { getSettings } from './settings';
import { shareFiles } from './voice';
import type { MScene, Project } from './project';
import renderJobPy from '../../../../blender-bridge/render_job.py';

export const BLENDER_ENGINE_LABEL = { CYCLES: 'CYCLES (Fotorrealista GPU)', EEVEE: 'EEVEE (Rápido)' } as const;
const native = () => Capacitor.isNativePlatform();
const base = () => getSettings().blenderUrl.trim().replace(/\/+$/, '');

export interface Res { status: number; json?: any; blob?: Blob }
/** HTTP contra el puente: fetch (CORS abierto en el servidor) y, en Android, cliente nativo si falla o la URL es http:// (evita contenido mixto). */
export async function http(path: string, o: { method?: string; json?: unknown; blob?: boolean; timeout?: number; base?: string; headers?: Record<string, string>; mime?: string } = {}): Promise<Res> {
  const url = /^https?:\/\//.test(path) ? path : (o.base ?? base()) + path; if (!/^https?:\/\//i.test(url)) throw new ApiError('nokey', 'Falta la URL del servidor Blender: Ajustes → Puente Blender 3D', undefined, 'Blender');
  const method = o.method ?? 'GET'; const viaNative = async (): Promise<Res> => {
    const r = await CapacitorHttp.request({ url, method, headers: { ...(o.json ? { 'Content-Type': 'application/json' } : {}), ...o.headers }, data: o.json, responseType: o.blob ? 'blob' : 'json', connectTimeout: 15000, readTimeout: o.timeout ?? 120000 });
    if (o.blob && r.status < 400) { const bin = atob(String(r.data)); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return { status: r.status, blob: new Blob([u], { type: o.mime ?? 'video/mp4' }) }; }
    return { status: r.status, json: r.data };
  };
  if (native() && url.startsWith('http:')) return viaNative();
  try {
    const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), o.timeout ?? 120000);
    const res = await fetch(url, { method, headers: { ...(o.json ? { 'Content-Type': 'application/json' } : {}), ...o.headers }, body: o.json ? JSON.stringify(o.json) : undefined, signal: ctl.signal }).finally(() => clearTimeout(to));
    return o.blob && res.ok ? { status: res.status, blob: await res.blob() } : { status: res.status, json: await res.json().catch(() => ({})) };
  } catch (e: any) {
    if (native()) return viaNative().catch((e2) => { throw new ApiError('network', `Blender: sin conexión con ${new URL(url).host} (${e2?.message ?? e2})`, undefined, 'Blender'); });
    throw new ApiError(e?.name === 'AbortError' ? 'timeout' : 'cors', `Blender: no se pudo conectar con ${new URL(url).host} (red o CORS)`, undefined, 'Blender');
  }
}
const fail = (r: Res, what: string) => new ApiError(httpKind(r.status), `Blender ${what}: HTTP ${r.status}${r.json?.detail ? ' · ' + (typeof r.json.detail === 'string' ? r.json.detail : JSON.stringify(r.json.detail)).slice(0, 140) : ''}`, r.status, 'Blender');

export interface Ping { ok: boolean; msg: string; ms?: number }
export async function pingBlender(): Promise<Ping> {
  const t0 = performance.now();
  try {
    const r = await http('/health', { timeout: 15000 }); if (r.status >= 400) return { ok: false, msg: `El servidor respondió HTTP ${r.status}` };
    const d = r.json ?? {}; const ms = Math.round(performance.now() - t0);
    if (d.status !== 'ok') return { ok: false, msg: 'Respuesta inesperada: ¿es el servidor blender-bridge?' };
    return d.blenderDetected ? { ok: true, ms, msg: `Conectado · Blender ${d.blenderVersion} · ${ms} ms` } : { ok: false, ms, msg: 'Servidor activo pero Blender no detectado (revisa BLENDER_PATH)' };
  } catch (e: any) { return { ok: false, msg: String(e?.message ?? e) }; }
}

// ---- trabajo
const PROP: Record<string, string> = { sealed_envelope: 'sealed_envelope', flashlight: 'flashlight', citrus_character: 'fruit_characters', phone_screen: 'tech_monolith', money_case: 'tech_monolith', door_lock: 'wooden_cabin' };
const MOVE: Record<string, string> = { push_in: 'push_in', pan: 'orbit_subtle', impact_shake: 'impact_shake' };
export function buildJob(P: Project, scenes: MScene[], durs: number[], idx: number[], engine = getSettings().blenderEngine) {
  const portrait = P.concept.aspect !== '16:9' && P.concept.aspect !== '1:1';
  return {
    resolution: P.concept.aspect === '16:9' ? [1920, 1080] : P.concept.aspect === '1:1' ? [1080, 1080] : [1080, 1920], fps: 30, renderEngine: engine === 'CYCLES' ? 'CYCLES' : 'BLENDER_EEVEE_NEXT', mood: P.concept.mood, portrait,
    scenes: idx.map((i) => { const s = scenes[i]; return { index: i, title: s.title, text: s.text.slice(0, 200), durationSeconds: Math.round(durs[i] * 1000) / 1000, backdropType: s.backdropType ?? '', cameraShot: s.cameraShot ?? 'wide_establishing', cameraMotion: MOVE[s.cameraMove ?? ''] ?? 'push_in', keyProp: PROP[String(s.keyProp ?? '')] ?? (P.concept.focus === 'frutinovela' ? 'fruit_characters' : ''), emotion: s.emotion ?? '' }; }),
  };
}
export const jobSig = (j: ReturnType<typeof buildJob>['scenes'][number], engine: string) => [j.durationSeconds, j.backdropType, j.cameraShot, j.cameraMotion, j.keyProp, j.emotion, engine].join('|');

/** Envía el trabajo, consulta el progreso y descarga un .mp4 por escena. */
export async function renderOnBlender(job: ReturnType<typeof buildJob>, o: { onProgress: (pct: number, detail: string) => void; cancelled: () => boolean }): Promise<Record<number, Blob>> {
  const sub = await http('/render-storyboard', { method: 'POST', json: job, timeout: 30000 }); if (sub.status >= 400) throw fail(sub, 'rechazó el trabajo');
  const id = sub.json?.jobId as string; if (!id) throw new ApiError('badinput', 'Blender: respuesta sin jobId', undefined, 'Blender'); logAdd('info', 'render', `Blender: trabajo ${id} (${job.scenes.length} escenas, ${job.renderEngine})`, 'Blender');
  let errs = 0; const t0 = Date.now();
  for (;;) {
    if (o.cancelled()) { http(`/jobs/${id}/cancel`, { method: 'POST', timeout: 8000 }).catch(() => {}); throw new ApiError('other', 'Render Blender cancelado', undefined, 'Blender'); }
    await new Promise((r) => setTimeout(r, 1500));
    let st: Res; try { st = await http(`/jobs/${id}`, { timeout: 20000 }); errs = 0; } catch (e) { if (++errs > 6) throw e; continue; }
    if (st.status === 404) throw new ApiError('notfound', 'Blender: el trabajo caducó en el servidor (¿se reinició?)', 404, 'Blender'); if (st.status >= 400) throw fail(st, 'estado');
    const d = st.json; const done = d.scenes.filter((s: any) => s.status === 'done').length;
    o.onProgress(d.progress, `Blender 3D ${d.progress}% · ${done}/${d.scenes.length} escenas${d.status === 'queued' ? ' · en cola' : ''} · ${Math.round((Date.now() - t0) / 1000)} s`);
    if (d.status === 'error' || d.status === 'cancelled') throw new ApiError('server', 'Blender: ' + (d.error || 'el render falló'), undefined, 'Blender');
    if (d.status === 'done') { const out: Record<number, Blob> = {}; let n = 0; for (const s of d.scenes) { o.onProgress(100, `Descargando clip ${++n}/${d.scenes.length}…`); const r = await http(`/jobs/${id}/scene/${s.index}.mp4`, { blob: true, timeout: 180000 }); if (!r.blob?.size) throw fail(r, `clip ${s.index + 1}`); out[s.index] = r.blob; } return out; }
  }
}

/** Paquete offline: job.json + render_job.py para ejecutar en cualquier Blender (`blender -b --python render_job.py -- job.json`). */
export async function exportBlenderPackage(job: ReturnType<typeof buildJob>, title: string) {
  const slug = (title || 'storyboard').replace(/[^\p{L}\p{N}]+/gu, '_').slice(0, 30);
  return shareFiles([{ blob: new Blob([JSON.stringify({ ...job, outDir: './out' }, null, 2)], { type: 'application/json' }), name: `job_${slug}.json` }, { blob: new Blob([renderJobPy], { type: 'text/x-python' }), name: 'render_job.py' }], 'Paquete Blender 3D');
}

/** Bocadillo de diálogo simple sobre el clip 3D. */
export function drawSpeech(g: CanvasRenderingContext2D, w: number, h: number, text: string, lt: number) {
  const a = Math.min(1, lt / 0.3); if (!text || a <= 0) return; g.save(); g.globalAlpha = a; const fs = Math.round(Math.min(w, h) * 0.04); g.font = `800 ${fs}px system-ui, sans-serif`; g.textAlign = 'center';
  const words = text.split(/\s+/), lines: string[] = []; let cur = ''; for (const wd of words) { const t = cur ? cur + ' ' + wd : wd; if (g.measureText(t).width > w * 0.6 && cur) { lines.push(cur); cur = wd; } else cur = t; } if (cur) lines.push(cur); const L = lines.slice(0, 3);
  const bw = Math.max(...L.map((l) => g.measureText(l).width)) + fs * 1.4, bh = L.length * fs * 1.25 + fs * 0.9, x = w / 2 - bw / 2, y = h * 0.1 + (1 - a) * -12, r = fs * 0.8;
  g.fillStyle = '#fff'; g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + bw, y, x + bw, y + bh, r); g.arcTo(x + bw, y + bh, x, y + bh, r); g.arcTo(x, y + bh, x, y, r); g.arcTo(x, y, x + bw, y, r); g.closePath(); g.fill();
  g.beginPath(); g.moveTo(w / 2 - fs * 0.5, y + bh - 1); g.lineTo(w / 2, y + bh + fs * 0.9); g.lineTo(w / 2 + fs * 0.5, y + bh - 1); g.fill(); g.fillStyle = '#111'; L.forEach((l, i) => g.fillText(l, w / 2, y + fs * 1.15 + i * fs * 1.25)); g.restore();
}
