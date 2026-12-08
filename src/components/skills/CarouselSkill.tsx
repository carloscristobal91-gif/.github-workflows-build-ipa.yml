"use client";
import { useRef, useState } from "react";
import { canvasToBlob, renderSlide, THEMES, ThemeId } from "@/lib/carouselRender";
import { haptic, shareImages } from "@/lib/native";
import { cn } from "@/lib/utils";
import { useApp } from "../AppContext";
import { Badge, Button, Field, Input } from "../ui";
import { ResultActions, SkillShell, useRun } from "./shared";

export default function CarouselSkill() {
  const [topic, setTopic] = useState("");
  const [slides, setSlides] = useState(8);
  const { run, loading, data } = useRun<any>("carousel");
  const [idx, setIdx] = useState(0);
  const scroller = useRef<HTMLDivElement>(null);
  const [theme, setTheme] = useState<ThemeId>("editorial");
  const [exporting, setExporting] = useState(false);
  const { toast, brand } = useApp();
  const th = THEMES[theme];

  const exportSlides = async () => {
    if (!data) return;
    setExporting(true);
    try {
      const base = (data.title || topic || "carrusel").toLowerCase().replace(/[^a-z0-9áéíóúñ]+/gi, "-").slice(0, 30);
      const files = [];
      for (const s of data.slides) files.push({ name: `${base}-${String(s.n).padStart(2, "0")}.png`, blob: await canvasToBlob(renderSlide(s, data.slides.length, theme, "")) });
      const r = await shareImages(files, data.title);
      haptic.success();
      if (r === "downloaded") toast(`${files.length} imágenes 1080×1350 descargadas`);
      else if (r === "failed") toast("Exportación cancelada", "info");
    } catch (e: any) { toast(e.message || "No se pudieron generar las imágenes", "err"); } finally { setExporting(false); }
  };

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
      <div>
        <div className="mb-1.5 text-[13px] font-medium text-zinc-300">Tema visual</div>
        <div className="grid grid-cols-3 gap-2">
          {(Object.values(THEMES)).map((t) => (
            <button key={t.id} onClick={() => setTheme(t.id)} aria-pressed={theme === t.id} className={cn("min-h-[44px] rounded-xl border p-2 text-xs font-semibold", theme === t.id ? "border-brand-400 ring-2 ring-brand-500/40" : "border-ink-600")}>
              <span className="mb-1 block h-6 rounded-md" style={{ background: `linear-gradient(135deg, ${t.cover[0]}, ${t.cover[1]})`, border: `1px solid ${t.accent}` }} />
              {t.label}
            </button>
          ))}
        </div>
      </div>
      <Button variant="primary" block loading={loading} disabled={!topic.trim()} onClick={() => { setIdx(0); run({ topic, slides }); }}>🎠 Crear carrusel</Button>

      {data && (
        <div className="animate-slide-up">
          <div ref={scroller} onScroll={onScroll} className="no-scrollbar -mx-4 flex snap-x snap-mandatory overflow-x-auto px-4" style={{ scrollbarWidth: "none" }}>
            {data.slides.map((s: any, i: number) => (
              <div key={i} className="mr-3 aspect-[4/5] w-[82%] shrink-0 snap-center first:ml-0 sm:w-[300px]">
                <div className="flex h-full flex-col justify-between rounded-3xl p-5 shadow-xl" style={{ fontFamily: th.font, color: s.kind === "body" && theme === "minimal" ? th.text : "#fff", background: `linear-gradient(160deg, ${(s.kind === "cover" ? th.cover : s.kind === "cta" ? th.cta : th.bg)[0]}, ${(s.kind === "cover" ? th.cover : s.kind === "cta" ? th.cta : th.bg)[1]})`, border: `1px solid ${th.accent}33` }}>
                  <div className="flex items-center justify-between"><Badge tone="zinc">{s.kind === "cover" ? "Portada" : s.kind === "cta" ? "CTA final" : `Slide ${s.n}`}</Badge><span className="text-xs opacity-70">{s.n}/{data.slides.length}</span></div>
                  <div>
                    <h3 className="text-2xl font-extrabold leading-tight">{s.headline}</h3>
                    <p className="mt-3 text-[15px] leading-snug opacity-80">{s.body}</p>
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
          <Button className="mt-3" variant="soft" block loading={exporting} onClick={exportSlides}>🖼️ Guardar slides como imágenes (1080×1350)</Button>
          <ResultActions text={text} save={{ skill_type: "carousel", title: data.title || topic, raw: data }} />
        </div>
      )}
    </SkillShell>
  );
}
