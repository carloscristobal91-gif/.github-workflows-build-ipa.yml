import { useEffect, useState } from 'react';
import { Play, Scissors, Download, Share2, Trash2, Film, Music, Image as Img, FileText, HardDriveDownload } from 'lucide-react';
import { BottomSheet, fmtTime } from './ui';
import { useApp } from '../store';
import { download, shareOrDownload } from '../lib/recorder';
import { ext, type VideoItem } from '../types';

const ICON = { video: Film, audio: Music, image: Img, text: FileText } as const;
export default function GallerySheet() {
  const { galleryOpen, setGalleryOpen, videos, play, sendToFFmpeg, removeVideo, picker, closePicker, toast } = useApp();
  const [usage, setUsage] = useState('');
  useEffect(() => { if (galleryOpen) navigator.storage?.estimate?.().then((e) => setUsage(`${((e.usage ?? 0) / 1e6).toFixed(0)} MB usados`)).catch(() => {}); }, [galleryOpen, videos.length]);
  const list = picker?.kinds ? videos.filter((v) => picker.kinds!.includes(v.kind)) : videos;
  const close = () => (picker ? closePicker(null) : setGalleryOpen(false));
  const fname = (v: VideoItem) => `${v.name.replace(/[^\w\-]+/g, '_')}.${ext(v.mime)}`;
  return (
    <BottomSheet open={galleryOpen} onClose={close} title={picker ? 'Elige un clip' : 'Galería interna'} tall>
      <p className="text-xs text-zinc-500 mb-3 flex items-center gap-1"><HardDriveDownload size={13} /> Guardado en IndexedDB de tu teléfono · {usage}</p>
      {!list.length && <div className="text-center text-zinc-500 py-16 text-sm">Aún no hay clips.<br />Crea uno en cualquiera de las 5 herramientas.</div>}
      <div className="grid grid-cols-2 gap-3 pb-4">
        {list.map((v) => {
          const I = ICON[v.kind];
          return (
            <div key={v.id} className="bg-ink-800 rounded-2xl overflow-hidden border border-white/5">
              <button className="relative w-full aspect-[3/4] bg-black grid place-items-center" onClick={() => { if (picker) return closePicker(v); play(v); setGalleryOpen(false); }}>
                {v.thumb ? <img src={v.thumb} className="w-full h-full object-cover" /> : <I size={36} className="text-zinc-600" />}
                <span className="absolute bottom-1.5 left-1.5 text-[10px] font-bold bg-black/70 px-1.5 py-0.5 rounded">{v.duration ? fmtTime(v.duration) : ext(v.mime).toUpperCase()}</span>
                <span className="absolute top-1.5 left-1.5 text-[10px] font-bold bg-brand/80 px-1.5 py-0.5 rounded capitalize">{v.source}</span>
                {!picker && <span className="absolute inset-0 grid place-items-center opacity-0 active:opacity-100"><Play size={34} /></span>}
              </button>
              <div className="px-2.5 pt-2 text-xs font-semibold truncate">{v.name}</div>
              {!picker && (
                <div className="grid grid-cols-4 gap-1 p-1.5">
                  {v.kind === 'video' && <button onClick={() => sendToFFmpeg(v)} className="h-11 rounded-xl bg-brand/20 text-brand-soft grid place-items-center" aria-label="Enviar a FFmpeg"><Scissors size={17} /></button>}
                  <button onClick={() => download(v.blob, fname(v))} className="h-11 rounded-xl bg-ink-700 grid place-items-center" aria-label="Descargar"><Download size={17} /></button>
                  <button onClick={async () => toast((await shareOrDownload(v.blob, fname(v))) === 'shared' ? 'Compartido' : 'Descargado')} className="h-11 rounded-xl bg-ink-700 grid place-items-center" aria-label="Compartir"><Share2 size={17} /></button>
                  <button onClick={() => removeVideo(v.id)} className="h-11 rounded-xl bg-red-950/60 text-red-400 grid place-items-center" aria-label="Borrar"><Trash2 size={17} /></button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </BottomSheet>
  );
}
