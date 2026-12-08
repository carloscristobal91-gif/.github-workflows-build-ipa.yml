/** Clichés de "voz de IA" en español y su reemplazo natural (o eliminación si es "" ). */
export const CLICHES: [RegExp, string][] = [
  [/\ben el mundo (actual|de hoy)\b,?\s*/gi, ""],
  [/\bhoy en día\b,?\s*/gi, "ahora "],
  [/\bsin más preámbulos,?\s*/gi, ""],
  [/\bsin más dilación,?\s*/gi, ""],
  [/\bes importante (destacar|mencionar|recordar|señalar) que\s*/gi, ""],
  [/\bcabe (destacar|mencionar|señalar) que\s*/gi, ""],
  [/\ben conclusión,?\s*/gi, "Resumen: "],
  [/\bsumérgete en\b/gi, "mira"],
  [/\bsumergirnos en\b/gi, "ver"],
  [/\badentrarnos en\b/gi, "ver"],
  [/\bdesbloquea(r)?\b/gi, "consigue"],
  [/\bpotencia(r)? tu\b/gi, "mejora tu"],
  [/\brevolucion(a|ar|ario|aria)\b/gi, "distinto"],
  [/\bllev(a|ar) (tu \w+ )?al siguiente nivel\b/gi, "mejora"],
  [/\bgame[- ]?changer\b/gi, "cambio real"],
  [/\bno te lo pierdas\b,?\s*/gi, ""],
  [/\bdescubre cómo\b/gi, "mira cómo"],
  [/\bincreíble(s)?\b/gi, "buen$1"],
  [/\bsin duda alguna\b,?\s*/gi, ""],
  [/\ben este (video|reel|vídeo),? (te voy a|voy a|te) (contar|enseñar|explicar)\b/gi, "Te cuento"],
  [/\bsecretos? (que )?nadie\b/gi, "cosas que casi nadie"],
  [/\bimpresionante(s)?\b/gi, "claro$1"],
  [/\bensalada de\b/gi, "mezcla de"],
  [/\bindispensable(s)?\b/gi, "útil$1"],
  [/\b(tapiz|crisol|panorama) (de|del)\b/gi, "$2"],
];

export const CLICHE_LIST_FOR_PROMPT = [
  "en el mundo actual", "hoy en día", "sin más preámbulos", "es importante destacar", "en conclusión",
  "sumérgete", "desbloquea", "potencia tu", "revolucionario", "lleva al siguiente nivel", "game changer",
  "no te lo pierdas", "descubre cómo", "increíble", "en este video te voy a enseñar", "secretos que nadie te cuenta",
  "listas de tres con adjetivos grandilocuentes", "frases con guiones largos (—) en exceso", "signos de exclamación en cada frase",
];

export function escapeRe(s: string) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }

export function containsForbidden(text: string, words: string[]): string[] {
  const t = text.toLowerCase();
  return words.filter((w) => w.trim() && new RegExp(`(^|[^\\p{L}])${escapeRe(w.trim().toLowerCase())}($|[^\\p{L}])`, "u").test(t));
}

export function stripForbidden(text: string, words: string[]): string {
  let out = text;
  for (const w of words) {
    if (!w.trim()) continue;
    out = out.replace(new RegExp(`(^|[^\\p{L}])${escapeRe(w.trim())}(?=$|[^\\p{L}])`, "giu"), "$1");
  }
  return out.replace(/[ \t]{2,}/g, " ").replace(/ +([,.;:!?])/g, "$1");
}

/** Humanizador determinista: quita clichés, exceso de exclamaciones y guiones largos. Devuelve texto + cambios. */
export function localHumanize(text: string, forbidden: string[] = []): { text: string; changes: string[] } {
  let out = text;
  const changes: string[] = [];
  for (const [re, rep] of CLICHES) {
    const before = out;
    out = out.replace(re, rep);
    if (before !== out) changes.push(`Quitado cliché: «${(before.match(re)?.[0] ?? "").trim()}»`);
  }
  if (/—/.test(out)) { out = out.replace(/\s*—\s*/g, ", "); changes.push("Guiones largos → comas"); }
  if (/!{2,}/.test(out) || (out.match(/!/g) ?? []).length > 2) {
    let n = 0;
    out = out.replace(/!+/g, () => (++n <= 1 ? "!" : "."));
    changes.push("Menos exclamaciones");
  }
  const found = containsForbidden(out, forbidden);
  if (found.length) { out = stripForbidden(out, forbidden); changes.push(`Eliminadas palabras prohibidas: ${found.join(", ")}`); }
  out = out.replace(/ {2,}/g, " ").replace(/\n{3,}/g, "\n\n").replace(/(^|[.!?]\s+)([a-záéíóúñ])/g, (_, a, b) => a + b.toUpperCase()).trim();
  return { text: out, changes };
}
