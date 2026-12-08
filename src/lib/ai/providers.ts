export type Provider = "gemini" | "openai" | "anthropic";

export interface AIConfig {
  provider: Provider;
  apiKey: string | null;
  model: string;
  demo: boolean;
}

export const DEFAULT_MODELS: Record<Provider, string> = {
  gemini: "gemini-2.5-flash",
  openai: "gpt-4o-mini",
  anthropic: "claude-sonnet-5-5",
};

export function getAIConfig(): AIConfig {
  const raw = (process.env.AI_PROVIDER || "gemini").toLowerCase();
  const provider: Provider = raw === "openai" || raw === "anthropic" ? raw : "gemini";
  const apiKey = process.env.AI_API_KEY?.trim() || null;
  return { provider, apiKey, model: process.env.AI_MODEL?.trim() || DEFAULT_MODELS[provider], demo: !apiKey };
}

export interface LLMImage { mime: string; data: string } // base64 sin prefijo
export interface LLMCall { system: string; user: string; temperature?: number; images?: LLMImage[] }

async function http(url: string, init: RequestInit): Promise<any> {
  const res = await fetch(url, init);
  const text = await res.text();
  if (!res.ok) throw new Error(`Proveedor IA (${res.status}): ${text.slice(0, 300)}`);
  try { return JSON.parse(text); } catch { throw new Error("Respuesta no JSON del proveedor IA"); }
}

/** Llama al LLM configurado y devuelve el texto bruto de la respuesta. */
export async function callLLM(cfg: AIConfig, { system, user, temperature = 0.8, images = [] }: LLMCall): Promise<string> {
  if (!cfg.apiKey) throw new Error("AI_API_KEY no configurada");
  if (cfg.provider === "gemini") {
    const data = await http(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cfg.model)}:generateContent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": cfg.apiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: "user", parts: [{ text: user }, ...images.map((i) => ({ inlineData: { mimeType: i.mime, data: i.data } }))] }],
          generationConfig: { temperature, responseMimeType: "application/json" },
        }),
      }
    );
    const parts = data?.candidates?.[0]?.content?.parts;
    if (!parts) throw new Error("Gemini no devolvió contenido");
    return parts.map((p: any) => p.text ?? "").join("");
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
    });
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
  });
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
    const data = await http(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cfg.model)}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": cfg.apiKey },
      body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: "Transcribe literalmente este audio en su idioma original. Devuelve solo la transcripción, sin comentarios." }, { inlineData: { mimeType: audio.mime.split(";")[0], data: audio.data } }] }] }),
    });
    return (data?.candidates?.[0]?.content?.parts ?? []).map((p: any) => p.text ?? "").join("").trim();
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
