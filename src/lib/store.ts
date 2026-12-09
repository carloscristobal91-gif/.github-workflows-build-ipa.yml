"use client";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import type { AgentContext, AgentRequest, BrandProfile, PipelineEvent, TableName } from "./types";
import { uid } from "./utils";
import { runPipeline, runSkill } from "./ai/agent";
import { AIConfig, DEFAULT_MODELS, ModelNotice } from "./ai/providers";
import { kvGet, kvSet } from "./kv";
import { effectiveBase, EngineSettings } from "./settings";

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
  // Persistencia en @capacitor/preferences (con espejo en localStorage) vía kv.ts
  const key = (t: string) => `igas:${t}`;
  const read = async (t: string): Promise<any[]> => { try { return JSON.parse((await kvGet(key(t))) || "[]"); } catch { return []; } };
  const write = (t: string, rows: any[]) => kvSet(key(t), JSON.stringify(rows));
  return {
    async list(table, opts = {}) {
      let rows = await read(table);
      for (const [k, v] of Object.entries(opts.eq ?? {})) rows = rows.filter((r) => r[k] === v);
      if (opts.order) rows = rows.slice().sort((a, b) => (a[opts.order!] > b[opts.order!] ? 1 : a[opts.order!] < b[opts.order!] ? -1 : 0) * (opts.asc ? 1 : -1));
      return (opts.limit ? rows.slice(0, opts.limit) : rows) as any;
    },
    async insert(table, row) {
      const rows = await read(table);
      const full: Record<string, any> = { id: uid(), user_id: "local", created_at: new Date().toISOString(), ...row };
      if (table === "weekly_plans" && rows.some((r) => r.week_start_date === full.week_start_date && r.day_of_week === full.day_of_week)) throw new Error("Ese día ya tiene una entrada");
      rows.push(full);
      await write(table, rows);
      return full as any;
    },
    async update(table, id, patch) {
      const rows = await read(table);
      const i = rows.findIndex((r) => r.id === id);
      if (i < 0) throw new Error("Registro no encontrado");
      rows[i] = { ...rows[i], ...patch };
      await write(table, rows);
      return rows[i];
    },
    async remove(table, id) {
      await write(table, (await read(table)).filter((r) => r.id !== id));
      if (table === "content_library") await write("weekly_plans", (await read("weekly_plans")).map((p) => (p.content_id === id ? { ...p, content_id: null } : p)));
    },
    async getBrand() { return (await read("brand_profiles"))[0] ?? null; },
    async saveBrand(b) {
      const row = { ...b, id: b.id ?? uid(), user_id: "local", updated_at: new Date().toISOString() };
      await write("brand_profiles", [row]);
      return row;
    },
  };
}

export function createStore(userId: string | null): Store {
  return supabase && userId ? supabaseStore(userId) : localStore();
}

/* ───────────── Cliente del agente ───────────── */
/** Config de IA para los modos que ejecutan el agente en el propio dispositivo (directo / demo). */
export function localAIConfig(st: EngineSettings): AIConfig {
  if (st.mode === "direct" && st.apiKey.trim()) {
    return { provider: st.provider, apiKey: st.apiKey.trim(), model: st.model.trim() || DEFAULT_MODELS[st.provider], demo: false };
  }
  return { provider: st.provider, apiKey: null, model: "", demo: true };
}

export class AgentClient {
  /** Aviso discreto cuando respondió el modelo secundario. */
  notify: ((n: ModelNotice) => void) | null = null;

  constructor(
    private getToken: () => Promise<string | null>,
    private getContext: () => Promise<AgentContext>,
    private getSettings: () => EngineSettings
  ) {}

  private async headers() {
    const h: Record<string, string> = { "Content-Type": "application/json" };
    const t = await this.getToken();
    if (t) h.Authorization = `Bearer ${t}`;
    return h;
  }

  /** ¿El agente se ejecuta en el dispositivo (BYOK / demo) en lugar de en un servidor? */
  private get onDevice() {
    const st = this.getSettings();
    return st.mode !== "server";
  }

  private deviceConfig(): AIConfig {
    return { ...localAIConfig(this.getSettings()), onNotice: (n) => this.notify?.(n) };
  }

  private url() {
    return `${effectiveBase(this.getSettings())}/api/agent`;
  }

  private checkServer() {
    const st = this.getSettings();
    if (st.mode === "server" && process.env.NEXT_PUBLIC_STATIC === "1" && !effectiveBase(st)) {
      throw new Error("Modo servidor sin URL. Indica la URL de tu backend en Ajustes de Motor IA.");
    }
  }

  async run<T = any>(skill: AgentRequest["skill"], input: Record<string, any>): Promise<T> {
    if (this.onDevice) return (await runSkill(this.deviceConfig(), skill as any, input, await this.getContext())) as T;
    this.checkServer();
    const body: AgentRequest = { skill, input };
    if (isLocalMode) body.context = await this.getContext();
    const res = await fetch(this.url(), { method: "POST", headers: await this.headers(), body: JSON.stringify(body) });
    const json = await res.json().catch(() => ({ ok: false, error: "Respuesta inválida del servidor" }));
    if (!res.ok || !json.ok) throw new Error(json.error || `Error ${res.status}`);
    if (json.notice) this.notify?.(json.notice);
    return json.data as T;
  }

  /** Flujo completo con eventos de progreso (streaming NDJSON en modo servidor). */
  async pipeline(input: Record<string, any>, onEvent: (e: PipelineEvent) => void): Promise<void> {
    if (this.onDevice) {
      const cfg = this.deviceConfig();
      const result = await runPipeline(cfg, input, await this.getContext(), { onStep: (step) => onEvent({ type: "step", step }) });
      onEvent({ type: "done", result, demo: cfg.demo, provider: cfg.demo ? "demo" : cfg.provider });
      return;
    }
    this.checkServer();
    const body: AgentRequest = { skill: "pipeline", input };
    if (isLocalMode) body.context = await this.getContext();
    const res = await fetch(this.url(), { method: "POST", headers: await this.headers(), body: JSON.stringify(body) });
    if (!res.ok) {
      const j = await res.json().catch(() => ({}));
      throw new Error(j.error || `Error ${res.status}`);
    }
    const emit = (line: string) => {
      const l = line.trim();
      if (!l) return;
      const ev = JSON.parse(l);
      if (ev.type === "notice") this.notify?.(ev); else onEvent(ev);
    };
    // CapacitorHttp (nativo) no expone streaming: se procesa el cuerpo completo al terminar.
    if (!res.body) { (await res.text()).split("\n").forEach(emit); return; }
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = "";
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let nl: number;
      while ((nl = buf.indexOf("\n")) >= 0) { emit(buf.slice(0, nl)); buf = buf.slice(nl + 1); }
    }
    emit(buf);
  }
}
