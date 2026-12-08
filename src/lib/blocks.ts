// Catálogo de 450 bloques paramétricos: 9 categorías × 5 variantes × 10 paletas.
export interface Palette { n: string; a: string; b: string; acc: string; txt: string }
export const PALETTES: Palette[] = [
  { n: 'Neón', a: '#1b0536', b: '#05010f', acc: '#22d3ee', txt: '#ffffff' },
  { n: 'Atardecer', a: '#ff7a59', b: '#7b2ff7', acc: '#ffd166', txt: '#ffffff' },
  { n: 'Océano', a: '#0b3d91', b: '#021226', acc: '#4cc9f0', txt: '#ffffff' },
  { n: 'Bosque', a: '#14532d', b: '#03170c', acc: '#a3e635', txt: '#f0fdf4' },
  { n: 'Corporativo', a: '#1e3a8a', b: '#0b1220', acc: '#60a5fa', txt: '#ffffff' },
  { n: 'Mono', a: '#2a2a2a', b: '#000000', acc: '#ffffff', txt: '#ffffff' },
  { n: 'Pop', a: '#ec4899', b: '#4c1d95', acc: '#fde047', txt: '#ffffff' },
  { n: 'Oro', a: '#3b2a05', b: '#0a0700', acc: '#fbbf24', txt: '#fff7e0' },
  { n: 'Menta', a: '#0f766e', b: '#042f2e', acc: '#5eead4', txt: '#f0fdfa' },
  { n: 'Energía', a: '#b91c1c', b: '#1a0505', acc: '#fb923c', txt: '#ffffff' },
  // Paletas por ánimo del tema (se eligen solas según el enfoque)
  { n: 'Artesano', a: '#8a5524', b: '#2b180b', acc: '#f6d7a7', txt: '#fff8ec' },
  { n: 'Niebla', a: '#323c48', b: '#07090d', acc: '#ffd35a', txt: '#eef2f6' },
  { n: 'Cobalto', a: '#0c4c93', b: '#021b30', acc: '#2dd4bf', txt: '#ffffff' },
  { n: 'Coral', a: '#4f46e5', b: '#1b1646', acc: '#ff7a6b', txt: '#ffffff' },
];

export type CatId = 'intro' | 'text' | 'lower' | 'trans' | 'social' | 'cta' | 'subs' | 'corp' | 'bg';
export const CATS: { id: CatId; label: string; variants: string[]; dur: number; sample: [string, string] }[] = [
  { id: 'intro', label: 'Intros', dur: 3.2, sample: ['TU MARCA', 'presenta'], variants: ['Zoom cinemático', 'Barrido de luz', 'Glitch RGB', 'Partículas', 'Apertura dividida'] },
  { id: 'text', label: 'Texto animado', dur: 3, sample: ['Cuenta tu historia', ''], variants: ['Máquina de escribir', 'Letras rebotando', 'Palabra a palabra', 'Onda', 'Aparición difusa'] },
  { id: 'lower', label: 'Lower thirds', dur: 3, sample: ['Ana García', 'Directora creativa'], variants: ['Barra deslizante', 'Etiqueta flotante', 'Línea minimal', 'Píldora', 'Cinta diagonal'] },
  { id: 'trans', label: 'Transiciones', dur: 1.4, sample: ['Siguiente', ''], variants: ['Cortina diagonal', 'Iris circular', 'Persianas', 'Corte glitch', 'Flash zoom'] },
  { id: 'social', label: 'Redes sociales', dur: 3.4, sample: ['@tumarca', 'Sígueme para más'], variants: ['Botón seguir', 'Historia', 'Marco TikTok', 'EN VIVO', 'Comentario'] },
  { id: 'cta', label: 'Llamadas a la acción', dur: 3, sample: ['Suscríbete', 'y activa la campana'], variants: ['Suscripción pulsante', 'Desliza arriba', 'Enlace en bio', 'Cuenta atrás', 'Flecha rebotando'] },
  { id: 'subs', label: 'Subtítulos', dur: 3.2, sample: ['Subtítulos que enganchan a tu audiencia', ''], variants: ['Karaoke', 'Caja resaltada', 'Contorno grueso', 'Pop por palabra', 'Cuadro mecanografiado'] },
  { id: 'corp', label: 'Corporativo', dur: 3.4, sample: ['87% crecimiento', 'Resultados Q4'], variants: ['Contador', 'Lista de puntos', 'Logo revelado', 'Gráfico de barras', 'Línea de tiempo'] },
  { id: 'bg', label: 'Fondos', dur: 3, sample: ['', ''], variants: ['Degradado fluido', 'Retro grid', 'Ondas', 'Bokeh', 'Rayos'] },
];
export const FILTERS: { id: 'all' | CatId; label: string }[] = [{ id: 'all', label: 'Todos' }, ...CATS.map((c) => ({ id: c.id, label: c.label }))];

export interface Block { id: string; name: string; cat: CatId; variant: number; pal: number; dur: number }
export const BLOCKS: Block[] = [];
CATS.forEach((c) =>
  c.variants.forEach((vn, v) =>
    PALETTES.forEach((p, pi) => BLOCKS.push({ id: `${c.id}-${v}-${pi}`, name: `${vn} · ${p.n}`, cat: c.id, variant: v, pal: pi, dur: c.dur }))
  )
);
export const blockById = (id: string) => BLOCKS.find((b) => b.id === id);
export const catOf = (id: CatId) => CATS.find((c) => c.id === id)!;

export interface Scene { id: string; blockId: string; text: string; sub: string }

// ---------- Planificador de composiciones: prompt → escenas ----------
const MOODS: [RegExp, number[]][] = [
  [/neón|neon|cyber|futur|tecno|gaming|gamer/i, [0, 6]],
  [/playa|verano|atardecer|viaje|viajar|sol\b/i, [1, 6]],
  [/mar|océano|oceano|agua|azul/i, [2, 8]],
  [/natur|bosque|eco|verde|sosten|planta/i, [3, 8]],
  [/empresa|corporativ|negocio|startup|ventas|informe|resultados|inversi/i, [4, 2]],
  [/elegante|minimal|moderno|sobrio/i, [5, 4]],
  [/fiesta|pop|divertid|cumple|música|musica|baile/i, [6, 1]],
  [/lujo|oro|premium|exclusiv|joya|boda/i, [7, 5]],
  [/energ|deporte|fitness|gym|fuego|oferta|rebajas/i, [9, 1]],
];
export function planLocal(prompt: string, n = 5): Scene[] {
  const p = prompt.trim() || 'Mi primer vídeo con IA';
  const pals = MOODS.find(([r]) => r.test(p))?.[1] ?? [0, 4, 6];
  const sentences = p.split(/[.\n!?¡¿]+/).map((s) => s.trim()).filter(Boolean);
  const title = (() => { const t = sentences[0] || p; if (t.length <= 44) return t; const c = t.slice(0, 44); return c.slice(0, c.lastIndexOf(' ') > 20 ? c.lastIndexOf(' ') : 44); })();
  const words = p.split(/\s+/);
  const key = words.filter((w) => w.length > 4).slice(0, 4).join(' ') || title;
  const social = /instagram|tiktok|reel|redes|youtube|followers|seguidores|social/i.test(p);
  const corp = /empresa|corporativ|negocio|startup|ventas|informe|resultados|marca|producto/i.test(p);
  const plan: [CatId, string, string][] = [
    ['intro', title.toUpperCase(), ''],
    ['text', sentences[1] || key, ''],
    [corp ? 'corp' : 'subs', sentences[2] || `Todo sobre ${key}`, 'Datos clave'],
    [social ? 'social' : 'lower', social ? '@tumarca' : 'Tu nombre', social ? 'Síguenos para más' : 'Creador de contenido'],
    ['cta', 'Suscríbete', 'y no te pierdas nada'],
  ];
  return plan.slice(0, n).map(([cat, text, sub], i) => {
    const c = catOf(cat);
    const pal = pals[i % pals.length];
    const variant = (p.length * 7 + i * 3) % c.variants.length;
    return { id: `${Date.now()}${i}`, blockId: `${cat}-${variant}-${pal}`, text, sub };
  });
}
/** Convierte la respuesta de un LLM [{category,text,sub,palette}] en escenas válidas. */
export function planFromLLM(arr: any[]): Scene[] {
  const ids = new Set(CATS.map((c) => c.id));
  return arr.slice(0, 8).map((s, i) => {
    const cat: CatId = ids.has(s.category) ? s.category : 'text';
    const c = catOf(cat);
    const pal = Math.abs(Math.floor(+s.palette || 0)) % PALETTES.length;
    return { id: `${Date.now()}${i}`, blockId: `${cat}-${(i * 2 + 1) % c.variants.length}-${pal}`, text: String(s.text ?? '').slice(0, 80), sub: String(s.sub ?? '').slice(0, 60) };
  });
}
