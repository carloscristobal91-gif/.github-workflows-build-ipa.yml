// Entornos vectoriales multicapa (cielo, planos con parallax, suelo y luz atmosférica) para que los personajes nunca floten en el vacío.
type G = CanvasRenderingContext2D;
export type BackdropType = 'mountain_storm' | 'forest_fog' | 'cabin_interior' | 'city_night' | 'highway_night' | 'laboratory_tech' | 'cozy_cafe' | 'hacienda_courtyard' | 'orchard_sunset' | 'luxury_kitchen_mansion' | 'rainy_balcony_drama' | 'hacienda_candlelit_hall';
export const BACKDROPS: BackdropType[] = ['mountain_storm', 'forest_fog', 'cabin_interior', 'city_night', 'highway_night', 'laboratory_tech', 'cozy_cafe', 'hacienda_courtyard', 'orchard_sunset', 'luxury_kitchen_mansion', 'rainy_balcony_drama', 'hacienda_candlelit_hall'];
export const BACKDROP_LABEL: Record<BackdropType, string> = { mountain_storm: 'Montaña con tormenta', forest_fog: 'Bosque con niebla', cabin_interior: 'Interior de cabaña', city_night: 'Ciudad de noche', highway_night: 'Carretera de noche', laboratory_tech: 'Laboratorio', cozy_cafe: 'Cafetería acogedora', hacienda_courtyard: 'Patio de hacienda', orchard_sunset: 'Huerto al atardecer', luxury_kitchen_mansion: 'Cocina de mansión', rainy_balcony_drama: 'Balcón bajo la lluvia', hacienda_candlelit_hall: 'Salón de hacienda a la luz de las velas' };
export const isBackdrop = (x: unknown): x is BackdropType => BACKDROPS.includes(x as BackdropType);
const rnd = (seed: number) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const lin = (g: G, x0: number, y0: number, x1: number, y1: number, stops: [number, string][]) => { const l = g.createLinearGradient(x0, y0, x1, y1); stops.forEach(([o, c]) => l.addColorStop(o, c)); return l; };

/** Elige un entorno a partir del texto de la escena (respaldo offline cuando la IA no lo indica). */
export function inferBackdrop(text: string, mood = '', idx = 0): BackdropType {
  const t = text.toLowerCase();
  if (mood === 'telenovela_drama') return /cocina|desayun/.test(t) ? 'luxury_kitchen_mansion' : /mansi[oó]n|sal[oó]n|vela|testamento|confes|traici|enfrent|discut|boda|baile/.test(t) ? 'hacienda_candlelit_hall' : /lluvia|balc[oó]n|l[aá]grima|llor|tormenta/.test(t) ? 'rainy_balcony_drama' : /huerto|cosecha|[aá]rbol|plantaci/.test(t) ? 'orchard_sunset' : (['hacienda_candlelit_hall', 'hacienda_courtyard', 'hacienda_candlelit_hall', 'orchard_sunset'] as BackdropType[])[idx % 4];
  if (/cabaña|cabana|chimenea|hogar|interior|sótano|sotano|habitaci|perchero|abrigo/.test(t)) return 'cabin_interior';
  if (/monta[nñ]a|nieve|tormenta|ventisca|cumbre|glaciar|avalancha|nevad/.test(t)) return 'mountain_storm';
  if (/coche|carretera|autopista|accidente|choque|camino|ruta|conduc|gasolinera/.test(t)) return 'highway_night';
  if (/bosque|selva|niebla|árbol|arbol|pantano|sendero/.test(t)) return 'forest_fog';
  if (/raccoon|ciudad|calle|comisar|polic|rpd|edificio|zombi|zombie|urbano/.test(t)) return 'city_night';
  if (/laborator|ciencia|servidor|tecnolog|datos|software|experiment|c[oó]digo|inteligencia/.test(t)) return 'laboratory_tech';
  if (/caf[eé]|cafeter|barista|negocio|tienda|local/.test(t)) return 'cozy_cafe';
  const m: Record<string, BackdropType> = { telenovela_drama: 'hacienda_candlelit_hall', horror_suspense: 'forest_fog', mystery_lore: 'city_night', epic_action: 'mountain_storm', warm_inspiring: 'cozy_cafe', tech_explainer: 'laboratory_tech', upbeat_trivia: 'laboratory_tech' };
  return m[mood] ?? (['forest_fog', 'city_night', 'cabin_interior'] as BackdropType[])[idx % 3];
}

function pines(g: G, w: number, base: number, hh: number, n: number, col: string, seed: number, par: number) {
  const r = rnd(seed); g.fillStyle = col;
  for (let i = 0; i < n; i++) { const x = ((i + r() * 0.6) / n) * (w + 160) - 80 + par, th = hh * (0.55 + r() * 0.7), tw = th * 0.34; g.beginPath(); g.moveTo(x, base - th); for (let k = 1; k <= 4; k++) { const y = base - th + (th * k) / 4.2, ww = tw * (k / 4); g.lineTo(x + ww, y); g.lineTo(x + ww * 0.45, y); } g.lineTo(x + tw * 0.1, base); g.lineTo(x - tw * 0.1, base); for (let k = 4; k >= 1; k--) { const y = base - th + (th * k) / 4.2, ww = tw * (k / 4); g.lineTo(x - ww * 0.45, y); g.lineTo(x - ww, y); } g.closePath(); g.fill(); }
}
function fogBands(g: G, w: number, h: number, t: number, y0: number, y1: number, a: number) {
  for (let i = 0; i < 4; i++) { const y = y0 + ((y1 - y0) * i) / 3, x = ((t * (10 + i * 5) + i * w * 0.3) % (w * 1.6)) - w * 0.3; const fg = g.createRadialGradient(x, y, 0, x, y, w * 0.55); fg.addColorStop(0, `rgba(205,215,225,${a})`); fg.addColorStop(1, 'rgba(205,215,225,0)'); g.save(); g.translate(0, y); g.scale(1, 0.28); g.translate(0, -y); g.fillStyle = fg; g.fillRect(0, y - w * 0.6, w, w * 1.2); g.restore(); }
}
function building(g: G, x: number, base: number, bw: number, bh: number, col: string, win: string, r: () => number, lit: number) {
  g.fillStyle = col; g.fillRect(x, base - bh, bw, bh); const cw = Math.max(6, bw / 6), ch = cw * 1.4;
  for (let yy = base - bh + ch; yy < base - ch; yy += ch * 1.9) for (let xx = x + cw * 0.7; xx < x + bw - cw; xx += cw * 1.8) if (r() < lit) { g.fillStyle = win; g.fillRect(xx, yy, cw, ch); }
}

export function drawBackdrop(g: G, w: number, h: number, t: number, type: BackdropType, seed = 1) {
  const u = Math.min(w, h) / 1080, portrait = h >= w * 0.95, gy = h * (portrait ? 0.64 : 0.6), r = rnd(seed * 97 + type.length);
  g.save();
  switch (type) {
    case 'mountain_storm': {
      g.fillStyle = lin(g, 0, 0, 0, gy, [[0, '#0b1020'], [1, '#3a4a66']]); g.fillRect(0, 0, w, h);
      for (const [k, col, hh, par] of [[0, '#2a3550', 0.38, 6], [1, '#18203a', 0.3, 14]] as [number, string, number, number][]) { g.fillStyle = col; g.beginPath(); g.moveTo(-20, gy); const n = 7; for (let i = 0; i <= n; i++) { const x = (i / n) * (w + 40) - 20 + Math.sin(t * 0.05) * par, pk = gy - h * hh * (0.5 + r() * 0.5) * (i % 2 ? 0.7 : 1.1); g.lineTo(x - (w / n) * 0.2, pk + h * 0.05); g.lineTo(x, pk); } g.lineTo(w + 20, gy); g.closePath(); g.fill(); g.fillStyle = 'rgba(235,242,255,0.55)'; for (let i = 0; i < 5; i++) { const x = (i / 4) * w; g.beginPath(); g.moveTo(x - 30 * u, gy - h * hh * 0.7); g.lineTo(x, gy - h * hh * 0.95); g.lineTo(x + 30 * u, gy - h * hh * 0.7); g.fill(); } void k; }
      g.fillStyle = lin(g, 0, gy, 0, h, [[0, '#d9e3f2'], [1, '#8fa3bf']]); g.fillRect(0, gy, w, h - gy); g.fillStyle = 'rgba(255,255,255,0.7)'; g.beginPath(); g.moveTo(0, gy + 30 * u); for (let x = 0; x <= w; x += w / 8) g.quadraticCurveTo(x + w / 16, gy - 10 * u, x + w / 8, gy + 30 * u); g.lineTo(w, h); g.lineTo(0, h); g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 2.5 * u; for (let i = 0; i < 70; i++) { const x = ((r() * w * 1.3 + t * 360 * u) % (w * 1.3)) - w * 0.15, y = ((r() * h + t * 420 * u) % h); g.beginPath(); g.moveTo(x, y); g.lineTo(x - 26 * u, y + 40 * u); g.stroke(); }
      g.strokeStyle = 'rgba(255,255,255,0.25)'; g.lineWidth = 3 * u; for (let i = 0; i < 6; i++) { const y = h * (0.15 + i * 0.1), x = ((t * 500 + i * w * 0.4) % (w * 1.6)) - w * 0.3; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 80 * u, y - 14 * u, x + 190 * u, y); g.stroke(); }
      break; }
    case 'forest_fog': {
      g.fillStyle = lin(g, 0, 0, 0, gy, [[0, '#0a1410'], [1, '#2c4038']]); g.fillRect(0, 0, w, h);
      const mg = g.createRadialGradient(w * 0.7, h * 0.18, 0, w * 0.7, h * 0.18, w * 0.4); mg.addColorStop(0, 'rgba(210,225,215,0.35)'); mg.addColorStop(1, 'rgba(210,225,215,0)'); g.fillStyle = mg; g.fillRect(0, 0, w, h);
      pines(g, w, gy, h * 0.34, 12, '#1a2a24', 3, Math.sin(t * 0.1) * 8); fogBands(g, w, h, t, gy - h * 0.12, gy, 0.22); pines(g, w, gy + h * 0.02, h * 0.42, 8, '#0f1b17', 9, Math.sin(t * 0.1) * 16); fogBands(g, w, h, t * 1.3, gy - h * 0.06, gy + h * 0.04, 0.25);
      g.fillStyle = lin(g, 0, gy, 0, h, [[0, '#24362a'], [1, '#0d1510']]); g.fillRect(0, gy, w, h - gy); g.fillStyle = 'rgba(70,100,60,0.5)'; for (let i = 0; i < 40; i++) { g.beginPath(); g.ellipse(r() * w, gy + (h - gy) * r(), 26 * u, 6 * u, 0, 0, 7); g.fill(); }
      pines(g, w, h * 0.98, h * 0.7, 4, 'rgba(5,10,8,0.95)', 21, Math.sin(t * 0.1) * 28); fogBands(g, w, h, t * 1.7, gy, h * 0.8, 0.16);
      break; }
    case 'cabin_interior': {
      const fy = h * (portrait ? 0.68 : 0.64); g.fillStyle = '#4a2f1b'; g.fillRect(0, 0, w, fy);
      for (let y = 0; y < fy; y += 46 * u) { g.fillStyle = y % (92 * u) < 46 * u ? '#5a3a22' : '#4f321d'; g.fillRect(0, y, w, 46 * u); g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, y, w, 2.5 * u); for (let k = 0; k < 3; k++) { g.fillStyle = 'rgba(30,15,5,0.25)'; g.fillRect(r() * w, y + 8 * u + r() * 20 * u, 60 * u + r() * 120 * u, 2 * u); } }
      g.fillStyle = '#2b1a0e'; g.fillRect(0, 0, w, 52 * u); for (let i = 0; i < 4; i++) { g.fillRect(((i + 0.5) / 4) * w - 22 * u, 0, 44 * u, fy * 0.2); }
      const wx = w * 0.62, wy = h * 0.2, ww = w * 0.28, wh = h * 0.2; g.fillStyle = lin(g, 0, wy, 0, wy + wh, [[0, '#070b18'], [1, '#1b2740']]); g.fillRect(wx, wy, ww, wh); if (Math.sin(t * 0.9) > 0.93) { g.fillStyle = 'rgba(220,235,255,0.7)'; g.fillRect(wx, wy, ww, wh); } g.strokeStyle = 'rgba(180,200,230,0.5)'; g.lineWidth = 2 * u; for (let i = 0; i < 18; i++) { const x = wx + ((r() * ww + t * 120 * u) % ww), y = wy + ((r() * wh + t * 260 * u) % wh); g.beginPath(); g.moveTo(x, y); g.lineTo(x - 6 * u, y + 14 * u); g.stroke(); }
      g.strokeStyle = '#2b1a0e'; g.lineWidth = 9 * u; g.strokeRect(wx, wy, ww, wh); g.beginPath(); g.moveTo(wx + ww / 2, wy); g.lineTo(wx + ww / 2, wy + wh); g.moveTo(wx, wy + wh / 2); g.lineTo(wx + ww, wy + wh / 2); g.stroke();
      const fl = lin(g, 0, fy, 0, h, [[0, '#3b2514'], [1, '#1c1109']]); g.fillStyle = fl; g.fillRect(0, fy, w, h - fy); g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 2.5 * u; for (let i = -6; i <= 6; i++) { g.beginPath(); g.moveTo(w / 2 + i * w * 0.02, fy); g.lineTo(w / 2 + i * w * 0.22, h); g.stroke(); } for (let k = 1; k < 5; k++) { const y = fy + (h - fy) * (k * k) / 25; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
      const lg = g.createRadialGradient(w * 0.25, fy, 0, w * 0.25, fy, w * 0.7); lg.addColorStop(0, `rgba(255,170,70,${0.22 + 0.05 * Math.sin(t * 9)})`); lg.addColorStop(1, 'rgba(255,170,70,0)'); g.fillStyle = lg; g.fillRect(0, 0, w, h);
      break; }
    case 'city_night': {
      g.fillStyle = lin(g, 0, 0, 0, gy, [[0, '#070a16'], [1, '#2b2340']]); g.fillRect(0, 0, w, h); const mx = w * 0.78, mg = g.createRadialGradient(mx, h * 0.14, 0, mx, h * 0.14, w * 0.3); mg.addColorStop(0, 'rgba(255,240,200,0.35)'); mg.addColorStop(1, 'rgba(255,240,200,0)'); g.fillStyle = mg; g.fillRect(0, 0, w, h);
      for (const [col, hh, nn, lit, par] of [['#14172b', 0.34, 9, 0.12, 5], ['#0b0d1b', 0.26, 7, 0.2, 12]] as [string, number, number, number, number][]) { let x = -20 + Math.sin(t * 0.1) * par; for (let i = 0; i < nn; i++) { const bw = (w / nn) * (0.9 + r() * 0.6), bh = h * hh * (0.5 + r()); building(g, x, gy, bw, bh, col, 'rgba(255,200,110,0.8)', r, lit); x += bw * 1.02; } }
      g.fillStyle = lin(g, 0, gy, 0, h, [[0, '#15171f'], [1, '#07080c']]); g.fillRect(0, gy, w, h - gy); g.fillStyle = 'rgba(255,255,255,0.08)'; for (let i = 0; i < 8; i++) { g.fillRect(w * 0.5 - 6 * u - i * 0, gy + (h - gy) * (i / 8) ** 1.6, 12 * u * (1 + i * 0.5), 6 * u * (1 + i * 0.4)); }
      const lx = w * 0.12, ly = gy; g.strokeStyle = '#05060a'; g.lineWidth = 8 * u; g.beginPath(); g.moveTo(lx, ly + 30 * u); g.lineTo(lx, ly - h * 0.22); g.lineTo(lx + 30 * u, ly - h * 0.22); g.stroke(); const lf = 0.85 + 0.15 * Math.sin(t * 14) * Math.sin(t * 2.3); const lgl = g.createRadialGradient(lx + 30 * u, ly - h * 0.21, 0, lx + 30 * u, ly - h * 0.21, w * 0.32); lgl.addColorStop(0, `rgba(255,215,130,${0.6 * lf})`); lgl.addColorStop(1, 'rgba(255,215,130,0)'); g.fillStyle = lgl; g.fillRect(0, 0, w, h); g.fillStyle = `rgba(255,215,130,${0.2 * lf})`; g.beginPath(); g.ellipse(lx + 30 * u, gy + (h - gy) * 0.3, 40 * u, 160 * u, 0, 0, 7); g.fill();
      fogBands(g, w, h, t, gy - h * 0.05, gy + h * 0.05, 0.12);
      break; }
    case 'highway_night': {
      g.fillStyle = lin(g, 0, 0, 0, gy, [[0, '#04060d'], [1, '#26324a']]); g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(255,255,255,0.8)'; for (let i = 0; i < 40; i++) g.fillRect(r() * w, r() * gy * 0.8, 2 * u, 2 * u);
      g.fillStyle = '#0b101b'; g.beginPath(); g.moveTo(0, gy); for (let i = 0; i <= 8; i++) g.lineTo((i / 8) * w, gy - h * 0.05 * (0.4 + r())); g.lineTo(w, gy); g.fill();
      const vx = w * 0.5; g.fillStyle = '#0d0f14'; g.fillRect(0, gy, w, h - gy); g.fillStyle = '#1b1e27'; g.beginPath(); g.moveTo(vx - 6 * u, gy); g.lineTo(vx + 6 * u, gy); g.lineTo(w * 1.05, h); g.lineTo(-w * 0.05, h); g.fill();
      g.strokeStyle = '#d9b73a'; g.lineWidth = 5 * u; g.setLineDash([40 * u, 30 * u]); g.lineDashOffset = -t * 160 * u; g.beginPath(); g.moveTo(vx, gy); g.lineTo(vx, h); g.stroke(); g.setLineDash([]);
      g.strokeStyle = '#8b95a8'; g.lineWidth = 4 * u; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(vx + s * 8 * u, gy + 2); g.lineTo(vx + s * w * 0.62, h * 0.97); g.stroke(); g.beginPath(); g.moveTo(vx + s * 8 * u, gy + 12 * u); g.lineTo(vx + s * w * 0.68, h * 0.9); g.stroke(); for (let k = 1; k < 8; k++) { const f = (k / 8) ** 1.8, x = vx + s * (8 * u + f * w * 0.6), y = gy + f * (h - gy) * 0.97; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 22 * u * (0.5 + f * 2)); g.stroke(); } }
      fogBands(g, w, h, t, gy - h * 0.08, gy + h * 0.05, 0.3);
      break; }
    case 'laboratory_tech': {
      const fy = h * (portrait ? 0.68 : 0.64); g.fillStyle = lin(g, 0, 0, 0, fy, [[0, '#0d1626'], [1, '#1b2a44']]); g.fillRect(0, 0, w, fy);
      g.strokeStyle = 'rgba(120,180,255,0.14)'; g.lineWidth = 1.5 * u; for (let x = 0; x <= w; x += 70 * u) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, fy); g.stroke(); } for (let y = 0; y <= fy; y += 70 * u) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
      for (let i = 0; i < 3; i++) { const sx = (0.06 + i * 0.32) * w, sw = w * 0.26, sy = fy * 0.2; g.fillStyle = '#0a111e'; g.fillRect(sx, sy, sw, fy - sy); for (let k = 0; k < 7; k++) { g.fillStyle = '#15233a'; g.fillRect(sx + 8 * u, sy + 10 * u + k * ((fy - sy) / 7.4), sw - 16 * u, (fy - sy) / 9); const on = Math.sin(t * (2 + k) + i * 3 + k) > -0.2; g.fillStyle = on ? (k % 3 ? '#37e08c' : '#4da3ff') : '#233046'; g.beginPath(); g.arc(sx + 22 * u, sy + 10 * u + k * ((fy - sy) / 7.4) + (fy - sy) / 18, 4 * u, 0, 7); g.fill(); } }
      g.fillStyle = lin(g, 0, fy, 0, h, [[0, '#26344f'], [1, '#0a111c']]); g.fillRect(0, fy, w, h - fy); g.strokeStyle = 'rgba(140,190,255,0.2)'; g.lineWidth = 2 * u; for (let i = -8; i <= 8; i++) { g.beginPath(); g.moveTo(w / 2 + i * w * 0.03, fy); g.lineTo(w / 2 + i * w * 0.2, h); g.stroke(); } for (let k = 1; k < 6; k++) { const y = fy + (h - fy) * (k / 6) ** 1.7; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
      const sg = g.createLinearGradient(0, 0, w, 0); sg.addColorStop(0, 'rgba(77,163,255,0)'); sg.addColorStop(((t * 0.3) % 1), 'rgba(77,163,255,0.12)'); sg.addColorStop(1, 'rgba(77,163,255,0)'); g.fillStyle = sg; g.fillRect(0, 0, w, fy);
      break; }
    case 'hacienda_courtyard': {
      g.fillStyle = lin(g, 0, 0, 0, gy, [[0, '#6b1f3a'], [0.5, '#e8663a'], [1, '#ffc268']]); g.fillRect(0, 0, w, h); const sx = w * 0.7, sg = g.createRadialGradient(sx, gy * 0.7, 0, sx, gy * 0.7, w * 0.5); sg.addColorStop(0, 'rgba(255,230,160,0.85)'); sg.addColorStop(1, 'rgba(255,200,120,0)'); g.fillStyle = sg; g.fillRect(0, 0, w, h);
      g.fillStyle = '#b8643a'; g.fillRect(0, gy * 0.38, w, gy * 0.62); for (let x = 0; x < w; x += 18 * u) { g.fillStyle = 'rgba(80,30,10,0.12)'; g.fillRect(x, gy * 0.38, 2 * u, gy * 0.62); }
      const na = 3, aw = w / na; for (let i = 0; i < na; i++) { const ax = i * aw + aw * 0.12, awid = aw * 0.76, atop = gy * 0.46; g.fillStyle = lin(g, 0, atop, 0, gy, [[0, '#3a1a2a'], [1, '#ff9a4a']]); g.beginPath(); g.moveTo(ax, gy); g.lineTo(ax, atop + awid / 2); g.arc(ax + awid / 2, atop + awid / 2, awid / 2, Math.PI, 0); g.lineTo(ax + awid, gy); g.fill(); g.strokeStyle = '#7a3418'; g.lineWidth = 9 * u; g.stroke(); }
      for (let i = 0; i < 26; i++) { const x = r() * w, y = gy * (0.35 + r() * 0.5); g.fillStyle = '#2f6a34'; g.beginPath(); g.ellipse(x, y, 14 * u, 7 * u, r() * 3, 0, 7); g.fill(); if (i % 2 === 0) { g.fillStyle = i % 4 ? '#e0263c' : '#ff6a8a'; g.beginPath(); g.arc(x + 6 * u, y - 4 * u, 8 * u, 0, 7); g.fill(); g.fillStyle = '#9a1428'; g.beginPath(); g.arc(x + 6 * u, y - 4 * u, 3.5 * u, 0, 7); g.fill(); } }
      g.fillStyle = lin(g, 0, gy, 0, h, [[0, '#9a4e2c'], [1, '#4a2012']]); g.fillRect(0, gy, w, h - gy); g.strokeStyle = 'rgba(40,15,5,0.4)'; g.lineWidth = 2 * u; for (let k = 1; k < 6; k++) { const y = gy + (h - gy) * (k / 6) ** 1.6; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); } for (let i = -7; i <= 7; i++) { g.beginPath(); g.moveTo(w / 2 + i * w * 0.03, gy); g.lineTo(w / 2 + i * w * 0.2, h); g.stroke(); }
      break; }
    case 'orchard_sunset': {
      g.fillStyle = lin(g, 0, 0, 0, gy, [[0, '#3a1b4e'], [0.55, '#ff6b4a'], [1, '#ffd27a']]); g.fillRect(0, 0, w, h); const sx = w * 0.3, sg = g.createRadialGradient(sx, gy * 0.85, 0, sx, gy * 0.85, w * 0.45); sg.addColorStop(0, 'rgba(255,245,200,0.95)'); sg.addColorStop(1, 'rgba(255,200,120,0)'); g.fillStyle = sg; g.fillRect(0, 0, w, h);
      g.fillStyle = '#5a2a4a'; g.beginPath(); g.moveTo(0, gy); for (let i = 0; i <= 8; i++) g.lineTo((i / 8) * w, gy - h * 0.08 * (0.4 + r())); g.lineTo(w, gy); g.fill();
      for (const [row, sc, col] of [[0, 0.7, '#2a5a30'], [1, 1, '#1f4a28']] as [number, number, string][]) for (let i = 0; i < 6; i++) { const x = ((i + (row ? 0.5 : 0.2)) / 6) * w + Math.sin(t * 0.3 + i) * 3, y = gy + row * h * 0.05, rr2 = w * 0.1 * sc; g.fillStyle = '#4a2a14'; g.fillRect(x - 5 * u * sc, y - rr2 * 0.4, 10 * u * sc, rr2 * 0.9); g.fillStyle = col; g.beginPath(); g.arc(x, y - rr2 * 0.9, rr2, 0, 7); g.fill(); for (let k = 0; k < 6; k++) { g.fillStyle = k % 2 ? '#ff7a2a' : '#e8283c'; g.beginPath(); g.arc(x + (r() - 0.5) * rr2 * 1.5, y - rr2 * 0.9 + (r() - 0.5) * rr2 * 1.3, 7 * u * sc, 0, 7); g.fill(); } }
      g.fillStyle = lin(g, 0, gy, 0, h, [[0, '#4a5a2a'], [1, '#1c2610']]); g.fillRect(0, gy, w, h - gy); g.strokeStyle = 'rgba(0,0,0,0.3)'; g.lineWidth = 3 * u; for (let k = 1; k < 7; k++) { g.beginPath(); g.moveTo(w / 2, gy); g.lineTo(w * (k / 7) * 1.6 - w * 0.3, h); g.stroke(); }
      break; }
    case 'luxury_kitchen_mansion': {
      const fy = h * (portrait ? 0.68 : 0.64); g.fillStyle = '#e8e0d2'; g.fillRect(0, 0, w, fy); g.fillStyle = '#2a3a52'; for (let i = 0; i < 4; i++) { g.fillRect(i * w / 4 + 6 * u, h * 0.28, w / 4 - 12 * u, fy * 0.3); g.fillStyle = '#c9a85a'; g.fillRect(i * w / 4 + w / 8 - 3 * u, h * 0.28 + fy * 0.24, 6 * u, 16 * u); g.fillStyle = '#2a3a52'; }
      const wx = w * 0.12, wy = h * 0.06, ww = w * 0.34, wh = h * 0.18; g.fillStyle = lin(g, 0, wy, 0, wy + wh, [[0, '#ffb066'], [1, '#ffe6a8']]); g.fillRect(wx, wy, ww, wh); g.strokeStyle = '#7a5a2a'; g.lineWidth = 8 * u; g.strokeRect(wx, wy, ww, wh); g.beginPath(); g.moveTo(wx + ww / 2, wy); g.lineTo(wx + ww / 2, wy + wh); g.stroke();
      const cx2 = w * 0.74, cy = h * 0.1; g.strokeStyle = '#c9a85a'; g.lineWidth = 3 * u; g.beginPath(); g.moveTo(cx2, 0); g.lineTo(cx2, cy); g.stroke(); for (let k = -2; k <= 2; k++) { g.beginPath(); g.moveTo(cx2, cy); g.lineTo(cx2 + k * 26 * u, cy + 40 * u); g.stroke(); g.fillStyle = `rgba(255,235,170,${0.8 + 0.2 * Math.sin(t * 5 + k)})`; g.beginPath(); g.arc(cx2 + k * 26 * u, cy + 46 * u, 6 * u, 0, 7); g.fill(); } const ch = g.createRadialGradient(cx2, cy + 40 * u, 0, cx2, cy + 40 * u, w * 0.3); ch.addColorStop(0, 'rgba(255,225,150,0.4)'); ch.addColorStop(1, 'rgba(255,225,150,0)'); g.fillStyle = ch; g.fillRect(0, 0, w, h);
      g.fillStyle = '#f4f1ea'; g.fillRect(0, fy, w, h - fy); g.strokeStyle = 'rgba(80,70,60,0.35)'; g.lineWidth = 2 * u; const tile = 90 * u; for (let k = 0; k * tile < w * 1.5; k++) { g.beginPath(); g.moveTo(w / 2 + (k - 8) * w * 0.12, fy); g.lineTo(w / 2 + (k - 8) * w * 0.32, h); g.stroke(); } for (let k = 1; k < 6; k++) { const y = fy + (h - fy) * (k / 6) ** 1.7; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
      g.fillStyle = '#d9d2c4'; g.fillRect(0, fy - 22 * u, w, 26 * u); g.fillStyle = '#b8b0a0'; g.fillRect(0, fy - 22 * u, w, 5 * u);
      break; }
    case 'rainy_balcony_drama': {
      g.fillStyle = lin(g, 0, 0, 0, gy, [[0, '#0a0d24'], [1, '#2a3560']]); g.fillRect(0, 0, w, h);
      for (let i = 0; i < 28; i++) { const x = r() * w, y = gy * (0.3 + r() * 0.7); const gl = g.createRadialGradient(x, y, 0, x, y, 22 * u); gl.addColorStop(0, i % 3 ? 'rgba(255,210,120,0.7)' : 'rgba(255,120,160,0.6)'); gl.addColorStop(1, 'rgba(255,200,120,0)'); g.fillStyle = gl; g.fillRect(x - 24 * u, y - 24 * u, 48 * u, 48 * u); }
      if (Math.sin(t * 0.8) > 0.97) { g.fillStyle = 'rgba(230,235,255,0.45)'; g.fillRect(0, 0, w, h); }
      g.fillStyle = '#12142a'; g.fillRect(0, gy, w, h - gy); g.fillStyle = '#2a2d4a'; g.fillRect(0, gy - 8 * u, w, 14 * u); g.fillStyle = '#1e2038'; for (let x = 0; x < w; x += 54 * u) { g.fillRect(x + 10 * u, gy - 120 * u, 14 * u, 120 * u); g.beginPath(); g.ellipse(x + 17 * u, gy - 126 * u, 11 * u, 16 * u, 0, 0, 7); g.fill(); } g.fillRect(0, gy - 124 * u, w, 10 * u);
      g.strokeStyle = 'rgba(190,205,255,0.55)'; g.lineWidth = 2.5 * u; for (let i = 0; i < 90; i++) { const x = ((r() * w * 1.2 + t * 90 * u) % (w * 1.2)) - w * 0.1, y = ((r() * h + t * 900 * u) % h); g.beginPath(); g.moveTo(x, y); g.lineTo(x - 8 * u, y + 38 * u); g.stroke(); }
      g.fillStyle = 'rgba(120,140,220,0.18)'; g.fillRect(0, gy + 30 * u, w, h - gy);
      break; }
    case 'hacienda_candlelit_hall': {
      const fl = 0.92 + 0.08 * Math.sin(t * 9.3) * Math.sin(t * 5.1 + 1);
      g.fillStyle = lin(g, 0, 0, 0, gy, [[0, '#1b0d16'], [0.55, '#3a1d24'], [1, '#5a3326']]); g.fillRect(0, 0, w, gy);
      g.strokeStyle = 'rgba(0,0,0,0.28)'; g.lineWidth = 2 * u; const bh = 64 * u; for (let y = 0, k = 0; y < gy; y += bh, k++) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); for (let x = (k % 2) * 70 * u; x < w; x += 140 * u) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + bh); g.stroke(); } }
      const na = 3, aw = w / na; for (let i = 0; i < na; i++) {
        const ax = i * aw + aw * 0.2, awid = aw * 0.6, atop = gy * 0.14, abot = gy * 0.82; const arch = () => { g.beginPath(); g.moveTo(ax, abot); g.lineTo(ax, atop + awid / 2); g.arc(ax + awid / 2, atop + awid / 2, awid / 2, Math.PI, 0); g.lineTo(ax + awid, abot); g.closePath(); };
        arch(); g.fillStyle = lin(g, 0, atop, 0, abot, [[0, '#070d22'], [1, '#1d2f5c']]); g.fill(); g.save(); arch(); g.clip();
        const lf = Math.max(0, Math.sin(t * 0.7 + i * 2.1) - 0.93) * 12; if (lf > 0) { g.fillStyle = `rgba(200,220,255,${Math.min(0.7, lf)})`; g.fillRect(ax, atop, awid, abot - atop); }
        g.strokeStyle = 'rgba(170,200,255,0.5)'; g.lineWidth = 1.6 * u; for (let k = 0; k < 26; k++) { const rx = ax + ((k * 53.7 + i * 17) % 100) / 100 * awid, ry = atop + (((k * 37.3 + t * 520 * u) % 100) / 100) * (abot - atop); g.beginPath(); g.moveTo(rx, ry); g.lineTo(rx - 5 * u, ry + 22 * u); g.stroke(); }
        g.restore(); arch(); g.strokeStyle = '#2a1a1c'; g.lineWidth = 12 * u; g.stroke(); g.strokeStyle = 'rgba(190,150,110,0.35)'; g.lineWidth = 3 * u; g.stroke(); g.strokeStyle = '#2a1a1c'; g.lineWidth = 6 * u; g.beginPath(); g.moveTo(ax + awid / 2, atop); g.lineTo(ax + awid / 2, abot); g.moveTo(ax, atop + (abot - atop) * 0.48); g.lineTo(ax + awid, atop + (abot - atop) * 0.48); g.stroke(); }
      for (const sd of [0, 1]) { const cw = w * 0.17, cx0 = sd ? w - cw : 0; const cg = g.createLinearGradient(cx0, 0, cx0 + cw, 0); cg.addColorStop(sd ? 1 : 0, '#3a0610'); cg.addColorStop(0.5, '#8a1424'); cg.addColorStop(sd ? 0 : 1, '#4a0a14'); g.fillStyle = cg; g.beginPath(); g.moveTo(cx0, 0); g.lineTo(cx0 + cw, 0); g.quadraticCurveTo(sd ? cx0 + cw * 0.2 : cx0 + cw * 0.8, gy * 0.5, sd ? cx0 + cw * 0.35 : cx0 + cw * 0.65, h); g.lineTo(sd ? cx0 : cx0, h); g.closePath(); g.fill(); g.strokeStyle = 'rgba(0,0,0,0.3)'; g.lineWidth = 3 * u; for (let k = 1; k < 6; k++) { const fx = cx0 + (cw * k) / 6; g.beginPath(); g.moveTo(fx, 0); g.quadraticCurveTo(fx + (sd ? -8 : 8) * u, gy * 0.5, fx + (sd ? -10 : 10) * u * 0.5, h); g.stroke(); } g.fillStyle = '#d4af37'; g.beginPath(); g.arc(sd ? cx0 + cw * 0.42 : cx0 + cw * 0.58, gy * 0.58, 9 * u, 0, 7); g.fill(); }
      g.fillStyle = lin(g, 0, 0, 0, gy * 0.1, [[0, '#4a0a14'], [1, '#8a1424']]); g.fillRect(0, 0, w, gy * 0.07); g.fillStyle = '#d4af37'; g.fillRect(0, gy * 0.07, w, 4 * u);
      g.fillStyle = lin(g, 0, gy, 0, h, [[0, '#4a2a1c'], [1, '#1c0e0a']]); g.fillRect(0, gy, w, h - gy); g.strokeStyle = 'rgba(0,0,0,0.38)'; g.lineWidth = 2 * u; for (let k = 1; k < 8; k++) { const y = gy + (h - gy) * (k / 8) ** 1.5; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); } for (let k = -8; k <= 8; k++) { g.beginPath(); g.moveTo(w / 2 + k * w * 0.03, gy); g.lineTo(w / 2 + k * w * 0.2, h); g.stroke(); }
      const rg = g.createRadialGradient(w / 2, gy + (h - gy) * 0.2, 0, w / 2, gy + (h - gy) * 0.2, w * 0.7); rg.addColorStop(0, `rgba(255,170,80,${0.34 * fl})`); rg.addColorStop(1, 'rgba(255,170,80,0)'); g.fillStyle = rg; g.fillRect(0, gy, w, h - gy);
      const cxh = w / 2, cyh = gy * 0.2; g.strokeStyle = '#2a2018'; g.lineWidth = 3 * u; g.beginPath(); g.moveTo(cxh, 0); g.lineTo(cxh, cyh - 14 * u); g.stroke(); g.strokeStyle = '#c9a227'; g.lineWidth = 6 * u; g.beginPath(); g.ellipse(cxh, cyh, w * 0.13, 22 * u, 0, 0, 7); g.stroke();
      const gl = g.createRadialGradient(cxh, cyh, 0, cxh, cyh, w * 0.62); gl.addColorStop(0, `rgba(255,205,120,${0.55 * fl})`); gl.addColorStop(0.4, `rgba(255,160,70,${0.2 * fl})`); gl.addColorStop(1, 'rgba(255,140,60,0)'); g.fillStyle = gl; g.fillRect(0, 0, w, h);
      for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2, px = cxh + Math.cos(a) * w * 0.13, py = cyh + Math.sin(a) * 22 * u, ff = 0.85 + 0.15 * Math.sin(t * 11 + k * 1.7); g.fillStyle = '#f3e6c8'; g.fillRect(px - 3.5 * u, py - 22 * u, 7 * u, 22 * u); g.fillStyle = `rgba(255,${190 + 40 * ff | 0},90,0.95)`; g.beginPath(); g.ellipse(px, py - 30 * u, 5 * u * ff, 11 * u * ff, 0, 0, 7); g.fill(); }
      break; }
    case 'cozy_cafe': {
      const fy = h * (portrait ? 0.68 : 0.64); g.fillStyle = '#6a3b26'; g.fillRect(0, 0, w, fy); const bw2 = 90 * u, bh2 = 36 * u; for (let y = 0, row = 0; y < fy * 0.7; y += bh2, row++) for (let x = -(row % 2) * bw2 / 2; x < w; x += bw2) { g.fillStyle = (x / bw2 + row) % 3 < 1 ? '#7a4630' : '#6e3f29'; g.fillRect(x + 1.5, y + 1.5, bw2 - 3, bh2 - 3); }
      g.fillStyle = '#4a2f1b'; g.fillRect(0, fy * 0.7, w, fy * 0.3); g.fillStyle = 'rgba(0,0,0,0.25)'; for (let x = 0; x < w; x += 120 * u) g.fillRect(x, fy * 0.7, 3 * u, fy * 0.3);
      for (let i = 0; i < 3; i++) { const lx = w * (0.2 + i * 0.3), ly = h * (0.12 + 0.03 * (i % 2)); g.strokeStyle = '#1b130d'; g.lineWidth = 2.5 * u; g.beginPath(); g.moveTo(lx, 0); g.lineTo(lx, ly); g.stroke(); const gl = g.createRadialGradient(lx, ly + 20 * u, 0, lx, ly + 20 * u, w * 0.26); gl.addColorStop(0, 'rgba(255,200,110,0.5)'); gl.addColorStop(1, 'rgba(255,200,110,0)'); g.fillStyle = gl; g.fillRect(0, 0, w, h); g.fillStyle = '#e9b44c'; g.beginPath(); g.moveTo(lx - 28 * u, ly + 30 * u); g.quadraticCurveTo(lx, ly - 20 * u, lx + 28 * u, ly + 30 * u); g.fill(); g.fillStyle = '#fff4cf'; g.beginPath(); g.arc(lx, ly + 32 * u, 8 * u, 0, 7); g.fill(); }
      g.fillStyle = lin(g, 0, fy, 0, h, [[0, '#7b5333'], [1, '#2b1b10']]); g.fillRect(0, fy, w, h - fy); g.fillStyle = '#2c1a10'; g.fillRect(0, fy - 18 * u, w, 26 * u); g.fillStyle = '#c28a52'; g.fillRect(0, fy - 18 * u, w, 7 * u); g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 2 * u; for (let k = 1; k < 5; k++) { const y = fy + (h - fy) * (k / 5) ** 1.6; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
      break; }
  }
  // luz ambiental y viñeta: da profundidad y asienta al personaje en el suelo
  const gsh = g.createLinearGradient(0, gy, 0, h); gsh.addColorStop(0, 'rgba(0,0,0,0)'); gsh.addColorStop(1, 'rgba(0,0,0,0.35)'); g.fillStyle = gsh; g.fillRect(0, gy, w, h - gy);
  g.restore();
}
