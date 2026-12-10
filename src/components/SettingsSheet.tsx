import { useState } from 'react';
import { Eye, EyeOff, KeyRound, Cloud, HardDrive, Trash2, ShieldCheck } from 'lucide-react';
import { BottomSheet, Btn, Card, Label, Pill } from './ui';
import { FAL_VIDEO_PRESETS, REP_VIDEO_PRESETS } from '../lib/providers';
import { GRADES } from '../lib/compose';
import { useApp } from '../store';
import { cleanKey, ELEVEN_DEFAULT, ELEVEN_PREMADE, premadeVoiceOr, setSettings, useSettings } from '../lib/settings';
import VoiceEngine from './VoiceEngine';
import BlenderBridge from './BlenderBridge';
import TtsEnginesPanel from './TtsEnginesPanel';
import { pingLLM, useAiStatus } from '../lib/apiClient';

function KeyField({ label, k, hint, placeholder }: { label: string; k: 'geminiKey' | 'openaiKey' | 'falKey' | 'elevenKey' | 'replicateKey' | 'pexelsKey' | 'pixabayKey'; hint: string; placeholder: string }) {
  const s = useSettings(); const [show, setShow] = useState(false);
  const aiStatus = useAiStatus();
  const llm = k === 'geminiKey' ? 'gemini' : k === 'openaiKey' ? 'openai' : null;
  const [busy, setBusy] = useState(false); const [res, setRes] = useState<{ ok: boolean; text: string } | null>(null);
  const probe = async () => {
    if (!llm) return; setBusy(true); setRes(null);
    try { const r = await pingLLM(llm); setRes({ ok: true, text: `✅ Conexión correcta · ${r.model} respondió «${r.reply}» en ${(r.ms / 1000).toFixed(1)} s` }); }
    catch (e: any) { setRes({ ok: false, text: '❌ ' + String(e?.message ?? e) }); }
    setBusy(false);
  };
  return (
    <div>
      <Label right={s[k] ? <span className="text-[11px] text-emerald-400 font-bold">● guardada</span> : undefined}>{label}</Label>
      <div className="flex gap-2">
        <input value={s[k]} onChange={(e) => { setRes(null); setSettings({ [k]: cleanKey(e.target.value) }); }} type={show ? 'text' : 'password'} placeholder={placeholder} autoCapitalize="off" autoCorrect="off" spellCheck={false}
          className="flex-1 min-w-0 h-12 px-3 rounded-2xl bg-ink-700 border border-white/10 outline-none focus:border-brand text-sm" />
        <button onClick={() => setShow(!show)} className="w-12 h-12 rounded-2xl bg-ink-700 grid place-items-center text-zinc-300">{show ? <EyeOff size={18} /> : <Eye size={18} />}</button>
      </div>
      {s[k] && <p className="text-[11px] text-zinc-500 mt-1">Guardada: {s[k].length} caracteres · termina en …{s[k].slice(-4)}</p>}
      {llm && <button onClick={probe} disabled={busy || !s[k]} className="mt-2 w-full min-h-[48px] rounded-2xl bg-ink-700 border border-white/10 text-sm font-semibold text-zinc-100 disabled:opacity-40 flex items-center justify-center gap-2"><KeyRound size={16} />{busy ? 'Probando…' : 'Probar conexión IA'}</button>}
      {busy && aiStatus && <p role="status" className="mt-2 text-[11px] text-amber-300">{aiStatus}</p>}
      {res && <p role="status" className={`mt-2 text-xs leading-relaxed rounded-xl px-3 py-2 break-words ${res.ok ? 'bg-emerald-500/15 text-emerald-300' : 'bg-red-500/15 text-red-300'}`}>{res.text}</p>}
      <p className="text-[11px] text-zinc-500 mt-1">{hint}</p>
    </div>
  );
}
export default function SettingsSheet() {
  const { settingsOpen, setSettingsOpen, toast } = useApp();
  const s = useSettings();
  return (
    <BottomSheet open={settingsOpen} onClose={() => setSettingsOpen(false)} title="Ajustes · BYOK" tall>
      <div className="space-y-5 pb-6">
        <div className="grid grid-cols-2 gap-2 p-1 bg-ink-800 rounded-2xl">
          {([['local', 'Modo Local / Gratis', HardDrive], ['cloud', 'Modo API Cloud', Cloud]] as const).map(([m, l, I]) => (
            <button key={m} onClick={() => setSettings({ mode: m })} className={`min-h-[52px] rounded-xl font-semibold text-sm flex items-center justify-center gap-2 ${s.mode === m ? 'bg-brand text-white' : 'text-zinc-400'}`}><I size={17} />{l}</button>
          ))}
        </div>
        <Card className="text-sm text-zinc-300 space-y-1.5">
          <div className="flex gap-2 items-center font-bold"><ShieldCheck size={18} className="text-emerald-400" /> Tus claves nunca salen del teléfono</div>
          <p className="text-xs text-zinc-400 leading-relaxed">Se guardan solo en el <code>localStorage</code> de este navegador y se envían únicamente al proveedor correspondiente mediante <code>fetch</code> directo. No hay backend. {s.mode === 'local' ? <b className="text-amber-300">Modo Local activo: no se hace ninguna llamada a la red; el guion, la escena 3D y los subtítulos usan generadores locales.</b> : <b className="text-emerald-300">Modo Cloud activo: las herramientas usan tus APIs si hay clave.</b>}</p>
        </Card>
        <KeyField label="Google Gemini" k="geminiKey" placeholder="AIza…" hint="Guion, escenas 3D, composición, asistente y transcripción (Gemini 3.5 Flash-Lite)." />
        <KeyField label="OpenAI" k="openaiKey" placeholder="sk-…" hint="LLM (gpt-4o-mini), Whisper (subtítulos) y TTS." />
        <div className="text-[11px] font-bold tracking-wider text-zinc-400 uppercase pt-1">Vídeo real gratuito (Nivel 2)</div>
        <KeyField label="Pexels (gratis)" k="pexelsKey" placeholder="clave de pexels.com/api" hint="Clips de vídeo HD reales (9:16 / 16:9) y fotos para cada escena de Open Montage e Hyperframes." />
        <KeyField label="Pixabay (gratis)" k="pixabayKey" placeholder="clave de pixabay.com/api/docs" hint="Alternativa/respaldo a Pexels: vídeos y fotos libres." />
        <div className="text-[11px] font-bold tracking-wider text-zinc-400 uppercase pt-1">Generación IA fotorrealista (Nivel 1)</div>
        <KeyField label="Fal.ai" k="falKey" placeholder="fal key id:secret" hint="Text-to-video / image-to-video (Kling, Wan 2.1, Luma) y Flux; cola con progreso en vivo." />
        <KeyField label="Replicate" k="replicateKey" placeholder="r8_…" hint="Alternativa a Fal. En la app Android se llama con el cliente nativo (sin CORS)." />
        <div><Label>Proveedor IA activo</Label><div className="flex gap-2"><Pill on={s.aiProvider === 'fal'} onClick={() => setSettings({ aiProvider: 'fal' })} className="flex-1">Fal.ai</Pill><Pill on={s.aiProvider === 'replicate'} onClick={() => setSettings({ aiProvider: 'replicate' })} className="flex-1">Replicate</Pill></div></div>
        <div><Label>Método de generación</Label><div className="flex gap-2"><Pill on={s.aiMode === 't2v'} onClick={() => setSettings({ aiMode: 't2v' })} className="flex-1">Texto → vídeo</Pill><Pill on={s.aiMode === 'i2v'} onClick={() => setSettings({ aiMode: 'i2v' })} className="flex-1">Flux → imagen → vídeo</Pill></div></div>
        <div><Label>Modelo de vídeo</Label>
          <div className="flex gap-2 overflow-x-auto pb-1">{s.aiProvider === 'fal' ? FAL_VIDEO_PRESETS.map((m) => <Pill key={m.label} on={s.falVideoModel === m.t2v} onClick={() => setSettings({ falVideoModel: m.t2v, falI2VModel: m.i2v })}>{m.label}</Pill>) : REP_VIDEO_PRESETS.map((m) => <Pill key={m.label} on={s.repVideoModel === m.model} onClick={() => setSettings({ repVideoModel: m.model })}>{m.label}</Pill>)}</div>
          <input value={s.aiProvider === 'fal' ? s.falVideoModel : s.repVideoModel} onChange={(e) => setSettings(s.aiProvider === 'fal' ? { falVideoModel: e.target.value.trim() } : { repVideoModel: e.target.value.trim() })} className="w-full h-12 px-3 rounded-2xl bg-ink-700 border border-white/10 text-xs outline-none" aria-label="ID del modelo" />
          {s.aiProvider === 'fal' && <input value={s.falI2VModel} onChange={(e) => setSettings({ falI2VModel: e.target.value.trim() })} className="w-full h-12 mt-2 px-3 rounded-2xl bg-ink-700 border border-white/10 text-xs outline-none" aria-label="Modelo image-to-video" />}
          <p className="text-[11px] text-zinc-500 mt-1">Los IDs son editables: pega cualquier modelo del catálogo del proveedor. Cada clip consume créditos.</p></div>
        <div><Label>Origen del metraje</Label><div className="flex gap-2 overflow-x-auto">{([['auto', 'Automático'], ['ai', 'Solo IA'], ['pexels', 'Pexels'], ['pixabay', 'Pixabay'], ['local', 'Local']] as const).map(([k, l]) => <Pill key={k} on={s.footage === k} onClick={() => setSettings({ footage: k })}>{l}</Pill>)}</div>
          <p className="text-[11px] text-zinc-500 mt-1">Automático: IA (si hay clave) → Pexels → Pixabay → gráficos locales. Requiere Modo API Cloud.</p></div>
        <div><Label>Color grading por defecto</Label><div className="flex gap-2 overflow-x-auto">{GRADES.map((g) => <Pill key={g.id} on={s.grade === g.id} onClick={() => setSettings({ grade: g.id })}>{g.label}</Pill>)}</div></div>
        <KeyField label="ElevenLabs" k="elevenKey" placeholder="xi-…" hint="Voz en off premium en Open Montage." />
        <Card className="!p-3"><VoiceEngine /></Card>
        <Card className="!p-3"><TtsEnginesPanel /></Card>
        <Card className="!p-3"><BlenderBridge /></Card>
        <div>
          <Label>Voz de ElevenLabs (gratuitas · premade)</Label>
          <select value={premadeVoiceOr(s.elevenVoice)} onChange={(e) => setSettings({ elevenVoice: e.target.value })} className="w-full h-12 px-3 rounded-2xl bg-ink-700 border border-white/10 text-sm outline-none">{ELEVEN_PREMADE.map((v) => <option key={v.id} value={v.id}>{v.name} ({v.desc}){v.id === ELEVEN_DEFAULT ? ' · por defecto' : ''}</option>)}</select>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div><Label>Modelo Gemini</Label><input value={s.geminiModel} onChange={(e) => setSettings({ geminiModel: e.target.value.trim() })} className="w-full h-12 px-3 rounded-2xl bg-ink-700 border border-white/10 text-sm outline-none" /></div>
          <div className="col-span-2"><Label>Modelo de voz Gemini (TTS)</Label><input value={s.geminiTtsModel} onChange={(e) => setSettings({ geminiTtsModel: e.target.value.trim() })} className="w-full h-12 px-3 rounded-2xl bg-ink-700 border border-white/10 text-sm outline-none" /></div>
          <div><Label>Modelo OpenAI</Label><input value={s.openaiModel} onChange={(e) => setSettings({ openaiModel: e.target.value.trim() })} className="w-full h-12 px-3 rounded-2xl bg-ink-700 border border-white/10 text-sm outline-none" /></div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2 -mb-1"><Label>IA para «Analizar idea»</Label><div className="flex gap-2">{(['auto', 'gemini', 'openai'] as const).map((p) => <Pill key={p} on={s.llmProvider === p} onClick={() => setSettings({ llmProvider: p })}>{p === 'auto' ? 'Auto' : p === 'gemini' ? 'Gemini' : 'OpenAI'}</Pill>)}</div><p className="text-[11px] text-zinc-500 mt-1">Si hay clave, «Analizar idea» llama siempre a la API (también en modo Local).</p></div>
          <Btn variant="danger" onClick={() => { setSettings({ geminiKey: '', openaiKey: '', falKey: '', elevenKey: '', replicateKey: '', pexelsKey: '', pixabayKey: '' }); setSettings({ freeVoice: Object.fromEntries(Object.entries(s.freeVoice).map(([k, v]) => [k, { ...v, token: '' }])) as typeof s.freeVoice }); toast('Claves borradas'); }}><Trash2 size={17} />Borrar claves</Btn>
        </div>
        <p className="text-[11px] text-zinc-500">Nota: Replicate no permite CORS desde navegadores web; en la app Android funciona con el cliente HTTP nativo. Los errores de cada proveedor aparecen traducidos en el «Registro técnico» de cada herramienta.</p>
      </div>
    </BottomSheet>
  );
}
