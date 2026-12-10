"""Motores TTS de código abierto para AI Video Studio (carga perezosa, GPU si existe, salida WAV).

Cada motor se importa y carga SOLO la primera vez que se usa. Si el paquete no está instalado se devuelve
un error claro (503) con la instrucción de instalación, sin romper el resto del servidor.
"""
from __future__ import annotations

import importlib.util
import io
import json
import os
import re
import threading
import urllib.request
import wave
from pathlib import Path
from typing import Any, Optional

import numpy as np

VOICES_DIR = Path(os.environ.get("VOICES_DIR", "/tmp/tts-voices"))
VOICES_DIR.mkdir(parents=True, exist_ok=True)
LOCK = threading.Lock()  # una síntesis a la vez: la GPU/CPU es el cuello de botella
_models: dict[str, Any] = {}


class TTSUnavailable(RuntimeError):
    pass


def _device() -> str:
    try:
        import torch  # noqa: WPS433

        return "cuda" if torch.cuda.is_available() else ("mps" if getattr(torch.backends, "mps", None) and torch.backends.mps.is_available() else "cpu")
    except Exception:  # noqa: BLE001
        return "cpu"


def _has(mod: str) -> bool:
    try:
        return importlib.util.find_spec(mod) is not None
    except Exception:  # noqa: BLE001
        return False


def engines_status() -> dict:
    return {
        "device": _device() if _has("torch") else "sin torch",
        "kokoro": {"installed": _has("kokoro"), "loaded": "kokoro" in _models, "voices": ["ef_dora", "em_alex", "em_santa"], "install": "pip install kokoro soundfile  (+ apt-get install espeak-ng)"},
        "qwen3": {"installed": _has("qwen_tts"), "loaded": "qwen3" in _models, "install": "pip install -U qwen-tts"},
        "chatterbox": {"installed": _has("chatterbox"), "loaded": "chatterbox" in _models, "install": "pip install chatterbox-tts"},
        "ttsopen": {"installed": True, "configured": bool(os.environ.get("TTSOPEN_URL")), "install": "define TTSOPEN_URL (y TTSOPEN_KEY) con un endpoint compatible OpenAI /v1/audio/speech"},
    }


# ------------------------------------------------------------------ WAV
def to_wav(samples: np.ndarray, sr: int, out_sr: Optional[int] = None) -> bytes:
    """float32/float64 mono (-1..1) → WAV PCM16, remuestreando a `out_sr` (24000 o 44100) si se pide."""
    x = np.asarray(samples, dtype=np.float32).reshape(-1)
    if out_sr and out_sr != sr:
        n = int(round(len(x) * out_sr / sr))
        x = np.interp(np.linspace(0, len(x) - 1, n), np.arange(len(x)), x).astype(np.float32)
        sr = out_sr
    pcm = (np.clip(x, -1, 1) * 32767).astype("<i2").tobytes()
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(sr)
        w.writeframes(pcm)
    return buf.getvalue()


def _np(a: Any) -> np.ndarray:
    try:
        import torch  # noqa: WPS433

        if isinstance(a, torch.Tensor):
            return a.detach().float().cpu().numpy().reshape(-1)
    except Exception:  # noqa: BLE001
        pass
    return np.asarray(a, dtype=np.float32).reshape(-1)


def ref_path(name: Optional[str]) -> Optional[str]:
    if not name:
        return None
    p = VOICES_DIR / Path(name).name
    return str(p) if p.exists() else None


# ------------------------------------------------------------------ Kokoro (24 kHz, es: ef_dora / em_alex / em_santa)
def kokoro(text: str, voice: str = "ef_dora", speed: float = 1.0, **_: Any) -> tuple[np.ndarray, int]:
    if not _has("kokoro"):
        raise TTSUnavailable("Kokoro no está instalado en el servidor: pip install kokoro soundfile (y espeak-ng)")
    with LOCK:
        if "kokoro" not in _models:
            from kokoro import KPipeline  # type: ignore

            _models["kokoro"] = KPipeline(lang_code="e", device=_device() if _device() != "mps" else "cpu")  # 'e' = español
        pipe = _models["kokoro"]
        parts = [_np(a) for _, _, a in pipe(text, voice=voice or "ef_dora", speed=max(0.5, min(2.0, speed)))]
    if not parts:
        raise RuntimeError("Kokoro no generó audio")
    return np.concatenate(parts), 24000


# ------------------------------------------------------------------ Chatterbox (Resemble AI): exaggeration + cfg_weight + clonación
def chatterbox(text: str, exaggeration: float = 0.5, cfgWeight: float = 0.5, referenceVoice: Optional[str] = None, language: str = "es", **_: Any) -> tuple[np.ndarray, int]:
    if not _has("chatterbox"):
        raise TTSUnavailable("Chatterbox no está instalado en el servidor: pip install chatterbox-tts")
    with LOCK:
        if "chatterbox" not in _models:
            dev = _device()
            try:  # versión multilingüe (incluye español) si está disponible
                from chatterbox.mtl_tts import ChatterboxMultilingualTTS  # type: ignore

                _models["chatterbox"] = ("mtl", ChatterboxMultilingualTTS.from_pretrained(device=dev))
            except Exception:  # noqa: BLE001
                from chatterbox.tts import ChatterboxTTS  # type: ignore

                _models["chatterbox"] = ("en", ChatterboxTTS.from_pretrained(device=dev))
        kind, m = _models["chatterbox"]
        kw: dict[str, Any] = dict(exaggeration=float(max(0.25, min(2.0, exaggeration))), cfg_weight=float(max(0.0, min(1.0, cfgWeight))))
        rp = ref_path(referenceVoice)
        if rp:
            kw["audio_prompt_path"] = rp
        if kind == "mtl":
            kw["language_id"] = language or "es"
        wav = m.generate(text, **kw)
    return _np(wav), int(getattr(m, "sr", 24000))


# ------------------------------------------------------------------ Qwen3-TTS (instrucciones de actuación + clonación)
def qwen3(text: str, instruction: str = "", voice: str = "", referenceVoice: Optional[str] = None, language: str = "Spanish", **_: Any) -> tuple[np.ndarray, int]:
    if not _has("qwen_tts"):
        raise TTSUnavailable("Qwen3-TTS no está instalado en el servidor: pip install -U qwen-tts")
    import torch  # type: ignore

    with LOCK:
        rp = ref_path(referenceVoice)
        key = "qwen3-clone" if rp else "qwen3"
        if key not in _models:
            from qwen_tts import Qwen3TTSModel  # type: ignore

            repo = os.environ.get("QWEN3_REPO_CLONE" if rp else "QWEN3_REPO", "Qwen/Qwen3-TTS-12Hz-1.7B-Base" if rp else "Qwen/Qwen3-TTS-12Hz-1.7B-CustomVoice")
            dev = _device()
            _models[key] = Qwen3TTSModel.from_pretrained(repo, device_map="cuda:0" if dev == "cuda" else "cpu", dtype=torch.bfloat16 if dev == "cuda" else torch.float32)
        m = _models[key]
        lang = {"es": "Spanish", "en": "English", "pt": "Portuguese", "fr": "French"}.get(language, language)
        if rp:
            wavs, sr = m.generate_voice_clone(text=text, language=lang, ref_audio=rp, ref_text=os.environ.get("QWEN3_REF_TEXT") or None, x_vector_only_mode=True)
        else:
            wavs, sr = m.generate_custom_voice(text=text, language=lang, speaker=voice or os.environ.get("QWEN3_SPEAKER", "Vivian"), instruct=instruction or None)
    return _np(wavs[0] if isinstance(wavs, (list, tuple)) else wavs), int(sr)


# ------------------------------------------------------------------ TTSOpen: proxy a un endpoint gratuito compatible OpenAI
def ttsopen(text: str, voice: str = "alloy", speed: float = 1.0, **_: Any) -> tuple[np.ndarray, int]:
    base = os.environ.get("TTSOPEN_URL", "").strip().rstrip("/")
    if not base:
        raise TTSUnavailable("TTSOpen sin configurar: define TTSOPEN_URL (endpoint compatible OpenAI /v1/audio/speech) en el servidor")
    url = base if "/audio/speech" in base else base + ("/audio/speech" if base.endswith("/v1") else "/v1/audio/speech")
    headers = {"Content-Type": "application/json"}
    if os.environ.get("TTSOPEN_KEY"):
        headers["Authorization"] = "Bearer " + os.environ["TTSOPEN_KEY"]
    body = json.dumps({"model": os.environ.get("TTSOPEN_MODEL", "tts-1"), "input": text, "voice": voice or "alloy", "speed": speed, "response_format": "wav"}).encode()
    with urllib.request.urlopen(urllib.request.Request(url, data=body, headers=headers, method="POST"), timeout=120) as r:
        data = r.read()
    with wave.open(io.BytesIO(data)) as w:  # el upstream devuelve WAV PCM16
        sr, n, ch = w.getframerate(), w.getnframes(), w.getnchannels()
        a = np.frombuffer(w.readframes(n), dtype="<i2").astype(np.float32) / 32768.0
        if ch > 1:
            a = a.reshape(-1, ch).mean(axis=1)
    return a, sr


ENGINES = {"kokoro": kokoro, "chatterbox": chatterbox, "qwen3": qwen3, "ttsopen": ttsopen}


def synthesize(engine: str, **kw: Any) -> bytes:
    if engine not in ENGINES:
        raise KeyError(engine)
    samples, sr = ENGINES[engine](**kw)
    out_sr = kw.get("sampleRate")
    return to_wav(samples, sr, int(out_sr) if out_sr in (24000, 44100) else None)


def safe_name(name: str) -> str:
    stem = re.sub(r"[^A-Za-z0-9._-]+", "_", Path(name).stem)[:40] or "voz"
    return stem
