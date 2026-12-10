// Registro de operaciones que cada herramienta expone al asistente orquestador (estilo "tool calls").
export type AgentOp = (args: any) => Promise<string | void> | string | void;
const reg: Record<string, Record<string, AgentOp>> = {};
export const registerAgent = (tool: string, ops: Record<string, AgentOp>) => { reg[tool] = ops; };
export async function callAgent(tool: string, op: string, args: any): Promise<string> {
  const f = reg[tool]?.[op];
  if (!f) throw new Error(`Operación desconocida: ${tool}.${op}`);
  return String((await f(args)) ?? 'ok');
}
export const agentCatalog = `Herramientas disponibles (usa exactamente estos nombres):
- hyperframes.generate {prompt:string, aspect?:"9:16"|"16:9"|"1:1"}: compone un vídeo con bloques (intros, texto, lower thirds, redes, CTA…) 
- hyperframes.export {}: renderiza y guarda el vídeo de Hyperframes
- animate.apply {style: 0-6 (0 Papel recortado,1 Pixel Art,2 Acuarela,3 Cómic,4 Boceto,5 Anime retro,6 Neón Cyberpunk), intensity?:0-100}: aplica estilo en vivo; animate.render {}: renderiza y guarda
- ffmpeg.run {tool:string, params?:object}: ids: silence, trim(start,end), subs-auto(style 0-4,text), slow, fast, timelapse, gif, fmt-916, fmt-11, fmt-169, compress, bw, sepia, mute, loudnorm, extract-audio, res-720, reverse, loop, watermark(text), title(text), rotate, blur, vignette, sharpen, denoise, echo, to-mp4
- studio3d.generate {prompt:string}: construye una escena 3D; studio3d.record {seconds?:number}: graba la escena a vídeo
- montage.autopilot {idea:string}: guion + voz + música + render completo
- nav.goto {tab:"hyperframes"|"animate"|"ffmpeg"|"studio3d"|"montage"}`;
(window as any).__avs = { callAgent };
