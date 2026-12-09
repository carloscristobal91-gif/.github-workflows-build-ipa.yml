import { HOOK_FORMULAS, pickFormulas } from "@/data/hookFormulas";
import type { AgentContext, PipelineResult, PipelineStep, SkillId } from "../types";
import { parseOutlierText } from "../outliers";
import { reelToText } from "../reel";
import { runDemo, heuristicHookScore } from "./demo";
import { containsForbidden, localHumanize, stripForbidden } from "./humanize";
import { buildPrompt } from "./prompts";
import { AIConfig, callLLM, extractJSON, transcribeAudio } from "./providers";

/**
 * Razonamiento activo solo en auditorías y análisis viral; el resto de skills
 * (redacción directa, extracción, plan, transcripción) van con thinkingBudget 0 para responder más rápido.
 */
export const THINKING_SKILLS = new Set<SkillId>(["profile_audit", "monthly_audit", "outlier_analyze", "outlier_adapt"]);

/** Ejecuta una skill: LLM real si hay clave, generador demo si no. */
export async function runSkill(cfg: AIConfig, skill: SkillId, input: Record<string, any>, ctx: AgentContext): Promise<any> {
  if (skill === "transcribe") return { transcript: await transcribeAudio(cfg, { mime: input.mime, data: input.data }) };
  if ((skill === "outlier_vision" || skill === "profile_vision") && cfg.demo) {
    throw new Error("Analizar capturas requiere un motor IA real (Gemini, OpenAI o Anthropic). Configúralo en Ajustes de Motor IA.");
  }
  if (cfg.demo) {
    if (skill === "outlier_parse") return { accounts: parseOutlierText(String(input.text ?? "")) };
    return runDemo(skill, input, ctx);
  }
  const p = buildPrompt(skill, input, ctx);
  const raw = await callLLM(cfg, { system: p.system, user: p.user, temperature: p.temperature, thinking: THINKING_SKILLS.has(skill), images: Array.isArray(input.images) ? input.images : undefined });
  return extractJSON(raw);
}

/** Normaliza la nota del hook: siempre entero 1-10. */
export function normScore(n: unknown, fallbackHook = ""): number {
  const v = Number(n);
  if (Number.isFinite(v) && v >= 1) return Math.min(10, Math.round(v));
  return heuristicHookScore(fallbackHook);
}

/** Reconstruye el guion con un texto humanizado (una línea por tramo). */
export function scriptFromHumanized(text: string): string[] {
  return text.split("\n").map((l) => l.replace(/^\[[^\]]+\]\s*/, "").replace(/^(HOOK|CTA):\s*/, "")).filter(Boolean);
}

export interface PipelineHooks { onStep: (s: PipelineStep) => void }

const STEPS: Pick<PipelineStep, "id" | "label">[] = [
  { id: "idea", label: "Idea / outlier recibido" },
  { id: "reel", label: "Guion de Reel + autoevaluación del hook" },
  { id: "rewrite", label: "Reescritura automática del hook (si < 8)" },
  { id: "human", label: "Humanizador ig-human" },
  { id: "caption", label: "Caption SEO" },
  { id: "pack", label: "Paquete listo para guardar" },
];

/** Flujo completo 1-click: idea → reel → hook ≥ 8 → humanizar → caption. */
export async function runPipeline(cfg: AIConfig, input: Record<string, any>, ctx: AgentContext, hooks: PipelineHooks): Promise<PipelineResult> {
  const steps: Record<string, PipelineStep> = Object.fromEntries(STEPS.map((s) => [s.id, { ...s, status: "pending" as const }]));
  const set = (id: string, status: PipelineStep["status"], detail?: string) => {
    if (cfg.signal?.aborted) return;
    steps[id] = { ...steps[id], status, detail };
    hooks.onStep(steps[id]);
  };
  STEPS.forEach((s) => hooks.onStep(steps[s.id]));
  const forbidden = ctx.brand?.forbidden_words ?? [];

  const idea = String(input.idea ?? "").trim();
  if (!idea) throw new Error("Escribe una idea o elige un outlier para lanzar el flujo.");
  const alive = () => { if (cfg.signal?.aborted) throw new Error("Generación cancelada"); };
  set("idea", "done", input.outlier ? `Outlier: ${String(input.outlier).slice(0, 80)}` : idea.slice(0, 80));

  // 2) Guion de reel
  set("reel", "running");
  let reel = await runSkill(cfg, "reel", { idea, outlier: input.outlier }, ctx);
  let score = normScore(reel.hook_score, reel.hook?.text);
  const attempts: PipelineResult["hook_attempts"] = [{ hook: reel.hook?.text ?? "", score, formula_id: reel.hook?.formula_id ?? undefined }];
  set("reel", "done", `Hook ${score}/10`);

  // 3) Reescritura de hook mientras < 8 (máx. 3 intentos con fórmulas distintas)
  if (score >= 8) {
    set("rewrite", "skipped", "El hook ya supera 8/10");
  } else {
    set("rewrite", "running");
    const tried: number[] = [];
    if (reel.hook?.formula_id) tried.push(Number(reel.hook.formula_id));
    for (let i = 0; i < 3 && score < 8; i++) {
      const candidates = pickFormulas(3, tried, i + tried.length).map((f) => f.id);
      const best = await runSkill(cfg, "hook_rewrite", { idea, reel, hook: reel.hook?.text, score, tried, formula_ids: candidates }, ctx);
      const s2 = normScore(best.hook_score, best.hook?.text);
      const fid = Number(best.hook?.formula_id) || candidates[0];
      tried.push(fid);
      attempts.push({ hook: best.hook?.text ?? "", score: s2, formula_id: fid });
      if (s2 > score) { reel = best; score = s2; }
      set("rewrite", "running", `Intento ${i + 1}: fórmula #${fid} → ${s2}/10`);
    }
    set("rewrite", "done", `Hook final ${score}/10 tras ${attempts.length - 1} reescritura(s)`);
  }

  // 4-5) Humanizador y Caption SEO en paralelo: el caption no necesita esperar al guion humanizado.
  alive();
  set("human", "running");
  set("caption", "running");
  const reelText = reelToText(reel);
  const captionPromise = runSkill(cfg, "caption", { topic: idea, script: reelText }, ctx);
  captionPromise.catch(() => {}); // evita «unhandled rejection» si falla antes de await
  let hum = await runSkill(cfg, "human", { text: reelText, must_avoid: forbidden }, ctx);
  let humanized = String(hum.text ?? reelText);
  let changes: string[] = Array.isArray(hum.changes) ? hum.changes : [];
  if (containsForbidden(humanized, forbidden).length) {
    hum = await runSkill(cfg, "human", { text: humanized, must_avoid: forbidden }, ctx);
    humanized = String(hum.text ?? humanized);
    changes = changes.concat(hum.changes ?? []);
  }
  // Red de seguridad en código: aplica limpieza determinista y palabras prohibidas.
  const safe = localHumanize(humanized, forbidden);
  humanized = safe.text;
  changes = Array.from(new Set(changes.concat(safe.changes)));
  if (containsForbidden(humanized, forbidden).length) humanized = stripForbidden(humanized, forbidden);
  set("human", "done", `${changes.length} ajuste(s)`);

  const caption = await captionPromise;
  for (const k of ["hook", "body", "cta", "full"] as const) if (typeof caption[k] === "string") caption[k] = stripForbidden(caption[k], forbidden);
  set("caption", "done", "Caption SEO generado");

  set("pack", "done", "Listo para guardar y programar");
  return {
    idea,
    reel,
    hook_attempts: attempts,
    humanized,
    human_changes: changes,
    caption,
    title: reel.title || idea.slice(0, 60),
    hook_score: score,
  };
}

export { HOOK_FORMULAS };
