"use client";
import { blobToBase64 } from "./native";
import type { LLMImage } from "./ai/providers";
import { confirmUpload } from "@/security/ramFile";

/** Reduce y comprime una imagen (máx. `maxDim` px, JPEG) para enviarla al LLM sin pasar de unos cientos de KB. */
export async function fileToLLMImage(file: File, maxDim = 1600, quality = 0.82): Promise<LLMImage> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, maxDim / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close?.();
  const blob: Blob = await new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("No se pudo procesar la imagen"))), "image/jpeg", quality));
  return { mime: "image/jpeg", data: await blobToBase64(blob) };
}

export async function filesToLLMImages(files: FileList | File[], max = 4): Promise<LLMImage[]> {
  const list = Array.from(files).slice(0, max); const imgs = await Promise.all(list.map((f) => fileToLLMImage(f))); // recompresión en RAM ⇒ sin EXIF/GPS
  const ok = await confirmUpload({ title: "Capturas de pantalla", items: imgs.map((im, k) => ({ name: list[k].name, thumb: `data:${im.mime};base64,${im.data}`, note: `${(im.data.length * 0.75 / 1024).toFixed(0)} KB · JPEG recomprimido` })), notes: ["Metadatos EXIF, GPS, modelo de cámara y miniaturas incrustadas eliminados", "Procesado solo en memoria; no se guarda ninguna copia", "Revisa que la captura no muestre datos personales de terceros"] });
  if (!ok) throw new Error("Subida cancelada");
  return imgs;
}

/** Graba audio con MediaRecorder. `stop()` devuelve el blob y su MIME. */
export class VoiceRecorder {
  private rec: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private stream: MediaStream | null = null;

  static supported() {
    return typeof navigator !== "undefined" && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== "undefined";
  }

  async start() {
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    const mime = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"].find((m) => MediaRecorder.isTypeSupported?.(m));
    this.rec = new MediaRecorder(this.stream, mime ? { mimeType: mime } : undefined);
    this.chunks = [];
    this.rec.ondataavailable = (e) => e.data.size && this.chunks.push(e.data);
    this.rec.start(250);
  }

  stop(): Promise<{ blob: Blob; mime: string }> {
    return new Promise((resolve, reject) => {
      if (!this.rec) return reject(new Error("No hay grabación activa"));
      const rec = this.rec;
      rec.onstop = () => {
        this.stream?.getTracks().forEach((t) => t.stop());
        const mime = rec.mimeType || "audio/webm";
        resolve({ blob: new Blob(this.chunks, { type: mime }), mime });
      };
      rec.stop();
    });
  }

  cancel() {
    try { this.rec?.stop(); } catch { /* */ }
    this.stream?.getTracks().forEach((t) => t.stop());
  }
}
