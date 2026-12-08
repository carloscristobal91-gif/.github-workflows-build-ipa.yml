import { useEffect, useState, type ReactNode, type ButtonHTMLAttributes } from 'react';
import { X, ChevronDown } from 'lucide-react';

export function Btn({ variant = 'primary', className = '', ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'ghost' | 'danger' | 'soft' | 'hot' }) {
  const v = {
    primary: 'bg-brand text-white shadow-lg shadow-brand/30', ghost: 'bg-ink-700 text-zinc-100 border border-white/5', danger: 'bg-red-600/90 text-white',
    soft: 'bg-brand/15 text-brand-soft border border-brand/30', hot: 'bg-gradient-to-r from-brand to-brand-hot text-white shadow-lg shadow-brand-hot/25',
  }[variant];
  return <button {...p} className={`min-h-[44px] px-4 rounded-2xl font-semibold text-[15px] inline-flex items-center justify-center gap-2 transition active:scale-[.97] ${v} ${className}`} />;
}
export function Pill({ on, children, onClick, className = '' }: { on?: boolean; children: ReactNode; onClick?: () => void; className?: string }) {
  return (
    <button onClick={onClick} className={`min-h-[44px] px-4 rounded-full text-sm font-semibold whitespace-nowrap border transition shrink-0 ${on ? 'bg-brand text-white border-brand' : 'bg-ink-800 text-zinc-300 border-white/10'} ${className}`}>
      {children}
    </button>
  );
}
export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`bg-ink-800 border border-white/5 rounded-3xl p-4 ${className}`}>{children}</div>;
}
export function Label({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return <div className="flex items-center justify-between mb-2"><span className="text-[12px] uppercase tracking-wider font-bold text-zinc-400">{children}</span>{right}</div>;
}
export function Slider({ label, value, min, max, step = 1, onChange, fmt }: { label?: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void; fmt?: (v: number) => string }) {
  return (
    <div>
      {label && <Label right={<span className="text-sm font-bold text-brand-soft">{fmt ? fmt(value) : value}</span>}>{label}</Label>}
      <input type="range" min={min} max={max} step={step} value={value} style={{ ['--p' as any]: `${((value - min) / (max - min || 1)) * 100}%` }} onChange={(e) => onChange(+e.target.value)} />
    </div>
  );
}
export function Switch({ on, onChange, label, hint }: { on: boolean; onChange: (b: boolean) => void; label: string; hint?: string }) {
  return (
    <button onClick={() => onChange(!on)} className="w-full min-h-[52px] flex items-center justify-between gap-3 text-left">
      <span><span className="block text-[15px] font-semibold">{label}</span>{hint && <span className="block text-xs text-zinc-400">{hint}</span>}</span>
      <span className={`w-14 h-8 rounded-full p-1 transition shrink-0 ${on ? 'bg-brand' : 'bg-ink-500'}`}><span className={`block w-6 h-6 rounded-full bg-white transition ${on ? 'translate-x-6' : ''}`} /></span>
    </button>
  );
}
export function Progress({ value, label }: { value: number; label?: string }) {
  return (
    <div>
      {label && <div className="text-xs text-zinc-400 mb-1 flex justify-between"><span>{label}</span><span>{Math.round(value * 100)}%</span></div>}
      <div className="h-3 bg-ink-600 rounded-full overflow-hidden"><div className="h-full bg-gradient-to-r from-brand to-brand-hot transition-all" style={{ width: `${Math.max(2, value * 100)}%` }} /></div>
    </div>
  );
}
export function Accordion({ title, children, icon, defaultOpen = false }: { title: string; children: ReactNode; icon?: ReactNode; defaultOpen?: boolean }) {
  const [o, setO] = useState(defaultOpen);
  return (
    <div className="bg-ink-800 border border-white/5 rounded-2xl overflow-hidden">
      <button onClick={() => setO(!o)} className="w-full min-h-[48px] px-4 flex items-center gap-2 text-sm font-semibold text-zinc-200">{icon}<span className="flex-1 text-left">{title}</span><ChevronDown size={18} className={`transition ${o ? 'rotate-180' : ''}`} /></button>
      {o && <div className="px-4 pb-4">{children}</div>}
    </div>
  );
}
export function Code({ children }: { children: string }) {
  return <pre className="text-[11.5px] leading-relaxed bg-black rounded-xl p-3 overflow-x-auto text-emerald-300/90 whitespace-pre-wrap break-all max-h-64 overflow-y-auto">{children}</pre>;
}
export function BottomSheet({ open, onClose, title, children, tall = false }: { open: boolean; onClose: () => void; title: string; children: ReactNode; tall?: boolean }) {
  useEffect(() => { if (!open) return; const f = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f); }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="absolute inset-0 z-50 flex flex-col justify-end fade-enter" onClick={onClose}>
      <div className="absolute inset-0 bg-black/70 backdrop-blur-[2px]" />
      <div onClick={(e) => e.stopPropagation()} className={`relative sheet-enter bg-ink-900 border-t border-white/10 rounded-t-[28px] flex flex-col ${tall ? 'h-[88%]' : 'max-h-[88%]'}`}>
        <div className="pt-2 pb-1 flex justify-center" onClick={onClose}><div className="w-10 h-1.5 rounded-full bg-white/20" /></div>
        <div className="flex items-center justify-between px-5 pb-2"><h3 className="text-lg font-bold">{title}</h3><button onClick={onClose} className="w-11 h-11 -mr-2 rounded-full grid place-items-center text-zinc-300"><X size={22} /></button></div>
        <div className="overflow-y-auto px-5 pb-safe flex-1 min-h-0">{children}</div>
      </div>
    </div>
  );
}
export const fmtTime = (s = 0) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
