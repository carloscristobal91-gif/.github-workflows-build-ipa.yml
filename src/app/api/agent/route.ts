import { NextRequest } from "next/server";
import { runPipeline, runSkill } from "@/lib/ai/agent";
import { AuthError, loadContext, supabaseServerConfigured } from "@/lib/ai/context";
import { getAIConfig } from "@/lib/ai/providers";
import type { AgentContext, AgentRequest, PipelineEvent, SkillId } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 120;

const SKILLS: SkillId[] = ["reel", "hook_rewrite", "carousel", "story", "caption", "human", "comment", "reply", "dm", "profile_audit", "monthly_audit", "outlier_parse", "outlier_analyze", "outlier_adapt", "plan"];

/** Estado del agente (para mostrar badge "Demo" / proveedor en la UI). Nunca expone la clave. */
export async function GET() {
  const cfg = getAIConfig();
  return Response.json({ provider: cfg.provider, model: cfg.demo ? null : cfg.model, demo: cfg.demo, supabase: supabaseServerConfigured() });
}

function clampContext(c: any): AgentContext {
  const brand = c?.brand && typeof c.brand === "object" ? c.brand : null;
  const recent = Array.isArray(c?.recent) ? c.recent.slice(0, 3) : [];
  return { brand, recent };
}

export async function POST(req: NextRequest) {
  let body: AgentRequest;
  try { body = await req.json(); } catch { return Response.json({ ok: false, error: "JSON inválido" }, { status: 400 }); }
  const { skill, input = {} } = body;
  if (skill !== "pipeline" && !SKILLS.includes(skill as SkillId)) return Response.json({ ok: false, error: `Skill desconocida: ${skill}` }, { status: 400 });

  const cfg = getAIConfig();
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") || "";

  // Inyección de contexto: BD si hay Supabase + sesión; en modo local, el cliente lo aporta.
  let ctx: AgentContext;
  try {
    if (supabaseServerConfigured()) {
      if (!token) return Response.json({ ok: false, error: "No autenticado" }, { status: 401 });
      ctx = (await loadContext(token, skill)).ctx;
    } else {
      ctx = clampContext(body.context);
    }
  } catch (e: any) {
    const status = e instanceof AuthError ? 401 : 500;
    return Response.json({ ok: false, error: e.message || "Error cargando contexto" }, { status });
  }

  if (skill === "pipeline") {
    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        const send = (e: PipelineEvent) => controller.enqueue(encoder.encode(JSON.stringify(e) + "\n"));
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
    return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" } });
  }

  try {
    const data = await runSkill(cfg, skill as SkillId, input, ctx);
    return Response.json({ ok: true, skill, demo: cfg.demo, provider: cfg.provider, data });
  } catch (e: any) {
    return Response.json({ ok: false, skill, demo: cfg.demo, provider: cfg.provider, error: e.message || "Error del agente" }, { status: 502 });
  }
}
