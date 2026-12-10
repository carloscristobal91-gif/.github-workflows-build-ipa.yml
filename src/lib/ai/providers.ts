import { Capacitor, CapacitorHttp } from "@capacitor/core";
import { diag } from "../diag";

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

export const GEMINI_FALLBACK_MODEL = "gemini-3.5-flash-lite";
/** Cadena de rotación ante 503/429. El modelo elegido por el usuario va siempre primero. */
export const GEMINI_CASCADE = ["gemini-3.8-flash", "gemini-4-neon", "gemini-4-hydrogen", "gemini-3.5-flash-lite"];
export const geminiChain = (chosen: string) => [chosen, ...GEMINI_CASCADE.filter((m) => m !== chosen)];

/** Límite estricto por petición (Promise.race). */
export const REQUEST_TIMEOUT_MS = 15_000;

export interface GeminiModelInfo { id: string; label: string; thinking: boolean; speed: "lite" | "flash" | "other" }

/** Soporte de thinkingConfig por modelo, tal y como lo informa la API (`thinking`). */
const THINKING_SUPPORT = new Map<string, boolean>();
export function registerGeminiModels(list: GeminiModelInfo[]) { for (const m of list) THINKING_SUPPORT.set(m.id, m.thinking); }
/** Si la API no informó del modelo, se asume que los Gemini 2.5+ lo soportan. */
export function supportsThinking(model: string): boolean {
  const known = THINKING_SUPPORT.get(model);
  if (known !== undefined) return known;
  return /gemini-(2\.5|[3-9])|-latest$/.test(model);
}

const NON_TEXT = /embedding|aqa|imagen|veo|tts|image|live|audio|robotics|computer-use|learnlm|gemma|deep-research|vision|customtools/i;
const verOf = (id: string) => { const m = id.match(/gemini-(\d+(?:\.\d+)?)/); return m ? parseFloat(m[1]) : 0; };
const isStable = (id: string) => !/preview|exp|-\d{2}-\d{2}|-\d{3}$/i.test(id);

/**
 * GET /v1beta/models: devuelve los modelos de texto con generateContent disponibles para esa clave,
 * priorizando flash-lite y flash (más rápidos). El primero de la lista es el recomendado por defecto.
 */
export async function listGeminiModels(apiKey: string, signal?: AbortSignal): Promise<GeminiModelInfo[]> {
  const data = await http(`https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000&key=${encodeURIComponent(apiKey)}`, { method: "GET" }, REQUEST_TIMEOUT_MS, signal);
  const out: GeminiModelInfo[] = (data?.models ?? [])
    .filter((m: any) => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes("generateContent"))
    .map((m: any) => ({ id: String(m.name).replace(/^models\//, ""), thinking: !!m.thinking, name: m.displayName }))
    .filter((m: any) => /^gemini/i.test(m.id) && !NON_TEXT.test(m.id))
    .map((m: any): GeminiModelInfo => {
      const speed = /flash-lite/i.test(m.id) ? "lite" : /flash/i.test(m.id) ? "flash" : "other";
      return { id: m.id, thinking: m.thinking, speed, label: m.id };
    });
  const rank = (m: GeminiModelInfo) => (m.speed === "lite" ? 0 : m.speed === "flash" ? 1 : 2);
  out.sort((x, y) => rank(x) - rank(y) || Number(isStable(y.id)) - Number(isStable(x.id)) || verOf(y.id) - verOf(x.id) || x.id.localeCompare(y.id));
  if (!out.length) throw new ProviderError("Tu clave no tiene ningún modelo con generateContent disponible.", 404);
  registerGeminiModels(out);
  return out;
}

/** Nivel de payload que acepta cada modelo (0 = completo). Evita repetir peticiones 400 en cada llamada. */
const GEMINI_LEVEL = new Map<string, number>();

export class ProviderError extends Error {
  constructor(message: string, public status: number | "timeout" | "network" | "aborted", public body?: string) { super(message); }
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
  /** Sin efecto: thinkingConfig ya no se envía (algunos modelos lo rechazan con 400). */
  thinking?: boolean;
}

/** Extrae el mensaje literal de la API (Google, OpenAI y Anthropic usan `error.message`). */
function apiErrorMessage(text: string): string {
  try {
    const j = JSON.parse(text);
    const e = j?.error ?? (Array.isArray(j) ? j[0]?.error : undefined);
    if (e) return [e.status || e.type, e.message].filter(Boolean).join(": ") || text.slice(0, 500);
  } catch { /* texto plano */ }
  return text.trim().slice(0, 500) || "(sin cuerpo en la respuesta)";
}

const prettyBody = (text: string) => { try { return JSON.stringify(JSON.parse(text), null, 2).slice(0, 4000); } catch { return text.slice(0, 4000) || "(sin cuerpo)"; } };

/** Petición HTTP: `data` es un objeto JS plano (se serializa en el transporte). */
interface HttpInit { /** Estados que NO muestran la tarjeta roja (la rotación de modelos los gestiona). */ soft?: number[]; method?: string; headers?: Record<string, string>; data?: unknown; body?: BodyInit | null }

/** Transporte: CapacitorHttp nativo en Android (sin CORS ni bloqueos del WebView); fetch en web. */
async function transport(url: string, init: HttpInit, timeoutMs: number, signal: AbortSignal): Promise<{ status: number; text: string }> {
  const headers = init.headers ?? {};
  if (Capacitor.isNativePlatform()) {
    const opts = { url, headers, connectTimeout: timeoutMs, readTimeout: timeoutMs, responseType: "text" as const };
    // `data` = objeto JS plano: CapacitorHttp lo serializa solo (Content-Type: application/json). Nunca JSON.stringify.
    const r = init.method === "GET" || init.data === undefined
      ? await CapacitorHttp.get(opts)
      : await CapacitorHttp.post({ ...opts, data: init.data as any });
    return { status: r.status, text: typeof r.data === "string" ? r.data : JSON.stringify(r.data ?? "") };
  }
  const { data, ...rest } = init;
  const res = await fetch(url, { ...rest, ...(data !== undefined ? { body: JSON.stringify(data) } : {}), signal });
  return { status: res.status, text: await res.text() };
}

/**
 * Petición con temporizador REAL (Promise.race): en el WebView de Android un AbortController puede no
 * interrumpir una conexión DNS/TLS colgada, así que la promesa se rechaza a los `timeoutMs` pase lo que pase.
 */
async function http(url: string, init: HttpInit, timeoutMs: number, external?: AbortSignal): Promise<any> {
  if (external?.aborted) throw new ProviderError("Generación cancelada", "aborted");
  const ctrl = new AbortController();
  const where = Capacitor.isNativePlatform() ? "red nativa" : "WebView";
  const host = new URL(url).host.replace("generativelanguage.googleapis.com", "Google API");
  diag.line(`${diag.get().line.split(" | Red:")[0]} | Red: ${where} | Conectando a ${host}…`);
  let timer: ReturnType<typeof setTimeout> | undefined;
  let onAbort: (() => void) | undefined;
  const timeout = new Promise<never>((_, rej) => {
    timer = setTimeout(() => { ctrl.abort(); rej(new ProviderError(`Tiempo de espera agotado: ${host} no respondió en ${Math.round(timeoutMs / 1000)} s`, "timeout")); }, timeoutMs);
  });
  const cancelled = new Promise<never>((_, rej) => {
    onAbort = () => { ctrl.abort(); rej(new ProviderError("Generación cancelada", "aborted")); };
    external?.addEventListener("abort", onAbort, { once: true });
  });
  const work = transport(url, init, timeoutMs, ctrl.signal);
  work.catch(() => {}); // si la carrera ya terminó, no dejar un rechazo sin atender
  let out: { status: number; text: string };
  try {
    out = await Promise.race([work, timeout, cancelled]);
  } catch (e: any) {
    const err = e instanceof ProviderError ? e : new ProviderError(`Fallo de red: ${e?.message ?? e}`, "network");
    if (err.status !== "aborted") diag.error({ title: err.message, detail: `${init.method ?? "POST"} ${host}\n${err.message}` });
    throw err;
  } finally {
    if (timer) clearTimeout(timer);
    if (onAbort) external?.removeEventListener("abort", onAbort);
  }
  diag.line(`${diag.get().line.split(" | Red:")[0]} | Red: ${where} | ${host} respondió HTTP ${out.status}`);
  if (out.status !== 200) {
    const msg = `HTTP ${out.status} · ${apiErrorMessage(out.text)}`;
    if (!init.soft?.includes(out.status)) diag.error({ title: msg, detail: `HTTP ${out.status} (${host})\n${prettyBody(out.text)}` });
    throw new ProviderError(msg, out.status, out.text);
  }
  try { return JSON.parse(out.text); } catch {
    diag.error({ title: "HTTP 200 pero la respuesta no es JSON", detail: out.text.slice(0, 4000) });
    throw new ProviderError("HTTP 200 pero la respuesta no es JSON válido", 502, out.text);
  }
}

/** Llama al LLM configurado y devuelve el texto bruto de la respuesta. */
export async function callLLM(cfg: AIConfig, { system, user, temperature = 0.8, images = [] }: LLMCall): Promise<string> {
  if (!cfg.apiKey) throw new Error("AI_API_KEY no configurada");
  if (cfg.provider === "gemini") {
    const key = cfg.apiKey;
    const wantsJson = /json/i.test(system + " " + user); // JSON estructurado solo si el prompt lo pide
    const imgParts = images.map((i) => ({ inlineData: { mimeType: i.mime, data: i.data } }));
    const userText = user.trim() || ".";
    // Niveles de payload, de más a menos rico. Todos son objetos planos (sin JSON.stringify).
    const levels: Array<() => Record<string, unknown>> = [];
    const full = (mime: boolean) => () => ({
      ...(system.trim() ? { systemInstruction: { parts: [{ text: system }] } } : {}),
      contents: [{ role: "user", parts: [{ text: userText }, ...imgParts] }],
      generationConfig: { temperature, maxOutputTokens: 8192, ...(mime ? { responseMimeType: "application/json" } : {}) },
    });
    levels.push(full(wantsJson));
    if (wantsJson) levels.push(full(false)); // 400 → sin responseMimeType
    // Payload mínimo universal: sin systemInstruction ni generationConfig; el system va dentro del prompt.
    levels.push(() => ({ contents: [{ role: "user", parts: [{ text: system.trim() ? `${system}\n\n${userText}` : userText }, ...imgParts] }] }));
    const label = ["completo", wantsJson ? "sin responseMimeType" : "", "mínimo universal"].filter(Boolean);

    const post = async (model: string, soft: number[]) => {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
      let lvl = Math.min(GEMINI_LEVEL.get(`${model}|${wantsJson}`) ?? 0, levels.length - 1);
      for (;;) {
        try {
          const data = await http(url, { method: "POST", soft, headers: { "Content-Type": "application/json", "x-goog-api-key": key }, data: levels[lvl]() }, REQUEST_TIMEOUT_MS, cfg.signal);
          const parts = data?.candidates?.[0]?.content?.parts;
          if (!parts) throw new ProviderError("Gemini no devolvió contenido", 502, JSON.stringify(data));
          GEMINI_LEVEL.set(`${model}|${wantsJson}`, lvl); // recuerda el nivel que este modelo acepta
          return parts.filter((p: any) => !p.thought).map((p: any) => p.text ?? "").join("");
        } catch (e) {
          // Auto-reparación: HTTP 400 → reintento inmediato con un payload más simple (nunca por clave inválida).
          const badKey = e instanceof ProviderError && /api key|API_KEY/i.test(e.message);
          if (e instanceof ProviderError && e.status === 400 && !badKey && lvl < levels.length - 1) {
            lvl++;
            cfg.onPhase?.(`HTTP 400 · reintentando con payload ${label[lvl]}…`);
            diag.line(`Modo: Clave propia | Modelo: ${model} | HTTP 400 → payload ${label[lvl]}`);
            continue;
          }
          throw e;
        }
      }
    };
    const attempt = async (model: string, i: number, note = "") => {
      diag.line(`Modo: Clave propia | Modelo: ${model}${note ? ` | ${note}` : ""}`);
      // 503/429 nunca muestran la tarjeta roja; un 404 tampoco en los modelos de respaldo (pueden no existir en tu clave).
      return post(model, i > 0 ? [503, 429, 404] : [503, 429]);
    };
    diag.error(null);
    const chain = geminiChain(cfg.model);
    const log: string[] = [];
    let last: ProviderError | null = null;
    let note = "";
    for (let i = 0; i < chain.length; i++) {
      const model = chain[i];
      try {
        const out = await attempt(model, i, note);
        diag.error(null);
        if (i > 0) cfg.onNotice?.({ model, primary: cfg.model });
        return out;
      } catch (e) {
        if (!(e instanceof ProviderError)) throw e;
        // Rotación inmediata (sin espera) solo ante 503/429; un 404 en un modelo de respaldo (puede no existir en tu clave) también se salta.
        const rotate = e.status === 503 || e.status === 429 || (e.status === 404 && i > 0);
        if (!rotate) { if (i > 0) log.push(`${model}: ${e.message}`); throw e; }
        last = e;
        log.push(`${model}: ${e.message}`);
        const next = chain[i + 1];
        if (next) {
          const why = e.status === 404 ? "no disponible (404)" : `ocupado (${e.status})`;
          note = `Modelo ${why}, probando con ${next}…`;
          cfg.onPhase?.(note);
        }
      }
    }
    // Fallaron todos los modelos de la cadena: ahora sí, tarjeta roja con el detalle.
    const title = `Todos los modelos de Gemini fallaron (${chain.length}): ${last?.message ?? ""}`;
    diag.error({ title, detail: log.join("\n") + (last?.body ? `\n\nÚltima respuesta:\n${prettyBody(last.body)}` : "") });
    throw new ProviderError(title, last?.status ?? 503, last?.body);
  }
  if (cfg.provider === "openai") {
    diag.error(null); diag.line(`Modo: Clave propia | Modelo: ${cfg.model}`);
    const data = await http("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${cfg.apiKey}` },
      data: ({
        model: cfg.model,
        temperature,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: system },
          { role: "user", content: images.length ? [{ type: "text", text: user }, ...images.map((i) => ({ type: "image_url", image_url: { url: `data:${i.mime};base64,${i.data}` } }))] : user },
        ],
      }),
    }, REQUEST_TIMEOUT_MS, cfg.signal);
    return data?.choices?.[0]?.message?.content ?? "";
  }
  diag.error(null); diag.line(`Modo: Clave propia | Modelo: ${cfg.model}`);
  const data = await http("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-api-key": cfg.apiKey, "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" },
    data: ({
      model: cfg.model,
      max_tokens: 4096,
      temperature,
      system,
      messages: [{ role: "user", content: images.length ? [...images.map((i) => ({ type: "image", source: { type: "base64", media_type: i.mime, data: i.data } })), { type: "text", text: user }] : user }],
    }),
  }, REQUEST_TIMEOUT_MS, cfg.signal);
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
    const data = await http(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cfg.model)}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      data: ({ contents: [{ role: "user", parts: [{ text: "Transcribe literalmente este audio en su idioma original. Devuelve solo la transcripción, sin comentarios." }, { inlineData: { mimeType: audio.mime.split(";")[0], data: audio.data } }] }] }),
    }, REQUEST_TIMEOUT_MS, cfg.signal);
    return (data?.candidates?.[0]?.content?.parts ?? []).map((p: any) => p.text ?? "").join("").trim();
  }
  const bin = Uint8Array.from(atob(audio.data), (c) => c.charCodeAt(0));
  const ext = audio.mime.includes("mp4") ? "m4a" : audio.mime.includes("ogg") ? "ogg" : "webm";
  const form = new FormData();
  form.append("file", new Blob([bin], { type: audio.mime.split(";")[0] }), `idea.${ext}`);
  form.append("model", "whisper-1");
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch("https://api.openai.com/v1/audio/transcriptions", { method: "POST", headers: { Authorization: `Bearer ${cfg.apiKey}` }, body: form, signal: ctrl.signal });
    const text = await res.text();
    if (res.status !== 200) throw new ProviderError(`HTTP ${res.status} · ${apiErrorMessage(text)}`, res.status);
    return String(JSON.parse(text).text ?? "").trim();
  } catch (e: any) {
    if (e instanceof ProviderError) throw e;
    throw new ProviderError(e?.name === "AbortError" ? `Tiempo de espera agotado: el proveedor no respondió en ${REQUEST_TIMEOUT_MS / 1000} s` : `Fallo de red: ${e?.message ?? e}`, e?.name === "AbortError" ? "timeout" : "network");
  } finally { clearTimeout(timer); }
}
