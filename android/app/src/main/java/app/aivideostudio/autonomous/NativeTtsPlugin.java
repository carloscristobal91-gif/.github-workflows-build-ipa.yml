package app.aivideostudio.autonomous;

import android.content.Context;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.util.Base64;

import android.speech.tts.Voice;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

/** Voz real y gratuita: convierte texto a un .wav con el motor TextToSpeech de Android (sin red, sin claves). */
@CapacitorPlugin(name = "NativeTts")
public class NativeTtsPlugin extends Plugin {
    private TextToSpeech tts;
    private boolean ready = false;
    private int initStatus = -1;

    private Locale parse(String tag) {
        if (tag == null || tag.isEmpty()) return new Locale("es", "ES");
        String[] p = tag.replace('_', '-').split("-");
        return p.length > 1 ? new Locale(p[0], p[1]) : new Locale(p[0]);
    }

    private boolean initializing = false;
    private final List<Runnable> waiting = new ArrayList<>();
    private final List<PluginCall> waitingCalls = new ArrayList<>();

    /** Crea el motor (asíncrono) y ejecuta `then` SOLO cuando OnInitListener devolvió SUCCESS; las llamadas simultáneas esperan en cola (una sola instancia). */
    private void withEngine(final PluginCall call, final Runnable then) {
        if (ready && tts != null) { then.run(); return; }
        waiting.add(then); waitingCalls.add(call);
        if (initializing) return;
        initializing = true;
        try {
            tts = new TextToSpeech(getContext(), status -> {
                initializing = false; initStatus = status;
                List<Runnable> run = new ArrayList<>(waiting); List<PluginCall> calls = new ArrayList<>(waitingCalls);
                waiting.clear(); waitingCalls.clear();
                if (status == TextToSpeech.SUCCESS) { ready = true; for (Runnable r : run) r.run(); }
                else { tts = null; for (PluginCall c : calls) c.reject("No hay motor de voz (TextToSpeech) disponible en este dispositivo (init=" + status + ").", "NO_ENGINE"); }
            });
        } catch (Exception e) {
            initializing = false; tts = null;
            List<PluginCall> calls = new ArrayList<>(waitingCalls); waiting.clear(); waitingCalls.clear();
            for (PluginCall c : calls) c.reject("No se pudo iniciar TextToSpeech: " + e.getMessage(), "NO_ENGINE");
        }
    }

    private boolean langOk(int r) { return r != TextToSpeech.LANG_MISSING_DATA && r != TextToSpeech.LANG_NOT_SUPPORTED; }

    /** Prueba el idioma pedido (es-ES), luego solo el idioma (es) y por último el del sistema. Devuelve la etiqueta usada o null. */
    private String applyLang(String tag) {
        Locale[] tries = new Locale[] { parse(tag), new Locale(parse(tag).getLanguage()), Locale.getDefault() };
        for (Locale l : tries) {
            try { if (langOk(tts.setLanguage(l))) return l.toLanguageTag(); } catch (Exception ignored) { }
        }
        return null;
    }

    /** Comprueba motor e idioma: { available, langOk, engine } */
    @PluginMethod
    public void check(final PluginCall call) {
        final String lang = call.getString("lang", "es-ES");
        withEngine(call, () -> {
            String used = applyLang(lang);
            JSObject o = new JSObject();
            o.put("available", true);
            o.put("langOk", used != null);
            o.put("used", used == null ? "" : used);
            o.put("engine", tts.getDefaultEngine());
            call.resolve(o);
        });
    }

    /** Lista de voces instaladas filtradas por idioma (prefijo, p.ej. "es"): [{ id, name, locale, quality, latency, network }] */
    @PluginMethod
    public void voices(final PluginCall call) {
        final String lang = call.getString("lang", "es");
        withEngine(call, () -> {
            try {
                String pre = lang.replace('_', '-').split("-")[0].toLowerCase(Locale.ROOT);
                Set<Voice> all = tts.getVoices();
                List<Voice> list = new ArrayList<>();
                if (all != null) for (Voice v : all) if (v.getLocale() != null && v.getLocale().getLanguage().equalsIgnoreCase(pre)) list.add(v);
                Collections.sort(list, (a, b) -> b.getQuality() != a.getQuality() ? b.getQuality() - a.getQuality() : a.getName().compareTo(b.getName()));
                JSArray arr = new JSArray();
                for (Voice v : list) {
                    JSObject o = new JSObject();
                    o.put("id", v.getName()); o.put("name", v.getName()); o.put("locale", v.getLocale().toLanguageTag());
                    o.put("quality", v.getQuality()); o.put("latency", v.getLatency()); o.put("network", v.isNetworkConnectionRequired());
                    arr.put(o);
                }
                JSObject res = new JSObject(); res.put("voices", arr); call.resolve(res);
            } catch (Exception e) { call.reject("No se pudo listar las voces: " + e.getMessage(), "VOICES"); }
        });
    }

    /** Sintetiza a WAV: { base64, mime:'audio/wav' } */
    @PluginMethod
    public void synthesize(final PluginCall call) {
        final String text = call.getString("text", "");
        final String lang = call.getString("lang", "es-ES");
        final float rate = call.getFloat("rate", 1.0f);
        final float pitch = call.getFloat("pitch", 1.0f);
        final String voiceId = call.getString("voice", "");
        if (text == null || text.trim().isEmpty()) { call.reject("Texto vacío", "EMPTY"); return; }
        withEngine(call, () -> {
            String used = applyLang(lang);
            if (used == null) {
                call.reject("El motor de voz no tiene datos para el idioma " + lang + ". Instala la voz en Ajustes > Idioma > Salida de texto a voz.", "NO_LANG");
                return;
            }
            if (voiceId != null && !voiceId.isEmpty()) {
                try { Set<Voice> all = tts.getVoices(); if (all != null) for (Voice v : all) if (v.getName().equals(voiceId)) { tts.setVoice(v); break; } } catch (Exception ignored) { }
            }
            tts.setSpeechRate(Math.max(0.5f, Math.min(2.0f, rate)));
            tts.setPitch(Math.max(0.5f, Math.min(2.0f, pitch)));
            final File out = new File(getContext().getCacheDir(), "tts-" + UUID.randomUUID() + ".wav");
            final String id = "u" + UUID.randomUUID();
            tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                @Override public void onStart(String u) { }
                @Override public void onDone(String u) {
                    if (!id.equals(u)) return;
                    try {
                        FileInputStream in = new FileInputStream(out);
                        ByteArrayOutputStream bos = new ByteArrayOutputStream();
                        byte[] buf = new byte[16384]; int n;
                        while ((n = in.read(buf)) > 0) bos.write(buf, 0, n);
                        in.close(); out.delete();
                        if (bos.size() < 100) { call.reject("El motor generó un audio vacío.", "EMPTY_AUDIO"); return; }
                        JSObject o = new JSObject();
                        o.put("base64", Base64.encodeToString(bos.toByteArray(), Base64.NO_WRAP));
                        o.put("mime", "audio/wav");
                        call.resolve(o);
                    } catch (Exception e) { call.reject("No se pudo leer el audio: " + e.getMessage(), "IO"); }
                }
                @Override public void onError(String u) { if (id.equals(u)) { out.delete(); call.reject("El motor de voz falló al sintetizar.", "SYNTH"); } }
                @Override public void onError(String u, int code) { if (id.equals(u)) { out.delete(); call.reject("El motor de voz falló (código " + code + ").", "SYNTH"); } }
            });
            Bundle params = new Bundle();
            int res = tts.synthesizeToFile(text, params, out, id);
            if (res != TextToSpeech.SUCCESS) call.reject("synthesizeToFile rechazó la petición.", "SYNTH");
        });
    }

    @Override
    protected void handleOnDestroy() {
        if (tts != null) { try { tts.shutdown(); } catch (Exception ignored) { } tts = null; ready = false; }
    }
}
