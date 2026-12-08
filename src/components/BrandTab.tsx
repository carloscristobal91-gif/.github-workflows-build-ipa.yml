"use client";
import { useEffect, useState } from "react";
import { BrandProfile } from "@/lib/types";
import { cn, splitList } from "@/lib/utils";
import { isLocalMode } from "@/lib/store";
import { useBackHandler } from "@/lib/native";
import { useApp } from "./AppContext";
import { Badge, Button, Card, Chip, Field, Header, Input, Textarea } from "./ui";

const TONES = ["Cercano y directo", "Profesional y claro", "Divertido y desenfadado", "Inspirador", "Experto y analítico", "Provocador"];
const EMPTY: BrandProfile = { niche: "", target_audience: "", main_offer: "", tone_of_voice: "", forbidden_words: [], content_pillars: [] };
const STEPS = ["Nicho", "Audiencia", "Oferta", "Tono de voz", "Pilares y límites"];

export default function BrandTab({ active = true }: { active?: boolean }) {
  const { brand, setBrand, store, toast, agentInfo, openSettings } = useApp();
  const [editing, setEditing] = useState(false);
  const [step, setStep] = useState(0);
  const [f, setF] = useState<BrandProfile>(EMPTY);
  const [forbidden, setForbidden] = useState("");
  const [pillars, setPillars] = useState("");
  const [saving, setSaving] = useState(false);
  useBackHandler(active && editing && (step > 0 || !!brand), () => { if (step > 0) setStep(step - 1); else setEditing(false); });

  useEffect(() => {
    setF(brand ?? EMPTY);
    setForbidden((brand?.forbidden_words ?? []).join(", "));
    setPillars((brand?.content_pillars ?? []).join("\n"));
  }, [brand]);
  useEffect(() => { if (!brand) setEditing(true); }, [brand]);

  const valid = [f.niche.trim(), f.target_audience.trim(), f.main_offer.trim(), f.tone_of_voice.trim(), true][step];

  const save = async () => {
    setSaving(true);
    try {
      const saved = await store.saveBrand({ ...f, forbidden_words: splitList(forbidden), content_pillars: pillars.split("\n").map((x) => x.trim()).filter(Boolean) });
      setBrand(saved);
      toast("Memoria de marca guardada");
      setEditing(false); setStep(0);
    } catch (e: any) { toast(e.message, "err"); } finally { setSaving(false); }
  };

  if (!editing && brand) {
    return (
      <div className="animate-fade-in space-y-3">
        <Header title="Mi Marca" subtitle="Memoria base del agente" right={<Button size="sm" variant="soft" onClick={() => setEditing(true)}>✏️ Editar</Button>} />
        {([["Nicho", brand.niche], ["Audiencia", brand.target_audience], ["Oferta principal", brand.main_offer], ["Tono de voz", brand.tone_of_voice]] as const).map(([l, v]) => (
          <Card key={l}><div className="text-xs font-bold uppercase tracking-wider text-zinc-500">{l}</div><div className="mt-1 text-[15px]">{v || "—"}</div></Card>
        ))}
        <Card><div className="text-xs font-bold uppercase tracking-wider text-zinc-500">Pilares de contenido</div><div className="mt-2 flex flex-wrap gap-2">{brand.content_pillars.length ? brand.content_pillars.map((p) => <Badge key={p} tone="violet">{p}</Badge>) : "—"}</div></Card>
        <Card><div className="text-xs font-bold uppercase tracking-wider text-zinc-500">Palabras prohibidas</div><div className="mt-2 flex flex-wrap gap-2">{brand.forbidden_words.length ? brand.forbidden_words.map((p) => <Badge key={p} tone="pink">{p}</Badge>) : "—"}</div></Card>
        <Card onClick={openSettings} className="flex items-center gap-3"><span className="text-2xl">⚙️</span><div className="flex-1"><div className="font-semibold">Ajustes de Motor IA</div><div className="text-[13px] text-zinc-400">Clave propia, servidor o demo — sin recompilar</div></div><span>→</span></Card>
        <Account />
      </div>
    );
  }

  return (
    <div className="animate-fade-in">
      <Header title="Setup de marca" subtitle={`Paso ${step + 1} de 5 · ${STEPS[step]}`} onBack={brand ? () => setEditing(false) : undefined} />
      <div className="mb-5 flex gap-1.5" role="progressbar" aria-valuenow={step + 1} aria-valuemin={1} aria-valuemax={5}>{STEPS.map((_, i) => <div key={i} className={cn("h-1.5 flex-1 rounded-full", i <= step ? "bg-ig-gradient" : "bg-ink-700")} />)}</div>

      <div className="space-y-4">
        {step === 0 && <Field label="¿En qué nicho estás?" hint="sé específico"><Textarea value={f.niche} onChange={(e) => setF({ ...f, niche: e.target.value })} placeholder="Ej: nutrición para mujeres de 30-45 con poco tiempo" /></Field>}
        {step === 1 && <Field label="¿A quién ayudas exactamente?" hint="dolor y deseo"><Textarea value={f.target_audience} onChange={(e) => setF({ ...f, target_audience: e.target.value })} placeholder="Ej: madres trabajadoras que quieren comer sano sin cocinar 2 horas" /></Field>}
        {step === 2 && <Field label="¿Cuál es tu oferta principal?" hint="lo que vendes o ofreces"><Textarea value={f.main_offer} onChange={(e) => setF({ ...f, main_offer: e.target.value })} placeholder="Ej: programa de menús semanales de 30 minutos" /></Field>}
        {step === 3 && (
          <>
            <div className="flex flex-wrap gap-2">{TONES.map((t) => <Chip key={t} active={f.tone_of_voice === t} onClick={() => setF({ ...f, tone_of_voice: t })}>{t}</Chip>)}</div>
            <Field label="O descríbelo con tus palabras"><Input value={f.tone_of_voice} onChange={(e) => setF({ ...f, tone_of_voice: e.target.value })} placeholder="Ej: cercano, con humor y sin tecnicismos" /></Field>
          </>
        )}
        {step === 4 && (
          <>
            <Field label="Pilares de contenido" hint="uno por línea"><Textarea value={pillars} onChange={(e) => setPillars(e.target.value)} placeholder={"Educación\nPrueba social\nHistoria personal\nOferta"} /></Field>
            <Field label="Palabras prohibidas" hint="separadas por coma"><Textarea className="min-h-[72px]" value={forbidden} onChange={(e) => setForbidden(e.target.value)} placeholder="increíble, revolucionario, hack" /></Field>
          </>
        )}
      </div>

      <div className="mt-6 grid grid-cols-2 gap-3">
        <Button variant="ghost" disabled={step === 0} onClick={() => setStep(step - 1)}>Atrás</Button>
        {step < 4 ? <Button variant="primary" disabled={!valid} onClick={() => setStep(step + 1)}>Siguiente</Button> : <Button variant="primary" loading={saving} onClick={save}>💾 Guardar</Button>}
      </div>
      {isLocalMode && <p className="mt-4 text-center text-xs text-zinc-500">Modo local: se guarda en este dispositivo. Configura Supabase para sincronizar.</p>}
      {agentInfo?.demo && <p className="mt-1 text-center text-xs text-zinc-500">Agente en modo demo.</p>}
    </div>
  );
}

function Account() {
  const { session, signOut } = useApp();
  return (
    <Card className="mt-4">
      <div className="text-xs font-bold uppercase tracking-wider text-zinc-500">Cuenta</div>
      {isLocalMode ? <p className="mt-1 text-sm text-zinc-400">Modo local sin Supabase. Tus datos viven en este navegador.</p> : <><p className="mt-1 text-sm">{session?.user.email}</p><Button className="mt-3" variant="ghost" block onClick={signOut}>Cerrar sesión</Button></>}
    </Card>
  );
}
