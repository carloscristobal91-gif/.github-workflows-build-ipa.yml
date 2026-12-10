import type { StyleParams } from '../types';

export const STYLES = [
  { id: 0, name: 'Papel recortado', emoji: '✂️', grad: 'from-amber-300 to-rose-400' },
  { id: 1, name: 'Pixel Art', emoji: '👾', grad: 'from-emerald-400 to-cyan-500' },
  { id: 2, name: 'Acuarela', emoji: '🎨', grad: 'from-sky-300 to-fuchsia-300' },
  { id: 3, name: 'Cómic / Cel-Shading', emoji: '💥', grad: 'from-yellow-300 to-red-500' },
  { id: 4, name: 'Boceto a lápiz', emoji: '✏️', grad: 'from-zinc-200 to-zinc-500' },
  { id: 5, name: 'Anime retro', emoji: '🌸', grad: 'from-pink-300 to-indigo-400' },
  { id: 6, name: 'Neón Cyberpunk', emoji: '🌃', grad: 'from-fuchsia-500 to-cyan-400' },
] as const;
export const STYLE_PROMPTS = [
  'paper cutout collage art style, layered flat paper shapes with soft shadows',
  'pixel art, 16-bit retro game style, limited palette',
  'soft watercolor painting, wet edges, paper texture',
  'comic book cel-shading, bold ink outlines, halftone dots',
  'pencil sketch drawing, crosshatching on white paper',
  '90s retro anime cel animation style, soft grain',
  'neon cyberpunk vector art, glowing magenta and cyan outlines on dark city night',
];

const VS = `attribute vec2 p; varying vec2 uv; void main(){ uv=p*0.5+0.5; uv.y=1.0-uv.y; gl_Position=vec4(p,0.,1.); }`;
const FS = `precision highp float;
varying vec2 uv; uniform sampler2D tex; uniform vec2 res; uniform float time; uniform int style; uniform float amount;
uniform vec3 pal[6]; uniform int palN; uniform float cContrast; uniform float cEdge; uniform float cSat; uniform float film;
float lum(vec3 c){ return dot(c, vec3(.299,.587,.114)); }
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
vec3 S(vec2 u){ return texture2D(tex,u).rgb; }
float edge(vec2 u, float k){
  vec2 d = k/res;
  float tl=lum(S(u+vec2(-d.x,-d.y))), t=lum(S(u+vec2(0,-d.y))), tr=lum(S(u+vec2(d.x,-d.y)));
  float l=lum(S(u+vec2(-d.x,0))), r=lum(S(u+vec2(d.x,0)));
  float bl=lum(S(u+vec2(-d.x,d.y))), b=lum(S(u+vec2(0,d.y))), br=lum(S(u+vec2(d.x,d.y)));
  float gx = -tl-2.*l-bl+tr+2.*r+br, gy = -tl-2.*t-tr+bl+2.*b+br;
  return clamp(length(vec2(gx,gy)),0.,1.);
}
vec3 sat(vec3 c, float s){ float l=lum(c); return mix(vec3(l),c,s); }
vec3 post(vec3 c, float n){ return floor(c*n+.5)/n; }
vec3 blur(vec2 u, float r){ vec3 a=vec3(0.); for(int i=-2;i<=2;i++){ for(int j=-2;j<=2;j++){ a+=S(u+vec2(float(i),float(j))*r/res); } } return a/25.; }
void main(){
  vec3 src = S(uv); vec3 o = src; float asp = res.x/res.y;
  if(style==0){ // Papel recortado
    vec3 c = post(blur(uv,2.),4.); c = sat(c,1.15);
    float e = edge(uv,1.5); float fib = noise(uv*vec2(asp,1.)*400.);
    c *= 1.-0.25*smoothstep(.15,.5,e); c *= .94+.1*fib; c = mix(c, vec3(.96,.93,.86), .08);
    o = c;
  } else if(style==1){ // Pixel art
    float px = 120.; vec2 g = vec2(px*asp, px); vec2 cuv = (floor(uv*g)+.5)/g; vec3 c = S(cuv);
    float b = mod(floor(uv.x*g.x)+2.*floor(uv.y*g.y),4.)/4.-.4; c += b*.08; c = post(c,5.); o = sat(c,1.2);
  } else if(style==2){ // Acuarela
    vec2 w = vec2(noise(uv*12.+time*.05), noise(uv*12.+7.))*.012-.006; vec3 c = blur(uv+w,3.); c = post(c,9.);
    c = sat(c,.9)+.05; float p = noise(uv*vec2(asp,1.)*220.); c *= .93+.12*p; float e = edge(uv+w,2.5); c -= vec3(.25,.2,.15)*smoothstep(.1,.6,e)*.6;
    o = mix(c, vec3(.97,.95,.9), .1);
  } else if(style==3){ // Cómic / Cel
    vec3 c = sat(post(blur(uv,1.),3.),1.5); float l = lum(src);
    vec2 hp = gl_FragCoord.xy*.5; float dots = step(.5, .5+.5*sin(hp.x*1.0+hp.y*1.0)*sin(hp.x*1.0-hp.y*1.0));
    if(l<.38) c *= mix(.55,1.,dots);
    float e = edge(uv,1.2); c = mix(c, vec3(0.), smoothstep(.25,.6,e)); o = c;
  } else if(style==4){ // Boceto a lápiz
    float l = lum(blur(uv,1.)); float e = edge(uv,1.2); vec2 f = gl_FragCoord.xy;
    float h1 = step(.5, fract((f.x+f.y)/7.)) , h2 = step(.5, fract((f.x-f.y)/7.));
    float shade = 1.; if(l<.65) shade -= .22*h1; if(l<.45) shade -= .25*h2; if(l<.25) shade -= .3;
    float paper = .94+.06*noise(f*.7); float ink = 1.-smoothstep(.1,.5,e)*.85; o = vec3(paper*shade*ink)*vec3(.98,.97,.94);
  } else if(style==5){ // Anime retro
    vec3 c = blur(uv,1.2); float l = lum(c); vec3 base = sat(c,1.35); float band = floor(l*4.+.5)/4.; base *= (band+.2)/(l+.2);
    base = post(base,6.); float e = edge(uv,1.); base = mix(base, vec3(.08,.05,.12), smoothstep(.3,.7,e)*.9);
    float r = S(uv+vec2(.002,0.)).r; base.r = mix(base.r, r, .5);
    base += (hash(uv*res+time)-.5)*.06; base *= .96+.04*sin(uv.y*res.y*1.5); o = base*vec3(1.03,.98,.95);
  } else if(style==6){ // Neón cyberpunk
    float e = edge(uv,1.4); float l = lum(src); vec3 g = vec3(0.);
    float e2 = 0.; for(int i=1;i<=3;i++){ e2 += edge(uv, float(i)*3.)/float(i); }
    vec3 base = mix(vec3(.02,.0,.08), vec3(.1,.02,.2), l)*1.0 + vec3(.0,.05,.12)*l;
    vec3 neon = mix(vec3(1.,.1,.7), vec3(.1,.9,1.), uv.y*.7+.3*sin(time*.5+uv.x*3.));
    g = neon*(smoothstep(.12,.5,e)*1.6 + e2*.35); o = base + g; o = sat(o,1.3);
  } else { // Estilo clonado (paleta + contraste + trazo)
    vec3 c = blur(uv,1.); c = (c-.5)*cContrast+.5; c = sat(c,cSat);
    float best=1e9; vec3 pc=c; for(int i=0;i<6;i++){ if(i>=palN) break; float d = distance(c,pal[i]); if(d<best){best=d;pc=pal[i];} }
    c = mix(c, pc, .85); float e = edge(uv,1.3); c = mix(c, c*.15, smoothstep(.2,.6,e)*cEdge); o = c;
  }
  // Acabado fílmico: halación (resplandor cálido en luces altas), grano animado y viñeteo
  vec3 hb = blur(uv,7.); float hl = smoothstep(.55,1.,lum(hb)); o += vec3(1.,.5,.3)*hl*.28*film;
  o += (hash(uv*res+fract(time)*61.)-.5)*.09*film;
  vec2 q = uv-.5; o *= 1.-dot(q,q)*1.15*film;
  gl_FragColor = vec4(mix(src, clamp(o,0.,1.), amount), 1.);
}`;

export class StyleGL {
  gl: WebGLRenderingContext; prog: WebGLProgram; tex: WebGLTexture; u: Record<string, WebGLUniformLocation | null> = {};
  constructor(public canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl', { preserveDrawingBuffer: true, antialias: false });
    if (!gl) throw new Error('WebGL no disponible');
    this.gl = gl;
    const sh = (t: number, s: string) => { const o = gl.createShader(t)!; gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o) || 'shader'); return o; };
    this.prog = gl.createProgram()!;
    gl.attachShader(this.prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(this.prog, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(this.prog); gl.useProgram(this.prog);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(this.prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    this.tex = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, this.tex);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    for (const n of ['tex', 'res', 'time', 'style', 'amount', 'pal', 'palN', 'cContrast', 'cEdge', 'cSat', 'film']) this.u[n] = gl.getUniformLocation(this.prog, n);
  }
  draw(src: TexImageSource, srcW: number, srcH: number, style: number, amount: number, time: number, custom?: StyleParams) {
    const { gl, u } = this;
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, src);
    gl.uniform1i(u.tex, 0); gl.uniform2f(u.res, srcW, srcH); gl.uniform1f(u.time, time); gl.uniform1i(u.style, style); gl.uniform1f(u.amount, amount);
    const pal = new Float32Array(18); const P = custom?.palette ?? [];
    P.slice(0, 6).forEach((c, i) => { pal[i * 3] = c[0] / 255; pal[i * 3 + 1] = c[1] / 255; pal[i * 3 + 2] = c[2] / 255; });
    gl.uniform3fv(u.pal, pal); gl.uniform1i(u.palN, Math.min(6, P.length));
    gl.uniform1f(u.cContrast, custom?.contrast ?? 1.2); gl.uniform1f(u.cEdge, custom?.edge ?? 0.5); gl.uniform1f(u.cSat, custom?.saturation ?? 1.2);
    gl.uniform1f(u.film, 0.85);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}

/** Extrae paleta (k-means ligero), contraste, saturación y densidad de trazo muestreando fotogramas en Canvas. */
export async function extractStyle(video: HTMLVideoElement, samples = 8): Promise<StyleParams> {
  const c = document.createElement('canvas'); const W = 64, H = 64; c.width = W; c.height = H;
  const x = c.getContext('2d', { willReadFrequently: true })!;
  const px: [number, number, number][] = []; let lumSum = 0, lumSq = 0, n = 0, satSum = 0, edgeSum = 0, en = 0;
  const dur = isFinite(video.duration) && video.duration > 0 ? video.duration : 1;
  for (let i = 0; i < samples; i++) {
    video.currentTime = (dur * (i + 0.5)) / samples;
    await new Promise((r) => { video.onseeked = r; setTimeout(r, 1200); });
    x.drawImage(video, 0, 0, W, H);
    const d = x.getImageData(0, 0, W, H).data;
    for (let j = 0; j < d.length; j += 4) {
      const r = d[j], g = d[j + 1], b = d[j + 2], l = 0.299 * r + 0.587 * g + 0.114 * b;
      lumSum += l; lumSq += l * l; n++; satSum += Math.max(r, g, b) - Math.min(r, g, b);
      if ((j / 4) % 3 === 0) px.push([r, g, b]);
      if (j + 4 < d.length && (j / 4) % W < W - 1) { edgeSum += Math.abs(l - (0.299 * d[j + 4] + 0.587 * d[j + 5] + 0.114 * d[j + 6])); en++; }
    }
  }
  // k-means k=5
  let cent = Array.from({ length: 5 }, (_, i) => px[Math.floor((i + 0.5) * px.length / 5)] ?? [128, 128, 128]).map((a) => [...a]) as number[][];
  for (let it = 0; it < 8; it++) {
    const sum = cent.map(() => [0, 0, 0, 0]);
    for (const p of px) { let bi = 0, bd = 1e9; cent.forEach((c2, i) => { const dd = (p[0] - c2[0]) ** 2 + (p[1] - c2[1]) ** 2 + (p[2] - c2[2]) ** 2; if (dd < bd) { bd = dd; bi = i; } }); sum[bi][0] += p[0]; sum[bi][1] += p[1]; sum[bi][2] += p[2]; sum[bi][3]++; }
    cent = cent.map((c2, i) => (sum[i][3] ? [sum[i][0] / sum[i][3], sum[i][1] / sum[i][3], sum[i][2] / sum[i][3]] : c2));
  }
  const mean = lumSum / n, sd = Math.sqrt(Math.max(1, lumSq / n - mean * mean));
  video.currentTime = 0;
  return {
    palette: cent.map((c2) => c2.map(Math.round) as [number, number, number]),
    contrast: Math.min(1.8, Math.max(0.8, sd / 55)),
    edge: Math.min(1, Math.max(0.1, (edgeSum / en) / 14)),
    saturation: Math.min(1.8, Math.max(0.6, (satSum / n) / 70)),
  };
}
