# AI Video Studio · Blender 3D Render Bridge

Servidor FastAPI que renderiza storyboards en 3D con Blender 4.2 (Cycles OptiX/CUDA o EEVEE Next) y devuelve un `.mp4` vertical por escena.

## Despliegue (RunPod, Vast.ai, Modal, VPS con GPU NVIDIA…)
```bash
docker run --gpus all -p 8000:8000 TU_USUARIO/ai-video-studio-blender:latest
```
En RunPod expón el puerto 8000 y copia la URL `https://xxxx-8000.proxy.runpod.net` en la app: **Ajustes → Puente Blender 3D**.

## API
| Ruta | Descripción |
|------|-------------|
| `GET /health` | `{status, blenderDetected, blenderVersion}` |
| `POST /render-storyboard` | `{resolution:[1080,1920], fps:30, renderEngine:"CYCLES"\|"BLENDER_EEVEE_NEXT", mood, scenes:[{index,durationSeconds,backdropType,cameraShot,cameraMotion,keyProp,emotion}]}` → `{jobId}` |
| `GET /jobs/{jobId}` | estado, progreso global y por escena (0–100) |
| `GET /jobs/{jobId}/scene/{n}.mp4` | clip renderizado |
| `POST /jobs/{jobId}/cancel` | cancela el trabajo |

Cada escena dura `ceil(durationSeconds × fps)` fotogramas: coincide 1:1 con el audio TTS decodificado en la app.

## Plantillas opcionales
Coloca `templates/<backdropType>.blend` (p. ej. `hacienda_candlelit_hall.blend`) y se usará como decorado en lugar del procedural.

## Uso manual (sin servidor)
`blender -b --python render_job.py -- job.json` (la app exporta `job.json` y `render_job.py` con «📦 Exportar paquete»).

## Variables
`BLENDER_PATH` (por defecto `/opt/blender/blender`), `JOBS_DIR`, `KEEP_JOBS`, `USE_XVFB=1` (EEVEE usa Xvfb si no hay `DISPLAY`).

## TTS de código abierto (`/tts/*`)
`POST /tts/{kokoro|qwen3|chatterbox|ttsopen}` con `{text, voice, speed, tone, instruction, exaggeration, cfgWeight, referenceVoice, language, sampleRate: 24000|44100}` → `audio/wav`.
`GET /tts/engines` (estado), `GET /tts/voices`, `POST /tts/upload-voice` (multipart `.wav/.mp3` para clonar con Qwen3-TTS y Chatterbox) y `POST /tts/upload-voice-b64` (JSON, usado por la app).
Los modelos se cargan la primera vez que se usan (GPU si hay). Imagen con motores: `docker build --build-arg TTS=1 …` (tag `latest-tts`). `TTSOPEN_URL`/`TTSOPEN_KEY` apuntan al endpoint gratuito compatible OpenAI; `BRIDGE_TOKEN` protege `/tts/*`.
