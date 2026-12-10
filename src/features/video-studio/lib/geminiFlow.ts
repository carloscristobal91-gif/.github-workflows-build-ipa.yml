// 📥 Flujo híbrido: prompts 9:16 listos para pegar en Gemini web/app o Google Flow (clips generados con tu suscripción Google AI Pro, sin coste de API Veo).
import { fmtT, sceneSecs, spoken, videoPrompt } from './production';
import { userContext, type MScene, type Project } from './project';

/** Texto completo para copiar: cabecera con la memoria de marca + un bloque por escena (con la duración que debe tener el clip). */
export function geminiPromptPack(P: Project, scenes: MScene[], durs?: (number | undefined)[]): string {
  const brand = userContext(P); const title = P.concept.title || P.script.topic || P.concept.idea.slice(0, 60) || 'Reel';
  const head = [`🎬 ${title} — ${scenes.length} clips verticales 9:16`, brand ? `Memoria de marca / estilo: ${brand}` : '', 'Instrucciones: genera UN clip por escena, formato 9:16 vertical, sin texto, subtítulos ni logotipos en pantalla, mismo estilo visual y mismos personajes en todos los clips. En Flow/Gemini elige la duración más cercana (4-8 s): en IG Agent Studio se recorta o se repite automáticamente para igualar la locución.'].filter(Boolean).join('\n');
  const body = scenes.map((s, i) => { const secs = durs?.[i] ?? sceneSecs(s, P.style.rate); return `━━ ESCENA ${i + 1} · ~${fmtT(secs)} (${secs.toFixed(1)} s) ━━\nPROMPT: ${videoPrompt(s, i, P)}${brand ? ` Estilo de marca: ${brand}.` : ''}\nLOCUCIÓN (solo referencia, NO la incluyas en el vídeo): ${spoken(s)}`; }).join('\n\n');
  return `${head}\n\n${body}\n`;
}
