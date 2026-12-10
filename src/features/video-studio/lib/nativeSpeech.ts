// Dictado por voz: SpeechRecognizer nativo de Android (plugin propio) con respaldo a Web Speech en navegadores.
import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { isNative } from './native';

interface SpeechPlugin {
  available(): Promise<{ available: boolean; permission: string }>;
  start(o: { lang: string }): Promise<void>; stop(): Promise<void>; cancel(): Promise<void>;
  addListener(ev: 'partial' | 'result' | 'error' | 'state', cb: (d: any) => void): Promise<PluginListenerHandle>;
}
const Native = registerPlugin<SpeechPlugin>('NativeSpeech');
export interface DictationHandlers { onPartial: (t: string) => void; onFinal: (t: string) => void; onError: (m: string) => void; onState: (listening: boolean) => void }
export const dictLang = (l: string) => (l === 'en' ? 'en-US' : l === 'es' ? 'es-ES' : l.length === 2 ? `${l}-${l.toUpperCase()}` : l);
const WebSR: any = typeof window !== 'undefined' ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition : null;
export const dictationSupported = () => isNative() || !!WebSR;

/** Empieza a escuchar (pide el permiso de micrófono al pulsar). Devuelve una función para parar. */
export async function startDictation(lang: string, h: DictationHandlers): Promise<() => void> {
  const L = dictLang(lang);
  if (isNative()) {
    const hs: PluginListenerHandle[] = [];
    const cleanup = () => hs.forEach((x) => x.remove().catch(() => {}));
    hs.push(await Native.addListener('partial', (d) => h.onPartial(String(d.text ?? ''))));
    hs.push(await Native.addListener('result', (d) => h.onFinal(String(d.text ?? ''))));
    hs.push(await Native.addListener('error', (d) => h.onError(String(d.message ?? 'Error de dictado'))));
    hs.push(await Native.addListener('state', (d) => { h.onState(!!d.listening); if (!d.listening) setTimeout(cleanup, 300); }));
    try { await Native.start({ lang: L }); } catch (e) { cleanup(); throw e; }
    return () => { Native.stop().catch(() => {}); };
  }
  if (!WebSR) throw new Error('Este navegador no permite dictado por voz. Usa la app de Android.');
  const r = new WebSR(); r.lang = L; r.interimResults = true; r.continuous = false;
  r.onstart = () => h.onState(true); r.onend = () => h.onState(false); r.onerror = (e: any) => h.onError(String(e?.error ?? 'error'));
  r.onresult = (e: any) => { let t = '', fin = false; for (let i = e.resultIndex; i < e.results.length; i++) { t += e.results[i][0].transcript; if (e.results[i].isFinal) fin = true; } fin ? h.onFinal(t) : h.onPartial(t); };
  r.start(); return () => { try { r.stop(); } catch { /* */ } };
}
