import { useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, RefreshCw, VideoOff } from 'lucide-react';

/** <video> robusto para Android WebView: controls, playsInline, preload=metadata, poster, onLoadedData/onError explícitos y reintento. Nunca deja un reproductor negro roto. */
export default function SafeVideo({ src, poster, className = '', autoPlay = false, loop = false, muted = false, onMeta, label }: { src: string; poster?: string; className?: string; autoPlay?: boolean; loop?: boolean; muted?: boolean; onMeta?: (v: HTMLVideoElement) => void; label?: string }) {
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading'); const [n, setN] = useState(0); const [msg, setMsg] = useState(''); const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => { setState('loading'); setMsg(''); }, [src, n]);
  useEffect(() => { if (state !== 'loading') return; const t = setTimeout(() => { if (ref.current && ref.current.readyState < 2) { setState('error'); setMsg('El vídeo tardó demasiado en cargar.'); } }, 15000); return () => clearTimeout(t); }, [state, src, n]);
  const MEDIA = ['', 'carga cancelada', 'error de red', 'no se pudo decodificar el códec', 'formato no soportado'];
  return (
    <div className={`relative bg-black ${className}`}>
      <video ref={ref} key={`${src}|${n}`} src={src} poster={poster} controls playsInline preload="metadata" autoPlay={autoPlay} loop={loop} muted={muted} aria-label={label}
        className="w-full h-full object-contain" onLoadedData={() => setState('ready')} onLoadedMetadata={(e) => onMeta?.(e.currentTarget)}
        onError={(e) => { setState('error'); setMsg(MEDIA[e.currentTarget.error?.code ?? 0] || 'error desconocido'); }} />
      {state === 'loading' && <div className="absolute inset-0 grid place-items-center pointer-events-none"><Loader2 className="animate-spin text-white/70" size={28} /></div>}
      {state === 'error' && (
        <div className="absolute inset-0 bg-black/85 grid place-items-center p-4 text-center">
          <div className="space-y-2"><VideoOff className="mx-auto text-red-400" size={28} /><p className="text-sm font-semibold">No se pudo reproducir</p><p className="text-[11px] text-zinc-400">{msg}</p>
            <button onClick={() => setN((x) => x + 1)} className="min-h-[44px] px-4 rounded-full bg-brand text-sm font-bold inline-flex items-center gap-2"><RefreshCw size={15} /> Reintentar</button></div>
        </div>
      )}
    </div>
  );
}

/** SafeVideo a partir de un Blob: crea y libera la blob URL correctamente. */
export function BlobVideo({ blob, ...p }: { blob: Blob; poster?: string; className?: string; label?: string }) {
  const url = useMemo(() => URL.createObjectURL(blob), [blob]); useEffect(() => () => URL.revokeObjectURL(url), [url]);
  return <SafeVideo src={url} {...p} />;
}
