import { guardedAccess } from '@/utils/outboundNetworkGuard';
// Kokoro TTS 100 % local: kokoro-js (ONNX Runtime Web / WASM) en un Web Worker dedicado (lib/kokoro.worker.ts): la UI nunca se bloquea.
// Los pesos (≈90 MB, q8) y las voces se descargan UNA vez y quedan en CacheStorage (la caché de transformers.js / kokoro-js).
// kokoro-js solo fonemiza inglés: el español se fonemiza con lib/esPhonemes.ts y se entrega con generate_from_ids().
import { useSyncExternalStore } from 'react';
import { ApiError } from './log';
import { setHeavy } from './busy';

export const KOKORO_MODEL = 'onnx-community/Kokoro-82M-v1.0-ONNX';
const READY_KEY = 'avs.kokoro.ready.v1';

export interface KokoroState { phase: 'idle' | 'loading' | 'ready' | 'error'; pct: number; msg: string; mb: number }
let st: KokoroState = { phase: 'idle', pct: 0, msg: '', mb: 0 };
const subs = new Set<() => void>(); const set = (p: Partial<KokoroState>) => { st = { ...st, ...p }; subs.forEach((f) => f()); };
export const kokoroState = () => st;
export const useKokoroState = () => useSyncExternalStore((cb) => { subs.add(cb); return () => { subs.delete(cb); }; }, () => st, () => st);
/** ¿Ya se descargó el modelo alguna vez en este dispositivo? */
export const kokoroDownloaded = () => { try { return !!localStorage.getItem(READY_KEY); } catch { return false; } };

/** Cuantización del modelo. Medido en Hugging Face: q4 = 305 MB (más grande y lento en WASM), q8 = 92 MB (la más ligera que ejecuta bien en WASM/CPU). */
export const KOKORO_DTYPE = 'q8' as const;
const STALL_DL_MS = 25_000; // sin NINGÚN avance durante la descarga → respaldo
const STALL_COMPILE_MS = 60_000; // tras el 99 %: compilación WASM / sesión ONNX
const SYNTH_MS = 90_000;

let worker: Worker | null = null; let ready: Promise<void> | null = null;
type Pending = { res: (b: Blob) => void; rej: (e: any) => void; to: ReturnType<typeof setTimeout> }; const pend = new Map<number, Pending>(); let seq = 0;
const stallErr = (m: string) => new ApiError('timeout', `Kokoro local: ${m}`, undefined, 'Kokoro');
function kill() { try { worker?.terminate(); } catch { /* */ } worker = null; ready = null; pend.forEach((p) => { clearTimeout(p.to); p.rej(stallErr('se canceló')); }); pend.clear(); }

/** Carga perezosa en el worker: descarga (progreso real), compilación WASM. Con 25 s sin avance se aborta y el llamador usa Gemini / voz de Android. */
export async function loadKokoro(): Promise<void> {
  if (!ready && !kokoroDownloaded()) { // el Worker no pasa por el guard de red: se pide permiso aquí antes de descargar el modelo
    if (!(await guardedAccess('https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX', 'Descargar el modelo de voz local Kokoro (~92 MB, solo la primera vez)'))) throw new ApiError('network', 'Descarga de Kokoro bloqueada por Privacidad y Red', undefined, 'Kokoro');
  }
  return loadKokoroInner();
}
function loadKokoroInner(): Promise<void> {
  if (ready) return ready;
  ready = new Promise<void>((resolve, reject) => {
    let wd: ReturnType<typeof setTimeout>; let last = 0; let done = false; const finish = (fn: () => void) => { if (done) return; done = true; clearTimeout(wd); setHeavy(false); fn(); };
    const arm = () => { clearTimeout(wd); wd = setTimeout(() => finish(() => { const m = `sin respuesta tras ${Math.round((last >= 99 ? STALL_COMPILE_MS : STALL_DL_MS) / 1000)} s (red o memoria)`; kill(); set({ phase: 'error', msg: m }); reject(stallErr(m)); }), last >= 99 ? STALL_COMPILE_MS : STALL_DL_MS); };
    set({ phase: 'loading', pct: 0, mb: 0, msg: kokoroDownloaded() ? 'Cargando voz local…' : `Descargando voz Kokoro (${KOKORO_DTYPE}, solo la primera vez)…` }); setHeavy(true);
    let w: Worker; try { w = new Worker(new URL('./kokoro.worker.ts', import.meta.url)); } catch (er: any) { finish(() => { ready = null; set({ phase: 'error', msg: 'sin Web Workers' }); reject(new ApiError('network', `Kokoro local: no hay Web Workers (${er?.message ?? er})`, undefined, 'Kokoro')); }); return; }
    worker = w; arm();
    w.onerror = (e) => finish(() => { kill(); set({ phase: 'error', msg: String(e.message || 'error del worker').slice(0, 140) }); reject(new ApiError('network', `Kokoro local: error del worker (${String(e.message || '').slice(0, 100)})`, undefined, 'Kokoro')); });
    w.onmessage = (ev: MessageEvent) => {
      const m = ev.data;
      if (m.type === 'progress') { last = m.pct; set({ pct: m.pct, mb: m.mb }); if (!done) arm(); }
      else if (m.type === 'compiling') { if (!done) arm(); set({ msg: kokoroDownloaded() ? 'Cargando voz local…' : st.msg }); }
      else if (m.type === 'ready') { try { localStorage.setItem(READY_KEY, '1'); } catch { /* */ } set({ phase: 'ready', pct: 100, msg: 'Voz local lista' }); finish(resolve); }
      else if (m.type === 'audio') { const p = pend.get(m.id); if (p) { clearTimeout(p.to); pend.delete(m.id); p.res(new Blob([m.wav], { type: 'audio/wav' })); } }
      else if (m.type === 'error') {
        if (m.id != null) { const p = pend.get(m.id); if (p) { clearTimeout(p.to); pend.delete(m.id); p.rej(new ApiError('tts', `Kokoro local: ${String(m.message).slice(0, 140)}`, undefined, 'Kokoro')); } }
        else finish(() => { kill(); const msg = String(m.message); set({ phase: 'error', msg: msg.slice(0, 160) }); reject(new ApiError('network', `Kokoro local: no se pudo cargar el modelo (${/fetch|network|Failed|Load failed/i.test(msg) ? 'sin conexión para la primera descarga' : msg.slice(0, 120)})`, undefined, 'Kokoro')); });
      }
    };
    w.postMessage({ type: 'init', model: KOKORO_MODEL, dtype: KOKORO_DTYPE, mjs: new URL('ort/ort-jsep.js', document.baseURI).href, wasm: new URL('ort/ort-jsep.wasm', document.baseURI).href });
  });
  ready.catch(() => { ready = null; }); return ready;
}

/** Sintetiza en el worker → WAV (RawAudio.toWav()). speed 0.5–2; voces: ef_dora, em_alex, em_santa. */
export async function kokoroSynthLocal(text: string, voice: string, speed: number): Promise<Blob> {
  await loadKokoro(); const w = worker; if (!w) throw stallErr('el worker no está disponible');
  return new Promise<Blob>((res, rej) => { const id = ++seq; const to = setTimeout(() => { pend.delete(id); kill(); rej(stallErr(`la síntesis tardó más de ${SYNTH_MS / 1000} s`)); }, SYNTH_MS); pend.set(id, { res, rej, to }); w.postMessage({ type: 'synth', id, text, voice, speed }); });
}
export { chunkText } from './esPhonemes';
