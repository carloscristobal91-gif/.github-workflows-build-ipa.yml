// Detección de capacidades: Android System WebView carece de varias APIs (speechSynthesis, SpeechRecognition, navigator.share…).
// NUNCA se debe acceder a ellas directamente: usar siempre estas funciones.
const W: any = typeof window !== 'undefined' ? window : undefined;

export const synth = (): SpeechSynthesis | undefined => { try { return W?.speechSynthesis; } catch { return undefined; } };
export const hasTTS = () => { try { return !!synth() && typeof W.SpeechSynthesisUtterance === 'function'; } catch { return false; } };
export const getVoices = (): SpeechSynthesisVoice[] => { try { return synth()?.getVoices?.() ?? []; } catch { return []; } };
export const onVoices = (cb: () => void): (() => void) => {
  try { const s = synth(); s?.addEventListener?.('voiceschanged', cb); return () => { try { s?.removeEventListener?.('voiceschanged', cb); } catch { /* */ } }; } catch { return () => {}; }
};
export const cancelSpeech = () => { try { synth()?.cancel?.(); } catch { /* */ } };
export function speak(text: string, o: { voiceURI?: string; lang?: string; rate?: number; onEnd?: () => void } = {}): boolean {
  try {
    const s = synth(); if (!s || typeof W.SpeechSynthesisUtterance !== 'function') return false;
    s.cancel(); const u = new W.SpeechSynthesisUtterance(text) as SpeechSynthesisUtterance;
    const v = o.voiceURI ? s.getVoices().find((x) => x.voiceURI === o.voiceURI) : undefined;
    if (v) { u.voice = v; u.lang = v.lang; } else if (o.lang) u.lang = o.lang;
    u.rate = o.rate ?? 1; u.onend = () => o.onEnd?.(); u.onerror = () => o.onEnd?.(); s.speak(u); return true;
  } catch { return false; }
}

export const SpeechRec = (): any => { try { return W?.SpeechRecognition || W?.webkitSpeechRecognition || undefined; } catch { return undefined; } };
/** Dictado seguro: devuelve false si no hay reconocimiento de voz o falla al iniciar. */
export function dictate(onText: (t: string) => void, onEnd?: () => void): boolean {
  const SR = SpeechRec(); if (!SR) return false;
  try {
    const r = new SR(); r.lang = navigator.language || 'es-ES'; r.interimResults = false;
    r.onresult = (e: any) => { try { onText(e.results[0][0].transcript); } catch { /* */ } };
    r.onend = () => onEnd?.(); r.onerror = () => onEnd?.(); r.start(); return true;
  } catch { return false; }
}

export const hasMediaRecorder = () => { try { return typeof W?.MediaRecorder === 'function'; } catch { return false; } };
export const hasCaptureStream = () => { try { return typeof HTMLCanvasElement !== 'undefined' && typeof (HTMLCanvasElement.prototype as any).captureStream === 'function'; } catch { return false; } };
export const canRecord = () => hasMediaRecorder() && hasCaptureStream();
export const recordError = () => (!hasMediaRecorder() ? 'Este WebView no incluye MediaRecorder: no se puede grabar vídeo en este dispositivo.' : !hasCaptureStream() ? 'Este WebView no permite capturar el canvas (captureStream).' : '');

export const ACtor = (): typeof AudioContext | undefined => { try { return W?.AudioContext || W?.webkitAudioContext; } catch { return undefined; } };
export const newAudioContext = (): AudioContext => { const A = ACtor(); if (!A) throw new Error('Web Audio no está disponible en este WebView'); return new A(); };
export const hasWebAudio = () => !!ACtor();
export const canShareFiles = (f: File) => { try { return typeof navigator !== 'undefined' && typeof navigator.share === 'function' && !!navigator.canShare?.({ files: [f] }); } catch { return false; } };
export const copyText = async (t: string) => { try { await navigator.clipboard?.writeText(t); return true; } catch { return false; } };
