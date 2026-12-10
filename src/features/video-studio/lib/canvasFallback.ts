import { newAudioContext } from './caps';
// Respaldo cuando ffmpeg.wasm no puede cargarse: procesa con <video> + Canvas + WebAudio + MediaRecorder (tiempo real).
import { startRecording } from './recorder';
import { drawCaption } from './blockRender';
import { PALETTES } from './blocks';
import type { CapItem } from './captions';

export interface CanvasOpts {
  keep?: [number, number][]; speed?: number; filter?: string; mute?: boolean; gain?: number;
  target?: { w: number; h: number; mode: 'crop' | 'blur' | 'scale' }; rotate?: boolean; bitrate?: number;
  caps?: { items: CapItem[]; style: number }; overlay?: { text: string; pos: 'top' | 'corner' };
}

export async function canvasProcess(blob: Blob, o: CanvasOpts, onProgress?: (p: number) => void): Promise<Blob> {
  const url = URL.createObjectURL(blob); const v = document.createElement('video'); v.src = url; v.playsInline = true; v.preload = 'auto'; v.crossOrigin = 'anonymous';
  await new Promise<void>((r, j) => { v.onloadedmetadata = () => r(); v.onerror = () => j(new Error('No se pudo abrir el vídeo')); });
  if (!isFinite(v.duration)) { v.currentTime = 1e9; await new Promise((r) => { v.ontimeupdate = r; setTimeout(r, 1500); }); }
  const dur = isFinite(v.duration) ? v.duration : 0, vw = v.videoWidth, vh = v.videoHeight;
  const keep = o.keep?.length ? o.keep : [[0, dur] as [number, number]];
  const rot = !!o.rotate; const sw = rot ? vh : vw, sh = rot ? vw : vh;
  let W = o.target?.w ?? sw, H = o.target?.h ?? sh;
  if (!o.target) { const k = Math.min(1, 1280 / Math.max(W, H)); W = Math.round((W * k) / 2) * 2; H = Math.round((H * k) / 2) * 2; }
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d')!;
  const AC = newAudioContext(); let dest: MediaStreamAudioDestinationNode | null = null;
  if (!o.mute) { try { dest = AC.createMediaStreamDestination(); const src = AC.createMediaElementSource(v); const gn = AC.createGain(); gn.gain.value = o.gain ?? 1; src.connect(gn); gn.connect(dest); } catch { /* sin audio */ } }
  v.muted = false; v.playbackRate = o.speed ?? 1;
  const rec = startRecording(c, 30, dest?.stream, o.bitrate ?? 5_000_000);
  const totalKeep = keep.reduce((a, s) => a + (s[1] - s[0]), 0); let done = 0, tOut = 0;
  const draw = () => {
    g.save(); g.filter = o.filter || 'none'; g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    const m = o.target?.mode ?? 'scale';
    const dr = (cover: boolean, blur = false) => {
      g.save(); if (blur) g.filter = 'blur(24px)'; g.translate(W / 2, H / 2); if (rot) g.rotate(Math.PI / 2);
      const k = cover ? Math.max(W / sw, H / sh) : Math.min(W / sw, H / sh); g.scale(k, k); g.drawImage(v, -vw / 2, -vh / 2); g.restore();
    };
    if (m === 'blur') { dr(true, true); g.filter = o.filter || 'none'; dr(false); } else dr(m === 'crop');
    g.restore();
    if (o.caps) { const it = o.caps.items.find((i) => tOut >= i.start && tOut < i.end); if (it) drawCaption(g, W, H, it.words, it.active, PALETTES[6], o.caps.style, 1, 0.7); }
    if (o.overlay) { g.font = `800 ${W * (o.overlay.pos === 'top' ? 0.07 : 0.035)}px Inter, sans-serif`; g.textAlign = o.overlay.pos === 'top' ? 'center' : 'right'; g.lineWidth = 8; g.strokeStyle = '#000'; g.fillStyle = '#fff'; g.globalAlpha = o.overlay.pos === 'top' ? 1 : 0.7; const x = o.overlay.pos === 'top' ? W / 2 : W * 0.97, y = o.overlay.pos === 'top' ? H * 0.1 : H * 0.97; if (o.overlay.pos === 'top') g.strokeText(o.overlay.text, x, y); g.fillText(o.overlay.text, x, y); g.globalAlpha = 1; }
  };
  let raf = 0; const loop = () => { draw(); raf = requestAnimationFrame(loop); }; raf = requestAnimationFrame(loop);
  await AC.resume();
  for (const [a, b] of keep) {
    v.currentTime = a; await new Promise((r) => { v.onseeked = r; setTimeout(r, 1500); });
    await v.play();
    await new Promise<void>((res) => {
      const chk = () => {
        tOut = done + (v.currentTime - a) / (o.speed ?? 1);
        onProgress?.(Math.min(1, (done + (v.currentTime - a)) / totalKeep));
        if (v.currentTime >= b - 0.03 || v.ended) { v.pause(); res(); } else requestAnimationFrame(chk);
      }; chk();
    });
    done += (b - a) / (o.speed ?? 1) * (o.speed ?? 1);
  }
  await new Promise((r) => setTimeout(r, 200)); cancelAnimationFrame(raf);
  const out = await rec.stop(); AC.close(); URL.revokeObjectURL(url); return out;
}
