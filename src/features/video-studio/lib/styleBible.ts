// 🎨 Monigote Studio · Style Bible: un único conjunto de reglas visuales bloqueado para TODAS las ilustraciones del vídeo.
import { useSyncExternalStore } from 'react';

export type PresetId = 'dark_whiteboard' | 'warm_paper' | 'neon_outline';
export interface DoodlePreset {
  id: PresetId; label: string; hint: string; bg: string; bg2: string; line: string; accent: [string, string, string]; lineW: number;
  grid?: boolean; paper?: boolean; glow?: boolean; bgDesc: string; paletteDesc: string;
}
export const DOODLE_PRESETS: DoodlePreset[] = [
  { id: 'dark_whiteboard', label: '🖤 Pizarra oscura minimalista', hint: 'Trazo blanco tipo tiza sobre fondo casi negro', bg: '#101317', bg2: '#181d23', line: '#f4f1ea', accent: ['#ffd166', '#ef476f', '#4cc9f0'], lineW: 0.0105, grid: true, bgDesc: 'fondo liso casi negro (#101317) con una cuadrícula muy tenue', paletteDesc: 'trazo blanco roto (#f4f1ea) y acentos amarillo #ffd166, rojo #ef476f y azul #4cc9f0' },
  { id: 'warm_paper', label: '📜 Boceto en papel cálido', hint: 'Tinta marrón sobre papel crema con textura', bg: '#f1e4c8', bg2: '#e8d7b3', line: '#2b2118', accent: ['#d1495b', '#00798c', '#edae49'], lineW: 0.0105, paper: true, bgDesc: 'papel crema (#f1e4c8) con grano sutil y renglones muy suaves', paletteDesc: 'tinta marrón oscuro (#2b2118) y acentos rojo #d1495b, turquesa #00798c y ocre #edae49' },
  { id: 'neon_outline', label: '💠 Contorno neón', hint: 'Líneas brillantes sobre negro azulado', bg: '#06060e', bg2: '#0d0d22', line: '#26f0ff', accent: ['#ff2ea6', '#b6ff3b', '#ffd23f'], lineW: 0.0095, glow: true, bgDesc: 'fondo negro azulado (#06060e) con un suave halo en el horizonte', paletteDesc: 'contorno neón cian (#26f0ff) y acentos magenta #ff2ea6, lima #b6ff3b y amarillo #ffd23f, con resplandor' },
];
export const presetOf = (id?: string) => DOODLE_PRESETS.find((p) => p.id === id) ?? DOODLE_PRESETS[0];

/** Texto que se INYECTA automáticamente en cada imagePrompt de escenas ilustradas: mismo monigote, mismo trazo, misma paleta. */
export function styleBiblePrompt(p: DoodlePreset): string {
  return `STYLE BIBLE (inmutable, idéntica en todas las imágenes de este vídeo): ilustración minimalista de monigote de palo, un solo personaje protagonista siempre igual — cabeza circular sin relleno (1/7 de la altura del cuerpo), cuerpo y extremidades de una sola línea con la misma longitud, sin manos ni pies detallados; grosor de línea uniforme (~${Math.round(p.lineW * 1000)} px sobre 1000 px de ancho) con trazo de rotulador y extremos redondeados; expresión solo con puntos y líneas simples; ${p.bgDesc}; paleta limitada: ${p.paletteDesc}; sin sombras, sin degradados, sin fotorrealismo, sin texto ni letras; formato vertical 9:16 con el personaje centrado y mucho aire arriba y abajo.`;
}

// ---- ajustes del reel híbrido (persisten en localStorage) ----
export interface HybridSettings { preset: PresetId; engine: 'local' | 'nano' }
const KEY = 'avs.hybrid.v1'; const subs = new Set<() => void>();
const load = (): HybridSettings => { try { const j = JSON.parse(localStorage.getItem(KEY) || '{}'); return { preset: presetOf(j.preset).id, engine: j.engine === 'nano' ? 'nano' : 'local' }; } catch { return { preset: 'dark_whiteboard', engine: 'local' }; } };
let cur: HybridSettings | null = null;
export const hybridSettings = (): HybridSettings => (cur ??= load());
export function setHybrid(p: Partial<HybridSettings>) { cur = { ...hybridSettings(), ...p }; try { localStorage.setItem(KEY, JSON.stringify(cur)); } catch { /* */ } subs.forEach((f) => f()); }
export function useHybrid(): HybridSettings { return useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, hybridSettings, hybridSettings); }
