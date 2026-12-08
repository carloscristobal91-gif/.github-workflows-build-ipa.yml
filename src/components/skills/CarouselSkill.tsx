"use client";
import { useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { Badge, Button, Field, Input } from "../ui";
import { ResultActions, SkillShell, useRun } from "./shared";

export default function CarouselSkill() {
  const [topic, setTopic] = useState("");
  const [slides, setSlides] = useState(8);
  const { run, loading, data } = useRun<any>("carousel");
  const [idx, setIdx] = useState(0);
  const scroller = useRef<HTMLDivElement>(null);

  const onScroll = () => {
    const el = scroller.current;
    if (!el) return;
    setIdx(Math.round(el.scrollLeft / el.clientWidth));
  };
  const go = (i: number) => scroller.current?.scrollTo({ left: i * scroller.current.clientWidth, behavior: "smooth" });
  const text = data ? data.slides.map((s: any) => `${s.n}. ${s.headline}\n${s.body}`).join("\n\n") + `\n\nCaption: ${data.caption ?? ""}` : "";

  return (
    <SkillShell>
      <Field label="Tema del carrusel"><Input value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="Ej: 7 errores en tu bio de Instagram" /></Field>
      <Field label={`Número de slides: ${slides}`}><input type="range" min={5} max={10} value={slides} onChange={(e) => setSlides(+e.target.value)} className="h-11 w-full accent-fuchsia-500" /></Field>
      <Button variant="primary" block loading={loading} disabled={!topic.trim()} onClick={() => { setIdx(0); run({ topic, slides }); }}>🎠 Crear carrusel</Button>

      {data && (
        <div className="animate-slide-up">
          <div ref={scroller} onScroll={onScroll} className="no-scrollbar -mx-4 flex snap-x snap-mandatory overflow-x-auto px-4" style={{ scrollbarWidth: "none" }}>
            {data.slides.map((s: any, i: number) => (
              <div key={i} className="mr-3 aspect-[4/5] w-[82%] shrink-0 snap-center first:ml-0 sm:w-[300px]">
                <div className={cn("flex h-full flex-col justify-between rounded-3xl p-5 shadow-xl", s.kind === "cover" ? "bg-ig-gradient text-white" : s.kind === "cta" ? "bg-emerald-500 text-ink-950" : "border border-ink-600 bg-ink-800")}>
                  <div className="flex items-center justify-between"><Badge tone={s.kind === "body" ? "violet" : "zinc"}>{s.kind === "cover" ? "Portada" : s.kind === "cta" ? "CTA final" : `Slide ${s.n}`}</Badge><span className="text-xs opacity-70">{s.n}/{data.slides.length}</span></div>
                  <div>
                    <h3 className="text-2xl font-extrabold leading-tight">{s.headline}</h3>
                    <p className={cn("mt-3 text-[15px] leading-snug", s.kind === "body" ? "text-zinc-300" : "opacity-90")}>{s.body}</p>
                  </div>
                  <div className="min-h-[20px] text-sm font-semibold opacity-80">{s.micro_hook}</div>
                </div>
              </div>
            ))}
          </div>
          <div className="mt-3 flex items-center justify-center gap-2" role="tablist" aria-label="Slides">
            {data.slides.map((_: any, i: number) => (
              <button key={i} onClick={() => go(i)} aria-label={`Ir al slide ${i + 1}`} className="flex h-6 w-6 items-center justify-center"><span className={cn("h-2 rounded-full transition-all", i === idx ? "w-6 bg-brand-400" : "w-2 bg-ink-600")} /></button>
            ))}
          </div>
          {data.caption && <p className="mt-2 rounded-xl bg-ink-800 p-3 text-sm text-zinc-300"><b>Caption:</b> {data.caption}</p>}
          <ResultActions text={text} save={{ skill_type: "carousel", title: data.title || topic, raw: data }} />
        </div>
      )}
    </SkillShell>
  );
}
