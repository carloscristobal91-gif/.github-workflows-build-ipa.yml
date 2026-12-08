"use client";
import { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, TextareaHTMLAttributes } from "react";
import { useBackHandler } from "@/lib/native";
import { cn } from "@/lib/utils";

export function Spinner({ className }: { className?: string }) {
  return <span className={cn("inline-block h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white", className)} aria-hidden />;
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" | "soft" | "danger"; loading?: boolean; block?: boolean; size?: "md" | "sm" };
export function Button({ variant = "soft", loading, block, size = "md", className, children, disabled, ...p }: BtnProps) {
  const v = {
    primary: "bg-ig-gradient text-white shadow-lg shadow-fuchsia-900/30 active:opacity-90",
    soft: "bg-ink-700 text-white active:bg-ink-600",
    ghost: "bg-transparent text-zinc-300 active:bg-ink-800 border border-ink-600",
    danger: "bg-red-600/90 text-white active:bg-red-700",
  }[variant];
  return (
    <button
      {...p}
      disabled={disabled || loading}
      className={cn("inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition disabled:opacity-50", size === "sm" && "min-h-[44px] px-3 text-[13px]", block && "w-full", v, className)}
    >
      {loading && <Spinner />}
      {children}
    </button>
  );
}

export function Card({ children, className, onClick }: { children: ReactNode; className?: string; onClick?: () => void }) {
  return (
    <div onClick={onClick} className={cn("rounded-2xl border border-ink-700 bg-ink-900 p-4", onClick && "cursor-pointer active:bg-ink-800", className)}>
      {children}
    </div>
  );
}

export function Label({ children, hint }: { children: ReactNode; hint?: string }) {
  return (
    <div className="mb-1.5">
      <span className="text-[13px] font-medium text-zinc-300">{children}</span>
      {hint && <span className="ml-2 text-xs text-zinc-500">{hint}</span>}
    </div>
  );
}

const field = "w-full rounded-xl border border-ink-600 bg-ink-800 px-3.5 text-[16px] text-white placeholder:text-zinc-500 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/30";
export function Input(p: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...p} className={cn(field, "min-h-[44px]", p.className)} />;
}
export function Textarea(p: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...p} className={cn(field, "min-h-[96px] py-2.5", p.className)} />;
}
export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return <label className="block"><Label hint={hint}>{label}</Label>{children}</label>;
}

export function Chip({ active, children, onClick, className }: { active?: boolean; children: ReactNode; onClick?: () => void; className?: string }) {
  return (
    <button type="button" onClick={onClick} className={cn("min-h-[44px] rounded-full border px-4 text-sm font-medium transition", active ? "border-transparent bg-ig-gradient text-white" : "border-ink-600 bg-ink-800 text-zinc-300", className)}>
      {children}
    </button>
  );
}

export function Badge({ children, tone = "zinc" }: { children: ReactNode; tone?: "zinc" | "green" | "amber" | "pink" | "violet" }) {
  const t = { zinc: "bg-ink-700 text-zinc-300", green: "bg-emerald-500/15 text-emerald-300", amber: "bg-amber-500/15 text-amber-300", pink: "bg-pink-500/15 text-pink-300", violet: "bg-violet-500/20 text-violet-300" }[tone];
  return <span className={cn("inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-semibold", t)}>{children}</span>;
}

export function ScoreRing({ score, max = 10, size = 56, label }: { score: number; max?: number; size?: number; label?: string }) {
  const pct = Math.max(0, Math.min(1, score / max));
  const r = (size - 8) / 2, c = 2 * Math.PI * r;
  const color = pct >= 0.8 ? "#34d399" : pct >= 0.6 ? "#fbbf24" : "#f87171";
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={`${label ?? "Puntuación"} ${score} de ${max}`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="#262638" strokeWidth="6" fill="none" />
        <circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth="6" fill="none" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - pct)} />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center text-sm font-bold">{score}</div>
    </div>
  );
}

export function Empty({ icon, title, children }: { icon: string; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-ink-600 px-6 py-10 text-center">
      <div className="text-4xl">{icon}</div>
      <div className="mt-2 font-semibold">{title}</div>
      {children && <div className="mt-1 text-sm text-zinc-400">{children}</div>}
    </div>
  );
}

export function Header({ title, subtitle, onBack, right }: { title: string; subtitle?: string; onBack?: () => void; right?: ReactNode }) {
  return (
    <div className="mb-4 flex items-center gap-2">
      {onBack && (
        <button onClick={onBack} aria-label="Volver" className="-ml-2 flex h-11 w-11 items-center justify-center rounded-full text-xl active:bg-ink-800">←</button>
      )}
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-xl font-bold">{title}</h1>
        {subtitle && <p className="text-[13px] text-zinc-400">{subtitle}</p>}
      </div>
      {right}
    </div>
  );
}

export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  useBackHandler(open, onClose);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end bg-black/60 animate-fade-in" onClick={onClose}>
      <div className="animate-slide-up max-h-[85dvh] w-full overflow-y-auto rounded-t-3xl border-t border-ink-600 bg-ink-900 p-5" style={{ paddingBottom: "calc(2rem + var(--sab))" }} onClick={(e) => e.stopPropagation()}>
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-ink-600" />
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-bold">{title}</h2>
          <button onClick={onClose} aria-label="Cerrar" className="flex h-11 w-11 items-center justify-center rounded-full text-lg active:bg-ink-800">✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}
