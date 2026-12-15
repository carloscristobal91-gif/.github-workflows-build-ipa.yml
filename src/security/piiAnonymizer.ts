/**
 * Anonimizador de datos personales (100 % local, sin red). Oculta DNI/NIE, IBAN, tarjetas (Luhn), correos, teléfonos,
 * direcciones postales, nombres con indicio explícito, matrículas, VIN y reduce el GPS a ~1 km.
 * Los bloques base64 largos (imágenes/audio) se apartan antes de analizar para no corromperlos.
 */
export type PiiCounts = Record<string, number>;
export interface Anonymized { text: string; counts: PiiCounts; total: number }

const DNI_L = "TRWAGMYFPDXBNJZSQVHLCKE";
const dniOk = (digits: string, l: string) => DNI_L[parseInt(digits, 10) % 23] === l.toUpperCase();
const nieOk = (p: string, d: string, l: string) => dniOk(String("XYZ".indexOf(p.toUpperCase())) + d, l);
function mod97(iban: string) { const s = iban.replace(/\s/g, "").toUpperCase(); const r = s.slice(4) + s.slice(0, 4); let rem = 0; for (const ch of r) { const v = ch >= "A" ? ch.charCodeAt(0) - 55 : +ch; rem = (rem * (v > 9 ? 100 : 10) + v) % 97; } return rem === 1; }
function luhn(n: string) { let s = 0, alt = false; for (let i = n.length - 1; i >= 0; i--) { let d = +n[i]; if (alt) { d *= 2; if (d > 9) d -= 9; } s += d; alt = !alt; } return s % 10 === 0; }
const r2 = (v: string) => { const n = parseFloat(v); return Number.isFinite(n) ? n.toFixed(2) : v; };

export function anonymize(input: string, opts: { gpsDecimals?: number } = {}): Anonymized {
  const counts: PiiCounts = {}; const hit = (k: string) => { counts[k] = (counts[k] ?? 0) + 1; };
  const blobs: string[] = [];
  let t = input.replace(/[A-Za-z0-9+/_-]{120,}={0,2}/g, (m) => { blobs.push(m); return `\u0000B${blobs.length - 1}\u0000`; });
  t = t.replace(/\b[A-Z]{2}\d{2}(?:[ ]?[A-Z0-9]{4}){2,7}(?:[ ]?[A-Z0-9]{1,4})?\b/g, (m) => (mod97(m) ? (hit("IBAN"), "[IBAN]") : m));
  t = t.replace(/\b(?:\d[ -]?){13,19}\b/g, (m) => { const d = m.replace(/\D/g, ""); return d.length >= 13 && d.length <= 19 && luhn(d) ? (hit("tarjeta"), "[TARJETA]") : m; });
  t = t.replace(/\b(\d{8})[- ]?([A-Za-z])\b/g, (m, d, l) => (dniOk(d, l) ? (hit("DNI"), "[DNI]") : m));
  t = t.replace(/\b([XYZxyz])[- ]?(\d{7})[- ]?([A-Za-z])\b/g, (m, p, d, l) => (nieOk(p, d, l) ? (hit("NIE"), "[NIE]") : m));
  t = t.replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, () => (hit("correo"), "[CORREO]"));
  t = t.replace(/(?:\+|00)34[ .-]?[6-9]\d{2}[ .-]?\d{3}[ .-]?\d{3}\b/g, () => (hit("teléfono"), "[TELÉFONO]"));
  t = t.replace(/\b[6-9]\d{2}[ .-]\d{2,3}[ .-]\d{2,3}(?:[ .-]\d{2,3})?\b/g, () => (hit("teléfono"), "[TELÉFONO]"));
  t = t.replace(/(^|[\s"'(])[67]\d{8}(?=$|[\s"'),.;])/g, (_m, p) => (hit("teléfono"), p + "[TELÉFONO]"));
  t = t.replace(/\b(?:[Cc]alle|[Cc]\/|[Aa]venida|[Aa]vda\.?|[Aa]v\.|[Pp]laza|[Pp]za\.|[Pp]aseo|[Cc]amino|[Cc]arretera|[Rr]onda|[Tt]ravesía|[Gg]lorieta)\s+[A-ZÁÉÍÓÚÑa-záéíóúñ][A-Za-zÁÉÍÓÚÑáéíóúñ.' -]{1,40}?,?\s*(?:n[ºo°.]?\s*)?\d{1,4}\b/g, () => (hit("dirección"), "[DIRECCIÓN]"));
  t = t.replace(/\b(?:\d{4}[ -]?[BCDFGHJKLMNPRSTVWXYZ]{3})\b/g, () => (hit("matrícula"), "[MATRÍCULA]"));
  t = t.replace(/\b(?=[A-HJ-NPR-Z0-9]{17}\b)(?=[A-Z0-9]*\d)(?=[A-Z0-9]*[A-Z])[A-HJ-NPR-Z0-9]{17}\b/g, () => (hit("VIN"), "[VIN]"));
  t = t.replace(/\b(me llamo|mi nombre es|[Ss]oy|[Nn]ombre(?: completo)?\s*[:=]|[Tt]itular\s*[:=]|Sr\.|Sra\.|D\.|Dña\.|Don|Doña)\s+([A-ZÁÉÍÓÚÑ][a-záéíóúñ]+(?:\s+(?:de la\s+|del\s+|de\s+)?[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+){1,3})/g, (_m, c) => (hit("nombre"), `${c} [NOMBRE]`));
  t = t.replace(/("(?:full_?name|nombre_?completo|titular|holder)"\s*:\s*")([^"]{3,80})"/gi, (_m, a) => (hit("nombre"), `${a}[NOMBRE]"`));
  const dec = opts.gpsDecimals ?? 2;
  const rd = (v: string) => { const n = parseFloat(v); return Number.isFinite(n) ? n.toFixed(dec) : v; };
  t = t.replace(/(-?\d{1,3}\.\d{3,})\s*[,;]\s*(-?\d{1,3}\.\d{3,})/g, (_m, a, b) => (hit("GPS"), `${rd(a)}, ${rd(b)}`));
  t = t.replace(/("(?:lat|latitude|lng|lon|long|longitude)"\s*:\s*)(-?\d+\.\d{3,})/gi, (_m, a, v) => (hit("GPS"), a + rd(v)));
  void r2;
  t = t.replace(/\u0000B(\d+)\u0000/g, (_m, i) => blobs[+i]);
  return { text: t, counts, total: Object.values(counts).reduce((a, b) => a + b, 0) };
}
export const describeCounts = (c: PiiCounts) => Object.entries(c).map(([k, v]) => `${v}× ${k}`).join(", ");
/** Quita PII de cualquier valor para los registros/consola (objetos → texto). */
export function scrubValue(v: unknown): string {
  if (typeof v === "string") return anonymize(v).text;
  if (v instanceof Error) return anonymize(`${v.name}: ${v.message}`).text;
  if (v == null || typeof v === "number" || typeof v === "boolean") return String(v);
  try { return anonymize(JSON.stringify(v)).text.slice(0, 2000); } catch { return "[objeto]"; }
}
