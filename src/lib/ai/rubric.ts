/** Rúbrica de 12 criterios del Auditor de Perfil (suma exacta: 100). */
export interface RubricItem { id: string; area: "Nombre" | "Bio" | "Enlace" | "Destacadas"; name: string; max: number; hint: string }

export const PROFILE_RUBRIC: RubricItem[] = [
  { id: "n1", area: "Nombre", name: "Keyword de nicho en el campo Nombre", max: 8, hint: "El campo Nombre (buscable) incluye la palabra por la que quieres que te encuentren." },
  { id: "n2", area: "Nombre", name: "Claridad y legibilidad del nombre/@usuario", max: 6, hint: "Fácil de leer, deletrear y recordar; sin números ni símbolos raros." },
  { id: "b1", area: "Bio", name: "Propuesta de valor clara", max: 10, hint: "En 3 segundos se entiende qué haces y qué resultado das." },
  { id: "b2", area: "Bio", name: "Público objetivo explícito", max: 8, hint: "Nombra a quién ayudas (“para …”)." },
  { id: "b3", area: "Bio", name: "Prueba social / autoridad", max: 8, hint: "Cifras, clientes, medios, años de experiencia o resultados." },
  { id: "b4", area: "Bio", name: "Llamada a la acción", max: 8, hint: "Una acción única y concreta (escribe, reserva, descarga)." },
  { id: "b5", area: "Bio", name: "Formato escaneable", max: 6, hint: "Saltos de línea, 3-4 líneas, emojis con función." },
  { id: "b6", area: "Bio", name: "Personalidad y tono de marca", max: 6, hint: "Suena humana y coherente con el tono definido." },
  { id: "l1", area: "Enlace", name: "Enlace único con destino claro", max: 10, hint: "Un solo enlace a la acción principal, sin menú de 8 opciones." },
  { id: "l2", area: "Enlace", name: "Coherencia oferta ↔ enlace (lead magnet)", max: 8, hint: "El enlace entrega lo que la bio promete, con fricción mínima." },
  { id: "h1", area: "Destacadas", name: "Estructura y portadas de destacadas", max: 10, hint: "3-6 destacadas con nombres cortos y portadas coherentes." },
  { id: "h2", area: "Destacadas", name: "Destacadas que resuelven objeciones", max: 12, hint: "Empieza aquí, resultados, FAQ, cómo trabajar conmigo." },
];

export const RUBRIC_TOTAL = PROFILE_RUBRIC.reduce((a, r) => a + r.max, 0);
