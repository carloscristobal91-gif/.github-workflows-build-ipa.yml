# AI Video Studio · Blender 3D Render Bridge (GPU, headless)
FROM nvidia/cudagl:11.4.2-base-ubuntu20.04

ENV DEBIAN_FRONTEND=noninteractive \
    NVIDIA_DRIVER_CAPABILITIES=compute,utility,graphics,video,display \
    BLENDER_PATH=/opt/blender/blender \
    PYTHONUNBUFFERED=1

RUN apt-get update && apt-get install -y --no-install-recommends \
      libxrender1 libxi6 libxkbcommon0 libsm6 libice6 libxxf86vm1 libxfixes3 \
      libgl1 libegl1 libglu1-mesa libfontconfig1 ffmpeg \
      xvfb xauth wget xz-utils ca-certificates software-properties-common espeak-ng libsndfile1 \
    && add-apt-repository -y ppa:deadsnakes/ppa && apt-get update \
    && apt-get install -y --no-install-recommends python3.11 python3.11-venv python3.11-distutils \
    && rm -rf /var/lib/apt/lists/*
# Python 3.11 propio (los motores TTS lo necesitan); Blender usa su Python interno
RUN python3.11 -m venv /opt/venv
ENV PATH=/opt/venv/bin:$PATH

ARG BLENDER_VERSION=4.2.3
RUN mkdir -p /opt/blender \
    && wget -q "https://download.blender.org/release/Blender4.2/blender-${BLENDER_VERSION}-linux-x64.tar.xz" -O /tmp/blender.tar.xz \
    && tar -xJf /tmp/blender.tar.xz -C /opt/blender --strip-components=1 \
    && rm /tmp/blender.tar.xz \
    && /opt/blender/blender --version | head -1

WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -U pip && pip install --no-cache-dir -r requirements.txt
# TTS=1 añade Kokoro, Qwen3-TTS y Chatterbox (PyTorch CUDA 11.8); los modelos se descargan al primer uso
ARG TTS=0
COPY requirements-tts.txt .
RUN if [ "$TTS" = "1" ]; then pip install --no-cache-dir torch --index-url https://download.pytorch.org/whl/cu118 && pip install --no-cache-dir -r requirements-tts.txt; fi
COPY . .
ENV VOICES_DIR=/data/voices HF_HOME=/data/hf
VOLUME ["/data"]

EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=10s --start-period=20s --retries=3 \
  CMD python -c "import urllib.request,sys; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:8000/health', timeout=8).status == 200 else 1)"

CMD ["uvicorn", "server:app", "--host", "0.0.0.0", "--port", "8000"]
