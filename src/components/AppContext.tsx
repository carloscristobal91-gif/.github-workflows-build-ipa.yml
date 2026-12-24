"use client";
import { Session } from "@supabase/supabase-js";
import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { haptic } from "@/lib/native";
import { getActiveAIConfig } from "@/lib/aiConfig";
import { getSettings as getStudioSettings } from "@/features/video-studio/lib/settings";
import { pushToStudio, startStudioSync } from "@/lib/studioSync";
import { defaultSettings, effectiveBase, EngineSettings, loadSettings, saveSettings } from "@/lib/settings";
import { DEFAULT_MODELS } from "@/lib/ai/providers";
import { AgentClient, createStore, isLocalMode, Store, supabase } from "@/lib/store";
import dynamic from "next/dynamic";
import type { ReelImport } from "@/features/video-studio/bridge";
import type { StudioAttach } from "@/features/video-studio/VideoStudioApp";
import ErrorPanel from "./ErrorPanel";
// El Estudio de Vídeo (three, ffmpeg.wasm, mp4-muxer…) solo se descarga la primera vez que se abre.
const VideoStudio = dynamic(() => import("@/features/video-studio/VideoStudioApp"), { ssr: false });
export interface OpenStudioOpts { reel?: ReelImport; attach?: StudioAttach | null; reviewVideoId?: string | null }
import ActivityBar, { Activity } from "./ActivityBar";
import EngineSettingsSheet from "./EngineSettingsSheet";
import NetworkConsentModal from "./NetworkConsentModal";
import AnonymizationPreviewModal from "./AnonymizationPreviewModal";
import { setApprovedHostProvider } from "@/security/runtimeFirewall";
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
  settings: EngineSettings;
  updateSettings: (s: EngineSettings) => Promise<void>;
  openSettings: () => void;
  /** Abre 🎬 Estudio de Vídeo / Reels; con `reel` monta el guion + memoria de marca en el storyboard. */
  openStudio: (o?: OpenStudioOpts) => Promise<void>;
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
  const [settings, setSettings] = useState<EngineSettings>(defaultSettings());
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [studio, setStudio] = useState<{ mounted: boolean; open: boolean; nonce: number; attach: StudioAttach | null; review: string | null }>({ mounted: false, open: false, nonce: 0, attach: null, review: null });
  const [activities, setActivities] = useState<Activity[]>([]);
  const toastId = useRef(0);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setAuthReady(true); });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  useEffect(() => { import("@/security/exportCache").then((m) => m.sweepExportCache()).catch(() => {}); }, []); // borra exportes temporales que quedaron de una sesión anterior
  useEffect(() => { // hosts que el propio usuario configuró (su servidor, puentes TTS/Blender/VoiceStudio) cuentan como aprobados
    setApprovedHostProvider(() => { const a = getActiveAIConfig() as any; const st = getStudioSettings() as any; const out: string[] = [a.serverUrl, effectiveBase(a)]; for (const v of Object.values(st)) if (typeof v === "string" && /^https?:\/\//i.test(v)) out.push(v); return out.filter(Boolean); });
  }, []);
  useEffect(() => { loadSettings().then((c) => { setSettings(c); pushToStudio(c); }); }, []);
  // Ajustes unificados con el Estudio de Vídeo (claves BYOK y puentes Blender/TTS).
  useEffect(() => startStudioSync((c) => setSettings(c)), []);

  const updateSettings = useCallback(async (st: EngineSettings) => { await saveSettings(st); const saved = getActiveAIConfig(); setSettings(saved); pushToStudio(saved); }, []);

  // Estado del motor según el modo elegido en Ajustes.
  useEffect(() => {
    if (settings.mode === "demo" || (settings.mode === "byok" && !settings.apiKey.trim())) { setAgentInfo({ provider: "demo", model: null, demo: true }); return; }
    if (settings.mode === "byok") { setAgentInfo({ provider: settings.provider, model: settings.model.trim() || DEFAULT_MODELS[settings.provider], demo: false }); return; }
    const base = effectiveBase(settings);
    if (process.env.NEXT_PUBLIC_STATIC === "1" && !base) { setAgentInfo({ provider: "sin servidor", model: null, demo: true }); return; }
    let live = true;
    fetch(`${base}/api/agent`).then((r) => r.json()).then((i) => live && setAgentInfo(i)).catch(() => live && setAgentInfo({ provider: "servidor sin conexión", model: null, demo: true }));
    return () => { live = false; };
  }, [settings]);

  const userId = session?.user.id ?? null;
  const store = useMemo(() => createStore(userId), [userId]);

  useEffect(() => {
    if (!authReady || (!isLocalMode && !session)) { setBrand(null); return; }
    store.getBrand().then(setBrand).catch(() => setBrand(null));
  }, [store, authReady, session]);

  const toast = useCallback((msg: string, kind: Toast["kind"] = "ok") => {
    const id = ++toastId.current;
    // Una cancelación del usuario no es un error.
    const k = msg === "Generación cancelada" ? "info" : kind;
    setToasts((t) => [...t.slice(-2), { id, msg, kind: k }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), k === "err" ? 12000 : 2600); // los errores quedan más tiempo en pantalla
  }, []);

  const copy = useCallback(async (text: string, label = "Copiado al portapapeles") => {
    if (await copyText(text)) { haptic.tap(); toast(label); } else toast("No se pudo copiar", "err");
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

  // Aviso discreto del modelo de respaldo (503 en el principal).
  useEffect(() => {
    agent.notify = (n) => toast(`↻ ${n.primary} saturado (503) · respondió ${n.model}`, "info");
    return () => { agent.notify = null; };
  }, [agent, toast]);

  // Indicador de progreso de las generaciones (fases dinámicas + Cancelar).
  useEffect(() => {
    agent.onActivity = (e) => {
      setActivities((list) =>
        e.type === "start" ? [...list, { id: e.id, skill: e.skill, startedAt: Date.now() }]
        : e.type === "phase" ? list.map((x) => (x.id === e.id ? { ...x, override: e.text } : x))
        : list.filter((x) => x.id !== e.id)
      );
    };
    return () => { agent.onActivity = null; };
  }, [agent]);

  const brandRef = useRef(brand); brandRef.current = brand;
  const openStudio = useCallback(async (o: OpenStudioOpts = {}) => {
    try {
      if (o.reel) {
        const { importReelToStudio } = await import("@/features/video-studio/bridge");
        const r = importReelToStudio(o.reel, brandRef.current, { visualMode: "explainer_viral" });
        toast(`Reel montado: ${r.scenes} escenas · ~${r.seconds} s${r.removedWords.length ? ` · quité ${r.removedWords.length} palabra(s) prohibida(s)` : ""}`, "ok");
      }
      setStudio((st) => ({ mounted: true, open: true, nonce: st.nonce + 1, attach: o.attach ?? null, review: o.reviewVideoId ?? null }));
    } catch (e: any) { toast(e?.message || "No se pudo abrir el Estudio de Vídeo", "err"); }
  }, [toast]);
  const closeStudio = useCallback(() => setStudio((st) => ({ ...st, open: false, review: null })), []);

  const bump = useCallback(() => setDataVersion((v) => v + 1), []);

  const saveContent: Ctx["saveContent"] = useCallback(async (p) => {
    try {
      const row = await store.insert<ContentItem>("content_library", { skill_type: p.skill_type, title: p.title, raw_output: p.raw_output, humanized_output: p.humanized_output ?? null, hook_score: p.hook_score ?? null, status: p.status ?? "draft" });
      haptic.success();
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
    <C.Provider value={{ session, authReady, store, agent, brand, setBrand, agentInfo, toast, copy, saveContent, dataVersion, bump, signOut, settings, updateSettings, openSettings: () => setSettingsOpen(true), openStudio }}>
      {children}
      <ActivityBar activities={activities} onCancel={() => agent.cancelAll()} />
      {studio.mounted && <VideoStudio open={studio.open} onClose={closeStudio} attach={studio.attach} reviewVideoId={studio.review} openNonce={studio.nonce} />}
      <ErrorPanel />
      <NetworkConsentModal />
      <AnonymizationPreviewModal />
      <EngineSettingsSheet open={settingsOpen} onClose={() => setSettingsOpen(false)} />
      <div className="pointer-events-none fixed inset-x-0 z-[60] flex flex-col items-center gap-2 px-4" style={{ bottom: "calc(9.5rem + var(--sab))" }} aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} onClick={() => setToasts((x) => x.filter((y) => y.id !== t.id))} className={`animate-slide-up pointer-events-auto max-w-full select-text break-words rounded-2xl px-4 py-2.5 text-sm font-medium shadow-lg ${t.kind === "err" ? "bg-red-600 text-white" : t.kind === "info" ? "bg-ink-600 text-white" : "bg-emerald-500 text-ink-950"}`}>
            {t.msg}
          </div>
        ))}
      </div>
    </C.Provider>
  );
}
