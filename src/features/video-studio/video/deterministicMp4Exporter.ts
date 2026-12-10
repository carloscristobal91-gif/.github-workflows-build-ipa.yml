// Exportador MP4 determinista: fotograma a fotograma (30 fps) con WebCodecs + mp4-muxer. No depende del reloj de tiempo real.
import { Muxer, ArrayBufferTarget } from 'mp4-muxer';
import { renderMixOffline, type VoiceWin, type MixOpts } from '../audio/mixer';

export const FPS = 30;
export interface ExportOpts {
  width: number; height: number; total: number; drawFrame: (t: number) => void | Promise<void>; canvas: HTMLCanvasElement;
  voices: VoiceWin[]; mix: MixOpts; onProgress?: (p: number, msg: string) => void; videoCodec?: string; audioCodec?: 'aac' | 'opus'; bitrate?: number; log?: (m: string) => void;
}
export async function canEncodeMp4(w: number, h: number, codec = 'avc1.42001f'): Promise<boolean> {
  const V = (window as any).VideoEncoder, A = (window as any).AudioEncoder; if (!V || !A) return false;
  try {
    const v = await V.isConfigSupported({ codec, width: w, height: h, bitrate: 4e6, framerate: FPS });
    const a = await A.isConfigSupported({ codec: 'mp4a.40.2', sampleRate: 48000, numberOfChannels: 2, bitrate: 128000 });
    return !!(v?.supported && a?.supported);
  } catch { return false; }
}
export async function exportDeterministicMp4(o: ExportOpts): Promise<{ blob: Blob; seconds: number; frames: number }> {
  const W = o.width & ~1, H = o.height & ~1, codec = o.videoCodec ?? 'avc1.42001f';
  const totalFrames = Math.ceil(o.total * FPS), seconds = totalFrames / FPS;
  o.log?.(`Exportando ${totalFrames} fotogramas @${FPS}fps (${seconds.toFixed(1)}s)`);
  o.onProgress?.(0, 'Mezclando audio…');
  const mixed = await renderMixOffline(o.voices, { ...o.mix, total: seconds });
  const sr = mixed.sampleRate, ch = 2;
  const target = new ArrayBufferTarget();
  const muxer = new Muxer({ target, video: { codec: codec.startsWith('vp') ? 'vp9' : 'avc', width: W, height: H, frameRate: FPS }, audio: { codec: o.audioCodec ?? 'aac', sampleRate: sr, numberOfChannels: ch }, fastStart: 'in-memory' });
  let err: any = null;
  const VE = (window as any).VideoEncoder, AE = (window as any).AudioEncoder, VF = (window as any).VideoFrame, AD = (window as any).AudioData;
  const venc = new VE({ output: (c: any, m: any) => muxer.addVideoChunk(c, m), error: (e: any) => { err = e; } });
  venc.configure({ codec, width: W, height: H, bitrate: o.bitrate ?? Math.round(W * H * 4), framerate: FPS });
  const aenc = new AE({ output: (c: any, m: any) => muxer.addAudioChunk(c, m), error: (e: any) => { err = e; } });
  aenc.configure({ codec: o.audioCodec === 'opus' ? 'opus' : 'mp4a.40.2', sampleRate: sr, numberOfChannels: ch, bitrate: 128000 });
  // audio primero (planar f32) en bloques de 1 s
  const L = mixed.getChannelData(0), R = mixed.numberOfChannels > 1 ? mixed.getChannelData(1) : L, blk = sr;
  for (let i = 0; i < L.length; i += blk) {
    const n = Math.min(blk, L.length - i), data = new Float32Array(n * 2); data.set(L.subarray(i, i + n), 0); data.set(R.subarray(i, i + n), n);
    const ad = new AD({ format: 'f32-planar', sampleRate: sr, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round(i / sr * 1e6), data }); aenc.encode(ad); ad.close();
    if (err) throw err;
  }
  await aenc.flush();
  const ctx = o.canvas.getContext('2d')!; void ctx;
  for (let f = 0; f < totalFrames; f++) {
    await o.drawFrame(f / FPS);
    const vf = new VF(o.canvas, { timestamp: Math.round(f * 1e6 / FPS), duration: Math.round(1e6 / FPS) });
    venc.encode(vf, { keyFrame: f % (FPS * 2) === 0 }); vf.close();
    if (err) throw err;
    while (venc.encodeQueueSize > 8) await new Promise(r => setTimeout(r, 4));
    if (f % 15 === 0) { o.onProgress?.(f / totalFrames, `Codificando fotograma ${f}/${totalFrames}`); await new Promise(r => setTimeout(r, 0)); }
  }
  await venc.flush(); venc.close(); aenc.close(); if (err) throw err;
  muxer.finalize();
  const blob = new Blob([target.buffer], { type: 'video/mp4' });
  o.log?.(`MP4 listo: ${seconds.toFixed(1)}s · ${(blob.size / 1048576).toFixed(1)} MB`);
  return { blob, seconds, frames: totalFrames };
}
