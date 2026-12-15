/**
 * Procesado de archivos subidos EXCLUSIVAMENTE en RAM: se leen, se limpian de metadatos/PII, el usuario ve la vista previa
 * (AnonymizationPreviewModal) y la referencia al original se suelta al terminar. Nada se escribe en disco.
 *  - Imágenes: recompresión en canvas ⇒ desaparecen EXIF, GPS, modelo de cámara y miniaturas incrustadas.
 *  - Audio: se decodifica a PCM y se reescribe como WAV mono ⇒ desaparecen etiquetas ID3/INFO, título, artista, ubicación.
 *  - Texto (CSV, GPX, TXT, JSON, SRT): anonimización de DNI/IBAN/tarjetas/correos/teléfonos/direcciones + GPS a ~1 km; en GPX se quitan nombre, autor, hora y descripciones.
 *  - PDF: no se interpreta en el dispositivo; se rechaza antes de enviarlo a ningún sitio.
 */
import { anonymize, describeCounts } from "./piiAnonymizer";

export interface UploadPreview { title: string; items: Array<{ name: string; thumb?: string; text?: string; note?: string }>; notes: string[]; resolve: (ok: boolean) => void }
let current: UploadPreview | null = null; const subs = new Set<() => void>();
export const uploadPreviewSubscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const uploadPreviewCurrent = () => current;
export function confirmUpload(p: Omit<UploadPreview, "resolve">): Promise<boolean> {
  return new Promise((resolve) => { current = { ...p, resolve: (ok) => { current?.items.forEach((i) => { if (i.thumb?.startsWith("blob:")) URL.revokeObjectURL(i.thumb); }); current = null; subs.forEach((f) => f()); resolve(ok); } }; subs.forEach((f) => f()); });
}

const TEXT_RE = /\.(csv|tsv|gpx|txt|json|srt|vtt|md)$/i;
export async function sanitizeText(file: File): Promise<{ text: string; summary: string }> {
  let t = await file.text(); const notes: string[] = [];
  if (/\.gpx$/i.test(file.name) || /<gpx[\s>]/i.test(t.slice(0, 500))) {
    t = t.replace(/<(metadata|author|copyright|link|email)[\s\S]*?<\/\1>/gi, "").replace(/<(name|desc|cmt|time|src|keywords)>[\s\S]*?<\/\1>/gi, "");
    t = t.replace(/\b(lat|lon)="(-?\d+\.\d{3,})"/g, (_m, k, v) => `${k}="${parseFloat(v).toFixed(2)}"`); notes.push("GPX: nombre, autor, horas y descripciones eliminados; coordenadas a ~1 km");
  }
  const a = anonymize(t); if (a.total) notes.push(describeCounts(a.counts) + " ocultados");
  return { text: a.text, summary: notes.join(" · ") || "sin datos personales detectados" };
}

export async function sanitizeAudio(file: File, maxSeconds = 120): Promise<File> {
  const AC: typeof AudioContext = (window as any).AudioContext || (window as any).webkitAudioContext; const ctx = new AC();
  try {
    const buf = await ctx.decodeAudioData(await file.arrayBuffer()); const n = Math.min(buf.length, Math.floor(buf.sampleRate * maxSeconds)); const mono = new Float32Array(n);
    for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c); for (let i = 0; i < n; i++) mono[i] += d[i] / buf.numberOfChannels; }
    const out = new DataView(new ArrayBuffer(44 + n * 2)); const w = (o: number, s: string) => { for (let i = 0; i < s.length; i++) out.setUint8(o + i, s.charCodeAt(i)); };
    w(0, "RIFF"); out.setUint32(4, 36 + n * 2, true); w(8, "WAVEfmt "); out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 1, true); out.setUint32(24, buf.sampleRate, true); out.setUint32(28, buf.sampleRate * 2, true); out.setUint16(32, 2, true); out.setUint16(34, 16, true); w(36, "data"); out.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) out.setInt16(44 + i * 2, Math.max(-1, Math.min(1, mono[i])) * 0x7fff, true);
    return new File([out.buffer], file.name.replace(/\.[^.]+$/, "") + ".wav", { type: "audio/wav" });
  } finally { void ctx.close(); }
}

/** Audio de muestra de voz: limpia etiquetas, enseña vista previa y devuelve el WAV limpio (o lanza si el usuario cancela). */
export async function prepareAudioUpload(file: File): Promise<File> {
  const clean = await sanitizeAudio(file);
  const ok = await confirmUpload({ title: "Muestra de voz", items: [{ name: clean.name, note: `${(file.size / 1048576).toFixed(1)} MB → ${(clean.size / 1048576).toFixed(1)} MB (WAV mono, máx. 120 s)` }], notes: ["Etiquetas ID3/INFO (título, artista, ubicación, dispositivo) eliminadas", "Procesado solo en memoria; el original se descarta al terminar"] });
  if (!ok) throw new Error("Subida cancelada");
  return clean;
}
/** Texto/CSV/GPX: devuelve el texto anonimizado tras la confirmación. PDF se rechaza. */
export async function prepareTextUpload(file: File): Promise<string> {
  if (/\.pdf$/i.test(file.name) || file.type === "application/pdf") throw new Error("PDF no soportado: no se puede limpiar en el dispositivo");
  if (!TEXT_RE.test(file.name) && !file.type.startsWith("text/")) throw new Error("Formato no soportado");
  const { text, summary } = await sanitizeText(file);
  const ok = await confirmUpload({ title: "Archivo de texto", items: [{ name: file.name, text: text.slice(0, 800) + (text.length > 800 ? "…" : "") }], notes: [summary, "Procesado solo en memoria"] });
  if (!ok) throw new Error("Subida cancelada"); return text;
}
