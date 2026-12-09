import { normChar, type CharacterDesign } from './characters';
import { isMood, type Mood } from '../audio/thematicMusicEngine';
import type { Focus, MScene } from './project';

/** Mood por heurística (orquestador offline y respaldo si la IA no lo devuelve). */
export function moodFor(text: string, focus: Focus | string, cat = ''): Mood {
  const t = `${text} ${cat}`.toLowerCase();
  if (focus === 'frutinovela' || /frutinovela|telenovela/.test(t)) return 'telenovela_drama';
  if (focus === 'ficcion' || /terror|miedo|zombi|zombie|fantasma|monstruo|oscur|sombr|susurr|raccoon|resident evil|horror|maldit/.test(t)) return 'horror_suspense';
  if (focus === 'historia' || /misterio|lore|leyenda|historia de|enigma|secreto|conspiraci/.test(t)) return 'mystery_lore';
  if (/batalla|guerra|acci[oó]n|h[eé]roe|épic|epic|combate|carrera/.test(t)) return 'epic_action';
  if (focus === 'reflexion' || /inspir|motiva|h[aá]bito|sueño|vida|amor|superaci/.test(t)) return 'warm_inspiring';
  if (focus === 'explicativo' || /c[oó]mo funciona|tecnolog|ia\b|inteligencia artificial|ciencia|program|software|f[ií]sica/.test(t)) return 'tech_explainer';
  if (focus === 'negocio') return 'warm_inspiring';
  return 'upbeat_trivia';
}
const DIR: Record<Mood, string[]> = {
  telenovela_drama: ['con jadeo dramático y voz apasionada', 'susurro conspirador, pausa teatral', 'voz quebrada, a punto de llorar', 'grito melodramático y rabioso', 'cierre solemne, suspiro y mirada al horizonte'],
  horror_suspense: ['susurro tenso, ritmo lento', 'voz grave con pausa antes del giro', 'aliento contenido, cada vez más inquieto', 'sube la tensión y casi se quiebra', 'cierre en voz baja y helada'],
  mystery_lore: ['tono solemne de documental', 'pausa dramática antes del dato clave', 'voz profunda, intriga creciente', 'acelera ligeramente, revelación', 'cierre enigmático, deja la duda'],
  epic_action: ['firme y decidido', 'energía creciente', 'vibrante, con urgencia', 'clímax intenso y contundente', 'victoria serena y orgullosa'],
  warm_inspiring: ['cercano y amable, sonriendo', 'cálido y confiado', 'emotivo, con pausa suave', 'esperanzador y firme', 'cierre agradecido y cálido'],
  upbeat_trivia: ['entusiasta y curioso', 'ágil, con sorpresa', 'cómplice, dato sorprendente', 'más rápido, divertido', 'cierre simpático y directo'],
  tech_explainer: ['claro y seguro', 'didáctico, ritmo medio', 'enfatiza lo importante', 'conecta con un ejemplo cotidiano', 'resumen sereno y nítido'],
};
export const defaultVocal = (m: Mood, i: number) => DIR[m][Math.min(i, 4)];

/** Reparto por defecto (offline) a partir del tema; la IA lo sustituye con su propio `characters`. */
export function defaultCharacters(text: string, mood: Mood): CharacterDesign[] {
  const t = text.toLowerCase();
  if (mood === 'telenovela_drama') return [normChar({ name: 'Fresia', species: 'strawberry', characterName: 'Fresia', emotion: 'heartbroken', accessories: ['tiara', 'rose', 'tears'] }, 0), normChar({ name: 'Don Plátano', species: 'banana', characterName: 'Don Plátano', emotion: 'smug_villain', accessories: ['mustache', 'bowtie'] }, 1), normChar({ name: 'Naranjita', species: 'orange', characterName: 'Naranjita', emotion: 'shocked_gasp', accessories: ['tiara'] }, 2)];
  if (/leon|raccoon|resident evil|polic/.test(t)) return [normChar({ name: 'Leon', role: 'primary', skinTone: 'light', hairStyle: 'parted_bangs', hairColor: '#8a6a3a', outfitType: 'tactical_police_vest', outfitPrimaryColor: '#2b3a55', outfitSecondaryColor: '#c9a227', heldProp: 'linterna' }, 0), normChar({ name: 'Superviviente', role: 'secondary', hairStyle: 'ponytail', hairColor: '#5a2d1a', outfitType: 'casual', outfitPrimaryColor: '#8b2e2e', outfitSecondaryColor: '#222' }, 1)];
  if (mood === 'horror_suspense') return [normChar({ name: 'Protagonista', hairStyle: 'hooded', outfitType: 'hoodie', outfitPrimaryColor: '#3d3d4d', outfitSecondaryColor: '#8b1c1c', heldProp: 'linterna', facialHair: 'stubble' }, 0)];
  if (mood === 'tech_explainer') return [normChar({ name: 'Guía', hairStyle: 'short_spiky', outfitType: 'lab_coat', outfitPrimaryColor: '#f4f6fa', outfitSecondaryColor: '#2f6fed', glasses: true }, 0)];
  if (mood === 'epic_action') return [normChar({ name: 'Héroe', hairStyle: 'long_wavy', outfitType: 'medieval_armor', outfitPrimaryColor: '#8c97a6', outfitSecondaryColor: '#a3332b' }, 0)];
  if (mood === 'mystery_lore') return [normChar({ name: 'Investigador', hairStyle: 'parted_bangs', outfitType: 'suit', outfitPrimaryColor: '#3a3f4b', outfitSecondaryColor: '#b08d57', glasses: true, facialHair: 'stubble' }, 0)];
  return [normChar({ name: 'Narrador', hairStyle: 'ponytail', outfitType: 'casual', outfitPrimaryColor: '#e08a3c', outfitSecondaryColor: '#2c3e50' }, 0)];
}
export const rosterText = (r: CharacterDesign[]) => JSON.stringify(r);

/** Continuación offline de 5 escenas (sin IA): retoma el cliffhanger y mantiene el reparto. */
export function offlineContinuation(part: number, summary: string, state: string, roster: CharacterDesign[], mood: Mood, chosen = ''): MScene[] {
  const who = roster[0]?.name ?? 'El protagonista', id = () => Math.random().toString(36).slice(2);
  const base = state || summary || 'lo que ocurrió antes';
  const T: [string, string, string, string][] = [
    [chosen ? `Parte ${part}. La audiencia eligió: ${chosen.replace(/[.!?…]+$/, '')}. Y ${who} lo hace realidad ahora mismo.` : `Parte ${part}. ${who} retoma justo donde lo dejamos: ${base.replace(/[.!?…]+$/, '')}.`, `Parte ${part}`, 'Continuamos', 'door'],
    [`Pero nada es lo que parecía... una pista nueva cambia por completo el plan de ${who}.`, 'Una pista nueva', 'Giro', 'files'],
    [`${who} decide seguir adelante, aunque sabe que ya no hay vuelta atrás.`, 'Sin vuelta atrás', 'Decisión', 'roadmap'],
    [`Y entonces, justo cuando todo parecía resuelto, aparece algo que nadie esperaba.`, 'Algo inesperado', 'Tensión', 'badge'],
    [`¿Qué ocultaba realmente todo esto? La respuesta llegará en la parte ${part + 1}.`, `Continuará...`, `Parte ${part + 1}`, 'clock'],
  ];
  return T.map(([text, title, sub, art], i) => ({ id: id(), text, title, sub, cat: (i === 0 ? 'intro' : 'text') as MScene['cat'], art, pose: (['investigating', 'surprised', 'action', 'intrigued', 'dialogue'] as const)[i], vocalDirection: defaultVocal(mood, i), characters: roster, speechBubble: bubbleFor(text, undefined, i) }));
}
export { isMood };

/** Reacción corta propia de la escena (respaldo offline). Devuelve null si no hace falta globo. */
export function bubbleFor(text: string, pose?: string, i = 0, fruit = false): string | null {
  const t = text.toLowerCase();
  if (fruit) { const F: [RegExp, string][] = [[/traici|enga[nñ]|infiel/, '¡¿CÓMO PUDISTE ENGAÑARME?!'], [/no es lo que parece|abrazad/, '¡NO ES LO QUE PARECE!'], [/herede|padre|secreto/, '¡YO SOY TU PADRE... DE COSECHA!'], [/l[aá]grima|llor|desamor/, '¡MI CORAZÓN ESTÁ EN CONSERVA!'], [/amor|beso|pasi[oó]n/, '¡ERES MI ÚNICO AMOR!']]; const h = F.find(([r]) => r.test(t)); return h ? h[1] : ['¡NO ES LO QUE PARECE!', '¡QUÉ ESCÁNDALO!', null, '¡ESTO NO QUEDARÁ ASÍ!'][i % 4]; }
  const R: [RegExp, string][] = [[/puerta/, '¿Quién anda ahí?'], [/coche|choque|accidente/, '¡Cuidado, frente al coche!'], [/niebla|bosque/, 'No veo nada...'], [/zombi|zombie|sombra|criatura/, '¡No se acerquen!'], [/chimenea|ceniza|brasas/, 'Alguien estuvo aquí...'], [/abrigo|perchero/, '¿De quién es esto?'], [/radio|se[nñ]al|tel[eé]fono/, '¡Sin señal!'], [/comisar|polic|r\.?p\.?d/, '¡Está desierta!'], [/linterna|oscur/, 'Qué silencio...'], [/cabaña|cabana/, '¿Hay alguien?'], [/\?/, 'Mmm... ¿y ahora?']];
  const hit = R.find(([r]) => r.test(t)); if (hit) return hit[1];
  return pose === 'surprised' ? '¡No puede ser!' : i % 2 ? null : null;
}

/** Intercambio A↔B de la Frutinovela: línea del personaje A y réplica del personaje B (breves, aptas para bocadillo). */
export function fruitDialogue(text: string, i = 0): { a: string; b: string } {
  const t = text.toLowerCase(); const R: [RegExp, [string, string]][] = [
    [/traici|enga[nñ]|infiel|mentir/, ['¡¿CÓMO PUDISTE ENGAÑARME?!', '¡NO ES LO QUE PARECE!']], [/herede|testamento|herencia|secreto/, ['¡Exijo la verdad de la herencia!', 'Jamás sabrás mi secreto...']],
    [/l[aá]grima|llor|desamor|coraz[oó]n/, ['Mi corazón... hecho mermelada', 'Ay, no llores, mi vida']], [/perd[oó]n|amor|beso|rosa/, ['Perdóname, mi amor...', '¡Ya es demasiado tarde!']],
    [/celos|ella|naranja|abraz/, ['¡Te vi con ella, traidor!', '¡Son solo celos, mi cielo!']], [/boda|altar|casar/, ['¡Esta boda no se celebra!', '¡Que hable ahora o calle!']], [/venganza|jur|villan|malvad/, ['¡Me las pagarás, canalla!', 'Ja, ja, ja... pruébalo.']]];
  const hit = R.find(([r]) => r.test(t)); if (hit) return { a: hit[1][0], b: hit[1][1] };
  const D: [string, string][] = [['¡No puede ser, no puede ser!', 'Tranquila... puedo explicarlo.'], ['¿Por qué me haces esto?', '¡Porque el destino lo quiso así!'], ['¡Mírame a los ojos y dilo!', '...No, no puedo mirarte.'], ['¡Todo se acabó entre nosotros!', '¡Espera! ¡No te vayas!']];
  return { a: D[i % 4][0], b: D[i % 4][1] };
}
export function normDialogue(x: any): { a: string; b: string } | undefined {
  const a = String(x?.a ?? x?.A ?? x?.characterA ?? '').replace(/\s+/g, ' ').trim().slice(0, 44), b = String(x?.b ?? x?.B ?? x?.characterB ?? '').replace(/\s+/g, ' ').trim().slice(0, 44); return a || b ? { a, b } : undefined;
}
