import { useEffect, useRef, useState } from 'react';
import { Send, Sparkles, Check, X, Loader2, Terminal, Mic } from 'lucide-react';
import { BottomSheet } from './ui';
import { useApp } from '../store';
import { planIntent, type Action } from '../lib/orchestrator';
import { callAgent } from '../lib/agents';
import { hasLLM } from '../lib/settings';
import type { ToolId } from '../types';

interface Msg { id: number; role: 'user' | 'bot' | 'tool'; text: string; status?: 'run' | 'ok' | 'err'; action?: Action }
const SUGG = ['Crea un reel sobre mi cafetería con estilo neón', 'Escena 3D con tres esferas de cristal azul, rosa y verde', 'Hazme un anuncio completo con voz de mi app de recetas', 'Quita los silencios y ponle subtítulos al último vídeo'];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export default function ChatSheet() {
  const app = useApp(); const { chatOpen, setChatOpen } = app;
  const [msgs, setMsgs] = useState<Msg[]>([{ id: 0, role: 'bot', text: '¡Hola! Soy tu orquestador. Dime qué vídeo quieres y encadeno Hyperframes, Animate, Estudio 3D, Open Montage y FFmpeg por ti.' }]);
  const [text, setText] = useState(''); const [busy, setBusy] = useState(false); const end = useRef<HTMLDivElement>(null); const n = useRef(1);
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth' }); }, [msgs, chatOpen]);
  const add = (m: Omit<Msg, 'id'>) => { const id = n.current++; setMsgs((x) => [...x, { ...m, id }]); return id; };
  const upd = (id: number, p: Partial<Msg>) => setMsgs((x) => x.map((m) => (m.id === id ? { ...m, ...p } : m)));

  const send = async (t = text) => {
    t = t.trim(); if (!t || busy) return; setText(''); add({ role: 'user', text: t }); setBusy(true);
    try {
      const plan = await planIntent(t); add({ role: 'bot', text: plan.reply });
      for (const a of plan.actions) {
        const id = add({ role: 'tool', text: `${a.tool}.${a.op}`, status: 'run', action: a });
        try {
          let out = '';
          if (a.tool === 'nav') { app.setTab(a.args.tab as ToolId); out = 'Pestaña ' + a.args.tab; }
          else {
            const tabMap: Record<string, ToolId> = { hyperframes: 'hyperframes', animate: 'animate', ffmpeg: 'ffmpeg', studio3d: 'studio3d', montage: 'montage' };
            if (tabMap[a.tool]) { app.setTab(tabMap[a.tool]); await sleep(450); }
            setChatOpen(false); await sleep(250); out = await callAgent(a.tool, a.op, a.args);
          }
          upd(id, { status: 'ok', text: `${a.tool}.${a.op} → ${out}` }); await sleep(350);
        } catch (e: any) { upd(id, { status: 'err', text: `${a.tool}.${a.op} ✗ ${e.message}` }); add({ role: 'bot', text: 'Me detengo aquí: ' + e.message }); break; }
        setChatOpen(true);
      }
      if (plan.actions.length) { setChatOpen(true); add({ role: 'bot', text: 'Listo. Encontrarás los resultados en la Galería y en el reproductor.' }); }
    } finally { setBusy(false); }
  };
  const dictate = () => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition; if (!SR) return app.toast('Dictado no soportado en este navegador');
    const r = new SR(); r.lang = navigator.language || 'es-ES'; r.onresult = (e: any) => setText(e.results[0][0].transcript); r.start();
  };
  return (
    <BottomSheet open={chatOpen} onClose={() => setChatOpen(false)} title="Asistente orquestador" tall>
      <div className="flex flex-col min-h-full">
        <p className="text-[11px] text-zinc-500 mb-2 flex items-center gap-1"><Sparkles size={12} /> {hasLLM() ? 'Planificación con tu LLM (Gemini/OpenAI)' : 'Intérprete local de intenciones (activa Modo Cloud para usar IA)'}</p>
        <div className="flex-1 space-y-2.5 pb-3">
          {msgs.map((m) => m.role === 'tool' ? (
            <div key={m.id} className="bg-black border border-white/10 rounded-2xl p-3 font-mono text-[12px] flex items-start gap-2"><Terminal size={14} className="mt-0.5 text-brand-soft shrink-0" /><span className="flex-1 break-words text-zinc-300">{m.text}</span>{m.status === 'run' ? <Loader2 size={15} className="animate-spin text-brand-soft" /> : m.status === 'ok' ? <Check size={15} className="text-emerald-400" /> : <X size={15} className="text-red-400" />}</div>
          ) : (
            <div key={m.id} className={`max-w-[88%] rounded-3xl px-4 py-2.5 text-[15px] leading-snug whitespace-pre-wrap ${m.role === 'user' ? 'ml-auto bg-brand text-white rounded-br-lg' : 'bg-ink-700 text-zinc-100 rounded-bl-lg'}`}>{m.text}</div>
          ))}
          {msgs.length < 3 && <div className="flex flex-col gap-2 pt-1">{SUGG.map((s) => <button key={s} onClick={() => send(s)} className="text-left min-h-[48px] text-[13px] bg-ink-800 border border-white/10 rounded-2xl px-3.5 py-2 text-zinc-300">{s}</button>)}</div>}
          <div ref={end} />
        </div>
        <div className="sticky bottom-0 bg-ink-900 pt-2 pb-1 flex gap-2 items-end">
          <button onClick={dictate} className="w-12 h-12 rounded-full bg-ink-700 grid place-items-center shrink-0"><Mic size={19} /></button>
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={1} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }} placeholder="Pídeme un vídeo…" className="flex-1 min-h-[48px] max-h-28 bg-ink-700 rounded-3xl px-4 py-3 outline-none border border-white/10 focus:border-brand resize-none text-base" />
          <button onClick={() => send()} disabled={busy || !text.trim()} className="w-12 h-12 rounded-full bg-brand grid place-items-center shrink-0 disabled:opacity-40">{busy ? <Loader2 size={19} className="animate-spin" /> : <Send size={19} />}</button>
        </div>
      </div>
    </BottomSheet>
  );
}
