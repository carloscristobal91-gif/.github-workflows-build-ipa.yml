import { createClient, SupabaseClient } from "@supabase/supabase-js";
import type { AgentContext, BrandProfile } from "../types";

export function supabaseServerConfigured(): boolean {
  return !!(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
}

/** Cliente con el JWT del usuario: las políticas RLS se aplican igual que en el cliente. */
export function userClient(token: string): SupabaseClient {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

const AUDIT_SKILLS = new Set(["profile_audit", "monthly_audit"]);
/** Skills que no usan «últimos trabajos»: se ahorra esa consulta. */
const NO_RECENT = new Set(["human", "comment", "reply", "dm", "outlier_parse", "outlier_vision", "profile_vision", "outlier_analyze", "outlier_adapt", "transcribe"]);

function summarize(raw: any, kind: string): string {
  if (!raw) return "";
  if (kind === "reel") return `Hook: ${raw.hook?.text ?? ""}`.slice(0, 160);
  if (kind === "carousel") return `Portada: ${raw.slides?.[0]?.headline ?? ""}`.slice(0, 160);
  if (kind === "caption") return `Gancho: ${raw.hook ?? ""}`.slice(0, 160);
  if (kind === "story") return `Objetivo: ${raw.goal ?? ""}`.slice(0, 160);
  return JSON.stringify(raw).slice(0, 140);
}

/**
 * Recupera la memoria del agente desde la BD: perfil de marca + últimos 3 registros relevantes
 * (content_library para skills de contenido, account_audits para skills de auditoría).
 */
export async function loadContext(token: string, skill: string): Promise<{ ctx: AgentContext; userId: string }> {
  const sb = userClient(token);
  const { data: u, error: uerr } = await sb.auth.getUser(token);
  if (uerr || !u.user) throw new AuthError("Sesión no válida");
  const userId = u.user.id;

  // Marca y recientes se consultan en paralelo (los builders de supabase son lazy: se lanzan con Promise.all).
  const fetchRecent = async (): Promise<AgentContext["recent"]> => {
    if (NO_RECENT.has(skill)) return []; // sin consulta extra
    if (AUDIT_SKILLS.has(skill)) {
      const { data } = await sb
        .from("account_audits")
        .select("audit_type,score,ai_diagnosis,created_at")
        .eq("user_id", userId)
        .eq("audit_type", skill === "profile_audit" ? "profile" : "monthly_metrics")
        .order("created_at", { ascending: false })
        .limit(3);
      return (data ?? []).map((a: any) => ({ kind: a.audit_type, title: `Auditoría ${a.score ?? "?"}/100`, summary: String(a.ai_diagnosis?.summary ?? a.ai_diagnosis?.diagnosis ?? "").slice(0, 160), created_at: a.created_at }));
    }
    const typeFilter: Record<string, string> = { reel: "reel", hook_rewrite: "reel", carousel: "carousel", story: "story", caption: "caption", pipeline: "reel" };
    let q = sb.from("content_library").select("skill_type,title,raw_output,created_at").eq("user_id", userId).order("created_at", { ascending: false }).limit(3);
    if (typeFilter[skill]) q = q.eq("skill_type", typeFilter[skill]);
    const { data } = await q;
    return (data ?? []).map((c: any) => ({ kind: c.skill_type, title: c.title, summary: summarize(c.raw_output, c.skill_type), created_at: c.created_at }));
  };
  const [{ data: brand }, recent] = await Promise.all([
    sb.from("brand_profiles").select("*").eq("user_id", userId).maybeSingle(),
    fetchRecent(),
  ]);
  return { ctx: { brand: (brand as BrandProfile) ?? null, recent }, userId };
}

export class AuthError extends Error {}
