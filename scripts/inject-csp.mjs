// Inyecta la Content-Security-Policy en cada HTML de out/ (export estático: no hay cabeceras HTTP, así que va como <meta>).
// Los scripts en línea de Next (hidratación) se autorizan por HASH SHA-256, de modo que script-src puede seguir siendo 'self' sin 'unsafe-inline'.
// connect-src sale de src/security/approvedDomains.json (la misma lista que usa el cortafuegos de ejecución).
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const OUT = process.argv[2] || "out";
const cfg = JSON.parse(readFileSync("src/security/approvedDomains.json", "utf8"));
const hosts = cfg.approved.flatMap((d) => [`https://${d}`, `https://*.${d}`]);
const wss = cfg.approved.filter((d) => d === "supabase.co").map((d) => `wss://*.${d}`);

export function buildCsp(scriptHashes) {
  return [
    "default-src 'self'",
    `script-src 'self' 'wasm-unsafe-eval'${scriptHashes.map((h) => ` 'sha256-${h}'`).join("")}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "media-src 'self' data: blob:",
    "font-src 'self' data:",
    `connect-src 'self' blob: data: ${[...hosts, ...wss].join(" ")}`,
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "frame-src 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join("; ");
}

const walk = (d) => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : p.endsWith(".html") ? [p] : []; });
let n = 0, hashes = 0;
for (const f of walk(OUT)) {
  let html = readFileSync(f, "utf8"); html = html.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/i, "");
  const hs = new Set();
  for (const m of html.matchAll(/<script(?![^>]*\ssrc=)([^>]*)>([\s\S]*?)<\/script>/gi)) { if (/type=["']application\/(ld\+)?json["']/i.test(m[1])) continue; if (m[2].trim()) hs.add(createHash("sha256").update(m[2]).digest("base64")); }
  const meta = `<meta http-equiv="Content-Security-Policy" content="${buildCsp([...hs]).replace(/"/g, "&quot;")}">`;
  if (!/<head[^>]*>/i.test(html)) continue;
  html = html.replace(/<head([^>]*)>/i, `<head$1>${meta}`); writeFileSync(f, html); n++; hashes += hs.size;
}
console.log(`🛡️  CSP inyectada en ${n} HTML (${hashes} scripts en línea autorizados por hash)`);
