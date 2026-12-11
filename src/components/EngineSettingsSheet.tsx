"use client";
import { useEffect, useState } from "react";
import { DEFAULT_MODELS, GEMINI_FALLBACK_MODEL, listGeminiModels, Provider } from "@/lib/ai/providers";
import { effectiveBase, EngineMode, EngineSettings } from "@/lib/settings";
import { isLocalMode, localAIConfig } from "@/lib/store";
import { getActiveAIConfig, saveActiveAIConfig } from "@/lib/aiConfig";
import { diag } from "@/lib/diag";
import { callLLM } from "@/lib/ai/providers";
import { useApp } from "./AppContext";
import { getSettings as getStudioSettings, setSettings as setStudioSettings } from "@/features/video-studio/lib/settings";
import { checkVoiceStudio, uploadVoiceStudioSample } from "@/features/video-studio/lib/voicestudio";
import PrivacyNetworkCard from "./PrivacyNetworkCard";
import { Badge, Button, Chip, Field, Input, Sheet } from "./ui";

const MODES: { id: EngineMode; label: string; desc: string }[] = [
  { id: "byok", label: "🔑 Clave propia", desc: "La app llama directamente a Gemini, OpenAI o Anthropic con tu API key. No necesita servidor." },
  { id: "server", label: "☁️ Servidor", desc: "Usa /api/agent de tu despliegue (la clave vive en el servidor)." },
  { id: "demo", label: "🧪 Demo", desc: "Generadores locales de ejemplo, sin IA real." },
];
const PROVIDERS: { id: Provider; label: string }[] = [{ id: "gemini", label: "Gemini Flash" }, { id: "openai", label: "OpenAI" }, { id: "anthropic", label: "Anthropic" }];

export default function EngineSettingsSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { settings, updateSettings, toast, agentInfo } = useApp();
  const [f, setF] = useState<EngineSettings>(settings);
  const [show, setShow] = useState(false);
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; msg: string } | null>(null);
  useEffect(() => { if (open) { setF(settings); setCustomSel(false); setResult(null); } }, [open, settings]);
  const CUSTOM = "__custom__";
  const [customSel, setCustomSel] = useState(false);
  const isCustom = f.provider === "gemini" && (customSel || (!!f.model && f.geminiModels.length > 0 && !f.geminiModels.some((m) => m.id === f.model)));

  const [vs, setVs] = useState(() => ({ url: getStudioSettings().voicestudioUrl, key: getStudioSettings().voicestudioKey })); const [vsMsg, setVsMsg] = useState(""); const [vsBusy, setVsBusy] = useState(false);
  const vsSet = (p: Partial<typeof vs>) => { const n = { ...vs, ...p }; setVs(n); setStudioSettings({ voicestudioUrl: n.url, voicestudioKey: n.key }); };
  const save = async () => { await updateSettings({ ...f, serverUrl: f.serverUrl.trim() }); toast("Motor IA guardado"); onClose(); };

  const test = async () => {
    setTesting(true); setResult(null);
    try {
      if (f.mode === "byok") {
        const key = f.keys[f.provider].trim();
        if (!key) throw new Error("Introduce tu API key");
        // Se guarda el formulario y se prueba con EXACTAMENTE la misma config y callLLM que usan las 13 herramientas.
        let st = saveActiveAIConfig({ ...f, serverUrl: f.serverUrl.trim() });
        let note = "";
        if (st.provider === "gemini") {
          const list = await listGeminiModels(key);
          const wanted = st.model || DEFAULT_MODELS.gemini;
          const exists = list.some((m) => m.id === wanted);
          const model = exists ? wanted : list[0].id; // si el modelo no existe en tu clave, el más rápido real
          st = saveActiveAIConfig({ ...st, geminiModels: list, model });
          setCustomSel(false);
          setF((cur) => ({ ...cur, geminiModels: list, model }));
          note = ` · ${list.length} modelos en tu clave${exists ? "" : ` · «${wanted}» no existe → seleccionado ${model}`}`;
        }
        diag.line(`Modo: Clave propia | Modelo: ${st.model || DEFAULT_MODELS[st.provider]}`);
        const out = await callLLM(localAIConfig(getActiveAIConfig()), { system: 'Responde solo con JSON: {"ok":true}', user: "ping", temperature: 0, thinking: false });
        if (!out) throw new Error("HTTP 200 pero la respuesta está vacía");
        setResult({ ok: true, msg: `Conexión OK con ${st.provider} (${st.model || DEFAULT_MODELS[st.provider]})${note}` });
        toast(`Conexión OK con ${st.provider}`);
      } else if (f.mode === "server") {
        const base = effectiveBase(f);
        const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 15000);
        let r: Response;
        try { r = await fetch(`${base}/api/agent`, { signal: ctrl.signal }); } catch (e: any) { throw new Error(e?.name === "AbortError" ? "Tiempo de espera agotado: el servidor no respondió en 15 s" : `Fallo de red: ${e?.message ?? e}`); } finally { clearTimeout(t); }
        if (r.status !== 200) throw new Error(`HTTP ${r.status} · ${(await r.text()).slice(0, 300)}`);
        const i = await r.json();
        setResult({ ok: !i.demo, msg: i.demo ? "Servidor accesible, pero sin AI_API_KEY (modo demo)" : `Servidor OK · ${i.provider}` });
      } else setResult({ ok: true, msg: "El modo demo no necesita conexión" });
    } catch (e: any) {
      const msg = e.message || "Fallo de conexión";
      setResult({ ok: false, msg });
      toast(msg, "err");
    } finally { setTesting(false); }
  };

  return (
    <Sheet open={open} onClose={onClose} title="Ajustes de Motor IA">
      <div className="space-y-4">
        <PrivacyNetworkCard />
        {agentInfo && <Badge tone={agentInfo.demo ? "amber" : "green"}>{agentInfo.demo ? `Ahora: demo (${agentInfo.provider})` : `Ahora: ${agentInfo.provider} · ${agentInfo.model}`}</Badge>}
        <div className="space-y-2">
          {MODES.map((m) => (
            <button key={m.id} onClick={() => setF({ ...f, mode: m.id })} className={`min-h-[44px] w-full rounded-xl border p-3 text-left ${f.mode === m.id ? "border-brand-500 bg-brand-500/10" : "border-ink-600 bg-ink-800"}`}>
              <div className="font-semibold">{m.label}</div><div className="text-xs text-zinc-400">{m.desc}</div>
            </button>
          ))}
        </div>

        {f.mode === "byok" && (
          <>
            <div className="flex flex-wrap gap-2">{PROVIDERS.map((p) => <Chip key={p.id} active={f.provider === p.id} onClick={() => setF({ ...f, provider: p.id, apiKey: f.keys[p.id], model: "" })}>{p.label}</Chip>)}</div>
            <p className="text-xs text-zinc-400">Proveedor activo para las 13 herramientas: <b>{PROVIDERS.find((p) => p.id === f.provider)?.label}</b>. Las claves se guardan solo en este dispositivo y las usa también el 🎬 Estudio de Vídeo.</p>
            {PROVIDERS.map((p) => (
              <Field key={p.id} label={`${p.id === "gemini" ? "Google Gemini" : p.id === "openai" ? "OpenAI" : "Anthropic"} · API key`} hint={f.provider === p.id ? "activa" : undefined}>
                <div className="flex gap-2">
                  <Input type={show ? "text" : "password"} autoComplete="off" autoCapitalize="none" spellCheck={false} value={f.keys[p.id]} onChange={(e) => setF({ ...f, keys: { ...f.keys, [p.id]: e.target.value }, apiKey: p.id === f.provider ? e.target.value : f.apiKey })} placeholder={p.id === "gemini" ? "AIza…" : p.id === "openai" ? "sk-…" : "sk-ant-…"} />
                  {p.id === "gemini" && <Button variant="soft" onClick={() => setShow(!show)} aria-label="Mostrar u ocultar claves">{show ? "🙈" : "👁"}</Button>}
                </div>
              </Field>
            ))}
            {f.provider === "gemini" ? (
              <>
                <Field label="Modelo" hint={f.geminiModels.length ? `${f.geminiModels.length} detectados en tu clave` : "pulsa «Probar conexión» para detectarlos"}>
                  <select value={isCustom ? CUSTOM : f.model || (f.geminiModels[0]?.id ?? "")} onChange={(e) => { const c = e.target.value === CUSTOM; setCustomSel(c); setF({ ...f, model: c ? (isCustom ? f.model : "") : e.target.value }); }} className="min-h-[44px] w-full rounded-xl border border-ink-600 bg-ink-800 px-3 text-[16px] text-white focus:border-brand-500 focus:outline-none" aria-label="Modelo de Gemini">
                    {!f.geminiModels.length && <option value="">{DEFAULT_MODELS.gemini} (por defecto · respaldo {GEMINI_FALLBACK_MODEL})</option>}
                    {f.geminiModels.map((m, i) => <option key={m.id} value={m.id}>{m.id}{i === 0 ? " ⚡ más rápido" : m.speed === "lite" ? " · lite" : ""}</option>)}
                    <option value={CUSTOM}>Personalizado…</option>
                  </select>
                </Field>
                {isCustom && <Field label="ID del modelo personalizado"><Input value={f.model} onChange={(e) => setF({ ...f, model: e.target.value })} placeholder="gemini-…" autoCapitalize="none" spellCheck={false} /></Field>}
              </>
            ) : (
              <Field label="Modelo" hint={`opcional · por defecto ${DEFAULT_MODELS[f.provider]}`}><Input value={f.model} onChange={(e) => setF({ ...f, model: e.target.value })} placeholder={DEFAULT_MODELS[f.provider]} autoCapitalize="none" /></Field>
            )}
            <p className="rounded-xl bg-ink-800 p-3 text-xs text-zinc-400">⚠️ Tu clave se envía directamente al proveedor desde el móvil. Úsala solo en dispositivos de confianza y con un límite de gasto. Voz: Gemini u OpenAI (Anthropic no admite audio).</p>
          </>
        )}

        <div className="space-y-3 rounded-2xl border border-ink-600 bg-ink-800/60 p-3">
          <div className="text-sm font-bold">🎬 Estudio de Vídeo · puentes</div>
          <Field label="Puente Blender 3D (URL)" hint="opcional · render 3D remoto"><Input type="url" inputMode="url" autoCapitalize="none" spellCheck={false} value={f.blenderUrl} onChange={(e) => setF({ ...f, blenderUrl: e.target.value })} placeholder="https://mi-blender.example.com" /></Field>
          <div className="flex gap-2">{(["EEVEE", "CYCLES"] as const).map((eng) => <Chip key={eng} active={f.blenderEngine === eng} onClick={() => setF({ ...f, blenderEngine: eng })}>{eng === "EEVEE" ? "EEVEE (rápido)" : "CYCLES (calidad)"}</Chip>)}</div>
          <Field label="Puente TTS (URL)" hint="Kokoro · Qwen3-TTS · Chatterbox · TTSOpen; vacío = usa el de Blender"><Input type="url" inputMode="url" autoCapitalize="none" spellCheck={false} value={f.ttsBridgeUrl} onChange={(e) => setF({ ...f, ttsBridgeUrl: e.target.value })} placeholder="https://mi-tts.example.com" /></Field>
          <Field label="Token del puente"><Input type={show ? "text" : "password"} autoComplete="off" autoCapitalize="none" spellCheck={false} value={f.ttsBridgeToken} onChange={(e) => setF({ ...f, ttsBridgeToken: e.target.value })} placeholder="opcional" /></Field>
        </div>

        <div className="space-y-3 rounded-2xl border border-ink-600 bg-ink-800/60 p-3">
          <div className="text-sm font-bold">🎙️ VoiceStudio (Servidor Local / Docker)</div>
          <Field label="URL del servidor VoiceStudio" hint="puerto 3900 · o proxy de GPU en la nube"><Input type="url" inputMode="url" autoCapitalize="none" spellCheck={false} value={vs.url} onChange={(e) => vsSet({ url: e.target.value })} placeholder="http://192.168.1.50:3900" /></Field>
          <Field label="PIN / API key" hint="obligatorio fuera de localhost"><Input type={show ? "text" : "password"} autoComplete="off" autoCapitalize="none" spellCheck={false} value={vs.key} onChange={(e) => vsSet({ key: e.target.value })} placeholder="opcional" /></Field>
          <Button variant="ghost" disabled={vsBusy || !vs.url.trim()} onClick={async () => { setVsBusy(true); setVsMsg(""); const r = await checkVoiceStudio(); setVsMsg((r.ok ? "🟢 " : "🔴 ") + r.msg); setVsBusy(false); }}>🔌 Probar conexión y sincronizar voces</Button>
          <label className="block"><span className="text-xs text-zinc-400">🎤 Subir muestra para clonar voz (.wav/.mp3)</span><input type="file" accept="audio/*,.wav,.mp3" disabled={!vs.url.trim()} className="block w-full text-xs mt-1" onChange={async (e) => { const file = e.target.files?.[0]; e.target.value = ""; if (!file) return; try { const id = await uploadVoiceStudioSample(file); setStudioSettings({ voicestudioVoice: id }); setVsMsg("🎤 Voz clonada: " + id); } catch (er: any) { setVsMsg("🔴 " + String(er?.message ?? er).slice(0, 140)); } }} /></label>
          {vsMsg && <p role="status" className="text-xs text-zinc-300">{vsMsg}</p>}
        </div>

        {f.mode === "server" && (
          <Field label="URL del servidor" hint={`vacío = ${process.env.NEXT_PUBLIC_API_BASE_URL || "mismo origen"}`}>
            <Input type="url" inputMode="url" autoCapitalize="none" value={f.serverUrl} onChange={(e) => setF({ ...f, serverUrl: e.target.value })} placeholder="https://mi-app.vercel.app" />
          </Field>
        )}
        {f.mode === "server" && !isLocalMode && <p className="text-xs text-zinc-500">Con Supabase, el servidor lee tu memoria de marca desde la base de datos.</p>}

        {result && <div role="alert" className={`select-text whitespace-pre-wrap break-words rounded-xl border p-3 text-sm ${result.ok ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300" : "border-red-500/50 bg-red-500/10 text-red-300"}`}>{result.ok ? "✅ " : "❌ "}{result.msg}</div>}
        <div className="grid grid-cols-2 gap-2"><Button variant="soft" loading={testing} onClick={test}>🔌 Probar conexión</Button><Button variant="primary" onClick={save}>Guardar</Button></div>
      </div>
    </Sheet>
  );
}
