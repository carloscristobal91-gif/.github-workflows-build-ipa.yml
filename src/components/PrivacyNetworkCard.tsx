"use client";
import { NetworkGuard } from "@/security/runtimeFirewall";
import { useState } from "react";
import { useNetworkGuard } from "./NetworkConsentModal";
import { panicWipe, vaultHasPin, vaultSetPin } from "@/security/localVault";

const Toggle = ({ on, onChange, label, testid }: { on: boolean; onChange: (v: boolean) => void; label: string; testid?: string }) => (
  <button type="button" role="switch" aria-checked={on} aria-label={label} data-testid={testid} onClick={() => onChange(!on)} className={`relative h-7 w-12 shrink-0 rounded-full transition ${on ? "bg-emerald-500" : "bg-ink-600"}`}>
    <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white transition-all ${on ? "left-[22px]" : "left-0.5"}`} />
  </button>
);
const hhmmss = (t: number) => new Date(t).toLocaleTimeString("es-ES", { hour12: false });

/** Ajustes → Privacidad y Red */
export default function PrivacyNetworkCard() {
  const [pinIn, setPinIn] = useState(""); const [pinMsg, setPinMsg] = useState(""); const [dom, setDom] = useState(""); const [wipe, setWipe] = useState(0); const [, bump] = useState(0);
  const hasPin = vaultHasPin();
  const g = useNetworkGuard(); const log = g.getLog(); const strict = g.isStrict(); const secure = g.isScreenSecure(); const doms = g.sessionDomains();
  return (
    <section className="space-y-3 rounded-2xl border border-ink-600 bg-ink-800 p-4" aria-label="Privacidad y Red">
      <h3 className="text-base font-extrabold">🛡️ Control de Privacidad y Llamadas Externas</h3>
      <div className="flex items-center gap-3"><div className="flex-1"><div className="text-sm font-semibold">Modo 100% Offline Estricto</div><div className="text-xs text-zinc-400">Bloquea toda llamada externa sin mostrar avisos. Las funciones locales siguen funcionando.</div></div><Toggle on={strict} onChange={(v) => g.setStrict(v)} label="Modo 100% Offline Estricto" testid="strict-toggle" /></div>
      <div className="flex items-center gap-3"><div className="flex-1"><div className="text-sm font-semibold">Proteger contra capturas de pantalla</div><div className="text-xs text-zinc-400">Apagado por defecto. Al activarlo, Android impide capturas y grabaciones de la app (FLAG_SECURE).</div></div><Toggle on={secure} onChange={(v) => void g.setScreenSecure(v)} label="Protección contra capturas" testid="secure-toggle" /></div>
      <div className="flex items-center gap-3"><div className="flex-1"><div className="text-sm font-semibold">Anonimizar automáticamente lo que se envía</div><div className="text-xs text-zinc-400">Oculta DNI/NIE, IBAN, tarjetas, correos, teléfonos, direcciones, nombres y GPS exacto en el texto saliente.</div></div><Toggle on={g.isAutoScrub()} onChange={(v) => g.setAutoScrub(v)} label="Anonimizar automáticamente" testid="scrub-toggle" /></div>
      <div className="space-y-1.5">
        <div className="text-sm font-semibold">Dominios externos aprobados</div>
        <div className="text-xs text-zinc-400">Cualquier otro dominio se bloquea sin preguntar. Tus propios servidores configurados en Ajustes cuentan como aprobados.</div>
        {g.approvedExtra().map((d) => <div key={d} className="flex items-center gap-2 text-xs"><span className="flex-1 font-mono text-zinc-200">{d}</span><button className="min-h-[36px] px-2 text-red-400" onClick={() => g.removeApproved(d)}>quitar</button></div>)}
        <div className="flex gap-2"><input value={dom} onChange={(e) => setDom(e.target.value)} placeholder="midominio.com" autoCapitalize="none" spellCheck={false} data-testid="approve-input" className="h-11 flex-1 rounded-xl border border-ink-600 bg-ink-900 px-3 text-sm outline-none" /><button className="min-h-[44px] rounded-xl bg-ink-700 px-3 text-sm font-bold" onClick={() => { if (g.addApproved(dom)) setDom(""); }}>Aprobar</button></div>
      </div>
      <div className="space-y-1.5">
        <div className="text-sm font-semibold">🔐 Bóveda local cifrada (AES-GCM 256)</div>
        <div className="text-xs text-zinc-400">Tus datos locales se guardan cifrados con una clave del dispositivo{hasPin ? " protegida por tu PIN" : ". Añade un PIN opcional para pedirlo al abrir la app"}.</div>
        <div className="flex gap-2"><input type="password" inputMode="numeric" value={pinIn} onChange={(e) => setPinIn(e.target.value)} placeholder="PIN (6-12 dígitos)" data-testid="pin-input" className="h-11 flex-1 rounded-xl border border-ink-600 bg-ink-900 px-3 text-sm outline-none" />
          <button className="min-h-[44px] rounded-xl bg-ink-700 px-3 text-sm font-bold" onClick={async () => { if (!/^\d{6,12}$/.test(pinIn)) { setPinMsg("El PIN nuevo debe tener entre 6 y 12 dígitos"); return; } try { await vaultSetPin(pinIn); setPinIn(""); setPinMsg("PIN activado"); bump((x) => x + 1); } catch (e: any) { setPinMsg(String(e.message)); } }}>{hasPin ? "Cambiar" : "Activar"}</button>
          {hasPin && <button className="min-h-[44px] rounded-xl bg-ink-700 px-3 text-sm font-bold" onClick={async () => { await vaultSetPin(null); setPinMsg("PIN quitado"); bump((x) => x + 1); }}>Quitar</button>}</div>
        {pinMsg && <div className="text-xs text-emerald-300">{pinMsg}</div>}
      </div>
      <div className="space-y-1.5 rounded-xl border border-red-500/30 bg-red-500/5 p-3">
        <div className="text-xs text-zinc-300">Borra ajustes, claves API, marca, biblioteca, vídeos, caché de voz y la clave de la bóveda. No se puede deshacer.</div>
        {wipe === 0 ? <button data-testid="panic-wipe" className="min-h-[44px] w-full rounded-xl bg-red-600/90 text-sm font-bold text-white" onClick={() => setWipe(1)}>🗑️ Borrar todos los datos locales</button>
          : <div className="grid grid-cols-2 gap-2"><button className="min-h-[44px] rounded-xl border border-ink-600 text-sm font-bold" onClick={() => setWipe(0)}>Cancelar</button><button data-testid="panic-confirm" className="min-h-[44px] rounded-xl bg-red-600 text-sm font-bold text-white" onClick={async () => { await panicWipe(); location.reload(); }}>Sí, borrar todo</button></div>}
      </div>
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
