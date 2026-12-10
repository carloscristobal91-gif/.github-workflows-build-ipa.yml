import { Blocks, Palette, Scissors, Box, Clapperboard } from 'lucide-react';
import { useApp } from '../store';
import type { ToolId } from '../types';

export const TABS: { id: ToolId; label: string; Icon: typeof Blocks }[] = [
  { id: 'hyperframes', label: 'Hyperframes', Icon: Blocks },
  { id: 'animate', label: 'Animate', Icon: Palette },
  { id: 'ffmpeg', label: 'FFmpeg', Icon: Scissors },
  { id: 'studio3d', label: 'Estudio 3D', Icon: Box },
  { id: 'montage', label: 'Montage', Icon: Clapperboard },
];
export default function BottomNav() {
  const { tab, setTab, busy } = useApp();
  return (
    <nav className="shrink-0 bg-black/95 backdrop-blur border-t border-white/10 grid grid-cols-5 pb-safe pt-1 z-30">
      {TABS.map(({ id, label, Icon }) => {
        const on = tab === id;
        return (
          <button key={id} onClick={() => setTab(id)} className="min-h-[56px] flex flex-col items-center justify-center gap-0.5 relative">
            <span className={`w-14 h-8 rounded-full grid place-items-center transition ${on ? 'bg-brand/25 text-brand-soft' : 'text-zinc-500'}`}><Icon size={22} strokeWidth={on ? 2.4 : 1.9} /></span>
            <span className={`text-[10.5px] font-semibold ${on ? 'text-white' : 'text-zinc-500'}`}>{label}</span>
            {busy[id] && <span className="absolute top-1 right-[22%] w-2.5 h-2.5 rounded-full bg-brand-hot animate-pulse" />}
          </button>
        );
      })}
    </nav>
  );
}
