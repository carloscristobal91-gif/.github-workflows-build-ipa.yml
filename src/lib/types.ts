export type SkillType = "reel" | "carousel" | "story" | "caption" | "dm" | "comment";
export type ContentStatus = "idea" | "draft" | "scheduled" | "published";

export interface BrandProfile {
  id?: string;
  user_id?: string;
  niche: string;
  target_audience: string;
  main_offer: string;
  tone_of_voice: string;
  forbidden_words: string[];
  content_pillars: string[];
  updated_at?: string;
}

export interface ContentItem {
  id: string;
  user_id: string;
  skill_type: SkillType;
  title: string;
  raw_output: Record<string, any>;
  humanized_output: string | null;
  hook_score: number | null;
  status: ContentStatus;
  created_at: string;
}

export interface EngagementItem { t: string; done: boolean }
export interface EngagementChecklist { pre: EngagementItem[]; post: EngagementItem[] }

export interface WeeklyPlan {
  id: string;
  user_id: string;
  week_start_date: string; // YYYY-MM-DD (lunes)
  day_of_week: number; // 0 = lunes
  format: string | null;
  topic: string | null;
  best_time: string | null;
  engagement_checklist: EngagementChecklist | Record<string, never>;
  content_id: string | null;
}

export interface ViralOutlier {
  id: string;
  user_id: string;
  competitor_handle: string;
  reel_topic: string;
  views: number;
  account_median_views: number;
  outlier_ratio: number;
  detected_hook_formula: string | null;
  adapted_idea: string | null;
  created_at: string;
}

export interface AccountAudit {
  id: string;
  user_id: string;
  audit_type: "profile" | "monthly_metrics";
  score: number | null;
  input_data: Record<string, any>;
  ai_diagnosis: Record<string, any>;
  created_at: string;
}

export type TableName = "brand_profiles" | "content_library" | "weekly_plans" | "viral_outliers" | "account_audits";

/** Contexto que se inyecta al LLM antes de cada llamada. */
export interface AgentContext {
  brand: BrandProfile | null;
  recent: { kind: string; title: string; summary: string; created_at: string }[];
}

export type SkillId =
  | "reel"
  | "hook_rewrite"
  | "carousel"
  | "story"
  | "caption"
  | "human"
  | "comment"
  | "reply"
  | "dm"
  | "profile_audit"
  | "monthly_audit"
  | "outlier_parse"
  | "outlier_analyze"
  | "outlier_adapt"
  | "plan"
  | "outlier_vision"
  | "profile_vision"
  | "transcribe";

export interface AgentRequest {
  skill: SkillId | "pipeline";
  input: Record<string, any>;
  /** Solo en modo local (sin Supabase): el cliente aporta el contexto. */
  context?: AgentContext;
}

export interface AgentResponse<T = any> {
  ok: boolean;
  skill: string;
  demo: boolean;
  provider: string;
  data?: T;
  error?: string;
  notice?: { model: string; primary: string };
}

export interface PipelineStep { id: string; label: string; status: "pending" | "running" | "done" | "skipped"; detail?: string }

export type PipelineEvent =
  | { type: "step"; step: PipelineStep }
  | { type: "done"; result: PipelineResult; demo: boolean; provider: string }
  | { type: "notice"; model: string; primary: string }
  | { type: "error"; error: string };

export interface PipelineResult {
  idea: string;
  reel: Record<string, any>;
  hook_attempts: { hook: string; score: number; formula_id?: number }[];
  humanized: string;
  human_changes: string[];
  caption: Record<string, any>;
  title: string;
  hook_score: number;
}
