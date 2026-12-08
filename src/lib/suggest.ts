// Sugerencias por fase: chips contextuales (se adaptan a lo elegido antes) + refinamiento libre (LLM si hay clave, reglas locales si no).
import { addSuggestion, getProject, setPhase, userContext, type MScene, type PhaseId, type Project } from './project';
import { llmJSON } from './apiClient';
import { hasLLM } from './settings';
import { catOf } from './blocks';

export interface Chip { id: string; label: string; apply: () => void }
const uid = () => Math.random().toString(36).slice(2);
const words = (s: string) => s.split(/\s+/).filter(Boolean);
const cut = (s: string, n: number) => { const w = words(s); return w.length <= n ? s : w.slice(0, n).join(' ').replace(/[,;:]$/, '') + '…'; };
const append = (idea: string, add: string) => (idea.toLowerCase().includes(add.toLowerCase()) ? idea : `${idea.trim()}${/[.!?]$/.test(idea.trim()) || !idea.trim() ? ' ' : '. '}${add}`.trim());
const note = (phase: PhaseId, text: string, source: 'chip' | 'user') => addSuggestion(phase, text, source);

export function chipsFor(phase: PhaseId, p: Project = getProject()): Chip[] {
  const idea = p.concept.idea.toLowerCase(); const out: Chip[] = []; const C = (id: string, label: string, fn: () => void) => out.push({ id, label, apply: () => { fn(); note(phase, label, 'chip'); } });
  const topic = p.script.topic || words(p.concept.idea).slice(0, 5).join(' ') || 'esto';
  if (phase === 'concept') {
    if (/caf[eé]|restaur|comida|receta/.test(idea)) C('amb', 'Ambiente cálido y acogedor', () => setPhase('concept', { idea: append(p.concept.idea, 'Ambiente cálido y acogedor, luz natural, primeros planos del producto') }));
    if (/app|software|web|plataforma|startup/.test(idea)) C('app', 'Mostrar la app en uso', () => setPhase('concept', { idea: append(p.concept.idea, 'Mostrar la app en uso con manos y pantallas') }));
    if (/viaj|playa|turism|hotel/.test(idea)) C('trip', 'Paisajes aéreos y atardecer', () => setPhase('concept', { idea: append(p.concept.idea, 'Paisajes aéreos y luz de atardecer') }));
    C('cine', 'Tono cinematográfico', () => setPhase('concept', { tone: 'cinematográfico, épico y emotivo' }));
    C('fun', 'Tono divertido y cercano', () => setPhase('concept', { tone: 'divertido, cercano y desenfadado' }));
    C('dyn', 'Más dinámico', () => setPhase('concept', { tone: 'dinámico, ritmo rápido y enérgico' }));
    C('pro', 'Tono profesional', () => setPhase('concept', { tone: 'profesional, claro y confiable' }));
    C('young', 'Para público joven (Reels/TikTok)', () => setPhase('concept', { idea: append(p.concept.idea, 'Dirigido a público joven en redes sociales'), aspect: '9:16' }));
    C('cta', 'Añadir llamada a la acción', () => setPhase('concept', { idea: append(p.concept.idea, 'Terminar con una llamada a la acción clara') }));
    (['9:16', '16:9', '1:1'] as const).filter((a) => a !== p.concept.aspect).forEach((a) => C('as' + a, `Formato ${a}`, () => setPhase('concept', { aspect: a })));
  } else if (phase === 'script') {
    const sc = p.script.scenes; const set = (s: MScene[]) => setPhase('script', { scenes: s });
    if (sc.length) {
      C('intro', 'Acortar la intro', () => set(sc.map((s, i) => (i === 0 ? { ...s, text: cut(s.text, 8) } : s))));
      C('dyn', 'Hacerlo más dinámico', () => set(sc.map((s) => ({ ...s, text: cut(s.text, 12).replace(/\.$/, '') + (/[!?]$/.test(s.text) ? '' : '.') }))));
      C('hook', 'Gancho más fuerte', () => set(sc.map((s, i) => (i === 0 ? { ...s, text: `¿Sabías esto sobre ${topic}? ${cut(s.text, 10)}` } : s))));
      if (!sc.some((s) => s.cat === 'corp')) C('proof', 'Añadir prueba social', () => set([...sc.slice(0, -1), { id: uid(), cat: 'corp', text: `Miles de personas ya confían en ${topic}.`, title: '+10.000 personas', sub: 'Resultados reales', kw: 'happy people' }, sc[sc.length - 1]]));
      if (sc[sc.length - 1].cat !== 'cta') C('cta', 'Cerrar con llamada a la acción', () => set([...sc, { id: uid(), cat: 'cta', text: 'Sigue esta cuenta y empieza hoy mismo.', title: 'Síguenos', sub: 'y empieza hoy' }]));
      if (sc.length > 3) C('less', 'Quitar la escena más larga', () => { const i = sc.reduce((m, s, k) => (words(s.text).length > words(sc[m].text).length ? k : m), 1); set(sc.filter((_, k) => k !== i || k === 0)); });
      C('subs', 'Títulos más cortos', () => set(sc.map((s) => ({ ...s, title: cut(s.title, 3) }))));
    }
  } else if (phase === 'style') {
    const cin = /cinemat|épic/.test(p.concept.tone); const g = (id: Project['style']['grade'], l: string, look: string) => C('g' + id, `Look ${l}`, () => setPhase('style', { grade: id, look }));
    if (cin) { g('cine', 'Cine', 'cinematográfico, contraste alto, tonos teal y naranja'); g('moody', 'Moody', 'oscuro, melancólico, sombras profundas'); } else { g('vivid', 'Vibrante', 'colores vivos y saturados'); g('cine', 'Cine', 'cinematográfico, tonos teal y naranja'); g('moody', 'Moody', 'oscuro y melancólico'); }
    g('doc', 'Documental', 'natural, sobrio, tonos apagados');
    C('zoom', 'Transición zoom con desenfoque', () => setPhase('style', { trans: 'zoom' })); C('cross', 'Transición fundido', () => setPhase('style', { trans: 'cross' }));
    C('mup', 'Música enérgica', () => setPhase('style', { track: 'upbeat', musicVol: 0.5 })); C('mcine', 'Música épica', () => setPhase('style', { track: 'cine' })); C('mlofi', 'Música relajada', () => setPhase('style', { track: 'lofi', musicVol: 0.4 }));
    C('mnone', 'Sin música', () => setPhase('style', { track: 'none' }));
    C('capt', p.style.captions ? 'Quitar subtítulos' : 'Activar subtítulos', () => setPhase('style', { captions: !p.style.captions }));
    C('fast', 'Voz más rápida', () => setPhase('style', { rate: Math.min(1.4, +(p.style.rate + 0.15).toFixed(2)) })); C('slow', 'Voz más pausada', () => setPhase('style', { rate: Math.max(0.7, +(p.style.rate - 0.15).toFixed(2)) }));
  } else if (phase === 'generate') {
    C('light', p.generate.lowBitrate ? 'Calidad normal (6 Mbps)' : 'Render más ligero (3 Mbps)', () => setPhase('generate', { lowBitrate: !p.generate.lowBitrate }));
    C('fresh', 'Buscar otros clips (descartar actuales)', () => setPhase('generate', { engine: undefined, videoId: undefined, done: false }));
    C('sub', 'Subtítulos grandes y resaltados', () => setPhase('style', { captions: true }));
    C('snap', 'Narración más viva (+15 % velocidad)', () => setPhase('style', { rate: Math.min(1.4, +(p.style.rate + 0.15).toFixed(2)) }));
  } else {
    const base = (p.concept.title || p.concept.idea).replace(/[^\p{L}\p{N} ]+/gu, '').trim().split(/\s+/).slice(0, 4).join('_') || 'video';
    C('date', 'Nombre con fecha', () => setPhase('export', { fileName: `${base}_${new Date().toISOString().slice(0, 10)}` })); C('short', 'Nombre corto', () => setPhase('export', { fileName: base.slice(0, 20) }));
    (['9:16', '16:9', '1:1'] as const).filter((a) => a !== p.concept.aspect).forEach((a) => C('v' + a, `Preparar versión ${a}`, () => { setPhase('concept', { aspect: a }); setPhase('generate', { done: false, videoId: undefined }); }));
  }
  return out;
}

/* ---------------- refinamiento libre ---------------- */
const sanitizeScenes = (arr: any[]): MScene[] => arr.slice(0, 10).map((x) => ({ id: uid(), text: String(x.narration ?? x.text ?? ''), title: String(x.title ?? ''), sub: String(x.sub ?? ''), cat: catOf(x.category ?? x.cat) ? (x.category ?? x.cat) : 'text', visual: x.visual ? String(x.visual) : undefined, kw: x.keywords ?? x.kw ? String(x.keywords ?? x.kw) : undefined })).filter((s) => s.text || s.title);

function localRefine(phase: PhaseId, t: string, p: Project): string {
  const s = t.toLowerCase(); const done: string[] = [];
  const tone = (/cinemat|épic|epic/.test(s) && 'cinematográfico, épico y emotivo') || (/divert|gracios|humor/.test(s) && 'divertido y cercano') || (/profesional|serio|corporat/.test(s) && 'profesional y claro') || (/din[aá]mic|r[aá]pid|energ/.test(s) && 'dinámico y enérgico') || (/calm|relaj|suave/.test(s) && 'calmado y suave') || '';
  if (phase === 'concept') { setPhase('concept', { idea: append(p.concept.idea, t.trim()), ...(tone ? { tone } : {}) }); return 'Instrucción añadida al concepto.'; }
  if (phase === 'script') {
    let sc = p.script.scenes.map((x) => ({ ...x })); const n = +(s.match(/(\d+)\s*palabras/)?.[1] ?? 0);
    if (/acort|recort|men(os|or)|breve|corto/.test(s)) { const target = n || 10; if (/intro|principio|inicio|gancho/.test(s)) sc = sc.map((x, i) => (i === 0 ? { ...x, text: cut(x.text, target) } : x)); else sc = sc.map((x) => ({ ...x, text: cut(x.text, Math.max(8, target + 4)) })); done.push('textos acortados'); }
    if (/din[aá]mic|ritmo|r[aá]pid/.test(s)) { sc = sc.map((x) => ({ ...x, text: cut(x.text, 12) })); done.push('ritmo más rápido'); }
    if (/alarg|ampl|detall|m[aá]s largo/.test(s)) { sc = sc.map((x) => ({ ...x, text: x.text.replace(/[.!?]*$/, '') + ', y eso es solo el comienzo.' })); done.push('textos ampliados'); }
    if (/(a[ñn]ade|agrega|incluye).*(escena|cta|llamada)|llamada a la acci/.test(s) && sc[sc.length - 1]?.cat !== 'cta') { sc.push({ id: uid(), cat: 'cta', text: 'Sigue esta cuenta y empieza hoy mismo.', title: 'Síguenos', sub: '' }); done.push('escena final de acción'); }
    const q = t.match(/(?:cambia|pon|escribe)(?:r)? (?:el )?t[ií]tulo(?: de la escena (\d+))? (?:a|por|:) (.+)/i); if (q) { const i = Math.max(0, Math.min(sc.length - 1, (+q[1] || 1) - 1)); sc[i].title = q[2].trim(); done.push(`título de la escena ${i + 1}`); }
    if (tone) { setPhase('concept', { tone }, false); done.push('tono ' + tone); }
    if (!done.length) { sc = sc.map((x, i) => (i === 0 ? { ...x, text: x.text + ' ' + t.trim() } : x)); done.push('instrucción añadida a la primera escena'); }
    setPhase('script', { scenes: sc }); return 'Guion ajustado: ' + done.join(', ') + '.';
  }
  if (phase === 'style') {
    const patch: Partial<Project['style']> = {};
    if (/cine|cinemat/.test(s)) { patch.grade = 'cine'; patch.look = 'cinematográfico'; } if (/doc/.test(s)) patch.grade = 'doc'; if (/moody|oscuro|sombr/.test(s)) patch.grade = 'moody'; if (/vibrante|color|vivo/.test(s)) patch.grade = 'vivid'; if (/sin (grading|filtro)/.test(s)) patch.grade = 'none';
    if (/zoom/.test(s)) patch.trans = 'zoom'; if (/fundido|suave/.test(s)) patch.trans = 'cross'; if (/sin m[uú]sica/.test(s)) patch.track = 'none'; else if (/[eé]pic|cinem/.test(s)) patch.track = 'cine'; else if (/en[eé]rg|pop|r[aá]pid/.test(s)) patch.track = 'upbeat'; else if (/lofi|lo-fi|relaj/.test(s)) patch.track = 'lofi'; else if (/tecno|tech/.test(s)) patch.track = 'tech';
    if (/sin subt/.test(s)) patch.captions = false; if (/subt[ií]tulo/.test(s) && !/sin subt/.test(s)) patch.captions = true; if (/voz.*(r[aá]pid|viva)|m[aá]s r[aá]pid/.test(s)) patch.rate = Math.min(1.4, p.style.rate + 0.15); if (/voz.*(lent|pausad)/.test(s)) patch.rate = Math.max(0.7, p.style.rate - 0.15);
    patch.look = (patch.look ?? p.style.look) || t.trim().slice(0, 80); setPhase('style', patch); return 'Estilo ajustado: ' + (Object.keys(patch).filter((k) => k !== 'look').join(', ') || 'look visual actualizado') + '.';
  }
  if (phase === 'generate') { if (/ligero|menos peso|3 ?mbps/.test(s)) setPhase('generate', { lowBitrate: true }); else setPhase('style', { look: append(p.style.look, t.trim()) }); return 'Parámetros de generación actualizados; vuelve a generar para aplicarlos.'; }
  setPhase('export', { fileName: t.replace(/[^\p{L}\p{N}_ -]+/gu, '').trim().replace(/\s+/g, '_').slice(0, 50) || p.export.fileName }); return 'Nombre de archivo actualizado.';
}

/** Refina una fase con una instrucción libre, teniendo en cuenta las fases anteriores, sin reiniciar el flujo. */
export async function refinePhase(phase: PhaseId, text: string): Promise<string> {
  const p = getProject(); const t = text.trim(); if (!t) throw new Error('Escribe una instrucción');
  let msg = '';
  if (hasLLM() && (phase === 'concept' || phase === 'script' || phase === 'style')) {
    try {
      const ctx = userContext(p); const shape = phase === 'concept' ? '{"idea":"…","title":"…","tone":"…","aspect":"9:16|16:9|1:1"}' : phase === 'script' ? '{"scenes":[{"narration":"…","title":"…","sub":"…","category":"intro|text|subs|corp|social|cta|lower","visual":"English video prompt","keywords":"2-3 English words"}]}' : '{"grade":"none|cine|doc|moody|vivid","trans":"cross|zoom","captions":true,"track":"chill|upbeat|cine|lofi|tech|none","musicVol":0.1-1,"rate":0.7-1.4,"look":"short description"}';
      const cur = phase === 'concept' ? p.concept : phase === 'script' ? { scenes: p.script.scenes.map((s) => ({ narration: s.text, title: s.title, sub: s.sub, category: s.cat, visual: s.visual, keywords: s.kw })) } : p.style;
      const r = await llmJSON(`Eres editor de vídeo. Ajustas SOLO la fase «${phase}» según la instrucción del usuario, manteniendo coherencia con las fases anteriores y conservando lo que no se pide cambiar. Devuelve SOLO JSON con este esquema: ${shape}`,
        JSON.stringify({ instruccion: t, idea: p.concept.idea, tono: p.concept.tone, formato: p.concept.aspect, contexto: ctx, guion: phase === 'style' ? p.script.scenes.map((s) => s.text) : undefined, faseActual: cur }));
      if (phase === 'concept') setPhase('concept', { idea: String(r.idea || p.concept.idea), title: String(r.title ?? p.concept.title), tone: String(r.tone ?? p.concept.tone), ...(['9:16', '16:9', '1:1'].includes(r.aspect) ? { aspect: r.aspect } : {}) });
      else if (phase === 'script') { const sc = sanitizeScenes(r.scenes ?? r); if (!sc.length) throw new Error('La IA no devolvió escenas'); setPhase('script', { scenes: sc }); }
      else setPhase('style', { ...(['none', 'cine', 'doc', 'moody', 'vivid'].includes(r.grade) ? { grade: r.grade } : {}), ...(['cross', 'zoom'].includes(r.trans) ? { trans: r.trans } : {}), ...(typeof r.captions === 'boolean' ? { captions: r.captions } : {}), ...(['chill', 'upbeat', 'cine', 'lofi', 'tech', 'none'].includes(r.track) ? { track: r.track } : {}), ...(+r.musicVol ? { musicVol: Math.min(1, Math.max(0.05, +r.musicVol)) } : {}), ...(+r.rate ? { rate: Math.min(1.4, Math.max(0.7, +r.rate)) } : {}), ...(r.look ? { look: String(r.look) } : {}) });
      msg = 'Ajustado con IA.';
    } catch (e: any) { msg = 'La IA no respondió (' + String(e.message).slice(0, 60) + '); apliqué reglas locales. ' + localRefine(phase, t, getProject()); }
  } else msg = localRefine(phase, t, p);
  note(phase, t, 'user'); return msg;
}
