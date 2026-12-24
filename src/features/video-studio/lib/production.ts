// Producción móvil: prompts de vídeo por escena, locución limpia, guion exportable y copiar/compartir sin servidor local.
import { Capacitor } from '@capacitor/core';
import type { MScene, Project } from './project';
import { sanitizeNarration } from './text';
import { BACKDROP_LABEL, isBackdrop } from './backdrops';

const wc = (s: string) => (s.trim() ? s.trim().split(/\s+/).length : 0);
/** Segundos de lectura estimados (≈2,6 palabras/s a velocidad 1). */
export const readSecs = (text: string, rate = 1) => wc(text) / (2.6 * (rate || 1));
/** Duración de escena en el vídeo (mismo criterio que el editor). */
export const sceneSecs = (s: MScene, rate = 1) => Math.max(2.8, readSecs(spoken(s), rate) + 0.9);
export const fmtT = (sec: number) => { const s = Math.round(sec); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

/** Solo la locución hablada: sin acotaciones, HTML, markdown ni direcciones de cámara/imagen. */
export function spoken(s: MScene): string {
  return sanitizeNarration(s.text).replace(/\b(?:plano|cámara|camara|zoom|corte a|fundido)\b[^.!?]*[:\-–][^.!?]*[.!?]?/gi, ' ').replace(/\s+/g, ' ').trim();
}

const SHOT: Record<string, string> = { wide_establishing: 'plano general de establecimiento', dramatic_closeup: 'primer plano dramático', confrontation_two_shot: 'plano de confrontación a dos personajes', prop_detail_insert: 'plano detalle del objeto clave' };
const MOVE: Record<string, string> = { push_in: 'push-in lento hacia el sujeto', pan: 'paneo suave lateral', impact_shake: 'ligera vibración de impacto' };
const LIGHT: Record<string, string> = { telenovela_drama: 'luz de velas cálida con contraluz dorado y viñeta oscura', horror_suspense: 'luz fría de bajo contraste, sombras duras y niebla', mystery_lore: 'luz tenue azulada con haces de luz y misterio', epic_action: 'luz dramática de hora dorada, alto contraste', tech_explainer: 'luz limpia y moderna con acentos de neón', warm_inspiring: 'luz cálida y suave de amanecer', upbeat_trivia: 'luz brillante y saturada, colores vivos' };
const STYLE: Record<string, string> = { hybrid_story: 'fotografía de archivo realista, ligeramente granulada y nostálgica', nano_banana: 'imagen fotorrealista cinematográfica generada por IA, nítida y con profundidad de campo', explainer_viral: 'explicativo viral neo-brutalista: pegatinas negras y amarillas, bordes gruesos negros y sombras duras, tarjetas de datos y mascota de tinta', claude_editorial: 'diseño editorial limpio sobre papel cálido, tipografía cinética', infographic: 'infografía animada con diagramas y datos', characters: 'personajes animados 2D estilo cartoon', photonovel: 'fotonovela con paneles y ken-burns', stock_realistic: 'metraje realista de stock, estilo documental', frutinovela: 'frutas animadas 3D estilo Pixar, drama de telenovela' };

/** Prompt de generación de vídeo autocontenido para una escena. */
export function videoPrompt(s: MScene, i: number, P: Project): string {
  const asp = P.concept.aspect === '16:9' ? '16:9 horizontal' : '9:16 vertical';
  const dur = Math.max(3, Math.round(sceneSecs(s, P.style.rate)));
  const subject = (s.visual || [s.title, s.sub].filter(Boolean).join(' — ') || spoken(s)).replace(/\s+/g, ' ').trim();
  const action = s.dialogue?.a ? `; los personajes dialogan con emoción (${s.emotion ?? 'dramática'})` : s.emotion ? `; emoción: ${s.emotion}` : '';
  const prop = s.keyProp && s.keyProp !== ('none' as any) ? `; objeto clave: ${String(s.keyProp).replace(/_/g, ' ')}` : '';
  const place = s.backdropType && isBackdrop(s.backdropType) ? `Escenario: ${BACKDROP_LABEL[s.backdropType]}. ` : '';
  const cam = `${SHOT[s.cameraShot ?? ''] ?? 'plano medio'}${s.cameraMove ? ', ' + MOVE[s.cameraMove] : ', cámara estable con micro-movimiento'}`;
  const look = [STYLE[s.visualStyle ?? ''] ?? STYLE[P.style.visualMode ?? ''], LIGHT[P.concept.mood] ?? 'iluminación cinematográfica equilibrada', P.style.look].filter(Boolean).join('; ');
  return `Escena ${i + 1}: ${subject}${action}${prop}. ${place}Cámara: ${cam}. Luz y estilo: ${look}. Duración: ${dur} s. Formato ${asp}. Sin texto ni subtítulos en pantalla; movimiento fluido y coherente con las demás escenas.`;
}

export interface Plan { title: string; aspect: string; total: number; scenes: { n: number; title: string; secs: number; prompt: string; narration: string; read: number }[]; checklist: [string, boolean][] }
export function plan(P: Project, scenes: MScene[]): Plan {
  const rate = P.style.rate;
  const rows = scenes.map((s, i) => ({ n: i + 1, title: s.title, secs: sceneSecs(s, rate), prompt: videoPrompt(s, i, P), narration: spoken(s), read: readSecs(spoken(s), rate) }));
  const done = (x: any) => !!x;
  return {
    title: P.concept.title || P.script.topic || P.concept.idea.slice(0, 60) || 'Storyboard', aspect: P.concept.aspect, total: rows.reduce((a, r) => a + r.secs, 0), scenes: rows,
    checklist: [['Idea definida', done(P.concept.idea)], ['Guion con escenas', rows.length > 0], ['Locución revisada', P.script.done], ['Estilo, voz y música', P.style.done], ['Vídeo generado', P.generate.done], ['Exportado / guardado', P.export.saved]],
  };
}

export type ExportFmt = 'text' | 'markdown' | 'json';
export function buildExport(P: Project, scenes: MScene[], fmt: ExportFmt): string {
  const p = plan(P, scenes), meta = `${p.aspect} · ${p.scenes.length} escenas · ~${fmtT(p.total)}`;
  if (fmt === 'json') return JSON.stringify({ title: p.title, aspect: p.aspect, mood: P.concept.mood, language: P.style.lang, totalSeconds: Math.round(p.total), scenes: p.scenes.map((r) => ({ scene: r.n, title: r.title, seconds: Math.round(r.secs), videoPrompt: r.prompt, narration: r.narration, readingSeconds: Math.round(r.read) })), checklist: p.checklist.map(([k, v]) => ({ item: k, done: v })) }, null, 2);
  const md = fmt === 'markdown'; const H = (t: string) => (md ? `## ${t}` : t.toUpperCase());
  const out: string[] = [md ? `# ${p.title}` : p.title.toUpperCase(), meta, '', H('1. Prompts de vídeo por escena')];
  p.scenes.forEach((r) => out.push('', md ? `### Escena ${r.n} · ${r.title} (${Math.round(r.secs)} s)` : `[Escena ${r.n}] ${r.title} (${Math.round(r.secs)} s)`, r.prompt));
  out.push('', H('2. Locución (tiempo de lectura)'));
  p.scenes.forEach((r) => out.push('', md ? `**Escena ${r.n}** · ~${Math.round(r.read)} s` : `[Escena ${r.n}] ~${Math.round(r.read)} s`, r.narration));
  out.push('', H('3. Lista de producción'), ...p.checklist.map(([k, v]) => (md ? `- [${v ? 'x' : ' '}] ${k}` : `${v ? '[x]' : '[ ]'} ${k}`)));
  return out.join('\n');
}
export const narrationOnly = (P: Project, scenes: MScene[]) => plan(P, scenes).scenes.map((r) => r.narration).filter(Boolean).join('\n\n');

export async function copyText(t: string): Promise<boolean> {
  try { if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(t); return true; } } catch { /* respaldo */ }
  try { const a = document.createElement('textarea'); a.value = t; a.setAttribute('readonly', ''); a.style.cssText = 'position:fixed;top:0;opacity:0'; document.body.appendChild(a); a.select(); const ok = document.execCommand('copy'); a.remove(); return ok; } catch { return false; }
}
/** Menú nativo de compartir de Android (Capacitor Share); en web usa Web Share y, si no, copia al portapapeles. */
export async function shareText(text: string, title: string): Promise<'shared' | 'copied' | 'fail'> {
  try {
    if (Capacitor.isNativePlatform()) { const { Share } = await import('@capacitor/share'); await Share.share({ title, text, dialogTitle: title }); return 'shared'; }
    if (navigator.share) { await navigator.share({ title, text }); return 'shared'; }
  } catch (e: any) { if (/cancel|abort/i.test(String(e?.name ?? '') + String(e?.message ?? ''))) return 'shared'; }
  return (await copyText(text)) ? 'copied' : 'fail';
}
