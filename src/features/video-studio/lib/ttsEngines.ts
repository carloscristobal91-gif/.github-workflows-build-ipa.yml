// Motores de voz abiertos (Kokoro, Qwen3-TTS, Chatterbox, TTSOpen) vía el puente Python (`POST /tts/<motor>`), con el tono de actuación mapeado a cada motor.
import { ApiError, httpKind } from './log';
import { getSettings } from './settings';
import { http } from './blender';
import { toneProfile, type VoiceTone } from './tones';
import { kokoroSynthLocal } from './kokoroLocal';
import { vsProblem, vsReady, vsSynth } from './voicestudio';

export type BridgeEngine = 'kokoro' | 'qwen3' | 'chatterbox' | 'ttsopen' | 'voicestudio';
export const BRIDGE_ENGINES: BridgeEngine[] = ['kokoro', 'qwen3', 'chatterbox', 'ttsopen', 'voicestudio'];
export const isBridgeEngine = (x: unknown): x is BridgeEngine => BRIDGE_ENGINES.includes(x as BridgeEngine);
export const ENGINE_LABEL: Record<BridgeEngine, string> = { kokoro: 'Kokoro TTS', qwen3: 'Qwen3-TTS', chatterbox: 'Chatterbox (Resemble AI)', ttsopen: 'TTSOpen', voicestudio: 'VoiceStudio' };
export const ENGINE_PILL: Record<BridgeEngine, string> = { kokoro: 'Kokoro TTS (Local · Offline)', qwen3: 'Qwen3-TTS (Clonación)', chatterbox: 'Chatterbox (Expresivo)', ttsopen: 'TTSOpen (Gratis)', voicestudio: '🎙️ VoiceStudio (Local / Clonación)' };
export const KOKORO_VOICES = [{ id: 'ef_dora', name: 'Dora · mujer (español)' }, { id: 'em_alex', name: 'Alex · hombre (español)' }, { id: 'em_santa', name: 'Santa · hombre grave (español)' }];
export const TTSOPEN_VOICES = ['alloy', 'echo', 'fable', 'onyx', 'nova', 'shimmer'];

export const bridgeBase = () => { const s = getSettings(); return (s.ttsBridgeUrl || s.blenderUrl || '').trim().replace(/\/+$/, ''); };
const auth = () => { const t = getSettings().ttsBridgeToken; return t ? { Authorization: `Bearer ${t}` } : undefined; };
export const engineReady = (e: BridgeEngine) => (e === 'kokoro' ? true : e === 'voicestudio' ? vsReady() : e === 'ttsopen' ? !!(getSettings().ttsopenUrl || bridgeBase()) : !!bridgeBase());
export const engineProblem = (e: BridgeEngine) => (e === 'kokoro' ? '' : e === 'voicestudio' ? vsProblem() : engineReady(e) ? '' : e === 'ttsopen' ? 'TTSOpen sin endpoint: pega su URL (compatible OpenAI) o la URL del puente en Ajustes → Motores de Voz' : `${ENGINE_LABEL[e]} necesita la URL del puente TTS en Ajustes → Motores de Voz`);
const err = (status: number, what: string, detail?: any) => new ApiError(httpKind(status), `${what}: HTTP ${status}${detail ? ' · ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 160) : ''}`, status, what);

export interface BridgeCheck { ok: boolean; msg: string; engines?: Record<string, any> }
export async function checkBridge(url?: string): Promise<BridgeCheck> {
  try {
    const b = url ?? bridgeBase(); if (!b) return { ok: false, msg: 'Falta la URL del puente TTS' };
    const r = await http('/tts/engines', { base: b, headers: auth(), timeout: 15000 }); if (r.status >= 400) return { ok: false, msg: `El servidor respondió HTTP ${r.status} (¿versión antigua sin /tts?)` };
    const d = r.json ?? {}; const on = ['kokoro', 'qwen3', 'chatterbox'].filter((k) => d[k]?.installed); const to = d.ttsopen?.configured;
    return { ok: true, engines: d, msg: `Conectado · dispositivo ${d.device ?? '?'} · listos: ${[...on, ...(to ? ['ttsopen'] : [])].join(', ') || 'ninguno (instala la imagen -tts)'}` };
  } catch (e: any) { return { ok: false, msg: String(e?.message ?? e) }; }
}
export async function listVoices(): Promise<string[]> { try { const r = await http('/tts/voices', { base: bridgeBase(), headers: auth(), timeout: 12000 }); return r.status < 400 ? (r.json?.voices ?? []) : []; } catch { return []; } }
export async function uploadVoice(f: File): Promise<string> {
  const u8 = new Uint8Array(await f.arrayBuffer()); let bin = ''; for (let i = 0; i < u8.length; i += 0x8000) bin += String.fromCharCode(...u8.subarray(i, i + 0x8000));
  const r = await http('/tts/upload-voice-b64', { method: 'POST', base: bridgeBase(), headers: auth(), json: { name: f.name, dataBase64: btoa(bin) }, timeout: 60000 }); if (r.status >= 400) throw err(r.status, 'Subir voz', r.json?.detail); return r.json.name as string;
}

export interface BridgeAudio { blob: Blob; pitch: number }
/** Sintetiza con el motor elegido. `pitch` ≠ 1 debe aplicarse después con applyPitch() (Kokoro/TTSOpen); la velocidad ya viene compensada. */
export async function bridgeSynth(eng: BridgeEngine, text: string, o: { tone?: VoiceTone; mood?: string; rate?: number; lang?: string }): Promise<BridgeAudio> {
  if (eng === 'voicestudio') return { blob: await vsSynth(text, toneProfile(o.tone, o.mood), { rate: o.rate, lang: o.lang }), pitch: 1 }; // VoiceStudio aplica velocidad/estilo en el servidor: sin pitch posterior
  const s = getSettings(); const prof = toneProfile(o.tone, o.mood); const rate = (o.rate ?? 1) * prof.speed; const prosody = eng === 'kokoro' || eng === 'ttsopen'; const pitch = prosody ? prof.pitch : 1; const speed = Math.max(0.5, Math.min(2, rate / pitch));
  if (eng === 'ttsopen' && s.ttsopenUrl) { // endpoint directo compatible OpenAI
    const base = s.ttsopenUrl; const url = /\/audio\/speech/.test(base) ? base : base + (/\/v1$/.test(base) ? '' : '/v1') + '/audio/speech';
    const r = await http(url, { method: 'POST', json: { model: 'tts-1', input: text, voice: s.ttsopenVoice || 'alloy', speed, response_format: 'wav' }, headers: s.ttsopenKey ? { Authorization: `Bearer ${s.ttsopenKey}` } : undefined, blob: true, mime: 'audio/wav', timeout: 120000 });
    if (!r.blob?.size) throw err(r.status, 'TTSOpen', r.json?.error ?? r.json?.detail); return { blob: r.blob, pitch };
  }
  if (eng === 'kokoro' && !s.kokoroUrl) { // Kokoro 100 % local: kokoro-js en el WebView; velocidad = tono·ritmo/altura y la altura se aplica luego con applyPitch()
    return { blob: await kokoroSynthLocal(text, s.kokoroVoice || 'ef_dora', speed), pitch };
  }
  const base = eng === 'kokoro' ? s.kokoroUrl : bridgeBase(); if (!base) throw new ApiError('nokey', engineProblem(eng), undefined, ENGINE_LABEL[eng]);
  const body = { text, speed, tone: prof.id, instruction: prof.instr, exaggeration: prof.exaggeration, cfgWeight: prof.cfg, language: o.lang ?? 'es', sampleRate: 24000,
    voice: eng === 'kokoro' ? s.kokoroVoice || 'ef_dora' : eng === 'ttsopen' ? s.ttsopenVoice || 'alloy' : '', referenceVoice: (eng === 'qwen3' ? s.qwenRef : eng === 'chatterbox' ? s.chatterboxRef : '') || null };
  const r = await http(`/tts/${eng}`, { method: 'POST', base, headers: auth(), json: body, blob: true, mime: 'audio/wav', timeout: 180000 });
  if (!r.blob?.size) throw err(r.status, ENGINE_LABEL[eng], r.json?.detail); return { blob: r.blob, pitch };
}
