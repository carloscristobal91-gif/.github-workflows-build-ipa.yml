"use client";
import { ENV_API_BASE, getActiveAIConfig, hydrateAIConfig, saveActiveAIConfig, type EngineSettings } from "./aiConfig";

export { defaultSettings, ENV_API_BASE, IS_STATIC } from "./aiConfig";
export type { EngineMode, EngineSettings } from "./aiConfig";

/** Compatibilidad: ambas delegan en aiConfig.ts (única fuente de verdad). */
export const loadSettings = (): Promise<EngineSettings> => hydrateAIConfig();
export const saveSettings = async (s: EngineSettings) => { saveActiveAIConfig(s); };
export const currentSettings = getActiveAIConfig;

export function effectiveBase(s: EngineSettings): string {
  return (s.serverUrl.trim().replace(/\/+$/, "") || ENV_API_BASE);
}
