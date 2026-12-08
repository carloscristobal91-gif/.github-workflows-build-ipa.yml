import { emptyProject, markDone, replaceProject, type MScene, type Project } from './project';
import { logAdd } from './log';
import type { Aspect, VideoItem } from '../types';

export interface Sample { id: string; title: string; blurb: string; video: string; poster: string; idea: string; aspect: Aspect; tone: string; scenes: Omit<MScene, 'id'>[]; style: Partial<Project['style']>; engine: string }
const base = import.meta.env.BASE_URL || './';
export const SAMPLES: Sample[] = [
  { id: 'neon', title: 'Café Neón', blurb: 'Reel de lanzamiento con degradados neón · 6 s', video: `${base}samples/ejemplo-neon.mp4`, poster: `${base}samples/ejemplo-neon.jpg`, aspect: '9:16', tone: 'dinámico y enérgico',
    idea: 'Reel de lanzamiento de mi cafetería con estilo neón y llamada a seguir en Instagram', engine: 'Ejemplo local (H.264)',
    scenes: [{ cat: 'intro', text: '¿Y si tu café favorito brillara de noche?', title: 'CAFÉ NEÓN', sub: 'Abrimos este viernes', kw: 'coffee neon' }, { cat: 'text', text: 'Granos de especialidad, luz de neón y música en vivo.', title: 'Especialidad + neón', sub: '', kw: 'barista coffee' }, { cat: 'cta', text: 'Síguenos en Instagram y ven a la inauguración.', title: 'Síguenos', sub: '@cafeneon', kw: 'cafe night' }],
    style: { grade: 'vivid', trans: 'zoom', track: 'upbeat', look: 'neón magenta y cian, colores vivos' } },
  { id: 'fractal', title: 'Viaje al infinito', blurb: 'Zoom fractal cinematográfico · 6 s', video: `${base}samples/ejemplo-fractal.mp4`, poster: `${base}samples/ejemplo-fractal.jpg`, aspect: '9:16', tone: 'cinematográfico, épico y emotivo',
    idea: 'Vídeo conceptual sobre la complejidad infinita de la naturaleza, tono cinematográfico', engine: 'Ejemplo local (H.264)',
    scenes: [{ cat: 'intro', text: 'Todo gran viaje empieza con un solo paso.', title: 'VIAJE AL INFINITO', sub: '', kw: 'galaxy space' }, { cat: 'text', text: 'Cuanto más te acercas, más descubres.', title: 'Más cerca, más profundo', sub: '', kw: 'fractal nature' }, { cat: 'corp', text: 'La ciencia y el arte comparten el mismo patrón.', title: 'Patrones universales', sub: 'Ciencia + arte', kw: 'abstract pattern' }, { cat: 'cta', text: 'Sigue explorando con nosotros.', title: 'Explora', sub: '', kw: 'stars night' }],
    style: { grade: 'moody', trans: 'cross', track: 'cine', look: 'oscuro, épico, contraste alto' } },
  { id: 'vida', title: 'Vida digital', blurb: 'Autómata celular tecnológico · 6 s', video: `${base}samples/ejemplo-vida.mp4`, poster: `${base}samples/ejemplo-vida.jpg`, aspect: '9:16', tone: 'profesional, claro y confiable',
    idea: 'Presentación de una plataforma tecnológica de datos para startups, estética futurista', engine: 'Ejemplo local (H.264)',
    scenes: [{ cat: 'intro', text: 'Los datos cobran vida cuando los entiendes.', title: 'VIDA DIGITAL', sub: '', kw: 'data technology' }, { cat: 'subs', text: 'Conecta tus fuentes y observa patrones en segundos.', title: 'Patrones en segundos', sub: '', kw: 'dashboard' }, { cat: 'corp', text: 'Más de mil startups ya toman mejores decisiones.', title: '+1.000 startups', sub: 'Decisiones con datos', kw: 'startup team' }, { cat: 'cta', text: 'Pide tu demo gratuita hoy.', title: 'Demo gratis', sub: 'vidadigital.app', kw: 'office laptop' }],
    style: { grade: 'cine', trans: 'cross', track: 'tech', look: 'futurista, teal y cian' } },
];

/** Descarga el vídeo de ejemplo con reintentos (local en assets, o URL pública con CORS). */
export async function fetchSampleBlob(url: string, tries = 3): Promise<Blob> {
  let err: unknown;
  for (let i = 0; i < tries; i++) {
    try { const r = await fetch(i ? `${url}?r=${i}` : url, { cache: 'no-store' }); if (!r.ok) throw new Error(`HTTP ${r.status}`); const b = await r.blob(); if (b.size < 1000) throw new Error('archivo vacío'); return b.type.startsWith('video') ? b : new Blob([b], { type: 'video/mp4' }); }
    catch (e) { err = e; logAdd('warn', 'ejemplo', `Intento ${i + 1}/${tries} falló: ${(e as any)?.message ?? e}`); await new Promise((r) => setTimeout(r, 400 * (i + 1))); }
  }
  throw new Error('No se pudo cargar el vídeo de ejemplo: ' + String((err as any)?.message ?? err));
}

/** Carga un ejemplo completo: reproduce el vídeo y rellena todas las fases de forma coherente. */
export async function loadSample(s: Sample, addVideo: (v: { blob: Blob; name: string; source: 'montage'; duration?: number; silent?: boolean }) => Promise<VideoItem>): Promise<VideoItem> {
  const blob = await fetchSampleBlob(s.video);
  const it = await addVideo({ blob, name: `Ejemplo · ${s.title}`, source: 'montage', duration: 6, silent: true });
  const p = emptyProject(); p.sampleId = s.id;
  p.concept = { ...p.concept, idea: s.idea, title: s.title, aspect: s.aspect, tone: s.tone, rev: 1 };
  p.script = { ...p.script, scenes: s.scenes.map((x) => ({ ...x, id: Math.random().toString(36).slice(2) })), topic: s.title, rev: 1 };
  p.style = { ...p.style, ...s.style, rev: 1 };
  p.generate = { ...p.generate, videoId: it.id, engine: s.engine, seconds: 6, rev: 1 };
  p.export = { ...p.export, fileName: s.title.replace(/\s+/g, '_'), rev: 0 };
  p.cur = 'generate'; replaceProject(p);
  (['concept', 'script', 'style', 'generate'] as const).forEach((k) => markDone(k));
  logAdd('ok', 'ejemplo', `Ejemplo «${s.title}» cargado: concepto, ${s.scenes.length} escenas, estilo y vídeo`);
  return it;
}
