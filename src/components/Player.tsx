import { useEffect, useMemo, useState } from 'react';
import { Maximize2, Minimize2, X } from 'lucide-react';
import { useApp } from '../store';
import SafeVideo from './SafeVideo';

const NAMES = { hyperframes: 'Hyperframes · vista previa', animate: 'Animate · shader en vivo', ffmpeg: 'FFmpeg Skill', studio3d: 'Estudio 3D · en vivo', montage: 'Open Montage' } as const;

export default function Player() {
  const { setSlot, playing, play, tab, review } = useApp();
  const [small, setSmall] = useState(false);
  const url = useMemo(() => (playing ? URL.createObjectURL(playing.blob) : ''), [playing]);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  const [txt, setTxt] = useState('');
  useEffect(() => { if (playing?.kind === 'text') playing.blob.text().then(setTxt); }, [playing]);
  return (
    <div className={`relative bg-black shrink-0 transition-[height] duration-300 ${small ? 'h-[24dvh]' : 'h-[40dvh]'}`}>
      <div ref={setSlot} className={`absolute inset-0 flex items-center justify-center ${playing ? 'invisible' : ''}`} />
      {!playing && tab === 'ffmpeg' && <div className="absolute inset-0 grid place-items-center text-zinc-600 text-sm text-center px-8">Elige un vídeo para verlo aquí y editarlo con 41 herramientas</div>}
      {playing && (
        <div className="absolute inset-0 bg-black">
          {(playing.kind === 'video' || playing.kind === 'audio') && <video key={playing.id} src={url} controls autoPlay={!review} muted={!!review} ref={(el) => { if (el && review) el.pause(); }} loop playsInline className="w-full h-full object-contain" />}
          {playing.kind === 'image' && <img src={url} className="w-full h-full object-contain" />}
          {playing.kind === 'text' && <pre className="p-4 text-xs text-zinc-300 overflow-auto h-full whitespace-pre-wrap">{txt}</pre>}
        </div>
      )}
      <div className="absolute top-2 left-3 right-3 flex items-center justify-between pointer-events-none">
        <span className="text-[11px] font-semibold bg-black/60 backdrop-blur px-2.5 py-1 rounded-full text-zinc-200 max-w-[65%] truncate">{playing ? '▶ ' + playing.name : NAMES[tab]}</span>
        <div className="flex gap-1.5 pointer-events-auto">
          {playing && <button onClick={() => play(null)} aria-label="Volver al lienzo" className="h-9 px-3 rounded-full bg-black/60 backdrop-blur text-xs font-semibold flex items-center gap-1"><X size={14} /> Lienzo</button>}
          <button onClick={() => setSmall(!small)} aria-label="Tamaño" className="w-9 h-9 rounded-full bg-black/60 backdrop-blur grid place-items-center">{small ? <Maximize2 size={15} /> : <Minimize2 size={15} />}</button>
        </div>
      </div>
    </div>
  );
}
