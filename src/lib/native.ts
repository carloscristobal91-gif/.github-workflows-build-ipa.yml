// Puente nativo (Capacitor/Android): archivos temporales, menú de compartir y guardado en la galería (MediaStore).
import { Capacitor, registerPlugin } from '@capacitor/core';
import { ApiError, logAdd } from './log';

interface MediaSaverPlugin { saveVideo(o: { path: string; name: string; mime: string; folder?: string }): Promise<{ uri: string; relativePath: string }> }
const MediaSaver = registerPlugin<MediaSaverPlugin>('MediaSaver');
export const isNative = () => Capacitor.isNativePlatform();

const b64 = (b: Blob) => new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] ?? ''); r.onerror = () => rej(r.error); r.readAsDataURL(b); });

/** Escribe el Blob en la caché de la app por trozos de 1,5 MB (evita cadenas base64 gigantes y OOM en el puente). */
export async function writeCache(blob: Blob, name: string): Promise<string> {
  const { Filesystem, Directory } = await import('@capacitor/filesystem');
  const CH = 3 * 512 * 1024; let uri = '';
  for (let off = 0, first = true; off < blob.size; off += CH, first = false) {
    const data = await b64(blob.slice(off, off + CH));
    if (first) uri = (await Filesystem.writeFile({ path: name, data, directory: Directory.Cache })).uri;
    else await Filesystem.appendFile({ path: name, data, directory: Directory.Cache });
  }
  return uri;
}
export async function deleteCache(name: string) { try { const { Filesystem, Directory } = await import('@capacitor/filesystem'); await Filesystem.deleteFile({ path: name, directory: Directory.Cache }); } catch { /* ya borrado */ } }

/** Abre el menú de compartir de Android. Solo se llama por acción explícita del usuario. */
export async function shareNative(blob: Blob, name: string): Promise<boolean> {
  if (!isNative()) return false;
  try {
    const [{ Share }, uri] = await Promise.all([import('@capacitor/share'), writeCache(blob, name)]);
    await Share.share({ title: name, url: uri, dialogTitle: 'Guardar o compartir vídeo' }); return true;
  } catch (e: any) { if (/cancel/i.test(String(e?.message))) return true; logAdd('error', 'guardar', 'Share falló: ' + e?.message); return false; }
}

export interface SaveResult { via: 'gallery' | 'share' | 'download'; where: string; note?: string }
/** Guarda en la galería de Android (Movies/AI Video Studio). Si el sistema lo restringe, ofrece compartir e informa. */
/** Solo se invoca desde el botón «Guardar en galería» (el token exige un gesto explícito del usuario; no hay ningún guardado automático). */
export async function saveToGallery(blob: Blob, name: string, _gesture: 'user-click'): Promise<SaveResult> {
  const mime = blob.type || (name.endsWith('.mp4') ? 'video/mp4' : 'video/webm');
  if (!isNative()) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 8000);
    return { via: 'download', where: 'carpeta de descargas del navegador' };
  }
  let uri = '';
  try {
    uri = await writeCache(blob, name);
    const r = await MediaSaver.saveVideo({ path: uri, name, mime, folder: 'AI Video Studio' });
    logAdd('ok', 'guardar', `Guardado en la galería: ${r.relativePath}`);
    return { via: 'gallery', where: r.relativePath };
  } catch (e: any) {
    logAdd('warn', 'guardar', `MediaStore no disponible (${e?.code ?? ''} ${e?.message ?? e}); se ofrece el menú de compartir`);
    const note = e?.code === 'legacy' ? 'Tu versión de Android (anterior a 10) no permite guardar directamente sin permisos de almacenamiento.' : 'Android bloqueó el guardado directo en la galería.';
    if (await shareNative(blob, name)) return { via: 'share', where: 'menú de compartir', note: note + ' Elige «Guardar en dispositivo»/Galería en el menú.' };
    throw new ApiError('other', 'No se pudo guardar ni compartir el vídeo: ' + (e?.message ?? e));
  } finally { if (uri) void deleteCache(name); }
}
