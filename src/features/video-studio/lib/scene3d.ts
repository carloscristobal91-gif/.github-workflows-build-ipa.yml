import { heavyBusy } from './busy';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { llmJSON } from './apiClient';

export type Shape = 'sphere' | 'box' | 'torus' | 'cone' | 'cylinder' | 'knot' | 'gem' | 'pyramid';
export interface ObjSpec { shape: Shape; color: string; metalness: number; roughness: number; emissive: number; transmission: number; pos: [number, number, number]; scale: number; anim: 'spin' | 'float' | 'bounce' | 'orbit' | 'none' }
export interface SceneSpec { sky: 'studio' | 'sunset' | 'night' | 'day' | 'neon'; floor: boolean; fog: boolean; camera: 'orbit' | 'dolly' | 'crane' | 'static'; objects: ObjSpec[]; title?: string }

const COLORS: [RegExp, string][] = [
  [/rojo|red|carmes/i, '#ef4444'], [/azul|blue/i, '#3b82f6'], [/verde|green/i, '#22c55e'], [/amarill|yellow/i, '#facc15'], [/naranja|orange/i, '#fb923c'],
  [/morad|violeta|purple|lila/i, '#8b5cf6'], [/rosa|pink|magenta/i, '#ec4899'], [/blanc|white/i, '#f5f5f5'], [/negr|black/i, '#18181b'],
  [/dorad|oro|gold/i, '#fbbf24'], [/plate|silver|cromo|chrome/i, '#cbd5e1'], [/cian|cyan|turquesa/i, '#22d3ee'],
];
const SHAPES: [RegExp, Shape][] = [
  [/esfera|bola|globo|planeta|sphere|ball/i, 'sphere'], [/cubo|caja|box|cube|bloque/i, 'box'], [/torus|donut|rosquilla|anillo|aro|ring/i, 'torus'],
  [/cono|cone/i, 'cone'], [/cilindro|columna|cylinder|tubo/i, 'cylinder'], [/nudo|knot/i, 'knot'], [/gema|cristal|diamante|joya|icosa|gem|crystal/i, 'gem'], [/pir[aá]mide|pyramid/i, 'pyramid'],
];
const NUM: Record<string, number> = { un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8 };

export function parseLocal(prompt: string): SceneSpec {
  const p = prompt.toLowerCase();
  const sky: SceneSpec['sky'] = /atardecer|sunset|ocaso|c[aá]lid/.test(p) ? 'sunset' : /noche|night|oscur|luna/.test(p) ? 'night' : /neón|neon|cyber|futur/.test(p) ? 'neon' : /d[ií]a|day|exterior|cielo/.test(p) ? 'day' : 'studio';
  const camera: SceneSpec['camera'] = /dolly|acerca|zoom|entra/.test(p) ? 'dolly' : /gr[uú]a|sube|crane|desde arriba|a[eé]rea/.test(p) ? 'crane' : /est[aá]tic|fij[ao]|quiet/.test(p) ? 'static' : 'orbit';
  const shapesFound: Shape[] = []; const re = new RegExp(SHAPES.map(([r]) => r.source).join('|'), 'gi');
  for (const m of prompt.matchAll(re)) { const s = SHAPES.find(([r]) => new RegExp(r.source, 'i').test(m[0]))![1]; shapesFound.push(s); }
  let count = 0; for (const m of p.matchAll(/\b(\d+|un|una|uno|dos|tres|cuatro|cinco|seis|siete|ocho)\b/g)) { const n = +m[1] || NUM[m[1]]; if (n) { count = Math.max(count, Math.min(8, n)); } }
  const colors: string[] = []; for (const [r, c] of COLORS) { const m = p.search(r); if (m >= 0) colors.push(c); }
  const metal = /metal|cromo|chrome|oro|dorad|plate|acero/.test(p), glass = /cristal|vidrio|glass|transparen|gema|diamante/.test(p), neon = /neón|neon|brill|emisiv|glow|luminos/.test(p), matte = /mate|arcilla|clay|mate/.test(p);
  const anim: ObjSpec['anim'] = /rebot|bounce|salta/.test(p) ? 'bounce' : /flota|float|levita/.test(p) ? 'float' : /[oó]rbit|giran alrededor|orbit/.test(p) ? 'orbit' : /quiet|sin movimiento/.test(p) ? 'none' : 'spin';
  const shapes: Shape[] = shapesFound.length ? shapesFound : ['knot'];
  const n = Math.max(shapes.length, count || shapes.length, 1);
  const objects: ObjSpec[] = Array.from({ length: n }, (_, i) => {
    const shape = shapes[i % shapes.length]; const ang = (i / n) * Math.PI * 2;
    return {
      shape, color: colors[i % Math.max(1, colors.length)] ?? ['#8b5cf6', '#22d3ee', '#ec4899', '#fbbf24'][i % 4],
      metalness: metal ? 1 : glass ? 0.1 : matte ? 0 : 0.35, roughness: metal ? 0.18 : glass ? 0.05 : matte ? 0.9 : 0.4, emissive: neon ? 0.9 : 0, transmission: glass ? 0.9 : 0,
      pos: n === 1 ? [0, 0.4, 0] : [Math.cos(ang) * (1.2 + n * 0.25), 0.5 + (i % 2) * 0.3, Math.sin(ang) * (1.2 + n * 0.25)], scale: n === 1 ? 1.2 : 0.7, anim,
    };
  });
  return { sky, floor: !/sin suelo|no floor|vac[ií]o/.test(p), fog: /niebla|fog|bruma/.test(p), camera, objects };
}

const SCHEMA = `Devuelve SOLO JSON con este esquema: {"sky":"studio|sunset|night|day|neon","floor":bool,"fog":bool,"camera":"orbit|dolly|crane|static","objects":[{"shape":"sphere|box|torus|cone|cylinder|knot|gem|pyramid","color":"#rrggbb","metalness":0-1,"roughness":0-1,"emissive":0-1,"transmission":0-1,"pos":[x,y,z],"scale":0.3-2,"anim":"spin|float|bounce|orbit|none"}]} Máximo 10 objetos, posiciones en [-4,4], y>=0.`;
export async function parseWithLLM(prompt: string): Promise<SceneSpec> {
  const j = await llmJSON('Eres un director de arte 3D. Conviertes descripciones en especificaciones de escena para Three.js. ' + SCHEMA, prompt);
  return sanitize(j);
}
const SH = new Set<Shape>(['sphere', 'box', 'torus', 'cone', 'cylinder', 'knot', 'gem', 'pyramid']);
const n01 = (x: any, d: number) => (isFinite(+x) ? Math.min(1, Math.max(0, +x)) : d);
export function sanitize(j: any): SceneSpec {
  const objs: ObjSpec[] = (Array.isArray(j?.objects) ? j.objects : []).slice(0, 10).map((o: any) => ({
    shape: SH.has(o.shape) ? o.shape : 'sphere', color: /^#[0-9a-f]{6}$/i.test(o.color) ? o.color : '#8b5cf6',
    metalness: n01(o.metalness, 0.3), roughness: n01(o.roughness, 0.4), emissive: n01(o.emissive, 0), transmission: n01(o.transmission, 0),
    pos: Array.isArray(o.pos) ? [0, 1, 2].map((i) => Math.min(4, Math.max(-4, +o.pos[i] || 0))) as [number, number, number] : [0, 0.5, 0],
    scale: Math.min(2, Math.max(0.3, +o.scale || 1)), anim: ['spin', 'float', 'bounce', 'orbit', 'none'].includes(o.anim) ? o.anim : 'spin',
  }));
  return {
    sky: ['studio', 'sunset', 'night', 'day', 'neon'].includes(j?.sky) ? j.sky : 'studio', floor: j?.floor !== false, fog: !!j?.fog,
    camera: ['orbit', 'dolly', 'crane', 'static'].includes(j?.camera) ? j.camera : 'orbit', objects: objs.length ? objs : parseLocal('nudo')!.objects,
  };
}

const SKY: Record<SceneSpec['sky'], [string, string, string]> = {
  studio: ['#2a2a35', '#12121a', '#050507'], sunset: ['#ffb067', '#c4478f', '#1a1038'], night: ['#0b1a3a', '#050a1c', '#000000'], day: ['#8fd0ff', '#d6efff', '#cbd5e1'], neon: ['#ff2bd6', '#2b1065', '#02010a'],
};
function skyTexture(kind: SceneSpec['sky']) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d')!;
  const [a, b, d] = SKY[kind]; const g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, a); g.addColorStop(0.55, b); g.addColorStop(1, d); x.fillStyle = g; x.fillRect(0, 0, 512, 256);
  if (kind === 'night' || kind === 'neon') for (let i = 0; i < 120; i++) { x.fillStyle = `rgba(255,255,255,${Math.random() * 0.8})`; x.fillRect(Math.random() * 512, Math.random() * 120, 1.5, 1.5); }
  if (kind === 'sunset') { x.fillStyle = 'rgba(255,240,200,.9)'; x.beginPath(); x.arc(380, 128, 22, 0, 7); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}

/** Mapa de rugosidad procedural (micro-variación de superficie) para materiales PBR más creíbles. */
function microRoughness(base: number) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d')!; const d = x.createImageData(256, 256);
  for (let i = 0; i < d.data.length; i += 4) { const n = 0.5 + (Math.sin(i * 0.013) * Math.cos(i * 0.0071) * 0.25) + (Math.random() - 0.5) * 0.25; const v = Math.max(0, Math.min(255, (base * 0.75 + n * base * 0.5) * 255)); d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
  x.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 2); return t;
}
const ENV_I: Record<SceneSpec['sky'], number> = { studio: 1.0, sunset: 0.9, night: 0.55, day: 1.15, neon: 0.7 };

export interface Quality { shadows: boolean; fps: 30 | 60; pixelRatio: number; light: number; exposure: number }

export class Studio3D {
  renderer: THREE.WebGLRenderer; scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100); controls: OrbitControls;
  spec: SceneSpec | null = null; meshes: { m: THREE.Mesh; o: ObjSpec; i: number }[] = []; lights: THREE.Light[] = []; floorMesh?: THREE.Mesh;
  q: Quality = { shadows: true, fps: 30, pixelRatio: 1, light: 1, exposure: 1 }; raf = 0; t0 = performance.now(); last = 0; userTouched = false; camT = 0; recording = false; camTarget = new THREE.Vector3(4, 2.4, 5); camInit = false; pmrem: THREE.PMREMGenerator; w = 720; h = 1280;
  constructor(public canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.controls = new OrbitControls(this.camera, canvas); this.controls.enableDamping = true; this.controls.maxPolarAngle = Math.PI * 0.52; this.controls.minDistance = 2; this.controls.maxDistance = 14;
    this.controls.addEventListener('start', () => { this.userTouched = true; });
    this.camera.position.set(4, 2.4, 5); this.setSize(720, 1280); this.apply(); this.loop = this.loop.bind(this);
  }
  setSize(w: number, h: number) { this.w = w; this.h = h; this.renderer.setPixelRatio(1); this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.fov = w / h < 1 ? 62 : 48; this.camera.updateProjectionMatrix(); }
  apply() {
    this.renderer.shadowMap.enabled = this.q.shadows; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap; this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = this.q.exposure;
    (this.lights as any[]).forEach((l) => { (l as any).userData.base && (l.intensity = (l as any).userData.base * this.q.light); l.castShadow = this.q.shadows && !!(l as any).userData.shadow; if (l.shadow) l.shadow.mapSize.set(this.q.pixelRatio > 1 ? 2048 : 1024, this.q.pixelRatio > 1 ? 2048 : 1024); });
    this.meshes.forEach(({ m }) => { m.castShadow = this.q.shadows; });
    if (this.floorMesh) this.floorMesh.receiveShadow = this.q.shadows;
    const s = this.spec ? Math.min(2, this.q.pixelRatio) : 1; this.canvas.width = Math.round(this.w * 1); this.canvas.height = Math.round(this.h * 1); void s;
    this.renderer.setSize(this.w, this.h, false); this.renderer.setPixelRatio(1);
  }
  wire = false;
  /** Modo malla (wireframe) interactivo para todos los objetos. */
  setWireframe(on: boolean) { this.wire = on; this.scene.traverse((o: any) => { if (o.isMesh) [o.material].flat().forEach((m: any) => { if (m && 'wireframe' in m) { m.wireframe = on; m.needsUpdate = true; } }); }); }
  build(spec: SceneSpec) {
    this.spec = spec;
    this.scene.children.slice().forEach((c) => { this.scene.remove(c); (c as any).geometry?.dispose?.(); const mt = (c as any).material; if (mt) { [mt].flat().forEach((m: any) => { m.roughnessMap?.dispose?.(); m.dispose?.(); }); } });
    this.meshes = []; this.lights = [];
    const sky = skyTexture(spec.sky); this.scene.background = sky; this.scene.backgroundBlurriness = 0.15;
    // Entorno HDRI procedural (PMREM + RoomEnvironment) para reflejos físicos en todos los cielos
    const room = new RoomEnvironment(); this.scene.environment = this.pmrem.fromScene(room, 0.04).texture; this.scene.environmentIntensity = ENV_I[spec.sky];
    this.scene.fog = spec.fog ? new THREE.FogExp2(new THREE.Color(SKY[spec.sky][1]), 0.07) : null;
    // Iluminación de 3 puntos: principal con sombras suaves, relleno frío y contraluz
    const warm = spec.sky === 'sunset' ? '#ffd2a0' : spec.sky === 'night' ? '#9db7ff' : '#ffffff';
    const key = new THREE.DirectionalLight(warm, 2.6); key.position.set(4, 7, 3); key.userData = { base: 2.6, shadow: true };
    Object.assign(key.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 0.5, far: 24 }); key.shadow.bias = -0.0003; key.shadow.normalBias = 0.03; key.shadow.radius = 5; key.shadow.blurSamples = 16;
    const fill = new THREE.DirectionalLight('#9fb6ff', 0.7); fill.position.set(-5, 2.5, 4); fill.userData = { base: 0.7 };
    const rimC = spec.sky === 'neon' ? '#ff2bd6' : spec.sky === 'sunset' ? '#ff8c5a' : '#7aa7ff';
    const rim = new THREE.SpotLight(rimC, 90, 24, Math.PI / 4, 0.6, 1.4); rim.position.set(-3.5, 4.5, -5); rim.target.position.set(0, 0.6, 0); rim.userData = { base: 90 };
    const amb = new THREE.HemisphereLight('#bcd0ff', '#1a1a22', 0.18); amb.userData = { base: 0.18 };
    this.lights = [key, fill, rim, amb]; this.scene.add(key, fill, rim, rim.target, amb);
    if (spec.floor) {
      const rmap = microRoughness(0.5);
      this.floorMesh = new THREE.Mesh(new THREE.CircleGeometry(14, 96), new THREE.MeshPhysicalMaterial({ color: spec.sky === 'day' ? '#9ca3af' : '#1b1b24', roughness: 0.42, roughnessMap: rmap, metalness: 0.15, clearcoat: 0.5, clearcoatRoughness: 0.25, envMapIntensity: 0.8 }));
      this.floorMesh.rotation.x = -Math.PI / 2; this.scene.add(this.floorMesh);
    } else this.floorMesh = undefined;
    const geos: Record<Shape, () => THREE.BufferGeometry> = {
      sphere: () => new THREE.SphereGeometry(0.8, 48, 32), box: () => new THREE.BoxGeometry(1.3, 1.3, 1.3), torus: () => new THREE.TorusGeometry(0.7, 0.28, 32, 64), cone: () => new THREE.ConeGeometry(0.75, 1.5, 40),
      cylinder: () => new THREE.CylinderGeometry(0.6, 0.6, 1.5, 40), knot: () => new THREE.TorusKnotGeometry(0.65, 0.22, 160, 24), gem: () => new THREE.IcosahedronGeometry(0.9, 0), pyramid: () => new THREE.ConeGeometry(0.9, 1.4, 4),
    };
    spec.objects.forEach((o, i) => {
      const glassy = o.transmission > 0.2;
      const mat = new THREE.MeshPhysicalMaterial({
        color: o.color, metalness: o.metalness, roughness: o.roughness, roughnessMap: glassy ? null : microRoughness(Math.max(0.15, o.roughness)), emissive: o.color, emissiveIntensity: o.emissive * 1.2,
        transmission: o.transmission, thickness: 0.9, ior: 1.5, attenuationColor: new THREE.Color(o.color), attenuationDistance: 2.5, flatShading: o.shape === 'gem',
        clearcoat: o.metalness < 0.6 && !glassy ? 0.6 : 0, clearcoatRoughness: 0.12, specularIntensity: 1, envMapIntensity: 1.2, sheen: o.roughness > 0.7 ? 0.5 : 0, sheenRoughness: 0.6,
      });
      const m = new THREE.Mesh(geos[o.shape](), mat); m.scale.setScalar(o.scale); m.position.set(...o.pos); m.castShadow = true; this.scene.add(m); this.meshes.push({ m, o, i });
    });
    this.userTouched = false; this.camT = 0; this.camInit = false; this.apply();
  }
  private update(t: number) {
    this.meshes.forEach(({ m, o, i }) => {
      const base = o.pos; const ph = i * 0.9;
      if (o.anim === 'spin') { m.rotation.y = t * 0.8 + ph; m.rotation.x = Math.sin(t * 0.5 + ph) * 0.3; }
      else if (o.anim === 'float') { m.position.y = base[1] + Math.sin(t * 1.4 + ph) * 0.3; m.rotation.y = t * 0.3; }
      else if (o.anim === 'bounce') { m.position.y = Math.max(o.scale * 0.6, Math.abs(Math.sin(t * 2.2 + ph)) * 1.6 + o.scale * 0.2); m.rotation.y = t * 0.4; }
      else if (o.anim === 'orbit') { const r = Math.hypot(base[0], base[2]) || 1.8; const a = t * 0.7 + ph; m.position.set(Math.cos(a) * r, base[1], Math.sin(a) * r); m.rotation.y = -a; }
    });
    if (this.spec && !this.userTouched) {
      const c = this.spec.camera, R = 5.6; const tg = this.camTarget; const e = (x: number) => x * x * (3 - 2 * x);
      if (c === 'orbit') tg.set(Math.cos(t * 0.22) * R, 2 + Math.sin(t * 0.17) * 0.5, Math.sin(t * 0.22) * R);
      else if (c === 'dolly') { const k = e(0.5 + 0.5 * Math.sin(t * 0.3)); tg.set(0.6, 1.6 + k * 0.4, 8.5 - k * 5.4); }
      else if (c === 'crane') { const k = e(0.5 + 0.5 * Math.sin(t * 0.25)); tg.set(Math.cos(t * 0.15) * 5, 0.9 + k * 5.5, Math.sin(t * 0.15) * 5); }
      else tg.set(4, 2.4, 5);
      // suavizado + microtemblor de cámara en mano (muy sutil)
      if (!this.camInit) { this.camera.position.copy(tg); this.camInit = true; } else this.camera.position.lerp(tg, 0.06);
      this.camera.position.x += Math.sin(t * 2.1) * 0.006; this.camera.position.y += Math.sin(t * 1.7 + 1) * 0.005;
      this.camera.lookAt(0, 0.6, 0); this.controls.target.set(0, 0.6, 0);
    }
  }
  loop(now: number) {
    this.raf = requestAnimationFrame(this.loop);
    if (heavyBusy()) return; // pausa mientras Kokoro se inicializa
    if (now - this.last < 1000 / this.q.fps - 2) return; this.last = now;
    this.update((now - this.t0) / 1000); if (this.userTouched) this.controls.update(); this.renderer.render(this.scene, this.camera);
  }
  start() { cancelAnimationFrame(this.raf); this.raf = requestAnimationFrame(this.loop); }
  stop() { cancelAnimationFrame(this.raf); }
  dispose() { this.stop(); this.controls.dispose(); this.renderer.dispose(); }
  resetCamera() { this.userTouched = false; }

  /** Genera código Three.js autónomo de la escena actual. */
  exportCode(): string {
    const s = this.spec; if (!s) return '';
    const g: Record<Shape, string> = { sphere: 'new THREE.SphereGeometry(0.8,48,32)', box: 'new THREE.BoxGeometry(1.3,1.3,1.3)', torus: 'new THREE.TorusGeometry(0.7,0.28,32,64)', cone: 'new THREE.ConeGeometry(0.75,1.5,40)', cylinder: 'new THREE.CylinderGeometry(0.6,0.6,1.5,40)', knot: 'new THREE.TorusKnotGeometry(0.65,0.22,160,24)', gem: 'new THREE.IcosahedronGeometry(0.9,0)', pyramid: 'new THREE.ConeGeometry(0.9,1.4,4)' };
    return `import * as THREE from 'three';
// Escena generada por AI Video Studio — cielo: ${s.sky}, cámara: ${s.camera}
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight); renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping; document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color('${SKY[s.sky][1]}');
const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 100);
const key = new THREE.DirectionalLight('#fff', 2.4); key.position.set(4, 7, 3); key.castShadow = true; scene.add(key, new THREE.AmbientLight('#fff', 0.25));
${s.floor ? `const floor = new THREE.Mesh(new THREE.CircleGeometry(12, 64), new THREE.MeshStandardMaterial({ color: '#15151d', roughness: 0.55 }));\nfloor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);` : ''}
const objects = [];
${s.objects.map((o, i) => `{ const m = new THREE.Mesh(${g[o.shape]}, new THREE.MeshPhysicalMaterial({ color: '${o.color}', metalness: ${o.metalness.toFixed(2)}, roughness: ${o.roughness.toFixed(2)}, emissive: '${o.color}', emissiveIntensity: ${(o.emissive * 1.2).toFixed(2)}, transmission: ${o.transmission.toFixed(2)} }));
  m.scale.setScalar(${o.scale}); m.position.set(${o.pos.map((v) => v.toFixed(2)).join(', ')}); m.castShadow = true; scene.add(m); objects.push(m); } // ${o.shape} · anim: ${o.anim} #${i}`).join('\n')}
renderer.setAnimationLoop((ms) => { const t = ms / 1000;
  objects.forEach((m, i) => { m.rotation.y = t * 0.8 + i; });
  camera.position.set(Math.cos(t * 0.35) * 5.6, 2.2, Math.sin(t * 0.35) * 5.6); camera.lookAt(0, 0.6, 0);
  renderer.render(scene, camera); });`;
  }
}
