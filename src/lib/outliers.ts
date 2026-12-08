import { median } from "./utils";

export interface ReelInput { topic: string; views: number }
export interface AccountInput { handle: string; reels: ReelInput[] }
export interface OutlierResult {
  handle: string;
  topic: string;
  views: number;
  median: number;
  ratio: number;
}

export const OUTLIER_MIN_RATIO = 2;
export const MIN_ACCOUNTS = 6;
export const MAX_ACCOUNTS = 12;

/** Interpreta "12.5k", "1,2 M", "340000", "2.3m" → número. */
export function parseViews(raw: string): number {
  const s = raw.trim().toLowerCase().replace(/\s+/g, "");
  const m = s.match(/^([\d.,]+)(k|m|mil|mill|millones)?$/);
  if (!m) return NaN;
  let numStr = m[1];
  const suffix = m[2];
  if (suffix) {
    numStr = numStr.replace(",", ".");
  } else {
    // "340,000" o "340.000" → separadores de miles
    if (/^\d{1,3}([.,]\d{3})+$/.test(numStr)) numStr = numStr.replace(/[.,]/g, "");
    else numStr = numStr.replace(",", ".");
  }
  const n = parseFloat(numStr);
  if (!Number.isFinite(n)) return NaN;
  if (!suffix) return Math.round(n);
  if (suffix === "k" || suffix === "mil") return Math.round(n * 1_000);
  return Math.round(n * 1_000_000);
}

/** Cálculo determinista (en código, nunca por el LLM): mediana por cuenta y ratio vistas/mediana. */
export function computeOutliers(accounts: AccountInput[], minRatio = OUTLIER_MIN_RATIO): { all: OutlierResult[]; winners: OutlierResult[]; medians: Record<string, number> } {
  const medians: Record<string, number> = {};
  const all: OutlierResult[] = [];
  for (const acc of accounts) {
    const valid = acc.reels.filter((r) => r.views > 0);
    const med = median(valid.map((r) => r.views));
    medians[acc.handle] = med;
    for (const r of valid) {
      const ratio = med > 0 ? r.views / med : 0;
      all.push({ handle: acc.handle, topic: r.topic, views: r.views, median: Math.round(med), ratio: Math.round(ratio * 100) / 100 });
    }
  }
  all.sort((a, b) => b.ratio - a.ratio);
  return { all, winners: all.filter((r) => r.ratio >= minRatio), medians };
}

/**
 * Parser local de texto libre. Formatos admitidos:
 *   @cuenta
 *   tema del reel - 12k
 *   otro tema: 340000
 * o una línea por cuenta:  @cuenta: 12k, 8k, 95k, 10k
 */
export function parseOutlierText(text: string): AccountInput[] {
  const accounts: AccountInput[] = [];
  let current: AccountInput | null = null;
  const push = () => { if (current && current.reels.length) accounts.push(current); };

  for (const line0 of text.split(/\r?\n/)) {
    const line = line0.trim();
    if (!line) continue;
    const head = line.match(/^@?([\w.]{2,30})\s*[:\-–]?\s*$/);
    const inline = line.match(/^@([\w.]{2,30})\s*[:\-–]\s*(.+)$/);
    if (inline) {
      push();
      current = { handle: "@" + inline[1], reels: [] };
      inline[2].split(/[,;|]/).forEach((chunk, i) => {
        const v = parseViews(chunk.replace(/vistas|views/gi, ""));
        if (Number.isFinite(v)) current!.reels.push({ topic: `Reel ${i + 1}`, views: v });
      });
      continue;
    }
    if (line.startsWith("@") && head) {
      push();
      current = { handle: "@" + head[1], reels: [] };
      continue;
    }
    const row = line.match(/^(.*?)[\s]*[-–:|]\s*([\d.,]+\s*(?:k|m|mil|mill|millones)?)\s*(?:vistas|views)?$/i);
    if (row && current) {
      const v = parseViews(row[2]);
      if (Number.isFinite(v)) current.reels.push({ topic: row[1].replace(/^[-•*\d.)\s]+/, "").trim() || `Reel ${current.reels.length + 1}`, views: v });
    }
  }
  push();
  return accounts;
}

/** Parsea el campo de reels de una cuenta: líneas "tema - 12k" o lista "12k, 8k, 95k". */
export function parseReelLines(text: string): ReelInput[] {
  const out: ReelInput[] = [];
  const chunks = text.includes("\n") || /[-–:|]\s*[\d]/.test(text) ? text.split(/\r?\n/) : text.split(/[,;]+/);
  for (const raw of chunks) {
    const line = raw.trim();
    if (!line) continue;
    const m = line.match(/^(.*?)[\s]*[-–:|]\s*([\d.,]+\s*(?:k|m|mil|mill|millones)?)\s*(?:vistas|views)?$/i);
    if (m) {
      const v = parseViews(m[2]);
      if (Number.isFinite(v)) { out.push({ topic: m[1].trim() || `Reel ${out.length + 1}`, views: v }); continue; }
    }
    const v = parseViews(line.replace(/(vistas|views)/i, ""));
    if (Number.isFinite(v)) out.push({ topic: `Reel ${out.length + 1}`, views: v });
  }
  return out;
}
