// Tono / actuación de voz: catálogo único que se traduce a cada motor TTS (instrucciones, velocidad, tono, exaggeration/cfg).
export type VoiceTone = 'auto' | 'suspense' | 'telenovela' | 'epic' | 'viral' | 'documental' | 'calm' | 'whisper' | 'humor';
export type ConcreteTone = Exclude<VoiceTone, 'auto'>;
export interface ToneProfile { id: ConcreteTone; label: string; speed: number; pitch: number; exaggeration: number; cfg: number; instr: string; sample: string }
export const TONE_LIST: { id: VoiceTone; label: string }[] = [
  { id: 'auto', label: '✨ Auto (según la historia)' }, { id: 'suspense', label: '😱 Suspense / Terror (Tenso y grave)' }, { id: 'telenovela', label: '💔 Telenovela / Melodramático (Pasional y teatral)' },
  { id: 'epic', label: '🔥 Épico / Cinematográfico (Intenso y potente)' }, { id: 'viral', label: '⚡ Viral / Entusiasta (Ágil y dinámico para Reels)' }, { id: 'documental', label: '🎙️ Documental / Narrador (Claro y autoritativo)' },
  { id: 'calm', label: '🌿 Calmado / Reflexivo (Cálido y pausado)' }, { id: 'whisper', label: '🤫 Susurro / Íntimo (Cercano y misterioso)' }, { id: 'humor', label: '😂 Humor / Irónico (Expresivo y ligero)' },
];
export const TONE_LABEL = Object.fromEntries(TONE_LIST.map((t) => [t.id, t.label])) as Record<VoiceTone, string>;
export const TONE_SHORT: Record<VoiceTone, string> = { auto: '✨ Auto', suspense: '😱 Suspense', telenovela: '💔 Telenovela', epic: '🔥 Épico', viral: '⚡ Viral', documental: '🎙️ Documental', calm: '🌿 Calmado', whisper: '🤫 Susurro', humor: '😂 Humor' };
// exaggeration (Chatterbox) 0.30 calmado/documental → 0.85 telenovela/épico/terror; speed/pitch para Kokoro, TTSOpen y Android
const P: Record<ConcreteTone, ToneProfile> = {
  suspense: { id: 'suspense', label: '', speed: 0.92, pitch: 0.94, exaggeration: 0.85, cfg: 0.3, instr: 'Voz grave, tensa y contenida; pausas largas antes de cada revelación, susurro amenazante en los momentos de peligro y un jadeo de miedo contenido.', sample: 'No estás solo en esta casa... y lo que escuchas en el sótano no es el viento.' },
  telenovela: { id: 'telenovela', label: '', speed: 0.97, pitch: 1.03, exaggeration: 0.85, cfg: 0.3, instr: 'Interpretación teatral de telenovela española: emoción exagerada, jadeos de sorpresa, pausas dramáticas antes de cada revelación, voz quebrada y sollozos en el desamor.', sample: '¡No puede ser! ¿Cómo pudiste traicionarme así, después de todo lo que hice por ti?' },
  epic: { id: 'epic', label: '', speed: 0.98, pitch: 0.96, exaggeration: 0.85, cfg: 0.3, instr: 'Voz intensa, potente y cinematográfica de tráiler épico: frases cortas y contundentes, crescendo de energía, pausas solemnes antes de los golpes de efecto.', sample: 'Cuando todo parecía perdido, un solo guerrero se levantó contra el imperio.' },
  viral: { id: 'viral', label: '', speed: 1.1, pitch: 1.03, exaggeration: 0.6, cfg: 0.45, instr: 'Voz entusiasta, ágil y dinámica de Reel viral: ritmo rápido, energía alta, sonrisa en la voz y énfasis en las palabras clave sin pausas largas.', sample: '¡Esto cambia todo! Mira lo que acabo de descubrir en solo treinta segundos.' },
  documental: { id: 'documental', label: '', speed: 1.0, pitch: 0.98, exaggeration: 0.3, cfg: 0.6, instr: 'Narrador de documental: voz clara, serena y autoritativa, dicción cuidada, ritmo constante y pausas naturales en las comas.', sample: 'Durante siglos, los habitantes de esta región convivieron con un secreto que la ciencia acaba de revelar.' },
  calm: { id: 'calm', label: '', speed: 0.9, pitch: 1.0, exaggeration: 0.3, cfg: 0.6, instr: 'Voz cálida, calmada y reflexiva, pausada, con respiración tranquila y un tono acogedor que invita a pensar.', sample: 'A veces basta con detenerse un momento, respirar hondo y recordar lo que de verdad importa.' },
  whisper: { id: 'whisper', label: '', speed: 0.88, pitch: 0.97, exaggeration: 0.45, cfg: 0.5, instr: 'Susurro íntimo y cercano, casi al oído, misterioso, con voz muy suave y aire en la voz; pausas cortas y confidenciales.', sample: 'Acércate un poco más... voy a contarte algo que nadie más sabe.' },
  humor: { id: 'humor', label: '', speed: 1.05, pitch: 1.04, exaggeration: 0.7, cfg: 0.4, instr: 'Tono irónico, ligero y expresivo, con guiños cómicos, entonación juguetona, pausas de timing cómico y sarcasmo suave.', sample: 'Claro, porque lo más inteligente que se me ocurrió fue hacer exactamente lo contrario.' },
};
const BY_MOOD: Record<string, ConcreteTone> = { horror_suspense: 'suspense', mystery_lore: 'whisper', telenovela_drama: 'telenovela', epic_action: 'epic', tech_explainer: 'documental', warm_inspiring: 'calm', upbeat_trivia: 'viral' };
export const isTone = (x: unknown): x is VoiceTone => TONE_LIST.some((t) => t.id === x);
/** Tono efectivo: 'auto' sigue el mood que decidió el orquestador del storyboard. */
export const resolveTone = (tone: VoiceTone | undefined, mood: string | undefined): ConcreteTone => { const t = tone && tone !== 'auto' ? tone : BY_MOOD[mood ?? ''] ?? 'documental'; return t; };
export const toneProfile = (tone: VoiceTone | undefined, mood?: string): ToneProfile => P[resolveTone(tone, mood)];
