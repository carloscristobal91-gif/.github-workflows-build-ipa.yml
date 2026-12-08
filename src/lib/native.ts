// Puente nativo (Capacitor/Android): archivos temporales, menú de compartir y guardado en la galería (MediaStore).
import { Capacitor, registerPlugin } from '@capacitor/core';
import { ApiError, logAdd } from './log';

interface VideoExportPlugin { saveVideo(o: { path: string; name: string; mime: string; folder?: string }): Promise<{ uri: string; relativePath: string }>; shareVideo(o: { path: string; name: string; mime: string }): Promise<{ shared: boolean }> }
const VideoExport = registerPlugin<VideoExportPlugin>('VideoExport');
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

/** Abre el selector nativo ACTION_SEND (video/*) de Android. Solo se llama por acción explícita del usuario (botón «Compartir vídeo»). */
export async function shareNative(blob: Blob, name: string): Promise<boolean> {
  if (!isNative()) return false;
  try {
    const uri = await writeCache(blob, name);
    try { await VideoExport.shareVideo({ path: uri, name, mime: blob.type || 'video/mp4' }); return true; }
    catch (e: any) { // respaldo: plugin Share de Capacitor
      logAdd('warn', 'guardar', 'ACTION_SEND nativo falló, uso Share de Capacitor: ' + (e?.message ?? e));
      const { Share } = await import('@capacitor/share'); await Share.share({ title: name, url: uri, dialogTitle: 'Compartir vídeo' }); return true;
    }
  } catch (e: any) { if (/cancel/i.test(String(e?.message))) return true; logAdd('error', 'guardar', 'Compartir falló: ' + e?.message); return false; }
}

/** Nombre de archivo estándar: AI_Video_Studio_YYYYMMDD_HHMMSS (sin extensión). */
export function stampName(d = new Date()) { const z = (n: number) => String(n).padStart(2, '0'); return `AI_Video_Studio_${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}_${z(d.getHours())}${z(d.getMinutes())}${z(d.getSeconds())}`; }

export interface SaveResult { via: 'gallery' | 'share'; where: string; note?: string }
/** Guarda en la galería de Android (Movies/AI Video Studio). Si el sistema lo restringe, ofrece compartir e informa. */
/** Solo se invoca desde el botón «Guardar en galería» (el token exige un gesto explícito del usuario; no hay ningún guardado automático). */
export async function saveToGallery(blob: Blob, name: string, _gesture: 'user-click'): Promise<SaveResult> {
  const mime = blob.type || (name.endsWith('.mp4') ? 'video/mp4' : 'video/webm');
  if (!isNative()) throw new ApiError('other', 'El guardado en la galería solo está disponible en la app de Android (MediaStore). En el navegador no se descarga ningún archivo.');
  let uri = '';
  try {
    uri = await writeCache(blob, name);
    const r = await VideoExport.saveVideo({ path: uri, name, mime, folder: 'AI Video Studio' });
    logAdd('ok', 'guardar', `Guardado en Galería: ${r.relativePath}`);
    return { via: 'gallery', where: r.relativePath };
  } catch (e: any) {
    logAdd('warn', 'guardar', `MediaStore no disponible (${e?.code ?? ''} ${e?.message ?? e}); se ofrece el menú de compartir`);
    const note = e?.code === 'legacy' ? 'Tu versión de Android (anterior a 10) no permite guardar directamente sin permisos de almacenamiento.' : 'Android bloqueó el guardado directo en la galería.';
    if (await shareNative(blob, name)) return { via: 'share', where: 'menú de compartir', note: note + ' Elige «Guardar en dispositivo»/Galería en el menú.' };
    throw new ApiError('other', 'No se pudo guardar ni compartir el vídeo: ' + (e?.message ?? e));
  } finally { if (uri) void deleteCache(name); }
}
