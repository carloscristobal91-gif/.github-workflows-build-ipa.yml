import { useEffect, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Label, Pill } from './ui';
import { setSettings, useSettings, type FreeProvider, type VoiceProvider } from '../lib/settings';
import { ELEVEN_MODELS, FREE_INFO, FREE_PROVIDERS, VOICE_LABEL, voiceMissing, voiceReady } from '../lib/voice';
import { ELEVEN_PREMADE, premadeVoiceOr, cleanKey } from '../lib/settings';

const inp = 'w-full h-12 px-3 rounded-2xl bg-ink-700 border border-white/10 text-sm outline-none focus:border-brand';
const ORDER: VoiceProvider[] = ['eleven', 'kokoro', 'chatterbox', 'piper', 'fish', 'device'];

/** Selector «Motor de Voz» (Ajustes y Locución). `compact` oculta la configuración larga hasta pulsar «Configurar». */
export default function VoiceEngine({ compact = false }: { compact?: boolean }) {
  const s = useSettings(); const [show, setShow] = useState(false); const [open, setOpen] = useState(!compact); const p = s.voiceProvider;
  useEffect(() => { if (compact && p !== 'device' && !voiceReady(p)) setOpen(true); }, [compact, p]); // eslint-disable-line
  const setFree = (k: FreeProvider, patch: Partial<{ url: string; token: string; voice: string }>) => setSettings({ freeVoice: { ...s.freeVoice, [k]: { ...s.freeVoice[k], ...patch } } });
  return (
    <div className="space-y-2" aria-label="Motor de Voz">
      <Label right={compact ? <button onClick={() => setOpen((o) => !o)} className="min-h-[44px] px-2 text-xs font-bold text-brand-soft">{open ? 'Ocultar' : 'Configurar'}</button> : undefined}>Motor de Voz</Label>
      <div className="flex gap-2 overflow-x-auto pb-1" role="radiogroup" aria-label="Motor de voz">
        {ORDER.map((k) => <Pill key={k} on={p === k} onClick={() => setSettings({ voiceProvider: k })}>{VOICE_LABEL[k]}{k !== 'device' && !voiceReady(k) ? ' ·sin configurar' : ''}</Pill>)}
      </div>
      {p === 'device' && <p className="text-[11px] text-zinc-400">Siempre disponible, sin red ni cuota: escucha con la voz del móvil, lee, desplaza o graba tu propia voz con el Teleprompter.</p>}
      {p !== 'device' && !voiceReady(p) && <p className="text-[11px] text-amber-300">{voiceMissing(p)}</p>}
      {open && p === 'eleven' && (
        <div className="space-y-2">
          <div className="relative"><input type={show ? 'text' : 'password'} value={s.elevenKey} onChange={(e) => setSettings({ elevenKey: e.target.value })} placeholder="API key xi-… (se guarda solo en este móvil)" autoComplete="off" className={inp + ' pr-12'} aria-label="API key de ElevenLabs" /><button type="button" onClick={() => setShow((v) => !v)} className="absolute right-0 top-0 w-12 h-12 grid place-items-center text-zinc-400" aria-label="Mostrar u ocultar clave">{show ? <EyeOff size={18} /> : <Eye size={18} />}</button></div>
          <input value={s.elevenVoiceId} onChange={(e) => setSettings({ elevenVoiceId: e.target.value.trim() })} placeholder="voice_id (opcional; vacío = voz premade)" className={inp} aria-label="voice_id de ElevenLabs" />
          {!s.elevenVoiceId && <select value={premadeVoiceOr(s.elevenVoice)} onChange={(e) => setSettings({ elevenVoice: e.target.value })} className={inp} aria-label="Voz premade">{ELEVEN_PREMADE.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select>}
          <select value={s.elevenModel} onChange={(e) => setSettings({ elevenModel: e.target.value })} className={inp} aria-label="Modelo de ElevenLabs">{ELEVEN_MODELS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</select>
          <p className="text-[11px] text-zinc-500">Plan gratuito: ≈10 000 caracteres/mes y solo voces premade. Si se agota la cuota, la app te ofrece pasar a una alternativa gratuita o al Teleprompter sin perder nada.</p>
        </div>)}
      {open && FREE_PROVIDERS.includes(p as FreeProvider) && (() => { const k = p as FreeProvider, i = FREE_INFO[k], c = s.freeVoice[k]; return (
        <div className="space-y-2">
          <p className="text-[11px] text-zinc-400">{i.help}</p>
          <input value={c.url} onChange={(e) => setFree(k, { url: e.target.value.trim() })} placeholder={i.urlHint} inputMode="url" autoCapitalize="off" className={inp} aria-label={`URL del endpoint de ${i.name}`} />
          <input type="password" value={c.token} onChange={(e) => setFree(k, { token: cleanKey(e.target.value) })} placeholder={k === 'fish' ? 'API key de Fish Audio' : 'Token (opcional)'} autoComplete="off" className={inp} aria-label={`Token de ${i.name}`} />
          <input value={c.voice} onChange={(e) => setFree(k, { voice: e.target.value.trim() })} placeholder={i.voiceHint} className={inp} aria-label={`Voz de ${i.name}`} />
          <p className="text-[11px] text-zinc-500">Usa una URL pública (https) alcanzable desde Android; no hace falta PC ni IP de red local.</p>
        </div>); })()}
    </div>
  );
}
