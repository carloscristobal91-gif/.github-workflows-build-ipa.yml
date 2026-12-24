// Puente nativo (Capacitor/Android): archivos temporales, menú de compartir y guardado en la galería (MediaStore).
import { Capacitor, registerPlugin } from '@capacitor/core';
import { ApiError, logAdd } from './log';
import { cleanupLater, registerExport, removeExport } from '@/security/exportCache';

interface VideoExportPlugin { saveVideo(o: { path: string; name: string; mime: string; folder?: string; expectedBytes?: number }): Promise<{ uri: string; relativePath: string; size: number; durationMs: number }>; shareVideo(o: { path: string; name: string; mime: string }): Promise<{ shared: boolean }> }
const VideoExport = registerPlugin<VideoExportPlugin>('VideoExport');
export const isNative = () => Capacitor.isNativePlatform();

const b64 = (b: Blob) => new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] ?? ''); r.onerror = () => rej(r.error); r.readAsDataURL(b); });

/** Escribe el Blob en la caché de la app por trozos de 1,5 MB (evita cadenas base64 gigantes y OOM en el puente). */
export async function writeCache(blob: Blob, name: string): Promise<string> {
  const { Filesystem, Directory } = await import('@capacitor/filesystem');
  registerExport(name); const CH = 3 * 174762; let uri = ''; // ≈512 KB por trozo (múltiplo de 3: cada trozo es base64 válido por sí solo)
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
    try { // el archivo temporal se borra a los 5 min (la app destino puede leerlo tras cerrarse el selector) y, si la app se cierra antes, en el siguiente arranque
    await VideoExport.shareVideo({ path: uri, name, mime: blob.type || 'video/mp4' }); return true; }
    catch (e: any) { // respaldo: plugin Share de Capacitor
      logAdd('warn', 'guardar', 'ACTION_SEND nativo falló, uso Share de Capacitor: ' + (e?.message ?? e));
      const { Share } = await import('@capacitor/share'); await Share.share({ title: name, url: uri, dialogTitle: 'Compartir vídeo' }); return true;
    }
  } catch (e: any) { if (/cancel/i.test(String(e?.message))) return true; logAdd('error', 'guardar', 'Compartir falló: ' + e?.message); return false; }
  finally { cleanupLater([name]); }
}

/** Nombre de archivo estándar: AI_Video_Studio_YYYYMMDD_HHMMSS (sin extensión). */
export function stampName(d = new Date()) { const z = (n: number) => String(n).padStart(2, '0'); return `AI_Video_Studio_${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}_${z(d.getHours())}${z(d.getMinutes())}${z(d.getSeconds())}`; }

export interface SaveResult { via: 'gallery' | 'share'; where: string; note?: string }
/** Guarda en la galería de Android (Movies/AI Video Studio). Si el sistema lo restringe, ofrece compartir e informa. */
/** Solo se invoca desde el botón «Guardar en galería» (el token exige un gesto explícito del usuario; no hay ningún guardado automático). */
export async function saveToGallery(blob: Blob, name: string, _gesture: 'user-click', expectedSeconds = 0): Promise<SaveResult> {
  const mime = blob.type || (name.endsWith('.mp4') ? 'video/mp4' : 'video/webm');
  if (!isNative()) throw new ApiError('other', 'El guardado en la galería solo está disponible en la app de Android (MediaStore). En el navegador no se descarga ningún archivo.');
  let uri = '';
  try {
    if (blob.size < 100 * 1024) throw new ApiError('record', `El vídeo grabado solo pesa ${(blob.size / 1024).toFixed(0)} KB: está incompleto. Vuelve a generarlo (mantén la pantalla encendida).`);
    uri = await writeCache(blob, name);
    const { Filesystem, Directory } = await import('@capacitor/filesystem'); const st = await Filesystem.stat({ path: name, directory: Directory.Cache });
    if (st.size !== blob.size) throw new ApiError('record', `La copia temporal quedó truncada (${st.size} de ${blob.size} bytes). Libera espacio y reintenta.`);
    const r = await VideoExport.saveVideo({ path: uri, name, mime, folder: 'AI Video Studio', expectedBytes: blob.size }); // Java copia el archivo en streaming a MediaStore
    if (r.size < 100 * 1024 || r.size !== blob.size) throw new ApiError('record', `El archivo guardado está incompleto (${r.size} de ${blob.size} bytes).`);
    if (expectedSeconds > 2 && r.durationMs > 0 && r.durationMs < expectedSeconds * 1000 * 0.9) throw new ApiError('record', `El vídeo guardado dura ${(r.durationMs / 1000).toFixed(1)} s y debería durar ~${expectedSeconds.toFixed(1)} s: está incompleto.`);
    void removeExport(name); // ya está en MediaStore: la copia temporal sobra
    logAdd('ok', 'guardar', `Vídeo completo guardado en Galería: ${r.relativePath} · ${(r.size / 1048576).toFixed(2)} MB${r.durationMs ? ' · ' + (r.durationMs / 1000).toFixed(1) + ' s' : ''}`);
    return { via: 'gallery', where: r.relativePath };
  } catch (e: any) {
    logAdd('warn', 'guardar', `MediaStore no disponible (${e?.code ?? ''} ${e?.message ?? e}); se ofrece el menú de compartir`);
    const note = e?.code === 'legacy' ? 'Tu versión de Android (anterior a 10) no permite guardar directamente sin permisos de almacenamiento.' : 'Android bloqueó el guardado directo en la galería.';
    if (await shareNative(blob, name)) return { via: 'share', where: 'menú de compartir', note: note + ' Elige «Guardar en dispositivo»/Galería en el menú.' };
    throw new ApiError('other', 'No se pudo guardar ni compartir el vídeo: ' + (e?.message ?? e));
  } finally { if (uri) void deleteCache(name); }
}
