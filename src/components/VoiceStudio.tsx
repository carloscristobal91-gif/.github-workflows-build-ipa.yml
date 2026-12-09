import { useEffect, useRef, useState } from 'react';
import { Play, Pause, RotateCcw, RefreshCw, Share2, Mic, Loader2, Volume2, AlertTriangle } from 'lucide-react';
import { Btn } from './ui';
import { useApp } from '../store';
import { getProject, type MScene } from '../lib/project';
import { setSettings, useSettings, type VoiceProvider } from '../lib/settings';
import { explainError, logAdd } from '../lib/log';
import { extOf, elevenQuota, FREE_PROVIDERS, deleteClip, loadClips, saveClip, shareFile, synthesize, VOICE_LABEL, voiceReady, type VoiceClip } from '../lib/voice';
import { plan, fmtT } from '../lib/production';

function Player({ clip, onRegen, busy, onShare }: { clip: VoiceClip; onRegen: () => void; busy: boolean; onShare: () => void }) {
  const a = useRef<HTMLAudioElement | null>(null); const [url, setUrl] = useState(''); const [on, setOn] = useState(false); const [pos, setPos] = useState(0); const [dur, setDur] = useState(0);
  useEffect(() => { const u = URL.createObjectURL(clip.blob); setUrl(u); setOn(false); setPos(0); return () => URL.revokeObjectURL(u); }, [clip]);
  const toggle = () => { const el = a.current; if (!el) return; if (el.paused) el.play().catch(() => {}); else el.pause(); };
  return (
    <div className="rounded-xl bg-black/30 p-2 space-y-1.5">
      <audio ref={a} src={url} preload="metadata" onPlay={() => setOn(true)} onPause={() => setOn(false)} onEnded={() => { setOn(false); setPos(0); }} onTimeUpdate={(e) => setPos(e.currentTarget.currentTime)} onLoadedMetadata={(e) => setDur(isFinite(e.currentTarget.duration) ? e.currentTarget.duration : 0)} />
      <div className="flex items-center gap-2">
        <button onClick={toggle} className="w-11 h-11 rounded-full bg-brand grid place-items-center" aria-label={on ? 'Pausar' : 'Reproducir'}>{on ? <Pause size={18} /> : <Play size={18} />}</button>
        <button onClick={() => { const el = a.current; if (!el) return; el.currentTime = 0; el.play().catch(() => {}); }} className="w-11 h-11 rounded-full bg-ink-700 grid place-items-center" aria-label="Repetir"><RotateCcw size={17} /></button>
        <input type="range" min={0} max={dur || 1} step={0.05} value={pos} onChange={(e) => { if (a.current) a.current.currentTime = +e.target.value; }} className="flex-1" aria-label="Posición" />
        <span className="text-[11px] text-zinc-400 w-[70px] text-right">{fmtT(pos)} / {fmtT(dur)}</span>
      </div>
      <div className="flex gap-2"><Btn variant="ghost" className="!min-h-[44px] text-xs flex-1" onClick={onRegen} disabled={busy}><RefreshCw size={14} /> Regenerar</Btn><Btn variant="ghost" className="!min-h-[44px] text-xs flex-1" onClick={onShare}><Share2 size={14} /> Compartir audio</Btn></div>
      <div className="text-[10px] text-zinc-500">Guardado en este móvil · {VOICE_LABEL[clip.provider]}</div>
    </div>
  );
}

/** Generación de voz por escena y completa, con clips en IndexedDB y salidas de emergencia (alternativa gratuita / Teleprompter). */
export default function VoiceStudio({ scenes, onTeleprompter }: { scenes: MScene[]; onTeleprompter: () => void }) {
  const app = useApp(); const s = useSettings(); const prov = s.voiceProvider; const pid = getProject().id;
  const rows = plan(getProject(), scenes).scenes; const [clips, setClips] = useState<Record<string, VoiceClip>>({}); const [busy, setBusy] = useState<string | null>(null); const [err, setErr] = useState<{ msg: string; fix: string } | null>(null); const [quota, setQuota] = useState<string>('');
  const stop = useRef(false);
  useEffect(() => { let ok = true; loadClips(pid).then((l) => ok && setClips(Object.fromEntries(l.map((c) => [c.sceneId, c])))); return () => { ok = false; }; }, [pid]);
  useEffect(() => { setQuota(''); if (prov === 'eleven' && s.elevenKey) elevenQuota().then((q) => q && setQuota(`Cuota ElevenLabs: ${Math.max(0, q.left).toLocaleString('es')} / ${q.limit.toLocaleString('es')} caracteres`)); }, [prov, s.elevenKey]);
  const freeReady = FREE_PROVIDERS.find((k) => k !== prov && voiceReady(k));
  const one = async (sid: string, text: string, sceneNo: number): Promise<boolean> => {
    setBusy(sid); setErr(null);
    try { const r = await synthesize(prov, text); await saveClip(pid, sid, r.blob, r.provider, text); setClips((c) => ({ ...c, [sid]: { id: `${pid}:${sid}`, projectId: pid, sceneId: sid, blob: r.blob, mime: r.blob.type, provider: r.provider, text, createdAt: Date.now() } })); return true; }
    catch (e: any) { const x = explainError(e, VOICE_LABEL[prov]); logAdd('error', 'voz', `Locución escena ${sceneNo}: ${e?.message}`); setErr({ msg: `Escena ${sceneNo}: ${e?.message ?? x.title}`, fix: x.fix }); return false; }
    finally { setBusy(null); }
  };
  const all = async () => { stop.current = false; let n = 0; for (const r of rows) { if (stop.current) break; if (!r.narration) continue; if (!(await one(sceneIdOf(r.n), r.narration, r.n))) { app.toast(`⚠️ Se detuvo en la escena ${r.n}`); return; } n++; } if (n) app.toast(`✅ ${n} clips de voz guardados`); };
  const sceneIdOf = (n: number) => scenes[n - 1].id;
  const share = async (sid: string, n: number) => { const c = clips[sid]; if (!c) return; const r = await shareFile(c.blob, `locucion_escena_${n}.${extOf(c.mime)}`, `Locución · escena ${n}`); if (r === 'saved') app.toast('⬇️ Audio descargado'); else if (r === 'fail') app.toast('❌ No se pudo compartir'); };
  const listen = (text: string) => { try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.lang = getProject().style.lang === 'en' ? 'en-US' : 'es-ES'; u.rate = getProject().style.rate || 1; speechSynthesis.speak(u); } catch { app.toast('Este móvil no ofrece lectura local: usa el Teleprompter'); } };
  const device = prov === 'device';
  return (
    <div className="space-y-3">
      {quota && <div className="text-[11px] text-zinc-400">{quota}</div>}
      {err && (
        <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3 space-y-2" role="alert">
          <div className="flex gap-2 text-sm text-amber-200"><AlertTriangle size={18} className="shrink-0 mt-0.5" /><span>{err.msg}<br /><span className="text-[11px] text-amber-100/70">{err.fix}</span></span></div>
          <div className="flex flex-wrap gap-2">
            {freeReady && <Btn variant="soft" className="!min-h-[44px] text-xs" onClick={() => { setSettings({ voiceProvider: freeReady }); setErr(null); app.toast('Motor cambiado a ' + VOICE_LABEL[freeReady]); }}>Usar {VOICE_LABEL[freeReady]}</Btn>}
            {!freeReady && <Btn variant="soft" className="!min-h-[44px] text-xs" onClick={() => { setSettings({ voiceProvider: 'kokoro' }); setErr(null); app.toast('Configura el endpoint gratuito arriba'); }}>Configurar alternativa gratuita</Btn>}
            <Btn variant="primary" className="!min-h-[44px] text-xs" onClick={onTeleprompter}><Mic size={14} /> Abrir Teleprompter</Btn>
          </div>
        </div>)}
      {device ? (
        <div className="flex gap-2"><Btn variant="soft" className="flex-1 text-sm" onClick={() => listen(rows.map((r) => r.narration).join(' '))}><Volume2 size={16} /> Escuchar todo</Btn><Btn variant="primary" className="flex-1 text-sm" onClick={onTeleprompter}><Mic size={16} /> Teleprompter</Btn></div>
      ) : (
        <div className="flex gap-2"><Btn variant="hot" className="flex-1 text-sm" disabled={!!busy} onClick={all}>{busy ? <Loader2 size={16} className="animate-spin" /> : <Mic size={16} />} Generar locución completa</Btn>{busy && <Btn variant="danger" className="text-sm" onClick={() => { stop.current = true; }}>Parar</Btn>}</div>)}
      {rows.map((r) => { const sid = scenes[r.n - 1].id, c = clips[sid]; return (
        <div key={r.n} className="rounded-2xl bg-ink-800 border border-white/5 p-3 space-y-2">
          <div className="flex items-center text-[11px] font-bold text-brand-soft"><span className="flex-1">ESCENA {r.n}{r.title ? ' · ' + r.title : ''}</span><span>~{Math.round(r.read)} s · {r.narration.length} car.</span></div>
          <p className="text-[15px] leading-relaxed select-text">{r.narration || <em className="text-zinc-500">(sin locución)</em>}</p>
          {c && !device && <Player clip={c} busy={busy === sid} onRegen={() => one(sid, r.narration, r.n)} onShare={() => share(sid, r.n)} />}
          {device ? <Btn variant="ghost" className="!min-h-[44px] text-xs w-full" onClick={() => listen(r.narration)} disabled={!r.narration}><Volume2 size={14} /> Escuchar en el móvil</Btn>
            : !c && <Btn variant="soft" className="!min-h-[44px] text-xs w-full" disabled={!!busy || !r.narration} onClick={() => one(sid, r.narration, r.n)}>{busy === sid ? <Loader2 size={14} className="animate-spin" /> : <Mic size={14} />} Generar voz</Btn>}
        </div>); })}
      {!device && Object.keys(clips).length > 0 && <button className="text-[11px] text-zinc-500 underline min-h-[44px]" onClick={async () => { for (const id of Object.keys(clips)) await deleteClip(pid, id); setClips({}); app.toast('Clips de voz borrados de este móvil'); }}>Borrar todos los clips guardados</button>}
    </div>
  );
}
