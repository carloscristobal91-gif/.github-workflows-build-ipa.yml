/** Texto de narración único: lo MISMO se envía al TTS y se pinta en los subtítulos. Conserva á é í ó ú ü ñ ¿ ¡. */
export function sanitizeNarration(s: string): string {
  return (s || '')
    .replace(/<[^>]+>/g, ' ')            // SSML / HTML
    .replace(/\[[^\]]*\]|\([^)]*\b(pausa|susurra|grita|voz|tono)\b[^)]*\)/gi, ' ') // acotaciones
    .replace(/[*_`#~>]+/g, '')           // markdown
    .replace(/\s+/g, ' ').trim();
}
