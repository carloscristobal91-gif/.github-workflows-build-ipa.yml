import type { CharacterDesign } from './characters';
import type { Mood, MusicTheme } from '../audio/thematicMusicEngine';
// Fuente única de verdad del proyecto: Concepto → Guion → Estilo y audio → Generación → Exportación.
// Cada fase lee y escribe sobre este mismo objeto, persistido en localStorage. Las versiones (rev) permiten saber qué fases están pendientes de actualizar.
import { useSyncExternalStore, type SetStateAction } from 'react';
import type { CatId } from './blocks';
import type { Aspect } from '../types';

/** Enfoque creativo opcional (guía, nunca restricción). */
export type Focus = 'auto' | 'negocio' | 'historia' | 'ficcion' | 'explicativo' | 'curiosidades' | 'reflexion' | 'frutinovela';
export type PhaseId = 'concept' | 'script' | 'style' | 'generate' | 'export';
export const PHASES: { id: PhaseId; label: string; short: string }[] = [
  { id: 'concept', label: 'Concepto', short: 'Idea' }, { id: 'script', label: 'Guion y escenas', short: 'Guion' }, { id: 'style', label: 'Estilo, voz y música', short: 'Estilo' },
  { id: 'generate', label: 'Generación y vista previa', short: 'Generar' }, { id: 'export', label: 'Exportación', short: 'Exportar' },
];
export interface MScene { id: string; text: string; title: string; sub: string; cat: CatId; visual?: string; kw?: string; art?: string; pose?: string; prop?: string; cstyle?: string; vocalDirection?: string; voiceTone?: import('./tones').VoiceTone; backdropType?: string; cartela?: string; emotion?: string; dialogue?: { a: string; b: string }; visualStyle?: import('./visual').VisualStyle; graphicData?: import('./visual').GraphicData; cameraShot?: import('./cinema').CameraShot; cameraMove?: import('./cinema').CameraMove; keyProp?: import('./keyprops').KeyProp; enter?: 'left' | 'right' | 'none'; sfx?: 'thunder' | 'lock' | 'sting' | 'none'; speechBubble?: string | null; characters?: CharacterDesign[]; visualType?: 'real_media' | 'doodle_illustration'; emotionTone?: 'hook' | 'nostalgia' | 'tension' | 'resolution'; mediaQuery?: string; durationSec?: number; clip?: { name: string; kind: 'video' | 'image'; dur: number }; worldTheme?: import('../renderers/explainerMotionRenderer').WorldTheme; stickerWords?: string[]; pillTag?: string; propType?: import('../renderers/explainerMotionRenderer').PropType; propData?: import('../renderers/explainerMotionRenderer').PropData; mascotPose?: import('../renderers/explainerMotionRenderer').MascotPose }
export interface Suggestion { text: string; at: number; source: 'chip' | 'user' }
interface Meta { rev: number; basedOn: number; done: boolean; suggestions: Suggestion[] }
export interface Project {
  v: 1; id: string; sampleId?: string; cur: PhaseId;
  concept: Meta & { focus: Focus; idea: string; title: string; aspect: Aspect; tone: string; category: string; analyzed: string; mood: Mood; scope: 'full' | 'chapters'; part: number; storyState: string; summary: string; roster: CharacterDesign[]; options: string[]; chosen: string; interactive: boolean };
  script: Meta & { scenes: MScene[]; topic: string };
  style: Meta & { grade: 'none' | 'cine' | 'doc' | 'moody' | 'vivid'; trans: 'cross' | 'zoom'; captions: boolean; musicName: string; pal: number; musicVol: number; duck: boolean; duckLevel: number; engine: 'auto' | 'gemini' | 'eleven' | 'openai' | 'native' | 'none' | 'kokoro' | 'qwen3' | 'chatterbox' | 'voicestudio' | 'ttsopen'; voiceTone: import('./tones').VoiceTone; lang: string; rate: number; oaVoice: string; nativeVoice: string; pitch: number; look: string; delivery: 'dynamic' | 'calm'; geminiVoice: string; musicTheme: 'auto' | MusicTheme | 'none'; fotonovela: boolean; visualMode?: import('./visual').VisualMode };
  generate: Meta & { videoId?: string; engine?: string; seconds?: number; lowBitrate: boolean };
  export: Meta & { fileName: string; saved: boolean };
}
const meta = (): Meta => ({ rev: 0, basedOn: 0, done: false, suggestions: [] });
export const emptyProject = (): Project => ({
  v: 1, id: Math.random().toString(36).slice(2), cur: 'concept',
  concept: { ...meta(), focus: 'auto', idea: '', title: '', aspect: '9:16', tone: '', category: '', analyzed: '', mood: 'upbeat_trivia', scope: 'full', part: 1, storyState: '', summary: '', roster: [], options: ['', '', ''], chosen: '', interactive: false },
  script: { ...meta(), scenes: [], topic: '' },
  style: { ...meta(), grade: 'cine', trans: 'cross', captions: true, musicName: '', pal: -1, musicVol: 0.22, duck: true, duckLevel: 0.25, engine: 'auto', voiceTone: 'auto', lang: 'es', rate: 1, oaVoice: 'nova', nativeVoice: '', pitch: 1, look: '', delivery: 'dynamic', geminiVoice: 'auto', musicTheme: 'auto', fotonovela: false, visualMode: 'mixto' },
  generate: { ...meta(), lowBitrate: false },
  export: { ...meta(), fileName: '', saved: false },
});
const KEY = 'avs.project.v1';
let cur: Project = (() => { try { const p = JSON.parse(localStorage.getItem(KEY) || 'null'); if (p?.v === 1) { const e = emptyProject(); const st = { ...e.style, ...(p.style ?? {}) } as any; if (!['auto', 'gemini', 'eleven', 'openai', 'native', 'none', 'kokoro', 'qwen3', 'chatterbox', 'ttsopen', 'voicestudio'].includes(st.engine)) st.engine = 'auto'; if (!st.voiceTone) st.voiceTone = 'auto'; if (typeof st.musicName !== 'string') st.musicName = ''; if (typeof st.pal !== 'number') st.pal = -1; delete st.track; return { ...e, ...p, style: st }; } } catch { /* */ } return emptyProject(); })();
const subs = new Set<() => void>(); let t = 0;
const emit = () => { subs.forEach((f) => f()); clearTimeout(t); t = window.setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(cur)); } catch { /* sin almacenamiento */ } }, 250); };
export const getProject = () => cur;
export const useProject = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, getProject);

const idx = (p: PhaseId) => PHASES.findIndex((x) => x.id === p);
export const prevOf = (p: PhaseId): PhaseId | null => PHASES[idx(p) - 1]?.id ?? null;
/** Actualiza campos de una fase. Cada edición sube su `rev`, lo que deja pendientes de actualizar las fases posteriores ya completadas. */
export function setPhase<K extends PhaseId>(phase: K, patch: Partial<Project[K]>, touch = true) {
  cur = { ...cur, [phase]: { ...cur[phase], ...patch, ...(touch ? { rev: cur[phase].rev + 1 } : {}) } }; emit();
}
export const setCur = (c: PhaseId) => { cur = { ...cur, cur: c }; emit(); };
/** Marca la fase como completada y la sincroniza con la versión actual de la fase anterior. */
export function markDone(phase: PhaseId, done = true) {
  const pr = prevOf(phase); cur = { ...cur, [phase]: { ...cur[phase], done, basedOn: pr ? cur[pr].rev : 0 } }; emit();
}
/** Acepta el estado actual de una fase pendiente («mantener mi trabajo») sin tocar sus datos. */
export function acceptStale(phase: PhaseId) { markDone(phase, true); }
export function isStale(phase: PhaseId, p: Project = cur): boolean { const pr = prevOf(phase); return !!pr && p[phase].done && p[phase].basedOn !== p[pr].rev; }
export const staleUpstream = (phase: PhaseId, p: Project = cur): PhaseId | null => (isStale(phase, p) ? prevOf(phase) : null);
export function replaceProject(p: Project) { cur = p; emit(); }
export const resetProject = () => replaceProject(emptyProject());

/** ¿Tiene datos suficientes de las fases anteriores para entrar en esta fase? Devuelve el motivo si está bloqueada. */
export function lockReason(phase: PhaseId, p: Project = cur): string | null {
  if (phase === 'concept') return null;
  if (!p.concept.idea.trim()) return 'Primero escribe tu idea en «Concepto».';
  if (phase === 'script') return null;
  if (!p.script.scenes.length) return 'Primero crea el guion (fase «Guion y escenas»).';
  if (phase === 'style' || phase === 'generate') return null;
  if (!p.generate.videoId) return 'Primero genera el vídeo (fase «Generación»).';
  return null;
}

/** Hook por campo: `const [scenes, setScenes] = useP('script', 'scenes')` — misma firma que useState. */
export function useP<K extends PhaseId, F extends keyof Project[K]>(phase: K, field: F): [Project[K][F], (v: SetStateAction<Project[K][F]>) => void] {
  const p = useProject();
  const set = (v: SetStateAction<Project[K][F]>) => { const old = getProject()[phase][field]; const nv = typeof v === 'function' ? (v as (x: Project[K][F]) => Project[K][F])(old) : v; if (nv !== old) setPhase(phase, { [field]: nv } as unknown as Partial<Project[K]>); };
  return [p[phase][field], set];
}

/** Contexto de usuario heredado (tono + sugerencias aplicadas) que se añade a los prompts de las fases siguientes. */
export function userContext(p: Project = cur): string {
  const s = [...p.concept.suggestions, ...p.script.suggestions].map((x) => x.text); const parts = [p.concept.tone && `Tono: ${p.concept.tone}`, p.style.look && `Look visual: ${p.style.look}`, s.length && `Indicaciones del usuario: ${s.slice(-6).join('; ')}`].filter(Boolean);
  return parts.join('. ');
}
export function addSuggestion(phase: PhaseId, text: string, source: Suggestion['source']) {
  cur = { ...cur, [phase]: { ...cur[phase], suggestions: [...cur[phase].suggestions.slice(-19), { text, at: Date.now(), source }] } }; emit();
}
export const clearSuggestions = (phase: PhaseId) => { cur = { ...cur, [phase]: { ...cur[phase], suggestions: [] } }; emit(); };
