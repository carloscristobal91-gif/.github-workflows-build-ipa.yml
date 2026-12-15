import { prepareAudioUpload } from '@/security/ramFile';
// VoiceStudio (omnivoice-studio, Docker/local, puerto 3900): API compatible con OpenAI + perfiles de voz clonada.
// GET /health · GET /v1/audio/voices · POST /v1/audio/speech · POST /profiles (multipart) para clonar.
import { Capacitor, CapacitorHttp } from '@capacitor/core';
import { ApiError, httpKind } from './log';
import { getSettings } from './settings';
import { http } from './blender';
import type { ToneProfile } from './tones';

export interface VsVoice { id: string; name: string; type: string; language?: string }
export interface VsEngine { id: string; name: string; available: boolean; cloning: boolean }
export interface VsCache { at: number; url: string; engines: VsEngine[]; voices: VsVoice[] }
const CACHE_KEY = 'avs.voicestudio.cache.v1';

export const vsBase = () => (getSettings().voicestudioUrl || '').trim().replace(/\/+$/, '');
/** PIN numérico → X-OmniVoice-Pin; cualquier otra cosa → API key Bearer. */
export const vsAuth = (): Record<string, string> | undefined => { const k = getSettings().voicestudioKey; return !k ? undefined : /^\d{3,10}$/.test(k) ? { 'X-OmniVoice-Pin': k } : { Authorization: `Bearer ${k}` }; };
export const vsReady = () => !!vsBase();
export const vsProblem = () => (vsReady() ? '' : 'VoiceStudio sin URL del servidor: pégala en Ajustes → Motores de Voz');

export const VS_DEFAULT_VOICES: VsVoice[] = [{ id: 'default', name: 'Voz por defecto (español)', type: 'default', language: 'es' }];
export function vsCache(): VsCache | null { try { const c = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null'); return c && Array.isArray(c.voices) ? c : null; } catch { return null; } }
export const vsVoices = (): VsVoice[] => { const c = vsCache(); const v = c?.voices ?? []; return v.some((x) => x.id === 'default') ? v : [...VS_DEFAULT_VOICES, ...v]; };
export const vsEngines = (): VsEngine[] => vsCache()?.engines ?? [];
const err = (status: number, what: string, detail?: any) => new ApiError(httpKind(status), `${what}: HTTP ${status}${status === 401 ? ' (PIN o API key requerida)' : status === 429 ? ' (GPU saturada, reintenta)' : ''}${detail ? ' · ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 140) : ''}`, status, what);

export interface VsCheck { ok: boolean; msg: string; voices?: VsVoice[]; engines?: VsEngine[] }
/** Comprueba conectividad (health) y sincroniza motores + voces en localStorage. */
export async function checkVoiceStudio(quick = false): Promise<VsCheck> {
  const base = vsBase(); if (!base) return { ok: false, msg: vsProblem() };
  try {
    let r = await http('/v1/audio/voices', { base, headers: vsAuth(), timeout: quick ? 6000 : 15000 });
    if (r.status === 404) r = await http('/api/voices', { base, headers: vsAuth(), timeout: 15000 });
    if (r.status === 404) { const h = await http('/health', { base, headers: vsAuth(), timeout: 8000 }); if (h.status < 400) return { ok: true, msg: 'Servidor activo, pero sin lista de voces (versión antigua): se usará la voz por defecto' }; }
    if (r.status >= 400) return { ok: false, msg: r.status === 401 ? 'HTTP 401: el servidor pide PIN o API key (campo «PIN / API key»)' : r.status === 403 ? 'HTTP 403: origen no permitido (OMNIVOICE_ALLOWED_ORIGINS) o requiere admin' : `El servidor respondió HTTP ${r.status}` };
    const d = r.json ?? {}; const rawV: any[] = Array.isArray(d) ? d : d.voices ?? []; const rawE: any[] = Array.isArray(d.engines) ? d.engines : [];
    const voices: VsVoice[] = rawV.map((v) => ({ id: String(v.voice_id ?? v.id ?? v.name), name: String(v.name ?? v.voice_id ?? v.id), type: String(v.type ?? 'voice'), language: v.language })).filter((v) => v.id && v.id !== 'undefined');
    const engines: VsEngine[] = rawE.map((e) => ({ id: String(e.id), name: String(e.display_name ?? e.name ?? e.id), available: e.available !== false, cloning: !!e.supports_cloning }));
    try { localStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), url: base, engines, voices } satisfies VsCache)); } catch { /* cuota */ }
    const cl = voices.filter((v) => v.type === 'profile').length;
    return { ok: true, voices, engines, msg: `Conectado · ${engines.filter((e) => e.available).map((e) => e.name).join(', ') || 'motores sin listar'} · ${voices.length} voces (${cl} clonadas)` };
  } catch (e: any) { return { ok: false, msg: String(e?.message ?? e) }; }
}

/** Clona una voz: POST /profiles (multipart) con la muestra de referencia (5–15 s ideal; el servidor rechaza >20 s en OmniVoice). */
export async function uploadVoiceStudioSample(f: File, refText = ''): Promise<string> {
  const base = vsBase(); if (!base) throw new ApiError('nokey', vsProblem(), undefined, 'VoiceStudio');
  f = await prepareAudioUpload(f); // limpia etiquetas del audio, vista previa y descarte del original (solo RAM)
  const name = f.name.replace(/\.[^.]+$/, '').slice(0, 40) || 'Mi voz'; const s = getSettings();
  const fields: Record<string, string> = { name, ref_text: refText, language: 'Auto', kind: 'clone' }; if (s.voicestudioEngine) fields.engine = s.voicestudioEngine;
  let status = 0; let body: any = {};
  if (Capacitor.isNativePlatform()) { // multipart manual en base64 → cliente nativo (sin CORS ni contenido mixto)
    const bd = '----igstudio' + Math.random().toString(16).slice(2); const enc = new TextEncoder(); const parts: Uint8Array[] = [];
    for (const [k, v] of Object.entries(fields)) parts.push(enc.encode(`--${bd}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`));
    parts.push(enc.encode(`--${bd}\r\nContent-Disposition: form-data; name="ref_audio"; filename="${name.replace(/"/g, '')}.${/mp3/i.test(f.type + f.name) ? 'mp3' : 'wav'}"\r\nContent-Type: ${f.type || 'audio/wav'}\r\n\r\n`), new Uint8Array(await f.arrayBuffer()), enc.encode(`\r\n--${bd}--\r\n`));
    const all = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let o = 0; for (const p of parts) { all.set(p, o); o += p.length; }
    let bin = ''; for (let i = 0; i < all.length; i += 0x8000) bin += String.fromCharCode(...all.subarray(i, i + 0x8000));
    const r = await CapacitorHttp.request({ url: base + '/profiles', method: 'POST', headers: { 'Content-Type': `multipart/form-data; boundary=${bd}`, ...vsAuth() }, data: btoa(bin), dataType: 'file' as any, connectTimeout: 15000, readTimeout: 120000 });
    status = r.status; body = r.data;
  } else {
    const fd = new FormData(); for (const [k, v] of Object.entries(fields)) fd.append(k, v); fd.append('ref_audio', f, f.name);
    const res = await fetch(base + '/profiles', { method: 'POST', headers: vsAuth(), body: fd }); status = res.status; body = await res.json().catch(() => ({}));
  }
  if (status >= 400) throw err(status, 'Clonar voz', body?.detail ?? body?.error ?? (typeof body === 'string' ? body : ''));
  await checkVoiceStudio(); const id = String(body?.id ?? body?.profile_id ?? body?.voice_id ?? name); return id;
}

/** Tono → parámetros de síntesis de VoiceStudio: speed, prompt de estilo/emoción (`instruct`) e intensidad expresiva (derivada de exaggeration). */
export function vsToneParams(prof: ToneProfile, rate = 1) {
  const x = prof.exaggeration; const intensity = x >= 0.8 ? 'muy alta' : x >= 0.6 ? 'alta' : x >= 0.4 ? 'moderada' : 'baja y contenida';
  return { speed: Math.max(0.25, Math.min(4, rate * prof.speed)), instruct: `${prof.instr} Intensidad expresiva ${intensity}.`, intensity: x };
}

/** POST /v1/audio/speech → WAV. */
export async function vsSynth(text: string, prof: ToneProfile, o: { rate?: number; lang?: string }): Promise<Blob> {
  const base = vsBase(); if (!base) throw new ApiError('nokey', vsProblem(), undefined, 'VoiceStudio'); const s = getSettings(); const p = vsToneParams(prof, o.rate ?? 1);
  const r = await http('/v1/audio/speech', { method: 'POST', base, headers: vsAuth(), json: { model: s.voicestudioEngine || 'omnivoice', input: text.slice(0, 4096), voice: s.voicestudioVoice || 'default', speed: p.speed, instruct: p.instruct, language: o.lang ?? 'es', response_format: 'wav' }, blob: true, mime: 'audio/wav', timeout: 180000 });
  if (!r.blob?.size) throw err(r.status, 'VoiceStudio', r.json?.detail ?? r.json?.error); return r.blob;
}
