/**
 * Bóveda local cifrada (Web Crypto, AES-GCM 256).
 *  - DEK (clave de datos, aleatoria) cifra todo: localStorage, Preferences (SharedPreferences) e IndexedDB.
 *  - La DEK va envuelta (AES-GCM) con una KEK: o bien una clave NO exportable guardada en IndexedDB (sin PIN), o bien PBKDF2(PIN) (con PIN).
 *    Cambiar o quitar el PIN solo re-envuelve la DEK: los datos no se re-cifran.
 *  - localStorage se sustituye por una vista en RAM con escritura diferida cifrada (los consumidores síncronos siguen funcionando).
 * Límite honesto: protege los datos EN REPOSO (copias, adb, extracción del almacenamiento). Código malicioso que ya se ejecute dentro de la app
 * puede pedir la clave a este mismo módulo; para eso están el cortafuegos de red y la auditoría de compilación.
 */
const PFX = "enc1:";
const PLAIN = (k: string) => k.startsWith("vault.") || k === "igas-kv:net_strict" || k === "igas-kv:screen_secure";
const enc = new TextEncoder(), dec = new TextDecoder();
const b64 = (u: Uint8Array) => { let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

let realLS: Storage | null = null;
let dek: CryptoKey | null = null;
let status: "boot" | "locked" | "ready" = "boot";
const cache = new Map<string, string>();
const subs = new Set<() => void>(); const emit = () => subs.forEach((f) => f());
export const vaultSubscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const vaultStatus = () => status;
export const vaultHasPin = () => { try { return realLS?.getItem("vault.mode") === "pin"; } catch { return false; } };

// ---------- primitivas ----------
async function aesEnc(key: CryptoKey, data: Uint8Array): Promise<Uint8Array> { const iv = crypto.getRandomValues(new Uint8Array(12)); const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, data as BufferSource)); const o = new Uint8Array(12 + ct.length); o.set(iv); o.set(ct, 12); return o; }
async function aesDec(key: CryptoKey, blob: Uint8Array): Promise<Uint8Array> { return new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: blob.subarray(0, 12) as BufferSource }, key, blob.subarray(12) as BufferSource)); }
async function kekFromPin(pin: string, salt: Uint8Array) { const base = await crypto.subtle.importKey("raw", enc.encode(pin), "PBKDF2", false, ["deriveKey"]); return crypto.subtle.deriveKey({ name: "PBKDF2", salt: salt as BufferSource, iterations: 210000, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]); }

// ---------- KEK del dispositivo (no exportable) en IndexedDB ----------
const VDB = "igas-vault";
function vdb(): Promise<IDBDatabase> { return new Promise((res, rej) => { const r = indexedDB.open(VDB, 1); r.onupgradeneeded = () => r.result.createObjectStore("k"); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); }
async function deviceKek(create: boolean): Promise<CryptoKey | null> {
  const db = await vdb();
  const got = await new Promise<CryptoKey | undefined>((res, rej) => { const q = db.transaction("k").objectStore("k").get("kek"); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
  if (got || !create) return got ?? null;
  const k = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  await new Promise<void>((res, rej) => { const t = db.transaction("k", "readwrite"); t.objectStore("k").put(k, "kek"); t.oncomplete = () => res(); t.onerror = () => rej(t.error); });
  return k;
}
const importDek = (raw: Uint8Array) => crypto.subtle.importKey("raw", raw as BufferSource, "AES-GCM", true, ["encrypt", "decrypt"]);

// ---------- localStorage cifrado (vista en RAM + escritura diferida) ----------
const writeQ = new Map<string, Promise<void>>();
function persist(k: string, v: string | null) {
  const prev = writeQ.get(k) ?? Promise.resolve();
  const next = prev.then(async () => { try { if (v == null) realLS!.removeItem(k); else realLS!.setItem(k, PFX + b64(await aesEnc(dek!, enc.encode(v)))); } catch { /* cuota */ } });
  writeQ.set(k, next); void next.finally(() => { if (writeQ.get(k) === next) writeQ.delete(k); });
}
function makeStorage(): Storage {
  const keys = () => { const out: string[] = []; for (let i = 0; i < realLS!.length; i++) { const k = realLS!.key(i)!; if (PLAIN(k)) out.push(k); } cache.forEach((_v, k) => { if (!PLAIN(k)) out.push(k); }); return out; };
  const st: any = {
    getItem: (k: string) => { k = String(k); if (PLAIN(k)) return realLS!.getItem(k); if (status === "ready") return cache.get(k) ?? null; const raw = realLS!.getItem(k); return raw != null && !raw.startsWith(PFX) ? raw : null; },
    setItem: (k: string, v: string) => { k = String(k); v = String(v); if (PLAIN(k)) { realLS!.setItem(k, v); return; } cache.set(k, v); if (status === "ready") persist(k, v); },
    removeItem: (k: string) => { k = String(k); if (PLAIN(k)) { realLS!.removeItem(k); return; } cache.delete(k); if (status === "ready") persist(k, null); else realLS!.removeItem(k); },
    clear: () => { cache.clear(); realLS!.clear(); },
    key: (i: number) => keys()[i] ?? null,
  };
  Object.defineProperty(st, "length", { get: () => keys().length });
  return st as Storage;
}
let patched = false;
export function installVaultStorage() {
  if (patched || typeof window === "undefined") return; patched = true;
  try { realLS = window.localStorage; Object.defineProperty(window, "localStorage", { configurable: true, get: () => vstore }); } catch { realLS = null; }
}
let vstore: Storage;
if (typeof window !== "undefined") { try { realLS = window.localStorage; vstore = makeStorage(); } catch { /* sin localStorage */ } }

async function hydrate() {
  const mig: [string, string][] = [];
  for (let i = 0; i < realLS!.length; i++) {
    const k = realLS!.key(i)!; if (PLAIN(k)) continue; const raw = realLS!.getItem(k); if (raw == null) continue;
    if (raw.startsWith(PFX)) { try { cache.set(k, dec.decode(await aesDec(dek!, unb64(raw.slice(PFX.length))))); } catch { /* ilegible con esta clave: se deja */ } }
    else { cache.set(k, raw); mig.push([k, raw]); }
  }
  status = "ready"; mig.forEach(([k, v]) => persist(k, v)); // migra a cifrado lo que estaba en claro
}

/** Arranque: sin PIN abre sola; con PIN queda «locked» hasta `vaultUnlock(pin)`. */
export async function vaultInit(): Promise<"ready" | "locked"> {
  if (status === "ready") return "ready";
  if (!realLS || !crypto?.subtle) { status = "ready"; emit(); return "ready"; } // sin Web Crypto (WebView muy antiguo): no se bloquea la app
  installVaultStorage();
  const mode = realLS.getItem("vault.mode"); const wrap = realLS.getItem("vault.wrap");
  if (mode === "pin" && wrap) { status = "locked"; emit(); return "locked"; }
  try {
    const kek = await deviceKek(true)!;
    if (wrap) { dek = await importDek(await aesDec(kek!, unb64(wrap))); }
    else { const raw = crypto.getRandomValues(new Uint8Array(32)); dek = await importDek(raw); realLS.setItem("vault.wrap", b64(await aesEnc(kek!, raw))); realLS.setItem("vault.mode", "device"); }
    await hydrate(); emit(); return "ready";
  } catch { // la KEK se perdió (datos borrados): se parte de cero con una bóveda nueva
    try { realLS.removeItem("vault.wrap"); const kek = await deviceKek(true); const raw = crypto.getRandomValues(new Uint8Array(32)); dek = await importDek(raw); realLS.setItem("vault.wrap", b64(await aesEnc(kek!, raw))); realLS.setItem("vault.mode", "device"); } catch { /* */ }
    await hydrate(); emit(); return "ready";
  }
}
export async function vaultUnlock(pin: string): Promise<boolean> {
  try {
    const salt = unb64(realLS!.getItem("vault.salt")!); const kek = await kekFromPin(pin, salt);
    dek = await importDek(await aesDec(kek, unb64(realLS!.getItem("vault.wrap")!)));
    await hydrate(); emit(); return true;
  } catch { dek = null; return false; }
}
/** Activa/cambia el PIN (6-12 dígitos; los PIN antiguos de 4 siguen desbloqueando) o lo quita (pin = null). Solo re-envuelve la DEK. */
export async function vaultSetPin(pin: string | null): Promise<void> {
  if (!dek) throw new Error("Bóveda bloqueada"); if (pin != null && !/^\d{6,12}$/.test(pin)) throw new Error("El PIN nuevo debe tener entre 6 y 12 dígitos"); const raw = new Uint8Array(await crypto.subtle.exportKey("raw", dek));
  if (pin) { const salt = crypto.getRandomValues(new Uint8Array(16)); const kek = await kekFromPin(pin, salt); realLS!.setItem("vault.salt", b64(salt)); realLS!.setItem("vault.wrap", b64(await aesEnc(kek, raw))); realLS!.setItem("vault.mode", "pin"); }
  else { const kek = (await deviceKek(true))!; realLS!.removeItem("vault.salt"); realLS!.setItem("vault.wrap", b64(await aesEnc(kek, raw))); realLS!.setItem("vault.mode", "device"); }
  emit();
}

// ---------- cifrado de cadenas / bytes (Preferences, IndexedDB) ----------
export async function vaultSeal(text: string): Promise<string> { if (!dek) return text; return PFX + b64(await aesEnc(dek, enc.encode(text))); }
export async function vaultOpen(v: string | null | undefined): Promise<string | null> { if (v == null) return null; if (!v.startsWith(PFX)) return v; if (!dek) return null; try { return dec.decode(await aesDec(dek, unb64(v.slice(PFX.length)))); } catch { return null; } }
export async function vaultSealBytes(b: ArrayBuffer): Promise<ArrayBuffer> { if (!dek) return b; const o = await aesEnc(dek, new Uint8Array(b)); return o.buffer.slice(o.byteOffset, o.byteOffset + o.byteLength) as ArrayBuffer; }
export async function vaultOpenBytes(b: ArrayBuffer): Promise<ArrayBuffer> { if (!dek) throw new Error("Bóveda bloqueada"); const o = await aesDec(dek, new Uint8Array(b)); return o.buffer.slice(o.byteOffset, o.byteOffset + o.byteLength) as ArrayBuffer; }
export const vaultReady = () => status === "ready" && !!dek;

/** Registros de IndexedDB: los Blob de primer nivel y el resto (JSON) se guardan cifrados. */
export async function sealRecord<T extends { id: string }>(rec: T): Promise<unknown> {
  if (!dek) return rec; const meta: Record<string, unknown> = {}; const blobs: Record<string, { type: string; data: ArrayBuffer }> = {};
  for (const [k, v0] of Object.entries(rec)) { const v: unknown = v0; if (v instanceof Blob) blobs[k] = { type: v.type, data: await vaultSealBytes(await v.arrayBuffer()) }; else meta[k] = v; }
  let json: string; try { json = JSON.stringify(meta); } catch { return rec; }
  return { id: rec.id, __v: 2, meta: await vaultSealBytes(enc.encode(json).buffer as ArrayBuffer), blobs };
}
export async function openRecord<T>(r: any): Promise<T> {
  if (!r || r.__v !== 2) return r as T; const meta = JSON.parse(dec.decode(await vaultOpenBytes(r.meta))); const out: any = { ...meta };
  for (const [k, b] of Object.entries<any>(r.blobs ?? {})) out[k] = new Blob([await vaultOpenBytes(b.data)], { type: b.type });
  return out as T;
}

// ---------- borrado de pánico ----------
export async function panicWipe(): Promise<void> {
  try { cache.clear(); realLS?.clear(); } catch { /* */ } try { sessionStorage.clear(); } catch { /* */ }
  try { const { Preferences } = await import("@capacitor/preferences"); await Preferences.clear(); } catch { /* */ }
  try { const dbs = (await (indexedDB as any).databases?.()) ?? []; await Promise.all(dbs.map((d: any) => new Promise<void>((res) => { const r = indexedDB.deleteDatabase(d.name); r.onsuccess = r.onerror = r.onblocked = () => res(); }))); } catch { /* */ }
  for (const n of ["ai-video-studio", VDB]) { try { indexedDB.deleteDatabase(n); } catch { /* */ } }
  try { const ks = await caches.keys(); await Promise.all(ks.map((k) => caches.delete(k))); } catch { /* */ }
  try { navigator.serviceWorker?.getRegistrations().then((r) => r.forEach((x) => x.unregister())); } catch { /* */ }
}
