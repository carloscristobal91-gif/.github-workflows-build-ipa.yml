import { getActiveAIConfig, saveActiveAIConfig, type EngineSettings } from "./aiConfig";
import { getSettings as getStudio, setSettings as setStudio, subscribeSettings } from "@/features/video-studio/lib/settings";

/**
 * Ajustes unificados: las claves BYOK (Gemini, OpenAI) y los puentes Blender/TTS viven en `ig_agent_ai_config`
 * (Mi Marca / Ajustes) y se reflejan en el Estudio de Vídeo. Los cambios hechos dentro del Estudio vuelven a IG Agent Studio.
 */
export function pushToStudio(c: EngineSettings = getActiveAIConfig()) {
  const cur = getStudio();
  const patch: Record<string, unknown> = {};
  const set = (k: string, v: unknown) => { if ((cur as any)[k] !== v) patch[k] = v; };
  set("geminiKey", c.keys.gemini); set("openaiKey", c.keys.openai);
  set("blenderUrl", c.blenderUrl); set("blenderEngine", c.blenderEngine);
  set("ttsBridgeUrl", c.ttsBridgeUrl); set("ttsBridgeToken", c.ttsBridgeToken);
  if (c.provider === "gemini" && c.model) set("geminiModel", c.model);
  const hadKey = !!(cur.geminiKey || cur.openaiKey);
  if (!hadKey && (c.keys.gemini || c.keys.openai) && cur.mode !== "cloud") patch.mode = "cloud"; // con clave, las funciones de IA del Estudio se activan
  if (Object.keys(patch).length) setStudio(patch as any);
}

/** Cambios hechos en los ajustes del Estudio → configuración de IG Agent Studio. */
function pullFromStudio(onChange: (c: EngineSettings) => void) {
  const s = getStudio(); const c = getActiveAIConfig();
  if (c.keys.gemini === s.geminiKey && c.keys.openai === s.openaiKey && c.blenderUrl === s.blenderUrl && c.blenderEngine === s.blenderEngine && c.ttsBridgeUrl === s.ttsBridgeUrl && c.ttsBridgeToken === s.ttsBridgeToken) return;
  const next = saveActiveAIConfig({ ...c, keys: { ...c.keys, gemini: s.geminiKey, openai: s.openaiKey }, blenderUrl: s.blenderUrl, blenderEngine: s.blenderEngine, ttsBridgeUrl: s.ttsBridgeUrl, ttsBridgeToken: s.ttsBridgeToken });
  onChange(next);
}

export function startStudioSync(onChange: (c: EngineSettings) => void): () => void {
  pushToStudio();
  return subscribeSettings(() => pullFromStudio(onChange));
}
