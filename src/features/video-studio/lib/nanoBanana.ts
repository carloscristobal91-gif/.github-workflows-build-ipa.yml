// 🍌 Nano Banana: imágenes IA 9:16 con gemini-2.5-flash-image y tu clave de Gemini (Ajustes · BYOK). Nunca llama a Veo ni a ningún endpoint de vídeo de pago.
import { ApiError, logAdd } from './log';
import { getSettings } from './settings';
import { http } from './providers';
import { videoPrompt } from './production';
import { userContext, type MScene, type Project } from './project';
import { sanitizeNarration } from './text';

export const NANO_MODEL = 'gemini-2.5-flash-image';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const ASPECT: Record<string, string> = { '9:16': '9:16', '16:9': '16:9', '1:1': '1:1' };

/** Prompt de una IMAGEN fija (sin movimiento de cámara ni duración) con la memoria de marca / indicaciones del usuario. */
export function imagePrompt(s: MScene, i: number, P: Project): string {
  const base = videoPrompt(s, i, P).replace(/Cámara:[^.]*\.\s*/i, '').replace(/Duración:\s*\d+\s*s\.\s*/i, '').replace(/movimiento fluido y coherente con las demás escenas\./i, 'estilo coherente con las demás escenas.');
  const chars = (s.characters ?? []).slice(0, 2).map((c) => `${c.name} (${[c.outfitType, c.hairStyle].filter(Boolean).join(', ')})`).filter((x) => x.trim() !== '()').join('; ');
  const brand = userContext(P);
  return `${base} ${chars ? `Personajes con aspecto constante: ${chars}. ` : ''}${brand ? `Identidad de marca: ${brand}. ` : ''}Composición vertical 9:16 pensada para móvil: sujeto principal en el centro y el tercio inferior despejado para subtítulos. Sin texto, sin letras, sin marcas de agua ni logotipos.`.replace(/\s+/g, ' ').trim();
}
export const promptSig = (t: string) => { let h = 5381; for (let i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };

function b64ToBlob(b64: string, mime: string) { const bin = atob(b64); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new Blob([u], { type: mime || 'image/png' }); }

/** Una imagen. Reintenta 429/503 (cuota por minuto del plan gratuito); si la cuota diaria es 0 lanza un error claro. */
export async function nanoBananaImage(prompt: string, ratio = '9:16', onStatus?: (s: string) => void): Promise<Blob> {
  const key = getSettings().geminiKey; if (!key) throw new ApiError('nokey', 'Nano Banana necesita tu clave de Gemini (Ajustes · BYOK)', undefined, 'Nano Banana');
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${NANO_MODEL}:generateContent`;
  const body = { contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { responseModalities: ['IMAGE'], imageConfig: { aspectRatio: ASPECT[ratio] ?? '9:16' } } };
  let last: any;
  for (let a = 0; a < 3; a++) {
    try {
      const r = await http('Nano Banana', url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify(body) }, 90000); const j = await r.json();
      const parts: any[] = j?.candidates?.[0]?.content?.parts ?? []; const img = parts.map((p) => p.inlineData ?? p.inline_data).find((d) => d?.data);
      if (img) return b64ToBlob(img.data, img.mimeType ?? img.mime_type ?? 'image/png');
      const why = j?.promptFeedback?.blockReason ?? j?.candidates?.[0]?.finishReason ?? 'sin imagen'; throw new ApiError('empty', `Nano Banana no devolvió imagen (${why}): reformula la escena`, undefined, 'Nano Banana');
    } catch (e: any) {
      last = e; const msg = String(e?.message ?? e);
      if (/limit:\s*0|billing|FAILED_PRECONDITION|not available in your country/i.test(msg)) throw new ApiError('quota', 'Tu clave no tiene cuota de imágenes en el plan gratuito (o el país no está habilitado). Activa facturación en Google AI Studio o usa «📥 Importar clips de Gemini Pro / Flow».', e?.status, 'Nano Banana');
      if (e?.status === 429 || e?.status === 503 || e?.kind === 'rate') { const m = msg.match(/retry(?:Delay)?"?\s*[:in]*\s*"?(\d+)(?:\.\d+)?s/i); const wait = Math.min(45, m ? +m[1] + 1 : 12 * (a + 1)); onStatus?.(`cuota por minuto: espero ${wait} s…`); logAdd('warn', 'montage', `Nano Banana ${e.status}: reintento en ${wait} s`, 'Nano Banana'); await sleep(wait * 1000); continue; }
      throw e;
    }
  }
  throw last;
}
void sanitizeNarration;
