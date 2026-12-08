// Cliente BYOK: todas las llamadas salen directamente del navegador (fetch) con las claves del usuario.
import { getSettings, premadeVoiceOr } from './settings';
import { falRun, falOutUrl } from './providers';
import { ApiError, httpKind, logAdd } from './log';

async function j(res: Response) {
  if (!res.ok) {
    let t = '';
    try { t = await res.text(); } catch { /* ignore */ }
    const prov = /googleapis/.test(res.url) ? 'Gemini' : /openai/.test(res.url) ? 'OpenAI' : /elevenlabs/.test(res.url) ? 'ElevenLabs' : 'API';
    throw new ApiError(httpKind(res.status), `${prov} HTTP ${res.status}: ${t.slice(0, 240)}`, res.status, prov);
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

/** LLM → texto JSON. Gemini tiene prioridad si hay clave; si no, OpenAI. */
export async function llmJSON(system: string, user: string): Promise<any> {
  const s = getSettings();
  let text = '';
  if (s.geminiKey) {
    const d = await j(
      await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${s.geminiModel}:generateContent?key=${encodeURIComponent(s.geminiKey)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: 'user', parts: [{ text: user }] }],
          generationConfig: { responseMimeType: 'application/json', temperature: 0.8 },
        }),
      })
    );
    text = d.candidates?.[0]?.content?.parts?.map((p: any) => p.text).join('') ?? '';
  } else if (s.openaiKey) {
    const d = await j(
      await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${s.openaiKey}` },
        body: JSON.stringify({
          model: s.openaiModel,
          response_format: { type: 'json_object' },
          messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
        }),
      })
    );
    text = d.choices?.[0]?.message?.content ?? '';
  } else throw new Error('Sin clave de LLM (Gemini/OpenAI)');
  const m = text.match(/[\[{][\s\S]*[\]}]/);
  return JSON.parse(m ? m[0] : text);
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
    const d = await j(
      await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${s.geminiModel}:generateContent?key=${encodeURIComponent(s.geminiKey)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [
            { text: 'Transcribe el audio en segmentos cortos (máx. 8 palabras). Devuelve SOLO JSON: [{"start":segundos,"end":segundos,"text":"..."}]' },
            { inline_data: { mime_type: audio.type || 'audio/mpeg', data: await b64(audio) } },
          ] }],
          generationConfig: { responseMimeType: 'application/json' },
        }),
      })
    );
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
export async function elevenTTS(text: string, voiceId?: string): Promise<Blob> {
  const s = getSettings(); const key = (s.elevenKey ?? '').trim(); const voice = premadeVoiceOr(voiceId || s.elevenVoice); // cualquier ID que no sea premade (p.ej. Voice Library) se sustituye por Rachel
  if (!key) throw new ApiError('nokey', 'ElevenLabs: falta la API Key en Ajustes', undefined, 'ElevenLabs');
  let res: Response;
  try {
    res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voice)}?output_format=mp3_44100_128`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'audio/mpeg', 'xi-api-key': key },
      body: JSON.stringify({ text, model_id: 'eleven_multilingual_v2' }),
    });
  } catch (e: any) { throw new ApiError('network', `ElevenLabs: sin conexión (${e?.message ?? e})`, undefined, 'ElevenLabs'); }
  if (!res.ok) { const m = await elevenError(res); logAdd('error', 'voz', `ElevenLabs HTTP ${res.status}: ${m} (voz ${voice})`, 'ElevenLabs'); throw new ApiError(httpKind(res.status), `ElevenLabs HTTP ${res.status}: ${m}`, res.status, 'ElevenLabs'); }
  return res.blob();
}

/** Fal.ai (cola + polling): estiliza un fotograma con FLUX img2img. */
export async function falStylizeFrame(frame: Blob, prompt: string, strength: number, onStatus?: (s: string) => void): Promise<string> {
  const dataUri = `data:${frame.type};base64,${await b64(frame)}`;
  const d = await falRun('fal-ai/flux/dev/image-to-image', { image_url: dataUri, prompt, strength: Math.min(0.95, Math.max(0.2, strength)), num_inference_steps: 28 }, onStatus);
  const url = falOutUrl(d); if (!url) throw new Error('Fal.ai no devolvió imagen'); return url;
}
