// Auditoría de privacidad en tiempo de compilación. Falla el build (exit 1) si encuentra:
//  1) URLs http(s) a dominios que no están en src/security/approvedDomains.json,
//  2) SDK de analítica/telemetría (en package.json o importados desde src/),
//  3) claves o secretos escritos en el código.
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, relative } from "node:path";

const ROOT = process.cwd();
const cfg = JSON.parse(readFileSync(join(ROOT, "src/security/approvedDomains.json"), "utf8"));
const allowed = [...cfg.approved, ...cfg.placeholders];
const hostOk = (h) => { h = h.toLowerCase(); return h === "localhost" || h === "127.0.0.1" || allowed.some((d) => h === d || h.endsWith("." + d)); };

const TRACKERS = ["firebase-analytics", "@firebase/analytics", "firebase/analytics", "@sentry/", "sentry-cordova", "mixpanel", "amplitude", "@segment/", "analytics-node", "analytics.js", "google-analytics", "gtag", "@google-analytics", "react-ga", "posthog", "hotjar", "logrocket", "bugsnag", "datadog", "newrelic", "appcenter", "@microsoft/applicationinsights", "heap-api", "fullstory", "crashlytics", "appsflyer", "adjust-", "branch-sdk", "onesignal", "facebook-sdk", "react-native-fbsdk", "@vercel/analytics", "@vercel/speed-insights", "plausible", "matomo"];
const SECRETS = [
  [/AIza[0-9A-Za-z_-]{35}/, "clave de Google API"], [/\bsk-ant-[A-Za-z0-9_-]{20,}/, "clave de Anthropic"], [/\bsk-(?:proj-)?[A-Za-z0-9_-]{32,}/, "clave de OpenAI"],
  [/\bAKIA[0-9A-Z]{16}\b/, "clave de AWS"], [/\bgh[pousr]_[A-Za-z0-9]{36,}/, "token de GitHub"], [/\bxox[baprs]-[A-Za-z0-9-]{10,}/, "token de Slack"],
  [/-----BEGIN (?:RSA |EC |OPENSSH |)PRIVATE KEY-----/, "clave privada"], [/\beyJ[A-Za-z0-9_-]{20,}\.eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}/, "JWT"],
  [/(?:api[_-]?key|secret|token|passwd|password)["']?\s*[:=]\s*["'][A-Za-z0-9_\-/+=]{24,}["']/i, "secreto asignado en el código"],
];
const EXT = /\.(ts|tsx|js|jsx|mjs|json|css|html)$/;
const files = [];
(function walk(d) { for (const n of readdirSync(d)) { if (n === "node_modules" || n.startsWith(".")) continue; const p = join(d, n); const s = statSync(p); if (s.isDirectory()) walk(p); else if (EXT.test(n)) files.push(p); } })(join(ROOT, "src"));

const problems = [];
const add = (kind, file, line, msg) => problems.push(`  ✖ [${kind}] ${relative(ROOT, file)}${line ? ":" + line : ""} — ${msg}`);

for (const f of files) {
  if (f.endsWith("approvedDomains.json")) continue;
  const lines = readFileSync(f, "utf8").split("\n");
  lines.forEach((ln, i) => {
    for (const m of ln.matchAll(/\b(?:https?|wss?):\/\/([A-Za-z0-9._-]+)/g)) { const h = m[1].replace(/\.$/, ""); if (h && !hostOk(h)) add("URL", f, i + 1, `dominio externo no aprobado «${h}» (añádelo a src/security/approvedDomains.json si es legítimo)`); }
    for (const [re, name] of SECRETS) if (re.test(ln)) add("SECRETO", f, i + 1, `posible ${name} escrito en el código`);
    if (/^\s*(?:import\b|export\b.*\bfrom\b|.*\brequire\()/.test(ln) && !/^\s*\/\//.test(ln)) { const low = ln.toLowerCase(); for (const t of TRACKERS) if (low.includes(`"${t}`) || low.includes(`'${t}`) || low.includes(`/${t}`)) add("TELEMETRÍA", f, i + 1, `importa el SDK de seguimiento «${t}»`); }
  });
}
const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
for (const sec of ["dependencies", "devDependencies", "optionalDependencies"]) for (const dep of Object.keys(pkg[sec] ?? {})) { const low = dep.toLowerCase(); for (const t of TRACKERS) if (low === t || low.startsWith(t) || low.includes(t.replace(/\/$/, ""))) add("TELEMETRÍA", join(ROOT, "package.json"), 0, `dependencia de seguimiento «${dep}»`); }
for (const g of ["android/app/build.gradle", "android/build.gradle"]) { const p = join(ROOT, g); if (existsSync(p)) { const t = readFileSync(p, "utf8").toLowerCase(); for (const k of ["firebase", "crashlytics", "google-services", "appcenter", "sentry", "mixpanel", "amplitude", "segment.analytics"]) if (t.includes(k)) add("TELEMETRÍA", p, 0, `Gradle referencia «${k}»`); } }
const man = join(ROOT, "android/app/src/main/AndroidManifest.xml");
if (existsSync(man)) { const t = readFileSync(man, "utf8"); if (/usesCleartextTraffic="true"/.test(t)) add("ANDROID", man, 0, "usesCleartextTraffic=true"); if (!/networkSecurityConfig="@xml\/network_security_config"/.test(t)) add("ANDROID", man, 0, "falta android:networkSecurityConfig"); if (/FLAG_SECURE/.test(t)) add("ANDROID", man, 0, "FLAG_SECURE no debe fijarse por defecto"); }
const nsc = join(ROOT, "android/app/src/main/res/xml/network_security_config.xml");
if (!existsSync(nsc) || !/cleartextTrafficPermitted="false"/.test(readFileSync(nsc, "utf8"))) add("ANDROID", nsc, 0, "network_security_config.xml ausente o permite tráfico en claro");

if (problems.length) { console.error(`\n🛡️  Auditoría de privacidad: ${problems.length} problema(s)\n${problems.join("\n")}\n`); process.exit(1); }
console.log(`🛡️  Auditoría de privacidad OK · ${files.length} archivos revisados · ${allowed.length} dominios en la lista blanca · sin SDK de telemetría ni secretos`);
