import type { CanvasOpts } from './canvasFallback';

export type Cat = 'Audio' | 'Corte y unión' | 'Subtítulos' | 'Formatos' | 'Filtros y color' | 'Velocidad';
export const CAT_LIST: Cat[] = ['Audio', 'Corte y unión', 'Subtítulos', 'Formatos', 'Filtros y color', 'Velocidad'];
export interface Field { key: string; label: string; type: 'range' | 'text' | 'textarea' | 'select' | 'clip'; min?: number; max?: number; step?: number; def: any; options?: string[] }
export interface BuildCtx { i: string; o: string; dur: number; w: number; h: number; hasAudio: boolean; p: Record<string, any> }
export type Special = 'silence' | 'subs' | 'srt' | 'concat' | 'caption-text' | 'overlay-text' | 'trim';
export interface ToolDef {
  id: string; cat: Cat; name: string; desc: string; icon: string; out: 'mp4' | 'mp3' | 'gif' | 'jpg' | 'srt';
  fields?: Field[]; special?: Special; build?: (c: BuildCtx) => string[]; cv?: (p: Record<string, any>, dur: number) => CanvasOpts;
}

export const ENC_V = ['-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '26', '-pix_fmt', 'yuv420p'];
export const ENC_A = ['-c:a', 'aac', '-b:a', '128k'];
const ENC = [...ENC_V, ...ENC_A];
const tempo = (x: number) => { const f: string[] = []; while (x > 2) { f.push('atempo=2'); x /= 2; } while (x < 0.5) { f.push('atempo=0.5'); x *= 2; } f.push(`atempo=${x.toFixed(3)}`); return f.join(','); };
const vf = (f: string) => (c: BuildCtx) => ['-i', c.i, '-vf', f, ...ENC, c.o];
const af = (f: (c: BuildCtx) => string) => (c: BuildCtx) => ['-i', c.i, '-af', f(c), '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k', c.o];
const speed = (x: number) => (c: BuildCtx) => ['-i', c.i, '-filter_complex', c.hasAudio ? `[0:v]setpts=${(1 / x).toFixed(4)}*PTS[v];[0:a]${tempo(x)}[a]` : `[0:v]setpts=${(1 / x).toFixed(4)}*PTS[v]`, '-map', '[v]', ...(c.hasAudio ? ['-map', '[a]'] : []), ...ENC, c.o];
const S = (n: number, d = 1) => (+n).toFixed(d);

export const TOOLS: ToolDef[] = [
  // ---- AUDIO (8)
  { id: 'extract-audio', cat: 'Audio', name: 'Extraer audio MP3', desc: 'Guarda solo la pista de audio', icon: '🎵', out: 'mp3', build: (c) => ['-i', c.i, '-vn', '-c:a', 'libmp3lame', '-q:a', '3', c.o] },
  { id: 'mute', cat: 'Audio', name: 'Quitar audio', desc: 'Vídeo sin sonido', icon: '🔇', out: 'mp4', build: (c) => ['-i', c.i, '-an', '-c:v', 'copy', c.o], cv: () => ({ mute: true }) },
  { id: 'loudnorm', cat: 'Audio', name: 'Normalizar volumen', desc: 'Loudness estándar de redes (-16 LUFS)', icon: '📊', out: 'mp4', build: af(() => 'loudnorm=I=-16:TP=-1.5:LRA=11'), cv: () => ({ gain: 1.6 }) },
  { id: 'vol-up', cat: 'Audio', name: 'Subir volumen', desc: 'Ganancia ajustable', icon: '🔊', out: 'mp4', fields: [{ key: 'db', label: 'Decibelios', type: 'range', min: 1, max: 20, step: 1, def: 6 }], build: af((c) => `volume=${c.p.db}dB`), cv: (p) => ({ gain: Math.pow(10, p.db / 20) }) },
  { id: 'vol-down', cat: 'Audio', name: 'Bajar volumen', desc: 'Reduce el nivel del audio', icon: '🔉', out: 'mp4', fields: [{ key: 'db', label: 'Decibelios', type: 'range', min: 1, max: 30, step: 1, def: 8 }], build: af((c) => `volume=-${c.p.db}dB`), cv: (p) => ({ gain: Math.pow(10, -p.db / 20) }) },
  { id: 'denoise', cat: 'Audio', name: 'Reducir ruido', desc: 'Filtro afftdn anti-ruido de fondo', icon: '🧹', out: 'mp4', fields: [{ key: 'nf', label: 'Nivel de ruido (dB)', type: 'range', min: -40, max: -10, step: 1, def: -25 }], build: af((c) => `afftdn=nf=${c.p.nf}`) },
  { id: 'fade-audio', cat: 'Audio', name: 'Fundido de audio', desc: 'Entrada y salida suaves', icon: '〰️', out: 'mp4', fields: [{ key: 'd', label: 'Duración (s)', type: 'range', min: 0.5, max: 4, step: 0.5, def: 1.5 }], build: af((c) => `afade=t=in:st=0:d=${c.p.d},afade=t=out:st=${Math.max(0, c.dur - c.p.d).toFixed(2)}:d=${c.p.d}`) },
  { id: 'echo', cat: 'Audio', name: 'Eco / reverb', desc: 'Añade espacio a la voz', icon: '🏛️', out: 'mp4', build: af(() => 'aecho=0.8:0.88:60|120:0.4|0.25') },
  // ---- CORTE Y UNIÓN (7)
  { id: 'trim', cat: 'Corte y unión', name: 'Recortar inicio–fin', desc: 'Conserva solo el tramo elegido', icon: '✂️', out: 'mp4', special: 'trim', fields: [{ key: 'start', label: 'Inicio (s)', type: 'range', min: 0, max: 60, step: 0.1, def: 0 }, { key: 'end', label: 'Fin (s)', type: 'range', min: 0, max: 60, step: 0.1, def: 5 }], build: (c) => ['-i', c.i, '-ss', S(c.p.start, 2), '-to', S(c.p.end, 2), ...ENC, c.o], cv: (p) => ({ keep: [[p.start, p.end]] }) },
  { id: 'half-1', cat: 'Corte y unión', name: 'Primera mitad', desc: 'Divide y guarda la 1ª parte', icon: '◧', out: 'mp4', build: (c) => ['-i', c.i, '-t', S(c.dur / 2, 2), ...ENC, c.o], cv: (_, d) => ({ keep: [[0, d / 2]] }) },
  { id: 'half-2', cat: 'Corte y unión', name: 'Segunda mitad', desc: 'Divide y guarda la 2ª parte', icon: '◨', out: 'mp4', build: (c) => ['-ss', S(c.dur / 2, 2), '-i', c.i, ...ENC, c.o], cv: (_, d) => ({ keep: [[d / 2, d]] }) },
  { id: 'silence', cat: 'Corte y unión', name: 'Quitar silencios', desc: 'Detecta volumen y corta las pausas', icon: '🤫', out: 'mp4', special: 'silence', fields: [{ key: 'db', label: 'Umbral (dB)', type: 'range', min: -60, max: -20, step: 1, def: -38 }, { key: 'min', label: 'Silencio mínimo (s)', type: 'range', min: 0.2, max: 2, step: 0.1, def: 0.5 }] },
  { id: 'concat', cat: 'Corte y unión', name: 'Unir con otro clip', desc: 'Concatena con un vídeo de tu galería', icon: '🔗', out: 'mp4', special: 'concat', fields: [{ key: 'other', label: 'Segundo clip', type: 'clip', def: '' }] },
  { id: 'reverse', cat: 'Corte y unión', name: 'Reproducir al revés', desc: 'Efecto reverso (clips cortos)', icon: '⏪', out: 'mp4', build: (c) => ['-i', c.i, '-vf', 'reverse', ...(c.hasAudio ? ['-af', 'areverse'] : []), ...ENC, c.o] },
  { id: 'loop', cat: 'Corte y unión', name: 'Repetir en bucle', desc: 'Repite el clip N veces', icon: '🔁', out: 'mp4', fields: [{ key: 'n', label: 'Repeticiones extra', type: 'range', min: 1, max: 5, step: 1, def: 2 }], build: (c) => ['-stream_loop', String(c.p.n), '-i', c.i, ...ENC, c.o] },
  // ---- SUBTÍTULOS (5)
  { id: 'subs-auto', cat: 'Subtítulos', name: 'Subtítulos automáticos', desc: 'Transcribe (Whisper/Gemini) y quema', icon: '💬', out: 'mp4', special: 'subs', fields: [{ key: 'style', label: 'Estilo', type: 'select', def: '0', options: ['Karaoke', 'Caja resaltada', 'Contorno grueso', 'Pop por palabra', 'Cuadro mecanografiado'] }, { key: 'text', label: 'Texto/guion (modo local, opcional)', type: 'textarea', def: '' }] },
  { id: 'subs-text', cat: 'Subtítulos', name: 'Subtítulos desde texto/SRT', desc: 'Pega un SRT o un guion', icon: '📝', out: 'mp4', special: 'caption-text', fields: [{ key: 'style', label: 'Estilo', type: 'select', def: '1', options: ['Karaoke', 'Caja resaltada', 'Contorno grueso', 'Pop por palabra', 'Cuadro mecanografiado'] }, { key: 'text', label: 'SRT o guion', type: 'textarea', def: '' }] },
  { id: 'title', cat: 'Subtítulos', name: 'Título superpuesto', desc: 'Texto fijo en la parte superior', icon: '🔠', out: 'mp4', special: 'overlay-text', fields: [{ key: 'text', label: 'Texto', type: 'text', def: 'Mi título' }, { key: 'pos', label: 'Posición', type: 'select', def: '0', options: ['top'] }] },
  { id: 'watermark', cat: 'Subtítulos', name: 'Marca de agua', desc: 'Texto semitransparente en la esquina', icon: '©️', out: 'mp4', special: 'overlay-text', fields: [{ key: 'text', label: 'Texto', type: 'text', def: '@tumarca' }, { key: 'pos', label: 'Posición', type: 'select', def: '0', options: ['corner'] }] },
  { id: 'srt', cat: 'Subtítulos', name: 'Exportar archivo .srt', desc: 'Solo la transcripción con tiempos', icon: '📄', out: 'srt', special: 'srt', fields: [{ key: 'text', label: 'Guion (modo local, opcional)', type: 'textarea', def: '' }] },
  // ---- FORMATOS (9)
  { id: 'fmt-916', cat: 'Formatos', name: 'Vertical 9:16', desc: 'Recorte central para Reels/TikTok', icon: '📱', out: 'mp4', build: vf("crop='min(iw,ih*9/16)':'min(ih,iw*16/9)',scale=720:1280"), cv: () => ({ target: { w: 720, h: 1280, mode: 'crop' } }) },
  { id: 'fmt-11', cat: 'Formatos', name: 'Cuadrado 1:1', desc: 'Recorte central para feed', icon: '⬜', out: 'mp4', build: vf("crop='min(iw,ih)':'min(ih,iw)',scale=720:720"), cv: () => ({ target: { w: 720, h: 720, mode: 'crop' } }) },
  { id: 'fmt-169', cat: 'Formatos', name: 'Horizontal 16:9 (fondo difuso)', desc: 'Rellena los lados con desenfoque', icon: '🖥️', out: 'mp4', build: (c) => ['-i', c.i, '-filter_complex', '[0:v]split[a][b];[a]scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,boxblur=20:5[bg];[b]scale=1280:720:force_original_aspect_ratio=decrease[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2', ...ENC, c.o], cv: () => ({ target: { w: 1280, h: 720, mode: 'blur' } }) },
  { id: 'compress', cat: 'Formatos', name: 'Comprimir', desc: 'Menos peso para compartir', icon: '🗜️', out: 'mp4', fields: [{ key: 'crf', label: 'Compresión (CRF)', type: 'range', min: 24, max: 40, step: 1, def: 32 }], build: (c) => ['-i', c.i, '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', String(c.p.crf), '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '96k', c.o], cv: (p) => ({ bitrate: Math.max(400_000, 4_000_000 - (p.crf - 24) * 230_000) }) },
  { id: 'res-720', cat: 'Formatos', name: 'Reducir a 720p', desc: 'Lado corto a 720 px', icon: '🎞️', out: 'mp4', build: vf("scale='if(gt(iw,ih),-2,720)':'if(gt(iw,ih),720,-2)'"), cv: () => ({ target: { w: 1280, h: 720, mode: 'scale' } }) },
  { id: 'res-480', cat: 'Formatos', name: 'Reducir a 480p', desc: 'Lado corto a 480 px', icon: '📼', out: 'mp4', build: vf("scale='if(gt(iw,ih),-2,480)':'if(gt(iw,ih),480,-2)'"), cv: () => ({ target: { w: 854, h: 480, mode: 'scale' }, bitrate: 1_500_000 }) },
  { id: 'gif', cat: 'Formatos', name: 'Convertir a GIF', desc: 'GIF animado con paleta optimizada', icon: '🖼️', out: 'gif', build: (c) => ['-i', c.i, '-vf', 'fps=12,scale=480:-1:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=128[p];[s1][p]paletteuse', '-loop', '0', c.o] },
  { id: 'to-mp4', cat: 'Formatos', name: 'Convertir a MP4 (H.264)', desc: 'Compatible con todos los móviles', icon: '🎬', out: 'mp4', build: (c) => ['-i', c.i, ...ENC, '-movflags', '+faststart', c.o], cv: () => ({}) },
  { id: 'frame', cat: 'Formatos', name: 'Extraer fotograma JPG', desc: 'Captura en un instante', icon: '📸', out: 'jpg', fields: [{ key: 't', label: 'Segundo', type: 'range', min: 0, max: 60, step: 0.1, def: 1 }], build: (c) => ['-ss', S(c.p.t, 2), '-i', c.i, '-frames:v', '1', '-q:v', '2', c.o] },
  // ---- FILTROS Y COLOR (8)
  { id: 'bw', cat: 'Filtros y color', name: 'Blanco y negro', desc: 'Desaturación completa', icon: '⚫', out: 'mp4', build: vf('hue=s=0'), cv: () => ({ filter: 'grayscale(1)' }) },
  { id: 'sepia', cat: 'Filtros y color', name: 'Sepia', desc: 'Tono vintage cálido', icon: '🟤', out: 'mp4', build: vf('colorchannelmixer=.393:.769:.189:0:.349:.686:.168:0:.272:.534:.131'), cv: () => ({ filter: 'sepia(1)' }) },
  { id: 'eq', cat: 'Filtros y color', name: 'Brillo y contraste', desc: 'Ajuste fino de imagen', icon: '☀️', out: 'mp4', fields: [{ key: 'b', label: 'Brillo', type: 'range', min: -0.3, max: 0.3, step: 0.02, def: 0.06 }, { key: 'c', label: 'Contraste', type: 'range', min: 0.6, max: 1.6, step: 0.05, def: 1.15 }], build: (c) => ['-i', c.i, '-vf', `eq=brightness=${c.p.b}:contrast=${c.p.c}`, ...ENC, c.o], cv: (p) => ({ filter: `brightness(${1 + +p.b}) contrast(${p.c})` }) },
  { id: 'vivid', cat: 'Filtros y color', name: 'Saturación vívida', desc: 'Colores más intensos', icon: '🌈', out: 'mp4', fields: [{ key: 's', label: 'Saturación', type: 'range', min: 0.5, max: 2.5, step: 0.1, def: 1.6 }], build: (c) => ['-i', c.i, '-vf', `eq=saturation=${c.p.s}`, ...ENC, c.o], cv: (p) => ({ filter: `saturate(${p.s})` }) },
  { id: 'blur', cat: 'Filtros y color', name: 'Desenfocar', desc: 'Blur gaussiano suave', icon: '🌫️', out: 'mp4', fields: [{ key: 'r', label: 'Radio', type: 'range', min: 2, max: 20, step: 1, def: 8 }], build: (c) => ['-i', c.i, '-vf', `boxblur=${c.p.r}`, ...ENC, c.o], cv: (p) => ({ filter: `blur(${p.r}px)` }) },
  { id: 'vignette', cat: 'Filtros y color', name: 'Viñeta', desc: 'Oscurece los bordes', icon: '⭕', out: 'mp4', build: vf('vignette=PI/4') },
  { id: 'sharpen', cat: 'Filtros y color', name: 'Nitidez', desc: 'Realza detalles', icon: '🔍', out: 'mp4', build: vf('unsharp=5:5:1.0:5:5:0.0') },
  { id: 'rotate', cat: 'Filtros y color', name: 'Rotar 90°', desc: 'Gira el vídeo en sentido horario', icon: '🔄', out: 'mp4', build: vf('transpose=1'), cv: () => ({ rotate: true }) },
  // ---- VELOCIDAD (4)
  { id: 'slow', cat: 'Velocidad', name: 'Cámara lenta 0.5×', desc: 'Mitad de velocidad', icon: '🐢', out: 'mp4', build: speed(0.5), cv: () => ({ speed: 0.5 }) },
  { id: 'fast', cat: 'Velocidad', name: 'Rápido 2×', desc: 'Doble de velocidad', icon: '🐇', out: 'mp4', build: speed(2), cv: () => ({ speed: 2 }) },
  { id: 'timelapse', cat: 'Velocidad', name: 'Timelapse 4×', desc: 'Cuatro veces más rápido', icon: '⏩', out: 'mp4', build: speed(4), cv: () => ({ speed: 4 }) },
  { id: 'speed-custom', cat: 'Velocidad', name: 'Velocidad personalizada', desc: 'De 0.25× a 8×', icon: '⏱️', out: 'mp4', fields: [{ key: 'x', label: 'Velocidad (×)', type: 'range', min: 0.25, max: 8, step: 0.25, def: 1.5 }], build: (c) => speed(+c.p.x)(c), cv: (p) => ({ speed: Math.min(8, +p.x) }) },
];
export const toolById = (id: string) => TOOLS.find((t) => t.id === id)!;
export const ENC_ALL = ENC;
