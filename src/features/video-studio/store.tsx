import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { loadVideos, saveVideo, dbDel } from './lib/db';
import { mediaDuration, thumbOf, lastRecording } from './lib/recorder';
import { uid, type VideoItem, type ToolId } from './types';

interface Ctx {
  tab: ToolId; setTab: (t: ToolId) => void;
  slot: HTMLDivElement | null; setSlot: (e: HTMLDivElement | null) => void;
  playing: VideoItem | null; play: (v: VideoItem | null) => void;
  videos: VideoItem[]; ready: boolean;
  addVideo: (v: { blob: Blob; name: string; source: VideoItem['source']; kind?: VideoItem['kind']; cmd?: string; duration?: number; silent?: boolean }) => Promise<VideoItem>;
  removeVideo: (id: string) => Promise<void>;
  review: VideoItem | null; openReview: (v: VideoItem) => void; closeReview: () => void;
  ffInput: VideoItem | null; setFfInput: (v: VideoItem | null) => void; sendToFFmpeg: (v: VideoItem) => void;
  toast: (m: string) => void; toastMsg: string;
  settingsOpen: boolean; setSettingsOpen: (b: boolean) => void;
  galleryOpen: boolean; setGalleryOpen: (b: boolean) => void;
  chatOpen: boolean; setChatOpen: (b: boolean) => void;
  samplesOpen: boolean; setSamplesOpen: (b: boolean) => void;
  pick: (kinds?: VideoItem['kind'][]) => Promise<VideoItem | null>;
  picker: { kinds?: VideoItem['kind'][]; resolve: (v: VideoItem | null) => void } | null; closePicker: (v: VideoItem | null) => void;
  setBusy: (id: ToolId, b: boolean) => void; busy: Partial<Record<ToolId, boolean>>;
}
const C = createContext<Ctx>(null as any);
export const useApp = () => useContext(C);

export function AppProvider({ children, initialTab = 'hyperframes' }: { children: ReactNode; initialTab?: ToolId }) {
  const [tab, setTab] = useState<ToolId>(initialTab);
  const [slot, setSlot] = useState<HTMLDivElement | null>(null);
  const [playing, play] = useState<VideoItem | null>(null);
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [ready, setReady] = useState(false);
  const [review, setReview] = useState<VideoItem | null>(null);
  const [ffInput, setFfInput] = useState<VideoItem | null>(null);
  const [toastMsg, setToastMsg] = useState('');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [samplesOpen, setSamplesOpen] = useState(false);
  const [picker, setPicker] = useState<Ctx['picker']>(null);
  const [busy, setBusyState] = useState<Partial<Record<ToolId, boolean>>>({});
  const tt = useRef<number>(0);

  useEffect(() => { loadVideos().then((v) => { setVideos(v); setReady(true); }).catch(() => setReady(true)); }, []);
  const toast = useCallback((m: string) => { setToastMsg(m); clearTimeout(tt.current); tt.current = window.setTimeout(() => setToastMsg(''), 3200); }, []);
  const addVideo: Ctx['addVideo'] = useCallback(async (v) => {
    const kind = v.kind ?? (v.blob.type.startsWith('audio') ? 'audio' : v.blob.type.startsWith('image') ? 'image' : v.blob.type.startsWith('text') ? 'text' : 'video');
    const item: VideoItem = {
      id: uid(), name: v.name, source: v.source, blob: v.blob, mime: v.blob.type || 'video/webm', kind, createdAt: Date.now(), cmd: v.cmd,
      duration: v.duration ?? (kind === 'video' || kind === 'audio' ? await mediaDuration(v.blob) : undefined), thumb: await thumbOf(v.blob, kind),
    };
    const fromRec = kind === 'video' && v.source !== 'upload' && v.source !== 'ffmpeg';
    if (fromRec && lastRecording.mime) { item.codec = lastRecording.mime; item.audio = lastRecording.audio; item.width = lastRecording.w; item.height = lastRecording.h; }
    setVideos((p) => [item, ...p]);
    saveVideo(item).catch(() => toast('No se pudo guardar en IndexedDB (¿almacenamiento lleno?)'));
    // Nunca se guarda ni se comparte solo: al terminar un render se abre la pantalla de revisión y confirmación.
    if (!v.silent && fromRec) setReview(item);
    return item;
  }, [toast]);
  const removeVideo = useCallback(async (id: string) => { setVideos((p) => p.filter((x) => x.id !== id)); setReview((l) => (l?.id === id ? null : l)); play((p) => (p?.id === id ? null : p)); setFfInput((p) => (p?.id === id ? null : p)); await dbDel('videos', id); }, []);
  const sendToFFmpeg = useCallback((v: VideoItem) => { setFfInput(v); setTab('ffmpeg'); setReview(null); setGalleryOpen(false); toast('Clip listo en FFmpeg Skill'); }, [toast]);
  const pick: Ctx['pick'] = useCallback((kinds) => new Promise((resolve) => { setPicker({ kinds, resolve }); setGalleryOpen(true); }), []);
  const closePicker = useCallback((v: VideoItem | null) => { setPicker((p) => { p?.resolve(v); return null; }); setGalleryOpen(false); }, []);
  const setBusy = useCallback((id: ToolId, b: boolean) => setBusyState((p) => ({ ...p, [id]: b })), []);

  const value = useMemo<Ctx>(() => ({
    tab, setTab, slot, setSlot, playing, play, videos, ready, addVideo, removeVideo, review, openReview: setReview, closeReview: () => setReview(null), ffInput, setFfInput, sendToFFmpeg,
    toast, toastMsg, settingsOpen, setSettingsOpen, galleryOpen, setGalleryOpen, chatOpen, setChatOpen, samplesOpen, setSamplesOpen, pick, picker, closePicker, setBusy, busy,
  }), [tab, slot, playing, videos, ready, addVideo, removeVideo, review, ffInput, sendToFFmpeg, toast, toastMsg, settingsOpen, galleryOpen, chatOpen, samplesOpen, pick, picker, closePicker, setBusy, busy]);
  return <C.Provider value={value}>{children}</C.Provider>;
}
