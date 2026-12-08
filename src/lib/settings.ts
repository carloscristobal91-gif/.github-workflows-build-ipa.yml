import { useSyncExternalStore } from 'react';

export interface Settings {
  mode: 'local' | 'cloud';
  geminiKey: string;
  openaiKey: string;
  falKey: string;
  elevenKey: string;
  geminiModel: string;
  openaiModel: string;
  elevenVoice: string;
}
const KEY = 'avs.settings.v1';
const DEFAULT: Settings = {
  mode: 'local', geminiKey: '', openaiKey: '', falKey: '', elevenKey: '',
  geminiModel: 'gemini-2.0-flash', openaiModel: 'gpt-4o-mini', elevenVoice: '21m00Tcm4TlvDq8ikWAM',
};
let cur: Settings = (() => {
  try { return { ...DEFAULT, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return DEFAULT; }
})();
const subs = new Set<() => void>();
export const getSettings = () => cur;
export function setSettings(p: Partial<Settings>) {
  cur = { ...cur, ...p };
  try { localStorage.setItem(KEY, JSON.stringify(cur)); } catch { /* almacenamiento no disponible */ }
  subs.forEach((f) => f());
}
export const useSettings = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, getSettings);
/** True si el modo Cloud está activo y hay al menos una clave de LLM. */
export const hasLLM = () => cur.mode === 'cloud' && !!(cur.geminiKey || cur.openaiKey);
export const hasSTT = () => cur.mode === 'cloud' && !!(cur.geminiKey || cur.openaiKey);
