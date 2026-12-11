package com.igagent.studio;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Plugins nativos del Estudio de Vídeo: exportación a galería (MediaStore), voz nativa (TTS) y reconocimiento de voz.
        registerPlugin(VideoExportPlugin.class);
        registerPlugin(NativeTtsPlugin.class);
        registerPlugin(NativeSpeechPlugin.class);
        registerPlugin(PrivacyPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
