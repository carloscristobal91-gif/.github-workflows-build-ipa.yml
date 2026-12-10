// Generador offline de curiosidades reales: paquetes de 5 escenas con datos verificables, pose y objeto por escena.
import type { ArtId } from './motion';
import type { CharStyle, Pose, Prop } from './characters';

export type TriviaScene = [ArtId, Pose, Prop, string, string, string]; // arte, pose, objeto, locución, titular, sub
export interface TriviaPack { id: string; label: string; tone: string; re: RegExp; style: CharStyle; scenes: TriviaScene[] }

export const TRIVIA: TriviaPack[] = [
  { id: 'resident-evil', style: 'tactical', label: 'Videojuegos · Resident Evil', tone: 'terror y misterio', re: /resident\s*evil|biohazard|raccoon city|umbrella corp|\bnemesis\b|leon kennedy|jill valentine/i, scenes: [
    ['callout', 'surprised', 'biohazard', 'Resident Evil casi no se llamó así: en Japón es Biohazard, y Capcom cambió el nombre en Occidente para poder registrarlo.', '¡Se llamaba Biohazard!', 'Capcom · 1996'],
    ['film', 'explaining', 'flashlight', 'Lo dirigió Shinji Mikami... y se inspiró en Sweet Home, un juego de terror de Capcom de mil novecientos ochenta y nueve, basado en una película japonesa.', 'El origen: Sweet Home', 'Shinji Mikami'],
    ['clock', 'intrigued', 'question', 'Esas puertas que se abren despacio no eran un recurso de suspense: disimulaban los tiempos de carga de la PlayStation.', 'Puertas con truco', 'Tiempos de carga'],
    ['callout', 'action', 'umbrella', 'Una versión temprana de Resident Evil cuatro se descartó por ser demasiado sobrenatural... y de ella nació Devil May Cry.', 'De RE4 a Devil May Cry', 'Idea descartada'],
    ['star', 'dialogue', 'controller', 'Hoy la saga supera los ciento cincuenta millones de copias vendidas... ¿Nada mal, verdad? Y todo para un juego que se creó para dar miedo.', '+150 millones', 'Leyenda del terror'],
  ] },
  { id: 'videojuegos', style: 'hoodie', label: 'Videojuegos · Curiosidades', tone: 'retro y divertido', re: /videojuego|gaming|gamer|consola|nintendo|playstation|\bsega\b|\bmario\b|pac-?man|tetris|zelda|arcade|juegos? retro/i, scenes: [
    ['star', 'surprised', 'controller', 'Mario no se llamó siempre Mario: en su debut era Jumpman, y su nombre viene del casero del almacén de Nintendo en Estados Unidos.', 'Mario era Jumpman', 'Mario Segale'],
    ['nodes', 'explaining', 'question', 'Pac-Man viene de “paku-paku”, el sonido de abrir y cerrar la boca. Y cada fantasma persigue con una táctica distinta.', 'Fantasmas con carácter', 'Pac-Man · 1980'],
    ['cards', 'intrigued', 'brain', 'Tetris lo creó, en mil novecientos ochenta y cuatro, el ingeniero soviético Alexey Pajitnov, que probaba ordenadores en Moscú.', 'Tetris nació en Moscú', 'Alexey Pajitnov'],
    ['code', 'investigating', 'controller', 'El código Konami, arriba, arriba, abajo, abajo, izquierda, derecha, izquierda, derecha, B, A, nació para probar el juego Gradius.', 'El código más famoso', 'Konami'],
    ['star', 'dialogue', 'trophy', 'Los videojuegos mueven más dinero que el cine y la música juntos. Lo que empezó con píxeles es hoy una industria gigante.', 'De píxeles a imperio', 'Industria global'],
  ] },
  { id: 'cine', style: 'trench', label: 'Cine · Curiosidades', tone: 'cinéfilo y curioso', re: /pel[ií]cula|cine\b|hitchcock|spielberg|star wars|pixar|hollywood|director de cine|rodaje|tibur[oó]n|psicosis/i, scenes: [
    ['film', 'surprised', 'film', 'La escena de la ducha de Psicosis se rodó con unas setenta y ocho posiciones de cámara, y la sangre era sirope de chocolate.', 'La ducha de Psicosis', 'Hitchcock · 1960'],
    ['film', 'explaining', 'question', 'En Tiburón, el tiburón mecánico, apodado Bruce, fallaba tanto que Spielberg lo mostró poco, y eso lo hizo más aterrador.', 'El fallo que dio miedo', 'Spielberg · 1975'],
    ['star', 'intrigued', 'brain', 'El zumbido del sable láser de Star Wars sale de un proyector de cine antiguo mezclado con interferencias de un televisor.', 'El sonido del sable', 'Ben Burtt'],
    ['code', 'investigating', 'gears', 'Toy Story, de mil novecientos noventa y cinco, fue el primer largometraje animado totalmente por ordenador. Cambió el cine de animación para siempre.', 'Toy Story hizo historia', 'Pixar · 1995'],
    ['film', 'dialogue', 'trophy', 'Detrás de cada película hay cientos de decisiones y trucos. La próxima vez que veas una, fíjate en lo que no se ve.', 'Magia de rodaje', 'Cine'],
  ] },
  { id: 'ciencia', style: 'labcoat', label: 'Ciencia · Curiosidades', tone: 'asombro y curiosidad', re: /curiosidad|ciencia|cient[ií]fic|animal|naturaleza|biolog|pulpo|cuerpo humano|qu[ií]mica|f[ií]sica/i, scenes: [
    ['flask', 'surprised', 'beaker', 'Un pulpo tiene tres corazones y su sangre es azul, porque transporta oxígeno con cobre en lugar de hierro.', 'Tres corazones', 'El pulpo'],
    ['coffee', 'explaining', 'question', 'La miel casi no caduca: se han encontrado tarros de miles de años en tumbas egipcias, todavía comestibles.', 'La miel eterna', 'Casi no caduca'],
    ['flask', 'investigating', 'atom', 'Un rayo calienta el aire a unos treinta mil grados, unas cinco veces la temperatura de la superficie del Sol.', 'Más caliente que el Sol', 'El rayo'],
    ['atom', 'intrigued', 'atom', 'Los plátanos son ligeramente radiactivos por el potasio cuarenta que contienen, pero es totalmente inofensivo.', 'El plátano radiactivo', 'Potasio-40'],
    ['bulb', 'dialogue', 'brain', 'La ciencia cotidiana está llena de sorpresas. Cuanto más preguntas, más cosas increíbles descubres.', 'Sigue preguntando', 'Ciencia'],
  ] },
  { id: 'espacio', style: 'labcoat', label: 'Espacio · Curiosidades', tone: 'asombro y escala', re: /espacio|astronom|universo|planeta|sistema solar|\bluna\b|cosmos|\bsol\b|saturno|venus|agujero negro/i, scenes: [
    ['orbit', 'surprised', 'moon', 'En Venus, un día dura más que un año: tarda unos doscientos cuarenta y tres días terrestres en girar... y solo unos doscientos veinticinco en dar la vuelta al Sol.', 'Un día más largo que el año', 'Venus'],
    ['orbit', 'explaining', 'moon', 'Las huellas de los astronautas en la Luna seguirán ahí millones de años: no hay viento ni lluvia que las borre.', 'Huellas eternas', 'Sin viento'],
    ['timeline', 'intrigued', 'question', 'La luz del Sol tarda unos ocho minutos y veinte segundos en llegar a la Tierra. Lo que ves es el Sol del pasado.', 'Luz con retraso', '8 min 20 s'],
    ['orbit', 'investigating', 'atom', 'El Sol contiene el noventa y nueve coma ochenta y seis por ciento de toda la masa del sistema solar. Todo lo demás es casi un detalle.', 'El 99,86 %', 'El Sol'],
    ['star', 'dialogue', 'trophy', 'Saturno es menos denso que el agua: si existiera una bañera gigante, flotaría. El universo es más raro de lo que imaginas.', 'Saturno flotaría', 'Densidad'],
  ] },
  { id: 'psicologia', style: 'casual', label: 'Psicología · Curiosidades', tone: 'reflexivo y cercano', re: /psicolog|sesgo|mente humana|cerebro|emoci[oó]n|comportamiento|conducta/i, scenes: [
    ['dream', 'surprised', 'brain', 'Recordamos mejor las tareas sin terminar que las terminadas. Se llama efecto Zeigarnik y explica por qué algo pendiente no te deja en paz.', 'Efecto Zeigarnik', 'Tareas pendientes'],
    ['scale', 'explaining', 'question', 'Valoramos más lo que montamos nosotros mismos: es el efecto IKEA, y por eso un mueble propio nos parece mejor.', 'El efecto IKEA', 'Valor por esfuerzo'],
    ['cards', 'intrigued', 'brain', 'El efecto Dunning-Kruger muestra que quien sabe poco de algo tiende a sobrestimar lo que sabe.', 'Dunning-Kruger', 'Sabemos menos'],
    ['nodes', 'investigating', 'magnifier', 'Aprendes una palabra nueva y de pronto la ves por todas partes. Es la ilusión de frecuencia, o fenómeno Baader-Meinhof.', 'Baader-Meinhof', 'La ilusión'],
    ['bulb', 'dialogue', 'brain', 'Conocer estos atajos mentales no los elimina, pero te ayuda a decidir con más calma y menos sesgo.', 'Piensa con calma', 'Psicología'],
  ] },
  { id: 'historia', style: 'trench', label: 'Historia · Curiosidades', tone: 'narrativo y sorprendente', re: /historia|antigu|imperio|cleopatra|vikingo|napole[oó]n|egipto|medieval|roma\b|azteca/i, scenes: [
    ['timeline', 'surprised', 'book', 'Cleopatra vivió más cerca en el tiempo de la llegada a la Luna que de la construcción de la Gran Pirámide.', 'Cleopatra y la Luna', 'Más cerca de hoy'],
    ['timeline', 'explaining', 'question', 'La Universidad de Oxford ya enseñaba antes de que existiera el Imperio azteca: su docencia arranca hacia el año mil noventa y seis.', 'Oxford es anterior', 'Antes que los aztecas'],
    ['book', 'intrigued', 'magnifier', 'Napoleón no era tan bajo: medía unos un metro con sesenta y nueve, algo normal para su época. El mito vino de confundir medidas.', 'Napoleón no era bajo', 'Mito histórico'],
    ['callout', 'investigating', 'question', 'Los vikingos no llevaban cascos con cuernos: ese detalle lo inventó la ópera y el arte del siglo XIX.', 'Sin cuernos', 'Vikingos'],
    ['star', 'dialogue', 'trophy', 'La historia está llena de mitos repetidos mil veces. Verificar los datos es la mejor forma de viajar al pasado.', 'Verifica la historia', 'Historia'],
  ] },
];
