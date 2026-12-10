// Estructurador local multitema (sin IA): detecta la categoría del tema y propone un storyboard neutro y editable.
import type { MScene } from './project';
import type { ArtId } from './motion';
import { pickArt } from './motion';
import { TRIVIA } from './trivia';
import { fruitPlan, businessPlan, detectFocus, fictionPlan, lorePlan, reflectionPlan, type IPlan } from './intents';
import type { Focus } from './project';
import { styleFor, type Pose, type Prop } from './characters';

/** Pose y objeto por defecto por tema, para los patrones genéricos. */
const POSES: Pose[] = ['explaining', 'surprised', 'intrigued', 'investigating', 'dialogue'];
const PROP_BY_ART: Record<string, Prop> = { flask: 'beaker', atom: 'atom', neural: 'brain', nodes: 'gears', code: 'gears', book: 'book', film: 'film', orbit: 'moon', moonfade: 'moon', dream: 'moon', bars: 'chart', line: 'chart', coffee: 'coffee', espresso: 'coffee', latte: 'coffee', cafe: 'coffee', bulb: 'question', scale: 'question', star: 'trophy', coin: 'chart', dumbbell: 'trophy' };

export interface Analysis { category: string; label: string; tone: string; scenes: MScene[]; engine: string }
type Sc = [ArtId, string, string, string]; // arte, narración, titular, sub
interface Cat { id: string; label: string; tone: string; re: RegExp; mk: (t: string, s: string) => Sc[] }
const uid = () => Math.random().toString(36).slice(2);

const CATS: Cat[] = [
  { id: 'astronomia', label: 'Astronomía', tone: 'asombro y escala', re: /luna|planeta|estrella|galaxia|universo|espacio|cosmos|astronom|agujero negro|sistema solar|sol\b/i, mk: (t, s) => [['orbit', `Mira hacia arriba un momento: ${t} es mucho más grande y extraño de lo que parece.`, s, 'Astronomía'], ['timeline', 'Para entenderlo hay que cambiar de escala: aquí las distancias se miden en años luz.', 'Cambia de escala', ''], ['atom', 'Todo lo que vemos allí está hecho de los mismos átomos que forman tu cuerpo.', 'La misma materia', ''], ['bulb', 'Cada nueva observación obliga a los astrónomos a corregir lo que creían saber.', 'Preguntas abiertas', ''], ['star', `Piensa en ${t} la próxima vez que mires al cielo: aún queda mucho por descubrir.`, 'Aún queda mucho', '']] },
  { id: 'ciencia', label: 'Ciencia', tone: 'curioso y claro', re: /ciencia|cient[ií]f|biolog|f[ií]sica|qu[ií]mic|cerebro|sue[nñ]|cuerpo|animal|naturaleza|evoluci|c[eé]lula|gen[eé]tic|volc|clima|curios/i, mk: (t, s) => [['flask', `Hay algo fascinante en ${t} que casi nadie se detiene a pensar.`, s, 'Ciencia'], ['line', 'Todo empieza con una observación sencilla y con datos que se pueden medir.', 'Una observación', ''], ['bars', 'Los investigadores comparan resultados y repiten los experimentos para asegurarse.', 'Datos y experimentos', ''], ['bulb', 'Así se descubre que lo que parecía un misterio sigue reglas que podemos entender.', 'Una nueva mirada', ''], ['atom', `La ciencia nunca termina: ${t} todavía guarda preguntas por resolver.`, 'Aún hay preguntas', '']] },
  { id: 'tecnologia', label: 'Tecnología', tone: 'didáctico y futurista', re: /tecnolog|\bia\b|inteligencia artificial|programa|c[oó]digo|software|internet|robot|datos|ordenador|blockchain|neuronal|algoritm|\bapp\b/i, mk: (t, s) => [['neural', `${t} parece complicado, pero se entiende con una idea muy simple.`, s, 'Tecnología'], ['code', 'Primero, el sistema recibe información de entrada y la convierte en datos que puede procesar.', 'Entrada de datos', ''], ['nodes', 'Después, varias capas conectadas transforman esos datos y detectan patrones.', 'Capas conectadas', ''], ['bars', 'Con cada prueba compara su resultado con el esperado y se corrige poco a poco.', 'Aprende corrigiendo', ''], ['rocket', `Así, ${t} pasa de ser una caja negra a una herramienta que puedes entender.`, 'Ya lo entiendes', '']] },
  { id: 'historia', label: 'Historia y cultura', tone: 'narrativo y sereno', re: /historia|siglo|imperio|guerra|antigu|roma|egipto|medieval|revoluci[oó]n|origen|leyenda|cultura/i, mk: (t, s) => [['timeline', `Para entender ${t} hay que viajar atrás en el tiempo.`, s, 'Historia'], ['book', 'Los primeros registros nos cuentan cómo empezó todo y quiénes fueron sus protagonistas.', 'Los orígenes', ''], ['timeline', 'Con los siglos fueron llegando cambios, encuentros y decisiones que lo transformaron.', 'Un largo camino', ''], ['callout', 'Cada época dejó su huella, y todavía hoy podemos reconocerla.', 'La huella que queda', ''], ['star', `Conocer la historia de ${t} nos ayuda a mirar el presente con otros ojos.`, 'Mirar con otros ojos', '']] },
  { id: 'psicologia', label: 'Psicología', tone: 'reflexivo y cercano', re: /psicolog|sesgo|mente|emoci|ansiedad|decisi|cognitiv|mental|motivaci|personalidad|pensamiento/i, mk: (t, s) => [['scale', `Creemos que decidimos con lógica, pero ${t} demuestra otra cosa.`, s, 'Psicología'], ['cards', 'Nuestro cerebro usa atajos mentales para ahorrar energía en situaciones cotidianas.', 'Atajos mentales', ''], ['callout', 'Esos atajos suelen funcionar, pero a veces nos llevan a errores previsibles.', 'Errores previsibles', ''], ['bulb', 'La buena noticia: cuando los reconoces, puedes frenar un segundo y pensar mejor.', 'Reconócelos', ''], ['steps', 'Empieza por observar cómo piensas hoy. Esa pausa ya cambia tus decisiones.', 'Haz una pausa', '']] },
  { id: 'habitos', label: 'Hábitos y desarrollo', tone: 'motivador y práctico', re: /h[aá]bito|rutina|productiv|disciplina|constancia|pereza|procrastin|enfoque|kaizen|mejorar|objetivo|meta/i, mk: (t, s) => [['steps', `Cambiar algo como ${t} no necesita fuerza de voluntad: necesita un buen método.`, s, 'Hábitos'], ['clock', 'Empieza con un paso tan pequeño que sea imposible decir que no: un minuto al día.', 'Un paso minúsculo', ''], ['cards', 'Une ese paso a algo que ya haces cada día, como tomar café o lavarte los dientes.', 'Únelo a tu rutina', ''], ['line', 'Con el tiempo, esas pequeñas mejoras se acumulan hasta convertirse en un gran cambio.', 'Las mejoras se suman', ''], ['star', 'No busques la perfección. Busca no romper la cadena durante la próxima semana.', 'No rompas la cadena', '']] },
  { id: 'arte', label: 'Arte y cine', tone: 'creativo e inspirador', re: /pel[ií]cula|cine|animaci|dibujo|pintur|m[uú]sica|arte|dise[nñ]o|fotograf|teatro|novela|storyboard/i, mk: (t, s) => [['film', `Detrás de ${t} hay mucho más trabajo del que se ve en pantalla.`, s, 'Arte y cine'], ['callout', 'Todo empieza con una idea y con unos bocetos que ordenan la historia.', 'La idea y el boceto', ''], ['film', 'Después se construye cada pieza poco a poco, cuidando el ritmo y los detalles.', 'Pieza a pieza', ''], ['bulb', 'En cada revisión se prueba, se corrige y se vuelve a empezar hasta que funciona.', 'Probar y corregir', ''], ['star', 'Cuando todo encaja, lo que parecía magia es en realidad artesanía paciente.', 'Artesanía paciente', '']] },
  { id: 'educacion', label: 'Educación', tone: 'claro y didáctico', re: /libro|resumen|aprender|estudi|lecci[oó]n|curso|tutorial|c[oó]mo (se|funciona|hacer)|explica/i, mk: (t, s) => [['book', `Vamos a entender ${t} en pocos minutos y sin complicaciones.`, s, 'Aprende'], ['callout', 'La primera idea clave es la base: si la entiendes, el resto encaja con facilidad.', 'La idea base', ''], ['cards', 'La segunda clave es ver cómo se aplica en un ejemplo cotidiano y concreto.', 'Un ejemplo real', ''], ['bulb', 'La tercera clave es el error más común, y cómo evitarlo desde el principio.', 'El error más común', ''], ['steps', 'Repásalo con tus propias palabras: así lo recordarás mucho más tiempo.', 'Repásalo', '']] },
  { id: 'cultura', label: 'Cultura y oficio', tone: 'cálido y artesano', re: /caf[eé]|vino|artesan|gastronom|cocina|receta|cerveza|chocolate|t[eé]\b|oficio/i, mk: (t, s) => [['cafe', `Detrás de ${t} hay un oficio que merece contarse.`, s, 'Cultura y oficio'], ['espresso', 'Todo empieza con materias primas elegidas con cuidado, una a una.', 'Materia prima', ''], ['timeline', 'Cada paso del proceso tiene su tiempo, y apresurarlo cambia el resultado.', 'Cada paso tiene su tiempo', ''], ['latte', 'El último detalle lo pone quien lo prepara, con la práctica de muchos años.', 'La mano del artesano', ''], ['star', 'La próxima vez que lo disfrutes, recuerda todo el trabajo que hay detrás.', 'Disfrútalo despacio', '']] },
  { id: 'negocio', label: 'Negocio local', tone: 'cálido y auténtico', re: /negocio|tienda|local|panader|restaurante|lanzamiento|inaugura|emprend|marca|abrimos|servicio|barrio/i, mk: (t, s) => [['cafe', `Esto es ${t}: un proyecto hecho con cariño en nuestro barrio.`, s, 'Conócenos'], ['bread', 'Trabajamos con ingredientes de proximidad y recetas que cuidamos a diario.', 'Hecho con cuidado', ''], ['timeline', 'Nacimos de una idea sencilla y hemos ido creciendo paso a paso, junto a vecinos y clientes.', 'Nuestra historia', ''], ['social', 'Si quieres conocernos, pásate cuando quieras: nos encantará charlar contigo.', 'Pásate a vernos', ''], ['star', 'Gracias por apoyar el comercio local. Te esperamos con las puertas abiertas.', 'Gracias por estar', '']] },
  { id: 'finanzas', label: 'Finanzas', tone: 'sereno y confiable', re: /dinero|ahorr|inversi|finanz|econom|presupuesto|deuda|banco|inter[eé]s/i, mk: (t, s) => [['coin', `Hablemos de ${t} sin tecnicismos.`, s, 'Finanzas'], ['bars', 'Primero, mira con claridad cuánto entra y cuánto sale cada mes.', 'Entradas y salidas', ''], ['scale', 'Después, decide con calma qué es necesario y qué puede esperar.', 'Necesario o deseable', ''], ['line', 'Con constancia, incluso las cantidades pequeñas crecen con el tiempo.', 'El tiempo trabaja a tu favor', ''], ['steps', 'Empieza con un paso hoy mismo. La regularidad importa más que la cantidad.', 'Empieza hoy', '']] },
  { id: 'general', label: 'Tema general', tone: 'claro y natural', re: /./, mk: (t, s) => [['bulb', `Hoy vamos a hablar de ${t}, y de por qué merece tu atención.`, s, 'Vamos a ello'], ['callout', 'Lo primero que conviene saber es la idea principal, explicada sin rodeos.', 'La idea principal', ''], ['cards', 'Después, tres detalles que ayudan a entenderlo mejor y a recordarlo.', 'Tres detalles clave', ''], ['timeline', 'Y por último, cómo ha ido cambiando con el tiempo y hacia dónde puede ir.', 'Cómo ha cambiado', ''], ['star', 'Si te ha servido, guárdalo y compártelo con alguien a quien le pueda interesar.', 'Para recordar', '']] },
];
export const CATEGORIES = [...TRIVIA.map((c) => ({ id: c.id, label: c.label })), ...CATS.map((c) => ({ id: c.id, label: c.label }))];

/** Extrae el tema real de la petición ("hazme un vídeo sobre X" → "X"). */
export function topicFrom(idea: string): string {
  let t = idea.trim().replace(/\s+/g, ' ').replace(/[.!?¡¿]+$/g, '');
  t = t.replace(/^(por favor,?\s*)?(haz(me)?|crea(me)?|genera(me)?|prepara(me)?|quiero|necesito|me gustar[ií]a|explica(me)?|cu[eé]ntame|dime)\b[^,.]{0,40}?\b(sobre|acerca de|de|que explique|que hable de)\s+/i, '');
  t = t.replace(/^(un|una|el|la)\s+(v[ií]deo|reel|clip)\s+(sobre|de|acerca de)\s+/i, '');
  return t.charAt(0).toLowerCase() + t.slice(1) || 'tu tema';
}
const shortTitle = (t: string) => { const w = t.split(/\s+/).slice(0, 5).join(' '); return w.charAt(0).toUpperCase() + w.slice(1); };

function fromPlan(pl: IPlan): Analysis {
  const scenes: MScene[] = pl.scenes.map(([art, pose, prop, text, title, sub]) => ({ id: uid(), cat: 'text', art, pose, prop, cstyle: pl.style, text, title, sub, kw: pickArt(text + title, 0, art) }));
  scenes[0].cat = 'intro';
  return { category: pl.focus, label: pl.label, tone: pl.tone, scenes, engine: 'Motor offline por intención' };
}
/** Motor offline guiado por la INTENCIÓN: con enfoque «auto» detecta si el usuario pide negocio, lore, ficción, explicación, curiosidades o reflexión. */
export function analyzeLocal(idea: string, forced?: string, focus: Focus = 'auto'): Analysis {
  if (!forced) {
    const f = focus === 'auto' ? detectFocus(idea) : focus;
    const t = topicFrom(idea).replace(/^(idea de negocio|historia( de terror)?|relato|cuento|reflexi[oó]n|curiosidades)\s*[:\-–]\s*/i, '').replace(/[\s,.]+(historia|cuento|relato) de (terror|miedo)$/i, '').replace(/^./, (c) => c.toLowerCase());
    if (f === 'negocio') return fromPlan(businessPlan(t));
    if (f === 'historia') return fromPlan(lorePlan(idea));
    if (f === 'ficcion') return fromPlan(fictionPlan(t));
    if (f === 'frutinovela') return fromPlan(fruitPlan(t));
    if (f === 'reflexion') return fromPlan(reflectionPlan(t));
    if (f === 'curiosidades') return analyzeCurated(idea);
    if (f === 'explicativo') return analyzeCats(idea);
  }
  return analyzeCurated(idea, forced);
}
function analyzeCurated(idea: string, forced?: string): Analysis {
  const tp = forced ? TRIVIA.find((p) => p.id === forced) : TRIVIA.find((p) => p.re.test(idea));
  if (tp) {
    const scenes: MScene[] = tp.scenes.map(([art, pose, prop, text, title, sub]) => ({ id: uid(), cat: 'text', art, pose, prop, cstyle: tp.style, text, title, sub, kw: pickArt(text + title, 0, art) }));
    scenes[0].cat = 'intro';
    return { category: tp.id, label: tp.label, tone: tp.tone, scenes, engine: 'Curiosidades offline' };
  }
  return analyzeCats(idea, forced, true);
}
function analyzeCats(idea: string, forced?: string, _skipTrivia = false): Analysis {
  const c = (forced && CATS.find((x) => x.id === forced)) || CATS.find((x) => x.re.test(idea)) || CATS[CATS.length - 1];
  const t = topicFrom(idea), s = shortTitle(t);
  const scenes: MScene[] = c.mk(t, s).map(([art, text, title, sub]) => ({ id: uid(), cat: 'text', art, text, title, sub, kw: pickArt(text + title, 0, art) }));
  scenes.forEach((x, i) => { x.pose = i === scenes.length - 1 ? 'dialogue' : POSES[i % POSES.length]; x.cstyle = styleFor(idea + ' ' + c.id); x.prop = PROP_BY_ART[x.art ?? ''] ?? 'none'; });
  scenes.forEach((x) => { x.text = x.text.charAt(0).toUpperCase() + x.text.slice(1); });
  scenes[0].cat = 'intro';
  return { category: c.id, label: c.label, tone: c.tone, scenes, engine: 'Estructurador local' };
}
