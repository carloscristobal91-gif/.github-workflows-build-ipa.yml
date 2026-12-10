"use client";
import KokoroDownloadBar from './components/KokoroDownloadBar';
import { useEffect, useRef } from 'react';
import { ChevronLeft, FlaskConical, Paperclip, Copy } from 'lucide-react';
import { Settings, GalerIcon, Sparkles } from './icons';
import { AppProvider, useApp } from './store';
import Player from './components/Player';
import BottomNav from './components/BottomNav';
import SettingsSheet from './components/SettingsSheet';
import GallerySheet from './components/GallerySheet';
import ChatSheet from './components/ChatSheet';
import ReviewModal from './components/ReviewModal';
import SamplesSheet from './components/SamplesSheet';
import Hyperframes from './tools/Hyperframes';
import Animate from './tools/Animate';
import FFmpegSkill from './tools/FFmpegSkill';
import Studio3D from './tools/Studio3D';
import Montage from './tools/Montage';
import ErrorBoundary from './components/ErrorBoundary';
import { useSettings } from './lib/settings';
import { pushBackHandler } from '@/lib/native';
import type { ToolId } from './types';
import './video-studio.css';

const TOOLS: [ToolId, typeof Hyperframes][] = [['hyperframes', Hyperframes], ['animate', Animate], ['ffmpeg', FFmpegSkill], ['studio3d', Studio3D], ['montage', Montage]];
const NAMES: Record<ToolId, string> = { hyperframes: 'Hyperframes', animate: 'Animate', ffmpeg: 'FFmpeg Skill', studio3d: 'Estudio 3D', montage: 'Montaje de Reels' };

/** Adjuntar el vídeo generado a un día del Planificador (con su Copy & SEO). */
export interface StudioAttach {
  label: string;
  caption?: string;
  onAttach: (v: { videoId: string; name: string; seconds?: number }) => Promise<void>;
}
export interface VideoStudioProps {
  open: boolean;
  onClose: () => void;
  attach?: StudioAttach | null;
  /** Abre directamente la vista de revisión de este vídeo (guardar en galería / compartir). */
  reviewVideoId?: string | null;
  /** Se incrementa cada vez que se abre desde fuera: sirve para reaccionar a una nueva petición. */
  openNonce: number;
}

function Inner({ onClose, attach, reviewVideoId, open, openNonce }: VideoStudioProps) {
  const app = useApp(); const s = useSettings();
  const { tab, toastMsg, videos } = app;
  const since = useRef(Date.now());
  useEffect(() => { since.current = Date.now(); }, [openNonce]);
  // Montaje por defecto al abrir desde Crear / Plan.
  useEffect(() => { if (open) app.setTab('montage'); }, [openNonce]); // eslint-disable-line
  useEffect(() => {
    if (!open || !reviewVideoId || !app.ready) return;
    const v = videos.find((x) => x.id === reviewVideoId);
    if (v) app.openReview(v); else app.toast('Ese vídeo ya no está en la galería del Estudio');
  }, [open, reviewVideoId, app.ready, openNonce]); // eslint-disable-line
  // Botón «atrás» de Android: primero cierra hojas internas y, por último, el estudio.
  useEffect(() => {
    if (!open) return;
    return pushBackHandler(() => {
      if (app.review) { app.closeReview(); return true; }
      if (app.picker) { app.closePicker(null); return true; }
      if (app.settingsOpen) { app.setSettingsOpen(false); return true; }
      if (app.galleryOpen) { app.setGalleryOpen(false); return true; }
      if (app.chatOpen) { app.setChatOpen(false); return true; }
      if (app.samplesOpen) { app.setSamplesOpen(false); return true; }
      onClose(); return true;
    });
  }, [open, app.review, app.picker, app.settingsOpen, app.galleryOpen, app.chatOpen, app.samplesOpen, onClose]); // eslint-disable-line

  const latest = attach ? videos.find((v) => v.kind === 'video' && v.createdAt >= since.current - 1000) ?? null : null;
  const doAttach = async () => {
    if (!attach || !latest) return;
    try { await attach.onAttach({ videoId: latest.id, name: latest.name, seconds: latest.duration }); app.toast(`✅ Vídeo adjuntado a ${attach.label}`); }
    catch (e: any) { app.toast('❌ ' + String(e?.message ?? e).slice(0, 120)); }
  };
  return (
    <div className="relative w-full h-full bg-black flex flex-col overflow-hidden">
      <header className="shrink-0 h-12 px-1 flex items-center justify-between bg-black pt-[var(--safe-t)] box-content">
        <div className="flex items-center">
          <button onClick={onClose} className="w-11 h-11 grid place-items-center text-zinc-200" aria-label="Volver a IG Agent Studio"><ChevronLeft size={24} /></button>
          <span className="font-extrabold text-[15px] tracking-tight">🎬 Estudio de Vídeo</span>
          <span className={`ml-2 text-[10px] font-bold px-2 py-0.5 rounded-full ${s.mode === 'cloud' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/15 text-amber-300'}`}>{s.mode === 'cloud' ? 'CLOUD' : 'LOCAL'}</span>
        </div>
        <div className="flex">
          <button onClick={() => app.setSamplesOpen(true)} className="w-11 h-11 grid place-items-center text-amber-300" aria-label="Plantillas de ejemplo"><FlaskConical size={20} /></button>
          <button onClick={() => app.setGalleryOpen(true)} className="w-11 h-11 grid place-items-center text-zinc-300 relative" aria-label="Galería"><GalerIcon size={21} />{videos.length > 0 && <span className="absolute top-1.5 right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-brand text-[10px] font-bold grid place-items-center">{videos.length}</span>}</button>
          <button onClick={() => app.setSettingsOpen(true)} className="w-11 h-11 grid place-items-center text-zinc-300" aria-label="Ajustes"><Settings size={21} /></button>
        </div>
      </header>
      {attach && (
        <div className="shrink-0 bg-brand/15 border-y border-brand/30 px-3 py-2 flex items-center gap-2" role="region" aria-label="Adjuntar al planificador">
          <Paperclip size={16} className="text-brand-soft shrink-0" />
          <div className="min-w-0 flex-1 text-[12px] leading-tight"><div className="font-bold truncate">Adjuntar a: {attach.label}</div><div className="text-zinc-400 truncate">{latest ? `Último vídeo: ${latest.name}` : 'Genera el vídeo y vuelve aquí para adjuntarlo'}</div></div>
          {attach.caption && <button onClick={() => { navigator.clipboard?.writeText(attach.caption!).then(() => app.toast('Copy & SEO copiado')).catch(() => app.toast('No se pudo copiar')); }} className="w-11 h-11 grid place-items-center text-zinc-200" aria-label="Copiar caption"><Copy size={18} /></button>}
          <button onClick={doAttach} disabled={!latest} className="min-h-[44px] px-3 rounded-xl bg-brand text-white text-xs font-bold">Adjuntar</button>
        </div>
      )}
      <Player />
      <main className="flex-1 min-h-0 overflow-y-auto overscroll-contain bg-ink-900 rounded-t-[26px] -mt-3 relative z-10 border-t border-white/10">
        {TOOLS.map(([id, C]) => <section key={id} className={tab === id ? 'block' : 'hidden'}><ErrorBoundary name={NAMES[id]}><C active={open && tab === id} /></ErrorBoundary></section>)}
      </main>
      <button onClick={() => app.setChatOpen(true)} aria-label="Asistente" className="absolute right-4 bottom-[84px] z-40 w-[60px] h-[60px] rounded-full bg-gradient-to-br from-brand to-brand-hot grid place-items-center shadow-xl shadow-brand/40"><Sparkles size={26} /></button>
      <BottomNav />
      <KokoroDownloadBar />
      {toastMsg && <div className="absolute top-14 left-4 right-4 z-[70] bg-zinc-100 text-black text-sm font-semibold rounded-2xl px-4 py-3 shadow-2xl fade-enter text-center">{toastMsg}</div>}
      <ErrorBoundary name="Galería"><GallerySheet /></ErrorBoundary><ErrorBoundary name="Ajustes"><SettingsSheet /></ErrorBoundary><ErrorBoundary name="Asistente"><ChatSheet /></ErrorBoundary><ErrorBoundary name="Revisión"><ReviewModal /></ErrorBoundary><ErrorBoundary name="Ejemplos"><SamplesSheet /></ErrorBoundary>
    </div>
  );
}

/** Estudio de Vídeo a pantalla completa. Se monta la primera vez que se abre y después solo se oculta (no pierde proyecto ni renders). */
export default function VideoStudio(props: VideoStudioProps) {
  return (
    <div className={`vs-root fixed inset-0 z-[90] bg-black text-[#f4f4f8] ${props.open ? '' : 'hidden'}`} aria-hidden={!props.open}>
      <ErrorBoundary name="Estudio de Vídeo" full>
        <AppProvider initialTab="montage"><Inner {...props} /></AppProvider>
      </ErrorBoundary>
    </div>
  );
}
