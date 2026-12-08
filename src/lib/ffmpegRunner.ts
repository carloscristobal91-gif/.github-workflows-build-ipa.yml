import { FFmpeg } from '@ffmpeg/ffmpeg';
import coreURL from '@ffmpeg/core?url';
import wasmURL from '@ffmpeg/core/wasm?url';

let ff: FFmpeg | null = null;
let loading: Promise<FFmpeg> | null = null;
let failed: string | null = null;
let logSink: (m: string) => void = () => {};
let progSink: (p: number) => void = () => {};

/** Carga ffmpeg.wasm (núcleo single-thread: no requiere SharedArrayBuffer ni cabeceras COOP/COEP). */
export function loadFF(): Promise<FFmpeg> {
  if (failed) return Promise.reject(new Error(failed));
  if (ff) return Promise.resolve(ff);
  if (!loading) {
    loading = (async () => {
      const f = new FFmpeg();
      f.on('log', ({ message }) => logSink(message));
      f.on('progress', ({ progress }) => progSink(Math.max(0, Math.min(1, progress))));
      await f.load({ coreURL, wasmURL });
      ff = f;
      return f;
    })().catch((e) => { failed = String(e?.message || e); loading = null; throw e; });
  }
  return loading;
}
export const ffReady = () => !!ff;
export const ffFailed = () => failed;

export interface FFInput { name: string; data: Blob | Uint8Array }
export interface FFResult { data: Uint8Array; log: string }

let queue: Promise<unknown> = Promise.resolve();
/** Ejecuta ffmpeg en serie. `expectFail` permite usarlo como sonda (-i sin salida). */
export function runFF(inputs: FFInput[], args: string[], out: string | null, onProgress?: (p: number) => void, onLog?: (l: string) => void, expectFail = false): Promise<FFResult> {
  const job = queue.then(async () => {
    const f = await loadFF();
    let log = '';
    logSink = (m) => { log += m + '\n'; onLog?.(m); };
    progSink = (p) => onProgress?.(p);
    for (const i of inputs) await f.writeFile(i.name, i.data instanceof Blob ? new Uint8Array(await i.data.arrayBuffer()) : i.data);
    let code = 0;
    try { code = await f.exec(args); } finally { logSink = () => {}; progSink = () => {}; }
    let data: Uint8Array = new Uint8Array();
    if (out && code === 0) { data = (await f.readFile(out)) as Uint8Array; await f.deleteFile(out).catch(() => {}); }
    for (const i of inputs) await f.deleteFile(i.name).catch(() => {});
    if (code !== 0 && !expectFail) throw new Error('ffmpeg salió con código ' + code + '\n' + log.split('\n').slice(-6).join('\n'));
    return { data, log };
  });
  queue = job.catch(() => {});
  return job;
}
