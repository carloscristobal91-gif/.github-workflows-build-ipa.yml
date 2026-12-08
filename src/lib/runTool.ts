import { ext as extOf, type VideoItem } from '../types';
import { runFF, loadFF, ffFailed } from './ffmpegRunner';
import { canvasProcess, type CanvasOpts } from './canvasFallback';
import { mediaDuration } from './recorder';
import { speechSegments } from './audio';
import { transcribe, type Seg } from './apiClient';
import { hasSTT } from './settings';
import { capBand, capPNG, parseSRT, syncText, textPNG, toCapItems, toSRT } from './captions';
import { ENC_ALL as ENC, toolById, type ToolDef } from './tools41';

export interface RunResult { blob: Blob; mime: string; cmd: string; engine: 'ffmpeg.wasm' | 'canvas'; kind: VideoItem['kind'] }
export interface RunCtx { onProgress: (p: number) => void; onLog: (l: string) => void; getClip?: (id: string) => VideoItem | undefined; probeOnly?: boolean }

const MIME: Record<string, string> = { mp4: 'video/mp4', mp3: 'audio/mpeg', gif: 'image/gif', jpg: 'image/jpeg', srt: 'text/plain' };
const KIND: Record<string, VideoItem['kind']> = { mp4: 'video', mp3: 'audio', gif: 'image', jpg: 'image', srt: 'text' };
const q = (a: string[]) => a.map((x) => (/[\s|;()'\[\]:,=]/.test(x) ? `"${x}"` : x)).join(' ');

async function probe(item: VideoItem, name: string) {
  const dur = item.duration || (await mediaDuration(item.blob));
  let w = 720, h = 1280, hasAudio = true;
  try {
    const r = await runFF([{ name, data: item.blob }], ['-i', name], null, undefined, undefined, true);
    const m = r.log.match(/Video:.*?(\d{2,5})x(\d{2,5})/); if (m) { w = +m[1]; h = +m[2]; }
    hasAudio = /Stream #\d+:\d+.*Audio:/.test(r.log);
  } catch { /* usa valores por defecto */ }
  return { dur, w, h, hasAudio };
}

export async function runTool(tool: ToolDef, item: VideoItem, p: Record<string, any>, ctx: RunCtx): Promise<RunResult> {
  let ffOk = true;
  try { ctx.onLog('Cargando ffmpeg.wasm…'); await loadFF(); } catch (e: any) { ffOk = false; ctx.onLog('ffmpeg.wasm no disponible (' + (ffFailed() || e?.message) + '). Usando respaldo Canvas/WebAudio.'); }
  return ffOk ? viaFFmpeg(tool, item, p, ctx) : viaCanvas(tool, item, p, ctx);
}

async function viaFFmpeg(tool: ToolDef, item: VideoItem, p: Record<string, any>, ctx: RunCtx): Promise<RunResult> {
  const inName = 'in.' + (extOf(item.mime) === 'bin' ? 'mp4' : extOf(item.mime)), outName = 'out.' + tool.out;
  const { dur, w, h, hasAudio } = await probe(item, inName);
  const mk = (args: string[], cmd = args): RunResult => ({ blob: null as any, mime: MIME[tool.out], cmd: 'ffmpeg ' + q(cmd), engine: 'ffmpeg.wasm', kind: KIND[tool.out] });
  const exec = async (inputs: { name: string; data: Blob | Uint8Array }[], args: string[], cmdShown?: string[]) => {
    const r = await runFF(inputs, args, outName, ctx.onProgress, ctx.onLog);
    const res = mk(args, cmdShown ?? args); res.blob = new Blob([r.data as BlobPart], { type: MIME[tool.out] }); return res;
  };
  const bc = { i: inName, o: outName, dur, w, h, hasAudio, p };
  const F: { name: string; data: Blob | Uint8Array }[] = [{ name: inName, data: item.blob }];

  switch (tool.special) {
    case 'silence': {
      ctx.onLog('Analizando volumen con WebAudio…');
      if (!hasAudio) throw new Error('Este clip no tiene pista de audio: no hay silencios que detectar');
      const { segs, duration } = await speechSegments(item.blob, +p.db, +p.min).catch(() => { throw new Error('No se pudo decodificar el audio del clip'); });
      if (!segs.length) throw new Error('No se detectó voz con ese umbral');
      if (segs.length === 1 && segs[0][0] < 0.15 && duration - segs[0][1] < 0.15) throw new Error('No hay silencios que quitar');
      ctx.onLog(`${segs.length} tramos con voz · se eliminan ${(duration - segs.reduce((a, s) => a + s[1] - s[0], 0)).toFixed(1)} s`);
      const ex = segs.slice(0, 120).map(([a, b]) => `between(t,${a.toFixed(2)},${b.toFixed(2)})`).join('+');
      const fc = `[0:v]select='${ex}',setpts=N/FRAME_RATE/TB[v]` + (hasAudio ? `;[0:a]aselect='${ex}',asetpts=N/SR/TB[a]` : '');
      return exec(F, ['-i', inName, '-filter_complex', fc, '-map', '[v]', ...(hasAudio ? ['-map', '[a]'] : []), ...ENC, outName]);
    }
    case 'concat': {
      const other = ctx.getClip?.(p.other); if (!other) throw new Error('Elige un segundo clip de tu galería');
      const o2 = 'in2.' + (extOf(other.mime) === 'bin' ? 'mp4' : extOf(other.mime)); const pr2 = await probe(other, o2);
      const W = Math.round(w / 2) * 2, H = Math.round(h / 2) * 2, both = hasAudio && pr2.hasAudio;
      const sc = (n: number) => `[${n}:v]scale=${W}:${H}:force_original_aspect_ratio=decrease,pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=30[v${n}]`;
      const fc = `${sc(0)};${sc(1)};` + (both ? `[v0][0:a][v1][1:a]concat=n=2:v=1:a=1[v][a]` : `[v0][v1]concat=n=2:v=1:a=0[v]`);
      return exec([...F, { name: o2, data: other.blob }], ['-i', inName, '-i', o2, '-filter_complex', fc, '-map', '[v]', ...(both ? ['-map', '[a]'] : []), ...ENC, outName]);
    }
    case 'subs': case 'caption-text': case 'srt': {
      const segs = await getSegs(tool, item, p, ctx, dur);
      if (tool.special === 'srt') { const b = new Blob([toSRT(segs)], { type: 'text/plain' }); return { blob: b, mime: 'text/plain', cmd: `# ${segs.length} segmentos → .srt`, engine: 'ffmpeg.wasm', kind: 'text' }; }
      const style = +p.style || 0; const items = toCapItems(segs, style);
      if (!items.length) throw new Error('Sin texto para subtitular');
      ctx.onLog(`Renderizando ${items.length} tarjetas de subtítulo…`);
      const { bh, y } = capBand(w, h); const inputs = [...F]; const chain: string[] = []; const extra: string[] = [];
      for (let i = 0; i < items.length; i++) {
        const nm = `c${i}.png`; inputs.push({ name: nm, data: await capPNG(items[i], w, h, style) }); extra.push('-i', nm);
        chain.push(`[${i === 0 ? '0:v' : 'v' + i}][${i + 1}:v]overlay=0:${y}:enable='between(t,${items[i].start.toFixed(2)},${items[i].end.toFixed(2)})'[v${i + 1}]`);
      }
      void bh;
      return exec(inputs, ['-i', inName, ...extra, '-filter_complex', chain.join(';'), '-map', `[v${items.length}]`, '-map', '0:a?', ...ENC_V_ONLY, '-c:a', 'copy', outName],
        ['-i', inName, '-i', 'c0.png…c' + (items.length - 1) + '.png', '-filter_complex', `[0:v][1:v]overlay=0:${y}:enable='between(t,a,b)'…`, ...ENC_V_ONLY, outName]);
    }
    case 'overlay-text': {
      const pos = tool.id === 'title' ? 'top' : 'corner'; const { png, x, y } = await textPNG(String(p.text || ' '), w, h, pos);
      return exec([...F, { name: 't.png', data: png }], ['-i', inName, '-i', 't.png', '-filter_complex', `[0:v][1:v]overlay=${x}:${y}`, '-map', '0:a?', ...ENC_V_ONLY, '-c:a', 'copy', outName]);
    }
    default: {
      if (!hasAudio && tool.cat === 'Audio' && tool.id !== 'mute') throw new Error('Este clip no tiene pista de audio (los vídeos de Hyperframes/Animate/3D se graban sin sonido; usa uno de Open Montage o súbelo del móvil)');
      const args = tool.build!(bc); return exec(F, args);
    }
  }
}
const ENC_V_ONLY = ENC.slice(0, 8);

async function getSegs(tool: ToolDef, item: VideoItem, p: Record<string, any>, ctx: RunCtx, dur: number): Promise<Seg[]> {
  const text = String(p.text || '').trim();
  if (tool.special === 'caption-text' && /-->/.test(text)) return parseSRT(text);
  if (tool.special !== 'caption-text' && hasSTT() && !text) {
    ctx.onLog('Transcribiendo con la API…');
    const buf = await runFF([{ name: 'a.mp4', data: item.blob }], ['-i', 'a.mp4', '-vn', '-ac', '1', '-ar', '16000', '-c:a', 'libmp3lame', '-b:a', '48k', 'a.mp3'], 'a.mp3', undefined, undefined);
    return transcribe(new Blob([buf.data as BlobPart], { type: 'audio/mpeg' }));
  }
  if (!text) throw new Error(hasSTT() ? 'Escribe un guion o usa Modo Cloud' : 'Sin API de transcripción: pega el guion y lo sincronizo con la voz detectada (o activa Modo Cloud en Ajustes)');
  ctx.onLog('Sincronizando texto con la voz detectada…');
  let speech: [number, number][] = [];
  try { speech = (await speechSegments(item.blob, -38, 0.35, 0.05)).segs; } catch { /* sin audio: reparte todo */ }
  return syncText(text, speech, dur);
}

// ------------------------- Respaldo Canvas -------------------------
async function viaCanvas(tool: ToolDef, item: VideoItem, p: Record<string, any>, ctx: RunCtx): Promise<RunResult> {
  const dur = item.duration || (await mediaDuration(item.blob));
  let o: CanvasOpts | undefined;
  if (tool.special === 'silence') { const { segs } = await speechSegments(item.blob, +p.db, +p.min); if (!segs.length) throw new Error('No se detectó voz'); o = { keep: segs }; }
  else if (tool.special === 'subs' || tool.special === 'caption-text') { const segs = await getSegsCanvas(tool, item, p, dur); o = { caps: { items: toCapItems(segs, +p.style || 0, 9999), style: +p.style || 0 } }; }
  else if (tool.special === 'overlay-text') o = { overlay: { text: String(p.text), pos: tool.id === 'title' ? 'top' : 'corner' } };
  else if (tool.cv) o = tool.cv(p, dur);
  if (!o || tool.out !== 'mp4') throw new Error(`"${tool.name}" necesita ffmpeg.wasm (no pudo cargarse en este navegador).`);
  const blob = await canvasProcess(item.blob, o, ctx.onProgress);
  return { blob, mime: blob.type, cmd: '# Respaldo Canvas + WebAudio + MediaRecorder\n' + JSON.stringify(o).slice(0, 300), engine: 'canvas', kind: 'video' };
}
async function getSegsCanvas(tool: ToolDef, item: VideoItem, p: Record<string, any>, dur: number): Promise<Seg[]> {
  const text = String(p.text || '').trim();
  if (/-->/.test(text)) return parseSRT(text);
  if (!text) throw new Error('Pega un guion para subtitular en modo respaldo');
  let speech: [number, number][] = []; try { speech = (await speechSegments(item.blob, -38, 0.35, 0.05)).segs; } catch { /* */ }
  void tool; return syncText(text, speech, dur);
}
export { toolById };
