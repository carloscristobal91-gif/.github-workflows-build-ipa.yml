import { useEffect, useRef, useState } from 'react';
import { Loader2, Plug, Upload } from 'lucide-react';
import { Btn, Label } from './ui';
import { setSettings, useSettings } from '../lib/settings';
import { kokoroDownloaded, loadKokoro, useKokoroState } from '../lib/kokoroLocal';
import { checkVoiceStudio, uploadVoiceStudioSample, vsEngines, vsVoices, vsReady, type VsCheck } from '../lib/voicestudio';
import { ENGINE_LABEL, KOKORO_VOICES, TTSOPEN_VOICES, bridgeBase, checkBridge, listVoices, uploadVoice, type BridgeCheck, type BridgeEngine } from '../lib/ttsEngines';
import { toneProfile, type VoiceTone } from '../lib/tones';
import { useApp } from '../store';

const inp = 'w-full h-12 px-3 rounded-2xl bg-ink-700 border border-white/10 text-sm outline-none focus:border-brand';

/** Opciones del motor elegido (voz de Kokoro, muestra de clonación, voz de TTSOpen). */
export function EngineOptions({ engine, tone, mood }: { engine: BridgeEngine; tone: VoiceTone; mood?: string }) {
  const s = useSettings(); const app = useApp(); const [voices, setVoices] = useState<string[]>([]); const [up, setUp] = useState(false); const fi = useRef<HTMLInputElement>(null); const pr = toneProfile(tone, mood);
  const refresh = () => listVoices().then(setVoices); useEffect(() => { if ((engine === 'qwen3' || engine === 'chatterbox') && bridgeBase()) refresh(); }, [engine, s.ttsBridgeUrl, s.blenderUrl]); // eslint-disable-line
  const key = engine === 'qwen3' ? 'qwenRef' : 'chatterboxRef';
  return (
    <div className="space-y-2">
      {engine === 'kokoro' && <KokoroOptions />}
      {engine === 'voicestudio' && <div><Label>Voz de VoiceStudio</Label>
        <select value={s.voicestudioVoice} onChange={(e) => setSettings({ voicestudioVoice: e.target.value })} className={inp} aria-label="Voz de VoiceStudio">{vsVoices().map((v) => <option key={v.id} value={v.id}>{v.type === 'profile' ? '🎤 ' : ''}{v.name}{v.language ? ` · ${v.language}` : ''}</option>)}</select>
        <p className="text-[11px] text-zinc-400 mt-1">{vsReady() ? 'Sincroniza las voces en Ajustes → Motores de Voz.' : 'Falta la URL del servidor (Ajustes → Motores de Voz).'} Tono → velocidad <b>{pr.speed.toFixed(2)}×</b> + prompt de estilo «{pr.instr.slice(0, 50)}…» + intensidad <b>{pr.exaggeration.toFixed(2)}</b></p></div>}
      {engine === 'ttsopen' && <div><Label>Voz de TTSOpen</Label><select value={s.ttsopenVoice} onChange={(e) => setSettings({ ttsopenVoice: e.target.value })} className={inp} aria-label="Voz de TTSOpen">{TTSOPEN_VOICES.map((v) => <option key={v} value={v}>{v}</option>)}</select></div>}
      {(engine === 'qwen3' || engine === 'chatterbox') && (
        <div><Label>Voz de referencia (clonación)</Label>
          <select value={s[key]} onChange={(e) => setSettings({ [key]: e.target.value } as any)} className={inp} aria-label="Muestra de voz de referencia"><option value="">Sin clonación (voz por defecto)</option>{voices.map((v) => <option key={v} value={v}>{v}</option>)}</select>
          <input ref={fi} type="file" accept="audio/*,.wav,.mp3" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; setUp(true); try { const n = await uploadVoice(f); await refresh(); setSettings({ [key]: n } as any); app.toast('🎤 Muestra subida: ' + n); } catch (er: any) { app.toast('❌ ' + String(er?.message ?? er).slice(0, 100)); } setUp(false); }} />
          <Btn variant="ghost" className="w-full mt-2 !min-h-[44px] text-xs" onClick={() => fi.current?.click()} disabled={up || !bridgeBase()}>{up ? <Loader2 size={15} className="animate-spin" /> : <Upload size={15} />} Subir muestra .wav/.mp3 (10–30 s de voz limpia)</Btn>
          {engine === 'chatterbox' && <p className="text-[11px] text-zinc-400 mt-1">Tono → exaggeration <b>{pr.exaggeration.toFixed(2)}</b> · cfg_weight <b>{pr.cfg.toFixed(2)}</b></p>}
          {engine === 'qwen3' && <p className="text-[11px] text-zinc-400 mt-1">Tono → instrucción de actuación: «{pr.instr.slice(0, 70)}…»</p>}
        </div>)}
    </div>
  );
}

/** Ajustes → Motores de Voz: URL/token del puente, prueba de conexión y opciones de cada motor. */
export default function TtsEnginesPanel() {
  const s = useSettings(); const [busy, setBusy] = useState(false); const [res, setRes] = useState<BridgeCheck | null>(null);
  return (
    <div className="space-y-2" aria-label="Motores de Voz">
      <Label>🎙️ Motores de Voz (TTS)</Label>
      <input value={s.ttsBridgeUrl} onChange={(e) => { setSettings({ ttsBridgeUrl: e.target.value.trim() }); setRes(null); }} placeholder={s.blenderUrl ? `Vacío = usa el servidor Blender (${s.blenderUrl.replace(/^https?:\/\//, '').slice(0, 30)})` : 'https://xxxx-8000.proxy.runpod.net (puente TTS)'} inputMode="url" autoCapitalize="off" className={inp} aria-label="URL del puente TTS" />
      <input type="password" value={s.ttsBridgeToken} onChange={(e) => setSettings({ ttsBridgeToken: e.target.value })} placeholder="Token del puente (opcional)" autoComplete="off" className={inp} aria-label="Token del puente TTS" />
      <Btn variant="soft" className="w-full" disabled={busy || !bridgeBase()} onClick={async () => { setBusy(true); setRes(null); setRes(await checkBridge()); setBusy(false); }}>{busy ? <Loader2 size={16} className="animate-spin" /> : <Plug size={16} />} 🔌 Probar puente TTS (Kokoro · Qwen3 · Chatterbox)</Btn>
      {res && <div role="status" className={`rounded-xl px-3 py-2 text-xs font-semibold border ${res.ok ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300' : 'bg-red-500/15 border-red-500/40 text-red-300'}`}>{res.ok ? '🟢 ' : '🔴 '}{res.msg}</div>}
      <VoiceStudioCard />
      <details className="rounded-xl bg-white/5 p-2"><summary className="text-xs font-bold text-zinc-300 min-h-[36px] flex items-center">TTSOpen · endpoint directo (compatible OpenAI)</summary>
        <div className="space-y-2 pt-2"><input value={s.ttsopenUrl} onChange={(e) => setSettings({ ttsopenUrl: e.target.value.trim() })} placeholder="https://… (/v1/audio/speech). Vacío = vía puente" inputMode="url" autoCapitalize="off" className={inp} aria-label="URL de TTSOpen" /><input type="password" value={s.ttsopenKey} onChange={(e) => setSettings({ ttsopenKey: e.target.value })} placeholder="API key (opcional)" autoComplete="off" className={inp} aria-label="Clave de TTSOpen" /></div></details>
      {(['kokoro', 'qwen3', 'chatterbox', 'ttsopen'] as BridgeEngine[]).map((e) => <details key={e} className="rounded-xl bg-white/5 p-2"><summary className="text-xs font-bold text-zinc-300 min-h-[36px] flex items-center">{ENGINE_LABEL[e]}</summary><div className="pt-2"><EngineOptions engine={e} tone="auto" /></div></details>)}
      <p className="text-[11px] text-zinc-500">El puente es el servidor <code>blender-bridge/</code> (imagen Docker <code>…-blender:latest-tts</code> incluye Kokoro, Qwen3-TTS y Chatterbox). Gemini TTS y la voz nativa de Android se eligen en el Paso 3.</p>
    </div>
  );
}

/** Tarjeta «VoiceStudio (Servidor Local / Docker)»: URL, prueba + sincronización de voces y clonación desde una muestra. */
export function VoiceStudioCard() {
  const s = useSettings(); const app = useApp(); const [busy, setBusy] = useState(false); const [up, setUp] = useState(false); const [res, setRes] = useState<VsCheck | null>(null); const [rt, setRt] = useState(''); const fi = useRef<HTMLInputElement>(null); const [, bump] = useState(0);
  const engines = vsEngines();
  return (
    <details className="rounded-xl bg-white/5 p-2" open={!!s.voicestudioUrl}><summary className="text-xs font-bold text-zinc-300 min-h-[36px] flex items-center">🎙️ VoiceStudio (Servidor Local / Docker)</summary>
      <div className="space-y-2 pt-2">
        <input value={s.voicestudioUrl} onChange={(e) => { setSettings({ voicestudioUrl: e.target.value.trim() }); setRes(null); }} placeholder="http://192.168.1.50:3900" inputMode="url" autoCapitalize="off" className={inp} aria-label="URL del servidor VoiceStudio" />
        <input type="password" value={s.voicestudioKey} onChange={(e) => setSettings({ voicestudioKey: e.target.value })} placeholder="PIN o API key (opcional; obligatorio fuera de localhost)" autoComplete="off" className={inp} aria-label="PIN o API key de VoiceStudio" />
        <Btn variant="soft" className="w-full" disabled={busy || !s.voicestudioUrl} onClick={async () => { setBusy(true); setRes(null); const r = await checkVoiceStudio(); setRes(r); setBusy(false); bump((n) => n + 1); }}>{busy ? <Loader2 size={16} className="animate-spin" /> : <Plug size={16} />} 🔌 Probar conexión y sincronizar voces</Btn>
        {res && <div role="status" className={`rounded-xl px-3 py-2 text-xs font-semibold border ${res.ok ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300' : 'bg-red-500/15 border-red-500/40 text-red-300'}`}>{res.ok ? '🟢 ' : '🔴 '}{res.msg}</div>}
        <div><Label>Motor de VoiceStudio</Label><select value={s.voicestudioEngine} onChange={(e) => setSettings({ voicestudioEngine: e.target.value })} className={inp} aria-label="Motor de VoiceStudio">{(engines.length ? engines : [{ id: 'omnivoice', name: 'OmniVoice', available: true, cloning: true }, { id: 'cosyvoice', name: 'CosyVoice 3', available: true, cloning: true }, { id: 'kittentts', name: 'KittenTTS', available: true, cloning: false }]).map((e) => <option key={e.id} value={e.id}>{e.name}{e.available ? '' : ' (no disponible)'}{e.cloning ? ' · clona' : ''}</option>)}</select></div>
        <EngineOptions engine="voicestudio" tone="auto" />
        <input ref={fi} type="file" accept="audio/*,.wav,.mp3" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; setUp(true); try { const id = await uploadVoiceStudioSample(f, rt.trim()); setSettings({ voicestudioVoice: id }); bump((n) => n + 1); app.toast('🎤 Voz clonada: ' + id); } catch (er: any) { app.toast('❌ ' + String(er?.message ?? er).slice(0, 110)); } setUp(false); }} />
        <input value={rt} onChange={(e) => setRt(e.target.value)} placeholder="Transcripción de la muestra (opcional, mejora la clonación)" className={inp} aria-label="Transcripción de la muestra" />
        <Btn variant="ghost" className="w-full !min-h-[44px] text-xs" onClick={() => fi.current?.click()} disabled={up || !s.voicestudioUrl}>{up ? <Loader2 size={15} className="animate-spin" /> : <Upload size={15} />} 🎤 Subir muestra para clonar voz (.wav/.mp3)</Btn>
        <p className="text-[11px] text-zinc-500">Muestra limpia de 5–15 s (máx. 20 s en OmniVoice). Las voces y motores sincronizados se guardan en el dispositivo.</p>
      </div>
    </details>
  );
}

/** Kokoro 100 % local (kokoro-js / WASM): voz, estado del modelo y servidor propio opcional. */
function KokoroOptions() {
  const s = useSettings(); const k = useKokoroState(); const app = useApp(); const dl = kokoroDownloaded();
  return (
    <div className="space-y-2"><Label>Voz de Kokoro (español)</Label>
      <select value={s.kokoroVoice} onChange={(e) => setSettings({ kokoroVoice: e.target.value })} className={inp} aria-label="Voz de Kokoro">{KOKORO_VOICES.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select>
      <p className="text-[11px] text-zinc-400">{s.kokoroUrl ? '🌐 Usando tu servidor Kokoro personalizado.' : '📱 Funciona 100 % en el móvil, sin servidor ni cuotas.'} El tono ajusta velocidad y altura.</p>
      {!s.kokoroUrl && <Btn variant="soft" className="w-full !min-h-[44px] text-xs" disabled={k.phase === 'loading'} onClick={() => loadKokoro().then(() => app.toast('✅ Voz Kokoro lista en este dispositivo')).catch((e) => app.toast('❌ ' + String(e?.message ?? e).slice(0, 110)))}>{k.phase === 'loading' ? <Loader2 size={15} className="animate-spin" /> : null} {k.phase === 'loading' ? `Descargando… ${k.pct}%` : k.phase === 'ready' || dl ? '✅ Modelo descargado · precargar' : '⬇️ Descargar modelo ahora (~90 MB, una vez)'}</Btn>}
      <details className="rounded-xl bg-white/5 p-2"><summary className="text-[11px] font-bold text-zinc-400 min-h-[32px] flex items-center">Servidor Kokoro propio (opcional)</summary>
        <input value={s.kokoroUrl} onChange={(e) => setSettings({ kokoroUrl: e.target.value.trim() })} placeholder="Vacío = Kokoro local en el móvil" inputMode="url" autoCapitalize="off" className={inp + ' mt-2'} aria-label="URL de servidor Kokoro propio" />
        <p className="text-[11px] text-zinc-500 mt-1">Solo si lo rellenas se usa un servidor externo (ruta <code>/tts/kokoro</code> del puente, con el token del puente).</p></details>
    </div>
  );
}
