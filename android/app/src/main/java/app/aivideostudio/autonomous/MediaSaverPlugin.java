package app.aivideostudio.autonomous;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileInputStream;
import java.io.InputStream;
import java.io.OutputStream;

/** Guarda un vídeo (ya escrito en la caché de la app) en la galería de Android mediante MediaStore (Android 10+ sin permisos). */
@CapacitorPlugin(name = "MediaSaver")
public class MediaSaverPlugin extends Plugin {

    @PluginMethod
    public void saveVideo(final PluginCall call) {
        final String path = call.getString("path");
        final String name = call.getString("name", "video.mp4");
        final String mime = call.getString("mime", "video/mp4");
        final String folder = call.getString("folder", "AI Video Studio");
        if (path == null) { call.reject("Falta la ruta del archivo", "bad_args"); return; }
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            // Android 7-9 exigiría el permiso WRITE_EXTERNAL_STORAGE en tiempo de ejecución: se delega en el menú de compartir.
            call.reject("Android " + Build.VERSION.RELEASE + " requiere permiso de almacenamiento", "legacy");
            return;
        }
        new Thread(() -> {
            Uri item = null;
            ContentResolver cr = getContext().getContentResolver();
            try {
                String p = path.startsWith("file://") ? Uri.parse(path).getPath() : path;
                File src = new File(p);
                if (!src.exists()) { call.reject("El archivo temporal no existe", "missing"); return; }
                String rel = Environment.DIRECTORY_MOVIES + "/" + folder;
                ContentValues v = new ContentValues();
                v.put(MediaStore.Video.Media.DISPLAY_NAME, name);
                v.put(MediaStore.Video.Media.MIME_TYPE, mime);
                v.put(MediaStore.Video.Media.RELATIVE_PATH, rel);
                v.put(MediaStore.Video.Media.IS_PENDING, 1);
                item = cr.insert(MediaStore.Video.Media.EXTERNAL_CONTENT_URI, v);
                if (item == null) { call.reject("MediaStore no creó el archivo", "denied"); return; }
                try (InputStream in = new FileInputStream(src); OutputStream out = cr.openOutputStream(item)) {
                    if (out == null) throw new java.io.IOException("No se pudo abrir la salida");
                    byte[] buf = new byte[256 * 1024]; int n;
                    while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                }
                ContentValues done = new ContentValues();
                done.put(MediaStore.Video.Media.IS_PENDING, 0);
                cr.update(item, done, null, null);
                JSObject r = new JSObject();
                r.put("uri", item.toString());
                r.put("relativePath", rel + "/" + name);
                call.resolve(r);
            } catch (Exception e) {
                if (item != null) { try { cr.delete(item, null, null); } catch (Exception ignored) { } }
                call.reject(e.getClass().getSimpleName() + ": " + e.getMessage(), "denied");
            }
        }).start();
    }
}
