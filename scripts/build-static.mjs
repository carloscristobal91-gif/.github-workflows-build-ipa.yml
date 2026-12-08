// Genera out/ (export estático). Las rutas API no pueden exportarse: se apartan durante el build
// y se restauran siempre, aunque el build falle. El backend vive aparte (NEXT_PUBLIC_API_BASE_URL).
import { spawnSync } from "node:child_process";
import { existsSync, renameSync } from "node:fs";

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
process.exit(code);
