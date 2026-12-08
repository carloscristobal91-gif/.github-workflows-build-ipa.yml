import { useState } from 'react';
import { Eye, EyeOff, KeyRound, Cloud, HardDrive, Trash2, ShieldCheck } from 'lucide-react';
import { BottomSheet, Btn, Card, Label } from './ui';
import { useApp } from '../store';
import { setSettings, useSettings } from '../lib/settings';
import { llmJSON } from '../lib/apiClient';

function KeyField({ label, k, hint, placeholder }: { label: string; k: 'geminiKey' | 'openaiKey' | 'falKey' | 'elevenKey'; hint: string; placeholder: string }) {
  const s = useSettings(); const [show, setShow] = useState(false);
  return (
    <div>
      <Label right={s[k] ? <span className="text-[11px] text-emerald-400 font-bold">● guardada</span> : undefined}>{label}</Label>
      <div className="flex gap-2">
        <input value={s[k]} onChange={(e) => setSettings({ [k]: e.target.value.trim() })} type={show ? 'text' : 'password'} placeholder={placeholder} autoCapitalize="off" autoCorrect="off" spellCheck={false}
          className="flex-1 min-w-0 h-12 px-3 rounded-2xl bg-ink-700 border border-white/10 outline-none focus:border-brand text-sm" />
        <button onClick={() => setShow(!show)} className="w-12 h-12 rounded-2xl bg-ink-700 grid place-items-center text-zinc-300">{show ? <EyeOff size={18} /> : <Eye size={18} />}</button>
      </div>
      <p className="text-[11px] text-zinc-500 mt-1">{hint}</p>
    </div>
  );
}
export default function SettingsSheet() {
  const { settingsOpen, setSettingsOpen, toast } = useApp();
  const s = useSettings(); const [testing, setTesting] = useState(false);
  const test = async () => { setTesting(true); try { const r = await llmJSON('Responde SOLO con JSON {"ok":true,"msg":"hola"}', 'ping'); toast('✅ LLM responde: ' + (r.msg ?? 'ok')); } catch (e: any) { toast('❌ ' + String(e.message).slice(0, 110)); } setTesting(false); };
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
        <KeyField label="Google Gemini" k="geminiKey" placeholder="AIza…" hint="Guion, escenas 3D, composición, asistente y transcripción (Gemini 2.x)." />
        <KeyField label="OpenAI" k="openaiKey" placeholder="sk-…" hint="LLM (gpt-4o-mini), Whisper (subtítulos) y TTS." />
        <KeyField label="Fal.ai" k="falKey" placeholder="fal key id:secret" hint="Animate: estilizado IA de alta calidad (fotograma clave, FLUX img2img)." />
        <KeyField label="ElevenLabs" k="elevenKey" placeholder="xi-…" hint="Voz en off premium en Open Montage." />
        <div>
          <Label>ID de voz ElevenLabs</Label>
          <input value={s.elevenVoice} onChange={(e) => setSettings({ elevenVoice: e.target.value.trim() })} className="w-full h-12 px-3 rounded-2xl bg-ink-700 border border-white/10 text-sm outline-none" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div><Label>Modelo Gemini</Label><input value={s.geminiModel} onChange={(e) => setSettings({ geminiModel: e.target.value.trim() })} className="w-full h-12 px-3 rounded-2xl bg-ink-700 border border-white/10 text-sm outline-none" /></div>
          <div><Label>Modelo OpenAI</Label><input value={s.openaiModel} onChange={(e) => setSettings({ openaiModel: e.target.value.trim() })} className="w-full h-12 px-3 rounded-2xl bg-ink-700 border border-white/10 text-sm outline-none" /></div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Btn variant="soft" onClick={test} disabled={testing || (!s.geminiKey && !s.openaiKey)}><KeyRound size={17} />{testing ? 'Probando…' : 'Probar LLM'}</Btn>
          <Btn variant="danger" onClick={() => { setSettings({ geminiKey: '', openaiKey: '', falKey: '', elevenKey: '' }); toast('Claves borradas'); }}><Trash2 size={17} />Borrar claves</Btn>
        </div>
        <p className="text-[11px] text-zinc-500">Nota: Replicate no permite llamadas directas desde el navegador (CORS), por eso Animate usa Fal.ai. Algunos proveedores pueden requerir que actives CORS/clave restringida por dominio.</p>
      </div>
    </BottomSheet>
  );
}
