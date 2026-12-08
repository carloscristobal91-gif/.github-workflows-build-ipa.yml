"use client";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import AuthGate from "./AuthGate";
import { AppProvider } from "./AppContext";
import BrandTab from "./BrandTab";
import CreateTab from "./CreateTab";
import HomeTab from "./HomeTab";
import PlanLibraryTab from "./PlanLibraryTab";

const TABS = [
  { id: "home", label: "Inicio", icon: "🏠" },
  { id: "create", label: "Crear", icon: "✨" },
  { id: "plan", label: "Plan", icon: "📅" },
  { id: "brand", label: "Mi Marca", icon: "🧠" },
] as const;
type TabId = (typeof TABS)[number]["id"];

function Shell() {
  const [tab, setTab] = useState<TabId>("home");
  useEffect(() => { window.scrollTo({ top: 0 }); }, [tab]);
  return (
    <div className="mx-auto min-h-dvh max-w-xl">
      <main className="px-4 pb-32 pt-[max(1.25rem,env(safe-area-inset-top))]">
        {/* Las pestañas siguen montadas para conservar el estado de cada skill al cambiar */}
        <div hidden={tab !== "home"}><HomeTab goBrand={() => setTab("brand")} goCreate={() => setTab("create")} /></div>
        <div hidden={tab !== "create"}><CreateTab /></div>
        <div hidden={tab !== "plan"}><PlanLibraryTab /></div>
        <div hidden={tab !== "brand"}><BrandTab /></div>
      </main>
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-ink-700 bg-ink-950/95 backdrop-blur" style={{ paddingBottom: "env(safe-area-inset-bottom)" }} aria-label="Navegación principal">
        <div className="mx-auto grid max-w-xl grid-cols-4">
          {TABS.map((t) => (
            <button key={t.id} onClick={() => setTab(t.id)} aria-current={tab === t.id ? "page" : undefined} className={cn("flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition", tab === t.id ? "text-white" : "text-zinc-500")}>
              <span className={cn("flex h-7 w-12 items-center justify-center rounded-full text-lg transition", tab === t.id && "bg-ig-gradient")}>{t.icon}</span>
              {t.label}
            </button>
          ))}
        </div>
      </nav>
    </div>
  );
}

export default function AppShell() {
  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);
  return (
    <AppProvider>
      <AuthGate><Shell /></AuthGate>
    </AppProvider>
  );
}
