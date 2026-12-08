import { blockById, catOf, PALETTES, type Block, type Palette, type Scene } from './blocks';

type C = CanvasRenderingContext2D;
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const outCubic = (x: number) => 1 - Math.pow(1 - clamp(x), 3);
const outBack = (x: number) => { x = clamp(x); const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
const inOut = (x: number) => { x = clamp(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
const rnd = (i: number) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const FONT = 'Inter, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const font = (c: C, px: number, wgt = 800) => { c.font = `${wgt} ${px}px ${FONT}`; };

export function wrap(c: C, text: string, maxW: number): string[] {
  const out: string[] = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const w of para.split(/\s+/).filter(Boolean)) {
      const t = line ? line + ' ' + w : w;
      if (c.measureText(t).width > maxW && line) { out.push(line); line = w; } else line = t;
    }
    if (line) out.push(line);
  }
  return out.length ? out : [''];
}
/** Ajusta el tamaño de fuente para que el texto quepa en maxW × maxH. */
function fit(c: C, text: string, maxW: number, maxH: number, start: number, wgt = 800) {
  let px = start;
  for (; px > 18; px -= 4) { font(c, px, wgt); if (wrap(c, text, maxW).length * px * 1.15 <= maxH) break; }
  font(c, px, wgt);
  return { px, lines: wrap(c, text, maxW) };
}

function bg(c: C, w: number, h: number, t: number, P: Palette, style: number) {
  const g = c.createLinearGradient(0, 0, w * 0.4 + Math.sin(t * 0.6) * 60, h);
  g.addColorStop(0, P.a); g.addColorStop(1, P.b);
  c.fillStyle = g; c.fillRect(0, 0, w, h);
  c.save();
  if (style === 0) {
    for (let i = 0; i < 4; i++) {
      const x = w * (0.5 + 0.4 * Math.sin(t * 0.5 + i * 1.7)), y = h * (0.5 + 0.35 * Math.cos(t * 0.4 + i * 2.3)), r = Math.max(w, h) * 0.45;
      const rg = c.createRadialGradient(x, y, 0, x, y, r);
      rg.addColorStop(0, P.acc + '55'); rg.addColorStop(1, P.acc + '00');
      c.fillStyle = rg; c.fillRect(0, 0, w, h);
    }
  } else if (style === 1) {
    c.strokeStyle = P.acc + '66'; c.lineWidth = 2;
    const hy = h * 0.55;
    for (let i = 0; i < 14; i++) { const k = ((i + (t * 1.2) % 1) / 14); const y = hy + (h - hy) * k * k; c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
    for (let i = -10; i <= 10; i++) { c.beginPath(); c.moveTo(w / 2 + i * 8, hy); c.lineTo(w / 2 + i * w * 0.12, h); c.stroke(); }
    const sg = c.createLinearGradient(0, hy - 200, 0, hy); sg.addColorStop(0, P.acc + '00'); sg.addColorStop(1, P.acc + '66');
    c.fillStyle = sg; c.fillRect(0, hy - 200, w, 200);
  } else if (style === 2) {
    for (let k = 0; k < 4; k++) {
      c.beginPath(); c.moveTo(0, h);
      for (let x = 0; x <= w; x += 12) c.lineTo(x, h * (0.55 + k * 0.1) + Math.sin(x * 0.01 + t * (0.8 + k * 0.3) + k) * (24 + k * 8));
      c.lineTo(w, h); c.closePath(); c.fillStyle = P.acc + (['22', '33', '44', '55'][k]); c.fill();
    }
  } else if (style === 3) {
    for (let i = 0; i < 18; i++) {
      const r = 20 + rnd(i) * 70, x = rnd(i + 40) * w, y = ((rnd(i + 80) * h - t * (20 + rnd(i + 3) * 40)) % (h + 200) + h + 200) % (h + 200) - 100;
      c.globalAlpha = 0.12 + rnd(i + 9) * 0.25; c.fillStyle = i % 3 ? P.acc : P.txt; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
    }
  } else {
    c.translate(w / 2, h * 0.4);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + t * 0.25;
      c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, Math.max(w, h), a, a + 0.09); c.closePath();
      c.fillStyle = P.acc + '22'; c.fill();
    }
  }
  c.restore();
}

function shadowText(c: C, s: string, x: number, y: number, col: string, blur = 18) {
  c.save(); c.shadowColor = 'rgba(0,0,0,.55)'; c.shadowBlur = blur; c.fillStyle = col; c.fillText(s, x, y); c.restore();
}
function centerBlock(c: C, lines: string[], px: number, cx: number, cy: number, fn: (line: string, x: number, y: number, i: number) => void) {
  const lh = px * 1.15, y0 = cy - ((lines.length - 1) * lh) / 2;
  lines.forEach((l, i) => fn(l, cx, y0 + i * lh, i));
}
function rr(c: C, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath(); c.roundRect ? c.roundRect(x, y, w, h, r) : c.rect(x, y, w, h);
}

// ---------------------------- INTROS ----------------------------
function intro(c: C, w: number, h: number, t: number, d: number, P: Palette, v: number, text: string, sub: string) {
  const { px, lines } = fit(c, text, w * 0.84, h * 0.4, Math.min(w * 0.17, 150));
  c.textAlign = 'center'; c.textBaseline = 'middle';
  const cx = w / 2, cy = h / 2;
  if (v === 0) {
    const k = outCubic(t / 1.4), s = 1.5 - 0.5 * k;
    c.save(); c.translate(cx, cy); c.scale(s, s); c.globalAlpha = clamp(t / 0.8); font(c, px);
    centerBlock(c, lines, px, 0, 0, (l, x, y) => shadowText(c, l, x, y, P.txt, 30));
    c.restore();
    c.fillStyle = P.acc; const lw = w * 0.5 * outCubic((t - 0.6) / 1); c.fillRect(cx - lw / 2, cy + lines.length * px * 0.62 + 20, lw, 6);
  } else if (v === 1) {
    font(c, px);
    centerBlock(c, lines, px, cx, cy, (l, x, y) => { c.fillStyle = P.txt + '55'; c.fillText(l, x, y); });
    const sx = -w * 0.3 + (w * 1.6) * inOut(t / (d * 0.8));
    centerBlock(c, lines, px, cx, cy, (l, x, y) => {
      const g = c.createLinearGradient(sx - 160, 0, sx + 160, 0);
      g.addColorStop(0, P.txt + '00'); g.addColorStop(0.5, '#ffffff'); g.addColorStop(1, P.txt + '00');
      c.fillStyle = g; c.fillText(l, x, y);
    });
  } else if (v === 2) {
    font(c, px);
    const j = Math.floor(t * 18), glitch = (t % 0.9) < 0.18 || t < 0.5;
    c.globalCompositeOperation = 'lighter';
    const off = glitch ? 10 + rnd(j) * 22 : 4;
    ([['#ff0044', -off], ['#00e5ff', off], ['#ffffff', 0]] as const).forEach(([col, o]) => {
      c.fillStyle = col; c.globalAlpha = col === '#ffffff' ? 1 : 0.8;
      centerBlock(c, lines, px, cx + o, cy + (glitch ? (rnd(j + 5) - 0.5) * 12 : 0), (l, x, y) => c.fillText(l, x, y));
    });
    c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
    if (glitch) for (let i = 0; i < 5; i++) { c.fillStyle = P.acc + '66'; c.fillRect(0, rnd(j * 9 + i) * h, w, 3 + rnd(j + i) * 8); }
  } else if (v === 3) {
    const k = inOut(t / 1.8);
    for (let i = 0; i < 130; i++) {
      const a = rnd(i) * 6.283, r0 = Math.max(w, h) * (0.5 + rnd(i + 1) * 0.5);
      const tx = cx + (rnd(i + 2) - 0.5) * w * 0.6, ty = cy + (rnd(i + 3) - 0.5) * px * 1.2;
      const x = cx + Math.cos(a) * r0 * (1 - k) + (tx - cx) * k, y = cy + Math.sin(a) * r0 * (1 - k) + (ty - cy) * k;
      c.fillStyle = i % 4 ? P.acc : P.txt; c.globalAlpha = 0.9 * (1 - 0.6 * k); c.beginPath(); c.arc(x, y, 3 + rnd(i + 4) * 4, 0, 7); c.fill();
    }
    c.globalAlpha = clamp((t - 1.5) / 0.7); font(c, px);
    centerBlock(c, lines, px, cx, cy, (l, x, y) => shadowText(c, l, x, y, P.txt, 24)); c.globalAlpha = 1;
  } else {
    font(c, px); centerBlock(c, lines, px, cx, cy, (l, x, y) => c.fillText(l, x, y));
    c.fillStyle = '#000'; const k = outCubic((t - 0.4) / 1.2);
    c.fillStyle = P.b; c.fillRect(0, 0, w, h / 2 * (1 - k)); c.fillRect(0, h - h / 2 * (1 - k), w, h / 2 * (1 - k));
    c.fillStyle = P.acc; c.fillRect(0, h / 2 * (1 - k) - 4, w, 4); c.fillRect(0, h - h / 2 * (1 - k), w, 4);
  }
  if (sub) { c.globalAlpha = clamp((t - 1.2) / 0.6); font(c, w * 0.045, 500); c.fillStyle = P.acc; c.textAlign = 'center'; c.fillText(sub.toUpperCase(), cx, cy + px * lines.length * 0.62 + 70); c.globalAlpha = 1; }
}

// ---------------------------- TEXTO ----------------------------
function textAnim(c: C, w: number, h: number, t: number, d: number, P: Palette, v: number, text: string, sub: string) {
  const { px, lines } = fit(c, text, w * 0.84, h * 0.5, Math.min(w * 0.13, 120));
  c.textAlign = 'left'; c.textBaseline = 'middle';
  const lh = px * 1.2, y0 = h / 2 - ((lines.length - 1) * lh) / 2;
  const total = text.replace(/\n/g, '').length;
  if (v === 0) {
    let shown = Math.floor(clamp(t / (d * 0.7)) * total), acc = 0;
    lines.forEach((l, i) => {
      const part = l.slice(0, Math.max(0, Math.min(l.length, shown - acc))); acc += l.length + 1;
      c.fillStyle = P.txt; c.textAlign = 'left'; c.fillText(part, w * 0.08, y0 + i * lh);
      if (part.length < l.length || i === lines.length - 1) { if (part.length > 0 || i === 0) { if (Math.floor(t * 2.5) % 2 === 0 && part.length <= l.length && (shown - acc + l.length + 1 > 0)) { c.fillStyle = P.acc; c.fillRect(w * 0.08 + c.measureText(part).width + 6, y0 + i * lh - px * 0.45, px * 0.08, px * 0.9); } } }
    });
  } else if (v === 1 || v === 3) {
    let n = 0;
    lines.forEach((l, i) => {
      const lw = c.measureText(l).width; let x = (w - lw) / 2;
      for (const ch of l) {
        const cw = c.measureText(ch).width;
        let dy = 0, a = 1;
        if (v === 1) { const k = clamp((t - n * 0.045) / 0.6); dy = -(1 - outBack(k)) * px * 1.4; a = clamp(k * 3); }
        else dy = Math.sin(t * 4 + n * 0.5) * px * 0.18;
        c.globalAlpha = a; c.fillStyle = v === 3 && n % 5 === 0 ? P.acc : P.txt; c.fillText(ch, x, y0 + i * lh + dy);
        x += cw; n++;
      }
      n++;
    });
    c.globalAlpha = 1;
  } else if (v === 2) {
    const words = lines.join(' ').split(' '); const idx = Math.min(words.length - 1, Math.floor((t / (d * 0.85)) * words.length));
    c.textAlign = 'center';
    const k = outBack((t * words.length / (d * 0.85)) % 1);
    c.save(); c.translate(w / 2, h / 2); c.scale(0.6 + 0.4 * k, 0.6 + 0.4 * k);
    font(c, Math.min(px * 1.5, w * 0.2)); shadowText(c, words[idx], 0, 0, P.acc, 24); c.restore();
    font(c, w * 0.04, 500); c.fillStyle = P.txt + '99'; c.fillText(`${idx + 1} / ${words.length}`, w / 2, h * 0.75);
  } else {
    c.textAlign = 'center';
    const k = clamp(t / 1.6);
    for (let g = 5; g >= 0; g--) {
      c.globalAlpha = (g === 0 ? k : 0.12) * clamp(k * 2); const sp = (1 - k) * g * 14;
      lines.forEach((l, i) => { c.fillStyle = g === 0 ? P.txt : P.acc; c.fillText(l, w / 2 + (g % 2 ? sp : -sp), h / 2 + (i - (lines.length - 1) / 2) * lh); });
    }
    c.globalAlpha = 1;
  }
  if (sub) { font(c, w * 0.04, 500); c.textAlign = 'center'; c.fillStyle = P.acc; c.fillText(sub, w / 2, h * 0.8); }
}

// ---------------------------- LOWER THIRDS ----------------------------
function lower(c: C, w: number, h: number, t: number, d: number, P: Palette, v: number, text: string, sub: string) {
  const inK = outCubic(t / 0.7), outK = 1 - outCubic((t - (d - 0.6)) / 0.5), k = Math.min(inK, outK);
  const nPx = w * 0.062, sPx = w * 0.037, y = h * 0.74, x0 = w * 0.06, bw = w * 0.82;
  c.textBaseline = 'middle'; c.textAlign = 'left';
  // silueta de fondo (sujeto ficticio)
  c.fillStyle = 'rgba(255,255,255,.06)'; c.beginPath(); c.arc(w * 0.5, h * 0.36, w * 0.17, 0, 7); c.fill();
  rr(c, w * 0.22, h * 0.5, w * 0.56, h * 0.4, w * 0.28); c.fill();
  c.save();
  if (v === 0) {
    c.translate(-(1 - k) * w, 0);
    c.fillStyle = P.acc; c.fillRect(x0, y, bw * 0.02, nPx * 2.4);
    c.fillStyle = 'rgba(0,0,0,.72)'; c.fillRect(x0 + bw * 0.02, y, bw * 0.98, nPx * 2.4);
    font(c, nPx); c.fillStyle = P.txt; c.fillText(text, x0 + bw * 0.06, y + nPx * 0.85);
    font(c, sPx, 500); c.fillStyle = P.acc; c.fillText(sub, x0 + bw * 0.06, y + nPx * 1.75);
  } else if (v === 1) {
    c.globalAlpha = k; c.translate(x0, y + (1 - k) * 40);
    rr(c, 0, 0, bw, nPx * 2.5, nPx * 0.7); c.fillStyle = 'rgba(20,20,30,.78)'; c.fill(); c.strokeStyle = P.acc + 'aa'; c.lineWidth = 2; c.stroke();
    c.fillStyle = P.acc; c.beginPath(); c.arc(nPx * 0.9, nPx * 1.25, nPx * 0.28, 0, 7); c.fill();
    font(c, nPx); c.fillStyle = P.txt; c.fillText(text, nPx * 1.6, nPx * 0.9);
    font(c, sPx, 500); c.fillStyle = P.txt + 'bb'; c.fillText(sub, nPx * 1.6, nPx * 1.8);
  } else if (v === 2) {
    c.fillStyle = P.acc; c.fillRect(x0, y - 8, bw * k, 5);
    c.globalAlpha = clamp(k * 1.5 - 0.3); c.translate(0, (1 - k) * 20);
    font(c, nPx); c.fillStyle = P.txt; c.fillText(text, x0, y + nPx * 0.9);
    font(c, sPx, 500); c.fillStyle = P.acc; c.fillText(sub, x0, y + nPx * 1.8);
  } else if (v === 3) {
    c.translate((1 - k) * -w * 0.6, 0);
    font(c, nPx); const pw = Math.max(c.measureText(text).width, c.measureText(sub).width * 0.9) + nPx * 3.2;
    rr(c, x0, y, pw, nPx * 2.5, nPx * 1.25); c.fillStyle = P.acc; c.fill();
    c.fillStyle = P.b; c.beginPath(); c.arc(x0 + nPx * 1.25, y + nPx * 1.25, nPx * 0.85, 0, 7); c.fill();
    c.fillStyle = P.acc; c.textAlign = 'center'; c.fillText((text[0] || 'A').toUpperCase(), x0 + nPx * 1.25, y + nPx * 1.3); c.textAlign = 'left';
    c.fillStyle = P.b; c.fillText(text, x0 + nPx * 2.5, y + nPx * 0.9); font(c, sPx, 600); c.fillText(sub, x0 + nPx * 2.5, y + nPx * 1.8);
  } else {
    c.translate(-(1 - k) * w, 0);
    c.fillStyle = P.acc; c.beginPath(); c.moveTo(x0 + 40, y); c.lineTo(x0 + bw, y); c.lineTo(x0 + bw - 40, y + nPx * 1.5); c.lineTo(x0, y + nPx * 1.5); c.closePath(); c.fill();
    c.fillStyle = 'rgba(0,0,0,.8)'; c.beginPath(); c.moveTo(x0 + 10, y + nPx * 1.5); c.lineTo(x0 + bw * 0.8, y + nPx * 1.5); c.lineTo(x0 + bw * 0.8 - 30, y + nPx * 2.5); c.lineTo(x0 - 20, y + nPx * 2.5); c.closePath(); c.fill();
    font(c, nPx); c.fillStyle = P.b; c.fillText(text, x0 + 60, y + nPx * 0.75);
    font(c, sPx, 600); c.fillStyle = P.txt; c.fillText(sub, x0 + 30, y + nPx * 2.0);
  }
  c.restore();
}

// ---------------------------- TRANSICIONES ----------------------------
function frameA(c: C, w: number, h: number, t: number, P: Palette) { bg(c, w, h, t, P, 0); }
function frameB(c: C, w: number, h: number, t: number, P: Palette, text: string) {
  const g = c.createLinearGradient(0, 0, w, h); g.addColorStop(0, P.acc); g.addColorStop(1, P.a); c.fillStyle = g; c.fillRect(0, 0, w, h);
  if (text) { const { px, lines } = fit(c, text, w * 0.8, h * 0.3, w * 0.14); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = P.b; centerBlock(c, lines, px, w / 2, h / 2, (l, x, y) => c.fillText(l, x, y)); }
}
function trans(c: C, w: number, h: number, t: number, d: number, P: Palette, v: number, text: string) {
  const p = inOut(t / d);
  frameA(c, w, h, t, P);
  c.save();
  if (v === 0) {
    const off = (p * 1.4 - 0.2) * (w + h);
    c.beginPath(); c.moveTo(0, 0); c.lineTo(off, 0); c.lineTo(off - h * 0.5, h); c.lineTo(0, h); c.closePath(); c.clip(); frameB(c, w, h, t, P, text);
  } else if (v === 1) {
    c.beginPath(); c.arc(w / 2, h / 2, p * Math.hypot(w, h) * 0.55, 0, 7); c.clip(); frameB(c, w, h, t, P, text);
  } else if (v === 2) {
    const n = 8; c.beginPath();
    for (let i = 0; i < n; i++) { const bh = h / n; c.rect(0, i * bh, w, bh * clamp(p * 1.6 - (i / n) * 0.6)); }
    c.clip(); frameB(c, w, h, t, P, text);
  } else if (v === 3) {
    c.restore(); c.save(); const n = 14, j = Math.floor(t * 20);
    for (let i = 0; i < n; i++) {
      const y = (i * h) / n, sh = h / n + 1, on = rnd(i + j * 3) < p * 1.2; const dx = on ? (rnd(i * 7 + j) - 0.5) * 80 * (1 - Math.abs(p - 0.5) * 2) : 0;
      c.save(); c.beginPath(); c.rect(0, y, w, sh); c.clip(); c.translate(dx, 0); if (on) frameB(c, w, h, t, P, text); else frameA(c, w, h, t, P); c.restore();
    }
  } else {
    const s = 1 + p * 0.6; c.translate(w / 2, h / 2); c.scale(s, s); c.translate(-w / 2, -h / 2); c.globalAlpha = p; frameB(c, w, h, t, P, text);
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = Math.max(0, 1 - Math.abs(p - 0.5) * 3); c.fillStyle = '#fff'; c.fillRect(0, 0, w, h);
  }
  c.restore();
}

// ---------------------------- REDES SOCIALES ----------------------------
function heart(c: C, x: number, y: number, s: number, col: string) {
  c.save(); c.translate(x, y); c.scale(s, s); c.fillStyle = col; c.beginPath();
  c.moveTo(0, 0.35); c.bezierCurveTo(-1, -0.4, -0.5, -1, 0, -0.45); c.bezierCurveTo(0.5, -1, 1, -0.4, 0, 0.35); c.fill(); c.restore();
}
function social(c: C, w: number, h: number, t: number, d: number, P: Palette, v: number, text: string, sub: string) {
  c.textBaseline = 'middle'; c.textAlign = 'center';
  const px = w * 0.055;
  if (v === 0) {
    const k = outBack(t / 0.7); c.save(); c.translate(w / 2, h / 2); c.scale(k, k);
    rr(c, -w * 0.4, -h * 0.13, w * 0.8, h * 0.26, 36); c.fillStyle = 'rgba(15,15,25,.85)'; c.fill();
    c.fillStyle = P.acc; c.beginPath(); c.arc(-w * 0.26, -h * 0.03, w * 0.09, 0, 7); c.fill();
    font(c, px * 0.9); c.fillStyle = P.b; c.fillText((text.replace('@', '')[0] || 'T').toUpperCase(), -w * 0.26, -h * 0.03);
    c.textAlign = 'left'; c.fillStyle = P.txt; font(c, px); c.fillText(text, -w * 0.14, -h * 0.05); font(c, px * 0.65, 500); c.fillStyle = P.txt + 'aa'; c.fillText(sub, -w * 0.14, -h * 0.005);
    const done = t > d * 0.5, press = done ? 0 : Math.sin(clamp((t - d * 0.4) / (d * 0.1)) * Math.PI);
    c.textAlign = 'center'; rr(c, -w * 0.33, h * 0.04, w * 0.66, h * 0.065 * (1 - press * 0.08), 24); c.fillStyle = done ? '#2b2b3a' : P.acc; c.fill();
    font(c, px * 0.85); c.fillStyle = done ? P.txt : P.b; c.fillText(done ? 'Siguiendo ✓' : 'Seguir', 0, h * 0.0725);
    c.restore();
    if (done) for (let i = 0; i < 8; i++) { const q = clamp((t - d * 0.5 - i * 0.08) / 1.4); heart(c, w * (0.3 + rnd(i) * 0.4) + Math.sin(q * 6 + i) * 20, h * 0.62 - q * h * 0.35, 40 + rnd(i + 3) * 30, P.acc); }
  } else if (v === 1) {
    for (let i = 0; i < 4; i++) { const f = clamp((t / d) * 4 - i); rr(c, w * 0.04 + i * w * 0.24, h * 0.045, w * 0.22, 8, 4); c.fillStyle = 'rgba(255,255,255,.3)'; c.fill(); rr(c, w * 0.04 + i * w * 0.24, h * 0.045, w * 0.22 * f, 8, 4); c.fillStyle = '#fff'; c.fill(); }
    c.fillStyle = P.acc; c.beginPath(); c.arc(w * 0.1, h * 0.09, w * 0.045, 0, 7); c.fill(); c.textAlign = 'left'; font(c, px * 0.8); c.fillStyle = '#fff'; c.fillText(text, w * 0.17, h * 0.09);
    font(c, px * 0.55, 500); c.fillStyle = '#fffa'; c.fillText(`${Math.floor(t)}s`, w * 0.17 + c.measureText(text).width * 0 + 0, h * 0.113);
    const k = outCubic((t - 0.3) / 0.6); c.globalAlpha = k; c.textAlign = 'center'; const f = fit(c, sub || text, w * 0.8, h * 0.2, w * 0.1);
    rr(c, w * 0.08, h * 0.62 - f.px, w * 0.84, f.lines.length * f.px * 1.2 + f.px, 28); c.fillStyle = 'rgba(0,0,0,.55)'; c.fill();
    c.fillStyle = P.txt; centerBlock(c, f.lines, f.px, w / 2, h * 0.62 + (f.lines.length - 1) * f.px * 0.35, (l, x, y) => c.fillText(l, x, y)); c.globalAlpha = 1;
  } else if (v === 2) {
    c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 3; rr(c, 14, 14, w - 28, h - 28, 40); c.stroke();
    const icons = [['♥', '12.4K'], ['💬', '842'], ['➤', '3.1K']];
    icons.forEach(([ic, n], i) => { const y = h * (0.52 + i * 0.1) + Math.sin(t * 3 + i) * (i === 0 ? 6 : 0); c.fillStyle = 'rgba(255,255,255,.15)'; c.beginPath(); c.arc(w * 0.9, y, w * 0.055, 0, 7); c.fill(); font(c, px); c.fillStyle = i === 0 ? '#ff2d55' : '#fff'; c.fillText(ic, w * 0.9, y); font(c, px * 0.5, 600); c.fillStyle = '#fff'; c.fillText(n, w * 0.9, y + w * 0.085); });
    c.textAlign = 'left'; font(c, px); c.fillStyle = '#fff'; c.fillText(text, w * 0.06, h * 0.82); font(c, px * 0.7, 500); c.fillStyle = '#fffd'; c.fillText(sub, w * 0.06, h * 0.865);
    c.save(); c.translate(w * 0.9, h * 0.88); c.rotate(t * 2); c.fillStyle = '#111'; c.beginPath(); c.arc(0, 0, w * 0.05, 0, 7); c.fill(); c.fillStyle = P.acc; c.beginPath(); c.arc(0, 0, w * 0.02, 0, 7); c.fill(); c.restore();
  } else if (v === 3) {
    const pulse = 0.85 + Math.abs(Math.sin(t * 3)) * 0.15;
    rr(c, w * 0.06, h * 0.06, w * 0.3, h * 0.05, 14); c.fillStyle = `rgba(255,0,60,${pulse})`; c.fill(); font(c, px * 0.7); c.fillStyle = '#fff'; c.fillText('● EN VIVO', w * 0.21, h * 0.085);
    rr(c, w * 0.4, h * 0.06, w * 0.24, h * 0.05, 14); c.fillStyle = 'rgba(0,0,0,.55)'; c.fill(); c.fillStyle = '#fff'; c.fillText('👁 ' + Math.floor(120 + t * 340), w * 0.52, h * 0.085);
    const msgs = [text, sub || '¡Qué buen directo!', '🔥🔥🔥', 'Lo mejor del día', 'Saludos desde México', '❤️'];
    for (let i = 0; i < 5; i++) { const q = (t * 0.9 - i * 0.55); if (q < 0 || q > 2.2) continue; const y = h * 0.82 - q * h * 0.1; c.globalAlpha = clamp(Math.min(q * 3, (2.2 - q) * 2)); c.textAlign = 'left'; font(c, px * 0.65, 600); const tw = c.measureText(msgs[i % msgs.length]).width + 40; rr(c, w * 0.05, y - 24, tw, 48, 24); c.fillStyle = 'rgba(0,0,0,.55)'; c.fill(); c.fillStyle = i % 2 ? P.acc : '#fff'; c.fillText(msgs[i % msgs.length], w * 0.05 + 20, y); }
    c.globalAlpha = 1;
  } else {
    const k = outBack(t / 0.6); c.save(); c.translate(w / 2, h / 2); c.scale(k, k); c.textAlign = 'left';
    const f = fit(c, text, w * 0.6, h * 0.2, w * 0.07); const bh = f.lines.length * f.px * 1.2 + f.px * 2.2;
    rr(c, -w * 0.4, -bh / 2, w * 0.8, bh, 36); c.fillStyle = '#fff'; c.fill();
    c.fillStyle = '#6b7280'; font(c, f.px * 0.6, 700); c.fillText(sub || '@usuario', -w * 0.36, -bh / 2 + f.px * 0.8);
    font(c, f.px, 600); c.fillStyle = '#111'; f.lines.forEach((l, i) => c.fillText(l, -w * 0.36, -bh / 2 + f.px * 1.9 + i * f.px * 1.2));
    c.restore();
    for (let i = 0; i < 6; i++) { const q = clamp((t - 0.7 - i * 0.12) / 1.6); heart(c, w * 0.2 + rnd(i) * w * 0.6, h * 0.7 - q * h * 0.3, 36, P.acc); }
  }
  c.textAlign = 'center';
}

// ---------------------------- CTA ----------------------------
function cta(c: C, w: number, h: number, t: number, d: number, P: Palette, v: number, text: string, sub: string) {
  c.textBaseline = 'middle'; c.textAlign = 'center'; const px = w * 0.08, cx = w / 2, cy = h / 2;
  if (v === 0) {
    const k = outBack(t / 0.6), pulse = 1 + Math.sin(t * 6) * 0.04;
    for (let i = 0; i < 3; i++) { const q = ((t * 0.8 + i / 3) % 1); c.strokeStyle = `rgba(255,40,60,${0.5 * (1 - q)})`; c.lineWidth = 6; rr(c, cx - w * 0.3 - q * 80, cy - px * 1.2 - q * 40, w * 0.6 + q * 160, px * 2.4 + q * 80, 60); c.stroke(); }
    c.save(); c.translate(cx, cy); c.scale(k * pulse, k * pulse); const f = fit(c, text, w * 0.55, px * 2, px);
    rr(c, -w * 0.3, -px * 1.2, w * 0.6, px * 2.4, 60); c.fillStyle = '#ff1f3d'; c.fill(); c.fillStyle = '#fff'; c.fillText('▶  ' + text, 0, 0); c.restore();
    font(c, w * 0.045, 500); c.fillStyle = P.txt; c.fillText(sub, cx, cy + px * 2.4);
  } else if (v === 1) {
    for (let i = 0; i < 3; i++) { const q = ((t * 1.1 + i * 0.25) % 1); c.globalAlpha = Math.sin(q * Math.PI); c.strokeStyle = P.acc; c.lineWidth = 12; c.lineCap = 'round'; const y = h * 0.8 - q * h * 0.18 - i * 50; c.beginPath(); c.moveTo(cx - 50, y + 24); c.lineTo(cx, y - 14); c.lineTo(cx + 50, y + 24); c.stroke(); }
    c.globalAlpha = 1; const f = fit(c, text, w * 0.8, h * 0.2, px * 1.2); c.fillStyle = P.txt; centerBlock(c, f.lines, f.px, cx, h * 0.5, (l, x, y) => shadowText(c, l, x, y, P.txt));
    font(c, w * 0.045, 500); c.fillStyle = P.acc; c.fillText(sub, cx, h * 0.5 + f.px * 1.2);
  } else if (v === 2) {
    const bounce = Math.abs(Math.sin(t * 4)) * 30; c.fillStyle = P.acc; c.beginPath(); c.moveTo(cx, h * 0.22 - bounce); c.lineTo(cx + 55, h * 0.3 - bounce); c.lineTo(cx + 18, h * 0.3 - bounce); c.lineTo(cx + 18, h * 0.38); c.lineTo(cx - 18, h * 0.38); c.lineTo(cx - 18, h * 0.3 - bounce); c.lineTo(cx - 55, h * 0.3 - bounce); c.closePath(); c.fill();
    const k = outBack((t - 0.2) / 0.6); c.save(); c.translate(cx, h * 0.5); c.scale(k, k); font(c, px * 0.9); const tw = c.measureText('🔗 ' + text).width + 80; rr(c, -tw / 2, -px * 0.9, tw, px * 1.8, px); c.fillStyle = '#fff'; c.fill(); c.fillStyle = '#111'; c.fillText('🔗 ' + text, 0, 0); c.restore();
    font(c, w * 0.045, 500); c.fillStyle = P.txt; c.fillText(sub, cx, h * 0.6);
  } else if (v === 3) {
    const n = 3 - Math.min(2, Math.floor(t / (d / 3.4))), q = (t / (d / 3.4)) % 1;
    if (t < d * 0.85) { c.strokeStyle = P.acc; c.lineWidth = 14; c.beginPath(); c.arc(cx, cy, w * 0.25, -Math.PI / 2, -Math.PI / 2 + (1 - q) * 6.283); c.stroke(); c.save(); c.translate(cx, cy); const s = 1 + (1 - q) * 0.25; c.scale(s, s); font(c, w * 0.3); c.fillStyle = P.txt; c.fillText(String(n), 0, 0); c.restore(); }
    else { const k = outBack((t - d * 0.85) / 0.4); c.save(); c.translate(cx, cy); c.scale(k, k); const f = fit(c, text, w * 0.8, h * 0.3, px * 1.3); c.fillStyle = P.acc; centerBlock(c, f.lines, f.px, 0, 0, (l, x, y) => c.fillText(l, x, y)); c.restore(); }
  } else {
    const b = Math.abs(Math.sin(t * 3.5)) * 50; const f = fit(c, text, w * 0.8, h * 0.25, px * 1.2); c.fillStyle = P.txt; centerBlock(c, f.lines, f.px, cx, h * 0.38, (l, x, y) => shadowText(c, l, x, y, P.txt));
    font(c, w * 0.045, 500); c.fillStyle = P.acc; c.fillText(sub, cx, h * 0.38 + f.px * 1.1);
    c.fillStyle = P.acc; c.beginPath(); const y = h * 0.62 + b; c.moveTo(cx, y + 90); c.lineTo(cx + 70, y + 10); c.lineTo(cx + 24, y + 10); c.lineTo(cx + 24, y - 70); c.lineTo(cx - 24, y - 70); c.lineTo(cx - 24, y + 10); c.lineTo(cx - 70, y + 10); c.closePath(); c.fill();
  }
}

// ---------------------------- SUBTÍTULOS ----------------------------
export function drawCaption(c: C, w: number, h: number, words: string[], active: number, P: Palette, v: number, tIn = 1, yFrac = 0.72) {
  const px = w * 0.07; c.textAlign = 'left'; c.textBaseline = 'middle';
  const st = v === 3 ? [active] : v === 4 ? words.map((_, i) => i).filter((i) => i <= active) : words.map((_, i) => i);
  const wd = st.map((i) => words[i]);
  font(c, px, 800);
  const lines: { s: number[]; w: number }[] = []; let cur: number[] = [], cw = 0; const sp = px * 0.28;
  st.forEach((i) => { const ww = c.measureText(words[i]).width; if (cur.length && cw + ww > w * 0.84) { lines.push({ s: cur, w: cw - sp }); cur = []; cw = 0; } cur.push(i); cw += ww + sp; });
  if (cur.length) lines.push({ s: cur, w: cw - sp });
  const lh = px * 1.3, y0 = h * yFrac - ((lines.length - 1) * lh) / 2;
  if (v === 4) { const bw = Math.max(...lines.map((l) => l.w)) + px; rr(c, w / 2 - bw / 2, y0 - lh * 0.7, bw, lines.length * lh + lh * 0.2, 22); c.fillStyle = 'rgba(0,0,0,.7)'; c.fill(); }
  lines.forEach((ln, li) => {
    let x = w / 2 - ln.w / 2;
    ln.s.forEach((i) => {
      const ww = c.measureText(words[i]).width, y = y0 + li * lh, on = i === active;
      c.save(); if ((v === 2 || v === 3) && on) { c.translate(x + ww / 2, y); const s = 1 + 0.18 * outBack(tIn); c.scale(s, s); c.translate(-(x + ww / 2), -y); }
      if (v === 1 && on) { rr(c, x - 10, y - px * 0.62, ww + 20, px * 1.2, 16); c.fillStyle = P.acc; c.fill(); }
      if (v === 2 || v === 3) { c.lineJoin = 'round'; c.lineWidth = px * 0.22; c.strokeStyle = '#000'; c.strokeText(words[i], x, y); }
      c.fillStyle = v === 0 ? (on ? P.acc : '#fff') : v === 1 ? (on ? P.b : '#fff') : v === 2 ? (on ? '#ffe14d' : '#fff') : v === 3 ? '#fff' : '#fff';
      if (v === 0) { c.shadowColor = '#000'; c.shadowBlur = 10; }
      c.fillText(words[i], x, y); c.restore(); x += ww + sp;
    });
  });
  void wd;
}
function subs(c: C, w: number, h: number, t: number, d: number, P: Palette, v: number, text: string) {
  const words = text.split(/\s+/).filter(Boolean); if (!words.length) return;
  const per = (d * 0.9) / words.length, idx = Math.min(words.length - 1, Math.floor(t / per));
  c.fillStyle = 'rgba(255,255,255,.05)'; c.beginPath(); c.arc(w / 2, h * 0.3, w * 0.2, 0, 7); c.fill();
  drawCaption(c, w, h, words, idx, P, v, (t % per) / per * 3, 0.55);
}

// ---------------------------- CORPORATIVO ----------------------------
function corp(c: C, w: number, h: number, t: number, d: number, P: Palette, v: number, text: string, sub: string) {
  c.textBaseline = 'middle'; c.textAlign = 'center'; const cx = w / 2;
  const items = text.split(/[,;·\n]|\.\s/).map((s) => s.trim()).filter(Boolean);
  if (v === 0) {
    const m = text.match(/(\d+[.,]?\d*)/); const target = m ? parseFloat(m[1].replace(',', '.')) : 87; const k = outCubic(t / 2);
    const label = text.replace(m?.[0] ?? '', '').replace('%', '').trim() || sub;
    c.strokeStyle = P.txt + '22'; c.lineWidth = 22; c.beginPath(); c.arc(cx, h * 0.45, w * 0.3, 0, 7); c.stroke();
    c.strokeStyle = P.acc; c.lineCap = 'round'; c.beginPath(); c.arc(cx, h * 0.45, w * 0.3, -Math.PI / 2, -Math.PI / 2 + k * 6.283 * Math.min(1, target / 100 || 0.87)); c.stroke();
    font(c, w * 0.17); c.fillStyle = P.txt; c.fillText(Math.round(target * k) + (text.includes('%') ? '%' : ''), cx, h * 0.45);
    font(c, w * 0.05, 600); c.fillStyle = P.acc; c.fillText(label.slice(0, 28), cx, h * 0.45 + w * 0.42); font(c, w * 0.04, 500); c.fillStyle = P.txt + 'aa'; c.fillText(sub, cx, h * 0.45 + w * 0.5);
  } else if (v === 1) {
    font(c, w * 0.07); c.fillStyle = P.acc; c.fillText(sub || 'Puntos clave', cx, h * 0.25);
    (items.length ? items : [text]).slice(0, 5).forEach((s, i) => { const k = outCubic((t - 0.4 - i * 0.35) / 0.5); c.save(); c.globalAlpha = k; c.translate((1 - k) * 80, 0); c.textAlign = 'left'; c.fillStyle = P.acc; c.beginPath(); c.arc(w * 0.12, h * (0.36 + i * 0.1), 14, 0, 7); c.fill(); font(c, w * 0.055, 700); c.fillStyle = P.txt; c.fillText(s.slice(0, 30), w * 0.18, h * (0.36 + i * 0.1)); c.restore(); });
  } else if (v === 2) {
    const k = clamp(t / 1.4); c.strokeStyle = P.acc; c.lineWidth = 12; c.lineCap = 'round'; c.beginPath(); c.arc(cx, h * 0.42, w * 0.2, -1.2, -1.2 + k * 6.283); c.stroke();
    c.globalAlpha = clamp((t - 0.9) / 0.5); font(c, w * 0.16); c.fillStyle = P.txt; c.fillText(text.split(/\s+/).map((x) => x[0]).join('').slice(0, 2).toUpperCase(), cx, h * 0.42);
    font(c, w * 0.075); c.fillText(text, cx, h * 0.42 + w * 0.34); font(c, w * 0.04, 500); c.fillStyle = P.acc; c.fillText(sub, cx, h * 0.42 + w * 0.43); c.globalAlpha = 1;
  } else if (v === 3) {
    font(c, w * 0.065); c.fillStyle = P.txt; c.fillText(text.slice(0, 26), cx, h * 0.2); font(c, w * 0.04, 500); c.fillStyle = P.acc; c.fillText(sub, cx, h * 0.26);
    const vals = [0.45, 0.62, 0.5, 0.8, 0.95], bw = w * 0.1;
    vals.forEach((vv, i) => { const k = outCubic((t - 0.3 - i * 0.2) / 0.8), x = w * 0.14 + i * w * 0.18; const hh = h * 0.42 * vv * k; const g = c.createLinearGradient(0, h * 0.8 - hh, 0, h * 0.8); g.addColorStop(0, P.acc); g.addColorStop(1, P.a); c.fillStyle = g; rr(c, x, h * 0.8 - hh, bw, hh, 12); c.fill(); font(c, w * 0.035, 600); c.fillStyle = P.txt; c.fillText(`T${i + 1}`, x + bw / 2, h * 0.84); });
  } else {
    const its = (items.length >= 2 ? items : [text, 'Planificación', 'Desarrollo', 'Lanzamiento']).slice(0, 5);
    const x = w * 0.2, k = clamp(t / (d * 0.7)); c.strokeStyle = P.txt + '33'; c.lineWidth = 6; c.beginPath(); c.moveTo(x, h * 0.2); c.lineTo(x, h * 0.8); c.stroke(); c.strokeStyle = P.acc; c.beginPath(); c.moveTo(x, h * 0.2); c.lineTo(x, h * (0.2 + 0.6 * k)); c.stroke();
    its.forEach((s, i) => { const y = h * (0.2 + (0.6 * i) / (its.length - 1)); const on = k >= i / (its.length - 1) - 0.01; c.fillStyle = on ? P.acc : P.a; c.beginPath(); c.arc(x, y, on ? 20 : 14, 0, 7); c.fill(); c.textAlign = 'left'; font(c, w * 0.055, 700); c.globalAlpha = on ? 1 : 0.4; c.fillStyle = P.txt; c.fillText(s.slice(0, 24), x + 50, y); c.globalAlpha = 1; });
  }
}

// ---------------------------- API ----------------------------
export function drawBlock(c: C, w: number, h: number, t: number, blk: Block, text: string, sub: string, noBg = false) {
  const P = PALETTES[blk.pal], cat = catOf(blk.cat), d = blk.dur;
  const s = text || cat.sample[0], b = sub || (text ? '' : cat.sample[1]);
  c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.shadowBlur = 0; c.lineCap = 'butt';
  if (blk.cat !== 'trans' && !noBg) bg(c, w, h, t, P, blk.cat === 'bg' ? blk.variant : (blk.variant + (blk.pal % 3)) % 5 === 4 ? 0 : (blk.variant + blk.pal) % 4);
  switch (blk.cat) {
    case 'intro': intro(c, w, h, t, d, P, blk.variant, s, b); break;
    case 'text': textAnim(c, w, h, t, d, P, blk.variant, s, b); break;
    case 'lower': lower(c, w, h, t, d, P, blk.variant, s, b); break;
    case 'trans': trans(c, w, h, t, d, P, blk.variant, s); break;
    case 'social': social(c, w, h, t, d, P, blk.variant, s, b); break;
    case 'cta': cta(c, w, h, t, d, P, blk.variant, s, b); break;
    case 'subs': subs(c, w, h, t, d, P, blk.variant, s); break;
    case 'corp': corp(c, w, h, t, d, P, blk.variant, s, b); break;
    case 'bg': if (text) { fit(c, text, w * 0.8, h * 0.3, w * 0.12); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = P.txt; centerBlock(c, wrap(c, text, w * 0.8), w * 0.12, w / 2, h / 2, (l, x, y) => c.fillText(l, x, y)); } break;
  }
  c.restore();
}

export function totalDuration(scenes: Scene[]) { return scenes.reduce((a, s) => a + (blockById(s.blockId)?.dur ?? 3), 0); }
/** Dibuja la línea de tiempo completa en el instante t (con fundido breve entre escenas). */
/** `backdrop` pinta metraje real bajo el bloque (devuelve true si pintó algo; entonces el bloque se dibuja sin su fondo abstracto). */
export function drawTimeline(c: C, w: number, h: number, t: number, scenes: Scene[], backdrop?: (i: number, lt: number, d: number) => boolean) {
  let acc = 0, idx = -1;
  for (const s of scenes) {
    idx++; const b = blockById(s.blockId); if (!b) continue;
    if (t < acc + b.dur || s === scenes[scenes.length - 1]) {
      const lt = Math.min(t - acc, b.dur);
      const painted = backdrop ? backdrop(idx, lt, b.dur) : false;
      drawBlock(c, w, h, lt, b, s.text, s.sub, painted);
      const f = Math.min(lt, b.dur - lt, 0.25) / 0.25;
      if (f < 1 && b.cat !== 'trans') { c.save(); c.globalAlpha = 1 - clamp(f); c.fillStyle = '#000'; c.fillRect(0, 0, w, h); c.restore(); }
      return;
    }
    acc += b.dur;
  }
}
