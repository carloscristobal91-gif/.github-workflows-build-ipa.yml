"use client";
import { NetworkGuard } from "@/utils/outboundNetworkGuard";
import { useNetworkGuard } from "./NetworkConsentModal";

const Toggle = ({ on, onChange, label, testid }: { on: boolean; onChange: (v: boolean) => void; label: string; testid?: string }) => (
  <button type="button" role="switch" aria-checked={on} aria-label={label} data-testid={testid} onClick={() => onChange(!on)} className={`relative h-7 w-12 shrink-0 rounded-full transition ${on ? "bg-emerald-500" : "bg-ink-600"}`}>
    <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white transition-all ${on ? "left-[22px]" : "left-0.5"}`} />
  </button>
);
const hhmmss = (t: number) => new Date(t).toLocaleTimeString("es-ES", { hour12: false });

/** Ajustes → Privacidad y Red */
export default function PrivacyNetworkCard() {
  const g = useNetworkGuard(); const log = g.getLog(); const strict = g.isStrict(); const secure = g.isScreenSecure(); const doms = g.sessionDomains();
  return (
    <section className="space-y-3 rounded-2xl border border-ink-600 bg-ink-800 p-4" aria-label="Privacidad y Red">
      <h3 className="text-base font-extrabold">🛡️ Control de Privacidad y Llamadas Externas</h3>
      <div className="flex items-center gap-3"><div className="flex-1"><div className="text-sm font-semibold">Modo 100% Offline Estricto</div><div className="text-xs text-zinc-400">Bloquea toda llamada externa sin mostrar avisos. Las funciones locales siguen funcionando.</div></div><Toggle on={strict} onChange={(v) => g.setStrict(v)} label="Modo 100% Offline Estricto" testid="strict-toggle" /></div>
      <div className="flex items-center gap-3"><div className="flex-1"><div className="text-sm font-semibold">Proteger contra capturas de pantalla</div><div className="text-xs text-zinc-400">Apagado por defecto. Al activarlo, Android impide capturas y grabaciones de la app (FLAG_SECURE).</div></div><Toggle on={secure} onChange={(v) => void g.setScreenSecure(v)} label="Protección contra capturas" testid="secure-toggle" /></div>
      {doms.length > 0 && <div className="text-xs text-zinc-400">Permitidos en esta sesión: <span className="font-mono text-zinc-200">{doms.join(", ")}</span> <button className="ml-1 underline" onClick={() => g.revokeSession()}>revocar</button></div>}
      <div>
        <div className="mb-1 flex items-center justify-between"><div className="text-sm font-semibold">Registro de llamadas externas (sesión)</div>
          <button onClick={() => g.clearLog()} className="min-h-[44px] rounded-lg px-3 text-xs font-bold text-zinc-200 active:bg-ink-700">🧹 Limpiar historial</button></div>
        {log.length === 0 ? <p className="rounded-xl bg-ink-900 p-3 text-xs text-zinc-500" data-testid="net-log-empty">Ninguna llamada externa en esta sesión.</p> : (
          <ul className="max-h-60 space-y-1.5 overflow-y-auto" data-testid="net-log">
            {log.map((e) => (
              <li key={e.id} className="rounded-xl bg-ink-900 p-2.5 text-xs">
                <div className="flex items-center gap-2"><span className="text-zinc-500">{hhmmss(e.t)}</span><span className="flex-1 truncate font-mono font-semibold text-white">{e.domain}</span>
                  <span className={`rounded-full px-2 py-0.5 font-bold ${e.status === "permitida" ? "bg-emerald-500/20 text-emerald-300" : e.status === "pendiente" ? "bg-amber-500/20 text-amber-300" : "bg-red-500/20 text-red-300"}`}>{e.status === "permitida" ? "Permitida" : e.status === "pendiente" ? "Pendiente" : "Bloqueada"}</span></div>
                <div className="mt-1 text-zinc-400">{e.purpose} · {e.by}</div><div className="break-words text-zinc-500">Datos enviados: {e.status === "bloqueada" ? "ninguno (bloqueada)" : e.data}</div>
              </li>))}
          </ul>)}
      </div>
    </section>
  );
}
