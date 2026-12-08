// Tarjeta de votación interactiva (A/B/C) para la escena final de un vídeo «Por partes». Se pinta sobre los subtítulos animados.
type G = CanvasRenderingContext2D;
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const spring = (x: number) => { x = clamp(x); return 1 - Math.pow(1 - x, 3) * Math.cos(x * 9) * (1 - x * 0.2); };
export function drawPollCard(g: G, w: number, h: number, lt: number, d: number, opts: string[], acc: string) {
  const start = Math.max(0.2, d * 0.3), u = Math.min(w, h) / 1080, n = Math.min(3, opts.length); const k0 = clamp((lt - start) / 0.5); if (k0 <= 0) return;
  const cw = Math.min(w * 0.88, 960 * u * (w > h ? 1.4 : 1)), rowH = 74 * u, pad = 22 * u, headH = 52 * u, ch = headH + n * (rowH + 12 * u) + pad;
  const bottom = h * 0.665, top = bottom - ch, cx = (w - cw) / 2;
  g.save(); g.globalAlpha = clamp(k0 * 1.4); g.translate(0, (1 - spring(k0)) * 40 * u);
  g.shadowColor = 'rgba(0,0,0,0.5)'; g.shadowBlur = 24 * u; g.fillStyle = 'rgba(8,10,20,0.88)'; g.beginPath(); g.roundRect(cx, top, cw, ch, 28 * u); g.fill(); g.shadowBlur = 0; g.strokeStyle = 'rgba(255,255,255,0.28)'; g.lineWidth = 2.5 * u; g.stroke();
  g.fillStyle = '#fff'; g.font = `900 ${34 * u}px system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('¿QUÉ HARÍAS TÚ? COMENTA 👇', w / 2, top + headH / 2 + 6 * u);
  for (let i = 0; i < n; i++) {
    const k = spring(clamp((lt - start - 0.25 - i * 0.18) / 0.5)); if (k <= 0.01) continue; const y = top + headH + i * (rowH + 12 * u), pulse = 1 + 0.015 * Math.sin(lt * 4 + i);
    g.save(); g.globalAlpha = clamp(k * 1.5); g.translate(w / 2, y + rowH / 2); g.scale(k * pulse, k * pulse); g.translate(-w / 2, -(y + rowH / 2));
    g.fillStyle = 'rgba(255,255,255,0.1)'; g.beginPath(); g.roundRect(cx + pad, y, cw - pad * 2, rowH, rowH / 2); g.fill(); g.strokeStyle = acc; g.lineWidth = 3 * u; g.stroke();
    g.fillStyle = acc; g.beginPath(); g.arc(cx + pad + rowH / 2, y + rowH / 2, rowH * 0.36, 0, 7); g.fill(); g.fillStyle = '#0b0d18'; g.font = `900 ${40 * u}px system-ui, sans-serif`; g.fillText('ABC'[i], cx + pad + rowH / 2, y + rowH / 2 + 3 * u);
    let fs = 36 * u; g.font = `800 ${fs}px system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif`; const maxW = cw - pad * 2 - rowH * 1.2; const tw = g.measureText(opts[i]).width; if (tw > maxW) { fs *= maxW / tw; g.font = `800 ${fs}px system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif`; }
    g.textAlign = 'left'; g.fillStyle = '#fff'; g.fillText(opts[i], cx + pad + rowH * 1.0, y + rowH / 2 + 3 * u); g.textAlign = 'center'; g.restore();
  }
  g.restore();
}
