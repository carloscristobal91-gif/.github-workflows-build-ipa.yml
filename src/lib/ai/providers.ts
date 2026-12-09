export type Provider = "gemini" | "openai" | "anthropic";

export interface ModelNotice { model: string; primary: string }

export interface AIConfig {
  provider: Provider;
  apiKey: string | null;
  model: string;
  demo: boolean;
  /** Se invoca cuando una llamada se resolvió con el modelo secundario (fallback). */
  onNotice?: (n: ModelNotice) => void;
  /** Cancelación externa (botón «Cancelar»). */
  signal?: AbortSignal;
  /** Texto de fase para la UI (reintento, cambio de modelo…). */
  onPhase?: (text: string) => void;
}

export const DEFAULT_MODELS: Record<Provider, string> = {
  gemini: "gemini-3.8-flash",
  openai: "gpt-4o-mini",
  anthropic: "claude-sonnet-5-5",
};

export const GEMINI_MODELS = [
  { id: "gemini-3.8-flash", label: "gemini-3.8-flash (Estable recomendado)" },
  { id: "gemini-4-neon", label: "gemini-4-neon (Ultra rápido)" },
  { id: "gemini-4-hydrogen", label: "gemini-4-hydrogen (Razonamiento)" },
] as const;

/** Modelo secundario para el fallback automático. */
export function geminiFallbackModel(model: string): string {
  return model === "gemini-3.8-flash" ? "gemini-4-neon" : model === "gemini-4-neon" ? "gemini-3.8-flash" : "gemini-3.8-flash";
}

export const GEMINI_TIMEOUT_MS = 20_000;
/** Otros proveedores: tope por petición. */
export const OTHER_TIMEOUT_MS = 45_000;
export const GEMINI_RETRY_DELAY_MS = 1_500;

/** Modelos que rechazaron thinkingConfig (no se vuelve a enviar). */
const NO_THINKING_CFG = new Set<string>();

export class ProviderError extends Error {
  constructor(message: string, public status: number | "timeout" | "network" | "aborted") { super(message); }
}

export function getAIConfig(): AIConfig {
  const raw = (process.env.AI_PROVIDER || "gemini").toLowerCase();
  const provider: Provider = raw === "openai" || raw === "anthropic" ? raw : "gemini";
  const apiKey = process.env.AI_API_KEY?.trim() || null;
  return { provider, apiKey, model: process.env.AI_MODEL?.trim() || DEFAULT_MODELS[provider], demo: !apiKey };
}

export interface LLMImage { mime: string; data: string } // base64 sin prefijo
export interface LLMCall {
  system: string;
  user: string;
  temperature?: number;
  images?: LLMImage[];
  /** false = desactiva el razonamiento (thinkingBudget 0) para respuestas rápidas. */
  thinking?: boolean;
}

async function http(url: string, init: RequestInit, timeoutMs?: number, external?: AbortSignal): Promise<any> {
  if (external?.aborted) throw new ProviderError("Generación cancelada", "aborted");
  const ctrl = new AbortController();
  const onAbort = () => ctrl.abort();
  external?.addEventListener("abort", onAbort, { once: true });
  let timedOut = false;
  const timer = timeoutMs ? setTimeout(() => { timedOut = true; ctrl.abort(); }, timeoutMs) : null;
  let res: Response;
  try {
    res = await fetch(url, { ...init, signal: ctrl.signal });
  } catch (e: any) {
    if (external?.aborted) throw new ProviderError("Generación cancelada", "aborted");
    if (timedOut || e?.name === "AbortError") throw new ProviderError(`El proveedor IA tardó más de ${Math.round((timeoutMs ?? 0) / 1000)} s`, "timeout");
    throw new ProviderError(`Sin conexión con el proveedor IA: ${e?.message ?? e}`, "network");
  } finally {
    if (timer) clearTimeout(timer);
    external?.removeEventListener("abort", onAbort);
  }
  const text = await res.text();
  if (!res.ok) throw new ProviderError(`Proveedor IA (${res.status}): ${text.slice(0, 300)}`, res.status);
  try { return JSON.parse(text); } catch { throw new ProviderError("Respuesta no JSON del proveedor IA", 502); }
}

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (signal?.aborted) return reject(new ProviderError("Generación cancelada", "aborted"));
    const t = setTimeout(() => { signal?.removeEventListener("abort", onAbort); resolve(); }, ms);
    const onAbort = () => { clearTimeout(t); reject(new ProviderError("Generación cancelada", "aborted")); };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
const isTransient = (e: unknown) => e instanceof ProviderError && (e.status === 503 || e.status === 429 || e.status === "timeout");
// 404 = el ID de modelo no existe (p. ej. un ID personalizado erróneo): se pasa directo al secundario.
const shouldFallback = (e: unknown) => isTransient(e) || (e instanceof ProviderError && e.status === 404);

/**
 * Resiliencia Gemini: ante 503 / 429 / timeout reintenta 1 vez tras 1,5 s; si persiste
 * (o el modelo no existe) cambia al modelo secundario y avisa de cuál respondió.
 */
async function geminiResilient<T>(cfg: AIConfig, run: (model: string) => Promise<T>): Promise<T> {
  const primary = cfg.model;
  try {
    return await run(primary);
  } catch (e1) {
    if (!shouldFallback(e1)) throw e1;
    if (isTransient(e1)) {
      cfg.onPhase?.("El modelo está saturado · reintentando…");
      await sleep(GEMINI_RETRY_DELAY_MS, cfg.signal);
      try { return await run(primary); } catch (e2) { if (!shouldFallback(e2)) throw e2; }
    }
    const secondary = geminiFallbackModel(primary);
    if (secondary === primary) throw e1;
    cfg.onPhase?.(`Cambiando al modelo ${secondary}…`);
    try {
      const out = await run(secondary);
      cfg.onNotice?.({ model: secondary, primary });
      return out;
    } catch (e3) {
      if (e3 instanceof ProviderError && e3.status === "aborted") throw e3;
      throw new ProviderError(`Gemini no disponible (${primary} y ${secondary}): ${(e3 as Error).message}`, (e3 as ProviderError).status ?? 503);
    }
  }
}

/** Llama al LLM configurado y devuelve el texto bruto de la respuesta. */
export async function callLLM(cfg: AIConfig, { system, user, temperature = 0.8, images = [], thinking = true }: LLMCall): Promise<string> {
  if (!cfg.apiKey) throw new Error("AI_API_KEY no configurada");
  if (cfg.provider === "gemini") {
    const key = cfg.apiKey;
    const timeout = images.length ? GEMINI_TIMEOUT_MS * 2 : GEMINI_TIMEOUT_MS; // las capturas tardan más en procesarse
    const post = async (model: string, withThinkingOff: boolean) => {
      const data = await http(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": key },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: system }] },
            contents: [{ role: "user", parts: [{ text: user }, ...images.map((i) => ({ inlineData: { mimeType: i.mime, data: i.data } }))] }],
            generationConfig: {
              temperature,
              responseMimeType: "application/json", // JSON directo: sin explicaciones ni bloques markdown
              ...(withThinkingOff ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
            },
          }),
        },
        timeout,
        cfg.signal
      );
      const parts = data?.candidates?.[0]?.content?.parts;
      if (!parts) throw new ProviderError("Gemini no devolvió contenido", 502);
      // Si el modelo devolviera partes de razonamiento, se descartan.
      return parts.filter((p: any) => !p.thought).map((p: any) => p.text ?? "").join("");
    };
    return geminiResilient(cfg, async (model) => {
      const off = thinking === false && !NO_THINKING_CFG.has(model);
      try { return await post(model, off); } catch (e) {
        // Algún modelo puede rechazar thinkingBudget: se recuerda y se reintenta sin esa opción.
        if (off && e instanceof ProviderError && e.status === 400 && /think/i.test(e.message)) { NO_THINKING_CFG.add(model); return post(model, false); }
        throw e;
      }
    });
  }
  if (cfg.provider === "openai") {
    const data = await http("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${cfg.apiKey}` },
      body: JSON.stringify({
        model: cfg.model,
        temperature,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: system },
          { role: "user", content: images.length ? [{ type: "text", text: user }, ...images.map((i) => ({ type: "image_url", image_url: { url: `data:${i.mime};base64,${i.data}` } }))] : user },
        ],
      }),
    }, OTHER_TIMEOUT_MS, cfg.signal);
    return data?.choices?.[0]?.message?.content ?? "";
  }
  const data = await http("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-api-key": cfg.apiKey, "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" },
    body: JSON.stringify({
      model: cfg.model,
      max_tokens: 4096,
      temperature,
      system,
      messages: [{ role: "user", content: images.length ? [...images.map((i) => ({ type: "image", source: { type: "base64", media_type: i.mime, data: i.data } })), { type: "text", text: user }] : user }],
    }),
  }, OTHER_TIMEOUT_MS, cfg.signal);
  return (data?.content ?? []).map((b: any) => b.text ?? "").join("");
}

/** Extrae el primer objeto JSON de un texto (tolera ```json fences y texto alrededor). */
export function extractJSON<T = any>(raw: string): T {
  const cleaned = raw.replace(/```json|```/gi, "").trim();
  try { return JSON.parse(cleaned); } catch { /* sigue */ }
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start >= 0 && end > start) {
    try { return JSON.parse(cleaned.slice(start, end + 1)); } catch { /* sigue */ }
  }
  throw new Error("La IA devolvió un formato inválido. Inténtalo de nuevo.");
}

/** Transcribe audio. Gemini (multimodal) y OpenAI (transcriptions). Anthropic no admite audio. */
export async function transcribeAudio(cfg: AIConfig, audio: { mime: string; data: string }): Promise<string> {
  if (!cfg.apiKey) throw new Error("La dictado por voz necesita un motor IA real: configúralo en Ajustes.");
  if (cfg.provider === "anthropic") throw new Error("Anthropic no admite audio. Usa Gemini u OpenAI para dictar por voz.");
  if (cfg.provider === "gemini") {
    const key = cfg.apiKey;
    return geminiResilient(cfg, async (model) => {
      const data = await http(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: "Transcribe literalmente este audio en su idioma original. Devuelve solo la transcripción, sin comentarios." }, { inlineData: { mimeType: audio.mime.split(";")[0], data: audio.data } }] }] }),
      }, GEMINI_TIMEOUT_MS * 2, cfg.signal);
      return (data?.candidates?.[0]?.content?.parts ?? []).map((p: any) => p.text ?? "").join("").trim();
    });
  }
  const bin = Uint8Array.from(atob(audio.data), (c) => c.charCodeAt(0));
  const ext = audio.mime.includes("mp4") ? "m4a" : audio.mime.includes("ogg") ? "ogg" : "webm";
  const form = new FormData();
  form.append("file", new Blob([bin], { type: audio.mime.split(";")[0] }), `idea.${ext}`);
  form.append("model", "whisper-1");
  const res = await fetch("https://api.openai.com/v1/audio/transcriptions", { method: "POST", headers: { Authorization: `Bearer ${cfg.apiKey}` }, body: form });
  const text = await res.text();
  if (!res.ok) throw new Error(`Proveedor IA (${res.status}): ${text.slice(0, 300)}`);
  return String(JSON.parse(text).text ?? "").trim();
}
