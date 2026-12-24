// Catálogo de modalidades visuales, datos gráficos por escena y reparto inteligente del modo 🔀 Mixto.
import type { MScene } from './project';

export type VisualStyle = 'claude_editorial' | 'infographic' | 'characters' | 'photonovel' | 'stock_realistic' | 'frutinovela' | 'blender_3d' | 'explainer_viral' | 'nano_banana' | 'hybrid_story';
export type VisualMode = 'mixto' | VisualStyle;
export const VISUAL_STYLES: VisualStyle[] = ['claude_editorial', 'infographic', 'characters', 'photonovel', 'stock_realistic', 'frutinovela', 'blender_3d', 'explainer_viral', 'nano_banana', 'hybrid_story'];
export const isVisualStyle = (x: unknown): x is VisualStyle => VISUAL_STYLES.includes(x as VisualStyle);
export const isVisualMode = (x: unknown): x is VisualMode => x === 'mixto' || isVisualStyle(x);
export const MODE_LIST: { id: VisualMode; label: string; hint: string }[] = [
  { id: 'mixto', label: '🔀 Mixto (Híbrido inteligente)', hint: 'Mezcla estilos complementarios entre escenas · sin claves' },
  { id: 'explainer_viral', label: '⚡ Explicativo Viral (Estilo Que.Cambia)', hint: 'Pegatinas neo-brutalistas, tarjetas que se reordenan y mascota · sin claves' },
  { id: 'hybrid_story', label: '📖 Historia Híbrida (Imágenes reales + Monigotes)', hint: 'Escenas de 3-5 s: foto/clip real con Ken Burns alternado con ilustraciones de monigote · Style Bible' },
  { id: 'nano_banana', label: '🍌 Nano Banana (Imágenes IA 9:16 · API Gratuita)', hint: 'gemini-2.5-flash-image con tu clave de Gemini · Ken Burns + voz + música · sin Veo' },
  { id: 'claude_editorial', label: '✨ Claude Editorial (Motion Graphics)', hint: 'Estética viral de Reels hecha con Claude · sin claves' },
  { id: 'infographic', label: '📊 Infografía & Diagramas', hint: 'Pasos, comparativas, barras y líneas de tiempo · sin claves' },
  { id: 'characters', label: '🎭 Personajes Animados', hint: 'Personajes con entornos y cámara · sin claves' },
  { id: 'photonovel', label: '📰 Fotonovela', hint: 'Viñetas con cartelas y bocadillos · sin claves' },
  { id: 'stock_realistic', label: '🎬 Realista / Stock', hint: 'Vídeos de stock con rótulos editoriales · necesita clave' },
  { id: 'frutinovela', label: '🍓 Frutinovela', hint: 'Telenovela dramática de frutas · sin claves' },
  { id: 'blender_3d', label: '🧊 Blender 3D', hint: 'Render 3D en GPU cloud · necesita tu servidor Blender' },
];
export const STYLE_BADGE: Record<VisualStyle, string> = { claude_editorial: '✨ Editorial', infographic: '📊 Infografía', characters: '🎭 Personajes', photonovel: '📰 Fotonovela', stock_realistic: '🎬 Stock', frutinovela: '🍓 Frutinovela', blender_3d: '🧊 Blender 3D', explainer_viral: '⚡ Explicativo', nano_banana: '🍌 Nano Banana', hybrid_story: '📖 Híbrida' };

export interface GraphicData {
  component?: 'stat' | 'flow' | 'compare' | 'quote' | 'metaphor' | 'checklist' | 'bars' | 'timeline';
  statValue?: string; statLabel?: string;
  comparisonLeft?: { title: string; points: string[] }; comparisonRight?: { title: string; points: string[] };
  diagramNodes?: string[]; checklistItems?: string[]; bars?: { label: string; value: number }[]; timeline?: { label: string; detail?: string }[];
  quote?: string; metaphor?: string;
}
const s = (x: unknown, n: number) => (typeof x === 'string' ? x.replace(/\s+/g, ' ').trim().slice(0, n) : '');
const arr = (x: unknown, n: number, m: number) => (Array.isArray(x) ? x.map((v) => s(typeof v === 'object' && v ? (v as any).label ?? (v as any).text ?? '' : v, m)).filter(Boolean).slice(0, n) : []);
const side = (x: any) => { if (!x) return undefined; if (typeof x === 'string') { const p = x.split(/[|:]/); return { title: s(p[0], 24), points: p.slice(1).join(':').split(/[;|]/).map((v) => s(v, 40)).filter(Boolean).slice(0, 4) }; } const title = s(x.title ?? x.titulo, 24), points = arr(x.points ?? x.puntos, 4, 40); return title || points.length ? { title, points } : undefined; };
/** Sanea el `graphicData` que devuelve el orquestador (nunca confía en el formato). */
export function normGraphic(x: any): GraphicData | undefined {
  if (!x || typeof x !== 'object') return undefined; const o: GraphicData = {};
  const comp = ['stat', 'flow', 'compare', 'quote', 'metaphor', 'checklist', 'bars', 'timeline'].includes(x.component) ? x.component : undefined; if (comp) o.component = comp;
  if (x.statValue != null && String(x.statValue).trim()) o.statValue = s(String(x.statValue), 14); if (x.statLabel) o.statLabel = s(x.statLabel, 60);
  const l = side(x.comparisonLeft), r = side(x.comparisonRight); if (l) o.comparisonLeft = l; if (r) o.comparisonRight = r;
  const dn = arr(x.diagramNodes, 4, 32); if (dn.length >= 2) o.diagramNodes = dn; const ci = arr(x.checklistItems, 5, 56); if (ci.length >= 2) o.checklistItems = ci;
  if (Array.isArray(x.bars)) { const b = x.bars.map((v: any) => ({ label: s(v?.label, 22), value: Number(v?.value) })).filter((v: any) => v.label && Number.isFinite(v.value) && v.value >= 0).slice(0, 5); if (b.length >= 2) o.bars = b; }
  if (Array.isArray(x.timeline)) { const tl = x.timeline.map((v: any) => ({ label: s(v?.label ?? v, 22), detail: s(v?.detail, 44) })).filter((v: any) => v.label).slice(0, 4); if (tl.length >= 2) o.timeline = tl; }
  if (x.quote) o.quote = s(x.quote, 160); if (x.metaphor) o.metaphor = s(x.metaphor, 24);
  return Object.keys(o).length ? o : undefined;
}

const LEAD = /^(y|pero|entonces|luego|despu[eé]s|primero|segundo|tercero|adem[aá]s|as[ií]|porque|que|el|la|los|las|un|una|de|en|por|con|para|se|es|son)\s+/i;
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const short = (t: string, n: number) => { let x = t.replace(/^[¿¡"«\s]+|[.,;:!?…"»\s]+$/g, ''); for (let i = 0; i < 2; i++) x = x.replace(LEAD, ''); return cap(x.split(/\s+/).slice(0, n).join(' ')); };
const clauses = (t: string) => t.replace(/\s+/g, ' ').split(/[.;:!?…]+|,\s+(?=\S+\s+\S+\s+\S+)/).map((x) => x.trim()).filter((x) => x.split(/\s+/).length >= 2);
const NUM = /(?:^|[^\w])(\d[\d.,]*)(\s?(?:%|millones|millón|mil|k|x|veces|años|a[ñn]os|d[ií]as|horas|minutos|segundos|km|kg|€|\$))?/gi;
/** Datos de la escena derivados del propio texto (sin relleno inventado): números, cláusulas, contrastes y pasos. */
export function deriveGraphic(text: string, title = ''): GraphicData {
  const cl = clauses(text); const g: GraphicData = {}; const nums = [...text.matchAll(NUM)].map((m) => ({ v: m[1], u: (m[2] || '').trim(), at: m.index ?? 0 })).filter((m) => !/^(19|20)\d\d$/.test(m.v) || true);
  if (nums.length) { const n = nums[0]; g.statValue = (n.v + (n.u ? (/^[a-z]/i.test(n.u) ? ' ' : '') + n.u : '')).slice(0, 14); const rest = text.replace(NUM, ' ').replace(/\s+/g, ' '); g.statLabel = short(title || rest, 7) || undefined; }
  g.diagramNodes = cl.slice(0, 4).map((c) => short(c, 4)).filter(Boolean); if (g.diagramNodes.length < 2) g.diagramNodes = undefined;
  g.checklistItems = cl.slice(0, 4).map((c) => short(c, 8)).filter(Boolean); if (g.checklistItems.length < 2) g.checklistItems = undefined;
  const split = text.split(/\b(?:pero|mientras que|en cambio|sin embargo|frente a|vs\.?|en lugar de)\b/i);
  if (split.length >= 2) { const a = clauses(split[0]), b = clauses(split.slice(1).join(' ')); const mito = /mito/i.test(text), ad = /antes/i.test(text) && /despu|ahora/i.test(text); g.comparisonLeft = { title: mito ? 'Mito' : ad ? 'Antes' : short(a[0] ?? split[0], 2), points: (a.length ? a : [split[0]]).slice(0, 3).map((c) => short(c, 7)) }; g.comparisonRight = { title: mito ? 'Realidad' : ad ? 'Después' : short(b[0] ?? split[1], 2), points: (b.length ? b : [split[1]]).slice(0, 3).map((c) => short(c, 7)) }; }
  else if (cl.length >= 4) { g.comparisonLeft = { title: short(cl[0], 2), points: [short(cl[0], 7), short(cl[1], 7)] }; g.comparisonRight = { title: short(cl[2], 2), points: [short(cl[2], 7), short(cl[3], 7)] }; }
  if (nums.length >= 2) { const bars = nums.slice(0, 4).map((n, i) => { const near = text.slice(Math.max(0, n.at - 30), n.at).split(/\s+/).filter((w) => w.length > 2).slice(-2).join(' '); return { label: short(near || `Dato ${i + 1}`, 2) || `Dato ${i + 1}`, value: parseFloat(n.v.replace(/\./g, '').replace(',', '.')) }; }).filter((b) => Number.isFinite(b.value) && b.value > 0); if (bars.length >= 2) g.bars = bars; }
  if (cl.length >= 3) g.timeline = cl.slice(0, 4).map((c, i) => { const y = c.match(/\b(1[5-9]\d\d|20\d\d)\b/); return { label: y ? y[1] : `Paso ${i + 1}`, detail: short(c, 6) }; });
  g.quote = text.replace(/\s+/g, ' ').trim().split(/\s+/).slice(0, 24).join(' '); return g;
}
/** Datos finales de una escena: lo que dictó el orquestador, completado con lo derivado del texto. */
export function graphicFor(sc: Pick<MScene, 'text' | 'title' | 'graphicData'>): GraphicData { const d = deriveGraphic(sc.text, sc.title), g = sc.graphicData ?? {}; return { ...d, ...Object.fromEntries(Object.entries(g).filter(([, v]) => v != null)) } as GraphicData; }

const RX = { compare: /\bvs\b|frente a|mito|realidad|en cambio|en lugar de|por un lado|diferencia|mejor que|pero\b/i, list: /primero|segundo|tercero|paso|pasos|claves|consejos|h[aá]bitos|tres |cuatro |cinco |ideas|razones|\b[1-5]\b/i, stat: /\d/ };
/** Reparte estilos complementarios entre escenas (hook editorial, acción con personajes/fotonovela, mecanismo en infografía, cierre dramático). */
export function assignMixto(sc: MScene[], focus: string, keep = false): MScene[] {
  const narrative = focus === 'historia' || focus === 'ficcion'; const n = sc.length; const out = sc.map((x) => ({ ...x }));
  out.forEach((x, i) => {
    if (keep && isVisualStyle(x.visualStyle) && x.visualStyle !== 'frutinovela') return; const t = `${x.title} ${x.text}`;
    let v: VisualStyle;
    if (i === 0) v = 'claude_editorial';
    else if (narrative) v = i === n - 1 ? 'characters' : RX.compare.test(t) && i % 3 === 2 ? 'infographic' : RX.stat.test(t) && i % 3 === 1 ? 'claude_editorial' : i % 2 ? 'photonovel' : 'characters';
    else if (RX.list.test(t) || RX.compare.test(t)) v = 'infographic';
    else if (RX.stat.test(t)) v = 'claude_editorial';
    else v = i === n - 1 ? 'characters' : (['characters', 'claude_editorial', 'infographic'] as VisualStyle[])[i % 3];
    x.visualStyle = v;
  });
  const alt: VisualStyle[] = narrative ? ['photonovel', 'characters', 'claude_editorial', 'infographic'] : ['claude_editorial', 'characters', 'infographic'];
  for (let i = 1; i < n; i++) { if (out[i].visualStyle === out[i - 1].visualStyle && !(keep && isVisualStyle(sc[i].visualStyle))) { const nx = out[i + 1]?.visualStyle; out[i].visualStyle = alt.find((a) => a !== out[i - 1].visualStyle && a !== nx) ?? out[i].visualStyle; } }
  if (n >= 6 && new Set(out.map((x) => x.visualStyle)).size < 3) { const need = alt.filter((a) => !out.some((x) => x.visualStyle === a)); [2, n - 2].forEach((k, j) => { if (need[j] && !(keep && isVisualStyle(sc[k]?.visualStyle))) out[k].visualStyle = need[j]; }); }
  return out;
}
/** Aplica un modo a todas las escenas (Mixto = reparto inteligente). */
export function applyMode(sc: MScene[], mode: VisualMode, focus: string, keep = false): MScene[] { return mode === 'mixto' ? assignMixto(sc, focus, keep) : sc.map((x) => ({ ...x, visualStyle: mode })); }
/** Estilo efectivo de una escena. */
export const styleOf = (sc: Partial<MScene> | undefined, mode: VisualMode): VisualStyle => (isVisualStyle(sc?.visualStyle) ? sc!.visualStyle : mode === 'mixto' ? 'characters' : mode);
