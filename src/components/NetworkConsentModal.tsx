"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import { installRuntimeFirewall, NetworkGuard } from "@/security/runtimeFirewall";

/** Hook compartido: se re-renderiza cuando cambia el estado del guard (log, pendientes, ajustes). */
export function useNetworkGuard() {
  useSyncExternalStore(NetworkGuard.subscribe, () => NetworkGuard.getLog(), () => NetworkGuard.getLog());
  useSyncExternalStore(NetworkGuard.subscribe, () => NetworkGuard.getPending(), () => undefined);
  useSyncExternalStore(NetworkGuard.subscribe, () => NetworkGuard.isStrict(), () => false);
  useSyncExternalStore(NetworkGuard.subscribe, () => NetworkGuard.isScreenSecure(), () => false);
  return NetworkGuard;
}

/** Diálogo de consentimiento: aparece al interceptar cualquier llamada a un dominio externo. Monta uno solo en la raíz. */
export default function NetworkConsentModal() {
  useEffect(() => { installRuntimeFirewall(); }, []);
  useNetworkGuard();
  const req = NetworkGuard.getPending();
  const [session, setSession] = useState(false);
  useEffect(() => { setSession(false); }, [req?.id]);
  if (!req) return null;
  return (
    <div className="fixed inset-0 z-[200] flex items-end justify-center bg-black/70 p-3 sm:items-center" role="alertdialog" aria-modal="true" aria-labelledby="ncm-t">
      <div className="max-h-[90dvh] w-full max-w-md space-y-3 overflow-y-auto rounded-3xl border border-ink-600 bg-ink-900 p-5" style={{ marginBottom: "var(--sab)" }}>
        <h2 id="ncm-t" className="text-lg font-extrabold">🌐 Aviso de conexión externa</h2>
        <p className="text-sm text-zinc-300">Esta acción necesita salir de tu dispositivo. No se envía nada hasta que lo permitas.</p>
        <dl className="space-y-2 rounded-2xl bg-ink-800 p-3 text-sm">
          <div><dt className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">Dominio destino</dt><dd className="break-all font-mono text-[15px] font-semibold text-white" data-testid="ncm-domain">{req.domain}</dd></div>
          <div><dt className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">Motivo de la consulta</dt><dd className="text-zinc-200">{req.purpose}{req.count > 1 ? ` · ${req.count} solicitudes en espera` : ""}</dd></div>
          <div><dt className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">Datos anonimizados que se envían</dt>
            <dd className="break-words text-xs text-zinc-300">{req.data}
              <span className="mt-1 block text-emerald-300">✔ Sin datos personales ni registros de tu base de datos local{req.pii.length ? ` (ocultado en esta vista: ${req.pii.join(", ")})` : ""}. Las claves API que tú configuraste solo se envían al proveedor al que pertenecen.</span></dd></div>
          {req.payload && <div><dt className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">Contenido exacto (ya anonimizado)</dt><dd><pre data-testid="ncm-payload" className="max-h-32 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-ink-900 p-2 text-[11px] text-zinc-300">{req.payload}</pre></dd></div>}
        </dl>
        <label className="flex min-h-[44px] items-center gap-3 text-sm text-zinc-200"><input type="checkbox" checked={session} onChange={(e) => setSession(e.target.checked)} className="h-5 w-5" />Permitir este dominio durante esta sesión</label>
        <div className="grid grid-cols-2 gap-2">
          <button onClick={() => NetworkGuard.resolve(req.id, false, false)} className="min-h-[48px] rounded-xl border border-ink-600 text-sm font-bold text-zinc-200 active:bg-ink-800">🚫 Bloquear</button>
          <button onClick={() => NetworkGuard.resolve(req.id, true, session)} className="min-h-[48px] rounded-xl bg-ig-gradient text-sm font-bold text-white active:opacity-90">✅ Permitir llamada</button>
        </div>
        <p className="text-center text-[11px] text-zinc-500">«Permitir en sesión» se guarda solo en memoria y se borra al cerrar la app.</p>
      </div>
    </div>
  );
}
