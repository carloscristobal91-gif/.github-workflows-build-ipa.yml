import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.igagent.studio",
  appName: "IG Agent Studio",
  webDir: "out",
  backgroundColor: "#0b0b12",
  android: { allowMixedContent: false, webContentsDebuggingEnabled: false },
  plugins: {
    // fetch() nativo: sin CORS ni límites del WebView al llamar a Gemini/OpenAI/Anthropic o a tu servidor.
    CapacitorHttp: { enabled: true },
  },
};

export default config;
