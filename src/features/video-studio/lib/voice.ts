// Motor de voz móvil para «Locución»: ElevenLabs + alternativas gratuitas/abiertas (Kokoro, Chatterbox, Piper, Fish Audio) + respaldo local.
// Todo se llama directamente desde el móvil (sin servidor local): en Android usa el cliente HTTP nativo (sin CORS).
import { Capacitor, CapacitorHttp } from '@capacitor/core';
import { ApiError, httpKind, logAdd } from './log';
import { dbAll, dbDel, dbGet, dbPut } from './db';
import { premadeVoiceOr, getSettings, type FreeProvider, type VoiceProvider } from './settings';

export const VOICE_LABEL: Record<VoiceProvider, string> = { eleven: 'ElevenLabs', kokoro: 'Kokoro', chatterbox: 'Chatterbox', piper: 'Piper', fish: 'Fish Audio', device: '📱 Móvil (local)' };
export const FREE_PROVIDERS: FreeProvider[] = ['kokoro', 'chatterbox', 'piper', 'fish'];
export const ELEVEN_MODELS = [{ id: 'eleven_multilingual_v2', label: 'Multilingual v2 (calidad)' }, { id: 'eleven_flash_v2_5', label: 'Flash v2.5 (rápido, ½ coste)' }, { id: 'eleven_turbo_v2_5', label: 'Turbo v2.5' }];

export interface FreeInfo { name: string; kind: 'openai' | 'piper' | 'fish'; urlHint: string; voiceHint: string; help: string }
export const FREE_INFO: Record<FreeProvider, FreeInfo> = {
  kokoro: { name: 'Kokoro', kind: 'openai', urlHint: 'https://tu-servidor/v1/audio/speech', voiceHint: 'ef_dora (es) · af_heart (en)', help: 'Kokoro-FastAPI o cualquier despliegue compatible con OpenAI (/v1/audio/speech) en Hugging Face Spaces, Replicate, Modal, RunPod o un VPS propio.' },
  chatterbox: { name: 'Chatterbox', kind: 'openai', urlHint: 'https://tu-servidor/v1/audio/speech', voiceHint: 'nombre de voz o de clon (opcional)', help: 'Chatterbox-TTS-Server u otro despliegue serverless (Modal, RunPod, HF Space) con ruta compatible OpenAI /v1/audio/speech.' },
  piper: { name: 'Piper', kind: 'piper', urlHint: 'https://tu-servidor/', voiceHint: 'es_ES-davefx-medium (opcional)', help: 'Servidor Piper HTTP (python -m piper.http_server) publicado en internet, o cualquier wrapper compatible OpenAI (/v1/audio/speech).' },
  fish: { name: 'Fish Audio', kind: 'fish', urlHint: 'https://api.fish.audio/v1/tts', voiceHint: 'reference_id de la voz (opcional)', help: 'API en la nube de fish.audio: crea una API key en fish.audio y pégala como token. Tiene capa gratuita limitada.' },
};
/** ¿El motor está listo para generar (clave/URL guardadas)? */
export function voiceReady(p: VoiceProvider): boolean { const s = getSettings(); if (p === 'device') return true; if (p === 'eleven') return !!s.elevenKey; const c = s.freeVoice[p]; return !!c.url.trim() && (p !== 'fish' || !!c.token.trim()); }
export function voiceMissing(p: VoiceProvider): string {
  if (p === 'eleven') return 'Falta la API key de ElevenLabs. Pégala en Ajustes → Motor de Voz.';
  if (p === 'device') return '';
  const i = FREE_INFO[p]; return `${i.name} no tiene endpoint configurado. ${i.help} Pega la URL pública (alcanzable desde el móvil, sin IP de tu red local) en Ajustes → Motor de Voz.`;
}

const native = () => Capacitor.isNativePlatform();
const mimeOf = (h?: Record<string, string>, d = 'audio/mpeg') => String(h?.['Content-Type'] ?? h?.['content-type'] ?? d).split(';')[0] || d;
const textErr = async (b: Blob) => { try { const t = await b.text(); try { const j = JSON.parse(t); const d = j.detail ?? j.error ?? j.message ?? j; return typeof d === 'string' ? d : d.message ?? d.status ?? JSON.stringify(d); } catch { return t.slice(0, 160); } } catch { return ''; } };

/** POST JSON → audio Blob (cliente nativo en Android, fetch en web). */
async function postAudio(provider: string, url: string, headers: Record<string, string>, body: unknown): Promise<Blob> {
  if (!/^https?:\/\//i.test(url)) throw new ApiError('badinput', `${provider}: la URL debe empezar por https://`, undefined, provider);
  let status = 0, blob: Blob;
  try {
    if (native()) {
      const r = await CapacitorHttp.request({ url, method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, data: body, responseType: 'blob', connectTimeout: 20000, readTimeout: 120000 });
      status = r.status; const raw = String(r.data ?? ''); let bin = ''; try { bin = atob(raw); } catch { bin = raw; }
      const u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i); blob = new Blob([u8], { type: mimeOf(r.headers as any) });
    } else {
      const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) }); status = res.status; blob = await res.blob();
    }
  } catch (e: any) {
    if (!native() && e instanceof TypeError) throw new ApiError('cors', `${provider}: sin conexión o el servidor no permite CORS (en la app Android no hay este límite)`, undefined, provider);
    throw new ApiError('network', `${provider}: sin conexión (${e?.message ?? e})`, undefined, provider);
  }
  if (status >= 400) { const m = await textErr(blob); throw new ApiError(httpKind(status), `${provider} HTTP ${status}${m ? ': ' + m : ''}`, status, provider); }
  if (!blob.size) throw new ApiError('empty', `${provider}: respuesta de audio vacía`, undefined, provider);
  if (/json|text|html/.test(blob.type)) { const m = await textErr(blob); throw new ApiError('badinput', `${provider}: no devolvió audio (${m || blob.type})`, undefined, provider); }
  return blob;
}

export interface Synth { blob: Blob; provider: VoiceProvider }
export async function synthesize(provider: VoiceProvider, text: string): Promise<Synth> {
  const s = getSettings(); const t = text.replace(/\s+/g, ' ').trim(); if (!t) throw new ApiError('badinput', 'No hay texto de locución en esta escena', undefined, VOICE_LABEL[provider]);
  if (provider === 'device') throw new ApiError('other', 'El motor «Móvil» no genera archivos: usa «Escuchar» o el Teleprompter.', undefined, 'Móvil');
  if (!voiceReady(provider)) throw new ApiError('nokey', voiceMissing(provider), undefined, VOICE_LABEL[provider]);
  if (provider === 'eleven') {
    const voice = (s.elevenVoiceId || '').trim() || premadeVoiceOr(s.elevenVoice);
    const blob = await postAudio('ElevenLabs', `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voice)}?output_format=mp3_44100_128`, { 'xi-api-key': s.elevenKey, Accept: 'audio/mpeg' }, { text: t.slice(0, 5000), model_id: s.elevenModel || 'eleven_multilingual_v2' }).catch((e) => {
      if (e instanceof ApiError && /quota_exceeded|character|limit/i.test(e.message)) throw new ApiError('quota', 'ElevenLabs: se agotó la cuota de caracteres del plan (' + e.message.replace(/^ElevenLabs HTTP \d+:?\s*/, '').slice(0, 120) + ')', e.status, 'ElevenLabs');
      if (e instanceof ApiError && e.status === 401) throw new ApiError('auth', 'ElevenLabs: clave rechazada o cuota agotada (HTTP 401). ' + e.message.replace(/^ElevenLabs HTTP 401:?\s*/, '').slice(0, 120), 401, 'ElevenLabs');
      if (e instanceof ApiError && e.status === 402) throw new ApiError('quota', 'ElevenLabs: esta voz requiere un plan de pago (HTTP 402). Usa una voz premade o una alternativa gratuita.', 402, 'ElevenLabs');
      throw e;
    });
    return { blob, provider };
  }
  const c = s.freeVoice[provider], info = FREE_INFO[provider], name = info.name; const auth: Record<string, string> = c.token.trim() ? { Authorization: `Bearer ${c.token.trim()}` } : {};
  let url = c.url.trim();
  if (info.kind === 'fish') return { blob: await postAudio(name, url, { ...auth, model: 's1' }, { text: t, format: 'mp3', ...(c.voice.trim() ? { reference_id: c.voice.trim() } : {}) }), provider };
  if (info.kind === 'piper' && !/\/v1\//.test(url)) return { blob: await postAudio(name, url, auth, { text: t, ...(c.voice.trim() ? { voice: c.voice.trim() } : {}) }), provider };
  if (!/\/audio\/speech\/?$/.test(url)) url = url.replace(/\/+$/, '') + (/\/v1$/.test(url) ? '' : '/v1') + '/audio/speech';
  return { blob: await postAudio(name, url, auth, { model: provider, input: t, voice: c.voice.trim() || (provider === 'kokoro' ? 'ef_dora' : 'default'), response_format: 'mp3' }), provider };
}

/** Cuota restante de ElevenLabs (best-effort; null si no se puede consultar). */
export async function elevenQuota(): Promise<{ left: number; limit: number } | null> {
  const k = getSettings().elevenKey; if (!k) return null;
  try {
    const url = 'https://api.elevenlabs.io/v1/user/subscription';
    if (native()) { const r = await CapacitorHttp.request({ url, method: 'GET', headers: { 'xi-api-key': k } }); if (r.status >= 400) return null; const d = r.data; return { left: d.character_limit - d.character_count, limit: d.character_limit }; }
    const r = await fetch(url, { headers: { 'xi-api-key': k } }); if (!r.ok) return null; const d = await r.json(); return { left: d.character_limit - d.character_count, limit: d.character_limit };
  } catch { return null; }
}

// -------------------------------------------------- clips de audio en IndexedDB (por proyecto y escena)
export interface VoiceClip { id: string; projectId: string; sceneId: string; blob: Blob; mime: string; provider: VoiceProvider; text: string; createdAt: number }
const cid = (pid: string, sid: string) => `${pid}:${sid}`;
export const saveClip = (pid: string, sid: string, blob: Blob, provider: VoiceProvider, text: string) => dbPut<VoiceClip>('voices', { id: cid(pid, sid), projectId: pid, sceneId: sid, blob, mime: blob.type || 'audio/mpeg', provider, text, createdAt: Date.now() });
export const loadClip = (pid: string, sid: string) => dbGet<VoiceClip>('voices', cid(pid, sid)).catch(() => undefined);
export const loadClips = async (pid: string) => (await dbAll<VoiceClip>('voices').catch(() => [] as VoiceClip[])).filter((c) => c.projectId === pid);
export const deleteClip = (pid: string, sid: string) => dbDel('voices', cid(pid, sid));
export const extOf = (mime: string) => (/wav/.test(mime) ? 'wav' : /ogg/.test(mime) ? 'ogg' : 'mp3');

/** Comparte uno o varios archivos con el menú de Android (Capacitor Share); en web usa Web Share y, si no, los descarga. */
export async function shareFiles(files: { blob: Blob; name: string }[], title: string): Promise<'shared' | 'saved' | 'fail'> {
  try {
    if (native()) { const { writeCache } = await import('./native'); const uris: string[] = []; for (const f of files) uris.push(await writeCache(f.blob, f.name)); const { Share } = await import('@capacitor/share'); const { cleanupLater } = await import('@/security/exportCache'); try { await Share.share({ title, files: uris, dialogTitle: title }); } finally { cleanupLater(files.map((f) => f.name)); } return 'shared'; }
    const fs = files.map((f) => new File([f.blob], f.name, { type: f.blob.type })); if ((navigator as any).canShare?.({ files: fs })) { await navigator.share({ files: fs, title }); return 'shared'; }
    for (const f of files) { const a = document.createElement('a'); a.href = URL.createObjectURL(f.blob); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); await new Promise((r) => setTimeout(r, 250)); } return 'saved';
  } catch (e: any) { if (/cancel|abort/i.test(String(e?.name ?? '') + String(e?.message ?? ''))) return 'shared'; logAdd('error', 'voz', 'Compartir archivo falló: ' + e?.message); return 'fail'; }
}
export const shareFile = (blob: Blob, name: string, title: string) => shareFiles([{ blob, name }], title);
