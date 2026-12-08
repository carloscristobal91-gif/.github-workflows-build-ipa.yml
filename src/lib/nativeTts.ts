// Voz real y gratuita del sistema Android (TextToSpeech.synthesizeToFile) → AudioBuffer. Sin osciladores ni red.
import { registerPlugin } from '@capacitor/core';
import { isNative } from './native';
import { newAudioContext } from './caps';

export interface NativeVoice { id: string; name: string; locale: string; quality: number; latency: number; network: boolean }
interface NativeTtsPlugin {
  check(o: { lang: string }): Promise<{ available: boolean; langOk: boolean; engine: string }>;
  voices(o: { lang: string }): Promise<{ voices: NativeVoice[] }>;
  synthesize(o: { text: string; lang: string; rate: number; pitch: number; voice: string }): Promise<{ base64: string; mime: string }>;
}
const Native = registerPlugin<NativeTtsPlugin>('NativeTts');
export const nativeTtsSupported = () => isNative();
export const ttsLang = (l: string) => (l === 'en' ? 'en-US' : l === 'es' ? 'es-ES' : l.length === 2 ? `${l}-${l.toUpperCase()}` : l);

/** Comprueba que hay motor e idioma instalados. Devuelve null si todo OK o el motivo si falla. */
export async function nativeTtsProblem(lang: string): Promise<string | null> {
  if (!isNative()) return 'La voz nativa solo existe en la app Android.';
  try { const r = await Native.check({ lang: ttsLang(lang) }); return r.langOk ? null : `Falta la voz «${ttsLang(lang)}» en el motor de voz del teléfono (Ajustes › Idioma › Salida de texto a voz).`; }
  catch (e: any) { return e?.message || 'Motor de voz no disponible.'; }
}

/** Sintetiza texto con la voz de Android y lo devuelve decodificado. Lanza Error con motivo legible. */
export async function nativeVoices(lang: string): Promise<NativeVoice[]> { if (!isNative()) return []; try { return (await Native.voices({ lang })).voices ?? []; } catch { return []; } }

export async function nativeSpeak(text: string, lang: string, rate = 1, pitch = 1, voice = ''): Promise<AudioBuffer> {
  if (!isNative()) throw new Error('La voz nativa solo existe en la app Android.');
  const r = await Native.synthesize({ text, lang: ttsLang(lang), rate, pitch, voice });
  const bin = atob(r.base64); const u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  const ctx = newAudioContext();
  try { return await ctx.decodeAudioData(u8.buffer); } finally { ctx.close(); }
}
