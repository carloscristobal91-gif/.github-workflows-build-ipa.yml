package app.aivideostudio.autonomous;

import android.Manifest;
import android.content.Intent;
import android.os.Bundle;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;

import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.util.ArrayList;

/** Dictado por voz nativo: android.speech.SpeechRecognizer + RecognizerIntent.ACTION_RECOGNIZE_SPEECH, con permiso RECORD_AUDIO en tiempo de ejecución. */
@CapacitorPlugin(name = "NativeSpeech", permissions = { @Permission(strings = { Manifest.permission.RECORD_AUDIO }, alias = "mic") })
public class NativeSpeechPlugin extends Plugin {
    private SpeechRecognizer rec;

    @PluginMethod
    public void available(PluginCall call) {
        JSObject o = new JSObject();
        o.put("available", SpeechRecognizer.isRecognitionAvailable(getContext()));
        o.put("permission", getPermissionState("mic").toString());
        call.resolve(o);
    }

    /** Pide el permiso de micrófono si hace falta (solo al pulsar el botón) y empieza a escuchar. */
    @PluginMethod
    public void start(PluginCall call) {
        if (getPermissionState("mic") != PermissionState.GRANTED) { requestPermissionForAlias("mic", call, "micPermResult"); return; }
        begin(call);
    }

    @PermissionCallback
    private void micPermResult(PluginCall call) {
        if (getPermissionState("mic") == PermissionState.GRANTED) begin(call);
        else call.reject("Permiso de micrófono denegado. Actívalo en Ajustes del teléfono › Apps › AI Video Studio › Permisos.", "PERMISSION");
    }

    private void begin(final PluginCall call) {
        if (!SpeechRecognizer.isRecognitionAvailable(getContext())) { call.reject("Este teléfono no tiene un servicio de reconocimiento de voz (instala o activa «Google» / «Servicios de voz»).", "NO_RECOGNIZER"); return; }
        final String lang = call.getString("lang", "es-ES");
        getActivity().runOnUiThread(() -> {
            try {
                destroy();
                rec = SpeechRecognizer.createSpeechRecognizer(getContext());
                rec.setRecognitionListener(new RecognitionListener() {
                    @Override public void onReadyForSpeech(Bundle p) { state(true); }
                    @Override public void onBeginningOfSpeech() { }
                    @Override public void onRmsChanged(float v) { JSObject o = new JSObject(); o.put("level", v); notifyListeners("level", o); }
                    @Override public void onBufferReceived(byte[] b) { }
                    @Override public void onEndOfSpeech() { }
                    @Override public void onPartialResults(Bundle b) { String t = first(b); if (!t.isEmpty()) { JSObject o = new JSObject(); o.put("text", t); notifyListeners("partial", o); } }
                    @Override public void onResults(Bundle b) { JSObject o = new JSObject(); o.put("text", first(b)); notifyListeners("result", o); state(false); }
                    @Override public void onError(int code) {
                        if (code == SpeechRecognizer.ERROR_CLIENT) { state(false); return; }
                        JSObject o = new JSObject(); o.put("code", code); o.put("message", msg(code)); notifyListeners("error", o); state(false);
                    }
                    @Override public void onEvent(int t, Bundle b) { }
                });
                Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
                i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
                i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang);
                i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, lang);
                i.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
                i.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
                i.putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, getContext().getPackageName());
                rec.startListening(i);
                call.resolve();
            } catch (Exception e) { call.reject("No se pudo iniciar el dictado: " + e.getMessage(), "START"); }
        });
    }

    @PluginMethod
    public void stop(PluginCall call) { getActivity().runOnUiThread(() -> { try { if (rec != null) rec.stopListening(); } catch (Exception ignored) { } call.resolve(); }); }

    @PluginMethod
    public void cancel(PluginCall call) { getActivity().runOnUiThread(() -> { destroy(); state(false); call.resolve(); }); }

    private void state(boolean on) { JSObject o = new JSObject(); o.put("listening", on); notifyListeners("state", o); }
    private String first(Bundle b) { ArrayList<String> l = b == null ? null : b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION); return l != null && !l.isEmpty() ? l.get(0) : ""; }
    private void destroy() { if (rec != null) { try { rec.cancel(); rec.destroy(); } catch (Exception ignored) { } rec = null; } }

    private String msg(int c) {
        switch (c) {
            case SpeechRecognizer.ERROR_NO_MATCH: return "No te he entendido. Inténtalo de nuevo hablando más cerca.";
            case SpeechRecognizer.ERROR_SPEECH_TIMEOUT: return "No he oído nada. Pulsa el micrófono y habla.";
            case SpeechRecognizer.ERROR_NETWORK: case SpeechRecognizer.ERROR_NETWORK_TIMEOUT: return "El reconocimiento de voz de este teléfono necesita internet.";
            case SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS: return "Falta el permiso de micrófono.";
            case SpeechRecognizer.ERROR_RECOGNIZER_BUSY: return "El reconocedor está ocupado. Espera un segundo.";
            case SpeechRecognizer.ERROR_AUDIO: return "Error de audio del micrófono.";
            default: return "Error del reconocedor de voz (código " + c + ").";
        }
    }

    @Override
    protected void handleOnDestroy() { destroy(); }
}
