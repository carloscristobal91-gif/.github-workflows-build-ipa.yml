import { useState } from 'react';
import { Loader2, Plug, Package } from 'lucide-react';
import { Btn, Label, Pill } from './ui';
import { setSettings, useSettings } from '../lib/settings';
import { BLENDER_ENGINE_LABEL, pingBlender, type Ping } from '../lib/blender';

/** Panel «Puente Blender 3D»: URL del servidor, motor de render y prueba de conexión (Ajustes y Paso 2). */
export default function BlenderBridge({ onExport }: { onExport?: () => void }) {
  const s = useSettings(); const [busy, setBusy] = useState(false); const [res, setRes] = useState<Ping | null>(null);
  const test = async () => { setBusy(true); setRes(null); setRes(await pingBlender()); setBusy(false); };
  return (
    <div className="space-y-2" aria-label="Puente Blender 3D">
      <Label>🧊 Puente Blender 3D</Label>
      <input value={s.blenderUrl} onChange={(e) => { setSettings({ blenderUrl: e.target.value.trim() }); setRes(null); }} placeholder="https://xxxx-8000.proxy.runpod.net" inputMode="url" autoCapitalize="off" className="w-full h-12 px-3 rounded-2xl bg-ink-700 border border-white/10 text-sm outline-none focus:border-brand" aria-label="URL del servidor Blender" />
      <div className="flex gap-2 overflow-x-auto pb-1" role="radiogroup" aria-label="Motor de render">{(['CYCLES', 'EEVEE'] as const).map((k) => <Pill key={k} on={s.blenderEngine === k} onClick={() => setSettings({ blenderEngine: k })}>{BLENDER_ENGINE_LABEL[k]}</Pill>)}</div>
      <Btn variant="soft" className="w-full" onClick={test} disabled={busy || !s.blenderUrl}>{busy ? <Loader2 size={16} className="animate-spin" /> : <Plug size={16} />} 🔌 Probar conexión con Blender</Btn>
      {res && <div role="status" className={`rounded-xl px-3 py-2 text-xs font-semibold border ${res.ok ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300' : 'bg-red-500/15 border-red-500/40 text-red-300'}`}>{res.ok ? '🟢 ' : '🔴 '}{res.msg}</div>}
      {onExport && <Btn variant="ghost" className="w-full" onClick={onExport}><Package size={16} /> 📦 Exportar paquete .json/.py para Blender</Btn>}
      <p className="text-[11px] text-zinc-500">Servidor GPU en la nube (imagen Docker <code>ai-video-studio-blender</code>, carpeta <code>blender-bridge/</code>). No requiere PC ni IP local; usa una URL pública https.</p>
    </div>
  );
}
