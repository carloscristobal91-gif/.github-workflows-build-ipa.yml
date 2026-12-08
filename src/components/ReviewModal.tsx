import React, { useEffect, useMemo, useState } from 'react';
import { Check, Scissors, Undo2, Loader2, Save, Share2, AlertTriangle, Volume2, VolumeX, Film } from 'lucide-react';
import { useApp } from '../store';
import { Btn, fmtTime } from './ui';
import SafeVideo from './SafeVideo';
import { saveToGallery, shareNative, stampName, type SaveResult } from '../lib/native';
import { explainError, logAdd } from '../lib/log';
import { mediaDuration } from '../lib/recorder';
import { ext } from '../types';
import { getProject, markDone, setPhase } from '../lib/project';

/** Pantalla de Revisión y Confirmación: nada se guarda ni se comparte sin que el usuario lo confirme aquí. */
export default function ReviewModal() {
  const { review, closeReview, sendToFFmpeg, toast } = useApp();
  const url = useMemo(() => (review ? URL.createObjectURL(review.blob) : ''), [review]);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  const [name, setName] = useState(''); const [dim, setDim] = useState<{ w: number; h: number } | null>(null); const [dur, setDur] = useState(0);
  const [busy, setBusy] = useState(false); const [done, setDone] = useState<SaveResult | null>(null); const [err, setErr] = useState<ReturnType<typeof explainError> | null>(null);
  useEffect(() => {
    if (!review) return; setDone(null); setErr(null); setBusy(false); setDim(null); setDur(review.duration ?? 0);
    setName(review.kind === 'video' ? stampName() : review.name.replace(/[^\p{L}\p{N}\-_ ]+/gu, '').trim().replace(/\s+/g, '_').slice(0, 60) || 'archivo');
    if (review.kind === 'video') void mediaDuration(review.blob).then((d) => d && setDur(d));
  }, [review]);
  if (!review) return null;
  const isVideo = review.kind === 'video'; const e = ext(review.mime); const fileName = `${name.replace(/\.(mp4|webm|jpg|mp3)$/i, '') || 'video'}.${e}`;
  const bytes = review.blob.size; const mb = (bytes / 1048576).toFixed(2);
  const codec = (review.codec ?? review.mime).replace('video/', '').replace(';codecs=', ' · ').replace(/,/g, ' + ');
  const save = async (ev: React.MouseEvent) => {
    if (!ev.isTrusted) { logAdd('warn', 'guardar', 'Se ignoró un intento de guardado que no vino de un toque del usuario'); return; } // nada guarda sin un toque real
    setBusy(true); setErr(null);
    try {
      const r = isVideo ? await saveToGallery(review.blob, fileName, 'user-click', dur) : ((await shareNative(review.blob, fileName)) ? ({ via: 'share', where: 'menú de compartir' } as SaveResult) : await saveToGallery(review.blob, fileName, 'user-click'));
      setDone(r); setPhase('export', { saved: true, fileName: name }, false); markDone('export'); toast(r.via === 'gallery' ? `✅ Vídeo completo guardado en Galería: ${r.where}` : 'Elige dónde guardarlo en el menú');
    } catch (x: any) { const ex = explainError(x); logAdd('error', 'guardar', ex.title + ' · ' + ex.detail); setErr(ex); } finally { setBusy(false); }
  };
  const share = async (ev: React.MouseEvent) => {
    if (!ev.isTrusted) return; // solo por toque real del usuario
    setBusy(true); setErr(null);
    try { if (!(await shareNative(review.blob, fileName))) throw new Error('Compartir solo está disponible en la app de Android'); }
    catch (x: any) { const ex = explainError(x); logAdd('error', 'guardar', ex.title + ' · ' + ex.detail); setErr(ex); } finally { setBusy(false); }
  };
  return (
    <div className="absolute inset-0 z-[90] bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center fade-enter" role="dialog" aria-modal="true" aria-label="Revisión y confirmación">
      <div className="w-full max-h-[96%] overflow-y-auto bg-ink-900 border-t border-white/10 rounded-t-[28px] p-4 pb-6 space-y-4">
        <div className="mx-auto w-10 h-1 rounded-full bg-white/20" />
        <h2 className="text-lg font-extrabold">Revisa tu vídeo</h2>
        <div className="rounded-2xl overflow-hidden bg-black flex justify-center">
          {isVideo ? <SafeVideo key={review.id} src={url} poster={review.thumb} autoPlay loop className="max-h-[42dvh] w-full" label="Vista previa del vídeo" onMeta={(v) => { setDim({ w: v.videoWidth, h: v.videoHeight }); if (isFinite(v.duration) && v.duration > 0) setDur(v.duration); }} />
            : review.kind === 'image' ? <img src={url} className="max-h-[42dvh] object-contain" /> : <audio src={url} controls className="w-full" />}
        </div>
        <details className="rounded-2xl bg-ink-800/60 px-3 py-2"><summary className="text-xs text-zinc-400 min-h-[36px] flex items-center cursor-pointer">Detalles del archivo</summary>
        <div className="grid grid-cols-2 gap-2 text-sm mt-2">
          {([
            ['Resolución', dim ? `${dim.w} × ${dim.h} px` : review.width ? `${review.width} × ${review.height} px` : '—'],
            ['Duración', dur ? `${fmtTime(dur)} (${dur.toFixed(1)} s)` : '—'],
            ['Códec / formato', codec || e.toUpperCase()],
            ['Tamaño', `${mb} MB`],
          ] as const).map(([k, v]) => <div key={k} className="bg-ink-800 rounded-xl px-3 py-2"><div className="text-[11px] text-zinc-500">{k}</div><div className="font-bold text-[13px] break-words">{v}</div></div>)}
        </div>
        </details>
        <div className="flex items-center gap-2 text-xs text-zinc-400">
          {review.audio === 'silent' ? <><VolumeX size={14} className="text-amber-400" /> Pista de audio silenciosa (esta herramienta no genera sonido)</> : <><Volume2 size={14} className="text-emerald-400" /> Con audio</>}
          <span className="ml-auto">{bytes.toLocaleString('es-ES')} bytes</span>
        </div>
        <div>
          <label className="text-[11px] font-bold tracking-wider text-zinc-400 uppercase">Nombre del archivo</label>
          <div className="flex gap-2 mt-1"><input value={name} onChange={(ev) => setName(ev.target.value)} className="flex-1 min-w-0 h-12 px-3 rounded-2xl bg-ink-700 border border-white/10 outline-none focus:border-brand text-base" /><span className="h-12 px-3 rounded-2xl bg-ink-800 grid place-items-center text-sm text-zinc-400">.{e}</span></div>
        </div>
        {err && <div className="rounded-2xl border border-red-500/40 bg-red-500/10 p-3 text-sm space-y-1"><div className="font-bold text-red-300 flex gap-2"><AlertTriangle size={16} className="mt-0.5 shrink-0" />{err.title}</div><div className="text-xs text-zinc-300">{err.fix}</div><div className="text-[11px] text-zinc-500 break-all">{err.detail}</div></div>}
        {done ? (
          <div className="space-y-3">
            <div className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-sm"><div className="font-bold text-emerald-300 flex gap-2 items-center"><Check size={18} /> {done.via === 'gallery' ? 'Vídeo completo guardado en Galería' : 'Menú de compartir abierto'}</div>
              <div className="text-xs text-zinc-300 mt-1">{done.via === 'gallery' ? `${done.where} · Ya puedes verlo en la app Galería/Fotos.` : done.note ?? done.where}</div></div>
            <Btn variant="soft" className="w-full min-h-[52px]" onClick={share} disabled={busy}><Share2 size={18} /> Compartir vídeo</Btn>
            <Btn variant="primary" className="w-full min-h-[52px]" onClick={closeReview}>Editar o crear otro</Btn>
          </div>
        ) : (
          <div className="space-y-2">
            {review.source === 'montage' && (getProject().concept.scope === 'chapters' || getProject().concept.focus === 'historia' || getProject().concept.focus === 'ficcion') && <Btn variant="soft" className="w-full min-h-[52px]" onClick={() => window.dispatchEvent(new Event('avs:continue-story'))}>➕ Continuar Parte {(getProject().concept.part || 1) + 1} (Siguiente capítulo)</Btn>}
            <Btn variant="hot" className="w-full min-h-[56px] text-base" onClick={save} disabled={busy}>{busy ? <Loader2 className="animate-spin" size={19} /> : <Save size={19} />} Guardar en galería</Btn>
            <Btn variant="soft" className="w-full min-h-[52px]" onClick={share} disabled={busy}><Share2 size={18} /> Compartir vídeo</Btn>
            {isVideo && review.source !== 'montage' && <Btn variant="soft" className="w-full min-h-[52px]" onClick={() => { const it = review; closeReview(); window.dispatchEvent(new CustomEvent('avs:use-in-montage', { detail: it })); }}><Film size={18} /> Usar en Montage</Btn>}
            <Btn variant="ghost" className="w-full min-h-[52px]" onClick={closeReview} disabled={busy}><Undo2 size={18} /> Editar o crear otro</Btn>
            <p className="text-[11px] text-zinc-500 text-center">Nada se guarda en tu teléfono hasta que pulses «Guardar en galería».</p>
          </div>
        )}
      </div>
    </div>
  );
}
