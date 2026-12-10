// Música de fondo elegida por el usuario desde un archivo del teléfono (.mp3/.m4a). Se guarda en IndexedDB para sobrevivir recargas.
import { dbDel, dbGet, dbPut } from './db';
import { decode } from './audio';

const ID = 'music-current';
interface Rec { id: string; blob: Blob; name: string }
let mem: { blob: Blob; name: string } | null = null;
let loaded = false;

export async function loadMusic(): Promise<{ blob: Blob; name: string } | null> {
  if (!loaded) { loaded = true; try { const r = await dbGet<Rec>('projects', ID); if (r?.blob) mem = { blob: r.blob, name: r.name }; } catch { /* sin IndexedDB */ } }
  return mem;
}
export async function setMusic(file: File): Promise<AudioBuffer> {
  const buf = await decode(file); // valida que el archivo sea audio decodificable antes de aceptarlo
  mem = { blob: file, name: file.name }; loaded = true;
  try { await dbPut<Rec>('projects', { id: ID, blob: file, name: file.name }); } catch { /* solo en memoria */ }
  return buf;
}
export function clearMusic() { mem = null; loaded = true; dbDel('projects', ID).catch(() => {}); }
export async function musicBuffer(): Promise<AudioBuffer | null> { const m = await loadMusic(); return m ? decode(m.blob) : null; }
