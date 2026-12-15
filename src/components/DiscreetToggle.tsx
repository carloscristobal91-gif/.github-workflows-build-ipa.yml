"use client";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

/** 👁️ Modo discreto: un toque desenfoca todo el contenido (CSS en globals.css). El botón queda fuera del desenfoque (hijo directo de <body>). */
export default function DiscreetToggle() {
  const [on, setOn] = useState(false); const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); return () => document.documentElement.removeAttribute("data-discreet"); }, []);
  useEffect(() => { if (on) document.documentElement.setAttribute("data-discreet", "1"); else document.documentElement.removeAttribute("data-discreet"); }, [on]);
  if (!mounted) return null;
  return createPortal(
    <button data-keep-clear onClick={() => setOn((v) => !v)} aria-pressed={on} aria-label={on ? "Mostrar contenido" : "Modo discreto: desenfocar contenido"} data-testid="discreet-toggle"
      className="fixed z-[300] flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-black/60 text-base backdrop-blur" style={{ left: "calc(8px + var(--sal))", top: "calc(8px + var(--sat))" }}>{on ? "🙈" : "👁️"}</button>, document.body);
}
