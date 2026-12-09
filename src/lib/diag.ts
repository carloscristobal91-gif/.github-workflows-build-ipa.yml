/** Monitor de diagnóstico en vivo: estado real de la petición y último error con el cuerpo completo de la API. */
export interface DiagError { title: string; detail: string }
interface State { line: string; error: DiagError | null }

let state: State = { line: "", error: null };
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

export const diag = {
  get: () => state,
  subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f); }; },
  line(line: string) { state = { ...state, line }; emit(); },
  error(error: DiagError | null) { state = { ...state, error }; emit(); },
};
