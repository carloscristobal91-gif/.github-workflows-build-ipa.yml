// Fonemizador español → IPA de Kokoro (reglas propias, español latinoamericano: seseo y yeísmo).
// kokoro-js solo trae espeak-ng en inglés, así que el español se fonemiza aquí y se entrega al modelo con generate_from_ids().

const UNITS = ['cero', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce', 'trece', 'catorce', 'quince', 'dieciséis', 'diecisiete', 'dieciocho', 'diecinueve', 'veinte', 'veintiún', 'veintidós', 'veintitrés', 'veinticuatro', 'veinticinco', 'veintiséis', 'veintisiete', 'veintiocho', 'veintinueve'];
const TENS = ['', '', '', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa'];
const HUND = ['', 'ciento', 'doscientos', 'trescientos', 'cuatrocientos', 'quinientos', 'seiscientos', 'setecientos', 'ochocientos', 'novecientos'];
export function numToEs(n: number): string {
  if (!Number.isFinite(n) || n < 0 || n > 999999999) return String(n).split('').join(' ');
  if (n < 30) return n === 1 ? 'uno' : n === 21 ? 'veintiuno' : UNITS[n];
  if (n < 100) { const t = Math.floor(n / 10), u = n % 10; return TENS[t] + (u ? ' y ' + (u === 1 ? 'uno' : UNITS[u]) : ''); }
  if (n === 100) return 'cien';
  if (n < 1000) return HUND[Math.floor(n / 100)] + (n % 100 ? ' ' + numToEs(n % 100) : '');
  if (n < 1e6) { const k = Math.floor(n / 1000), r = n % 1000; return (k === 1 ? 'mil' : numToEs(k).replace(/uno$/, 'ún') + ' mil') + (r ? ' ' + numToEs(r) : ''); }
  const m = Math.floor(n / 1e6), r = n % 1e6; return (m === 1 ? 'un millón' : numToEs(m).replace(/uno$/, 'ún') + ' millones') + (r ? ' ' + numToEs(r) : '');
}
/** Expande cifras, %, & y símbolos a palabras. */
export function normalizeEs(t: string): string {
  return t.replace(/(\d+)[.,](\d{1,2})\b(?!\d)/g, (_, a, b) => `${numToEs(+a)} coma ${numToEs(+b)}`).replace(/\d+/g, (d) => numToEs(+d)).replace(/%/g, ' por ciento').replace(/&/g, ' y ').replace(/@/g, ' arroba ').replace(/\+/g, ' más ').replace(/[#*_~^|\\/<>=\[\]{}]/g, ' ').replace(/[«»]/g, '"').replace(/[¿¡]/g, '').replace(/[‘’`´]/g, "'").replace(/\s+/g, ' ').trim();
}

const V = 'aeiouáéíóúü'; const STRONG = 'aeoáéóíú'; const isV = (c: string) => V.includes(c);
const SV = 'aeoáéó'; const canJoin = (a: string, b: string) => !((SV.includes(a) && SV.includes(b)) || 'íú'.includes(a) || 'íú'.includes(b));
const ONSETS = new Set(['pr', 'pl', 'br', 'bl', 'fr', 'fl', 'gr', 'gl', 'tr', 'cr', 'cl', 'dr', 'kr', 'kl']);
const NO_STRESS = new Set(['el', 'la', 'los', 'las', 'de', 'en', 'y', 'a', 'que', 'un', 'una', 'con', 'por', 'se', 'lo', 'le', 'les', 'su', 'sus', 'mi', 'mis', 'tu', 'tus', 'al', 'del', 'me', 'te', 'nos', 'es', 'no', 'ni', 'o', 'u', 'e', 'si', 'ya', 'más', 'pero', 'como', 'para', 'sin', 'sobre', 'ha', 'he', 'han', 'ese', 'esa', 'este', 'esta']);

interface Syl { on: string; nu: string; co: string }
/** Divide una palabra en sílabas (onset, núcleo, coda). */
function syllables(w: string): Syl[] {
  // unidades: dígrafos ch, ll, rr y qu/gu(e,i) tratados como una sola consonante
  const u: string[] = []; for (let i = 0; i < w.length; i++) { const p = w.slice(i, i + 2); if (p === 'ch' || p === 'll' || p === 'rr') { u.push(p); i++; } else u.push(w[i]); }
  const out: Syl[] = []; let i = 0; let on = '';
  while (i < u.length) {
    while (i < u.length && !isV(u[i])) { on += u[i++]; }
    if (i >= u.length) { if (out.length) out[out.length - 1].co += on; else out.push({ on, nu: '', co: '' }); on = ''; break; }
    let nu = u[i++]; // núcleo: diptongo/triptongo (débil+fuerte, fuerte+débil, débil+débil); hiato fuerte+fuerte
    while (i < u.length && isV(u[i]) && canJoin(nu[nu.length - 1], u[i])) nu += u[i++];
    // consonantes hasta el siguiente núcleo
    let j = i; while (j < u.length && !isV(u[j])) j++;
    const cl = u.slice(i, j);
    if (j >= u.length) { out.push({ on, nu, co: cl.join('') }); on = ''; i = j; break; }
    let k = cl.length; // cuántas consonantes quedan como coda
    if (cl.length === 0) k = 0; else if (cl.length === 1) k = 0; else if (cl.length === 2) k = ONSETS.has(cl.join('')) || cl[1].length === 2 ? 0 : 1; else k = ONSETS.has(cl.slice(-2).join('')) ? cl.length - 2 : cl.length - 1;
    out.push({ on, nu, co: cl.slice(0, k).join('') }); on = cl.slice(k).join(''); i = j;
  }
  return out;
}
const accented = (s: string) => /[áéíóú]/.test(s);
function stressIndex(w: string, syl: Syl[]): number {
  if (syl.length === 1) return NO_STRESS.has(w) ? -1 : 0;
  const a = syl.findIndex((s) => accented(s.nu)); if (a >= 0) return a;
  return /[aeiouns]$/.test(w) ? syl.length - 2 : syl.length - 1;
}
const GLIDE = (v: string, stressed: boolean) => v;
/** Fonemas de una sílaba con el contexto de la palabra. */
function wordIpa(raw: string): string {
  const w = raw.toLowerCase().replace(/qu(?=[eiéí])/g, 'k').replace(/gu(?=[eiéí])/g, 'G').replace(/y$/, (m) => (/[aeiouáéíóú]/.test(raw.slice(-2, -1)) ? 'Y' : 'i'));
  const special: Record<string, string> = { méxico: 'mˈexiko', mexicano: 'mexikˈano', mexicana: 'mexikˈana', texas: 'tˈexas', oaxaca: 'waxˈaka', xavier: 'xaβjˈeɾ' }; if (special[w]) return special[w];
  const syl = syllables(w); const si = stressIndex(w, syl); let res = ''; let prevPhon = '';
  const push = (p: string) => { res += p; prevPhon = p[p.length - 1] ?? prevPhon; };
  syl.forEach((s, idx) => {
    // inicio
    const o = s.on; const first = idx === 0 && !res;
    const afterNasalOrStart = first || /[mnɲ]$/.test(prevPhon) || /[lL]$/.test(prevPhon);
    const nextNu = s.nu.replace(/[áéíóúü]/g, (c) => ({ á: 'a', é: 'e', í: 'i', ó: 'o', ú: 'u', ü: 'u' }[c] as string)); const front = /^[ei]/.test(nextNu);
    for (let k = 0; k < o.length; k++) {
      const c = o[k]; const two = o.slice(k, k + 2);
      if (two === 'ch') { push('ʧ'); k++; continue; } if (two === 'll') { push('ʝ'); k++; continue; } if (two === 'rr') { push('r'); k++; continue; }
      if (two === 'qu') { push('k'); k++; continue; }
      if (c === 'G') { push(afterNasalOrStart && k === 0 ? 'g' : 'ɣ'); continue; } // gue, gui (u muda)
      if (c === 'g' && front && k === o.length - 1) { push('x'); continue; }
      if (c === 'c' && front && k === o.length - 1) { push('s'); continue; }
      switch (c) {
        case 'b': case 'v': push(k === 0 && afterNasalOrStart ? 'b' : 'β'); break;
        case 'd': push(k === 0 && afterNasalOrStart ? 'd' : 'ð'); break;
        case 'g': push(k === 0 && afterNasalOrStart ? 'g' : 'ɣ'); break;
        case 'c': case 'k': case 'q': push('k'); break; case 'z': case 's': push('s'); break; case 'j': push('x'); break; case 'h': break;
        case 'y': push('ʝ'); break; case 'Y': push('j'); break; case 'ñ': push('ɲ'); break; case 'x': push('ks'); break; case 'w': push('w'); break;
        case 'r': push(first && k === 0 || /[nls]$/.test(prevPhon) && k === 0 ? 'r' : 'ɾ'); break;
        default: push(c);
      }
    }
    // núcleo: la cabeza es la vocal fuerte (o acentuada); las vocales débiles junto a ella son semivocales
    const chars = [...s.nu]; const stressedSyl = idx === si; const plain = (c: string) => c.replace(/[áéíóúü]/g, (x) => ({ á: 'a', é: 'e', í: 'i', ó: 'o', ú: 'u', ü: 'u' }[x] as string));
    let head = chars.findIndex((c) => SV.includes(c) || 'íú'.includes(c)); if (head < 0) head = chars.length - 1;
    chars.forEach((c, k) => { if (k === head) { if (stressedSyl) res += 'ˈ'; push(plain(c)); } else push(chars.length > 1 ? (plain(c) === 'i' ? 'j' : plain(c) === 'u' ? 'w' : plain(c)) : plain(c)); });
    // coda
    const cd = s.co; for (let k = 0; k < cd.length; k++) {
      const c = cd[k]; const two = cd.slice(k, k + 2); if (two === 'rr') { push('r'); k++; continue; }
      switch (c) { case 'b': case 'v': push('β'); break; case 'd': push('ð'); break; case 'g': push('ɣ'); break; case 'c': case 'k': case 'q': push('k'); break; case 'z': case 's': push('s'); break; case 'j': push('x'); break; case 'h': break; case 'y': push('i'); break; case 'Y': push('j'); break; case 'ñ': push('ɲ'); break; case 'x': push('ks'); break; case 'r': push('ɾ'); break; case 'n': push(/^[kgx]/.test(syl[idx + 1]?.on ?? '') ? 'ŋ' : 'n'); break; default: push(c); }
    }
  });
  return res;
}
/** Texto español → cadena de fonemas para el tokenizador de Kokoro (la puntuación se conserva para las pausas). */
export function phonemizeEs(text: string): string {
  const t = normalizeEs(text).replace(/…/g, '...'); const out: string[] = [];
  for (const tok of t.match(/[\p{L}']+|[.,;:!?"()—-]+/gu) ?? []) { if (/^[\p{L}']+$/u.test(tok)) out.push(wordIpa(tok.replace(/'/g, ''))); else out.push(tok.replace(/-/g, '—')); }
  return out.join(' ').replace(/ ([.,;:!?"—)])/g, '$1').replace(/\( /g, '(').trim();
}
export const _test = { syllables, numToEs };

const SPLIT = /[^.!?…;:]+[.!?…;:]*/g;
/** Texto → trozos de ≤ ~200 caracteres (frases; si una frase es larga, por comas) para no pasar de 510 tokens. */
export function chunkText(text: string): string[] {
  const sents = (text.replace(/\s+/g, ' ').trim().match(SPLIT) ?? [text]).map((s) => s.trim()).filter(Boolean); const out: string[] = []; let cur = '';
  const flush = () => { if (cur) out.push(cur); cur = ''; };
  for (const s of sents) { const parts = s.length > 220 ? s.split(/(?<=,)\s+/) : [s]; for (const p of parts) { if ((cur + ' ' + p).length > 200) flush(); cur = cur ? cur + ' ' + p : p; } if (/[.!?…]$/.test(s) && cur.length > 120) flush(); }
  flush(); return out.filter((c) => /[\p{L}\d]/u.test(c));
}
