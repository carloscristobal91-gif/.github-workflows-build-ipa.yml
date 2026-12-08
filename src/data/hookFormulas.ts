export type HookCategory =
  | "curiosidad"
  | "contraintuitivo"
  | "error_comun"
  | "prueba"
  | "lista"
  | "historia";

export interface HookFormula {
  id: number;
  category: HookCategory;
  name: string;
  /** Plantilla con [CORCHETES] para rellenar. */
  template: string;
  example: string;
  /** Cuándo funciona mejor. */
  whenToUse: string;
}

export const HOOK_CATEGORY_LABEL: Record<HookCategory, string> = {
  curiosidad: "Curiosidad",
  contraintuitivo: "Contraintuitivo",
  error_comun: "Error común",
  prueba: "Prueba / Resultado",
  lista: "Lista",
  historia: "Historia",
};

/** Las 26 fórmulas de hooks (0-3 s) que usa el agente para escribir y reescribir ganchos. */
export const HOOK_FORMULAS: HookFormula[] = [
  // ───────── CURIOSIDAD (1-5) ─────────
  {
    id: 1,
    category: "curiosidad",
    name: "Lo que nadie te cuenta",
    template: "Lo que nadie te cuenta sobre [TEMA] (y debería).",
    example: "Lo que nadie te cuenta sobre vender por Instagram (y debería).",
    whenToUse: "Temas muy trillados donde quieres posicionarte como insider.",
  },
  {
    id: 2,
    category: "curiosidad",
    name: "Qué pasa cuando",
    template: "Esto es lo que pasa cuando [ACCIÓN] durante [TIEMPO].",
    example: "Esto es lo que pasa cuando publicas un reel al día durante 14 días.",
    whenToUse: "Experimentos, hábitos y retos con resultado inesperado.",
  },
  {
    id: 3,
    category: "curiosidad",
    name: "El secreto detrás",
    template: "El secreto detrás de [RESULTADO ENVIDIABLE] no es lo que crees.",
    example: "El secreto detrás de las cuentas que crecen sin bailar no es lo que crees.",
    whenToUse: "Cuando tu audiencia admira un resultado y busca el atajo.",
  },
  {
    id: 4,
    category: "curiosidad",
    name: "¿Sabes por qué…?",
    template: "¿Sabes por qué [FENÓMENO EXTRAÑO]? La razón es sencilla.",
    example: "¿Sabes por qué tus reels mueren a las 200 vistas? La razón es sencilla.",
    whenToUse: "Problemas visibles cuya causa la audiencia desconoce.",
  },
  {
    id: 5,
    category: "curiosidad",
    name: "Bucle abierto",
    template: "Quédate hasta el final: te enseño [PROMESA] y el último punto lo cambia todo.",
    example: "Quédate hasta el final: te enseño a triplicar tus guardados y el último punto lo cambia todo.",
    whenToUse: "Contenido de 20-40 s con un giro final que sostiene la retención.",
  },

  // ───────── CONTRAINTUITIVO (6-10) ─────────
  {
    id: 6,
    category: "contraintuitivo",
    name: "Deja de X para lograr Y",
    template: "Deja de [HÁBITO POPULAR] si quieres [OBJETIVO].",
    example: "Deja de publicar todos los días si quieres crecer de verdad.",
    whenToUse: "Romper un consejo repetido hasta el cansancio en tu nicho.",
  },
  {
    id: 7,
    category: "contraintuitivo",
    name: "X no funciona, esto sí",
    template: "[TÁCTICA COMÚN] ya no funciona. Lo que sí funciona en [AÑO] es [ALTERNATIVA].",
    example: "Los hashtags ya no funcionan. Lo que sí funciona en 2026 es el SEO en el caption.",
    whenToUse: "Cambios de algoritmo o tendencia, posicionando tu método.",
  },
  {
    id: 8,
    category: "contraintuitivo",
    name: "Lo contrario de lo que te dijeron",
    template: "Te dijeron que [CREENCIA]. Es justo al revés: [VERDAD].",
    example: "Te dijeron que hay que publicar más. Es justo al revés: publica menos y mejor.",
    whenToUse: "Mitos instalados que frenan a tu cliente ideal.",
  },
  {
    id: 9,
    category: "contraintuitivo",
    name: "Menos es más",
    template: "Con [POCO RECURSO] conseguí [GRAN RESULTADO]. Sin [LO QUE TODOS USAN].",
    example: "Con un móvil y luz de ventana conseguí 300 mil vistas. Sin equipo ni edición.",
    whenToUse: "Audiencias principiantes con miedo a la barrera técnica.",
  },
  {
    id: 10,
    category: "contraintuitivo",
    name: "Mi mejor consejo es no hacer",
    template: "Mi mejor consejo sobre [TEMA] es no hacer [ACCIÓN OBVIA].",
    example: "Mi mejor consejo sobre captar clientes es no hacer outreach en frío.",
    whenToUse: "Posicionamiento de autoridad con opinión polarizante.",
  },

  // ───────── ERROR COMÚN (11-14) ─────────
  {
    id: 11,
    category: "error_comun",
    name: "El error #1",
    template: "El error número 1 que cometen [PÚBLICO] con [TEMA].",
    example: "El error número 1 que cometen los coaches con su biografía.",
    whenToUse: "Diagnóstico rápido de un fallo muy frecuente y fácil de corregir.",
  },
  {
    id: 12,
    category: "error_comun",
    name: "Si haces esto, pierdes",
    template: "Si haces esto en [CONTEXTO], estás perdiendo [COSTE CONCRETO].",
    example: "Si haces esto en tus reels, estás perdiendo el 70 % de tus vistas.",
    whenToUse: "Cuando puedes cuantificar o visualizar la pérdida.",
  },
  {
    id: 13,
    category: "error_comun",
    name: "Señales de que lo haces mal",
    template: "[N] señales de que estás haciendo mal [ACTIVIDAD] (la 2 duele).",
    example: "3 señales de que estás haciendo mal tus stories (la 2 duele).",
    whenToUse: "Autodiagnóstico: la gente se identifica y se queda a ver la lista.",
  },
  {
    id: 14,
    category: "error_comun",
    name: "Por qué no creces aunque",
    template: "Por qué no creces aunque [ESFUERZO QUE YA HACES].",
    example: "Por qué no creces aunque publiques todos los días.",
    whenToUse: "Frustración de cuentas estancadas que sí se esfuerzan.",
  },

  // ───────── PRUEBA / RESULTADO (15-18) ─────────
  {
    id: 15,
    category: "prueba",
    name: "De X a Y en Z",
    template: "De [PUNTO A] a [PUNTO B] en [TIEMPO]: esto es exactamente lo que hice.",
    example: "De 800 a 10 000 seguidores en 90 días: esto es exactamente lo que hice.",
    whenToUse: "Casos propios o de clientes con números verificables.",
  },
  {
    id: 16,
    category: "prueba",
    name: "Probé X durante N días",
    template: "Probé [MÉTODO] durante [N] días y este fue el resultado.",
    example: "Probé el método de los 3 hooks durante 30 días y este fue el resultado.",
    whenToUse: "Contenido de experimento con cifras antes/después.",
  },
  {
    id: 17,
    category: "prueba",
    name: "Este reel me trajo",
    template: "Este [FORMATO] me trajo [RESULTADO CONCRETO] y no es el que más trabajé.",
    example: "Este reel me trajo 14 clientes y no es el que más trabajé.",
    whenToUse: "Análisis de contenido que ya funcionó; reutiliza el patrón.",
  },
  {
    id: 18,
    category: "prueba",
    name: "Cómo conseguí sin",
    template: "Cómo conseguí [RESULTADO] sin [OBSTÁCULO QUE TODOS TEMEN].",
    example: "Cómo conseguí mis primeros 5 clientes sin gastar en anuncios.",
    whenToUse: "Resultados donde el obstáculo es la excusa principal de tu público.",
  },

  // ───────── LISTA (19-22) ─────────
  {
    id: 19,
    category: "lista",
    name: "N cosas que",
    template: "[N] cosas que [HARÍA / HUBIERA HECHO] si empezara [ACTIVIDAD] desde cero.",
    example: "5 cosas que haría si empezara en Instagram desde cero.",
    whenToUse: "Consejos de experiencia; muy guardable.",
  },
  {
    id: 20,
    category: "lista",
    name: "N herramientas gratis",
    template: "[N] herramientas gratis para [RESULTADO] (la última es mi favorita).",
    example: "4 herramientas gratis para editar reels como un profesional (la última es mi favorita).",
    whenToUse: "Contenido práctico con alto ratio de guardados.",
  },
  {
    id: 21,
    category: "lista",
    name: "Checklist en N pasos",
    template: "Checklist en [N] pasos para [TAREA] antes de [MOMENTO CLAVE].",
    example: "Checklist en 6 pasos para revisar tu perfil antes de pedir una colaboración.",
    whenToUse: "Procesos repetibles; invita a guardar y compartir.",
  },
  {
    id: 22,
    category: "lista",
    name: "N ejemplos de",
    template: "[N] ejemplos de [ELEMENTO] que [EFECTO DESEADO] (copia el #[K]).",
    example: "7 ejemplos de bios que convierten visitas en clientes (copia el #3).",
    whenToUse: "Swipe files y plantillas que la audiencia quiere replicar.",
  },

  // ───────── HISTORIA (23-26) ─────────
  {
    id: 23,
    category: "historia",
    name: "Hace un año yo",
    template: "Hace [TIEMPO] yo [SITUACIÓN DIFÍCIL]. Hoy [SITUACIÓN ACTUAL]. Esto cambió.",
    example: "Hace un año yo tenía 300 seguidores y cero ventas. Hoy vivo de Instagram. Esto cambió.",
    whenToUse: "Transformaciones personales con vulnerabilidad real.",
  },
  {
    id: 24,
    category: "historia",
    name: "Mi cliente me dijo",
    template: "Mi cliente me dijo: “[FRASE LITERAL]”. Y tenía razón.",
    example: "Mi cliente me dijo: “Publico mucho y no vendo nada”. Y tenía razón.",
    whenToUse: "Dolores reales del cliente ideal con diálogo auténtico.",
  },
  {
    id: 25,
    category: "historia",
    name: "Casi tiro la toalla",
    template: "Casi tiro la toalla con [PROYECTO] cuando [EVENTO]. Lo que hice después…",
    example: "Casi tiro la toalla con mi marca cuando mi mejor reel flopó. Lo que hice después…",
    whenToUse: "Conexión emocional y resiliencia; ideal tras un momento bajo.",
  },
  {
    id: 26,
    category: "historia",
    name: "Ayer me pasó algo",
    template: "Ayer me pasó algo con [PERSONA / SITUACIÓN] que explica por qué [LECCIÓN].",
    example: "Ayer me pasó algo con un seguidor que explica por qué tu bio no vende.",
    whenToUse: "Anécdota fresca y concreta que ancla una lección de negocio.",
  },
];

export function getFormula(id: number): HookFormula | undefined {
  return HOOK_FORMULAS.find((f) => f.id === id);
}

/** Devuelve `n` fórmulas candidatas, priorizando las que no se han probado todavía. */
export function pickFormulas(n: number, exclude: number[] = [], seed = 0): HookFormula[] {
  const pool = HOOK_FORMULAS.filter((f) => !exclude.includes(f.id));
  const out: HookFormula[] = [];
  const cats = Object.keys(HOOK_CATEGORY_LABEL) as HookCategory[];
  for (let i = 0; out.length < n && i < 60; i++) {
    const cat = cats[(seed + i) % cats.length];
    const candidates = pool.filter((f) => f.category === cat && !out.includes(f));
    if (candidates.length) out.push(candidates[(seed + i) % candidates.length]);
  }
  return out;
}

export function formulasForPrompt(list: HookFormula[] = HOOK_FORMULAS): string {
  return list.map((f) => `#${f.id} [${HOOK_CATEGORY_LABEL[f.category]}] ${f.name}: ${f.template}`).join("\n");
}
