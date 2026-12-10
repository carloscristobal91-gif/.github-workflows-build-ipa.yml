// ⚡ Explicativo Viral: estructura de escena (worldTheme, stickerWords, pillTag, propType, propData, mascotPose) — saneado de la salida del LLM
// y «director automático» local que la deriva del guion + graphicData cuando el LLM no la da (importar Reel, modo offline).
import { graphicFor } from './visual';
import { MASCOT_POSES, PILL_TAGS, PROP_TYPES, WORLD_THEMES, type ExplainerScene, type IconKind, type MascotPose, type PropData, type PropType, type WorldTheme } from '../renderers/explainerMotionRenderer';
import type { MScene } from './project';

export const EXPLAINER_LABEL = '⚡ Explicativo Viral (Estilo Que.Cambia)';
const str = (x: unknown, n: number) => (typeof x === 'string' ? x.replace(/\s+/g, ' ').trim().slice(0, n) : typeof x === 'number' ? String(x) : '');
const ICONS: IconKind[] = ['euro', 'clock', 'star', 'bolt', 'trophy', 'chart', 'check', 'flame', 'phone', 'heart'];
const icon = (x: unknown, fb: IconKind): IconKind => (ICONS.includes(x as IconKind) ? (x as IconKind) : fb);
const ROT: IconKind[] = ['star', 'bolt', 'chart', 'flame', 'phone', 'heart'];

/** Sanea propData del LLM (nunca confía en el formato). */
export function normPropData(x: any): PropData {
  const o: PropData = {}; if (!x || typeof x !== 'object') return o;
  if (Array.isArray(x.cards)) { const c = x.cards.map((v: any, i: number) => ({ label: str(v?.label ?? v?.title ?? v, 22), value: str(v?.value ?? v?.metric, 12) || undefined, icon: icon(v?.icon, ROT[i % ROT.length]) })).filter((v: any) => v.label).slice(0, 4); if (c.length >= 2) o.cards = c; }
  if (Number.isFinite(Number(x.winner)) && x.winner !== null && x.winner !== '') o.winner = Math.max(0, Math.min(3, Number(x.winner) | 0));
  if (Array.isArray(x.podium)) { const p = x.podium.map((v: any, i: number) => ({ label: str(v?.label ?? v, 16), icon: icon(v?.icon, (['trophy', 'star', 'bolt'] as IconKind[])[i % 3]) })).filter((v: any) => v.label).slice(0, 3); if (p.length === 3) o.podium = p; }
  if (Array.isArray(x.numbers)) { const n = x.numbers.map((v: any) => ({ label: str(v?.label, 14), value: str(v?.value, 12) })).filter((v: any) => v.label && v.value).slice(0, 4); if (n.length >= 2) o.numbers = n; }
  if (Number.isFinite(Number(x.focus)) && x.focus !== null && x.focus !== '') o.focus = Math.max(0, Math.min(3, Number(x.focus) | 0));
  if (Array.isArray(x.milestones)) { const m = x.milestones.map((v: any) => ({ label: str(v?.label ?? v, 16), badge: v?.badge === 'euro' ? ('euro' as const) : ('clock' as const) })).filter((v: any) => v.label).slice(0, 4); if (m.length >= 2) o.milestones = m; }
  const v = x.versus; if (v && typeof v === 'object') { const l = Number(v.leftValue), r = Number(v.rightValue); if (Number.isFinite(l) && Number.isFinite(r)) o.versus = { leftLabel: str(v.leftLabel, 14) || 'ANTES', leftValue: l, rightLabel: str(v.rightLabel, 14) || 'AHORA', rightValue: r, unit: str(v.unit, 4) }; }
  return o;
}
/** Campos de explainer en la respuesta de una escena del orquestador. */
export function normExplainerFields(x: any): Partial<MScene> {
  const o: Partial<MScene> = {}; if (!x || typeof x !== 'object') return o;
  if (WORLD_THEMES.includes(x.worldTheme)) o.worldTheme = x.worldTheme; if (PROP_TYPES.includes(x.propType)) o.propType = x.propType; if (MASCOT_POSES.includes(x.mascotPose)) o.mascotPose = x.mascotPose;
  const sw = x.stickerWords; const words = Array.isArray(sw) ? sw : Array.isArray(sw?.words) ? sw.words : []; const w = words.map((v: unknown) => str(v, 18).toUpperCase()).filter(Boolean).slice(0, 4); if (w.length >= 2) o.stickerWords = w; else if (w.length === 1) o.stickerWords = w;
  const pt = str(x.pillTag ?? sw?.pillTag, 14).toUpperCase(); if (pt) o.pillTag = pt; const pd = normPropData(x.propData); if (Object.keys(pd).length) o.propData = pd; return o;
}

const STOP = new Set(['el', 'la', 'los', 'las', 'un', 'una', 'de', 'del', 'en', 'y', 'o', 'a', 'que', 'por', 'con', 'se', 'es', 'su', 'al', 'lo', 'para']);
/** 2–4 bloques de palabras en mayúsculas a partir del título / locución. */
export function deriveStickerWords(title: string, text: string): string[] {
  const src = (title && title.split(/\s+/).length >= 2 ? title : text).replace(/[¿?¡!.,;:"«»()]/g, ' ').split(/\s+/).filter(Boolean); const key = src.filter((w, i) => !STOP.has(w.toLowerCase()) || i === 0 || w.length > 4).slice(0, 7);
  const n = key.length >= 6 ? 4 : key.length >= 4 ? 3 : 2; if (key.length < 2) return [(key[0] ?? 'MIRA ESTO').toUpperCase(), 'AHORA']; const out: string[] = []; const per = Math.ceil(key.length / n); for (let i = 0; i < key.length && out.length < n; i += per) out.push(key.slice(i, i + per).join(' ').toUpperCase()); return out.filter(Boolean).slice(0, 4);
}
const numOf = (v: string) => { const m = v.replace(/\./g, '').replace(',', '.').match(/-?\d+(\.\d+)?/); return m ? parseFloat(m[0]) : NaN; };

/** Director automático: elige mundo, props, mascota y datos a partir del guion y del graphicData (que a su vez sale del propio texto). */
export function deriveExplainer(sc: Pick<MScene, 'text' | 'title' | 'sub' | 'graphicData'>, i: number, n: number): Omit<ExplainerScene, 'voiceDur'> {
  const text = sc.text, t = `${sc.title} ${text}`, gd = graphicFor(sc); const last = i === n - 1;
  let propType: PropType = 'none'; const data: PropData = {};
  const bars = gd.bars, tl = gd.timeline, cl = gd.checklistItems, L = gd.comparisonLeft, R = gd.comparisonRight;
  if (/\b(top|ranking|mejor(es)?|podio|primero|primer lugar|el n[uú]mero uno)\b/i.test(t) && (cl?.length ?? 0) >= 3) { propType = 'podium_123'; data.podium = cl!.slice(0, 3).map((x, k) => ({ label: x.split(/\s+/).slice(0, 2).join(' '), icon: (['trophy', 'star', 'bolt'] as IconKind[])[k] })); }
  else if (bars && bars.length >= 2) { propType = 'comparison_cards'; data.cards = bars.slice(0, 4).map((b, k) => ({ label: b.label, value: String(b.value), icon: ROT[k % ROT.length] })); const vals = bars.map((b) => b.value); data.winner = vals.indexOf(Math.max(...vals)); }
  else if (L && R && /antes|ahora|despu[eé]s|mito|realidad|\bvs\b|frente a|en lugar de/i.test(t) && /\d/.test(t)) { const ns = [...text.matchAll(/\d[\d.,]*/g)].map((m) => numOf(m[0])).filter(Number.isFinite); if (ns.length >= 2) { propType = 'stat_versus'; const ad = /antes/i.test(t) && /ahora|despu/i.test(t); data.versus = { leftLabel: ad ? 'ANTES' : (L.title || 'OPCIÓN A').toUpperCase(), leftValue: ns[0], rightLabel: ad ? 'AHORA' : (R.title || 'OPCIÓN B').toUpperCase(), rightValue: ns[1] }; } }
  if (propType === 'none' && tl && tl.length >= 3 && /paso|proceso|camino|tiempo|d[ií]as|meses|a[ñn]os|hasta|despu[eé]s/i.test(t)) { propType = 'journey_path'; data.milestones = tl.slice(0, 4).map((x) => ({ label: x.label, badge: /€|euro|dinero|ahorr|pag|cuesta|precio/i.test(t) ? 'euro' as const : 'clock' as const })); }
  if (propType === 'none' && gd.statValue) { propType = 'magnifier_scan'; data.numbers = [{ label: 'Antes', value: '—' }, { label: (gd.statLabel || 'Dato').split(/\s+/).slice(0, 2).join(' '), value: gd.statValue }, { label: 'Meta', value: '—' }].slice(1); const ns2 = [{ label: 'Dato', value: gd.statValue }]; if (bars?.length) ns2.unshift(...bars.slice(0, 2).map((b) => ({ label: b.label, value: String(b.value) }))); data.numbers = ns2.length >= 2 ? ns2 : [{ label: 'Otros', value: '—' }, ns2[0]]; data.focus = data.numbers.length - 1; }
  if (propType === 'none' && cl && cl.length >= 3) { propType = 'comparison_cards'; data.cards = cl.slice(0, 4).map((x, k) => ({ label: x.split(/\s+/).slice(0, 3).join(' '), icon: ROT[k % ROT.length] })); data.winner = Math.min(cl.length, 4) - 1; }
  if (propType === 'none' && i % 2 === 1 && (tl?.length ?? 0) >= 2) { propType = 'journey_path'; data.milestones = tl!.slice(0, 3).map((x) => ({ label: x.label, badge: 'clock' as const })); }
  const worldTheme: WorldTheme = i === 0 ? 'dark_spotlight' : last ? 'yellow_pop' : propType === 'comparison_cards' || propType === 'stat_versus' ? 'yellow_pop' : i % 2 ? 'offwhite_grid' : 'dark_spotlight';
  const mascotPose: MascotPose = last ? 'celebrating' : propType === 'magnifier_scan' ? 'holding_magnifier' : /¿|\?|\bpor qu[eé]\b|no s[eé]|dudas?|depende/i.test(text) ? 'shrugging' : i === 0 || i % 2 ? 'pointing_up' : 'holding_magnifier';
  const pillTag = i === 0 ? 'MIRA ESTO' : /\d/.test(text) ? 'DATO CLAVE' : last || /obvio|claro|evidente|siempre/i.test(t) ? 'OBVIO' : undefined;
  return { text, stickerWords: deriveStickerWords(sc.title, text), pillTag, worldTheme, propType, propData: data, mascotPose };
}
/** Escena lista para dibujar: lo dictado por el orquestador (si existe) manda sobre lo derivado. */
export function explainerFor(s: MScene, i: number, n: number, voiceDur?: number): ExplainerScene {
  const d = deriveExplainer(s, i, n); const pd = s.propData && Object.keys(s.propData).length ? { ...d.propData, ...s.propData } : d.propData;
  const propType = s.propType && PROP_TYPES.includes(s.propType) ? s.propType : d.propType;
  return { text: s.text, stickerWords: s.stickerWords?.length ? s.stickerWords : d.stickerWords, pillTag: s.pillTag ?? d.pillTag, worldTheme: s.worldTheme ?? d.worldTheme, propType, propData: pd, mascotPose: s.mascotPose ?? d.mascotPose, voiceDur };
}
/** Persiste los campos derivados en las escenas explicativas que aún no los tienen (el editor y el LLM pueden sobrescribirlos). */
export function withExplainer(sc: MScene[]): MScene[] {
  return sc.map((s, i) => { const e = explainerFor(s, i, sc.length); return { ...s, visualStyle: 'explainer_viral' as const, stickerWords: s.stickerWords?.length ? s.stickerWords : e.stickerWords, pillTag: s.pillTag ?? e.pillTag, worldTheme: s.worldTheme ?? e.worldTheme, propType: s.propType ?? e.propType, propData: s.propData && Object.keys(s.propData).length ? s.propData : e.propData, mascotPose: s.mascotPose ?? e.mascotPose }; });
}
export { PILL_TAGS };
