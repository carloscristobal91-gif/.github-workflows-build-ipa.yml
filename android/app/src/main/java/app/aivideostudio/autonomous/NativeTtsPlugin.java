package app.aivideostudio.autonomous;

import android.content.Context;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.util.Base64;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.util.Locale;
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

    /** Crea el motor (asíncrono) y ejecuta `then` en cuanto está listo; reutiliza la instancia. */
    private void withEngine(final PluginCall call, final Runnable then) {
        if (ready && tts != null) { then.run(); return; }
        final Context ctx = getContext();
        try {
            tts = new TextToSpeech(ctx, status -> {
                initStatus = status;
                if (status == TextToSpeech.SUCCESS) { ready = true; then.run(); }
                else { tts = null; call.reject("No hay motor de voz (TextToSpeech) disponible en este dispositivo.", "NO_ENGINE"); }
            });
        } catch (Exception e) {
            call.reject("No se pudo iniciar TextToSpeech: " + e.getMessage(), "NO_ENGINE");
        }
    }

    /** Comprueba motor e idioma: { available, langOk, engine } */
    @PluginMethod
    public void check(final PluginCall call) {
        final String lang = call.getString("lang", "es-ES");
        withEngine(call, () -> {
            int r = tts.setLanguage(parse(lang));
            JSObject o = new JSObject();
            o.put("available", true);
            o.put("langOk", r != TextToSpeech.LANG_MISSING_DATA && r != TextToSpeech.LANG_NOT_SUPPORTED);
            o.put("engine", tts.getDefaultEngine());
            call.resolve(o);
        });
    }

    /** Sintetiza a WAV: { base64, mime:'audio/wav' } */
    @PluginMethod
    public void synthesize(final PluginCall call) {
        final String text = call.getString("text", "");
        final String lang = call.getString("lang", "es-ES");
        final float rate = call.getFloat("rate", 1.0f);
        if (text == null || text.trim().isEmpty()) { call.reject("Texto vacío", "EMPTY"); return; }
        withEngine(call, () -> {
            int r = tts.setLanguage(parse(lang));
            if (r == TextToSpeech.LANG_MISSING_DATA || r == TextToSpeech.LANG_NOT_SUPPORTED) {
                call.reject("El motor de voz no tiene datos para el idioma " + lang + ". Instala la voz en Ajustes > Idioma > Salida de texto a voz.", "NO_LANG");
                return;
            }
            tts.setSpeechRate(Math.max(0.5f, Math.min(2.0f, rate)));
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
