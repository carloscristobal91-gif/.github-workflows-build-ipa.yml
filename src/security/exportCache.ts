/**
 * Higiene de exportes temporales (Directory.Cache): todo archivo que la app escribe para compartir se registra y se borra.
 *  - `cleanupLater`: borra pasados unos minutos. No se borra al instante tras `Share.share` porque la app destino (WhatsApp, Drive…)
 *    puede seguir leyendo el URI después de cerrarse el selector.
 *  - `sweepExportCache`: al arrancar, borra lo registrado que sobrevivió (la app se cerró antes del temporizador).
 * El registro (solo nombres y horas, sin contenido) va en una clave «vault.*» sin cifrar para poder leerla antes de abrir la bóveda.
 */
const REG = "vault.exports";
type Entry = { n: string; t: number };
const read = (): Entry[] => { try { return JSON.parse(localStorage.getItem(REG) || "[]"); } catch { return []; } };
const write = (a: Entry[]) => { try { localStorage.setItem(REG, JSON.stringify(a.slice(-80))); } catch { /* */ } };
async function del(name: string) { try { const { Filesystem, Directory } = await import("@capacitor/filesystem"); await Filesystem.deleteFile({ path: name, directory: Directory.Cache }); } catch { /* ya borrado */ } }

export function registerExport(name: string) { write([...read().filter((e) => e.n !== name), { n: name, t: Date.now() }]); }
export async function removeExport(name: string) { await del(name); write(read().filter((e) => e.n !== name)); }
export function cleanupLater(names: string[], ms = 5 * 60_000) { setTimeout(() => { names.forEach((n) => void removeExport(n)); }, ms); }
export async function sweepExportCache(maxAgeMs = 10 * 60_000) {
  const now = Date.now(); const old = read().filter((e) => now - e.t >= maxAgeMs);
  for (const e of old) await removeExport(e.n);
}
