// Genera out/ (export estático). Las rutas API no pueden exportarse: se apartan durante el build
// y se restauran siempre, aunque el build falle. El backend vive aparte (NEXT_PUBLIC_API_BASE_URL).
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, renameSync } from "node:fs";

// Runtime WASM de ONNX (≈22 MB) empaquetado en la app: Kokoro local funciona sin CDN tras la primera descarga del modelo.
mkdirSync("public/ort", { recursive: true });
// El módulo va como .js: el WebView de Android no siempre sirve .mjs con MIME de JavaScript.
copyFileSync("node_modules/@huggingface/transformers/dist/ort-wasm-simd-threaded.jsep.mjs", "public/ort/ort-jsep.js");
copyFileSync("node_modules/@huggingface/transformers/dist/ort-wasm-simd-threaded.jsep.wasm", "public/ort/ort-jsep.wasm");

const api = "src/app/api";
const tmp = "src/.api-excluded";
const moved = existsSync(api);
if (moved) renameSync(api, tmp);
let code = 1;
try {
  code = spawnSync("npx", ["next", "build"], { stdio: "inherit", env: { ...process.env, NEXT_OUTPUT: "export" } }).status ?? 1;
} finally {
  if (moved) renameSync(tmp, api);
}
if (code === 0) code = spawnSync("node", ["scripts/inject-csp.mjs", "out"], { stdio: "inherit" }).status ?? 1; // CSP (meta + hashes) en cada HTML
process.exit(code);
