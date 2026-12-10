import { useSyncExternalStore } from 'react';

export type Level = 'info' | 'ok' | 'warn' | 'error';
export interface LogEntry { id: number; t: number; level: Level; scope: string; engine?: string; msg: string }
let entries: LogEntry[] = []; let n = 0; const subs = new Set<() => void>();
export function logAdd(level: Level, scope: string, msg: string, engine?: string) {
  entries = [...entries.slice(-299), { id: ++n, t: Date.now(), level, scope, engine, msg }];
  subs.forEach((f) => f());
}
export const logClear = (scope?: string) => { entries = scope ? entries.filter((e) => e.scope !== scope) : []; subs.forEach((f) => f()); };
export const useLog = (scope?: string) => {
  const all = useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => entries);
  return scope ? all.filter((e) => e.scope === scope) : all;
};

/** Error de red/API con clasificación, para poder explicarlo en español. */
export type ErrKind = 'nokey' | 'auth' | 'quota' | 'notfound' | 'badinput' | 'server' | 'cors' | 'network' | 'timeout' | 'codec' | 'ffmpeg' | 'record' | 'empty' | 'tts' | 'other';
export class ApiError extends Error {
  constructor(public kind: ErrKind, message: string, public status?: number, public provider?: string) { super(message); this.name = 'ApiError'; }
}
export interface Explained { title: string; detail: string; fix: string; kind: ErrKind; code?: number }

/** Traduce cualquier error a una explicación clara en español con la solución sugerida. */
export function explainError(e: any, provider?: string): Explained {
  const p = (e as ApiError)?.provider ?? provider ?? 'el proveedor';
  const msg = String(e?.message ?? e ?? 'Error desconocido');
  const status = (e as ApiError)?.status; let kind: ErrKind = (e as ApiError)?.kind ?? 'other';
  if (kind === 'other') {
    if (/failed to fetch|networkerror|load failed|network request failed/i.test(msg)) kind = 'network';
    else if (/NotSupportedError|codec|MEDIA_ERR_SRC|decode/i.test(msg)) kind = 'codec';
    else if (/ffmpeg/i.test(msg)) kind = 'ffmpeg';
    else if (/MediaRecorder|captureStream/i.test(msg)) kind = 'record';
    else if (/abort|timeout|timed out/i.test(msg)) kind = 'timeout';
  }
  const code = status ? ` (HTTP ${status})` : '';
  const M: Record<ErrKind, [string, string]> = {
    nokey: [`Falta la clave de ${p}`, 'Abre Ajustes (⚙), pega la clave del proveedor y activa el Modo API Cloud.'],
    auth: [`Clave de ${p} rechazada${code}`, 'Comprueba que la clave está bien copiada (sin espacios), que no ha caducado y que tiene permisos. Vuelve a pegarla en Ajustes.'],
    quota: [`Cuota o créditos agotados en ${p}${code}`, 'Has superado el límite o te quedaste sin saldo. Espera unos minutos, recarga créditos, o pulsa «Continuar con modo alternativo» para usar otro proveedor.'],
    notfound: [`Modelo o recurso no encontrado en ${p}${code}`, 'El ID del modelo no existe o no tienes acceso. Revisa el modelo elegido en Ajustes → Generación IA.'],
    badinput: [`${p} rechazó los parámetros${code}`, 'El modelo no admite esos parámetros (duración, formato…). Prueba otro modelo en Ajustes o simplifica el prompt.'],
    server: [`${p} tuvo un fallo interno${code}`, 'Es un problema temporal del proveedor. Reintenta en un minuto.'],
    cors: [`Bloqueo CORS al llamar a ${p}`, 'El navegador impide la llamada directa. En la app Android se usa el cliente nativo; en el navegador usa otro proveedor.'],
    network: [`Sin conexión con ${p}`, 'No se pudo conectar (sin internet, DNS o bloqueo CORS). Comprueba la red del móvil y reintenta.'],
    timeout: [`${p} tardó demasiado`, 'La generación superó el tiempo máximo. Reintenta o elige un modelo más rápido.'],
    codec: ['Códec de vídeo no soportado en este WebView', 'Este dispositivo no puede decodificar/grabar ese formato. Pulsa «Continuar con modo alternativo» (se usa WebM VP8) o prueba otro clip.'],
    ffmpeg: ['Fallo de FFmpeg', 'ffmpeg.wasm no se descargó o falló al procesar. Necesita internet la primera vez (CDN jsDelivr/unpkg). Reintenta con conexión.'],
    record: ['Este dispositivo no puede grabar vídeo desde Canvas', 'Falta MediaRecorder/captureStream en el WebView. Actualiza «Android System WebView» desde Google Play.'],
    empty: ['Sin resultados', 'El proveedor no devolvió ningún clip para esta búsqueda. Cambia las palabras clave del guion o usa el modo alternativo.'],
    tts: ['No se pudo generar la voz', 'El motor de voz falló o no tiene el idioma instalado. Instala la voz en Ajustes › Idioma › Salida de texto a voz, usa ElevenLabs/OpenAI con clave, o continúa sin locución.'],
    other: ['Error inesperado', msg.slice(0, 220)],
  };
  const [title, fix] = M[kind];
  return { title, detail: msg.slice(0, 300), fix, kind, code: status };
}

export function httpKind(status: number): ErrKind {
  if (status === 401 || status === 403) return 'auth';
  if (status === 402 || status === 429) return 'quota';
  if (status === 404) return 'notfound';
  if (status === 400 || status === 422) return 'badinput';
  if (status >= 500) return 'server';
  return 'other';
}
