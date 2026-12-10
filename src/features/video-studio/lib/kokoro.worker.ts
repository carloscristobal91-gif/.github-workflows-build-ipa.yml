/// <reference lib="webworker" />
// Kokoro TTS en un Web Worker dedicado: descarga del modelo, compilación WASM e inferencia NUNCA corren en el hilo de la UI.
import { KokoroTTS, env } from 'kokoro-js';
import { chunkText, phonemizeEs } from './esPhonemes';

const ctx = self as unknown as DedicatedWorkerGlobalScope;
let tts: any = null; let starting: Promise<void> | null = null;
const post = (m: any, tr?: Transferable[]) => ctx.postMessage(m, tr ?? []);

async function init(o: { model: string; dtype: 'q4' | 'q8' | 'fp16' | 'fp32'; mjs: string; wasm: string }) {
  if (tts) return post({ type: 'ready' });
  if (!starting) starting = (async () => {
    const e: any = env; e.useBrowserCache = true; e.allowLocalModels = false;
    if (e.backends?.onnx?.wasm) { e.backends.onnx.wasm.wasmPaths = { mjs: o.mjs, wasm: o.wasm }; e.backends.onnx.wasm.numThreads = 1; e.backends.onnx.wasm.proxy = false; } // WebView sin SharedArrayBuffer: 1 hilo (ya estamos fuera de la UI)
    const files = new Map<string, { l: number; t: number }>(); let lastPct = -1, lastAt = 0;
    tts = await KokoroTTS.from_pretrained(o.model, { dtype: o.dtype, device: 'wasm', progress_callback: (p: any) => {
      if (!p?.file || !p.total) return; files.set(p.file, { l: p.loaded ?? 0, t: p.total }); let l = 0, t = 0; files.forEach((v) => { l += v.l; t += v.t; });
      const pct = t ? Math.min(99, Math.round((l / t) * 100)) : 0; const now = Date.now();
      if (pct !== lastPct && (now - lastAt > 150 || pct >= 99)) { lastPct = pct; lastAt = now; post({ type: 'progress', pct, mb: Math.round(l / 1048576), totalMb: Math.round(t / 1048576) }); }
    } });
  })();
  try { post({ type: 'compiling' }); await starting; post({ type: 'ready' }); } catch (er: any) { starting = null; post({ type: 'error', message: String(er?.message ?? er) }); }
}

async function synth(id: number, text: string, voice: string, speed: number) {
  try {
    if (!tts) throw new Error('modelo no inicializado');
    const chunks = chunkText(text); if (!chunks.length) throw new Error('texto vacío');
    const parts: any[] = [];
    for (const c of chunks) { const { input_ids } = tts.tokenizer(phonemizeEs(c), { truncation: true }); parts.push(await tts.generate_from_ids(input_ids, { voice, speed: Math.max(0.5, Math.min(2, speed)) })); }
    let wav: ArrayBuffer;
    if (parts.length === 1) wav = parts[0].toWav();
    else {
      const sr = parts[0].sampling_rate; const gap = Math.round(sr * 0.14); const all = new Float32Array(parts.reduce((n, p) => n + p.audio.length + gap, 0)); let o = 0;
      for (const p of parts) { all.set(p.audio, o); o += p.audio.length + gap; } // silencio entre frases
      wav = new parts[0].constructor(all, sr).toWav();
    }
    post({ type: 'audio', id, wav }, [wav]);
  } catch (er: any) { post({ type: 'error', id, message: String(er?.message ?? er) }); }
}

let queue: Promise<void> = Promise.resolve(); // una síntesis a la vez (el modelo no es reentrante)
ctx.onmessage = (ev: MessageEvent) => {
  const m = ev.data;
  if (m.type === 'init') void init(m);
  else if (m.type === 'synth') queue = queue.then(() => synth(m.id, m.text, m.voice, m.speed));
};
