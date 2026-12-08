"use client";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import type { AgentContext, AgentRequest, BrandProfile, PipelineEvent, TableName } from "./types";
import { uid } from "./utils";
import { runPipeline, runSkill } from "./ai/agent";
import type { AIConfig } from "./ai/providers";

/** URL base del backend del agente (despliegue web/Vercel o Edge Function). Vacía = mismo origen. */
export const API_BASE = (process.env.NEXT_PUBLIC_API_BASE_URL ?? "").trim().replace(/\/+$/, "");
/** Build estático (APK): no hay servidor Node en el dispositivo. */
export const IS_STATIC = process.env.NEXT_PUBLIC_STATIC === "1";
/** Sin servidor disponible: el agente corre en el propio dispositivo en modo demo. */
export const USE_EMBEDDED_AGENT = IS_STATIC && !API_BASE;
export const agentUrl = `${API_BASE}/api/agent`;
const EMBEDDED_CFG: AIConfig = { provider: "gemini", apiKey: null, model: "", demo: true };

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY_ = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export const supabase: SupabaseClient | null = URL_ && KEY_ ? createClient(URL_, KEY_) : null;
/** Sin variables de Supabase la app funciona en modo local (localStorage) para poder probarla al instante. */
export const isLocalMode = !supabase;

export interface ListOpts { order?: string; asc?: boolean; limit?: number; eq?: Record<string, any> }

export interface Store {
  list<T>(table: TableName, opts?: ListOpts): Promise<T[]>;
  insert<T>(table: TableName, row: Record<string, any>): Promise<T>;
  update<T>(table: TableName, id: string, patch: Record<string, any>): Promise<T>;
  remove(table: TableName, id: string): Promise<void>;
  getBrand(): Promise<BrandProfile | null>;
  saveBrand(b: BrandProfile): Promise<BrandProfile>;
}

/* ───────────── Supabase ───────────── */
function supabaseStore(userId: string): Store {
  const sb = supabase!;
  const fail = (e: any): never => { throw new Error(e?.message ?? "Error de base de datos"); };
  return {
    async list(table, opts = {}) {
      let q = sb.from(table).select("*");
      for (const [k, v] of Object.entries(opts.eq ?? {})) q = q.eq(k, v);
      if (opts.order) q = q.order(opts.order, { ascending: !!opts.asc });
      if (opts.limit) q = q.limit(opts.limit);
      const { data, error } = await q;
      if (error) fail(error);
      return (data ?? []) as any;
    },
    async insert(table, row) {
      const { data, error } = await sb.from(table).insert({ ...row, user_id: userId }).select().single();
      if (error) fail(error);
      return data as any;
    },
    async update(table, id, patch) {
      const { data, error } = await sb.from(table).update(patch).eq("id", id).select().single();
      if (error) fail(error);
      return data as any;
    },
    async remove(table, id) {
      const { error } = await sb.from(table).delete().eq("id", id);
      if (error) fail(error);
    },
    async getBrand() {
      const { data, error } = await sb.from("brand_profiles").select("*").eq("user_id", userId).maybeSingle();
      if (error) fail(error);
      return (data as any) ?? null;
    },
    async saveBrand(b) {
      const row = { user_id: userId, niche: b.niche, target_audience: b.target_audience, main_offer: b.main_offer, tone_of_voice: b.tone_of_voice, forbidden_words: b.forbidden_words, content_pillars: b.content_pillars };
      const { data, error } = await sb.from("brand_profiles").upsert(row, { onConflict: "user_id" }).select().single();
      if (error) fail(error);
      return data as any;
    },
  };
}

/* ───────────── Local (localStorage) ───────────── */
function localStore(): Store {
  const key = (t: string) => `igas:${t}`;
  const read = (t: string): any[] => { try { return JSON.parse(localStorage.getItem(key(t)) || "[]"); } catch { return []; } };
  const write = (t: string, rows: any[]) => localStorage.setItem(key(t), JSON.stringify(rows));
  return {
    async list(table, opts = {}) {
      let rows = read(table);
      for (const [k, v] of Object.entries(opts.eq ?? {})) rows = rows.filter((r) => r[k] === v);
      if (opts.order) rows = rows.slice().sort((a, b) => (a[opts.order!] > b[opts.order!] ? 1 : a[opts.order!] < b[opts.order!] ? -1 : 0) * (opts.asc ? 1 : -1));
      return (opts.limit ? rows.slice(0, opts.limit) : rows) as any;
    },
    async insert(table, row) {
      const rows = read(table);
      const full: Record<string, any> = { id: uid(), user_id: "local", created_at: new Date().toISOString(), ...row };
      if (table === "weekly_plans" && rows.some((r) => r.week_start_date === full.week_start_date && r.day_of_week === full.day_of_week)) throw new Error("Ese día ya tiene una entrada");
      rows.push(full);
      write(table, rows);
      return full as any;
    },
    async update(table, id, patch) {
      const rows = read(table);
      const i = rows.findIndex((r) => r.id === id);
      if (i < 0) throw new Error("Registro no encontrado");
      rows[i] = { ...rows[i], ...patch };
      write(table, rows);
      return rows[i];
    },
    async remove(table, id) {
      write(table, read(table).filter((r) => r.id !== id));
      if (table === "content_library") write("weekly_plans", read("weekly_plans").map((p) => (p.content_id === id ? { ...p, content_id: null } : p)));
    },
    async getBrand() { return read("brand_profiles")[0] ?? null; },
    async saveBrand(b) {
      const row = { ...b, id: b.id ?? uid(), user_id: "local", updated_at: new Date().toISOString() };
      write("brand_profiles", [row]);
      return row;
    },
  };
}

export function createStore(userId: string | null): Store {
  return supabase && userId ? supabaseStore(userId) : localStore();
}

/* ───────────── Cliente del agente ───────────── */
export class AgentClient {
  constructor(private getToken: () => Promise<string | null>, private getContext: () => Promise<AgentContext>) {}

  private async headers() {
    const h: Record<string, string> = { "Content-Type": "application/json" };
    const t = await this.getToken();
    if (t) h.Authorization = `Bearer ${t}`;
    return h;
  }

  async run<T = any>(skill: AgentRequest["skill"], input: Record<string, any>): Promise<T> {
    if (USE_EMBEDDED_AGENT) return (await runSkill(EMBEDDED_CFG, skill as any, input, await this.getContext())) as T;
    const body: AgentRequest = { skill, input };
    if (isLocalMode) body.context = await this.getContext();
    const res = await fetch(agentUrl, { method: "POST", headers: await this.headers(), body: JSON.stringify(body) });
    const json = await res.json().catch(() => ({ ok: false, error: "Respuesta inválida del servidor" }));
    if (!res.ok || !json.ok) throw new Error(json.error || `Error ${res.status}`);
    return json.data as T;
  }

  /** Flujo completo con eventos en streaming (NDJSON). */
  async pipeline(input: Record<string, any>, onEvent: (e: PipelineEvent) => void): Promise<void> {
    if (USE_EMBEDDED_AGENT) {
      const result = await runPipeline(EMBEDDED_CFG, input, await this.getContext(), { onStep: (step) => onEvent({ type: "step", step }) });
      onEvent({ type: "done", result, demo: true, provider: "demo" });
      return;
    }
    const body: AgentRequest = { skill: "pipeline", input };
    if (isLocalMode) body.context = await this.getContext();
    const res = await fetch(agentUrl, { method: "POST", headers: await this.headers(), body: JSON.stringify(body) });
    if (!res.ok || !res.body) {
      const j = await res.json().catch(() => ({}));
      throw new Error(j.error || `Error ${res.status}`);
    }
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = "";
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let nl: number;
      while ((nl = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, nl).trim();
        buf = buf.slice(nl + 1);
        if (line) onEvent(JSON.parse(line));
      }
    }
  }
}
