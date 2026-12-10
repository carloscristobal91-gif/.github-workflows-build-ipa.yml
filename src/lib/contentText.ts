import type { ContentItem } from "./types";
import { reelToText } from "./reel";

export const TYPE_META: Record<string, { icon: string; label: string }> = {
  reel: { icon: "🎬", label: "Reel" },
  carousel: { icon: "🎠", label: "Carrusel" },
  story: { icon: "📱", label: "Story" },
  caption: { icon: "✍️", label: "Caption" },
  dm: { icon: "📩", label: "DM" },
  comment: { icon: "💬", label: "Comentarios" },
};

/** Texto plano representativo de un elemento de la biblioteca. */
export function contentToText(c: Pick<ContentItem, "skill_type" | "raw_output" | "humanized_output">): string {
  if (c.humanized_output) return c.humanized_output;
  const r: any = c.raw_output ?? {};
  switch (c.skill_type) {
    case "reel": return reelToText(r.reel ?? r) + ((r.seo_caption?.full ?? r.caption?.full) ? `\n\n— CAPTION —\n${r.seo_caption?.full ?? r.caption.full}` : "");
    case "carousel": return (r.slides ?? []).map((s: any) => `${s.n}. ${s.headline}\n${s.body}`).join("\n\n");
    case "story": return (r.screens ?? []).map((s: any) => `Pantalla ${s.n}: ${s.text}`).join("\n");
    case "caption": return r.full ?? `${r.hook ?? ""}\n\n${r.body ?? ""}\n\n${r.cta ?? ""}`;
    case "dm": return (r.steps ?? []).map((s: any) => `${s.stage}:\n${s.message}`).join("\n\n");
    case "comment": return (r.comments ?? []).map((x: any) => x.text).join("\n\n");
    default: return JSON.stringify(r, null, 2);
  }
}
