"use client";
import { ReactNode, useState } from "react";
import { isLocalMode, supabase } from "@/lib/store";
import { useApp } from "./AppContext";
import { Button, Field, Input, Spinner } from "./ui";

export default function AuthGate({ children }: { children: ReactNode }) {
  const { session, authReady, toast } = useApp();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mode, setMode] = useState<"in" | "up">("in");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  if (isLocalMode) return <>{children}</>;
  if (!authReady) return <div className="flex min-h-dvh items-center justify-center"><Spinner className="h-8 w-8" /></div>;
  if (session) return <>{children}</>;

  const submit = async () => {
    setBusy(true);
    try {
      if (mode === "in") {
        const { error } = await supabase!.auth.signInWithPassword({ email, password });
        if (error) throw error;
      } else {
        const { data, error } = await supabase!.auth.signUp({ email, password });
        if (error) throw error;
        if (!data.session) { setSent(true); toast("Revisa tu correo para confirmar la cuenta", "info"); }
      }
    } catch (e: any) { toast(e.message, "err"); } finally { setBusy(false); }
  };
  const magic = async () => {
    setBusy(true);
    const { error } = await supabase!.auth.signInWithOtp({ email, options: { emailRedirectTo: window.location.origin } });
    setBusy(false);
    if (error) toast(error.message, "err"); else { setSent(true); toast("Enlace mágico enviado", "info"); }
  };

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6 py-10">
      <div className="mb-8 text-center"><div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-ig-gradient text-3xl">✦</div><h1 className="text-2xl font-extrabold">IG Agent Studio</h1><p className="mt-1 text-sm text-zinc-400">Tu agente autónomo de crecimiento en Instagram</p></div>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <Field label="Correo"><Input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="tu@correo.com" /></Field>
        <Field label="Contraseña"><Input type="password" autoComplete={mode === "in" ? "current-password" : "new-password"} minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Mínimo 6 caracteres" /></Field>
        <Button type="submit" variant="primary" block loading={busy} disabled={!email || password.length < 6}>{mode === "in" ? "Entrar" : "Crear cuenta"}</Button>
        <Button type="button" variant="ghost" block disabled={!email || busy} onClick={magic}>✉️ Enviarme un enlace mágico</Button>
        {sent && <p className="text-center text-sm text-emerald-300">Te hemos enviado un correo. Ábrelo desde este dispositivo.</p>}
        <button type="button" className="min-h-[44px] w-full text-sm text-zinc-400" onClick={() => setMode(mode === "in" ? "up" : "in")}>{mode === "in" ? "¿No tienes cuenta? Regístrate" : "¿Ya tienes cuenta? Entra"}</button>
      </form>
    </div>
  );
}
