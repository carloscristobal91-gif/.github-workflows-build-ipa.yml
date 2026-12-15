"use client";
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { vaultInit, vaultUnlock } from "@/security/localVault";

// La app (y con ella todos los módulos que leen localStorage al cargarse) solo se importa DESPUÉS de abrir la bóveda.
const AppShell = dynamic(() => import("./AppShell"), { ssr: false });

export default function VaultGate() {
  const [st, setSt] = useState<"boot" | "locked" | "ready">("boot");
  const [pin, setPin] = useState(""); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  useEffect(() => { vaultInit().then(setSt).catch(() => setSt("ready")); }, []);
  if (st === "ready") return <AppShell />;
  if (st === "boot") return <div className="grid min-h-dvh place-items-center text-sm text-zinc-500">Abriendo bóveda…</div>;
  const go = async () => { setBusy(true); setErr(""); const ok = await vaultUnlock(pin); setBusy(false); if (ok) setSt("ready"); else { setErr("PIN incorrecto"); setPin(""); } };
  return (
    <div className="mx-auto grid min-h-dvh max-w-sm place-items-center px-6">
      <form onSubmit={(e) => { e.preventDefault(); void go(); }} className="w-full space-y-4 text-center">
        <div className="text-5xl">🔐</div><h1 className="text-xl font-extrabold">Bóveda bloqueada</h1><p className="text-sm text-zinc-400">Introduce tu PIN para descifrar tus datos locales.</p>
        <input autoFocus type="password" inputMode="numeric" autoComplete="off" value={pin} onChange={(e) => setPin(e.target.value)} aria-label="PIN" data-testid="vault-pin" className="h-14 w-full rounded-2xl border border-ink-600 bg-ink-800 text-center text-2xl tracking-[0.5em] outline-none focus:border-brand-500" />
        {err && <p className="text-sm text-red-400" role="alert">{err}</p>}
        <button disabled={busy || pin.length < 4} className="min-h-[48px] w-full rounded-xl bg-ig-gradient text-sm font-bold text-white disabled:opacity-50">{busy ? "Descifrando…" : "Desbloquear"}</button>
      </form>
    </div>
  );
}
