/** Texto plano de un reel (para copiar / humanizar). Sin dependencias de servidor. */
export function reelToText(reel: any): string {
  const lines: string[] = [];
  lines.push(`HOOK: ${reel.hook?.text ?? ""}`);
  for (const s of reel.script ?? []) lines.push(`[${s.t}] ${s.voice}`);
  if (reel.cta) lines.push(`CTA: ${reel.cta}`);
  return lines.join("\n");
}
