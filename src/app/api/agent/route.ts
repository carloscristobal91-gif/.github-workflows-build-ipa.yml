import { NextRequest } from "next/server";
import { runPipeline, runSkill } from "@/lib/ai/agent";
import { AuthError, loadContext, supabaseServerConfigured } from "@/lib/ai/context";
import { getAIConfig } from "@/lib/ai/providers";
import type { AgentContext, AgentRequest, PipelineEvent, SkillId } from "@/lib/types";

export const runtime = "nodejs";

// La APK (origen https://localhost) llama a este backend desplegado: CORS abierto.
// Seguro porque la autenticación va en cabecera Bearer, no en cookies.
const CORS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Access-Control-Max-Age": "86400",
};
export async function OPTIONS() { return new Response(null, { status: 204, headers: CORS }); }
export const maxDuration = 120;

const SKILLS: SkillId[] = ["reel", "hook_rewrite", "carousel", "story", "caption", "human", "comment", "reply", "dm", "profile_audit", "monthly_audit", "outlier_parse", "outlier_analyze", "outlier_adapt", "plan", "outlier_vision", "profile_vision", "transcribe"];

/** Estado del agente (para mostrar badge "Demo" / proveedor en la UI). Nunca expone la clave. */
export async function GET() {
  const cfg = getAIConfig();
  return Response.json({ provider: cfg.provider, model: cfg.demo ? null : cfg.model, demo: cfg.demo, supabase: supabaseServerConfigured() }, { headers: CORS });
}

function clampContext(c: any): AgentContext {
  const brand = c?.brand && typeof c.brand === "object" ? c.brand : null;
  const recent = Array.isArray(c?.recent) ? c.recent.slice(0, 3) : [];
  return { brand, recent };
}

export async function POST(req: NextRequest) {
  let body: AgentRequest;
  try { body = await req.json(); } catch { return Response.json({ ok: false, error: "JSON inválido" }, { status: 400, headers: CORS }); }
  const { skill, input = {} } = body;
  if (skill !== "pipeline" && !SKILLS.includes(skill as SkillId)) return Response.json({ ok: false, error: `Skill desconocida: ${skill}` }, { status: 400, headers: CORS });

  const cfg = getAIConfig();
  cfg.signal = req.signal; // si el cliente cancela, se corta la llamada al proveedor
  let notice: { model: string; primary: string } | undefined;
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") || "";

  // Inyección de contexto: BD si hay Supabase + sesión; en modo local, el cliente lo aporta.
  let ctx: AgentContext;
  try {
    if (supabaseServerConfigured()) {
      if (!token) return Response.json({ ok: false, error: "No autenticado" }, { status: 401, headers: CORS });
      ctx = (await loadContext(token, skill)).ctx;
    } else {
      ctx = clampContext(body.context);
    }
  } catch (e: any) {
    const status = e instanceof AuthError ? 401 : 500;
    return Response.json({ ok: false, error: e.message || "Error cargando contexto" }, { status, headers: CORS });
  }

  if (skill === "pipeline") {
    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        const send = (e: PipelineEvent) => controller.enqueue(encoder.encode(JSON.stringify(e) + "\n"));
        cfg.onNotice = (n) => send({ type: "notice", ...n });
        try {
          const result = await runPipeline(cfg, input, ctx, { onStep: (step) => send({ type: "step", step }) });
          send({ type: "done", result, demo: cfg.demo, provider: cfg.provider });
        } catch (e: any) {
          send({ type: "error", error: e.message || "Error en el flujo" });
        } finally {
          controller.close();
        }
      },
    });
    return new Response(stream, { headers: { ...CORS, "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" } });
  }

  try {
    cfg.onNotice = (n) => { notice = n; };
    const data = await runSkill(cfg, skill as SkillId, input, ctx);
    return Response.json({ ok: true, skill, demo: cfg.demo, provider: cfg.provider, data, notice }, { headers: CORS });
  } catch (e: any) {
    return Response.json({ ok: false, skill, demo: cfg.demo, provider: cfg.provider, error: e.message || "Error del agente" }, { status: 502, headers: CORS });
  }
}
