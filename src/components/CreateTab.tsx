"use client";
import { ComponentType, useState } from "react";
import CaptionSkill from "./skills/CaptionSkill";
import CarouselSkill from "./skills/CarouselSkill";
import CommentsSkill from "./skills/CommentsSkill";
import DMSkill from "./skills/DMSkill";
import HumanizerSkill from "./skills/HumanizerSkill";
import MonthlySkill from "./skills/MonthlySkill";
import OutliersSkill from "./skills/OutliersSkill";
import ProfileAuditSkill from "./skills/ProfileAuditSkill";
import RepliesSkill from "./skills/RepliesSkill";
import ReelSkill from "./skills/ReelSkill";
import StorySkill from "./skills/StorySkill";
import { useBackHandler } from "@/lib/native";
import { useApp } from "./AppContext";
import { Card, Header } from "./ui";

interface SkillDef { id: string; icon: string; title: string; desc: string; n: number; Comp: ComponentType<any> }

export const SKILLS: SkillDef[] = [
  { id: "reel", n: 2, icon: "🎬", title: "Guionista de Reels", desc: "Hook + guion por segundos + 26 fórmulas", Comp: ReelSkill },
  { id: "outliers", n: 3, icon: "📡", title: "Detector de Outliers", desc: "Mediana, ratio y versiones adaptadas", Comp: OutliersSkill },
  { id: "audit", n: 4, icon: "🔍", title: "Auditor de Perfil", desc: "Rúbrica de 12 criterios /100 + 3 bios", Comp: ProfileAuditSkill },
  { id: "carousel", n: 6, icon: "🎠", title: "Creador de Carruseles", desc: "Slides deslizables con micro-hooks", Comp: CarouselSkill },
  { id: "story", n: 7, icon: "📱", title: "Secuencia de Stories", desc: "4-7 pantallas con stickers", Comp: StorySkill },
  { id: "caption", n: 8, icon: "✍️", title: "Copy & SEO", desc: "Gancho, cuerpo escaneable, keywords", Comp: CaptionSkill },
  { id: "human", n: 9, icon: "✨", title: "Filtro Humanizador", desc: "Quita el tono de IA de cualquier texto", Comp: HumanizerSkill },
  { id: "comment", n: 10, icon: "💬", title: "Comentarios Estratégicos", desc: "3 comentarios de autoridad", Comp: CommentsSkill },
  { id: "reply", n: 11, icon: "🗂️", title: "Gestor de Respuestas", desc: "Clasifica y responde comentarios", Comp: RepliesSkill },
  { id: "dm", n: 12, icon: "📩", title: "Guiones de DM", desc: "Apertura, cualificación y enlace", Comp: DMSkill },
  { id: "monthly", n: 13, icon: "📈", title: "Auditoría Mensual", desc: "Métricas vs mes anterior + 3 ajustes", Comp: MonthlySkill },
];

export default function CreateTab({ initial, active = true }: { initial?: { skill: string; idea?: string } | null; active?: boolean }) {
  const [open, setOpen] = useState<{ skill: string; idea?: string } | null>(initial ?? null);
  const { openStudio } = useApp();
  useBackHandler(active && !!open, () => setOpen(null));
  const def = open ? SKILLS.find((s) => s.id === open.skill) : null;

  if (def) {
    const C = def.Comp;
    return (
      <div className="animate-fade-in">
        <Header title={`${def.icon} ${def.title}`} subtitle={def.desc} onBack={() => setOpen(null)} />
        <C initialIdea={open?.idea} onUseIdea={(idea: string) => setOpen({ skill: "reel", idea })} key={open!.skill + (open!.idea ?? "")} />
      </div>
    );
  }

  return (
    <div className="animate-fade-in">
      <Header title="Crear" subtitle="Elige una skill del agente" />
      <Card onClick={() => openStudio()} className="mb-3 flex min-h-[88px] items-center gap-4 border-brand-500/50 bg-gradient-to-br from-brand-600/25 to-pink-450/10">
        <span className="text-4xl">🎬</span>
        <div><div className="text-[16px] font-bold leading-tight">Estudio de Vídeo / Reels</div><div className="mt-1 text-xs leading-snug text-zinc-300">Monta y renderiza el .mp4 con voz, música y 8 estilos visuales</div></div>
      </Card>
      <div className="grid grid-cols-2 gap-3">
        {SKILLS.map((s) => (
          <Card key={s.id} onClick={() => setOpen({ skill: s.id })} className="flex min-h-[132px] flex-col justify-between">
            <span className="text-3xl">{s.icon}</span>
            <div><div className="text-[15px] font-bold leading-tight">{s.title}</div><div className="mt-1 text-xs leading-snug text-zinc-400">{s.desc}</div></div>
          </Card>
        ))}
      </div>
      <p className="mt-4 text-center text-xs text-zinc-500">Setup de marca y Planificador semanal están en «Mi Marca» y «Plan».</p>
    </div>
  );
}
