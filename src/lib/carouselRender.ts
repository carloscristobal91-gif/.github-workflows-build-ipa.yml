export type ThemeId = "minimal" | "editorial" | "neon";

export interface CarouselTheme {
  id: ThemeId;
  label: string;
  bg: [string, string]; // degradado vertical
  cover: [string, string];
  cta: [string, string];
  text: string;
  muted: string;
  accent: string;
  chipBg: string;
  chipText: string;
  font: string;
}

export const THEMES: Record<ThemeId, CarouselTheme> = {
  minimal: { id: "minimal", label: "Minimal Claro", bg: ["#ffffff", "#f4f4f5"], cover: ["#111111", "#111111"], cta: ["#111111", "#111111"], text: "#111111", muted: "#52525b", accent: "#7c3aed", chipBg: "#ede9fe", chipText: "#5b21b6", font: "Helvetica, Arial, sans-serif" },
  editorial: { id: "editorial", label: "Dark Editorial", bg: ["#0f0f12", "#17171c"], cover: ["#1c1917", "#0c0a09"], cta: ["#b45309", "#78350f"], text: "#f5f5f4", muted: "#a8a29e", accent: "#fbbf24", chipBg: "#292524", chipText: "#fbbf24", font: "Georgia, 'Times New Roman', serif" },
  neon: { id: "neon", label: "Acento Neón", bg: ["#0a0a1a", "#150a2e"], cover: ["#4c1d95", "#be185d"], cta: ["#065f46", "#0e7490"], text: "#ffffff", muted: "#c4b5fd", accent: "#22d3ee", chipBg: "#1e1b4b", chipText: "#22d3ee", font: "Helvetica, Arial, sans-serif" },
};

export const SLIDE_W = 1080;
export const SLIDE_H = 1350;

export interface SlideData { n: number; kind: "cover" | "body" | "cta" | string; headline: string; body: string; micro_hook?: string }

function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = w; } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

/** Dibuja una diapositiva a 1080×1350 px. */
export function renderSlide(slide: SlideData, total: number, themeId: ThemeId, brand = ""): HTMLCanvasElement {
  const t = THEMES[themeId];
  const c = document.createElement("canvas");
  c.width = SLIDE_W; c.height = SLIDE_H;
  const ctx = c.getContext("2d")!;
  const pair = slide.kind === "cover" ? t.cover : slide.kind === "cta" ? t.cta : t.bg;
  const g = ctx.createLinearGradient(0, 0, SLIDE_W * 0.4, SLIDE_H);
  g.addColorStop(0, pair[0]); g.addColorStop(1, pair[1]);
  ctx.fillStyle = g; ctx.fillRect(0, 0, SLIDE_W, SLIDE_H);

  const special = slide.kind !== "body";
  const dark = themeId !== "minimal" || special;
  const fg = dark ? "#ffffff" : t.text;
  const sub = dark ? "rgba(255,255,255,.82)" : t.muted;
  const PAD = 90;

  // adorno
  ctx.globalAlpha = themeId === "neon" ? 0.25 : 0.08;
  ctx.fillStyle = t.accent;
  ctx.beginPath(); ctx.arc(SLIDE_W - 60, 120, 260, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 1;

  // chip superior
  const label = slide.kind === "cover" ? "PORTADA" : slide.kind === "cta" ? "ÚLTIMO PASO" : `PASO ${slide.n - 1}`;
  ctx.font = `700 34px ${t.font}`;
  const cw = ctx.measureText(label).width + 56;
  ctx.fillStyle = special ? "rgba(255,255,255,.18)" : t.chipBg;
  ctx.beginPath(); ctx.roundRect(PAD, PAD, cw, 70, 35); ctx.fill();
  ctx.fillStyle = special ? "#fff" : t.chipText;
  ctx.textBaseline = "middle";
  ctx.fillText(label, PAD + 28, PAD + 36);

  // titular
  const hSize = slide.kind === "cover" ? 104 : 84;
  ctx.textBaseline = "alphabetic";
  ctx.font = `800 ${hSize}px ${t.font}`;
  let hl = wrap(ctx, slide.headline, SLIDE_W - PAD * 2);
  let hs = hSize;
  while (hl.length > 5 && hs > 56) { hs -= 6; ctx.font = `800 ${hs}px ${t.font}`; hl = wrap(ctx, slide.headline, SLIDE_W - PAD * 2); }
  const lh = hs * 1.12;
  ctx.font = `700 44px ${t.font}`;
  const bl = wrap(ctx, slide.body, SLIDE_W - PAD * 2);
  const blockH = hl.length * lh + 50 + bl.length * 62;
  let y = Math.max(PAD + 200, (SLIDE_H - blockH) / 2 + hs * 0.6);

  ctx.font = `800 ${hs}px ${t.font}`;
  ctx.fillStyle = fg;
  for (const l of hl) { ctx.fillText(l, PAD, y); y += lh; }
  // subrayado de acento
  ctx.fillStyle = t.accent; ctx.fillRect(PAD, y - lh + 40, 140, 10);
  y += 40;
  ctx.font = `500 44px ${t.font}`;
  ctx.fillStyle = sub;
  for (const l of bl) { ctx.fillText(l, PAD, y); y += 62; }

  // micro-hook
  if (slide.micro_hook) {
    ctx.font = `700 40px ${t.font}`;
    ctx.fillStyle = special ? "#fff" : t.accent;
    const mh = wrap(ctx, slide.micro_hook, SLIDE_W - PAD * 2 - 120);
    let my = SLIDE_H - PAD - 90 - (mh.length - 1) * 52;
    for (const l of mh) { ctx.fillText(l, PAD, my); my += 52; }
  }

  // pie
  ctx.font = `600 32px ${t.font}`;
  ctx.fillStyle = dark ? "rgba(255,255,255,.6)" : t.muted;
  ctx.fillText(brand ? `@${brand.replace(/^@/, "")}` : "", PAD, SLIDE_H - 50);
  const num = `${slide.n}/${total}`;
  ctx.fillText(num, SLIDE_W - PAD - ctx.measureText(num).width, SLIDE_H - 50);
  return c;
}

export function canvasToBlob(c: HTMLCanvasElement): Promise<Blob> {
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("No se pudo generar la imagen"))), "image/png"));
}
