export type Provider = "gemini" | "openai" | "anthropic";

export interface AIConfig {
  provider: Provider;
  apiKey: string | null;
  model: string;
  demo: boolean;
}

const DEFAULT_MODELS: Record<Provider, string> = {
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

export interface LLMCall { system: string; user: string; temperature?: number }

async function http(url: string, init: RequestInit): Promise<any> {
  const res = await fetch(url, init);
  const text = await res.text();
  if (!res.ok) throw new Error(`Proveedor IA (${res.status}): ${text.slice(0, 300)}`);
  try { return JSON.parse(text); } catch { throw new Error("Respuesta no JSON del proveedor IA"); }
}

/** Llama al LLM configurado y devuelve el texto bruto de la respuesta. */
export async function callLLM(cfg: AIConfig, { system, user, temperature = 0.8 }: LLMCall): Promise<string> {
  if (!cfg.apiKey) throw new Error("AI_API_KEY no configurada");
  if (cfg.provider === "gemini") {
    const data = await http(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cfg.model)}:generateContent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": cfg.apiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: "user", parts: [{ text: user }] }],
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
        messages: [{ role: "system", content: system }, { role: "user", content: user }],
      }),
    });
    return data?.choices?.[0]?.message?.content ?? "";
  }
  const data = await http("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-api-key": cfg.apiKey, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({
      model: cfg.model,
      max_tokens: 4096,
      temperature,
      system,
      messages: [{ role: "user", content: user }],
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
