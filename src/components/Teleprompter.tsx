"use client";
import { useEffect, useRef, useState } from "react";
import { haptic, useBackHandler } from "@/lib/native";

export interface TeleSegment { t: string; voice: string }

/** Visor a pantalla completa: fondo negro, texto grande, scroll automático, cuenta atrás y marcas de cambio de plano. */
export default function Teleprompter({ open, onClose, segments, title }: { open: boolean; onClose: () => void; segments: TeleSegment[]; title?: string }) {
  const [speed, setSpeed] = useState(40); // px/s
  const [size, setSize] = useState(34);
  const [playing, setPlaying] = useState(false);
  const [count, setCount] = useState<number | null>(null);
  const [controls, setControls] = useState(true);
  const box = useRef<HTMLDivElement>(null);
  const speedRef = useRef(speed);
  speedRef.current = speed;

  useBackHandler(open, onClose);

  // Reinicio al abrir
  useEffect(() => {
    if (!open) return;
    setPlaying(false); setCount(null); setControls(true);
    box.current?.scrollTo({ top: 0 });
  }, [open]);

  // Pantalla encendida mientras se lee
  useEffect(() => {
    if (!open) return;
    let lock: any;
    (navigator as any).wakeLock?.request("screen").then((l: any) => (lock = l)).catch(() => {});
    return () => { lock?.release?.().catch(() => {}); };
  }, [open]);

  // Cuenta atrás 3-2-1
  useEffect(() => {
    if (count === null) return;
    if (count === 0) { setCount(null); setPlaying(true); setControls(false); haptic.heavy(); return; }
    haptic.tap();
    const id = setTimeout(() => setCount(count - 1), 1000);
    return () => clearTimeout(id);
  }, [count]);

  // Scroll automático
  useEffect(() => {
    if (!playing) return;
    let raf = 0, last = performance.now(), acc = 0;
    const tick = (now: number) => {
      const el = box.current;
      if (!el) return;
      acc += ((now - last) / 1000) * speedRef.current;
      last = now;
      const whole = Math.floor(acc);
      if (whole >= 1) { el.scrollTop += whole; acc -= whole; }
      if (el.scrollTop + el.clientHeight >= el.scrollHeight - 2) { setPlaying(false); setControls(true); return; }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing]);

  if (!open) return null;

  const start = () => { box.current?.scrollTo({ top: 0 }); setCount(3); setControls(false); };
  const toggle = () => { if (playing) { setPlaying(false); setControls(true); } else if (count === null) setCount(3); };

  return (
    <div className="fixed inset-0 z-[80] flex flex-col bg-black text-white" role="dialog" aria-label="Modo teleprompter">
      <div className="pt-safe" />
      <div ref={box} onClick={() => !count && setControls((c) => !c)} className="relative flex-1 overflow-y-scroll px-6" style={{ scrollbarWidth: "none" }}>
        <div style={{ height: "35vh" }} />
        {segments.map((s, i) => (
          <div key={i} className="mb-8">
            <div className="mb-3 flex items-center gap-3 text-amber-400" style={{ fontSize: 14 }}>
              <span className="h-px flex-1 bg-amber-400/60" />
              <span className="font-bold uppercase tracking-widest">✂ Plano {i + 1} · {s.t}</span>
              <span className="h-px flex-1 bg-amber-400/60" />
            </div>
            <p className="font-bold leading-snug" style={{ fontSize: size, lineHeight: 1.3 }}>{s.voice}</p>
          </div>
        ))}
        <div className="pb-8 text-center text-emerald-400" style={{ fontSize: 18 }}>● FIN ●</div>
        <div style={{ height: "60vh" }} />
      </div>

      {/* Línea guía de lectura */}
      <div className="pointer-events-none absolute inset-x-0 top-[38%] border-y border-white/15 bg-white/[0.03]" style={{ height: size * 1.9 }} />

      {count !== null && count > 0 && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/70"><span className="text-[10rem] font-black leading-none text-white">{count}</span></div>
      )}

      {controls && count === null && (
        <div className="absolute inset-x-0 bottom-0 animate-fade-in space-y-3 bg-gradient-to-t from-black via-black/95 to-transparent px-5 pt-8" style={{ paddingBottom: "calc(1rem + var(--sab))" }} onClick={(e) => e.stopPropagation()}>
          {title && <div className="truncate text-center text-xs text-zinc-400">{title}</div>}
          <label className="flex items-center gap-3 text-sm"><span className="w-20 shrink-0 text-zinc-300">Velocidad</span><input type="range" min={10} max={160} step={5} value={speed} onChange={(e) => setSpeed(+e.target.value)} className="h-11 flex-1 accent-fuchsia-500" aria-label="Velocidad de scroll" /><span className="w-10 text-right tabular-nums text-zinc-400">{speed}</span></label>
          <label className="flex items-center gap-3 text-sm"><span className="w-20 shrink-0 text-zinc-300">Tamaño</span><input type="range" min={22} max={64} step={2} value={size} onChange={(e) => setSize(+e.target.value)} className="h-11 flex-1 accent-fuchsia-500" aria-label="Tamaño de texto" /><span className="w-10 text-right tabular-nums text-zinc-400">{size}</span></label>
          <div className="grid grid-cols-3 gap-2">
            <button onClick={onClose} className="min-h-[48px] rounded-xl bg-ink-700 font-semibold">✕ Salir</button>
            <button onClick={start} className="min-h-[48px] rounded-xl bg-ink-700 font-semibold">↺ Reiniciar</button>
            <button onClick={toggle} className="min-h-[48px] rounded-xl bg-ig-gradient font-bold">{playing ? "⏸ Pausa" : "▶ Empezar"}</button>
          </div>
        </div>
      )}
      {!controls && playing && <button onClick={(e) => { e.stopPropagation(); setPlaying(false); setControls(true); }} className="absolute right-4 flex h-12 w-12 items-center justify-center rounded-full bg-white/15 text-xl" style={{ top: "calc(0.75rem + var(--sat))" }} aria-label="Pausar">⏸</button>}
    </div>
  );
}
