export type ToolId = 'hyperframes' | 'animate' | 'ffmpeg' | 'studio3d' | 'montage';
export type Aspect = '9:16' | '16:9' | '1:1';
export const ASPECTS: Record<Aspect, { w: number; h: number }> = {
  '9:16': { w: 720, h: 1280 },
  '16:9': { w: 1280, h: 720 },
  '1:1': { w: 960, h: 960 },
};

export interface VideoItem {
  id: string;
  name: string;
  source: ToolId | 'upload';
  blob: Blob;
  mime: string;
  kind: 'video' | 'audio' | 'image' | 'text';
  duration?: number;
  createdAt: number;
  thumb?: string;
  cmd?: string;
  /** MIME completo de la grabación (códecs) y tipo de pista de audio */
  codec?: string;
  audio?: 'mix' | 'silent' | 'source';
  width?: number;
  height?: number;
}

export interface StyleParams {
  palette: [number, number, number][];
  contrast: number;
  edge: number;
  saturation: number;
}
export interface CustomStyle {
  id: string;
  name: string;
  params: StyleParams;
  createdAt: number;
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
export const ext = (mime: string) =>
  mime.includes('mp4') ? 'mp4' : mime.includes('webm') ? 'webm' : mime.includes('gif') ? 'gif' : mime.includes('mpeg') ? 'mp3' : mime.includes('jpeg') ? 'jpg' : mime.includes('text') ? 'srt' : 'bin';
