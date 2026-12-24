"use client";
import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { Directory, Filesystem } from "@capacitor/filesystem";
import { Haptics, ImpactStyle, NotificationType } from "@capacitor/haptics";
import { Share } from "@capacitor/share";
import { cleanupLater, registerExport } from "@/security/exportCache";
import { useEffect, useRef } from "react";
import { copyText } from "./utils";

export const isNative = () => {
  try { return Capacitor.isNativePlatform(); } catch { return false; }
};

/* ───────────── Háptica ───────────── */
export const haptic = {
  async tap() {
    try { if (isNative()) await Haptics.impact({ style: ImpactStyle.Light }); else navigator.vibrate?.(8); } catch { /* sin háptica */ }
  },
  async success() {
    try { if (isNative()) await Haptics.notification({ type: NotificationType.Success }); else navigator.vibrate?.([10, 40, 10]); } catch { /* */ }
  },
  async heavy() {
    try { if (isNative()) await Haptics.impact({ style: ImpactStyle.Medium }); else navigator.vibrate?.(20); } catch { /* */ }
  },
};

/* ───────────── Compartir ───────────── */
export async function shareText(text: string, title = "IG Agent Studio"): Promise<"shared" | "copied" | "failed"> {
  try {
    if (isNative()) { await Share.share({ title, text, dialogTitle: "Compartir" }); return "shared"; }
    if (navigator.share) { await navigator.share({ title, text }); return "shared"; }
  } catch (e: any) {
    if (e?.name === "AbortError" || /cancel/i.test(String(e?.message))) return "failed";
  }
  return (await copyText(text)) ? "copied" : "failed";
}

/** Comparte/descarga imágenes PNG. Nativo: las escribe en caché y abre el diálogo de compartir. */
export async function shareImages(files: { name: string; blob: Blob }[], title = "IG Agent Studio"): Promise<"shared" | "downloaded" | "failed"> {
  try {
    if (isNative()) {
      const uris: string[] = [];
      for (const f of files) {
        const data = await blobToBase64(f.blob);
        registerExport(f.name);
        const r = await Filesystem.writeFile({ path: f.name, data, directory: Directory.Cache });
        uris.push(r.uri);
      }
      try { await Share.share({ title, files: uris, dialogTitle: "Guardar o compartir slides" }); } finally { cleanupLater(files.map((f) => f.name)); }
      return "shared";
    }
    const asFiles = files.map((f) => new File([f.blob], f.name, { type: f.blob.type }));
    if (navigator.canShare?.({ files: asFiles })) { await navigator.share({ files: asFiles, title }); return "shared"; }
  } catch (e: any) {
    if (e?.name === "AbortError" || /cancel/i.test(String(e?.message))) return "failed";
  }
  for (const f of files) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(f.blob);
    a.download = f.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    await new Promise((r) => setTimeout(r, 250));
  }
  return "downloaded";
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1] ?? "");
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

/* ───────────── Botón atrás (Android) ───────────── */
type BackHandler = () => boolean | void;
const stack: { id: number; fn: BackHandler }[] = [];
let nextId = 1;

/** Registra un manejador de «atrás». El último registrado se ejecuta primero. */
export function pushBackHandler(fn: BackHandler): () => void {
  const id = nextId++;
  stack.push({ id, fn });
  return () => {
    const i = stack.findIndex((h) => h.id === id);
    if (i >= 0) stack.splice(i, 1);
  };
}

/** Intenta consumir el evento de atrás; devuelve true si algún manejador lo gestionó. */
export function dispatchBack(): boolean {
  for (let i = stack.length - 1; i >= 0; i--) {
    if (stack[i].fn() !== false) return true;
  }
  return false;
}

/** Mientras `active` sea true, «atrás» ejecuta `fn` (cerrar modal, volver a la lista…). */
export function useBackHandler(active: boolean, fn: () => void) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    if (!active) return;
    return pushBackHandler(() => { ref.current(); return true; });
  }, [active]);
}

/** Conecta el botón físico/gesto atrás de Android: navega hacia atrás y solo minimiza al llegar al inicio. */
export function installBackButton(fallback: () => boolean): () => void {
  if (!isNative()) return () => {};
  let handle: { remove: () => Promise<void> } | null = null;
  let cancelled = false;
  App.addListener("backButton", () => {
    if (dispatchBack()) return;
    if (fallback()) return;
    App.minimizeApp().catch(() => {});
  }).then((h) => { if (cancelled) h.remove(); else handle = h; });
  return () => { cancelled = true; handle?.remove().catch(() => {}); };
}
