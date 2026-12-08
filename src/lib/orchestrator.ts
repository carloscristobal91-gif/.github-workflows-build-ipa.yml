import { llmJSON } from './apiClient';
import { agentCatalog } from './agents';
import { hasLLM } from './settings';

export interface Action { tool: string; op: string; args: any }
export interface Plan { reply: string; actions: Action[] }

const FF: [RegExp, string, Record<string, any>?][] = [
  [/silencio|pausas/, 'silence'], [/subt[ií]tulo/, 'subs-auto'], [/recort|cort[ao]r? (el|los|a)|corta/, 'trim'], [/c[aá]mara lenta|lento|slow/, 'slow'], [/timelapse/, 'timelapse'], [/r[aá]pido|acelera|2x/, 'fast'],
  [/\bgif\b/, 'gif'], [/vertical|9:16|reel|tiktok/, 'fmt-916'], [/cuadrado|1:1/, 'fmt-11'], [/comprim|reduc.*peso|pesa menos/, 'compress'], [/blanco y negro|b\/n/, 'bw'], [/sepia/, 'sepia'],
  [/sin audio|quita(r)? (el )?audio|mudo/, 'mute'], [/normaliz/, 'loudnorm'], [/extrae.*audio|\bmp3\b/, 'extract-audio'], [/720/, 'res-720'], [/al rev[eé]s|reverso/, 'reverse'], [/bucle|loop/, 'loop'],
  [/marca de agua/, 'watermark', { text: '@tumarca' }], [/rota(r)?/, 'rotate'], [/desenfoc|blur/, 'blur'], [/vi[nñ]eta/, 'vignette'], [/nitidez/, 'sharpen'], [/ruido/, 'denoise'], [/eco|reverb/, 'echo'], [/a mp4|convierte.*mp4/, 'to-mp4'],
];
const STY: [RegExp, number][] = [[/papel|recortad/, 0], [/pixel/, 1], [/acuarela/, 2], [/c[oó]mic|cel/, 3], [/boceto|l[aá]piz/, 4], [/anime/, 5], [/ne[oó]n|cyber/, 6]];

export function planLocalIntent(text: string): Plan {
  const s = text.toLowerCase(); const actions: Action[] = []; let producer: Action | null = null;
  if (/montaje|v[ií]deo completo|piloto|anuncio|spot|con voz|locuci/.test(s)) producer = { tool: 'montage', op: 'autopilot', args: { idea: text } };
  else if (/\b3d\b|escena|esfera|cubo|torus|donut|nudo|pir[aá]mide|cono|cilindro|gema|cristal|blender/.test(s)) { producer = { tool: 'studio3d', op: 'generate', args: { prompt: text } }; actions.push(producer); if (/grab|vídeo|video/.test(s)) actions.push({ tool: 'studio3d', op: 'record', args: { seconds: 8 } }); }
  else if (/(crea|genera|haz|hazme|quiero|prepara|monta).*(v[ií]deo|reel|intro|short|clip|story|historia)|bloques|hyperframes/.test(s)) { producer = { tool: 'hyperframes', op: 'generate', args: { prompt: text, aspect: /16:9|horizontal|youtube/.test(s) ? '16:9' : /1:1|cuadrad/.test(s) ? '1:1' : '9:16' } }; actions.push(producer); }
  else if (/exporta|guarda|descarga|renderiza/.test(s) && /hyperframes|composici/.test(s)) actions.push({ tool: 'hyperframes', op: 'export', args: {} });
  if (producer?.tool === 'montage') actions.push(producer);
  const sty = STY.find(([r]) => r.test(s));
  if (sty && /estilo|anima|convierte|pasa|transforma|aplica|pixel|acuarela|anime|boceto|c[oó]mic|ne[oó]n|papel/.test(s)) {
    const m = s.match(/(\d{1,3})\s*%/);
    if (producer && producer.tool !== 'montage') actions.push({ tool: producer.tool, op: producer.tool === 'hyperframes' ? 'export' : 'record', args: {} });
    if (producer?.tool === 'hyperframes' && !actions.find((a) => a.op === 'export')) { /* ya añadido */ }
    actions.push({ tool: 'animate', op: 'apply', args: { style: sty[1], ...(m ? { intensity: +m[1] } : {}) } });
    if (/renderiza|guarda|exporta|vídeo|video/.test(s)) actions.push({ tool: 'animate', op: 'render', args: {} });
  }
  const ffs = FF.filter(([r]) => r.test(s));
  if (ffs.length) {
    if (producer && !actions.some((a) => ['export', 'record', 'autopilot', 'render'].includes(a.op))) actions.push({ tool: producer.tool, op: producer.tool === 'hyperframes' ? 'export' : producer.tool === 'studio3d' ? 'record' : 'autopilot', args: producer.tool === 'montage' ? producer.args : {} });
    ffs.forEach(([, id, params]) => actions.push({ tool: 'ffmpeg', op: 'run', args: { tool: id, params } }));
  }
  const nav = s.match(/(ve|ir|abre|llévame|ll[eé]vame).*(hyperframes|animate|ffmpeg|3d|montage)/);
  if (!actions.length && nav) actions.push({ tool: 'nav', op: 'goto', args: { tab: nav[2] === '3d' ? 'studio3d' : nav[2] } });
  // dedupe consecutive identical
  const out = actions.filter((a, i) => !(i && JSON.stringify(a) === JSON.stringify(actions[i - 1])));
  return out.length
    ? { reply: `Entendido. Voy a encadenar ${out.length} paso${out.length > 1 ? 's' : ''}:`, actions: out }
    : { reply: 'Puedo orquestar las 5 herramientas. Prueba con: “crea un reel sobre mi cafetería”, “escena 3D con tres esferas de cristal”, “hazme un anuncio completo con voz de mi app”, “quítale los silencios y ponle subtítulos” o “aplica estilo anime”.', actions: [] };
}

export async function planIntent(text: string): Promise<Plan> {
  if (!hasLLM()) return planLocalIntent(text);
  try {
    const r = await llmJSON(`Eres el orquestador de AI Video Studio (app móvil). Traduce la petición del usuario a una lista ordenada de acciones. ${agentCatalog}
Reglas: si una acción necesita un vídeo creado antes (ffmpeg.run), añade antes su exportación (hyperframes.export / studio3d.record / animate.render). Responde SOLO JSON: {"reply":"frase breve en el idioma del usuario","actions":[{"tool":"hyperframes","op":"generate","args":{...}}]}`, text);
    const acts: Action[] = (r.actions ?? []).map((a: any) => {
      const [tool, op] = String(a.tool ?? '').includes('.') ? String(a.tool).split('.') : [a.tool, a.op];
      return { tool, op: op ?? a.op, args: a.args ?? {} };
    }).filter((a: Action) => a.tool && a.op);
    return { reply: String(r.reply ?? 'Hecho.'), actions: acts };
  } catch { return planLocalIntent(text); }
}
