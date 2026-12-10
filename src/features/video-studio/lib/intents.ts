// Motor offline basado en la INTENCIÓN del usuario (no solo en el tema): negocio, historia/lore, ficción, explicativo, curiosidades o reflexión.
import type { ArtId } from './motion';
import type { CharStyle, Pose, Prop } from './characters';
import type { Focus } from './project';

export type IScene = [ArtId, Pose, Prop, string, string, string]; // arte, pose, objeto, locución, titular, sub
export interface IPlan { focus: Focus; label: string; tone: string; style: CharStyle; pal: number; scenes: IScene[] }

export const FOCUS_LABEL: Record<Focus, string> = { auto: '✨ Auto (Libre)', negocio: '🚀 Idea / Negocio', historia: '📖 Historia / Lore', ficcion: '👻 Ficción / Terror', explicativo: '🧠 Explicativo', curiosidades: '💡 Curiosidades', reflexion: '💬 Reflexión / Opinión', frutinovela: '🍓 Frutinovela' };
export const FOCUS_HINT: Record<Focus, string> = { auto: 'Se adapta libremente a lo que escribas', negocio: 'Conceptos de negocio, marca, lanzamientos', historia: 'Tramas dentro de un universo, biografías, cronología', ficcion: 'Historias inventadas, suspense, terror, ciencia ficción', explicativo: 'Desgloses claros, tutoriales, psicología, ciencia', curiosidades: 'Datos sorprendentes y trivia', reflexion: 'Opiniones, hábitos, estilo de vida', frutinovela: 'Telenovela dramática con frutas como protagonistas' };
/** Paleta (índice en PALETTES) por ánimo del enfoque. */
export const FOCUS_PAL: Record<Focus, number> = { auto: -1, negocio: 10, historia: 11, ficcion: 11, explicativo: 12, curiosidades: 12, reflexion: 13, frutinovela: 4 };

const RX = {
  negocio: /negocio|emprend|startup|lanz(ar|amiento)|abrir (un|una|mi|nuestra)|abrimos|inaugur|cafeter[ií]a|panader|restaurante|tienda|marca\b|servicio|producto|propuesta|pitch|franquicia|mi empresa|proyecto/i,
  historia: /lore|trama|llegó|lleg[oó]|la noche que|biograf[ií]a|cronolog|origen de|historia de (un|una|[a-záéíóú]+ )|qu[eé] pas[oó] (con|en)|en el universo/i,
  ficcion: /terror|miedo|cuento|relato|ficci[oó]n|inventa|suspense|[uú]ltimo tren|madrugada|fantasma|monstruo|apocal|ciencia ficci|distop|\bgore\b|maldici[oó]n/i,
  curiosidades: /curiosidad|sab[ií]as|datos? (curioso|sorprend)|trivia|\bmitos?\b|incre[ií]ble pero/i,
  reflexion: /reflexi|opini[oó]n|pienso que|creo que|mi experiencia|lo que aprend|vida\b|h[aá]bitos?|enfoque|motivaci|ansiedad|m[oó]vil|disciplina|constancia/i,
  frutinovela: /frutinovela|telenovela de (las )?frutas|novela de frutas|(fresa|pl[aá]tano|banana|pi[nñ]a|naranja|aguacate|lim[oó]n|sand[ií]a|manzana|uva)s?\b.{0,50}(traici[oó]n|romance|amor prohibido|celos|infidelidad|herencia|boda|secreto)|(traici[oó]n|romance|celos|amor prohibido).{0,50}(fruta|fresa|pl[aá]tano|pi[nñ]a|naranja|aguacate)/i,
  explicativo: /c[oó]mo funciona|explica|por qu[eé]\b|qu[eé] es\b|tutorial|paso a paso|diferencia entre|gu[ií]a|aprende/i,
};
/** Detecta qué quiere realmente el usuario. Orden pensado: ficción/lore antes que curiosidades; negocio antes que reflexión. */
export function detectFocus(idea: string): Focus {
  if (RX.frutinovela.test(idea)) return 'frutinovela';
  if (RX.curiosidades.test(idea)) return 'curiosidades';
  if (RX.ficcion.test(idea)) return 'ficcion';
  if (RX.historia.test(idea)) return 'historia';
  if (RX.negocio.test(idea)) return 'negocio';
  if (RX.explicativo.test(idea)) return 'explicativo';
  if (RX.reflexion.test(idea)) return 'reflexion';
  return 'auto';
}

const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const short = (t: string) => cap(t.split(/\s+/).slice(0, 4).join(' '));
const isCoffee = (t: string) => /caf[eé]|barista|espresso|latte/i.test(t);

/** Idea de negocio / proyecto: historia auténtica con valor claro, sin gancho de venta ni "¿Y si…?". */
export function businessPlan(t: string): IPlan {
  const c = isCoffee(t);
  return { focus: 'negocio', label: 'Idea de negocio', tone: 'cálido y auténtico', style: 'casual', pal: 10, scenes: [
    ['storefront', 'explaining', c ? 'coffee' : 'none', `Todo empieza con una idea sencilla: ${t}. Algo pequeño, hecho con cuidado y pensado para la gente que lo va a vivir cada día.`, 'Una idea con raíces', 'Idea de negocio'],
    ['bulb', 'intrigued', 'question', 'Mucha gente busca algo auténtico cerca de casa... y casi nunca lo encuentra. Ahí aparece la oportunidad, justo donde nadie estaba mirando.', 'La oportunidad', 'Un hueco real'],
    [c ? 'espresso' : 'cards', 'investigating', c ? 'coffee' : 'chart', c ? 'La propuesta es clara: grano de origen, tostado fresco, una preparación cuidada y un espacio donde apetece quedarse un rato más.' : 'La propuesta es clara: un producto cuidado, un trato cercano y una experiencia que se nota desde el primer minuto.', 'Lo que ofrecemos', 'Valor claro'],
    ['roadmap', 'explaining', 'chart', 'El plan es avanzar paso a paso: empezar pequeño, escuchar a los primeros clientes, mejorar cada semana y crecer con calma.', 'El plan', 'Paso a paso'],
    ['storefront', 'dialogue', 'none', 'Al final, un negocio es una historia compartida. ¿Qué te gustaría encontrar en un sitio así? Esa respuesta nos ayuda a construirlo contigo.', 'Constrúyelo con nosotros', short(t)],
  ] };
}

/** Lore / trama dentro de un universo: Resident Evil (Leon en Raccoon City) con detalle propio; el resto, cronología genérica. */
export function lorePlan(t: string): IPlan {
  if (/leon|raccoon|resident\s*evil\s*2|re\s*2|comisar[ií]a|rpd/i.test(t)) return { focus: 'historia', label: 'Historia · Resident Evil', tone: 'tenso y cinematográfico', style: 'tactical', pal: 11, scenes: [
    ['badge', 'explaining', 'flashlight', 'Septiembre de mil novecientos noventa y ocho... Leon Scott Kennedy conduce hacia Raccoon City. Es su primer día como policía, y todavía no sabe lo que le espera.', 'El primer día de Leon', 'Raccoon City · 1998'],
    ['door', 'surprised', 'biohazard', 'Pero la ciudad está en silencio. Hay coches abandonados, luces rotas... y algo se mueve entre las sombras. El virus se ha extendido por las calles.', 'Una ciudad infectada', 'El virus llega'],
    ['nodes', 'action', 'flashlight', 'En una gasolinera conoce a Claire Redfield, que busca a su hermano. Los dos tienen que huir de los infectados... y el destino los separa muy pronto.', 'Dos caminos', 'Leon y Claire'],
    ['files', 'investigating', 'magnifier', 'Leon llega a la comisaría de Raccoon, el edificio donde debía empezar su trabajo. Dentro, expedientes, puertas cerradas y secretos que Umbrella quería esconder.', 'La comisaría', 'Secretos de Umbrella'],
    ['badge', 'dialogue', 'flashlight', 'Esa noche, Leon dejó de ser un novato. Aprendió a sobrevivir, a confiar en desconocidos... y a no mirar atrás. Así empezó su leyenda.', 'Nace un superviviente', 'Leon S. Kennedy'],
  ] };
  return { focus: 'historia', label: 'Historia / cronología', tone: 'narrativo y sereno', style: 'trench', pal: 11, scenes: [
    ['timeline', 'explaining', 'book', `Para entender ${t} hay que empezar por el principio... cuando todavía nadie imaginaba lo que iba a pasar.`, 'El punto de partida', short(t)],
    ['callout', 'intrigued', 'question', 'Entonces ocurrió algo que lo cambió todo: un hecho pequeño, casi discreto, que puso las piezas en movimiento.', 'El detonante', 'Todo cambia'],
    ['files', 'surprised', 'magnifier', 'Después llegó el giro. Lo que parecía claro dejó de serlo, y los protagonistas tuvieron que decidir en pocas horas.', 'El giro', 'Nada es lo que parece'],
    ['door', 'action', 'none', 'Desde ese momento ya no había marcha atrás. Cada decisión tenía un precio, y todos lo sabían.', 'Sin vuelta atrás', 'El punto crítico'],
    ['book', 'dialogue', 'book', `Y así, poco a poco, ${t} quedó en la memoria de quienes lo vivieron... y de quienes lo cuentan hoy.`, 'Lo que quedó', 'Un legado'],
  ] };
}

/** Ficción original / terror / ciencia ficción: cinco golpes de guion con atmósfera. */
export function fictionPlan(t: string): IPlan {
  return { focus: 'ficcion', label: 'Ficción / Terror', tone: 'suspense y misterio', style: 'trench', pal: 11, scenes: [
    ['door', 'intrigued', 'flashlight', `Era de noche, y todo giraba en torno a esto: ${t}. Nada parecía fuera de lo normal... todavía.`, 'Una noche cualquiera', 'Suspense'],
    ['clock', 'investigating', 'flashlight', 'Entonces notó un detalle que no encajaba: un sonido lejano, una luz que parpadeaba... y la sensación de no estar solo.', 'Algo no encaja', 'El primer detalle'],
    ['files', 'surprised', 'question', 'Cuanto más buscaba una explicación, más preguntas aparecían. Cada respuesta abría una puerta peor que la anterior.', 'Las preguntas', 'La tensión sube'],
    ['badge', 'action', 'flashlight', 'Y de pronto lo entendió. Lo que había visto no era un error: era una advertencia... y ya era demasiado tarde para ignorarla.', 'La verdad', 'El giro'],
    ['door', 'dialogue', 'flashlight', 'Se hizo el silencio. Al otro lado, alguien esperaba... Y lo peor es que sabía su nombre.', 'Final abierto', 'Continuará...'],
  ] };
}

/** Frutinovela: melodrama de telenovela con frutas (respaldo offline). Los personajes y emociones los asigna story.ts. */
export function fruitPlan(t: string): IPlan {
  return { focus: 'frutinovela', label: 'Frutinovela', tone: 'melodrama de telenovela', style: 'casual', pal: 4, scenes: [
    ['callout', 'surprised', 'none', `En el huerto más elegante del valle, ${t}... y nada volvería a ser igual.`, 'Frutinovela', 'Capítulo 1'],
    ['callout', 'intrigued', 'none', 'Fresia amaba en secreto a Don Plátano, pero un anillo escondido guardaba un secreto que podía destruirlo todo.', 'Un amor prohibido', 'Pasión en el huerto'],
    ['callout', 'surprised', 'none', 'Y entonces la vio: Naranjita, abrazada a Don Plátano. ¡Las lágrimas de Fresia cayeron como jugo de cosecha!', 'La traición', '¡No es lo que parece!'],
    ['callout', 'action', 'none', 'El Conde Piña lo reveló todo, entre risas malvadas: Naranjita era la heredera secreta de toda la plantación.', 'El gran secreto', 'Giro dramático'],
    ['callout', 'dialogue', 'none', 'Entre truenos, suspiros y una rosa marchita, Fresia decidió perdonar... o vengarse. Eso solo el corazón lo sabe.', 'El desenlace', 'Frutinovela'],
  ] };
}

/** Reflexión / opinión / estilo de vida: tono personal y cercano. */
export function reflectionPlan(t: string): IPlan {
  return { focus: 'reflexion', label: 'Reflexión / Opinión', tone: 'cercano y honesto', style: 'casual', pal: 13, scenes: [
    ['callout', 'explaining', 'none', `Llevo tiempo dándole vueltas a esto: ${t}. Y creo que casi todos lo vemos desde el ángulo equivocado.`, 'Algo en lo que pienso', short(t)],
    ['scale', 'intrigued', 'question', 'Solemos pensar que la respuesta está en hacer más cosas, más rápido... pero casi nunca es así.', 'Lo que damos por hecho', 'La creencia común'],
    ['bulb', 'surprised', 'none', 'Lo que a mí me cambió fue algo pequeño: parar un momento, mirar con calma y preguntarme qué importa de verdad.', 'Lo que aprendí', 'Un cambio pequeño'],
    ['steps', 'investigating', 'none', 'Un ejemplo cotidiano: un día cualquiera, con menos ruido, se vuelve más claro. Y las decisiones salen solas.', 'En el día a día', 'Un ejemplo real'],
    ['star', 'dialogue', 'none', '¿Y tú, qué opinas? A lo mejor la respuesta no es nueva... solo estaba esperando que alguien la dijera en voz alta.', 'Piénsalo un momento', 'Tu turno'],
  ] };
}
