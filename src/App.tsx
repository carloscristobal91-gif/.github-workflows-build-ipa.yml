import { Settings, GalerIcon, Sparkles, Scissors, X } from './icons';
import { useApp } from './store';
import Player from './components/Player';
import BottomNav from './components/BottomNav';
import SettingsSheet from './components/SettingsSheet';
import GallerySheet from './components/GallerySheet';
import ChatSheet from './components/ChatSheet';
import Hyperframes from './tools/Hyperframes';
import Animate from './tools/Animate';
import FFmpegSkill from './tools/FFmpegSkill';
import Studio3D from './tools/Studio3D';
import Montage from './tools/Montage';
import ErrorBoundary from './components/ErrorBoundary';
import { useSettings } from './lib/settings';
import type { ToolId } from './types';

const TOOLS: [ToolId, typeof Hyperframes][] = [['hyperframes', Hyperframes], ['animate', Animate], ['ffmpeg', FFmpegSkill], ['studio3d', Studio3D], ['montage', Montage]];

const NAMES: Record<ToolId, string> = { hyperframes: 'Hyperframes', animate: 'Animate', ffmpeg: 'FFmpeg Skill', studio3d: 'Estudio 3D', montage: 'Open Montage' };

export default function App() {
  const app = useApp(); const s = useSettings();
  const { tab, lastResult, toastMsg, videos } = app;
  return (
    <div className="h-dvh w-full flex justify-center bg-black md:items-center md:bg-[radial-gradient(circle_at_50%_0%,#1b1038,#000_60%)]">
      <div className="relative w-full max-w-[480px] h-full md:h-[min(920px,calc(100dvh-32px))] md:rounded-[36px] md:border md:border-white/10 md:shadow-2xl md:shadow-brand/10 bg-black flex flex-col overflow-hidden">
        <header className="shrink-0 h-12 px-3 flex items-center justify-between bg-black pt-[var(--safe-t)] box-content">
          <div className="flex items-center gap-2"><span className="w-7 h-7 rounded-lg bg-gradient-to-br from-brand to-brand-hot grid place-items-center text-xs font-black">▶</span><span className="font-extrabold text-[15px] tracking-tight">AI Video Studio</span><span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${s.mode === 'cloud' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/15 text-amber-300'}`}>{s.mode === 'cloud' ? 'CLOUD' : 'LOCAL'}</span></div>
          <div className="flex">
            <button onClick={() => app.setGalleryOpen(true)} className="w-11 h-11 grid place-items-center text-zinc-300 relative" aria-label="Galería"><GalerIcon size={21} />{videos.length > 0 && <span className="absolute top-1.5 right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-brand text-[10px] font-bold grid place-items-center">{videos.length}</span>}</button>
            <button onClick={() => app.setSettingsOpen(true)} className="w-11 h-11 grid place-items-center text-zinc-300" aria-label="Ajustes"><Settings size={21} /></button>
          </div>
        </header>
        <Player />
        <main className="flex-1 min-h-0 overflow-y-auto overscroll-contain bg-ink-900 rounded-t-[26px] -mt-3 relative z-10 border-t border-white/10">
          {TOOLS.map(([id, C]) => <section key={id} className={tab === id ? 'block' : 'hidden'}><ErrorBoundary name={NAMES[id]}><C active={tab === id} /></ErrorBoundary></section>)}
        </main>

        {lastResult && tab !== 'ffmpeg' && (
          <div className="absolute left-3 right-[84px] bottom-[84px] z-40 fade-enter">
            <div className="flex gap-1.5">
              <button onClick={() => app.sendToFFmpeg(lastResult)} className="flex-1 min-h-[52px] rounded-full bg-gradient-to-r from-sky-500 to-cyan-400 text-black font-extrabold text-sm flex items-center justify-center gap-2 shadow-xl shadow-cyan-500/30"><Scissors size={18} /> Enviar a FFmpeg Skill</button>
              <button onClick={app.dismissLast} className="w-[52px] h-[52px] rounded-full bg-ink-700 grid place-items-center" aria-label="Cerrar"><X size={18} /></button>
            </div>
          </div>
        )}
        <button onClick={() => app.setChatOpen(true)} aria-label="Asistente" className="absolute right-4 bottom-[84px] z-40 w-[60px] h-[60px] rounded-full bg-gradient-to-br from-brand to-brand-hot grid place-items-center shadow-xl shadow-brand/40"><Sparkles size={26} /></button>
        <BottomNav />
        {toastMsg && <div className="absolute top-14 left-4 right-4 z-[70] bg-zinc-100 text-black text-sm font-semibold rounded-2xl px-4 py-3 shadow-2xl fade-enter text-center">{toastMsg}</div>}
        <ErrorBoundary name="Galería"><GallerySheet /></ErrorBoundary><ErrorBoundary name="Ajustes"><SettingsSheet /></ErrorBoundary><ErrorBoundary name="Asistente"><ChatSheet /></ErrorBoundary>
      </div>
    </div>
  );
}
