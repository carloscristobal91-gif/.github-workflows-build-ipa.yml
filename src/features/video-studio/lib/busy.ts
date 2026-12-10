// Marca global «inicialización pesada en curso» (carga de Kokoro): los bucles de vista previa a 60 fps la consultan y se pausan.
let n = 0; const subs = new Set<() => void>();
export const heavyBusy = () => n > 0;
export function setHeavy(on: boolean) { n = Math.max(0, n + (on ? 1 : -1)); subs.forEach((f) => f()); }
export const onHeavyChange = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
