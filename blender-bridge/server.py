"""AI Video Studio · Blender 3D Render Bridge.

FastAPI + CORS + cola asíncrona de trabajos. Lanza `blender -b --python render_job.py -- job.json`
y expone el progreso por escena y los .mp4 renderizados.
"""
from __future__ import annotations

import asyncio
import json
import os
import re
import shutil
import subprocess
import time
import uuid
from pathlib import Path
from typing import Literal, Optional

import base64

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.responses import Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

HERE = Path(__file__).resolve().parent
import tts_engines as tts
RENDER_JOB = HERE / "render_job.py"
JOBS_DIR = Path(os.environ.get("JOBS_DIR", "/tmp/blender-jobs"))
JOBS_DIR.mkdir(parents=True, exist_ok=True)
KEEP_JOBS = int(os.environ.get("KEEP_JOBS", "20"))
MAX_AGE_S = int(os.environ.get("MAX_JOB_AGE_S", str(6 * 3600)))
PROGRESS_RE = re.compile(r"@@PROGRESS\s+(\{.*\})")


def blender_path() -> Optional[str]:
    """BLENDER_PATH (por defecto /opt/blender/blender) o `blender` del PATH."""
    p = os.environ.get("BLENDER_PATH", "/opt/blender/blender")
    if p and Path(p).exists() and os.access(p, os.X_OK):
        return p
    return shutil.which("blender")


_version_cache: dict = {}


def blender_version(path: str) -> Optional[str]:
    if path in _version_cache:
        return _version_cache[path]
    try:
        out = subprocess.run([path, "--version"], capture_output=True, text=True, timeout=30).stdout
        m = re.search(r"Blender\s+([\d.]+(?:\s*\([^)]*\))?)", out)
        v = m.group(1).strip() if m else (out.strip().splitlines() or ["?"])[0]
        _version_cache[path] = v
        return v
    except Exception:
        return None


# ------------------------------------------------------------------ modelos
class SceneIn(BaseModel):
    index: int = 0
    title: str = ""
    text: str = ""
    durationSeconds: float = Field(4.0, ge=0.5, le=120)
    backdropType: str = ""
    cameraShot: str = "wide_establishing"
    cameraMotion: str = "push_in"
    keyProp: str = ""
    emotion: str = ""
    mood: Optional[str] = None


class RenderRequest(BaseModel):
    resolution: list[int] = Field(default_factory=lambda: [1080, 1920], min_length=2, max_length=2)
    fps: int = Field(30, ge=12, le=60)
    renderEngine: Literal["CYCLES", "BLENDER_EEVEE_NEXT"] = "BLENDER_EEVEE_NEXT"
    samples: int = Field(48, ge=1, le=512)
    mood: str = "upbeat_trivia"
    scenes: list[SceneIn] = Field(..., min_length=1, max_length=40)


class Job:
    def __init__(self, req: RenderRequest):
        self.id = uuid.uuid4().hex[:12]
        self.dir = JOBS_DIR / self.id
        self.dir.mkdir(parents=True, exist_ok=True)
        self.req = req
        self.status = "queued"  # queued | running | done | error | cancelled
        self.error: Optional[str] = None
        self.created = time.time()
        self.proc: Optional[asyncio.subprocess.Process] = None
        self.log: list[str] = []
        self.scenes = [{"index": s.index, "status": "queued", "progress": 0} for s in req.scenes]

    @property
    def progress(self) -> int:
        return int(sum(s["progress"] for s in self.scenes) / max(1, len(self.scenes)))

    def public(self) -> dict:
        return {
            "jobId": self.id, "status": self.status, "progress": self.progress, "error": self.error,
            "scenes": [dict(s, url=f"/jobs/{self.id}/scene/{s['index']}.mp4" if s["status"] == "done" else None) for s in self.scenes],
            "log": self.log[-8:],
        }


JOBS: dict[str, Job] = {}
QUEUE: "asyncio.Queue[Job]" = asyncio.Queue()
app = FastAPI(title="AI Video Studio · Blender Bridge", version="1.0.0")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"], expose_headers=["*"])


@app.middleware("http")
async def _token(request, call_next):  # BRIDGE_TOKEN opcional: protege todo salvo /health y preflight CORS
    tok = os.environ.get("BRIDGE_TOKEN")
    if tok and request.method != "OPTIONS" and request.url.path.startswith("/tts/") and request.headers.get("authorization") != f"Bearer {tok}":
        return Response(status_code=401, content='{"detail":"Token inválido"}', media_type="application/json")
    return await call_next(request)


def cleanup() -> None:
    now = time.time()
    old = sorted((j for j in JOBS.values() if j.status in ("done", "error", "cancelled")), key=lambda j: j.created)
    for j in old:
        if now - j.created > MAX_AGE_S or len(old) > KEEP_JOBS:
            shutil.rmtree(j.dir, ignore_errors=True)
            JOBS.pop(j.id, None)
            old = [x for x in old if x.id != j.id]


async def run_job(job: Job) -> None:
    path = blender_path()
    if not path:
        job.status, job.error = "error", "Blender no encontrado (define BLENDER_PATH)"
        return
    job.status = "running"
    spec = job.req.model_dump()
    spec["outDir"] = str(job.dir)
    (job.dir / "job.json").write_text(json.dumps(spec))
    cmd = [path, "-b", "--python", str(RENDER_JOB), "--", str(job.dir / "job.json")]
    if os.environ.get("USE_XVFB", "1") == "1" and not os.environ.get("DISPLAY") and shutil.which("xvfb-run"):
        cmd = ["xvfb-run", "-a", "-s", "-screen 0 1280x1024x24"] + cmd  # EEVEE necesita un contexto OpenGL
    job.proc = await asyncio.create_subprocess_exec(*cmd, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.STDOUT, cwd=str(HERE))
    assert job.proc.stdout is not None
    async for raw in job.proc.stdout:
        line = raw.decode("utf-8", "replace").rstrip()
        m = PROGRESS_RE.search(line)
        if m:
            try:
                p = json.loads(m.group(1))
                pos = next((k for k, s in enumerate(job.scenes) if s["index"] == p.get("scene")), None)
                if pos is not None:
                    st = job.scenes[pos]
                    if p.get("done"):
                        st.update(status="done", progress=100)
                    else:
                        st.update(status="running", progress=min(99, int(100 * p.get("frame", 0) / max(1, p.get("frames", 1)))))
            except Exception:
                pass
        elif line:
            job.log.append(line[-200:])
            del job.log[:-60]
    rc = await job.proc.wait()
    if job.status == "cancelled":
        return
    missing = [s["index"] for s in job.scenes if not (job.dir / f"scene_{s['index']}.mp4").exists()]
    if rc != 0 or missing:
        job.status = "error"
        job.error = f"Blender terminó con código {rc}" + (f"; faltan escenas {missing}" if missing else "") + (" · " + " | ".join(job.log[-3:]) if job.log else "")
        for s in job.scenes:
            if s["status"] != "done":
                s["status"] = "error"
    else:
        for s in job.scenes:
            s.update(status="done", progress=100)
        job.status = "done"


async def worker() -> None:
    while True:  # un solo trabajo a la vez: la GPU es el cuello de botella
        job = await QUEUE.get()
        try:
            if job.status != "cancelled":
                await run_job(job)
        except Exception as e:  # noqa: BLE001
            job.status, job.error = "error", f"{type(e).__name__}: {e}"
        finally:
            QUEUE.task_done()
            cleanup()


@app.on_event("startup")
async def _start() -> None:
    asyncio.create_task(worker())


# ------------------------------------------------------------------ rutas
@app.get("/health")
def health() -> dict:
    path = blender_path()
    ver = blender_version(path) if path else None
    return {"status": "ok", "blenderDetected": bool(ver), "blenderVersion": ver, "blenderPath": path, "queue": QUEUE.qsize(), "jobs": len(JOBS)}


@app.post("/render-storyboard")
async def render_storyboard(req: RenderRequest) -> dict:
    if not blender_path():
        raise HTTPException(503, "Blender no está disponible en el servidor (BLENDER_PATH)")
    w, h = req.resolution
    if not (64 <= w <= 3840 and 64 <= h <= 3840):
        raise HTTPException(422, "resolution fuera de rango")
    job = Job(req)
    JOBS[job.id] = job
    await QUEUE.put(job)
    return {"jobId": job.id, "status": job.status, "scenes": len(req.scenes)}


def _job(job_id: str) -> Job:
    j = JOBS.get(job_id)
    if not j:
        raise HTTPException(404, "Trabajo no encontrado (puede haber caducado)")
    return j


@app.get("/jobs/{job_id}")
def job_status(job_id: str) -> dict:
    return _job(job_id).public()


@app.get("/jobs/{job_id}/scene/{scene_index}.mp4")
def job_scene(job_id: str, scene_index: int):
    j = _job(job_id)
    f = j.dir / f"scene_{scene_index}.mp4"
    st = next((s for s in j.scenes if s["index"] == scene_index), None)
    if not st:
        raise HTTPException(404, "Escena inexistente")
    if st["status"] != "done" or not f.exists():
        raise HTTPException(409, "La escena aún no está renderizada")
    return FileResponse(f, media_type="video/mp4", filename=f.name)


@app.post("/jobs/{job_id}/cancel")
async def job_cancel(job_id: str) -> dict:
    j = _job(job_id)
    if j.status in ("queued", "running"):
        j.status = "cancelled"
        if j.proc and j.proc.returncode is None:
            j.proc.kill()
    return j.public()


# ------------------------------------------------------------------ TTS de código abierto
class TTSRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=4000)
    voice: str = ""
    speed: float = Field(1.0, ge=0.5, le=2.0)
    tone: str = ""
    instruction: str = ""
    exaggeration: float = Field(0.5, ge=0.0, le=2.0)
    cfgWeight: float = Field(0.5, ge=0.0, le=1.0)
    referenceVoice: Optional[str] = None
    language: str = "es"
    sampleRate: int = 24000


@app.get("/tts/engines")
def tts_engines() -> dict:
    return tts.engines_status()


@app.get("/tts/voices")
def tts_voices() -> dict:
    return {"voices": sorted(p.name for p in tts.VOICES_DIR.iterdir() if p.suffix.lower() in (".wav", ".mp3", ".flac", ".ogg", ".m4a"))}


@app.post("/tts/upload-voice")
async def tts_upload(file: UploadFile = File(...), name: str = Form("")) -> dict:
    ext = Path(file.filename or "voz.wav").suffix.lower()
    if ext not in (".wav", ".mp3", ".flac", ".ogg", ".m4a"):
        raise HTTPException(422, "Formato no soportado (usa .wav o .mp3)")
    data = await file.read()
    if not 1000 < len(data) < 25 * 1024 * 1024:
        raise HTTPException(422, "Muestra de voz fuera de rango (máx. 25 MB)")
    fn = tts.safe_name(name or file.filename or "voz") + ext
    (tts.VOICES_DIR / fn).write_bytes(data)
    return {"name": fn, "bytes": len(data)}


class UploadB64(BaseModel):
    name: str = "voz.wav"
    dataBase64: str


@app.post("/tts/upload-voice-b64")
def tts_upload_b64(req: UploadB64) -> dict:  # variante JSON para el cliente Android (sin multipart)
    ext = Path(req.name).suffix.lower() or ".wav"
    if ext not in (".wav", ".mp3", ".flac", ".ogg", ".m4a"):
        raise HTTPException(422, "Formato no soportado (usa .wav o .mp3)")
    data = base64.b64decode(req.dataBase64)
    if not 1000 < len(data) < 25 * 1024 * 1024:
        raise HTTPException(422, "Muestra de voz fuera de rango (máx. 25 MB)")
    fn = tts.safe_name(req.name) + ext
    (tts.VOICES_DIR / fn).write_bytes(data)
    return {"name": fn, "bytes": len(data)}


@app.post("/tts/{engine}")
async def tts_route(engine: str, req: TTSRequest) -> Response:
    if engine not in tts.ENGINES:
        raise HTTPException(404, f"Motor TTS desconocido: {engine}")
    loop = asyncio.get_running_loop()
    try:
        wav = await loop.run_in_executor(None, lambda: tts.synthesize(engine, **req.model_dump()))
    except tts.TTSUnavailable as e:
        raise HTTPException(503, str(e))
    except Exception as e:  # noqa: BLE001
        raise HTTPException(500, f"{engine}: {type(e).__name__}: {e}")
    return Response(content=wav, media_type="audio/wav", headers={"X-TTS-Engine": engine})
