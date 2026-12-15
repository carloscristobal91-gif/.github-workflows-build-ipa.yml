import { Preferences } from "@capacitor/preferences";
import { vaultOpen, vaultSeal } from "@/security/localVault";
import { DEFAULT_MODELS, type GeminiModelInfo, registerGeminiModels, type Provider } from "./ai/providers";

/**
 * ÚNICA fuente de verdad de la configuración del motor IA.
 * - `getActiveAIConfig()` es síncrona y lee SIEMPRE de localStorage['ig_agent_ai_config'].
 * - Cada escritura se replica en segundo plano a @capacitor/preferences (SharedPreferences en Android).
 * - Al arrancar, `hydrateAIConfig()` restaura localStorage desde Preferences si el WebView lo purgó.
 */
export type EngineMode = "server" | "byok" | "demo";

export interface EngineSettings {
  mode: EngineMode;
  /** URL base del backend (solo modo servidor). */
  serverUrl: string;
  provider: Provider;
  apiKey: string;
  model: string;
  /** Modelos Gemini reales de tu clave (rellenado al probar la conexión). */
  geminiModels: GeminiModelInfo[];
  /** Claves BYOK por proveedor (la activa es `keys[provider]`, también expuesta en `apiKey`). */
  keys: Record<Provider, string>;
  /** Puente Blender 3D y puente TTS del Estudio de Vídeo. */
  blenderUrl: string;
  blenderEngine: "EEVEE" | "CYCLES";
  ttsBridgeUrl: string;
  ttsBridgeToken: string;
  /** Versión del formato (migraciones). */
  v?: number;
}

export const AI_CONFIG_KEY = "ig_agent_ai_config";
const LEGACY_KEY = "igas-kv:engine_settings";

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
    geminiModels: [],
    keys: { gemini: "", openai: "", anthropic: "" },
    blenderUrl: "",
    blenderEngine: "EEVEE",
    ttsBridgeUrl: "",
    ttsBridgeToken: "",
  };
}

function normalize(saved: any): EngineSettings {
  const m: EngineSettings = { ...defaultSettings(), ...(saved ?? {}) };
  if ((m.mode as string) === "direct") m.mode = "byok"; // migración del nombre antiguo
  if (!Array.isArray(m.geminiModels)) m.geminiModels = [];
  // v8: el modelo principal por defecto vuelve a ser gemini-3.8-flash (flash-lite pasa a ser solo respaldo).
  if ((m.v ?? 0) < 8) { if (m.provider === "gemini" && m.model.replace(/^models\//, "") === "gemini-3.5-flash-lite") m.model = ""; m.v = 8; }
  const clean = (x: unknown) => String(x ?? "").replace(/[\s\u200B-\u200D\u2060\uFEFF"'`]/g, "");
  m.keys = { gemini: clean(m.keys?.gemini), openai: clean(m.keys?.openai), anthropic: clean(m.keys?.anthropic) };
  if (!m.keys[m.provider] && m.apiKey) m.keys[m.provider] = clean(m.apiKey); // migración: clave única antigua
  m.apiKey = m.keys[m.provider];
  m.blenderUrl = String(m.blenderUrl ?? "").trim().replace(/\/+$/, "");
  m.blenderEngine = m.blenderEngine === "CYCLES" ? "CYCLES" : "EEVEE";
  m.ttsBridgeUrl = String(m.ttsBridgeUrl ?? "").trim().replace(/\/+$/, "");
  m.ttsBridgeToken = clean(m.ttsBridgeToken);
  m.model = String(m.model ?? "").trim().replace(/^models\//, "");
  if (m.provider === "gemini" && /^gemini-(1|2)(\.|-)/.test(m.model) && !m.geminiModels.some((g) => g.id === m.model)) m.model = ""; // descatalogados
  registerGeminiModels(m.geminiModels);
  return m;
}

function readRaw(): string | null {
  try {
    return localStorage.getItem(AI_CONFIG_KEY) ?? localStorage.getItem(LEGACY_KEY);
  } catch { return null; }
}

/** Configuración activa (síncrona). Todas las herramientas y «Probar conexión» pasan por aquí. */
export function getActiveAIConfig(): EngineSettings {
  const raw = readRaw();
  if (!raw) return normalize(null);
  try { return normalize(JSON.parse(raw)); } catch { return normalize(null); }
}

/** Guarda en localStorage (síncrono) y replica a Preferences en segundo plano. */
export function saveActiveAIConfig(s: EngineSettings): EngineSettings {
  const clean = normalize(s);
  const json = JSON.stringify(clean);
  try { localStorage.setItem(AI_CONFIG_KEY, json); } catch { /* cuota / modo privado */ }
  vaultSeal(json).then((sv) => Preferences.set({ key: AI_CONFIG_KEY, value: sv })).catch(() => {});
  return clean;
}

/** Arranque: si localStorage no tiene configuración pero Preferences sí, se restaura. */
export async function hydrateAIConfig(): Promise<EngineSettings> {
  if (!readRaw()) {
    try {
      const value = await vaultOpen((await Preferences.get({ key: AI_CONFIG_KEY })).value);
      if (value) { try { localStorage.setItem(AI_CONFIG_KEY, value); } catch { /* */ } }
      else {
        const oldV = await vaultOpen((await Preferences.get({ key: "engine_settings" })).value); // formato v2-v5
        if (oldV) saveActiveAIConfig(normalize(JSON.parse(oldV)));
      }
    } catch { /* sin Preferences */ }
  }
  return getActiveAIConfig();
}

export const modeLabel = (m: EngineMode) => (m === "byok" ? "Clave propia" : m === "server" ? "Servidor" : "Demo");
export const modelOf = (s: EngineSettings) => s.model.trim() || DEFAULT_MODELS[s.provider];
