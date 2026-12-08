"use client";
import { Session } from "@supabase/supabase-js";
import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { AgentClient, agentUrl, createStore, isLocalMode, Store, supabase, USE_EMBEDDED_AGENT } from "@/lib/store";
import type { AgentContext, BrandProfile, ContentItem, ContentStatus, SkillType } from "@/lib/types";
import { copyText } from "@/lib/utils";

export interface AgentInfo { provider: string; model: string | null; demo: boolean }
interface Toast { id: number; msg: string; kind: "ok" | "err" | "info" }

interface Ctx {
  session: Session | null;
  authReady: boolean;
  store: Store;
  agent: AgentClient;
  brand: BrandProfile | null;
  setBrand: (b: BrandProfile | null) => void;
  agentInfo: AgentInfo | null;
  toast: (msg: string, kind?: Toast["kind"]) => void;
  copy: (text: string, label?: string) => Promise<void>;
  saveContent: (p: { skill_type: SkillType; title: string; raw_output: Record<string, any>; humanized_output?: string | null; hook_score?: number | null; status?: ContentStatus }) => Promise<ContentItem | null>;
  dataVersion: number;
  bump: () => void;
  signOut: () => Promise<void>;
}

const C = createContext<Ctx | null>(null);
export const useApp = () => {
  const v = useContext(C);
  if (!v) throw new Error("useApp fuera de AppProvider");
  return v;
};

export function AppProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(isLocalMode);
  const [brand, setBrand] = useState<BrandProfile | null>(null);
  const [agentInfo, setAgentInfo] = useState<AgentInfo | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [dataVersion, setDataVersion] = useState(0);
  const toastId = useRef(0);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setAuthReady(true); });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (USE_EMBEDDED_AGENT) { setAgentInfo({ provider: "demo", model: null, demo: true }); return; }
    fetch(agentUrl).then((r) => r.json()).then(setAgentInfo).catch(() => setAgentInfo({ provider: "?", model: null, demo: true }));
  }, []);

  const userId = session?.user.id ?? null;
  const store = useMemo(() => createStore(userId), [userId]);

  useEffect(() => {
    if (!authReady || (!isLocalMode && !session)) { setBrand(null); return; }
    store.getBrand().then(setBrand).catch(() => setBrand(null));
  }, [store, authReady, session]);

  const toast = useCallback((msg: string, kind: Toast["kind"] = "ok") => {
    const id = ++toastId.current;
    setToasts((t) => [...t.slice(-2), { id, msg, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 2600);
  }, []);

  const copy = useCallback(async (text: string, label = "Copiado al portapapeles") => {
    (await copyText(text)) ? toast(label) : toast("No se pudo copiar", "err");
  }, [toast]);

  // Contexto que el cliente aporta solo en modo local (con Supabase lo recupera el servidor desde la BD).
  const getContext = useCallback(async (): Promise<AgentContext> => {
    const items = await store.list<ContentItem>("content_library", { order: "created_at", limit: 3 });
    return {
      brand,
      recent: items.map((c) => ({ kind: c.skill_type, title: c.title, summary: String(c.raw_output?.hook?.text ?? c.raw_output?.hook ?? c.raw_output?.goal ?? "").slice(0, 140), created_at: c.created_at })),
    };
  }, [store, brand]);

  const agent = useMemo(
    () => new AgentClient(async () => (supabase ? (await supabase.auth.getSession()).data.session?.access_token ?? null : null), getContext),
    [getContext]
  );

  const bump = useCallback(() => setDataVersion((v) => v + 1), []);

  const saveContent: Ctx["saveContent"] = useCallback(async (p) => {
    try {
      const row = await store.insert<ContentItem>("content_library", { skill_type: p.skill_type, title: p.title, raw_output: p.raw_output, humanized_output: p.humanized_output ?? null, hook_score: p.hook_score ?? null, status: p.status ?? "draft" });
      toast("Guardado en tu biblioteca");
      bump();
      return row;
    } catch (e: any) {
      toast(e.message, "err");
      return null;
    }
  }, [store, toast, bump]);

  const signOut = useCallback(async () => { await supabase?.auth.signOut(); }, []);

  return (
    <C.Provider value={{ session, authReady, store, agent, brand, setBrand, agentInfo, toast, copy, saveContent, dataVersion, bump, signOut }}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-24 z-[60] flex flex-col items-center gap-2 px-4" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`animate-slide-up pointer-events-auto rounded-full px-4 py-2.5 text-sm font-medium shadow-lg ${t.kind === "err" ? "bg-red-600 text-white" : t.kind === "info" ? "bg-ink-600 text-white" : "bg-emerald-500 text-ink-950"}`}>
            {t.msg}
          </div>
        ))}
      </div>
    </C.Provider>
  );
}
