import { canRecord, recordError, canShareFiles, newAudioContext } from './caps';
import { ApiError, logAdd } from './log';
const MIMES = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
/** MIME types realmente soportados por este WebView, en orden de preferencia (mp4 → vp9 → vp8). */
export function supportedMimes(safe = false): string[] {
  if (!canRecord()) return [];
  const list = safe ? ['video/webm;codecs=vp8,opus', 'video/webm'] : MIMES;
  return list.filter((m) => { try { return MediaRecorder.isTypeSupported(m); } catch { return false; } });
}
export function pickMime(): { mime: string; ext: string } {
  const m = supportedMimes()[0] ?? '';
  return { mime: m, ext: m.includes('mp4') ? 'mp4' : 'webm' };
}

export interface Rec { stop: () => Promise<Blob>; mime: string; audio: 'mix' | 'silent' }
/** Datos técnicos de la última grabación (para el panel de revisión y el registro). */
export const lastRecording = { mime: '', audio: 'silent' as 'mix' | 'silent', bitrate: 0, w: 0, h: 0 };

/** Pista de audio silenciosa: garantiza que el archivo siempre tenga canal de audio (reproductores y editores no lo marcan como corrupto). */
function silentAudio(): { track: MediaStreamTrack | null; close: () => void } {
  try {
    const ac = newAudioContext(); const d = ac.createMediaStreamDestination(); const o = ac.createBufferSource(); o.buffer = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); o.loop = true; o.connect(d); o.start();
    return { track: d.stream.getAudioTracks()[0] ?? null, close: () => { try { o.stop(); ac.close(); } catch { /* */ } } };
  } catch { return { track: null, close: () => {} }; }
}

/** Graba un canvas + audio mezclado (AudioContext.createMediaStreamDestination) con MediaRecorder; prueba cada MIME hasta que el WebView lo acepta. */
export function startRecording(canvas: HTMLCanvasElement, fps = 30, audio?: MediaStream | null, vbps = 6_000_000, safe = false): Rec {
  if (!canRecord()) throw new Error(recordError());
  const stream = (canvas as any).captureStream(fps) as MediaStream;
  if (!stream.getVideoTracks().length) throw new ApiError('record', 'captureStream no produjo pista de vídeo (¿WebGL/Canvas sin contenido?)');
  let kind: 'mix' | 'silent' = 'silent'; let closeSilent = () => {};
  const at = audio?.getAudioTracks() ?? [];
  if (at.length) { at.forEach((t) => stream.addTrack(t)); kind = 'mix'; }
  else { const sa = silentAudio(); if (sa.track) stream.addTrack(sa.track); closeSilent = sa.close; }
  const bps = safe ? Math.min(vbps, 3_000_000) : vbps; const cands = supportedMimes(safe); let rec: MediaRecorder | null = null; let mime = ''; let lastErr: unknown;
  for (const m of [...cands, '']) {
    try { rec = new MediaRecorder(stream, { ...(m ? { mimeType: m } : {}), videoBitsPerSecond: bps, ...(kind === 'mix' ? { audioBitsPerSecond: 128_000 } : {}) }); mime = m; break; }
    catch (e) { lastErr = e; logAdd('warn', 'render', `MIME rechazado por el WebView: ${m || '(por defecto)'} — ${(e as any)?.message ?? e}`); }
  }
  if (!rec) throw new ApiError('codec', `MediaRecorder no aceptó ningún formato: ${(lastErr as any)?.message ?? lastErr}`);
  const chunks: Blob[] = []; let recErr: any = null;
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  rec.onerror = (e: any) => { recErr = e?.error ?? e; logAdd('error', 'render', 'MediaRecorder error: ' + (recErr?.message ?? recErr)); };
  rec.start(250);
  Object.assign(lastRecording, { mime: mime || 'video/webm', audio: kind, bitrate: bps, w: canvas.width, h: canvas.height });
  logAdd('info', 'render', `Grabando ${mime || 'video/webm (por defecto)'} · ${canvas.width}×${canvas.height} · ${(bps / 1e6).toFixed(1)} Mbps · audio ${kind === 'mix' ? 'mezclado (voz+música)' : 'silencioso (sin pista)'}`, 'Local');
  return {
    mime: mime || 'video/webm', audio: kind,
    stop: () => new Promise((res, rej) => {
      rec!.onstop = () => {
        closeSilent(); const type = (mime || 'video/webm').split(';')[0]; const b = new Blob(chunks, { type });
        if (!b.size) return rej(new ApiError('record', 'La grabación salió vacía' + (recErr ? ': ' + (recErr.message ?? recErr) : '')));
        res(b);
      };
      try { if (rec!.state === 'recording') rec!.requestData(); } catch { /* */ }
      if (rec!.state !== 'inactive') rec!.stop(); else rec!.onstop?.(new Event('stop'));
    }),
  };
}

/** Bucle de animación con reloj propio; resuelve cuando termina. */
export function runFor(seconds: number, frame: (t: number) => void, onProgress?: (p: number) => void, signal?: { cancelled: boolean }): Promise<void> {
  return new Promise((res) => {
    const t0 = performance.now();
    const loop = () => {
      const t = (performance.now() - t0) / 1000;
      if (signal?.cancelled || t >= seconds) { frame(Math.min(t, seconds)); onProgress?.(1); return res(); }
      frame(t);
      onProgress?.(t / seconds);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  });
}

export async function thumbOf(blob: Blob, kind = 'video'): Promise<string | undefined> {
  if (kind !== 'video') return undefined;
  const url = URL.createObjectURL(blob);
  try {
    const v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = url;
    await new Promise<void>((r, j) => { v.onloadeddata = () => r(); v.onerror = () => j(); setTimeout(j, 6000); });
    try { v.currentTime = Math.min(0.5, (v.duration || 1) / 2); await new Promise((r) => { v.onseeked = r; setTimeout(r, 1500); }); } catch { /* */ }
    const c = document.createElement('canvas');
    const k = 160 / Math.max(v.videoWidth || 160, v.videoHeight || 160);
    c.width = Math.max(2, (v.videoWidth || 160) * k); c.height = Math.max(2, (v.videoHeight || 160) * k);
    c.getContext('2d')!.drawImage(v, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.6);
  } catch { return undefined; } finally { URL.revokeObjectURL(url); }
}

/** Duración real de un archivo de vídeo/audio. MediaRecorder-webm devuelve Infinity → se corrige. */
export async function mediaDuration(blob: Blob): Promise<number> {
  const url = URL.createObjectURL(blob);
  try {
    const v = document.createElement('video');
    v.preload = 'metadata'; v.src = url;
    await new Promise<void>((r, j) => { v.onloadedmetadata = () => r(); v.onerror = () => j(); setTimeout(j, 6000); });
    if (!isFinite(v.duration)) {
      v.currentTime = 1e9;
      await new Promise((r) => { v.ontimeupdate = r; setTimeout(r, 2000); });
    }
    return isFinite(v.duration) ? v.duration : 0;
  } catch { return 0; } finally { URL.revokeObjectURL(url); }
}

export function download(blob: Blob, name: string) {
  if (isNative()) { void nativeShare(blob, name); return; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
export async function shareOrDownload(blob: Blob, name: string): Promise<'shared' | 'downloaded'> {
  if (await nativeShare(blob, name)) return 'shared';
  const f = new File([blob], name, { type: blob.type });
  if (canShareFiles(f)) {
    try { await navigator.share({ files: [f], title: name }); return 'shared'; } catch (e: any) { if (e?.name === 'AbortError') return 'shared'; }
  }
  download(blob, name);
  return 'downloaded';
}

import { shareNative, isNative } from './native';
const nativeShare = shareNative;
