"use client";
import { kvGetJSON, kvSetJSON } from "./kv";
import type { Provider } from "./ai/providers";

export type EngineMode = "server" | "direct" | "demo";

export interface EngineSettings {
  mode: EngineMode;
  /** URL base del backend (modo servidor). Vacía = variable de build o mismo origen. */
  serverUrl: string;
  provider: Provider;
  apiKey: string;
  model: string;
}

const KEY = "engine_settings";

export const ENV_API_BASE = (process.env.NEXT_PUBLIC_API_BASE_URL ?? "").trim().replace(/\/+$/, "");
export const IS_STATIC = process.env.NEXT_PUBLIC_STATIC === "1";

export function defaultSettings(): EngineSettings {
  return {
    // Web con servidor: /api/agent del mismo origen. APK sin URL de build: demo hasta que el usuario configure su motor.
    mode: ENV_API_BASE ? "server" : IS_STATIC ? "demo" : "server",
    serverUrl: "",
    provider: "gemini",
    apiKey: "",
    model: "",
  };
}

export async function loadSettings(): Promise<EngineSettings> {
  const saved = await kvGetJSON<Partial<EngineSettings>>(KEY, {});
  return { ...defaultSettings(), ...saved };
}

export const saveSettings = (s: EngineSettings) => kvSetJSON(KEY, s);

export function effectiveBase(s: EngineSettings): string {
  return (s.serverUrl.trim().replace(/\/+$/, "") || ENV_API_BASE);
}
