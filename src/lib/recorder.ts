import { canRecord, recordError, canShareFiles } from './caps';
export function pickMime(): { mime: string; ext: string } {
  if (!canRecord()) return { mime: '', ext: 'webm' };
  const c = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  for (const m of c) { let ok = false; try { ok = MediaRecorder.isTypeSupported(m); } catch { /* */ } if (ok) return { mime: m, ext: m.includes('mp4') ? 'mp4' : 'webm' }; }
  return { mime: '', ext: 'webm' };
}

export interface Rec { stop: () => Promise<Blob>; mime: string }

/** Graba un canvas (y opcionalmente pistas de audio) en tiempo real con MediaRecorder. */
export function startRecording(canvas: HTMLCanvasElement, fps = 30, audio?: MediaStream | null, vbps = 6_000_000): Rec {
  if (!canRecord()) throw new Error(recordError());
  const { mime } = pickMime();
  const stream = (canvas as any).captureStream(fps) as MediaStream;
  audio?.getAudioTracks().forEach((t) => stream.addTrack(t));
  const rec = new MediaRecorder(stream, { ...(mime ? { mimeType: mime } : {}), videoBitsPerSecond: vbps });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  rec.start(250);
  return {
    mime: mime || 'video/webm',
    stop: () =>
      new Promise((res) => {
        rec.onstop = () => res(new Blob(chunks, { type: (mime || 'video/webm').split(';')[0] }));
        if (rec.state !== 'inactive') rec.stop();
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
  if (Capacitor.isNativePlatform()) { void nativeShare(blob, name); return; }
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

// ---- Integración nativa (Capacitor/Android): los WebView no descargan blobs ni comparten archivos con <a download> ----
import { Capacitor } from '@capacitor/core';
async function nativeShare(blob: Blob, name: string): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false;
  try {
    const [{ Filesystem, Directory }, { Share }] = await Promise.all([import('@capacitor/filesystem'), import('@capacitor/share')]);
    const data: string = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = () => rej(r.error); r.readAsDataURL(blob); });
    const f = await Filesystem.writeFile({ path: name, data, directory: Directory.Cache });
    await Share.share({ title: name, url: f.uri, dialogTitle: 'Guardar o compartir' });
    return true;
  } catch (e: any) { if (/cancel/i.test(String(e?.message))) return true; return false; }
}
