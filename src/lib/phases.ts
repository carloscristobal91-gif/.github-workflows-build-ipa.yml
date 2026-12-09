/** Textos de fase por skill: se avanza por tiempo transcurrido para que la espera nunca parezca colgada. */
const GENERIC = ["Analizando marca…", "Redactando…", "Puliendo el resultado…"];

export const PHASES: Record<string, string[]> = {
  reel: ["Analizando marca…", "Eligiendo fórmula de hook…", "Escribiendo el guion por segundos…", "Puntuando el hook…"],
  hook_rewrite: ["Analizando el hook actual…", "Probando otra fórmula…", "Reescribiendo el guion…"],
  carousel: ["Analizando marca…", "Redactando slides…", "Afinando micro-hooks…", "Ajustando el CTA final…"],
  story: ["Analizando marca…", "Ordenando las pantallas…", "Eligiendo stickers…"],
  caption: ["Analizando marca…", "Escribiendo el gancho…", "Añadiendo keywords SEO…"],
  human: ["Leyendo el texto…", "Quitando clichés de IA…", "Reescribiendo con tono natural…"],
  comment: ["Analizando el post…", "Escribiendo 3 comentarios de autoridad…"],
  reply: ["Clasificando comentarios…", "Redactando respuestas…"],
  dm: ["Analizando el contexto…", "Escribiendo apertura y cualificación…", "Preparando la entrega del enlace…"],
  profile_audit: ["Leyendo tu perfil…", "Puntuando los 12 criterios…", "Escribiendo 3 bios nuevas…"],
  monthly_audit: ["Comparando con el mes anterior…", "Buscando qué ajustar…", "Redactando 3 ajustes accionables…"],
  outlier_parse: ["Interpretando el texto…", "Estructurando cuentas y vistas…"],
  outlier_analyze: ["Detectando fórmulas de hook…", "Adaptando ideas a tu marca…"],
  outlier_adapt: ["Buscando otro ángulo…", "Adaptando la idea…"],
  outlier_vision: ["Leyendo la captura…", "Extrayendo cuentas y vistas…"],
  profile_vision: ["Leyendo la captura…", "Extrayendo bio, enlace y destacadas…"],
  transcribe: ["Subiendo el audio…", "Transcribiendo tu voz…"],
  plan: ["Revisando tus pilares…", "Distribuyendo formatos…", "Eligiendo franjas horarias…"],
  pipeline: ["Preparando el flujo…", "Escribiendo el guion…", "Humanizando y redactando caption…"],
};

export function phaseText(skill: string, elapsedSec: number): string {
  if (elapsedSec >= 22) return "Está tardando más de lo normal… puedes cancelar y reintentar";
  if (elapsedSec >= 14) return "Casi listo…";
  const list = PHASES[skill] ?? GENERIC;
  return list[Math.min(list.length - 1, Math.floor(elapsedSec / 3.5))];
}
