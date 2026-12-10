import { FFmpeg } from '@ffmpeg/ffmpeg';
import { toBlobURL } from '@ffmpeg/util';
import { ApiError, logAdd } from './log';

// Núcleo SINGLE-THREAD (@ffmpeg/core, sin @ffmpeg/core-mt): no usa SharedArrayBuffer ni exige cabeceras COOP/COEP, que el WebView de Android no ofrece.
// El núcleo (~32 MB) NO se empaqueta: se descarga bajo demanda desde un CDN y el navegador/WebView lo cachea.
const CORE_VER = '0.12.10';
const CDNS = [`https://cdn.jsdelivr.net/npm/@ffmpeg/core@${CORE_VER}/dist/esm`, `https://unpkg.com/@ffmpeg/core@${CORE_VER}/dist/esm`];

let ff: FFmpeg | null = null;
let loading: Promise<FFmpeg> | null = null;
let failed: string | null = null;
let logSink: (m: string) => void = () => {};
let progSink: (p: number) => void = () => {};

/** Carga ffmpeg.wasm (núcleo single-thread: no requiere SharedArrayBuffer ni cabeceras COOP/COEP). */
export function loadFF(): Promise<FFmpeg> {
  if (ff) return Promise.resolve(ff);
  if (!loading) {
    loading = (async () => {
      const f = new FFmpeg();
      f.on('log', ({ message }) => logSink(message));
      f.on('progress', ({ progress }) => progSink(Math.max(0, Math.min(1, progress))));
      let lastErr: unknown;
      for (const base of CDNS) {
        try {
          logAdd('info', 'ffmpeg', `Descargando ffmpeg-core ${CORE_VER} (single-thread) de ${new URL(base).host}…`, 'ffmpeg.wasm');
          await f.load({ coreURL: await toBlobURL(`${base}/ffmpeg-core.js`, 'text/javascript'), wasmURL: await toBlobURL(`${base}/ffmpeg-core.wasm`, 'application/wasm') });
          ff = f; logAdd('ok', 'ffmpeg', 'ffmpeg.wasm cargado', 'ffmpeg.wasm'); return f;
        } catch (e) { lastErr = e; logAdd('warn', 'ffmpeg', `CDN ${new URL(base).host} falló: ${(e as any)?.message ?? e}`, 'ffmpeg.wasm'); }
      }
      throw new ApiError('ffmpeg', 'No se pudo descargar ffmpeg.wasm de jsDelivr ni de unpkg (¿sin conexión o bloqueo CORS del worker?): ' + String((lastErr as any)?.message ?? lastErr));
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
    if (code !== 0 && !expectFail) throw new ApiError('ffmpeg', 'ffmpeg salió con código ' + code + '\n' + log.split('\n').slice(-6).join('\n'));
    return { data, log };
  });
  queue = job.catch(() => {});
  return job;
}
