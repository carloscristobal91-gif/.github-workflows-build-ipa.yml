# IG Agent Studio

PWA mobile-first: agente autónomo de crecimiento en Instagram (Next.js 15 App Router + TypeScript + Tailwind + Supabase).

## Arranque rápido (modo local + demo, sin configurar nada)
```bash
npm install
npm run dev        # http://localhost:3000
```
Sin variables de entorno la app guarda en `localStorage` y el agente usa generadores demo deterministas.

## Producción con Supabase + IA
1. En Supabase > SQL Editor ejecuta `supabase/schema.sql` (5 tablas + RLS).
2. Copia `.env.example` a `.env.local` y rellena `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `AI_PROVIDER` (`gemini|openai|anthropic`) y `AI_API_KEY` (solo servidor).
3. `npm run build:web && npm start` (servidor Node con `/api/agent`). Sin `AI_API_KEY` el agente vuelve a modo demo.

## Arquitectura
- `src/app/api/agent/route.ts`: endpoint único. Valida el JWT, carga `brand_profiles` + últimos 3 de `content_library`/`account_audits` (con RLS) e inyecta ese contexto en el prompt. `skill: "pipeline"` responde en streaming NDJSON.
- `src/lib/ai/`: `providers.ts` (Gemini/OpenAI/Anthropic), `prompts.ts`, `demo.ts`, `agent.ts` (pipeline: reel → hook < 8 se reescribe con `HOOK_FORMULAS` → humanizador → caption), `humanize.ts`, `rubric.ts` (12 criterios = 100 pts).
- `src/data/hookFormulas.ts`: las 26 fórmulas.
- `src/lib/outliers.ts`: mediana por cuenta y ratio calculados en código.
- `src/lib/store.ts`: capa de datos Supabase / localStorage.
- `public/manifest.json`, `public/sw.js`: instalable en iOS y Android (el service worker solo se registra en producción).

## APK de Android (Capacitor)
- `npm run build` genera la web estática en `out/` (`output: 'export'`). Las rutas API no se exportan: el script `scripts/build-static.mjs` las aparta durante el build y las restaura.
- **Backend del agente:** define `NEXT_PUBLIC_API_BASE_URL` (p. ej. tu despliegue `build:web` en Vercel) y la APK llamará a `${BASE}/api/agent` (CORS ya habilitado). Sin esa variable, la APK ejecuta el agente **embebido en modo demo** dentro del dispositivo.
- `npx cap sync android` copia `out/` al proyecto `android/`; `cd android && ./gradlew assembleDebug` genera `app-debug.apk` (requiere JDK 21 y Android SDK).
- **CI:** `.github/workflows/build-apk.yml` compila la APK en cada push y la sube como artifact (pestaña Actions). Variables opcionales en el repo: `NEXT_PUBLIC_API_BASE_URL`, `NEXT_PUBLIC_SUPABASE_URL` (variables) y `NEXT_PUBLIC_SUPABASE_ANON_KEY` (secret).
- En Vercel usa como comando de build `npm run build:web`.

## 🎬 Estudio de Vídeo / Reels (Crear → Estudio de Vídeo / Reels)

Motor de vídeo integrado desde la rama `claude/ai-video-studio-mobile-ysbuk0` (v32) en `src/features/video-studio/`:

- **Modos visuales:** Mixto (híbrido), Claude Editorial, Infografía & Diagramas, Personajes Animados, Fotonovela, Realista / Stock, Frutinovela y Blender 3D remoto (`blender-bridge/`).
- **Voz:** Gemini TTS, Kokoro, Qwen3-TTS, Chatterbox, TTSOpen y voz nativa de Android + selector «🎭 Tono / Actuación de voz».
- **Historia:** Completo vs Por capítulos, Cierre interactivo, música temática con auto-ducking y SFX, sincronía con `decodeAudioData`, export MP4 determinista (`mp4-muxer` / WebCodecs) y **Guardar en galería** (MediaStore, plugin `VideoExport`).
- **Conexión con las skills:** «🎬 Montar Reel con IA» (Guionista de Reels, Detector de Outliers, flujo 1-Click y Biblioteca) vuelca hook, desarrollo, texto en pantalla, beat sheet y segundos objetivo + Memoria de Marca (nicho, público, tono, palabras prohibidas) en el storyboard. Desde el Planificador, «Abrir en Estudio de Vídeo» permite adjuntar el `.mp4` y su Copy & SEO al día.
- **Ajustes unificados** (Ajustes de Motor IA): claves Gemini / OpenAI / Anthropic y URLs de los puentes Blender / TTS; el Estudio las lee de ahí.
- Plugins nativos: `VideoExportPlugin`, `NativeTtsPlugin`, `NativeSpeechPlugin` (`android/app/src/main/java/com/igagent/studio/`).

### VoiceStudio (voz local / clonación)
Ajustes → Motores de Voz → *VoiceStudio (Servidor Local / Docker)*: URL (`http://IP:3900`), PIN/API key fuera de localhost, «Probar conexión y sincronizar voces» (`GET /v1/audio/voices`, cacheado en localStorage) y «Subir muestra» (`POST /profiles`). En el Paso 3 del Estudio aparece el motor «🎙️ VoiceStudio (Local / Clonación)»; si el servidor no responde se usa Gemini/Kokoro con un aviso.

### Kokoro TTS local (v11)
Kokoro corre 100 % en el WebView con `kokoro-js` (ONNX Runtime Web / WASM, `q8`). El modelo (~90 MB) se descarga la primera vez desde Hugging Face y queda en CacheStorage; el runtime WASM va empaquetado (`public/ort/`, copiado por `scripts/build-static.mjs`). kokoro-js solo fonemiza inglés, así que el español usa `lib/esPhonemes.ts` (reglas propias) + `generate_from_ids()`. El servidor Kokoro externo solo se usa si rellenas «Servidor Kokoro propio».

**v12:** Kokoro corre en un Web Worker (`lib/kokoro.worker.ts`): descarga, compilación WASM e inferencia fuera del hilo de la UI. Con 25 s sin avance (60 s en la compilación) se aborta y se usa Gemini / voz de Android. La vista previa a 60 fps se pausa durante la inicialización (`lib/busy.ts`). Se mantiene `q8` (92 MB): `q4` pesa 305 MB.

### ⚡ Explicativo Viral (v13)
Modo visual `explainer_viral` (`renderers/explainerMotionRenderer.ts`, `lib/explainer.ts`): pegatinas neo-brutalistas, mundos (`dark_spotlight`/`yellow_pop`/`offwhite_grid`), props vectoriales (tarjetas que se reordenan, podio, lupa, camino, antes/ahora), mascota, whip-wipe de 180 ms, karaoke palabra a palabra y SFX `pop`. Tipografías (Montserrat 900, Anton, Plus Jakarta Sans 800) empaquetadas con `@fontsource`. «Montar Reel con IA» lo activa por defecto.

## v14 — Nano Banana + clips de Gemini Pro / Flow
- Modo visual **🍌 Nano Banana (Imágenes IA 9:16)**: `gemini-2.5-flash-image` con tu clave de Gemini (Ajustes · BYOK), `responseModalities: ["IMAGE"]`, `aspectRatio 9:16`. Ken Burns + subtítulos karaoke + voz + música. Nunca llama a Veo. Si tu clave no tiene cuota gratuita de imágenes, se avisa y se usan gráficos locales.
- Paso 2: **📋 Copiar prompts 9:16 para Gemini Pro** (con la memoria de marca) y **🎬 Adjuntar clip/imagen** por escena (el vídeo se recorta/repite a la duración de la locución). Los adjuntos viven en memoria: tras recargar la app hay que volver a adjuntarlos.

## v15 — Guardia de red saliente
`src/utils/outboundNetworkGuard.ts` intercepta `fetch`, `XMLHttpRequest` y `CapacitorHttp`: lo local pasa en silencio y cualquier dominio externo queda en pausa hasta confirmar en `NetworkConsentModal` (Permitir / Bloquear / permitir dominio en la sesión, solo en RAM). Ajustes → «Control de Privacidad y Llamadas Externas»: Modo 100% Offline Estricto, registro de sesión y FLAG_SECURE opcional (apagado por defecto). Límite: los Workers y las etiquetas `<img>/<video>` externas no pasan por el interceptor (Kokoro pide permiso antes de descargar con `guardedAccess`).

## v16 — Capa zero-trust (seguridad y privacidad)
- **Android**: `network_security_config.xml` (sin tráfico en claro, solo CA del sistema), `usesCleartextTraffic=false`, `allowBackup=false`, permiso CAMERA retirado y permisos sensibles bloqueados con `tools:node="remove"`. FLAG_SECURE sigue apagado por defecto.
- **`src/security/runtimeFirewall.ts`**: se instala al evaluar el módulo (antes de hidratar React) y envuelve y bloquea `fetch`, `XMLHttpRequest`, `sendBeacon`, `WebSocket` y `CapacitorHttp`. Dominios fuera de `approvedDomains.json` → rechazo inmediato; los aprobados piden confirmación con el contenido ya anonimizado (`piiAnonymizer.ts`). Consola sanitizada en producción.
- **`src/security/localVault.ts`**: AES-GCM 256 para localStorage, Preferences e IndexedDB; PIN opcional; modo discreto 👁️; borrado de pánico en Ajustes. Archivos subidos solo en RAM con `AnonymizationPreviewModal`.
- **`scripts/privacy-audit.mjs`**: forma parte de `npm run build`; falla ante URLs no aprobadas, SDK de telemetría o secretos.

## v17 — Historia Híbrida (imágenes reales + monigotes)
Modo `📖 Historia Híbrida`: el guion se parte en escenas de 3-5 s con `emotionTone` (hook/nostalgia/tension/resolution), `visualType` (`real_media` | `doodle_illustration`), `mediaQuery` e `imagePrompt` (la **Style Bible** del preset —Pizarra oscura, Papel cálido, Neón— se inyecta sola). Los monigotes se dibujan en Canvas 2D (gratis, sin red) o con Nano Banana. Cada escena admite foto/clip propio. Vista previa 9:16 con línea de tiempo, subtítulos palabra a palabra y onda de la locución. «Exportar bundle» genera un ZIP con `timeline.json`, `assets/`, `voice/`, `captions.srt`, `render.sh` (FFmpeg) y una plantilla Remotion.

## v18 — Endurecimiento tras la auditoría
CSP estricta inyectada en cada HTML de `out/` (`scripts/inject-csp.mjs`: scripts en línea por hash SHA-256, `connect-src` desde `approvedDomains.json`), WebView sin depuración remota, `FileProvider` limitado a la caché, `dataExtractionRules`, PIN nuevo de 6-12 dígitos y borrado de exportes temporales (a los 5 min y en el siguiente arranque).
