# AI Video Studio Autonomous

PWA móvil (React + TypeScript + Tailwind + lucide-react + three) que crea, anima, modela en 3D y postproduce vídeo **dentro del navegador del teléfono**. Sin backend: las APIs de IA (opcionales) se llaman con `fetch` y tus propias claves (BYOK).

## Arrancar

```bash
npm install
npm run dev        # desarrollo
npm run build      # genera dist/ (PWA instalable)
npm run preview
```

Para usarla desde el móvil sin ordenador: publica `dist/` en cualquier hosting estático con HTTPS. El workflow `.github/workflows/deploy-pages.yml` lo despliega en GitHub Pages al hacer push a `main`. Abre la URL en el móvil → «Añadir a pantalla de inicio».

## Las 5 herramientas

| Pestaña | Motor autónomo | Con API (opcional) |
|---|---|---|
| **Hyperframes** | 450 bloques paramétricos (9 categorías × 5 variantes × 10 paletas) dibujados en Canvas 2D; exporta con `MediaRecorder` a `.mp4`/`.webm` | Gemini/OpenAI planifican la composición |
| **Animate** | 7 estilos como shaders WebGL en tiempo real + **Style Extractor** (k-means de paleta, contraste, saturación y trazo) guardado en IndexedDB | Fal.ai (FLUX img2img) estiliza un fotograma con IA |
| **FFmpeg Skill** | `ffmpeg.wasm` (núcleo single-thread, incluido en el build, sin `SharedArrayBuffer`) con 41 acciones; respaldo Canvas/WebAudio/MediaRecorder si el wasm no carga | Whisper/Gemini transcriben para subtítulos |
| **Estudio 3D** | Three.js: escena desde lenguaje natural (intérprete local ES/EN), PBR, HDRI procedural, sombras, 30/60 fps, grabación a vídeo, exporta código Three.js | Gemini/OpenAI generan la especificación de escena |
| **Open Montage** | Guion → voz → música (sintetizada, con auto-ducking en Web Audio) → render con subtítulos → `navigator.share()` | Voz OpenAI TTS / ElevenLabs incrustada en el archivo |

Cada resultado se guarda en IndexedDB (galería interna) y aparece el botón flotante **«Enviar a FFmpeg Skill»**. El asistente de chat (botón ✨) orquesta las herramientas con un intérprete local o, en Modo Cloud, con tu LLM.

## Límites conocidos (honestos)

- El render de Canvas/3D/Montage se graba **en tiempo real** con `MediaRecorder` (un vídeo de 20 s tarda 20 s). Mantén la pantalla encendida.
- La voz nativa (Web Speech API) **no puede capturarse** dentro del archivo en ningún navegador: suena en directo durante el render. Para incrustar la voz usa OpenAI TTS o ElevenLabs.
- Sin clave no hay transcripción automática: en modo local se pega un guion y se sincroniza con la voz detectada.
- El estilizado de Animate en vídeo es shader en tiempo real; la IA Fal.ai se aplica a un fotograma (no vídeo completo).
- Replicate no admite llamadas directas desde el navegador (CORS), por eso se usa Fal.ai.
- Safari/iOS: `MediaRecorder` produce MP4; `ctx.filter` no existe, por lo que algunos filtros del respaldo Canvas no se aplican (ffmpeg.wasm sí).
- ffmpeg.wasm pesa ~32 MB (se cachea con el service worker tras la primera carga).

## Estructura

```
src/lib/apiClient.ts           cliente API modular BYOK (Gemini, OpenAI, ElevenLabs, Fal.ai)
src/lib/blocks.ts, blockRender.ts   450 bloques + renderizador Canvas
src/lib/styleGL.ts                  shaders WebGL + extractor de estilo
src/lib/ffmpegRunner.ts, tools41.ts, runTool.ts, canvasFallback.ts, captions.ts
src/lib/scene3d.ts                  motor Three.js + intérprete de prompts
src/lib/audio.ts                    música procedural, auto-ducking, detección de silencios
src/lib/orchestrator.ts, agents.ts  asistente por chat → llamadas a herramientas
src/lib/db.ts, settings.ts          IndexedDB y ajustes BYOK (localStorage)
```
