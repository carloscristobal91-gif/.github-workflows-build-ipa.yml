// Puente IG Agent Studio → Estudio de Vídeo: convierte el guion de un Reel (Hook 0-3 s, desarrollo, texto en pantalla, beat sheet,
// segundos objetivo) y la Memoria de Marca persistente en un proyecto del storyboard de Montage, listo para previsualizar o renderizar.
import { withExplainer } from './lib/explainer';
import { addSuggestion, emptyProject, markDone, replaceProject, type MScene } from './lib/project';
import { planCinema } from './lib/cinema';
import { applyMode, type VisualMode } from './lib/visual';
import { pickArt } from './lib/motion';
import { styleFor } from './lib/characters';
import { moodFor } from './lib/story';
import { setSettings } from './lib/settings';
import { logAdd } from './lib/log';

export interface ReelScriptStep { t?: string; voice?: string; onscreen?: string; visual?: string }
export interface ReelImport {
  title?: string;
  hook?: { text?: string };
  script?: ReelScriptStep[];
  onscreen_text?: string[];
  beat_sheet?: { beat?: string; t?: string; purpose?: string }[];
  cta?: string;
  caption?: string;
  hashtags?: string[];
}
export interface BrandMemory { niche?: string; target_audience?: string; tone_of_voice?: string; main_offer?: string; forbidden_words?: string[]; content_pillars?: string[] }
export interface ImportOptions { visualMode?: VisualMode; targetSeconds?: number }
export interface ImportResult { scenes: number; seconds: number; removedWords: string[] }

const WPS = 2.6; // palabras por segundo de locución a velocidad 1×
const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;
/** «0-3s» / «3–8 s» → [inicio, fin] en segundos. */
export function parseRange(t?: string): [number, number] | null {
  const m = String(t ?? '').match(/(\d+(?:[.,]\d+)?)\s*[-–—a]\s*(\d+(?:[.,]\d+)?)/);
  return m ? [parseFloat(m[1].replace(',', '.')), parseFloat(m[2].replace(',', '.'))] : null;
}
const esc = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Elimina las palabras prohibidas de la marca (la memoria de marca manda sobre cualquier texto importado). */
function strip(text: string, forbidden: string[], removed: Set<string>): string {
  let out = text;
  for (const w of forbidden.map((x) => x.trim()).filter(Boolean)) {
    const re = new RegExp(`(^|[^\\p{L}\\p{N}])${esc(w)}(?=$|[^\\p{L}\\p{N}])`, 'giu');
    if (re.test(out)) { removed.add(w); out = out.replace(re, '$1').replace(/\s{2,}/g, ' ').replace(/\s+([,.;:!?])/g, '$1').trim(); }
  }
  return out;
}
const clip = (s: string, n: number) => { const t = s.replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t; };
const rid = () => Math.random().toString(36).slice(2);

/** Vuelca el reel + la memoria de marca en el proyecto de Montage (sustituye el proyecto actual). */
export function importReelToStudio(reel: ReelImport, brand: BrandMemory | null, opts: ImportOptions = {}): ImportResult {
  const forbidden = brand?.forbidden_words ?? []; const removed = new Set<string>();
  const clean = (s: string) => strip(s, forbidden, removed);
  const steps = (reel.script ?? []).filter((s) => (s.voice ?? '').trim());
  const hookText = clean(reel.hook?.text ?? '');
  if (!steps.length && hookText) steps.push({ t: '0-3s', voice: hookText });
  const beats = reel.beat_sheet ?? [];
  const lines: { voice: string; title: string; sub: string; visual: string; sec?: number }[] = steps.map((s, i) => {
    const r = parseRange(s.t);
    const beat = beats.find((b) => { const br = parseRange(b.t); return br && r && br[0] < r[1] && br[1] > r[0]; }) ?? beats[i];
    const voice = clean(String(s.voice));
    const on = clean(String(s.onscreen ?? '')) || (i === 0 ? hookText : '');
    return { voice, title: clip(on || voice, 46), sub: clip(clean(beat?.beat ?? (i === 0 ? 'Hook' : s.t ?? '')), 40), visual: clean(String(s.visual ?? '')), sec: r ? Math.max(1, r[1] - r[0]) : undefined };
  });
  if (reel.cta?.trim() && !lines.some((l) => l.voice.toLowerCase().includes(reel.cta!.trim().toLowerCase().slice(0, 18)))) {
    const c = clean(reel.cta); lines.push({ voice: c, title: clip(c, 46), sub: 'CTA', visual: '' });
  }
  if (!lines.length) throw new Error('El reel no tiene guion para montar.');

  const topic = reel.title || hookText || lines[0].voice;
  const tone = [brand?.tone_of_voice, brand?.niche && `nicho ${brand.niche}`, brand?.target_audience && `para ${brand.target_audience}`].filter(Boolean).join(' · ');
  const mood = moodFor(`${topic} ${lines.map((l) => l.voice).join(' ')}`, 'auto');
  const scenes: MScene[] = lines.map((l, i) => {
    const art = pickArt(`${l.voice} ${l.title}`, i);
    const isLast = i === lines.length - 1 && /cta/i.test(l.sub);
    return { id: rid(), cat: i === 0 ? 'intro' : isLast ? 'cta' : 'text', art, cstyle: styleFor(`${topic} ${l.voice}`), text: l.voice, title: l.title, sub: l.sub, kw: l.visual || l.title, ...(l.visual ? { visual: l.visual } : {}) } as MScene;
  });
  const mode: VisualMode = opts.visualMode ?? 'explainer_viral'; // «Montar Reel con IA» estructura cada escena en el estilo Explicativo Viral
  const planned0 = applyMode(planCinema(scenes, { mood, focus: 'auto' }), mode, 'auto'); const planned = mode === 'explainer_viral' ? withExplainer(planned0) : planned0;

  const totalWords = planned.reduce((a, s) => a + words(s.text), 0);
  const stated = lines.reduce((a, l) => a + (l.sec ?? 0), 0);
  const target = opts.targetSeconds ?? (stated > 0 ? stated : 0);
  const natural = totalWords / WPS;
  const rate = target > 0 ? Math.max(0.8, Math.min(1.3, +(natural / target).toFixed(2))) : 1; // ajusta la velocidad de voz al objetivo
  const seconds = Math.round(target > 0 ? Math.max(natural / rate, 1) : natural);

  const p = emptyProject();
  p.concept = { ...p.concept, idea: topic, title: reel.title || topic, aspect: '9:16', tone, category: 'general', analyzed: topic, mood, scope: 'full', focus: 'auto', rev: 1 };
  p.script = { ...p.script, scenes: planned, topic, rev: 1 };
  p.style = { ...p.style, captions: true, rate, visualMode: mode, fotonovela: false, rev: 1 } as typeof p.style;
  p.cur = 'script';
  replaceProject(p);
  (['concept', 'script', 'style'] as const).forEach((k) => markDone(k));
  const mem = [
    brand?.niche && `Nicho: ${brand.niche}`, brand?.target_audience && `Público objetivo: ${brand.target_audience}`, brand?.tone_of_voice && `Tono de voz: ${brand.tone_of_voice}`,
    brand?.main_offer && `Oferta: ${brand.main_offer}`, forbidden.length && `NUNCA uses estas palabras: ${forbidden.join(', ')}`,
  ].filter(Boolean) as string[];
  if (mem.length) addSuggestion('concept', mem.join('. '), 'user'); // se inyecta en los prompts del Estudio (userContext)
  setSettings({ footage: 'local' });
  logAdd('ok', 'reel', `Reel «${topic}» importado: ${planned.length} escenas · ~${seconds} s · modo ${mode}${removed.size ? ` · palabras prohibidas eliminadas: ${[...removed].join(', ')}` : ''}`);
  return { scenes: planned.length, seconds, removedWords: [...removed] };
}
