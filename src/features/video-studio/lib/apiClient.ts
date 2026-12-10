// Cliente BYOK: todas las llamadas salen directamente del navegador (fetch) con las claves del usuario.
import { getSettings, premadeVoiceOr, llmProviderNow, GEMINI_CHAIN, moodStyle } from './settings';
import { falRun, falOutUrl } from './providers';
import { useSyncExternalStore } from 'react';
import { ApiError, httpKind, logAdd } from './log';

// Mensaje de estado sutil ("Servidor ocupado, reintentando…") compartido con la interfaz.
let aiStatus: string | null = null; const aiSubs = new Set<() => void>();
const setAiStatus = (m: string | null) => { aiStatus = m; aiSubs.forEach((f) => f()); };
export const useAiStatus = () => useSyncExternalStore((f) => { aiSubs.add(f); return () => { aiSubs.delete(f); }; }, () => aiStatus);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const BUSY = 'Servidor ocupado, reintentando automáticamente...';

/** Extrae el motivo real de un error de API (JSON de Gemini/OpenAI/ElevenLabs o texto plano). */
export function apiReason(raw: string): string {
  try { const o = JSON.parse(raw); const e = o?.error ?? o?.detail ?? o; const m = typeof e === 'string' ? e : e?.message ?? e?.msg ?? ''; const st = e?.status ?? e?.code ?? e?.type; if (m) return String(m).replace(/\s+/g, ' ').slice(0, 300) + (st && typeof st === 'string' ? ` [${st}]` : ''); } catch { /* texto plano */ }
  return raw.replace(/\s+/g, ' ').slice(0, 240) || 'sin detalle';
}
async function j(res: Response) {
  if (!res.ok) {
    let t = '';
    try { t = await res.text(); } catch { /* ignore */ }
    const prov = /googleapis/.test(res.url) ? 'Gemini' : /openai/.test(res.url) ? 'OpenAI' : /elevenlabs/.test(res.url) ? 'ElevenLabs' : 'API';
    throw new ApiError(httpKind(res.status), `${prov} HTTP ${res.status}: ${apiReason(t)}`, res.status, prov);
  }
  return res.json();
}
const b64 = (blob: Blob) =>
  new Promise<string>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result).split(',')[1]);
    r.onerror = () => rej(r.error);
    r.readAsDataURL(blob);
  });

const geminiUrl = (model: string, key: string) => `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;
async function geminiCall(model: string, key: string, system: string, user: string, o: { temperature?: number; max?: number; json?: boolean; parts?: any[] } = {}): Promise<string> {
  const gen: any = { temperature: o.temperature ?? 0.8, maxOutputTokens: o.max ?? 4096 }; if (o.json !== false) gen.responseMimeType = 'application/json';
  let res: Response;
  try { res = await fetch(geminiUrl(model, key), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}), contents: [{ role: 'user', parts: o.parts ?? [{ text: user }] }], generationConfig: gen }) }); }
  catch (e: any) { throw new ApiError('network', `Gemini: sin conexión (${e?.message ?? e})`, undefined, 'Gemini'); }
  const d = await j(res);
  const text = d.candidates?.[0]?.content?.parts?.map((p: any) => p.text ?? '').join('') ?? '';
  if (!text) throw new ApiError('empty', `Gemini no devolvió texto (${d.promptFeedback?.blockReason ? 'bloqueado: ' + d.promptFeedback.blockReason : d.candidates?.[0]?.finishReason ?? 'sin motivo'})`, undefined, 'Gemini');
  return text;
}
/** Llama a Gemini con resiliencia. Modelo principal (gemini-3.5-flash-lite): ante 503/429 reintenta hasta 3 veces (1,5 s, 3 s y 5 s). Si sigue saturado,
 *  pasa SOLO a gemini-3.5-flash y gemini-3-flash. Un 404 de un modelo secundario se ignora (nunca llega al usuario); si todo falla, se muestra el error real del principal. */
async function geminiFB(model: string, key: string, system: string, user: string, o: { temperature?: number; max?: number; json?: boolean; parts?: any[] } = {}): Promise<{ text: string; model: string }> {
  const secondary = GEMINI_CHAIN.filter((m) => m !== model); const BACKOFF = [1500, 3000, 5000]; let primaryErr: any = null, lastReal: any = null;
  try {
    for (let i = 0; i < secondary.length + 1; i++) {
      const m = i === 0 ? model : secondary[i - 1]; const retries = i === 0 ? 3 : 1;
      for (let attempt = 0; attempt <= retries; attempt++) {
        try { return { text: await geminiCall(m, key, system, user, o), model: m }; }
        catch (e: any) {
          const st = e?.status; if (i === 0) primaryErr = e; else if (st !== 404) lastReal = e; // los 404 de modelos secundarios se descartan
          if ((st === 503 || st === 429) && attempt < retries) { const wait = i === 0 ? BACKOFF[attempt] : 1500; setAiStatus(BUSY); logAdd('warn', 'ia', `Gemini ${m} · HTTP ${st}: reintento ${attempt + 1}/${retries} en ${wait / 1000} s`, 'Gemini'); await sleep(wait); continue; }
          if (!(st === 404 || st === 503 || st === 429)) throw e; // clave inválida, petición mala… no se resuelve cambiando de modelo
          break;
        }
      }
      if (i < secondary.length) { logAdd('warn', 'ia', `Gemini ${m} no disponible: pruebo con ${secondary[i]}`, 'Gemini'); setAiStatus(BUSY); }
    }
  } finally { setAiStatus(null); }
  throw lastReal ?? primaryErr;
}
async function openaiCall(model: string, key: string, system: string, user: string, o: { temperature?: number; max?: number; json?: boolean } = {}): Promise<string> {
  let res: Response;
  try { res = await fetch('https://api.openai.com/v1/chat/completions', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` }, body: JSON.stringify({ model, temperature: o.temperature ?? 0.8, max_tokens: o.max ?? 4096, ...(o.json !== false ? { response_format: { type: 'json_object' } } : {}), messages: [...(system ? [{ role: 'system', content: system }] : []), { role: 'user', content: user }] }) }); }
  catch (e: any) { throw new ApiError('network', `OpenAI: sin conexión (${e?.message ?? e})`, undefined, 'OpenAI'); }
  const d = await j(res); return d.choices?.[0]?.message?.content ?? '';
}
/** LLM → JSON. Usa SIEMPRE la clave guardada en Ajustes (limpia de espacios). Gemini 3.5 Flash-Lite por defecto, con reintentos y respaldo solo en la familia 3.x. */
export async function llmJSON(system: string, user: string, o: { temperature?: number } = {}): Promise<any> {
  const s = getSettings(); const prov = llmProviderNow(); let text = '';
  if (prov === 'gemini') {
    logAdd('info', 'ia', `Llamando a Gemini · ${s.geminiModel}…`, 'Gemini'); const t0 = performance.now();
    try { const r = await geminiFB(s.geminiModel, s.geminiKey, system, user, o); text = r.text; } catch (e: any) { logAdd('error', 'ia', e?.message ?? String(e), 'Gemini'); throw e; }
    logAdd('ok', 'ia', `Gemini respondió en ${((performance.now() - t0) / 1000).toFixed(1)} s`, 'Gemini');
  } else if (prov === 'openai') {
    logAdd('info', 'ia', `Llamando a OpenAI · ${s.openaiModel}…`, 'OpenAI'); const t0 = performance.now();
    try { text = await openaiCall(s.openaiModel, s.openaiKey, system, user, o); } catch (e: any) { logAdd('error', 'ia', e?.message ?? String(e), 'OpenAI'); throw e; }
    logAdd('ok', 'ia', `OpenAI respondió en ${((performance.now() - t0) / 1000).toFixed(1)} s`, 'OpenAI');
  } else throw new ApiError('nokey', 'Sin clave de LLM (Gemini/OpenAI) en Ajustes', undefined, 'IA');
  const m = text.match(/[\[{][\s\S]*[\]}]/);
  try { return JSON.parse(m ? m[0] : text); } catch { throw new ApiError('badinput', `La IA devolvió un JSON inválido: ${text.slice(0, 120)}`, undefined, prov === 'gemini' ? 'Gemini' : 'OpenAI'); }
}
/** Prueba de conexión ligera con un proveedor concreto. Devuelve el modelo y el tiempo; lanza el error HTTP exacto si falla. */
export async function pingLLM(provider: 'gemini' | 'openai'): Promise<{ model: string; ms: number; reply: string }> {
  const s = getSettings(); const t0 = performance.now();
  if (provider === 'gemini') { if (!s.geminiKey) throw new ApiError('nokey', 'No hay clave de Gemini guardada', undefined, 'Gemini'); const r = await geminiFB(s.geminiModel, s.geminiKey, '', 'Responde solo con la palabra OK', { json: false, max: 16, temperature: 0 }); return { model: r.model, ms: performance.now() - t0, reply: r.text.trim().slice(0, 40) }; }
  if (!s.openaiKey) throw new ApiError('nokey', 'No hay clave de OpenAI guardada', undefined, 'OpenAI');
  const r = await openaiCall(s.openaiModel, s.openaiKey, '', 'Responde solo con la palabra OK', { json: false, max: 8, temperature: 0 }); return { model: s.openaiModel, ms: performance.now() - t0, reply: r.trim().slice(0, 40) };
}

export interface Seg { start: number; end: number; text: string }

/** Transcripción con timestamps. OpenAI Whisper o Gemini (audio inline). */
export async function transcribe(audio: Blob, lang = 'es'): Promise<Seg[]> {
  const s = getSettings();
  if (s.openaiKey) {
    const f = new FormData();
    f.append('file', audio, 'audio.' + (audio.type.includes('mp3') || audio.type.includes('mpeg') ? 'mp3' : 'wav'));
    f.append('model', 'whisper-1');
    f.append('response_format', 'verbose_json');
    f.append('language', lang);
    const d = await j(await fetch('https://api.openai.com/v1/audio/transcriptions', { method: 'POST', headers: { Authorization: `Bearer ${s.openaiKey}` }, body: f }));
    return (d.segments ?? []).map((x: any) => ({ start: x.start, end: x.end, text: String(x.text).trim() }));
  }
  if (s.geminiKey) {
    const r = await geminiFB(s.geminiModel, s.geminiKey, '', '', { json: true, parts: [{ text: 'Transcribe el audio en segmentos cortos (máx. 8 palabras). Devuelve SOLO JSON: [{"start":segundos,"end":segundos,"text":"..."}]' }, { inline_data: { mime_type: audio.type || 'audio/mpeg', data: await b64(audio) } }] });
    const d = { candidates: [{ content: { parts: [{ text: r.text }] } }] };
    const t = d.candidates?.[0]?.content?.parts?.[0]?.text ?? '[]';
    const arr = JSON.parse(t.match(/\[[\s\S]*\]/)?.[0] ?? '[]');
    return arr.map((x: any) => ({ start: +x.start, end: +x.end, text: String(x.text) }));
  }
  throw new Error('Sin clave para transcribir');
}

export async function openaiTTS(text: string, voice = 'alloy', speed = 1): Promise<Blob> {
  const s = getSettings();
  const res = await fetch('https://api.openai.com/v1/audio/speech', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${s.openaiKey}` },
    body: JSON.stringify({ model: 'gpt-4o-mini-tts', input: text, voice, speed, response_format: 'mp3' }),
  });
  if (!res.ok) throw new ApiError(httpKind(res.status), `OpenAI TTS HTTP ${res.status}: ${(await res.text().catch(() => '')).slice(0, 200)}`, res.status, 'OpenAI TTS');
  return res.blob();
}
/** Extrae el mensaje real de error de ElevenLabs (detail.message / detail string / detail[].msg). */
async function elevenError(res: Response): Promise<string> {
  const raw = await res.text().catch(() => '');
  try {
    const j = JSON.parse(raw); const d = j?.detail;
    const m = typeof d === 'string' ? d : d?.message ?? (Array.isArray(d) ? d.map((x: any) => x?.msg ?? JSON.stringify(x)).join('; ') : '') ?? '';
    const st = d?.status ? ` [${d.status}]` : '';
    if (m) return String(m) + st;
  } catch { /* no es JSON */ }
  return raw.slice(0, 200) || res.statusText || 'sin mensaje';
}
/** Ajustes de voz expresiva: «dinámica» = stability 0,26 / style 0,68 y algo más rápida; «pausada» = stability 0,42 / style 0,50 y algo más lenta. */
export const elevenSettings = (delivery: 'dynamic' | 'calm' = 'dynamic', rate = 1) => ({
  stability: delivery === 'calm' ? 0.42 : 0.26, similarity_boost: 0.8, style: delivery === 'calm' ? 0.5 : 0.68, use_speaker_boost: true,
  speed: Math.min(1.08, Math.max(0.95, +(rate * (delivery === 'calm' ? 0.97 : 1.04)).toFixed(2))),
});
export interface ElevenOpts { previous_text?: string; next_text?: string; delivery?: 'dynamic' | 'calm'; rate?: number }
export async function elevenTTS(text: string, voiceId?: string, o: ElevenOpts = {}): Promise<Blob> {
  const s = getSettings(); const key = (s.elevenKey ?? '').trim(); const voice = premadeVoiceOr(voiceId || s.elevenVoice); // cualquier ID que no sea premade (p.ej. Voice Library) se sustituye por Rachel
  if (!key) throw new ApiError('nokey', 'ElevenLabs: falta la API Key en Ajustes', undefined, 'ElevenLabs');
  const body: Record<string, unknown> = { text, model_id: 'eleven_multilingual_v2', voice_settings: elevenSettings(o.delivery, o.rate) };
  if (o.previous_text) body.previous_text = o.previous_text.slice(0, 1000); // continuidad de entonación entre escenas
  if (o.next_text) body.next_text = o.next_text.slice(0, 1000);
  let res: Response;
  try {
    res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voice)}?output_format=mp3_44100_128`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'audio/mpeg', 'xi-api-key': key },
      body: JSON.stringify(body),
    });
  } catch (e: any) { throw new ApiError('network', `ElevenLabs: sin conexión (${e?.message ?? e})`, undefined, 'ElevenLabs'); }
  if (!res.ok) { const m = await elevenError(res); logAdd('error', 'voz', `ElevenLabs HTTP ${res.status}: ${m} (voz ${voice})`, 'ElevenLabs'); throw new ApiError(httpKind(res.status), `ElevenLabs HTTP ${res.status}: ${m}`, res.status, 'ElevenLabs'); }
  return res.blob();
}

/** PCM 16-bit little-endian mono → archivo WAV (para decodeAudioData / <audio>). La duración real sale del propio audio. */
export function pcmToWav(pcm: Uint8Array, rate = 24000, ch = 1): Blob {
  const h = new ArrayBuffer(44), v = new DataView(h); const w = (o: number, t: string) => { for (let i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + pcm.length, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, ch, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * ch * 2, true); v.setUint16(32, ch * 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, pcm.length, true);
  return new Blob([h, pcm as unknown as BlobPart], { type: 'audio/wav' });
}
export const GEMINI_STYLE_ES = 'Narra con tono cercano, ágil y natural en español de España';
export const GEMINI_STYLE_CALM = 'Narra con tono sereno y pausado en español de España';
/** Voz expresiva de Gemini (audio nativo) con tu clave de Gemini. Ante 503/429 reintenta 2 veces y luego prueba el modelo TTS de respaldo. */
export async function geminiTTS(text: string, voiceName = 'Kore', o: { delivery?: 'dynamic' | 'calm'; mood?: string; vocalDirection?: string; toneInstr?: string } = {}): Promise<Blob> {
  const s = getSettings(); const key = s.geminiKey; if (!key) throw new ApiError('nokey', 'Gemini: falta la API Key en Ajustes', undefined, 'Gemini');
  const dir = o.delivery === 'calm' ? GEMINI_STYLE_CALM : GEMINI_STYLE_ES; // prefijo corto: menos latencia hasta el primer audio
  const ms = o.toneInstr ? 'con ' + o.toneInstr.replace(/^./, (c) => c.toLowerCase()) : moodStyle(o.mood), vd = (o.vocalDirection || '').trim(); const prompt = `${dir}${ms ? ' ' + ms : ''}${vd ? ` (${vd})` : ''}: ${text}`;
  const chain = [s.geminiTtsModel].filter(Boolean); let last: any; // un solo modelo TTS: sin respaldos que puedan devolver 404 let last: any;
  for (let mi = 0; mi < chain.length; mi++) {
    const model = chain[mi];
    for (let at = 0; at < 3; at++) {
      try {
        let res: Response;
        try { res = await fetch(geminiUrl(model, key), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName } } } } }) }); }
        catch (e: any) { throw new ApiError('network', `Gemini TTS: sin conexión (${e?.message ?? e})`, undefined, 'Gemini'); }
        const d = await j(res); const part = d.candidates?.[0]?.content?.parts?.find((p: any) => p.inlineData?.data);
        if (!part) throw new ApiError('empty', `Gemini TTS no devolvió audio (${d.promptFeedback?.blockReason ? 'bloqueado: ' + d.promptFeedback.blockReason : d.candidates?.[0]?.finishReason ?? 'sin motivo'})`, undefined, 'Gemini');
        const bin = atob(part.inlineData.data); const pcm = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) pcm[i] = bin.charCodeAt(i);
        const mime: string = part.inlineData.mimeType ?? ''; if (/wav|mpeg|mp3|ogg/i.test(mime) && !/L16|pcm/i.test(mime)) return new Blob([pcm], { type: mime });
        return pcmToWav(pcm, +(mime.match(/rate=(\d+)/)?.[1] ?? 24000));
      } catch (e: any) {
        last = e; const st = e?.status;
        if ((st === 503 || st === 429) && at < 2) { setAiStatus(BUSY); logAdd('warn', 'voz', `Gemini TTS ${model} · HTTP ${st}: reintento ${at + 1}/2`, 'Gemini'); await sleep(at === 0 ? 1500 : 3000); continue; }
        break;
      } finally { setAiStatus(null); }
    }
    const st = last?.status; if (!(st === 404 || st === 503 || st === 429) || mi === chain.length - 1) break;
    logAdd('warn', 'voz', `Modelo TTS ${model} no disponible (HTTP ${st}): pruebo con ${chain[mi + 1]}`, 'Gemini');
  }
  logAdd('error', 'voz', `Gemini TTS: ${last?.message ?? last}`, 'Gemini'); throw last;
}

/** Fal.ai (cola + polling): estiliza un fotograma con FLUX img2img. */
export async function falStylizeFrame(frame: Blob, prompt: string, strength: number, onStatus?: (s: string) => void): Promise<string> {
  const dataUri = `data:${frame.type};base64,${await b64(frame)}`;
  const d = await falRun('fal-ai/flux/dev/image-to-image', { image_url: dataUri, prompt, strength: Math.min(0.95, Math.max(0.2, strength)), num_inference_steps: 28 }, onStatus);
  const url = falOutUrl(d); if (!url) throw new Error('Fal.ai no devolvió imagen'); return url;
}
