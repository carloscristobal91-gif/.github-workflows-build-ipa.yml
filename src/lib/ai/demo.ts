import { HOOK_FORMULAS, getFormula, pickFormulas } from "@/data/hookFormulas";
import type { AgentContext, SkillId } from "../types";
import { localHumanize } from "./humanize";
import { PROFILE_RUBRIC } from "./rubric";

/* ─────────────  Heurística de puntuación de hooks (código, no LLM)  ───────────── */
export function heuristicHookScore(hook: string): number {
  const h = hook.toLowerCase();
  const words = h.split(/\s+/).filter(Boolean).length;
  let s = 3;
  if (/\d/.test(h)) s += 2;
  if (/\b(tu|tus|te|ti|tú|estás|haces|sabes|comet|quédate|deja|dijeron)/.test(h)) s += 1;
  if (/(secreto|nadie|error|por qué|¿|quédate|final|pasa cuando|lo contrario|al revés|perdiendo|señales|ya no funciona|casi tiro)/.test(h)) s += 2;
  if (words <= 14) s += 1;
  if (/(\bpero\b|\bsin\b|ya no|deja de|al revés|no es lo que)/.test(h)) s += 1;
  return Math.max(1, Math.min(10, s));
}

const HOOK_BUILDERS: Record<number, (t: string) => string> = {
  1: (t) => `Lo que nadie te cuenta sobre ${t}, y deberías saber hoy.`,
  2: (t) => `Esto es lo que pasa cuando aplicas ${t} durante 14 días.`,
  3: (t) => `El secreto detrás de ${t} no es lo que crees.`,
  4: (t) => `¿Sabes por qué ${t} no te funciona? La razón es sencilla.`,
  5: (t) => `Quédate hasta el final: te enseño ${t} y el último punto lo cambia todo.`,
  6: (t) => `Deja de hacer ${t} a ciegas si quieres resultados reales.`,
  7: (t) => `Lo de siempre con ${t} ya no funciona. Esto sí, en 2026.`,
  8: (t) => `Te dijeron que ${t} es difícil. Es justo al revés.`,
  9: (t) => `Con solo tu móvil conseguí resultados con ${t}. Sin equipo ni edición.`,
  10: (t) => `Mi mejor consejo sobre ${t} es no hacer lo que hace todo el mundo.`,
  11: (t) => `El error número 1 que cometes con ${t}.`,
  12: (t) => `Si haces esto con ${t}, estás perdiendo el 70 % de tu alcance.`,
  13: (t) => `3 señales de que estás haciendo mal ${t} (la 2 duele).`,
  14: (t) => `Por qué no avanzas con ${t} aunque lo intentes cada día.`,
  15: (t) => `De cero a resultados con ${t} en 30 días: esto es exactamente lo que hice.`,
  16: (t) => `Probé ${t} durante 30 días y este fue el resultado.`,
  17: (t) => `Este reel sobre ${t} me trajo 14 clientes y no fue el que más trabajé.`,
  18: (t) => `Cómo conseguí resultados con ${t} sin gastar ni un euro.`,
  19: (t) => `5 cosas que haría con ${t} si empezara desde cero.`,
  20: (t) => `4 herramientas gratis para ${t} (la última es mi favorita).`,
  21: (t) => `Checklist en 6 pasos para ${t} antes de publicar.`,
  22: (t) => `7 ejemplos de ${t} que funcionan (copia el 3).`,
  23: (t) => `Hace un año yo no entendía ${t}. Hoy vivo de ello. Esto cambió.`,
  24: (t) => `Mi cliente me dijo: “${t} no me funciona”. Y tenía razón.`,
  25: (t) => `Casi tiro la toalla con ${t}. Lo que hice después…`,
  26: (t) => `Ayer me pasó algo con ${t} que explica por qué no avanzas.`,
};

export function buildHookFromFormula(formulaId: number, topic: string): string {
  const f = getFormula(formulaId) ?? HOOK_FORMULAS[0];
  return (HOOK_BUILDERS[f.id] ?? HOOK_BUILDERS[1])(shortTopic(topic));
}

export function shortTopic(s: string): string {
  const t = (s || "tu contenido").replace(/[.!?¿¡"]/g, "").trim().toLowerCase().replace(/^(por qué|porque|cómo|como|qué|que|cuándo|cuando)\s+/, "");
  const w = t.split(/\s+/);
  return w.slice(0, 7).join(" ");
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const brandNiche = (c: AgentContext) => c.brand?.niche || "tu nicho";
const brandAud = (c: AgentContext) => c.brand?.target_audience || "tu audiencia";
const brandOffer = (c: AgentContext) => c.brand?.main_offer || "tu oferta";

/* ─────────────  Generadores demo por skill  ───────────── */
export function demoReel(input: Record<string, any>, ctx: AgentContext, opts: { weak?: boolean; formulaId?: number } = {}) {
  const topic = shortTopic(input.idea || "tu tema");
  const weak = opts.weak ?? true;
  const formulaId = opts.formulaId ?? 11;
  const hookText = weak ? `Hoy quiero hablarte de ${topic}` : buildHookFromFormula(formulaId, topic);
  const score = heuristicHookScore(hookText);
  const niche = brandNiche(ctx), aud = brandAud(ctx), offer = brandOffer(ctx);
  return {
    title: cap(topic),
    hook: { text: hookText, formula_id: weak ? null : formulaId, seconds: "0-3s" },
    script: [
      { t: "0-3s", voice: hookText, onscreen: hookText.length > 60 ? hookText.slice(0, 57) + "…" : hookText, visual: "Plano medio, mirando a cámara, sin intro ni logo." },
      { t: "3-9s", voice: `Si trabajas en ${niche}, seguro te suena: haces lo que “toca” con ${topic} y no pasa nada.`, onscreen: "Te suena, ¿verdad?", visual: "Corte rápido + gesto de frustración." },
      { t: "9-20s", voice: `El problema no es el esfuerzo. Es que ${aud} necesita ver un resultado concreto antes de confiar. Empieza por una sola promesa clara y úsala en todo.`, onscreen: "1 promesa = 1 resultado", visual: "Pantalla o pizarra con el ejemplo antes/después." },
      { t: "20-32s", voice: `Paso uno: escribe el resultado en una frase. Paso dos: enséñalo con un caso real. Paso tres: pide solo una acción.`, onscreen: "1 · Resultado  2 · Caso real  3 · Una acción", visual: "Tres textos que aparecen al ritmo de la voz." },
      { t: "32-40s", voice: `Con este orden, mis guardados se multiplicaron en cuatro semanas. Lo bueno es que no necesitas más seguidores para probarlo.`, onscreen: "Guardados ×3 en 4 semanas", visual: "Captura de estadísticas (reales)." },
      { t: "40-45s", voice: `Si quieres ${offer.toLowerCase()}, escríbeme “QUIERO” por mensaje y te lo mando.`, onscreen: "Escribe QUIERO", visual: "Señalas hacia abajo, plano final." },
    ],
    onscreen_text: [hookText, "Te suena, ¿verdad?", "1 promesa = 1 resultado", "1 · Resultado  2 · Caso real  3 · Una acción", "Guardados ×3 en 4 semanas", "Escribe QUIERO"],
    beat_sheet: [
      { beat: "Hook", t: "0-3s", purpose: "Detener el scroll con una promesa o tensión concreta" },
      { beat: "Problema", t: "3-9s", purpose: "Identificación: que el espectador se vea reflejado" },
      { beat: "Giro", t: "9-20s", purpose: "Cambiar la creencia: el problema no es el esfuerzo" },
      { beat: "Valor", t: "20-32s", purpose: "Método en 3 pasos fácil de guardar" },
      { beat: "Prueba", t: "32-40s", purpose: "Credibilidad con un dato real" },
      { beat: "CTA", t: "40-45s", purpose: "Una sola acción: palabra clave por DM" },
    ],
    cta: `Escribe “QUIERO” por mensaje`,
    hook_score: score,
    score_reason: score >= 8 ? "Específico, directo y con tensión; cabe en 3 s." : "Genérico: no promete un resultado concreto ni abre un bucle de curiosidad.",
  };
}

export function demoCarousel(input: Record<string, any>, ctx: AgentContext) {
  const topic = shortTopic(input.topic || "tu tema");
  const n = Math.max(5, Math.min(10, Number(input.slides) || 8));
  const body = [
    ["Define un solo resultado", "Antes de crear nada, escribe qué quiere conseguir tu persona ideal en una frase."],
    ["Elimina lo que sobra", "Cada slide, una idea. Si necesitas explicar dos cosas, son dos slides."],
    ["Usa un ejemplo real", "Un caso concreto vale más que diez consejos generales."],
    ["Pon números", "Plazos, cantidades y porcentajes hacen creíble cualquier promesa."],
    ["Cierra con una acción", "Pide solo una cosa: guardar, comentar o escribirte."],
    ["Revisa el orden", "El slide 2 decide si se desliza o se abandona. Cuídalo."],
    ["Repite el patrón", "Cuando funcione, conviértelo en tu plantilla semanal."],
  ];
  const slides: any[] = [{ n: 1, kind: "cover", headline: cap(`${topic}: guía en ${n - 2} pasos`), body: `Para ${brandAud(ctx)} que quiere resultados sin humo.`, micro_hook: "Desliza →" }];
  for (let i = 0; i < n - 2; i++) {
    const [h, b] = body[i % body.length];
    slides.push({ n: i + 2, kind: "body", headline: `${i + 1}. ${h}`, body: b, micro_hook: i < n - 3 ? "Y lo siguiente es lo que casi nadie hace →" : "El último paso es el que cambia todo →" });
  }
  slides.push({ n, kind: "cta", headline: "¿Lo guardas para aplicarlo?", body: `Guarda este carrusel y escríbeme “${(brandOffer(ctx).split(" ")[0] || "GUÍA").toUpperCase()}” para recibir ${brandOffer(ctx).toLowerCase()}.`, micro_hook: "" });
  return { title: cap(topic), slides, caption: `${cap(topic)}: ${n - 2} pasos que puedes aplicar hoy. Guarda para no perderlo.` };
}

export function demoStory(input: Record<string, any>, ctx: AgentContext) {
  const topic = shortTopic(input.topic || "tu tema");
  const n = Math.max(4, Math.min(7, Number(input.screens) || 5));
  const all = [
    { text: `Pregunta rápida: ¿cuál es tu mayor reto con ${topic}?`, visual: "Cara a cámara, plano cercano.", sticker: { type: "poll", label: "Tiempo · Ideas · Resultados" } },
    { text: `Esto me pasaba a mí hace un año con ${topic}.`, visual: "Captura o foto antigua + texto grande.", sticker: { type: "none", label: "" } },
    { text: "Lo que cambió: una sola decisión.", visual: "Texto sobre fondo liso, 3 palabras por línea.", sticker: { type: "quiz", label: "¿Cuál crees que fue?" } },
    { text: "Te lo cuento en 20 segundos 👇", visual: "Vídeo corto explicando el método.", sticker: { type: "none", label: "" } },
    { text: "¿Qué parte te cuesta más aplicar?", visual: "Cara a cámara, gesto de pregunta.", sticker: { type: "question", label: "Cuéntame tu caso" } },
    { text: "Resultado: más claridad y más mensajes.", visual: "Captura de mensajes (con permiso).", sticker: { type: "slider", label: "¿Te sirve?" } },
    { text: `Si quieres ${brandOffer(ctx).toLowerCase()}, está aquí.`, visual: "Texto + flecha hacia el sticker.", sticker: { type: "link", label: "Ver ahora" } },
  ];
  const screens = [...all.slice(0, n - 1), all[6]].map((s, i) => ({ n: i + 1, ...s }));
  return { title: cap(topic), goal: `Generar conversación y llevar al enlace sobre ${topic}`, screens };
}

export function demoCaption(input: Record<string, any>, ctx: AgentContext) {
  const topic = shortTopic(input.topic || "tu tema");
  const niche = brandNiche(ctx);
  const hook = `${cap(topic)}: lo que nadie te dice y sí funciona.`;
  const keywords = Array.from(new Set([input.keyword, niche, topic, `${niche} para ${brandAud(ctx)}`.slice(0, 40), "instagram"].filter(Boolean).map((x: string) => x.toLowerCase()))).slice(0, 6) as string[];
  const body = `Llevo meses probando esto con ${brandAud(ctx)} y el patrón es claro.\n\n→ Una promesa, no cinco.\n→ Un ejemplo real en los primeros segundos.\n→ Una sola acción al final.\n\nCuando lo apliqué en ${niche}, empezaron a guardar y a escribirme más.`;
  const cta = `Guarda este post y escríbeme “QUIERO” para recibir ${brandOffer(ctx).toLowerCase()}.`;
  const hashtags = ["#" + niche.replace(/\s+/g, "").toLowerCase(), "#marketingdecontenidos", "#instagramtips"];
  return { title: cap(topic), hook, body, keywords, hashtags, cta, full: `${hook}\n\n${body}\n\n${cta}\n\n${hashtags.join(" ")}` };
}

export function demoHuman(input: Record<string, any>, ctx: AgentContext) {
  return localHumanize(String(input.text ?? ""), ctx.brand?.forbidden_words ?? []);
}

export function demoComments(input: Record<string, any>, ctx: AgentContext) {
  const t = shortTopic(input.post || "tu publicación");
  return {
    comments: [
      { angle: "Añade un dato", text: `Justo lo que veo con ${brandAud(ctx)}: cuando ${t} se explica con un caso real, los guardados suben. El matiz está en el primer ejemplo.` },
      { angle: "Opina con matiz", text: `Estoy de acuerdo en lo esencial. Yo añadiría que en ${brandNiche(ctx)} funciona mejor empezar por un resultado pequeño y medible.` },
      { angle: "Pregunta inteligente", text: `Buen punto. ¿Lo mides por guardados o por mensajes directos? En mi caso el segundo ha sido mejor predictor de ventas.` },
    ],
    tip: "Publícalos en los primeros 30-60 minutos tras la publicación y vuelve a responder si te contestan. Un solo comentario por post.",
  };
}

export function classifyComment(c: string, keyword: string): "Pregunta" | "Lead" | "Palabra clave" | "Comunidad" {
  const t = c.toLowerCase().trim();
  if (keyword && t.replace(/[^a-záéíóúñ0-9 ]/gi, "").trim() === keyword.toLowerCase()) return "Palabra clave";
  if (keyword && t.includes(keyword.toLowerCase())) return "Palabra clave";
  if (/(precio|cuánto cuesta|cuanto cuesta|quiero comprar|me interesa|cómo contrato|como contrato|reservar|agendar|info\b|más información|disponible)/.test(t)) return "Lead";
  if (t.includes("?") || /^(cómo|como|qué|que|cuándo|cuando|dónde|donde|por qué|cuál|cual)\b/.test(t)) return "Pregunta";
  return "Comunidad";
}

export function demoReplies(input: Record<string, any>, ctx: AgentContext) {
  const keyword = String(input.keyword || "");
  const lines = String(input.comments || "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean).slice(0, 25);
  const items = lines.map((original) => {
    const category = classifyComment(original, keyword);
    const reply =
      category === "Pregunta" ? `Buena pregunta. Resumen rápido: depende de tu punto de partida. Te lo explico mejor en el próximo reel, ¿te cuento algún detalle por mensaje?`
      : category === "Lead" ? `¡Gracias por escribir! Te lo paso ahora mismo por mensaje con todos los detalles. ¿Qué es lo que más te interesa resolver?`
      : category === "Palabra clave" ? `¡Enviado! Revisa tus mensajes (y la carpeta de solicitudes por si acaso). Cuéntame qué te parece.`
      : `¡Gracias por pasarte por aquí! Me alegra que te sirva. ¿Qué parte vas a probar primero?`;
    const next_action =
      category === "Pregunta" ? "Responde en comentarios y valora convertirla en un reel o story."
      : category === "Lead" ? "Pasa a DM con el guion de cualificación y registra el lead."
      : category === "Palabra clave" ? "Envía el recurso por DM y fija el comentario."
      : "Dale like y responde en menos de 1 h para impulsar la conversación.";
    return { original, category, reply, next_action };
  });
  return { items };
}

export function demoDM(input: Record<string, any>, ctx: AgentContext) {
  const link = input.link || brandOffer(ctx);
  return {
    title: `Secuencia DM · ${shortTopic(input.scenario || "nuevo lead")}`,
    steps: [
      { stage: "Apertura", message: "¡Hola! Vi que comentaste en mi reel, gracias por escribir 🙌 ¿Qué fue lo que más te llamó la atención?", if_reply: "Valida su respuesta en una frase y pasa a la cualificación.", wait: "Si no responde en 24 h, no insistas; reacciona a una story suya." },
      { stage: "Cualificación", message: `Para enviarte justo lo que te sirve: ¿ahora mismo estás empezando o ya tienes ${brandNiche(ctx)} en marcha? Y, ¿qué te gustaría lograr en los próximos 30 días?`, if_reply: "Resume lo que dijo y conecta con la oferta. Si no encaja, ofrece un recurso gratuito.", wait: "Recordatorio suave a las 48 h: «¿Te lo preparo igualmente?»" },
      { stage: "Entrega de enlace", message: `Por lo que cuentas, esto es lo que mejor te encaja: ${link}. Échale un vistazo y si te queda alguna duda, dime y lo vemos por aquí.`, if_reply: "Pregunta si pudo abrirlo y qué le pareció. Cierra sin presión.", wait: "Seguimiento a los 3 días con una pregunta, no con una venta." },
    ],
  };
}

export function demoProfileAudit(input: Record<string, any>, ctx: AgentContext) {
  const name = String(input.name || ""), handle = String(input.handle || ""), bio = String(input.bio || ""), link = String(input.link || ""), hl = String(input.highlights || "");
  const niche = (ctx.brand?.niche || "").toLowerCase();
  const nicheWords = niche.split(/\s+/).filter((w) => w.length >= 4);
  const hlCount = hl.split(/[,\n;]+/).map((x) => x.trim()).filter(Boolean).length;
  const lines = bio.split(/\n/).filter(Boolean).length;
  const hlObj = ["empieza", "resultado", "faq", "opinion", "testimon", "trabajar", "precio", "sobre mí", "sobre mi"].filter((k) => hl.toLowerCase().includes(k)).length;
  const frac: Record<string, number> = {
    n1: nicheWords.some((w) => name.toLowerCase().includes(w)) ? 1 : /[|·•\-–]/.test(name) ? 0.5 : 0.2,
    n2: /\d/.test(handle) ? 0.5 : handle.replace(/^@/, "").length > 22 ? 0.6 : 1,
    b1: /(ayudo|ayudamos|enseño|te ayudo|creo|diseño|transformo)/i.test(bio) && bio.length >= 40 ? 1 : bio.length >= 40 ? 0.5 : 0.2,
    b2: /(\bpara\b|ayudo a|ayudamos a)/i.test(bio) ? 1 : 0.2,
    b3: /(\d|clientes|años|\+|premiad|medios)/i.test(bio) ? 1 : 0.2,
    b4: /(👇|escribe|reserva|descarga|agenda|dm|mensaje|clic|click|link|enlace)/i.test(bio) ? 1 : 0.1,
    b5: lines >= 3 && lines <= 5 ? 1 : lines >= 2 ? 0.6 : 0.25,
    b6: /[\u{1F300}-\u{1FAFF}]/u.test(bio) ? 0.85 : 0.55,
    l1: link ? (/(linktr|beacons|bio\.link)/i.test(link) ? 0.6 : 1) : 0,
    l2: link ? (/(👇|link|enlace|descarga|reserva|agenda)/i.test(bio) ? 0.9 : 0.5) : 0,
    h1: hlCount === 0 ? 0 : hlCount >= 3 && hlCount <= 6 ? 1 : hlCount < 3 ? 0.5 : 0.6,
    h2: Math.min(1, hlObj / 3),
  };
  const criteria = PROFILE_RUBRIC.map((r) => {
    const f = frac[r.id] ?? 0.5;
    const score = Math.round(r.max * f);
    const good = f >= 0.7;
    return { id: r.id, score, finding: good ? `Bien resuelto: ${r.hint.toLowerCase()}` : `Mejorable: ${r.hint.toLowerCase()}`, fix: good ? "Mantenlo y revisa cada trimestre." : `Reescribe este punto siguiendo el criterio: ${r.hint}` };
  });
  const offer = brandOffer(ctx), aud = brandAud(ctx), nicheTxt = brandNiche(ctx);
  return {
    criteria,
    bios: [
      `${cap(nicheTxt)} para ${aud}\n✔ Resultados reales, sin humo\n${offer}\n👇 Escríbeme “QUIERO”`,
      `Te ayudo a ${offer.toLowerCase()}\nPara ${aud}\n+100 casos · método paso a paso\n👇 Empieza aquí`,
      `${cap(nicheTxt)}, explicado fácil\nSi eres ${aud}, esto es para ti\n📩 DM “GUÍA” y te la envío`,
    ],
    summary: "Auditoría en modo demo con reglas locales. Conecta una clave de IA para un diagnóstico cualitativo completo.",
    top_priorities: criteria.slice().sort((a, b) => (a.score / (PROFILE_RUBRIC.find((r) => r.id === a.id)!.max)) - (b.score / (PROFILE_RUBRIC.find((r) => r.id === b.id)!.max))).slice(0, 3).map((c) => PROFILE_RUBRIC.find((r) => r.id === c.id)!.name),
  };
}

export function demoMonthly(input: Record<string, any>) {
  const cmp: { metric: string; delta_pct: number | null }[] = input.comparison ?? [];
  const deltas = cmp.map((c) => c.delta_pct).filter((d): d is number => d !== null);
  const avg = deltas.length ? deltas.reduce((a, b) => a + b, 0) / deltas.length : 0;
  const score = Math.max(20, Math.min(98, Math.round(60 + avg * 1.2)));
  const worst = cmp.filter((c) => c.delta_pct !== null).sort((a, b) => (a.delta_pct ?? 0) - (b.delta_pct ?? 0));
  const bank: Record<string, { title: string; why: string; action: string }> = {
    reach: { title: "Recupera alcance con hooks nuevos", why: "El alcance es la puerta de entrada de todo lo demás.", action: "Prueba 2 fórmulas de hook distintas por semana y compara vistas a 3 s." },
    retention: { title: "Sube la retención en los primeros 5 s", why: "Si la retención cae, el algoritmo deja de empujar el reel.", action: "Recorta intros, empieza con la promesa y añade un corte visual cada 2-3 s." },
    saves: { title: "Diseña contenido guardable", why: "Los guardados indican valor práctico y mejoran la distribución.", action: "Publica 2 carruseles o reels con checklist/plantilla y pide guardar en el CTA." },
    shares: { title: "Crea contenido compartible", why: "Los compartidos traen audiencia nueva sin pagar.", action: "Haz un reel de “envíaselo a quien…” con una situación muy reconocible." },
    followers: { title: "Convierte vistas en seguidores", why: "Si hay alcance pero no seguidores, falta razón para seguirte.", action: "Añade en cada reel una promesa de serie (“mañana te enseño la parte 2”)." },
  };
  const keys = worst.length ? worst.map((w) => w.metric) : Object.keys(bank);
  const picks = Array.from(new Set([...keys, "reach", "retention", "saves"])).slice(0, 3);
  return {
    score,
    diagnosis: `Variación media de métricas: ${avg >= 0 ? "+" : ""}${avg.toFixed(1)} %. ${avg >= 0 ? "Vas en la dirección correcta; consolida lo que funcionó." : "Hay caída: prioriza los 3 ajustes de abajo antes de publicar más volumen."} (Modo demo: conecta una clave de IA para un diagnóstico cualitativo.)`,
    wins: cmp.filter((c) => (c.delta_pct ?? 0) > 0).map((c) => `${c.metric} +${c.delta_pct}%`),
    risks: cmp.filter((c) => (c.delta_pct ?? 0) < 0).map((c) => `${c.metric} ${c.delta_pct}%`),
    adjustments: picks.map((k) => bank[k]),
  };
}

export function demoOutlierAnalyze(input: Record<string, any>, ctx: AgentContext) {
  const winners: any[] = input.winners ?? [];
  return {
    items: winners.map((w, i) => {
      const f = pickFormulas(1, [], i + (String(w.topic).length % 6))[0] ?? HOOK_FORMULAS[0];
      return { handle: w.handle, topic: w.topic, formula_id: f.id, detected_hook_formula: `${f.name}: ${f.template}`, adapted_idea: `Adapta “${w.topic}” a ${brandNiche(ctx)}: ${buildHookFromFormula(f.id, w.topic)} Muestra un caso real para ${brandAud(ctx)} y cierra con una sola acción.` };
    }),
  };
}

export function demoOutlierAdapt(input: Record<string, any>, ctx: AgentContext) {
  const prevLen = String(input.previous || "").length;
  const f = pickFormulas(1, [], prevLen % 7 + 1)[0] ?? HOOK_FORMULAS[0];
  return { detected_hook_formula: `${f.name}: ${f.template}`, adapted_idea: `Nueva versión de “${input.topic}” para ${brandNiche(ctx)}: ${buildHookFromFormula(f.id, input.topic)} Cuenta tu propio caso y termina pidiendo guardar.` };
}

export function demoPlan(input: Record<string, any>, ctx: AgentContext) {
  const pillars = ctx.brand?.content_pillars?.length ? ctx.brand.content_pillars : ["Educación", "Prueba social", "Historia personal", "Oferta"];
  const fmts = ["Reel", "Carrusel", "Reel", "Story", "Reel", "Carrusel", "Story"];
  const times = ["19:00", "12:30", "20:00", "18:30", "13:00", "11:00", "19:30"];
  return { days: fmts.map((format, i) => ({ day_of_week: i, format, topic: `${pillars[i % pillars.length]}: ${["error común", "guía rápida", "caso de cliente", "pregunta a la audiencia", "mito vs realidad", "checklist guardable", "detrás de cámaras"][i]} en ${brandNiche(ctx)}`, best_time: times[i] })) };
}

export function demoParse(input: Record<string, any>) {
  // el parseo de texto libre ya lo hace el código; el servidor usa parseOutlierText en modo demo
  return { accounts: [] as any[] };
}

export function runDemo(skill: SkillId, input: Record<string, any>, ctx: AgentContext): any {
  switch (skill) {
    case "reel": return demoReel(input, ctx, { weak: true });
    case "hook_rewrite": {
      const tried: number[] = input.tried ?? [];
      const [f] = pickFormulas(1, tried, tried.length * 2 + 1);
      return demoReel({ idea: input.idea }, ctx, { weak: false, formulaId: f.id });
    }
    case "carousel": return demoCarousel(input, ctx);
    case "story": return demoStory(input, ctx);
    case "caption": return demoCaption(input, ctx);
    case "human": return demoHuman(input, ctx);
    case "comment": return demoComments(input, ctx);
    case "reply": return demoReplies(input, ctx);
    case "dm": return demoDM(input, ctx);
    case "profile_audit": return demoProfileAudit(input, ctx);
    case "monthly_audit": return demoMonthly(input);
    case "outlier_parse": return demoParse(input);
    case "outlier_analyze": return demoOutlierAnalyze(input, ctx);
    case "outlier_adapt": return demoOutlierAdapt(input, ctx);
    case "plan": return demoPlan(input, ctx);
    default: throw new Error("Esta función requiere un motor IA real.");
  }
}
