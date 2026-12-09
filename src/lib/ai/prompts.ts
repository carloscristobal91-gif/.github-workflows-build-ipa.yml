import { HOOK_FORMULAS, formulasForPrompt, getFormula } from "@/data/hookFormulas";
import type { AgentContext, SkillId } from "../types";
import { CLICHE_LIST_FOR_PROMPT } from "./humanize";
import { PROFILE_RUBRIC } from "./rubric";

export interface Prompt { system: string; user: string; temperature?: number }

function brandBlock(ctx: AgentContext, withRecent = true): string {
  const b = ctx.brand;
  const brand = b
    ? `MEMORIA DE MARCA
- Nicho: ${b.niche || "—"}
- Audiencia: ${b.target_audience || "—"}
- Oferta principal: ${b.main_offer || "—"}
- Tono de voz: ${b.tone_of_voice || "—"}
- Pilares de contenido: ${(b.content_pillars ?? []).join(" | ") || "—"}
- PALABRAS PROHIBIDAS (nunca las uses): ${(b.forbidden_words ?? []).join(", ") || "ninguna"}`
    : "MEMORIA DE MARCA: aún no configurada. Usa un tono cercano y genérico y sugiere completar el setup de marca.";
  const recent = withRecent && ctx.recent.length
    ? "\nÚLTIMOS TRABAJOS (evita repetir ángulos, hooks y temas; mantén coherencia):\n" +
      ctx.recent.map((r, i) => `${i + 1}. [${r.kind}] ${r.title} — ${r.summary}`).join("\n")
    : "";
  return brand + recent;
}

const JSON_RULE = `Respondes EXCLUSIVAMENTE con un único objeto JSON válido y compacto (sin markdown, sin explicaciones ni texto fuera del JSON) que cumpla el esquema indicado.`;

/** Skills de redacción: incluyen estilo y lista anti-clichés. */
const BASE = `Eres IG Agent Studio, un estratega y copywriter de Instagram de nivel senior. Escribes en español natural, concreto y sin relleno.
${JSON_RULE}
Prohibido el tono genérico de IA. Evita estos clichés: ${CLICHE_LIST_FOR_PROMPT.join("; ")}.`;

/** Skills de extracción/análisis: prompt mínimo (sin marca ni lista de clichés). */
const BASE_LITE = `Eres IG Agent Studio, analista de datos de Instagram. ${JSON_RULE}`;

/** Sin memoria de marca: extracción pura de datos. */
const NO_BRAND = new Set<SkillId>(["outlier_parse", "outlier_vision", "profile_vision"]);
/** Sin «últimos trabajos»: no necesitan evitar repeticiones. */
const NO_RECENT = new Set<SkillId>(["human", "comment", "reply", "dm", "outlier_parse", "outlier_vision", "profile_vision", "outlier_analyze", "outlier_adapt"]);
/** Análisis (no redacción): usan el prompt ligero. */
const LITE_BASE = new Set<SkillId>(["profile_audit", "monthly_audit", "outlier_parse", "outlier_vision", "profile_vision"]);

const HOOK_SCORE_RULES = `Puntuación del hook (1-10): +2 abre un bucle de curiosidad o promesa concreta, +2 es específico (cifra, plazo, nombre), +2 habla directo al espectador ("tú"), +2 cabe en ≤ 12 palabras / 3 s, +1 tensión o contraste, +1 coherente con la oferta. Sé estricto: un hook genérico no pasa de 6.`;

const REEL_SCHEMA = `{
 "title": "título interno corto",
 "hook": {"text": "frase del hook (0-3 s)", "formula_id": número 1-26 de las fórmulas, "seconds": "0-3s"},
 "script": [{"t": "0-3s", "voice": "lo que se dice", "onscreen": "texto en pantalla", "visual": "qué se ve"}],   // 5-8 tramos hasta 30-45 s
 "onscreen_text": ["textos en pantalla clave en orden"],
 "beat_sheet": [{"beat": "Hook|Problema|Giro|Valor|Prueba|CTA", "t": "0-3s", "purpose": "para qué sirve"}],
 "cta": "llamada a la acción final",
 "hook_score": número entero 1-10,
 "score_reason": "una frase explicando la nota"
}`;

export function buildPrompt(skill: SkillId, input: Record<string, any>, ctx: AgentContext): Prompt {
  // Contexto selectivo: solo marca (+ recientes si aportan) y las instrucciones de la skill activa.
  const brand = NO_BRAND.has(skill) ? "" : brandBlock(ctx, !NO_RECENT.has(skill));
  const base = LITE_BASE.has(skill) ? BASE_LITE : BASE;
  const sys = (extra: string) => [base, brand, extra].filter(Boolean).join("\n\n");

  switch (skill) {
    case "reel":
      return {
        system: sys(`SKILL: Guionista de Reels.\nFÓRMULAS DE HOOKS DISPONIBLES (elige la mejor y rellénala con datos reales del tema):\n${formulasForPrompt()}\n\n${HOOK_SCORE_RULES}\nEsquema JSON:\n${REEL_SCHEMA}`),
        user: `Escribe un guion de reel (30-45 s) sobre: "${input.idea}".${input.angle ? `\nÁngulo: ${input.angle}` : ""}${input.outlier ? `\nBásate en este outlier viral y adáptalo (no lo copies): ${input.outlier}` : ""}`,
      };
    case "hook_rewrite": {
      const f = (input.formula_ids as number[] | undefined)?.map((id) => getFormula(id)).filter(Boolean) ?? [];
      return {
        system: sys(`SKILL: Reescritor de hooks. Tu único trabajo es subir la puntuación del hook de un reel reescribiéndolo con una de estas fórmulas y ajustando el guion para que encaje.\nFÓRMULAS PERMITIDAS:\n${formulasForPrompt(f.length ? (f as any) : HOOK_FORMULAS)}\n\n${HOOK_SCORE_RULES}\nDevuelve el MISMO esquema que un reel completo:\n${REEL_SCHEMA}`),
        user: `Reel actual:\n${JSON.stringify(input.reel)}\nHook actual (nota ${input.score}/10): "${input.hook}"\nReescribe el hook con una fórmula distinta a las ya probadas (${(input.tried ?? []).join(", ") || "ninguna"}) y consigue ≥ 8.`,
      };
    }
    case "carousel":
      return {
        system: sys(`SKILL: Creador de Carruseles.\nEsquema JSON:\n{"title":"","slides":[{"n":1,"kind":"cover|body|cta","headline":"máx 8 palabras","body":"máx 30 palabras","micro_hook":"frase puente que empuja a deslizar (omitir en cover y cta si no aplica)"}],"caption":"caption sugerido"}\nReglas: portada con promesa fuerte, 5-8 slides de desarrollo (una idea por slide, cada una con micro_hook hacia la siguiente) y slide final con CTA único.`),
        user: `Tema del carrusel: "${input.topic}". Número de slides objetivo: ${input.slides ?? 8}.`,
      };
    case "story":
      return {
        system: sys(`SKILL: Secuencia de Stories (4 a 7 pantallas).\nEsquema JSON:\n{"title":"","goal":"objetivo de la secuencia","screens":[{"n":1,"text":"texto en pantalla","visual":"qué se ve/graba","sticker":{"type":"poll|question|link|quiz|slider|none","label":"texto del sticker"}}]}\nReglas: pantalla 1 engancha, mezcla cara a cámara y texto, usa al menos una encuesta o pregunta, y el sticker de enlace solo en la última.`),
        user: `Objetivo/tema: "${input.topic}". Pantallas: ${input.screens ?? 5}.`,
      };
    case "caption":
      return {
        system: sys(`SKILL: Copy & SEO para captions.\nEsquema JSON:\n{"title":"","hook":"gancho de 1-2 líneas que se ve ANTES del 'más'","body":"cuerpo escaneable con saltos de línea (\\n), frases cortas","keywords":["5-8 palabras clave SEO naturales"],"hashtags":["3-5 hashtags"],"cta":"CTA único","full":"caption completo listo para pegar"}\nReglas: el gancho debe funcionar solo; incluye las keywords dentro del texto de forma natural, no en bloque.`),
        user: `Tema del post: "${input.topic}".${input.script ? `\nGuion del reel al que acompaña:\n${input.script}` : ""}${input.keyword ? `\nKeyword principal: ${input.keyword}` : ""}`,
      };
    case "human":
      return {
        system: sys(`SKILL: Humanizador (ig-human). Reescribe el texto para que suene a una persona real hablando en Instagram.\nReglas: elimina clichés de IA, frases hechas y adjetivos grandilocuentes; frases cortas y variadas; mantén el sentido, los datos y la estructura (saltos de línea); respeta el tono de marca; NUNCA uses las palabras prohibidas.\nEsquema JSON: {"text":"texto reescrito","changes":["lista corta de cambios hechos"]}`),
        user: `Texto a humanizar:\n"""\n${input.text}\n"""${input.must_avoid?.length ? `\nAdemás evita estrictamente: ${input.must_avoid.join(", ")}` : ""}`,
        temperature: 0.7,
      };
    case "comment":
      return {
        system: sys(`SKILL: Comentarios Estratégicos de autoridad en cuentas grandes del nicho.\nEsquema JSON: {"comments":[{"angle":"añade dato|opina con matiz|pregunta inteligente","text":"comentario de 1-3 frases"}],"tip":"consejo de cuándo y cómo publicarlo"}\nReglas: exactamente 3 comentarios; aportan valor al post original, sin autopromoción, sin emojis genéricos, sin "gran post".`),
        user: `Cuenta grande: ${input.account || "(nicho)"}\nDe qué trata su publicación: "${input.post}"`,
      };
    case "reply":
      return {
        system: sys(`SKILL: Gestor de Respuestas. Clasifica cada comentario en exactamente una categoría: "Pregunta", "Lead" (muestra intención de compra), "Palabra clave" (escribe la palabra clave del CTA) o "Comunidad" (elogio, emoji, conversación).\nEsquema JSON: {"items":[{"original":"","category":"Pregunta|Lead|Palabra clave|Comunidad","reply":"respuesta óptima, breve y humana","next_action":"qué hacer después (DM, fijar, ignorar…)"}]}\nPalabra clave del CTA de la marca: "${input.keyword || "—"}".`),
        user: `Comentarios (uno por línea):\n${input.comments}`,
      };
    case "dm":
      return {
        system: sys(`SKILL: Guiones de DM sin fricción.\nEsquema JSON: {"title":"","steps":[{"stage":"Apertura|Cualificación|Entrega de enlace","message":"mensaje a enviar","if_reply":"cómo continuar según la respuesta","wait":"cuándo seguir si no responde"}]}\nReglas: 3 etapas mínimo (apertura, cualificación con 1-2 preguntas, entrega de enlace), mensajes cortos, cero presión, un solo enlace.`),
        user: `Situación: ${input.scenario}. Enlace/oferta a entregar: "${input.link || ctx.brand?.main_offer || "—"}".`,
      };
    case "profile_audit":
      return {
        system: sys(`SKILL: Auditor de Perfil con rúbrica de 12 criterios. Puntúa cada criterio de 0 al máximo indicado, con un hallazgo concreto y una corrección accionable.\nRÚBRICA:\n${PROFILE_RUBRIC.map((r) => `- ${r.id} (${r.area}) ${r.name} [máx ${r.max}]: ${r.hint}`).join("\n")}\nEsquema JSON: {"criteria":[{"id":"n1","score":0,"finding":"","fix":""}],"bios":["bio lista para copiar 1","bio 2","bio 3"],"summary":"diagnóstico en 2 frases","top_priorities":["3 prioridades"]}\nLas 3 bios: ≤ 150 caracteres, saltos de línea, distintas en enfoque. Incluye los 12 ids.`),
        user: `Datos del perfil:\nNombre (campo): ${input.name}\n@usuario: ${input.handle}\nBio actual:\n${input.bio}\nEnlace: ${input.link || "(ninguno)"}\nDestacadas (nombres y qué contienen): ${input.highlights || "(ninguna)"}`,
      };
    case "monthly_audit":
      return {
        system: sys(`SKILL: Auditoría Mensual de métricas. Recibirás las métricas del mes, las del mes anterior y la comparativa ya calculada en código (no recalcules los números).\nEsquema JSON: {"score":0-100,"diagnosis":"3-4 frases","wins":["qué mejoró"],"risks":["qué empeoró o preocupa"],"adjustments":[{"title":"","why":"","action":"acción concreta para el mes que viene"}]}\nReglas: exactamente 3 ajustes accionables, ordenados por impacto.`),
        user: `Mes actual: ${JSON.stringify(input.current)}\nMes anterior: ${JSON.stringify(input.previous ?? null)}\nComparativa calculada: ${JSON.stringify(input.comparison)}`,
      };
    case "outlier_parse":
      return {
        system: `${BASE_LITE}\nSKILL: Parser de texto libre → datos estructurados de cuentas referentes.\nEsquema JSON: {"accounts":[{"handle":"@cuenta","reels":[{"topic":"tema del reel","views":número entero}]}]}\nConvierte "12k"→12000, "1,2M"→1200000. Si no hay tema, usa "Reel N". No inventes datos.`,
        user: `Texto:\n"""\n${input.text}\n"""`,
        temperature: 0.1,
      };
    case "outlier_analyze":
      return {
        system: sys(`SKILL: Analista de outliers virales. Para cada reel ganador (ya calculado por código) detecta la fórmula de hook probable y crea una idea adaptada a la marca (no copies, adapta el ángulo).\nFÓRMULAS:\n${formulasForPrompt()}\nEsquema JSON: {"items":[{"handle":"","topic":"","formula_id":1-26,"detected_hook_formula":"nombre + plantilla breve","adapted_idea":"idea de reel adaptada en 2 frases con hook propuesto"}]}`),
        user: `Ganadores:\n${JSON.stringify(input.winners)}`,
      };
    case "outlier_adapt":
      return {
        system: sys(`SKILL: Adaptador de outliers. Crea una NUEVA versión adaptada de este reel viral para la marca, con un ángulo distinto al ya usado.\nEsquema JSON: {"detected_hook_formula":"","adapted_idea":"idea en 2-3 frases con hook propuesto"}\nFÓRMULAS:\n${formulasForPrompt()}`),
        user: `Reel viral de ${input.handle}: "${input.topic}" (${input.views} vistas, ${input.ratio}× su mediana). Versión previa: ${input.previous || "ninguna"}`,
      };
    case "outlier_vision":
      return {
        system: `${BASE_LITE}\nSKILL: Lector de capturas de Instagram. Recibes 1 o más capturas de perfiles/reels (pestaña Reels o cuadrícula con contadores de visualizaciones). Extrae SOLO lo que se ve; no inventes.\nEsquema JSON: {"accounts":[{"handle":"@cuenta","reels":[{"topic":"descripción corta del reel (o 'Reel N' si no se ve)","views":número entero}]}]}\nConvierte "12,5 mil"/"12.5K"→12500 y "1,2 M"→1200000. Si el @ no se ve, usa "@cuenta_captura".`,
        user: "Extrae las cuentas y las visualizaciones de cada reel visibles en las capturas.",
        temperature: 0.1,
      };
    case "profile_vision":
      return {
        system: `${BASE_LITE}\nSKILL: Lector de capturas de perfil de Instagram. Extrae SOLO lo visible; deja "" lo que no se vea.\nEsquema JSON: {"name":"campo nombre","handle":"@usuario","bio":"bio completa con saltos de línea","link":"enlace","highlights":"nombres de las destacadas separados por coma"}`,
        user: "Extrae los datos del perfil de las capturas.",
        temperature: 0.1,
      };
    case "transcribe":
      throw new Error("transcribe no usa prompt");
    case "plan":
      return {
        system: sys(`SKILL: Planificador semanal.\nEsquema JSON: {"days":[{"day_of_week":0,"format":"Reel|Carrusel|Story|Post|Live","topic":"tema concreto","best_time":"HH:MM"}]}\nReglas: 7 días (0=lunes), mezcla de formatos con mayoría de reels, alterna pilares de contenido, un día de descanso suave (solo stories).`),
        user: `Semana que empieza el ${input.week_start}. Objetivo: ${input.goal || "crecer y captar leads"}. Frecuencia deseada: ${input.frequency || "5 publicaciones"}.`,
      };
  }
}
