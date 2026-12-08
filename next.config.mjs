import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
// NEXT_OUTPUT=export → web estática en out/ (la usa Capacitor para la APK).
const isExport = process.env.NEXT_OUTPUT === "export";

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  ...(isExport ? { output: "export", trailingSlash: true } : {}),
  images: { unoptimized: true },
  env: { NEXT_PUBLIC_STATIC: isExport ? "1" : "0" },
  // Alias explícito de "@/": no depende de cómo se llame la carpeta del proyecto.
  webpack(config) {
    config.resolve.alias["@"] = path.join(root, "src");
    return config;
  },
  // `headers()` no existe en export estático; sw.js sin caché solo aplica al build con servidor.
  ...(isExport
    ? {}
    : {
        async headers() {
          return [{ source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }, { key: "Service-Worker-Allowed", value: "/" }] }];
        },
      }),
};
export default nextConfig;
