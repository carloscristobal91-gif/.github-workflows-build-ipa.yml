# IG Agent Studio

PWA mobile-first: agente autónomo de crecimiento en Instagram (Next.js 15 App Router + TypeScript + Tailwind + Supabase).

## Arranque rápido (modo local + demo, sin configurar nada)
```bash
npm install
npm run dev        # http://localhost:3000
```
Sin variables de entorno la app guarda en `localStorage` y el agente usa generadores demo deterministas.

## Producción con Supabase + IA
1. En Supabase > SQL Editor ejecuta `supabase/schema.sql` (5 tablas + RLS).
2. Copia `.env.example` a `.env.local` y rellena `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `AI_PROVIDER` (`gemini|openai|anthropic`) y `AI_API_KEY` (solo servidor).
3. `npm run build && npm start`. Sin `AI_API_KEY` el agente vuelve a modo demo.

## Arquitectura
- `src/app/api/agent/route.ts`: endpoint único. Valida el JWT, carga `brand_profiles` + últimos 3 de `content_library`/`account_audits` (con RLS) e inyecta ese contexto en el prompt. `skill: "pipeline"` responde en streaming NDJSON.
- `src/lib/ai/`: `providers.ts` (Gemini/OpenAI/Anthropic), `prompts.ts`, `demo.ts`, `agent.ts` (pipeline: reel → hook < 8 se reescribe con `HOOK_FORMULAS` → humanizador → caption), `humanize.ts`, `rubric.ts` (12 criterios = 100 pts).
- `src/data/hookFormulas.ts`: las 26 fórmulas.
- `src/lib/outliers.ts`: mediana por cuenta y ratio calculados en código.
- `src/lib/store.ts`: capa de datos Supabase / localStorage.
- `public/manifest.json`, `public/sw.js`: instalable en iOS y Android (el service worker solo se registra en producción).
