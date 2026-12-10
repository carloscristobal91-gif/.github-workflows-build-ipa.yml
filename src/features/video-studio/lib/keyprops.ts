// Objetos clave de la trama dibujados en Canvas 2D (en mano o en primer plano). Deterministas: dependen solo de t.
export type KeyProp = 'sealed_envelope' | 'door_lock' | 'flashlight' | 'money_case' | 'phone_screen' | 'espresso_cup' | 'citrus_character';
export const KEY_PROPS: KeyProp[] = ['sealed_envelope', 'door_lock', 'flashlight', 'money_case', 'phone_screen', 'espresso_cup', 'citrus_character'];
export const isKeyProp = (x: unknown): x is KeyProp => KEY_PROPS.includes(x as KeyProp);
type G = CanvasRenderingContext2D;
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ease = (x: number) => { x = clamp(x); return x * x * (3 - 2 * x); };
const rr = (g: G, x: number, y: number, w: number, h: number, r: number) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };

/** Dibuja el objeto centrado en (cx, cy) con ancho aproximado `s`. t = segundos de escena (para animación). */
export function drawKeyProp(g: G, kind: KeyProp, cx: number, cy: number, s: number, t: number) {
  g.save(); g.translate(cx, cy); g.lineJoin = 'round'; g.lineCap = 'round'; const L = s * 0.012 + 1;
  g.shadowColor = 'rgba(0,0,0,0.45)'; g.shadowBlur = s * 0.08; g.shadowOffsetY = s * 0.04;
  switch (kind) {
    case 'sealed_envelope': {
      g.rotate(-0.12 + Math.sin(t * 1.6) * 0.015); const w = s, h = s * 0.66;
      g.fillStyle = '#f1e4c3'; rr(g, -w / 2, -h / 2, w, h, s * 0.03); g.fill(); g.shadowColor = 'transparent'; g.strokeStyle = '#8a6d3b'; g.lineWidth = L; g.stroke();
      g.beginPath(); g.moveTo(-w / 2, -h / 2); g.lineTo(0, h * 0.08); g.lineTo(w / 2, -h / 2); g.stroke(); g.beginPath(); g.moveTo(-w / 2, h / 2); g.lineTo(-w * 0.12, -h * 0.1); g.moveTo(w / 2, h / 2); g.lineTo(w * 0.12, -h * 0.1); g.strokeStyle = 'rgba(138,109,59,0.55)'; g.stroke();
      const sx = 0, sy = h * 0.08, r = s * 0.12; g.fillStyle = '#0b0b0e'; g.beginPath(); for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2, rad = r * (i % 2 ? 0.88 : 1.06); g.lineTo(sx + Math.cos(a) * rad, sy + Math.sin(a) * rad); } g.closePath(); g.fill();
      g.strokeStyle = '#2b2b33'; g.lineWidth = L * 1.2; g.beginPath(); g.arc(sx, sy, r * 0.62, 0, 7); g.stroke(); g.fillStyle = 'rgba(255,255,255,0.28)'; g.beginPath(); g.ellipse(sx - r * 0.35, sy - r * 0.4, r * 0.22, r * 0.12, -0.6, 0, 7); g.fill(); break; }
    case 'door_lock': {
      const w = s * 0.62, h = s; g.fillStyle = '#4a2f1a'; rr(g, -w / 2, -h / 2, w, h, s * 0.03); g.fill(); g.shadowColor = 'transparent'; g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = L; g.stroke();
      g.strokeStyle = 'rgba(0,0,0,0.25)'; for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(-w / 2, -h / 2 + (h * i) / 4); g.lineTo(w / 2, -h / 2 + (h * i) / 4); g.stroke(); }
      const k = ease((t - 0.45) / 0.22); g.fillStyle = '#6b6f77'; rr(g, -w * 0.46, -h * 0.05, w * 0.92, h * 0.1, s * 0.015); g.fill(); g.stroke();
      g.fillStyle = '#b8bcc6'; rr(g, -w * 0.52 + w * 0.46 * k, -h * 0.035, w * 0.62, h * 0.07, s * 0.015); g.fill(); g.strokeStyle = '#3a3d44'; g.stroke();
      g.fillStyle = '#c9a227'; rr(g, -w * 0.2, h * 0.14, w * 0.4, h * 0.2, s * 0.03); g.fill(); g.strokeStyle = '#7a5f0e'; g.stroke(); g.fillStyle = '#1a1208'; g.beginPath(); g.arc(0, h * 0.21, s * 0.025, 0, 7); g.fill(); g.fillRect(-s * 0.008, h * 0.21, s * 0.016, s * 0.07); break; }
    case 'flashlight': {
      g.rotate(-0.5); const bw = s * 0.62, bh = s * 0.2; g.save(); const bm = g.createLinearGradient(0, -bh, 0, bh); bm.addColorStop(0, 'rgba(255,245,180,0.0)'); bm.addColorStop(1, 'rgba(255,245,180,0)'); g.restore();
      g.shadowColor = 'transparent'; const cone = g.createLinearGradient(bw * 0.5, 0, bw * 0.5 + s * 1.2, 0); cone.addColorStop(0, 'rgba(255,248,190,0.55)'); cone.addColorStop(1, 'rgba(255,248,190,0)'); g.fillStyle = cone; g.beginPath(); g.moveTo(bw * 0.5, -bh * 0.5); g.lineTo(bw * 0.5 + s * 1.2, -s * 0.5); g.lineTo(bw * 0.5 + s * 1.2, s * 0.5); g.lineTo(bw * 0.5, bh * 0.5); g.closePath(); g.fill();
      g.fillStyle = '#2d3138'; rr(g, -bw / 2, -bh / 2, bw * 0.75, bh, bh * 0.3); g.fill(); g.fillStyle = '#d8b21f'; rr(g, -bw * 0.1, -bh * 0.5, bw * 0.12, bh, 2); g.fill(); g.fillStyle = '#3f444d'; g.beginPath(); g.moveTo(bw * 0.25, -bh * 0.5); g.lineTo(bw * 0.5, -bh * 0.78); g.lineTo(bw * 0.5, bh * 0.78); g.lineTo(bw * 0.25, bh * 0.5); g.closePath(); g.fill(); g.fillStyle = `rgba(255,252,210,${0.85 + Math.sin(t * 7) * 0.08})`; g.beginPath(); g.ellipse(bw * 0.5, 0, bh * 0.14, bh * 0.7, 0, 0, 7); g.fill(); break; }
    case 'money_case': {
      const w = s, h = s * 0.5; g.fillStyle = '#5a3a1c'; rr(g, -w / 2, -h * 0.9, w, h * 0.55, s * 0.03); g.fill(); g.fillStyle = '#7a5128'; rr(g, -w / 2, -h * 0.15, w, h * 0.75, s * 0.04); g.fill(); g.shadowColor = 'transparent';
      for (let r = 0; r < 2; r++) for (let i = 0; i < 4; i++) { const x = -w * 0.44 + i * w * 0.225, y = -h * 0.05 + r * h * 0.34; g.fillStyle = '#2f8f4a'; rr(g, x, y, w * 0.2, h * 0.3, 3); g.fill(); g.strokeStyle = '#1c5a2e'; g.lineWidth = L; g.stroke(); g.fillStyle = '#e8d890'; g.fillRect(x + w * 0.02, y + h * 0.1, w * 0.16, h * 0.07); }
      g.fillStyle = '#d4af37'; for (const sx of [-0.3, 0.3]) g.fillRect(w * sx - 4, -h * 0.17, 8, h * 0.09); break; }
    case 'phone_screen': {
      g.rotate(0.08); const w = s * 0.5, h = s; g.fillStyle = '#111317'; rr(g, -w / 2, -h / 2, w, h, s * 0.07); g.fill(); g.shadowColor = 'transparent'; const sg = g.createLinearGradient(0, -h / 2, 0, h / 2); sg.addColorStop(0, '#3d7bff'); sg.addColorStop(1, '#1b2a6b'); g.fillStyle = sg; rr(g, -w * 0.45, -h * 0.45, w * 0.9, h * 0.9, s * 0.05); g.fill();
      const p = 0.5 + 0.5 * Math.sin(t * 4); g.fillStyle = `rgba(255,255,255,${0.85})`; rr(g, -w * 0.38, -h * 0.28, w * 0.62, h * 0.12, s * 0.04); g.fill(); g.fillStyle = 'rgba(255,255,255,0.65)'; rr(g, -w * 0.24, -h * 0.1, w * 0.62, h * 0.12, s * 0.04); g.fill(); g.fillStyle = `rgba(255,70,90,${0.6 + p * 0.4})`; g.beginPath(); g.arc(w * 0.3, -h * 0.4, s * 0.04, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,0.35)'; rr(g, -w * 0.38, h * 0.14, w * 0.5, h * 0.1, s * 0.04); g.fill(); break; }
    case 'espresso_cup': {
      const w = s; g.fillStyle = '#f2f0ec'; g.beginPath(); g.ellipse(0, s * 0.2, w * 0.55, s * 0.12, 0, 0, 7); g.fill(); g.shadowColor = 'transparent'; g.strokeStyle = '#b9b4aa'; g.lineWidth = L; g.stroke();
      g.fillStyle = '#fff'; g.beginPath(); g.moveTo(-w * 0.3, -s * 0.12); g.lineTo(w * 0.3, -s * 0.12); g.quadraticCurveTo(w * 0.28, s * 0.22, 0, s * 0.22); g.quadraticCurveTo(-w * 0.28, s * 0.22, -w * 0.3, -s * 0.12); g.fill(); g.stroke(); g.beginPath(); g.ellipse(w * 0.36, s * 0.02, w * 0.12, s * 0.09, 0, -1.5, 1.5); g.stroke(); g.fillStyle = '#4a2a14'; g.beginPath(); g.ellipse(0, -s * 0.12, w * 0.3, s * 0.05, 0, 0, 7); g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.6)'; g.lineWidth = L * 2; for (let i = -1; i <= 1; i++) { g.beginPath(); for (let y = 0; y <= 1; y += 0.1) g.lineTo(i * w * 0.14 + Math.sin(y * 6 + t * 3 + i) * s * 0.04, -s * 0.18 - y * s * 0.4); g.stroke(); } break; }
    case 'citrus_character': {
      const r = s * 0.42; const gg = g.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.1, 0, 0, r); gg.addColorStop(0, '#ffb04a'); gg.addColorStop(1, '#e8620a'); g.fillStyle = gg; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); g.shadowColor = 'transparent'; g.strokeStyle = 'rgba(70,25,0,0.55)'; g.lineWidth = L; g.stroke();
      g.fillStyle = '#3aa040'; g.beginPath(); g.ellipse(r * 0.2, -r * 1.0, r * 0.3, r * 0.14, -0.5, 0, 7); g.fill(); g.fillStyle = 'rgba(8,8,12,0.95)'; rr(g, -r * 0.72, -r * 0.3, r * 0.62, r * 0.36, r * 0.12); g.fill(); rr(g, r * 0.1, -r * 0.3, r * 0.62, r * 0.36, r * 0.12); g.fill(); g.fillRect(-r * 0.12, -r * 0.2, r * 0.24, r * 0.06);
      g.strokeStyle = '#2a140c'; g.lineWidth = L * 2; g.beginPath(); g.moveTo(-r * 0.3, r * 0.42); g.quadraticCurveTo(0, r * 0.62, r * 0.38, r * 0.3); g.stroke(); g.fillStyle = '#2a140c'; for (const sd of [-1, 1]) { g.beginPath(); g.moveTo(0, r * 0.28); g.bezierCurveTo(sd * r * 0.3, r * 0.14, sd * r * 0.55, r * 0.3, sd * r * 0.6, r * 0.12); g.bezierCurveTo(sd * r * 0.4, r * 0.4, sd * r * 0.15, r * 0.4, 0, r * 0.36); g.fill(); } break; }
  }
  g.restore();
}
