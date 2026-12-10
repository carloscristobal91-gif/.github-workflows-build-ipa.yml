import { heavyBusy } from '../lib/busy';
import { useEffect, useRef, useState } from 'react';
import { Loader2, Video } from 'lucide-react';
import { useApp } from '../store';
import { Btn, Card, Label, Pill, Slider, Switch } from './ui';
import { canRecord, recordError } from '../lib/caps';
import { runFor, startRecording } from '../lib/recorder';
import { PALETTES } from '../lib/blocks';
import { drawCharacter, normChar, HAIR_STYLES, OUTFITS, POSES, PROPS, POSE_LABEL, PROP_LABEL, type CharacterDesign, type Pose, type Prop } from '../lib/characters';
import type { ToolId } from '../types';

/** Bucle de animación + grabación a vídeo para los laboratorios (sin conexión). Tras grabar se abre la revisión: Guardar en galería / Usar en Montage. */
function useLab(active: boolean, W: number, H: number, draw: (g: CanvasRenderingContext2D, t: number) => void, name: string, source: ToolId, secs = 4) {
  const app = useApp(); const ref = useRef<HTMLCanvasElement>(null); const drawRef = useRef(draw); drawRef.current = draw; const [prog, setProg] = useState<number | null>(null); const rec = useRef(false);
  useEffect(() => { if (!active) return; let raf = 0; const t0 = performance.now(); const loop = () => { const c = ref.current; if (c && !rec.current && !heavyBusy()) drawRef.current(c.getContext('2d')!, ((performance.now() - t0) / 1000) % secs); raf = requestAnimationFrame(loop); }; loop(); return () => cancelAnimationFrame(raf); }, [active, secs]);
  const record = async () => {
    if (!canRecord()) { app.toast(recordError()); return; } const c = ref.current; if (!c) return; rec.current = true; setProg(0);
    try { const r = startRecording(c, 30, null, 5_000_000); const g = c.getContext('2d')!; await runFor(secs, (t) => drawRef.current(g, Math.min(t, secs - 0.001)), setProg); const blob = await r.stop(); await app.addVideo({ blob, name, source, duration: secs }); }
    catch (e: any) { app.toast('❌ ' + String(e?.message ?? e).slice(0, 80)); } finally { rec.current = false; setProg(null); }
  };
  const btn = <Btn variant="hot" className="w-full min-h-[52px]" onClick={record} disabled={prog !== null}>{prog !== null ? <Loader2 className="animate-spin" size={18} /> : <Video size={19} />} {prog !== null ? `Grabando ${Math.round(prog * 100)} %` : `Grabar clip de ${secs} s`}</Btn>;
  return { ref, btn };
}

const EASE: Record<string, (x: number) => number> = {
  lineal: (x) => x, 'entrada suave': (x) => x * x * x, 'salida suave': (x) => 1 - Math.pow(1 - x, 3), 'entrada y salida': (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2),
  muelle: (x) => 1 - Math.pow(Math.E, -6 * x) * Math.cos(x * 14), rebote: (x) => { const n = 7.5625, d = 2.75; if (x < 1 / d) return n * x * x; if (x < 2 / d) return n * (x -= 1.5 / d) * x + 0.75; if (x < 2.5 / d) return n * (x -= 2.25 / d) * x + 0.9375; return n * (x -= 2.625 / d) * x + 0.984375; },
};
interface KF { x: number; y: number; s: number; r: number; o: number }

/** Hyperframes · laboratorio de fotogramas clave y curvas de movimiento. */
export function MotionLab({ active }: { active: boolean }) {
  const [kfs, setKfs] = useState<KF[]>([{ x: -0.3, y: 0.25, s: 0.4, r: -20, o: 0 }, { x: 0, y: 0, s: 1.1, r: 0, o: 1 }, { x: 0.3, y: -0.2, s: 0.8, r: 15, o: 1 }]);
  const [curve, setCurve] = useState('muelle'); const [sel, setSel] = useState(1); const [text, setText] = useState('¡Hola!'); const [pal, setPal] = useState(4); const [scrub, setScrub] = useState<number | null>(null);
  const kfRef = useRef({ kfs, curve, text, pal, scrub }); kfRef.current = { kfs, curve, text, pal, scrub };
  const W = 360, H = 640;
  const at = (u: number): KF => { const { kfs: k, curve: c } = kfRef.current; const seg = u * (k.length - 1), i = Math.min(k.length - 2, Math.floor(seg)), f = EASE[c](seg - i), a = k[i], b = k[i + 1]; const L = (p: number, q: number) => p + (q - p) * f; return { x: L(a.x, b.x), y: L(a.y, b.y), s: L(a.s, b.s), r: L(a.r, b.r), o: L(a.o, b.o) }; };
  const { ref, btn } = useLab(active, W, H, (g, t) => {
    const { text: tx, pal: pi, scrub: sc } = kfRef.current; const P = PALETTES[pi % PALETTES.length], u = sc ?? Math.min(1, t / 3.2);
    const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, P.a); bg.addColorStop(1, P.b); g.fillStyle = bg; g.fillRect(0, 0, W, H);
    // trayectoria
    g.strokeStyle = 'rgba(255,255,255,.25)'; g.setLineDash([4, 6]); g.beginPath(); for (let i = 0; i <= 40; i++) { const k = at(i / 40); const px = W / 2 + k.x * W, py = H / 2 + k.y * H; i ? g.lineTo(px, py) : g.moveTo(px, py); } g.stroke(); g.setLineDash([]);
    kfRef.current.kfs.forEach((k, i) => { g.fillStyle = i === sel ? P.acc : 'rgba(255,255,255,.5)'; g.beginPath(); g.arc(W / 2 + k.x * W, H / 2 + k.y * H, 6, 0, 7); g.fill(); });
    const k = at(u); g.save(); g.translate(W / 2 + k.x * W, H / 2 + k.y * H); g.rotate((k.r * Math.PI) / 180); g.scale(Math.max(0.01, k.s), Math.max(0.01, k.s)); g.globalAlpha = Math.max(0, Math.min(1, k.o));
    g.fillStyle = P.acc; g.beginPath(); g.roundRect(-90, -50, 180, 100, 24); g.fill(); g.fillStyle = '#fff'; g.font = '900 38px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(tx.slice(0, 14), 0, 2); g.restore();
    g.fillStyle = 'rgba(255,255,255,.8)'; g.fillRect(20, H - 24, (W - 40) * u, 4);
  }, 'Hyperframes · movimiento', 'hyperframes', 4);
  const k = kfs[sel]; const set = (p: Partial<KF>) => setKfs((a) => a.map((x, i) => (i === sel ? { ...x, ...p } : x)));
  return (
    <Card className="space-y-3">
      <div><h3 className="text-base font-extrabold">Laboratorio de movimiento</h3><p className="text-xs text-zinc-400">Edita 3 fotogramas clave (posición, tamaño, giro, opacidad) y elige la curva de movimiento. Funciona sin conexión.</p></div>
      <div className="mx-auto w-[min(60%,220px)] rounded-2xl overflow-hidden bg-black"><canvas ref={ref} width={W} height={H} className="w-full block" /></div>
      <Slider label="Línea de tiempo (arrastra para inspeccionar)" value={scrub ?? 0} min={0} max={1} step={0.01} onChange={(v) => setScrub(v)} fmt={(v) => (scrub === null ? 'auto' : v.toFixed(2))} />
      <Btn variant="ghost" className="w-full !min-h-[40px] text-xs" onClick={() => setScrub(null)}>Reproducir en bucle</Btn>
      <div className="flex gap-2">{kfs.map((_, i) => <Pill key={i} on={sel === i} onClick={() => setSel(i)} className="flex-1">{['Inicio', 'Medio', 'Final'][i]}</Pill>)}</div>
      <Slider label="Posición X" value={k.x} min={-0.45} max={0.45} step={0.01} onChange={(v) => set({ x: v })} fmt={(v) => v.toFixed(2)} />
      <Slider label="Posición Y" value={k.y} min={-0.45} max={0.45} step={0.01} onChange={(v) => set({ y: v })} fmt={(v) => v.toFixed(2)} />
      <Slider label="Tamaño" value={k.s} min={0.2} max={1.8} step={0.05} onChange={(v) => set({ s: v })} fmt={(v) => v.toFixed(2) + '×'} />
      <Slider label="Giro" value={k.r} min={-180} max={180} step={5} onChange={(v) => set({ r: v })} fmt={(v) => v + '°'} />
      <Slider label="Opacidad" value={k.o} min={0} max={1} step={0.05} onChange={(v) => set({ o: v })} fmt={(v) => Math.round(v * 100) + '%'} />
      <div><Label>Curva de movimiento</Label><div className="flex flex-wrap gap-2">{Object.keys(EASE).map((c) => <Pill key={c} on={curve === c} onClick={() => setCurve(c)}>{c}</Pill>)}</div></div>
      <input value={text} onChange={(e) => setText(e.target.value)} maxLength={14} aria-label="Texto del objeto" className="w-full h-12 px-3 rounded-2xl bg-ink-700 border border-white/10 outline-none focus:border-brand" />
      <div className="flex gap-2 overflow-x-auto pb-1">{[0, 2, 4, 6, 9, 12].map((i) => <Pill key={i} on={pal === i} onClick={() => setPal(i)}>{PALETTES[i % PALETTES.length].n}</Pill>)}</div>
      {btn}
    </Card>
  );
}

/** Animate · visor de personajes vectoriales: pose, ropa, pelo, gafas, barba y objeto. */
export function PoseLab({ active }: { active: boolean }) {
  const [pose, setPose] = useState<Pose>('explaining'); const [prop, setProp] = useState<Prop>('none'); const [speak, setSpeak] = useState(true); const [pal, setPal] = useState(4);
  const [d, setD] = useState<CharacterDesign>(() => normChar({ name: 'Demo', hairStyle: 'parted_bangs', hairColor: '#8a6a3a', outfitType: 'tactical_police_vest', outfitPrimaryColor: '#2b3a55', outfitSecondaryColor: '#c9a227', skinTone: 'light' }));
  const st = useRef({ pose, prop, speak, pal, d }); st.current = { pose, prop, speak, pal, d };
  const W = 360, H = 640;
  const { ref, btn } = useLab(active, W, H, (g, t) => {
    const s = st.current, P = PALETTES[s.pal % PALETTES.length]; const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, P.a); bg.addColorStop(1, P.b); g.fillStyle = bg; g.fillRect(0, 0, W, H);
    drawCharacter(g, W / 2, H * 0.86, H * 0.62, t, s.pose, { pal: P, speak: s.speak ? 1 : 0, prop: s.prop, design: s.d, bubble: null, propAt: [W * 0.78, H * 0.55, 90] });
  }, 'Animate · personaje', 'animate', 4);
  const up = (p: Partial<CharacterDesign>) => setD((x) => normChar({ ...x, ...p }));
  return (
    <Card className="space-y-3">
      <div><h3 className="text-base font-extrabold">Personajes y poses</h3><p className="text-xs text-zinc-400">Diseña un personaje vectorial (pelo, ropa, gafas, barba, objeto) y grábalo animado. Funciona sin conexión.</p></div>
      <div className="mx-auto w-[min(60%,220px)] rounded-2xl overflow-hidden bg-black"><canvas ref={ref} width={W} height={H} className="w-full block" /></div>
      <div><Label>Pose</Label><div className="flex flex-wrap gap-2">{POSES.map((p) => <Pill key={p} on={pose === p} onClick={() => setPose(p)}>{POSE_LABEL[p]}</Pill>)}</div></div>
      <div><Label>Pelo</Label><div className="flex flex-wrap gap-2">{HAIR_STYLES.map((h) => <Pill key={h} on={d.hairStyle === h} onClick={() => up({ hairStyle: h })}>{h.replace('_', ' ')}</Pill>)}</div></div>
      <div><Label>Ropa</Label><div className="flex flex-wrap gap-2">{OUTFITS.map((o) => <Pill key={o} on={d.outfitType === o} onClick={() => up({ outfitType: o })}>{o.replace(/_/g, ' ')}</Pill>)}</div></div>
      <div className="grid grid-cols-2 gap-2 text-xs text-zinc-400">
        {([['hairColor', 'Color de pelo'], ['outfitPrimaryColor', 'Ropa principal'], ['outfitSecondaryColor', 'Ropa secundaria'], ['skinTone', 'Tono de piel']] as const).map(([k, l]) => <label key={k} className="flex items-center gap-2 bg-ink-700 rounded-2xl p-2">{l}<input type="color" value={(d as any)[k]} onChange={(e) => up({ [k]: e.target.value } as any)} className="ml-auto w-9 h-9 bg-transparent" /></label>)}
      </div>
      <div className="flex gap-2">{(['none', 'stubble', 'beard'] as const).map((f) => <Pill key={f} on={d.facialHair === f} onClick={() => up({ facialHair: f })} className="flex-1">{{ none: 'Sin barba', stubble: 'Barba corta', beard: 'Barba' }[f]}</Pill>)}</div>
      <Switch on={d.glasses} onChange={(v) => up({ glasses: v })} label="Gafas" />
      <Switch on={speak} onChange={setSpeak} label="Hablando" hint="Mueve la boca y gesticula" />
      <div><Label>Objeto</Label><div className="flex flex-wrap gap-2">{PROPS.map((p) => <Pill key={p} on={prop === p} onClick={() => setProp(p)}>{PROP_LABEL[p]}</Pill>)}</div></div>
      <div className="flex gap-2 overflow-x-auto pb-1">{[0, 2, 4, 6, 9, 12].map((i) => <Pill key={i} on={pal === i} onClick={() => setPal(i)}>{PALETTES[i % PALETTES.length].n}</Pill>)}</div>
      {btn}
    </Card>
  );
}
