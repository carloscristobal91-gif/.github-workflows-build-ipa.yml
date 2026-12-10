// Kokoro TTS 100 % local: kokoro-js (ONNX Runtime Web / WASM) dentro del WebView, sin puente ni servidor.
// Los pesos (≈90 MB, q8) y las voces se descargan UNA vez y quedan en CacheStorage (la caché de transformers.js / kokoro-js).
// kokoro-js solo fonemiza inglés: el español se fonemiza con lib/esPhonemes.ts y se entrega con generate_from_ids().
import { useSyncExternalStore } from 'react';
import { Capacitor } from '@capacitor/core';
import { ApiError } from './log';
import { phonemizeEs } from './esPhonemes';

export const KOKORO_MODEL = 'onnx-community/Kokoro-82M-v1.0-ONNX';
const READY_KEY = 'avs.kokoro.ready.v1';

export interface KokoroState { phase: 'idle' | 'loading' | 'ready' | 'error'; pct: number; msg: string; mb: number }
let st: KokoroState = { phase: 'idle', pct: 0, msg: '', mb: 0 };
const subs = new Set<() => void>(); const set = (p: Partial<KokoroState>) => { st = { ...st, ...p }; subs.forEach((f) => f()); };
export const kokoroState = () => st;
export const useKokoroState = () => useSyncExternalStore((cb) => { subs.add(cb); return () => { subs.delete(cb); }; }, () => st, () => st);
/** ¿Ya se descargó el modelo alguna vez en este dispositivo? */
export const kokoroDownloaded = () => { try { return !!localStorage.getItem(READY_KEY); } catch { return false; } };

type Tts = { tokenizer: (t: string, o: any) => { input_ids: any }; generate_from_ids: (ids: any, o: { voice: string; speed: number }) => Promise<{ audio: Float32Array; sampling_rate: number; toWav: () => ArrayBuffer }> };
let loading: Promise<Tts> | null = null; let model: Tts | null = null;

/** Carga perezosa del modelo (primer uso). Muestra progreso en kokoroState → <KokoroDownloadBar/>. */
export function loadKokoro(): Promise<Tts> {
  if (model) return Promise.resolve(model); if (loading) return loading;
  loading = (async () => {
    const files = new Map<string, { l: number; t: number }>(); set({ phase: 'loading', pct: 0, msg: kokoroDownloaded() ? 'Cargando voz local…' : 'Descargando voz Kokoro (solo la primera vez)…', mb: 0 });
    // fetch original del WebView: el parche nativo de CapacitorHttp no hace streaming y duplicaría ~90 MB en base64
    const w = window as any; const prev = w.fetch; if (Capacitor.isNativePlatform() && w.CapacitorWebFetch) w.fetch = w.CapacitorWebFetch;
    try {
      const { KokoroTTS, env } = await import('kokoro-js'); const e: any = env;
      e.useBrowserCache = true; e.allowLocalModels = false;
      if (e.backends?.onnx?.wasm) { e.backends.onnx.wasm.wasmPaths = { mjs: new URL('ort/ort-jsep.js', document.baseURI).href, wasm: new URL('ort/ort-jsep.wasm', document.baseURI).href }; e.backends.onnx.wasm.numThreads = 1; e.backends.onnx.wasm.proxy = false; } // sin SharedArrayBuffer en el WebView: 1 hilo
      const tts = await KokoroTTS.from_pretrained(KOKORO_MODEL, { dtype: 'q8', device: 'wasm', progress_callback: (p: any) => {
        if (p?.file && p.total) { files.set(p.file, { l: p.loaded ?? 0, t: p.total }); let l = 0, t = 0; files.forEach((v) => { l += v.l; t += v.t; }); set({ pct: t ? Math.min(99, Math.round((l / t) * 100)) : 0, mb: Math.round(l / 1048576) }); }
      } });
      model = tts as unknown as Tts; try { localStorage.setItem(READY_KEY, '1'); } catch { /* */ } set({ phase: 'ready', pct: 100, msg: 'Voz local lista' }); return model;
    } catch (er: any) {
      loading = null; const m = String(er?.message ?? er); set({ phase: 'error', msg: m.slice(0, 160) });
      throw new ApiError('network', `Kokoro local: no se pudo cargar el modelo (${/fetch|network|Failed|Load failed/i.test(m) ? 'sin conexión para la primera descarga' : m.slice(0, 120)})`, undefined, 'Kokoro');
    } finally { w.fetch = prev; }
  })();
  return loading;
}

let chain: Promise<unknown> = Promise.resolve(); // el modelo no es reentrante: una síntesis a la vez
const SPLIT = /[^.!?…;:]+[.!?…;:]*/g;
/** Texto → trozos de ≤ ~200 caracteres (frases; si una frase es larga, por comas) para no pasar de 510 tokens. */
export function chunkText(text: string): string[] {
  const sents = (text.replace(/\s+/g, ' ').trim().match(SPLIT) ?? [text]).map((s) => s.trim()).filter(Boolean); const out: string[] = []; let cur = '';
  const flush = () => { if (cur) out.push(cur); cur = ''; };
  for (const s of sents) { const parts = s.length > 220 ? s.split(/(?<=,)\s+/) : [s]; for (const p of parts) { if ((cur + ' ' + p).length > 200) flush(); cur = cur ? cur + ' ' + p : p; } if (/[.!?…]$/.test(s) && cur.length > 120) flush(); }
  flush(); return out.filter((c) => /[\p{L}\d]/u.test(c));
}
/** Sintetiza en el dispositivo → WAV (RawAudio.toWav()). speed 0.5–2; voces: ef_dora, em_alex, em_santa. */
export function kokoroSynthLocal(text: string, voice: string, speed: number): Promise<Blob> {
  const job = chain.then(async () => {
    const tts = await loadKokoro(); const chunks = chunkText(text); if (!chunks.length) throw new ApiError('tts', 'Kokoro local: texto vacío', undefined, 'Kokoro');
    const parts: { audio: Float32Array; sampling_rate: number; toWav: () => ArrayBuffer; ctor: any }[] = [];
    for (const c of chunks) {
      const ph = phonemizeEs(c); const { input_ids } = tts.tokenizer(ph, { truncation: true });
      const a = await tts.generate_from_ids(input_ids, { voice, speed: Math.max(0.5, Math.min(2, speed)) }); parts.push({ audio: a.audio, sampling_rate: a.sampling_rate, toWav: () => a.toWav(), ctor: (a as any).constructor });
    }
    if (parts.length === 1) return new Blob([parts[0].toWav()], { type: 'audio/wav' });
    const sr = parts[0].sampling_rate; const gap = Math.round(sr * 0.14); const total = parts.reduce((n, p) => n + p.audio.length + gap, 0); const all = new Float32Array(total); let o = 0;
    for (const p of parts) { all.set(p.audio, o); o += p.audio.length + gap; } // hueco de silencio entre frases
    return new Blob([new parts[0].ctor(all, sr).toWav()], { type: 'audio/wav' });
  });
  chain = job.catch(() => undefined); return job;
}
