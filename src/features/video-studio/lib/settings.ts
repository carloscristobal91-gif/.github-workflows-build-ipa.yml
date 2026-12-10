import { useSyncExternalStore } from 'react';

/** Voces premade de ElevenLabs (disponibles en el plan gratuito vía API). Las de la Voice Library dan HTTP 402 en plan Free. */
export const ELEVEN_PREMADE = [
  { id: '21m00Tcm4TlvDq8ikWAM', name: 'Rachel', desc: 'Femenina · Narrativa' },
  { id: 'EXAVITQu4vr4xnSDxMaL', name: 'Bella', desc: 'Femenina · Suave' },
  { id: 'AZnzlk1XvdvUeBnXmlld', name: 'Domi', desc: 'Femenina · Enérgica' },
  { id: 'pNInz6obpgDQGcFmaJgB', name: 'Adam', desc: 'Masculina · Profunda' },
  { id: 'ErXwobaYiN019PkySvjV', name: 'Antoni', desc: 'Masculina · Cercana' },
  { id: 'TxGEqnHWrfWFTfGW9XjX', name: 'Josh', desc: 'Masculina · Dinámica' },
] as const;
export const ELEVEN_DEFAULT = ELEVEN_PREMADE[0].id;
export const premadeVoiceOr = (id?: string) => (ELEVEN_PREMADE.find((v) => v.id === (id ?? '').trim())?.id ?? ELEVEN_DEFAULT);

/** Modelo Gemini por defecto y su respaldo si da 404. */
export const GEMINI_MODEL = 'gemini-3.8-flash';
export const GEMINI_FALLBACK = 'gemini-3.5-flash-lite';
/** Cadena de respaldo cuando el modelo elegido está saturado (503/429 tras reintentos) o no existe (404). */
export const GEMINI_CHAIN = ['gemini-3.8-flash', 'gemini-4-neon', 'gemini-4-hydrogen', GEMINI_FALLBACK]; // misma cascada que IG Agent Studio
/** Voces expresivas de Gemini TTS (gratis con tu clave de Gemini). */
export const GEMINI_VOICES = [
  { id: 'Puck', name: 'Puck', desc: 'Dinámica y juvenil' }, { id: 'Kore', name: 'Kore', desc: 'Cálida y narrativa' },
  { id: 'Aoede', name: 'Aoede', desc: 'Expresiva y cercana' }, { id: 'Charon', name: 'Charon', desc: 'Profunda y documental' }, { id: 'Fenrir', name: 'Fenrir', desc: 'Grave e intensa' },
] as const;
/** Limpia una clave pegada: quita espacios, saltos de línea, comillas y caracteres invisibles (U+200B…, BOM). */
export const cleanKey = (v: unknown) => String(v ?? '').replace(/[\s\u200B-\u200D\u2060\uFEFF"'`]/g, '');
const KEY_FIELDS = ['voicestudioKey', 'ttsBridgeToken', 'ttsopenKey', 'geminiKey', 'openaiKey', 'falKey', 'elevenKey', 'replicateKey', 'pexelsKey', 'pixabayKey'] as const;

export type FreeProvider = 'kokoro' | 'chatterbox' | 'piper' | 'fish';
export type VoiceProvider = 'eleven' | FreeProvider | 'device';
export interface FreeVoiceCfg { url: string; token: string; voice: string }
const emptyFree = (): Record<FreeProvider, FreeVoiceCfg> => ({ kokoro: { url: '', token: '', voice: 'ef_dora' }, chatterbox: { url: '', token: '', voice: '' }, piper: { url: '', token: '', voice: '' }, fish: { url: 'https://api.fish.audio/v1/tts', token: '', voice: '' } });

export interface Settings {
  mode: 'local' | 'cloud';
  /** Proveedor de LLM para analizar ideas: auto = Gemini si hay clave, si no OpenAI */
  llmProvider: 'auto' | 'gemini' | 'openai';
  geminiKey: string;
  openaiKey: string;
  falKey: string;
  elevenKey: string;
  geminiModel: string;
  openaiModel: string;
  elevenVoice: string;
  /** Motor de voz de «Locución» (independiente del motor del vídeo). */
  voiceProvider: VoiceProvider;
  /** Puente Blender 3D: URL del servidor y motor de render. */
  blenderUrl: string;
  blenderEngine: 'CYCLES' | 'EEVEE';
  /** Puente TTS (servidor Python): vacío = usa la URL del servidor Blender. */
  ttsBridgeUrl: string;
  ttsBridgeToken: string;
  kokoroVoice: string;
  /** Servidor Kokoro propio (opcional). Vacío = Kokoro 100 % local en el dispositivo (kokoro-js / WASM). */
  kokoroUrl: string;
  qwenRef: string;
  chatterboxRef: string;
  /** TTSOpen directo (compatible OpenAI /v1/audio/speech); vacío = vía puente /tts/ttsopen. */
  ttsopenUrl: string;
  ttsopenKey: string;
  ttsopenVoice: string;
  /** VoiceStudio (Docker/local, :3900): URL, PIN/API key, motor (omnivoice, cosyvoice, kittentts…) y voz/perfil clonado. */
  voicestudioUrl: string;
  voicestudioKey: string;
  voicestudioEngine: string;
  voicestudioVoice: string;
  elevenModel: string;
  /** voice_id libre de ElevenLabs (vacío = voz premade elegida arriba). */
  elevenVoiceId: string;
  /** Endpoints gratuitos/abiertos configurados por el usuario (Kokoro, Chatterbox, Piper, Fish Audio). */
  freeVoice: Record<FreeProvider, FreeVoiceCfg>;
  geminiTtsModel: string;
  replicateKey: string;
  pexelsKey: string;
  pixabayKey: string;
  /** Origen del metraje: auto = IA (si hay clave) → Pexels → Pixabay → local */
  footage: 'auto' | 'ai' | 'pexels' | 'pixabay' | 'local';
  aiProvider: 'fal' | 'replicate';
  aiMode: 't2v' | 'i2v';
  falVideoModel: string;
  falI2VModel: string;
  falImageModel: string;
  repVideoModel: string;
  repImageModel: string;
  grade: 'none' | 'cine' | 'doc' | 'moody' | 'vivid';
}
const KEY = 'avs.settings.v1';
const DEFAULT: Settings = {
  mode: 'local', llmProvider: 'auto', geminiKey: '', openaiKey: '', falKey: '', elevenKey: '',
  geminiModel: GEMINI_MODEL, openaiModel: 'gpt-4o-mini', elevenVoice: ELEVEN_DEFAULT, voiceProvider: 'eleven', blenderUrl: '', blenderEngine: 'EEVEE', ttsBridgeUrl: '', ttsBridgeToken: '', kokoroVoice: 'ef_dora', kokoroUrl: '', qwenRef: '', chatterboxRef: '', ttsopenUrl: '', ttsopenKey: '', ttsopenVoice: 'alloy', voicestudioUrl: '', voicestudioKey: '', voicestudioEngine: 'omnivoice', voicestudioVoice: 'default', elevenModel: 'eleven_multilingual_v2', elevenVoiceId: '', freeVoice: emptyFree(), geminiTtsModel: 'gemini-2.5-flash-preview-tts',
  replicateKey: '', pexelsKey: '', pixabayKey: '', footage: 'auto', aiProvider: 'fal', aiMode: 't2v',
  falVideoModel: 'fal-ai/kling-video/v1.6/standard/text-to-video', falI2VModel: 'fal-ai/kling-video/v1.6/standard/image-to-video', falImageModel: 'fal-ai/flux/dev',
  repVideoModel: 'kwaivgi/kling-v1.6-standard', repImageModel: 'black-forest-labs/flux-schnell', grade: 'cine',
};
const normalize = (x: Settings): Settings => {
  const o = { ...x }; for (const k of KEY_FIELDS) o[k] = cleanKey(o[k]);
  if (!o.geminiModel || /^gemini-[12]\.\d+-flash(-lite)?(-latest)?$/.test(o.geminiModel.trim())) o.geminiModel = GEMINI_MODEL; // modelos retirados para claves nuevas
  if (!o.geminiTtsModel) o.geminiTtsModel = 'gemini-2.5-flash-preview-tts';
  o.ttsBridgeUrl = String(o.ttsBridgeUrl || '').trim().replace(/\/+$/, ''); o.ttsopenUrl = String(o.ttsopenUrl || '').trim().replace(/\/+$/, ''); o.voicestudioUrl = String(o.voicestudioUrl || '').trim().replace(/\/+$/, ''); o.kokoroUrl = String(o.kokoroUrl || '').trim().replace(/\/+$/, '');
  o.blenderUrl = String(o.blenderUrl || '').trim().replace(/\/+$/, ''); if (o.blenderEngine !== 'CYCLES') o.blenderEngine = 'EEVEE';
  o.geminiModel = o.geminiModel.trim(); o.openaiModel = (o.openaiModel || 'gpt-4o-mini').trim();
  o.freeVoice = Object.fromEntries((Object.keys(emptyFree()) as FreeProvider[]).map((k) => [k, { ...emptyFree()[k], ...(o.freeVoice?.[k] ?? {}) }])) as Record<FreeProvider, FreeVoiceCfg>;
  return o;
};
let cur: Settings = (() => {
  try { return normalize({ ...DEFAULT, ...JSON.parse(localStorage.getItem(KEY) || '{}') }); } catch { return DEFAULT; }
})();
const subs = new Set<() => void>();
export const getSettings = () => cur;
export function setSettings(p: Partial<Settings>) {
  const q: Partial<Settings> = { ...p }; for (const k of KEY_FIELDS) if (k in q) q[k] = cleanKey(q[k]); // la clave guardada siempre está limpia
  cur = { ...cur, ...q };
  try { localStorage.setItem(KEY, JSON.stringify(cur)); } catch { /* almacenamiento no disponible */ }
  subs.forEach((f) => f());
}
/** Suscripción manual (la usa la sincronización con los ajustes unificados de IG Agent Studio). */
export const subscribeSettings = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const useSettings = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, getSettings);
/** True si el modo Cloud está activo y hay al menos una clave de LLM. */
export const hasLLM = () => cur.mode === 'cloud' && !!(cur.geminiKey || cur.openaiKey);
/** Hay una clave de LLM guardada (sin importar el modo): «Analizar idea» la usa siempre que exista. */
export const hasLLMKey = () => !!(cur.geminiKey || cur.openaiKey);
/** Proveedor de LLM efectivo según la preferencia y las claves disponibles. */
export const llmProviderNow = (): 'gemini' | 'openai' | null => (cur.llmProvider === 'openai' && cur.openaiKey ? 'openai' : cur.llmProvider === 'gemini' && cur.geminiKey ? 'gemini' : cur.geminiKey ? 'gemini' : cur.openaiKey ? 'openai' : null);
export const hasSTT = () => cur.mode === 'cloud' && !!(cur.geminiKey || cur.openaiKey);
export const hasAIVideo = () => cur.mode === 'cloud' && (cur.aiProvider === 'replicate' ? !!cur.replicateKey : !!cur.falKey);
export const hasStock = () => cur.mode === 'cloud' && !!(cur.pexelsKey || cur.pixabayKey);

/** Casting automático de voz Gemini según el tono de la historia (se puede sobrescribir a mano). */
export function castVoice(mood: string): string {
  return ({ telenovela_drama: 'Aoede', horror_suspense: 'Charon', mystery_lore: 'Fenrir', epic_action: 'Fenrir', warm_inspiring: 'Aoede', upbeat_trivia: 'Puck', tech_explainer: 'Puck' } as Record<string, string>)[mood] ?? 'Kore';
}
const MOOD_STYLE: Record<string, string> = { telenovela_drama: 'con interpretación teatral de telenovela española: emoción exagerada, jadeos de sorpresa, pausas dramáticas antes de cada revelación, voz quebrada y sollozos en el desamor, rabia vibrante en la traición e intensidad creciente hasta el final', horror_suspense: 'con tono grave, tenso y susurrante, pausas inquietantes', mystery_lore: 'con tono misterioso y solemne de documental', epic_action: 'con energía épica, firme y vibrante', warm_inspiring: 'con tono cálido, cercano e inspirador', upbeat_trivia: 'con tono ágil, curioso y entusiasta', tech_explainer: 'con tono claro, moderno y seguro' };
export const moodStyle = (m?: string) => (m && MOOD_STYLE[m]) || '';
