/**
 * Outbound Network Guard — todo lo local funciona sin red; cualquier llamada a un dominio externo
 * queda en pausa hasta que el usuario la confirma (NetworkConsentModal) o se bloquea.
 *
 * Intercepta window.fetch (incluido el parcheado por CapacitorHttp), XMLHttpRequest y CapacitorHttp.{request,get,post,put,patch,delete}.
 * Límite honesto: no ve las peticiones de Workers dedicados ni las cargas directas de <img>/<video>/<script> con URL externa:
 * para esos casos hay que llamar a `guardedAccess()` antes de arrancarlos (se usa en la descarga de Kokoro).
 */

export type NetStatus = "permitida" | "bloqueada" | "pendiente";
export interface NetLogEntry { id: number; t: number; domain: string; status: NetStatus; by: "usuario" | "sesión" | "modo offline" | "bloqueo"; purpose: string; data: string }
export interface ConsentRequest {
  id: number; domain: string; url: string; method: string; purpose: string; data: string; pii: string[]; count: number;
  resolvers: Array<(r: { allow: boolean; session: boolean }) => void>; logIds: number[];
}
export class NetworkBlockedError extends TypeError {
  domain: string;
  constructor(domain: string, why: string) { super(`Conexión externa bloqueada (${why}): ${domain}`); this.name = "NetworkBlockedError"; this.domain = domain; }
}

// ---------- estado (la memoria de sesión vive SOLO en RAM) ----------
const sessionAllowed = new Set<string>();
let strict = false;
let screenSecure = false;
let seq = 1;
let log: NetLogEntry[] = [];
let pending: ConsentRequest[] = [];
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => { try { f(); } catch { /* suscriptor roto */ } });
const LS_STRICT = "igas-kv:net_strict", LS_SECURE = "igas-kv:screen_secure";
try { strict = localStorage.getItem(LS_STRICT) === "1"; screenSecure = localStorage.getItem(LS_SECURE) === "1"; } catch { /* sin localStorage */ }

export const NetworkGuard = {
  subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f); }; },
  getLog: () => log,
  getPending: () => pending[0] as ConsentRequest | undefined,
  isStrict: () => strict,
  setStrict(v: boolean) {
    strict = v; try { localStorage.setItem(LS_STRICT, v ? "1" : "0"); } catch { /* */ }
    if (v) { const p = pending; pending = []; p.forEach((r) => r.resolvers.forEach((f) => f({ allow: false, session: false }))); r_logPending(p, "modo offline"); }
    emit();
  },
  isScreenSecure: () => screenSecure,
  async setScreenSecure(v: boolean) {
    screenSecure = v; try { localStorage.setItem(LS_SECURE, v ? "1" : "0"); } catch { /* */ }
    emit(); await applyScreenSecure(v);
  },
  sessionDomains: () => Array.from(sessionAllowed),
  revokeSession() { sessionAllowed.clear(); emit(); },
  clearLog() { log = []; emit(); },
  resolve(id: number, allow: boolean, session: boolean) {
    const i = pending.findIndex((p) => p.id === id); if (i < 0) return; const [r] = pending.splice(i, 1);
    if (allow && session) sessionAllowed.add(r.domain);
    const by = "usuario" as const;
    r.logIds.forEach((lid) => { const e = log.find((x) => x.id === lid); if (e) { e.status = allow ? "permitida" : "bloqueada"; e.by = by; } });
    r.resolvers.forEach((f) => f({ allow, session })); emit();
  },
};
function r_logPending(p: ConsentRequest[], by: NetLogEntry["by"]) { p.forEach((r) => r.logIds.forEach((lid) => { const e = log.find((x) => x.id === lid); if (e) { e.status = "bloqueada"; e.by = by; } })); }

async function applyScreenSecure(v: boolean) {
  try { const { registerPlugin, Capacitor } = await import("@capacitor/core"); if (!Capacitor.isNativePlatform()) return; await registerPlugin<{ setSecure(o: { enabled: boolean }): Promise<void> }>("Privacy").setSecure({ enabled: v }); } catch { /* sin plugin nativo */ }
}
/** Se llama al arrancar: FLAG_SECURE queda APAGADO salvo que el usuario lo haya activado. */
export function applyStoredScreenSecure() { if (screenSecure) void applyScreenSecure(true); }

// ---------- clasificación ----------
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);
export function externalHost(input: string): string | null {
  const s = String(input ?? "").trim(); if (!s) return null;
  if (/^(blob:|data:|about:|file:|capacitor:|ionic:|content:)/i.test(s)) return null;
  if (s.startsWith("./") || s.startsWith("../") || (s.startsWith("/") && !s.startsWith("//"))) return null;
  let u: URL; try { u = new URL(s, typeof location !== "undefined" ? location.href : "http://localhost/"); } catch { return null; }
  if (u.protocol !== "http:" && u.protocol !== "https:" && u.protocol !== "ws:" && u.protocol !== "wss:") return null;
  const h = u.hostname.toLowerCase();
  if (LOCAL_HOSTS.has(h)) return null;
  try { if (typeof location !== "undefined" && location.hostname && h === location.hostname.toLowerCase() && LOCAL_HOSTS.has(h)) return null; } catch { /* */ }
  return h;
}

const PURPOSES: Array<[RegExp, string]> = [
  [/generativelanguage\.googleapis\.com/, "Generar texto, imágenes o voz con IA (Google Gemini)"], [/api\.openai\.com/, "Generar contenido con IA (OpenAI)"], [/api\.anthropic\.com/, "Generar contenido con IA (Anthropic)"],
  [/pexels\.com/, "Buscar vídeos/fotos de stock (Pexels)"], [/pixabay\.com/, "Buscar vídeos/fotos de stock (Pixabay)"], [/elevenlabs\.io/, "Sintetizar voz (ElevenLabs)"],
  [/huggingface\.co|hf\.co/, "Descargar el modelo de voz local (Hugging Face)"], [/fal\.(run|ai)|replicate\.com/, "Generar vídeo/imagen con IA en la nube"],
  [/yahoo\.com/, "Consultar cotizaciones"], [/overpass-api\.de|openstreetmap\.org/, "Consultar mapas (OpenStreetMap)"], [/fonts\.(googleapis|gstatic)\.com/, "Descargar tipografías"], [/jsdelivr\.net|unpkg\.com|cdnjs/, "Descargar una librería"],
];
function inferPurpose(host: string, url: string, hint?: string): string {
  if (hint) return hint;
  for (const [re, p] of PURPOSES) if (re.test(host)) return p;
  let path = ""; try { path = new URL(url).pathname.toLowerCase(); } catch { /* */ }
  if (/\/agent|\/chat|\/completions|\/generate|\/messages/.test(path)) return "Generar contenido con IA";
  if (/\/tts|\/speech|\/voice/.test(path)) return "Sintetizar voz";
  if (/\/search|\/query/.test(path)) return "Buscar información";
  if (/\/models?\b/.test(path)) return "Consultar la lista de modelos";
  return `Consulta a un servicio externo${path && path !== "/" ? ` (${path.slice(0, 40)})` : ""}`;
}

// ---------- anonimización de la vista previa ----------
const SECRET_HDR = /^(authorization|x-api-key|x-goog-api-key|api-key|apikey|xi-api-key|cookie|proxy-authorization|x-auth-token)$/i;
const PII_HDR = /^(x-device-id|x-android-id|x-user|x-user-id|x-user-name|x-imei|x-advertising-id|x-forwarded-for)$/i;
const PII_PARAM = /^(device_?id|android_?id|imei|gaid|idfa|advertising_?id|user(_?name)?|username|email|mail|phone|tel|iban|plate|matricula|vin|name|nombre|dni|nif)$/i;
const SECRET_PARAM = /^(key|api_?key|apikey|token|access_token|secret|auth|password|pass)$/i;
const RE_IBAN = /\b[A-Z]{2}\d{2}(?:[ ]?[A-Z0-9]{4}){3,7}(?:[ ]?[A-Z0-9]{1,4})?\b/g;
const RE_PLATE = /\b\d{4}[ -]?[BCDFGHJKLMNPRSTVWXYZ]{3}\b/g;       // matrícula española
const RE_VIN = /\b[A-HJ-NPR-Z0-9]{17}\b/g;
const RE_EMAIL = /[\w.+-]+@[\w-]+\.[\w.-]+/g;
const RE_GPS = /(-?\d{1,3}\.\d{4,})\s*[,;]\s*(-?\d{1,3}\.\d{4,})/g;
const round50 = (n: number) => (Math.round(n * 200) / 200).toFixed(3); // 0,005° ≈ 550 m ≥ 50 m
const roundGps = (v: string) => { const n = parseFloat(v); return Number.isFinite(n) ? (Math.round(n * 2000) / 2000).toFixed(3) : v; }; // 0,0005° ≈ 55 m
void round50;

export function anonymizeText(text: string, found?: Set<string>): string {
  let t = text;
  t = t.replace(RE_IBAN, () => { found?.add("IBAN"); return "[IBAN oculto]"; });
  t = t.replace(RE_EMAIL, () => { found?.add("correo"); return "[correo oculto]"; });
  t = t.replace(RE_VIN, (m) => (/\d/.test(m) && /[A-Z]/.test(m) ? (found?.add("VIN"), "[VIN oculto]") : m));
  t = t.replace(RE_PLATE, () => { found?.add("matrícula"); return "[matrícula oculta]"; });
  t = t.replace(RE_GPS, (_m, a, b) => { found?.add("GPS (redondeado ~50 m)"); return `${roundGps(a)}, ${roundGps(b)}`; });
  return t;
}

function summarize(url: string, method: string, headers: Record<string, string>, body: unknown): { data: string; pii: string[] } {
  const found = new Set<string>(); const parts: string[] = [];
  let u: URL | null = null; try { u = new URL(url, location.href); } catch { /* */ }
  if (u) {
    const keys: string[] = [];
    u.searchParams.forEach((v, k) => {
      if (SECRET_PARAM.test(k)) { keys.push(`${k}=[clave oculta]`); found.add("clave/token"); }
      else if (PII_PARAM.test(k)) { keys.push(`${k}=[oculto]`); found.add(`parámetro ${k}`); }
      else keys.push(`${k}=${anonymizeText(v, found).slice(0, 40)}`);
    });
    parts.push(`${method} ${u.pathname}${keys.length ? "?" + keys.join("&") : ""}`);
  } else parts.push(method);
  const hs: string[] = [];
  for (const [k, v] of Object.entries(headers)) {
    if (SECRET_HDR.test(k)) { hs.push(`${k}: [oculto]`); found.add("clave/token en cabecera"); }
    else if (PII_HDR.test(k)) { hs.push(`${k}: [oculto]`); found.add(`cabecera ${k}`); }
  }
  if (hs.length) parts.push(`Cabeceras sensibles: ${hs.join(", ")}`);
  if (body != null && body !== "") {
    let size = 0, kind = "";
    if (typeof body === "string") { size = body.length; kind = "texto/JSON"; const a = anonymizeText(body, found); if (a !== body) kind += " (se ocultan datos personales en la vista previa)"; }
    else if (typeof FormData !== "undefined" && body instanceof FormData) { kind = "formulario/archivos"; body.forEach((v) => { size += typeof v === "string" ? v.length : (v as Blob).size; }); }
    else if (typeof Blob !== "undefined" && body instanceof Blob) { size = body.size; kind = "archivo"; }
    else if (body instanceof ArrayBuffer) { size = body.byteLength; kind = "binario"; }
    else if (typeof URLSearchParams !== "undefined" && body instanceof URLSearchParams) { size = body.toString().length; kind = "formulario"; }
    else { try { size = JSON.stringify(body).length; kind = "JSON"; } catch { kind = "datos"; } }
    parts.push(`Cuerpo: ${kind}, ${size > 1024 ? (size / 1024).toFixed(1) + " KB" : size + " B"}`);
  }
  return { data: parts.join(" · "), pii: Array.from(found) };
}

// ---------- decisión ----------
function addLog(domain: string, status: NetStatus, by: NetLogEntry["by"], purpose: string, data: string): number {
  const id = seq++; log = [{ id, t: Date.now(), domain, status, by, purpose, data }, ...log].slice(0, 300); return id;
}

export interface GuardMeta { method?: string; headers?: Record<string, string>; body?: unknown; purpose?: string }

/** Resuelve (true) si la llamada puede salir; false si se bloquea. Las URLs locales pasan sin avisar ni registrarse. */
export async function guardCheck(url: string, meta: GuardMeta = {}): Promise<boolean> {
  const domain = externalHost(url); if (!domain) return true;
  const method = (meta.method ?? "GET").toUpperCase(); const { data, pii } = summarize(url, method, meta.headers ?? {}, meta.body);
  const purpose = inferPurpose(domain, url, meta.purpose);
  if (strict) { addLog(domain, "bloqueada", "modo offline", purpose, data); emit(); return false; }
  if (sessionAllowed.has(domain)) { addLog(domain, "permitida", "sesión", purpose, data); emit(); return true; }
  const lid = addLog(domain, "pendiente", "usuario", purpose, data);
  return new Promise<boolean>((resolve) => {
    const same = pending.find((p) => p.domain === domain);
    const res = (r: { allow: boolean }) => resolve(r.allow);
    if (same) { same.count++; same.resolvers.push(res); same.logIds.push(lid); same.data = same.count > 1 ? `${same.count} solicitudes en espera · ${data}` : data; }
    else pending.push({ id: seq++, domain, url, method, purpose, data, pii, count: 1, resolvers: [res], logIds: [lid] });
    emit();
  });
}
/** Para accesos que el guard no puede ver (Workers, <img>/<video> externos): pide permiso antes de lanzarlos. */
export async function guardedAccess(url: string, purpose?: string): Promise<boolean> { return guardCheck(url, { method: "GET", purpose }); }

// ---------- instalación ----------
let installed = false;
export function installNetworkGuard() {
  if (installed || typeof window === "undefined") return; installed = true;
  const w = window as any;
  // 1) fetch
  const origFetch = w.fetch?.bind(window);
  if (origFetch) w.fetch = async (input: any, init?: any) => {
    const req = typeof Request !== "undefined" && input instanceof Request ? input : null;
    const url = req ? req.url : String(input?.url ?? input); const dom = externalHost(url); if (!dom) return origFetch(input, init);
    const headers: Record<string, string> = {}; try { new Headers(init?.headers ?? req?.headers ?? {}).forEach((v, k) => { headers[k] = v; }); } catch { /* */ }
    const hint = headers["x-purpose"]; let i2 = init; if (hint) { delete headers["x-purpose"]; const h = new Headers(init?.headers ?? {}); h.delete("x-purpose"); i2 = { ...(init ?? {}), headers: h }; }
    const ok = await guardCheck(url, { method: init?.method ?? req?.method ?? "GET", headers, body: init?.body, purpose: hint });
    if (!ok) throw new NetworkBlockedError(dom, strict ? "Modo 100% Offline" : "bloqueada por ti");
    return origFetch(input, i2);
  };
  // 2) XMLHttpRequest
  const XO = w.XMLHttpRequest?.prototype;
  if (XO) {
    const open = XO.open, send = XO.send, setH = XO.setRequestHeader;
    XO.open = function (this: any, method: string, url: string, ...rest: any[]) { this.__g = { method, url: String(url), headers: {} }; return open.call(this, method, url, ...rest); };
    XO.setRequestHeader = function (this: any, k: string, v: string) { if (this.__g) this.__g.headers[k] = v; return setH.call(this, k, v); };
    XO.send = function (this: any, body?: any) {
      const g = this.__g; if (!g || !externalHost(g.url)) return send.call(this, body);
      guardCheck(g.url, { method: g.method, headers: g.headers, body }).then((ok) => {
        if (ok) { try { send.call(this, body); } catch (e) { this.dispatchEvent(new Event("error")); } return; }
        try { this.abort(); } catch { /* */ } this.dispatchEvent(new ProgressEvent("error")); this.dispatchEvent(new ProgressEvent("loadend"));
      });
    };
  }
  // 3) CapacitorHttp directo
  void import("@capacitor/core").then(({ CapacitorHttp }) => {
    if (!CapacitorHttp) return; const C: any = CapacitorHttp;
    const wrap = (name: string, method?: string) => { const o = C[name]?.bind(C); if (!o) return; C[name] = async (opts: any) => { const url = String(opts?.url ?? ""); const dom = externalHost(url); if (!dom) return o(opts); const ok = await guardCheck(url, { method: method ?? opts?.method ?? "GET", headers: opts?.headers, body: opts?.data }); if (!ok) throw new NetworkBlockedError(dom, strict ? "Modo 100% Offline" : "bloqueada por ti"); return o(opts); }; };
    wrap("request"); wrap("get", "GET"); wrap("post", "POST"); wrap("put", "PUT"); wrap("patch", "PATCH"); wrap("delete", "DELETE");
  }).catch(() => { /* sin Capacitor */ });
  applyStoredScreenSecure();
}
