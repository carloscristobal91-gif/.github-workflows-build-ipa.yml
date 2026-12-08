package app.aivideostudio.autonomous;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import androidx.core.content.FileProvider;
import android.media.MediaMetadataRetriever;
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

/** Exportación de vídeo: guarda en la galería (MediaStore.Video, Movies/AI Video Studio) y comparte con ACTION_SEND. Solo se invoca por toque del usuario. */
@CapacitorPlugin(name = "VideoExport")
public class VideoExportPlugin extends Plugin {

    @PluginMethod
    public void saveVideo(final PluginCall call) {
        final String path = call.getString("path");
        final String name = call.getString("name", "video.mp4");
        final String mime = call.getString("mime", "video/mp4");
        final String folder = call.getString("folder", "AI Video Studio");
        final Long expected = call.getData().has("expectedBytes") ? call.getData().optLong("expectedBytes", -1) : -1L;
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
                long copied = 0;
                try (InputStream in = new FileInputStream(src); OutputStream out = cr.openOutputStream(item)) {
                    if (out == null) throw new java.io.IOException("No se pudo abrir la salida");
                    byte[] buf = new byte[256 * 1024]; int n;
                    while ((n = in.read(buf)) > 0) { out.write(buf, 0, n); copied += n; }
                    out.flush();
                }
                if (copied != src.length() || (expected > 0 && copied != expected)) throw new java.io.IOException("Copia incompleta: " + copied + " de " + (expected > 0 ? expected : src.length()) + " bytes");
                ContentValues done = new ContentValues();
                done.put(MediaStore.Video.Media.IS_PENDING, 0);
                cr.update(item, done, null, null);
                JSObject r = new JSObject();
                r.put("uri", item.toString());
                r.put("relativePath", rel + "/" + name);
                long size = copied; try (android.content.res.AssetFileDescriptor fd = cr.openAssetFileDescriptor(item, "r")) { if (fd != null && fd.getLength() > 0) size = fd.getLength(); } catch (Exception ignored) { }
                long dur = 0; try { MediaMetadataRetriever mr = new MediaMetadataRetriever(); mr.setDataSource(getContext(), item); String d = mr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION); if (d != null) dur = Long.parseLong(d); mr.release(); } catch (Exception ignored) { }
                r.put("size", size); r.put("durationMs", dur);
                call.resolve(r);
            } catch (Exception e) {
                if (item != null) { try { cr.delete(item, null, null); } catch (Exception ignored) { } }
                call.reject(e.getClass().getSimpleName() + ": " + e.getMessage(), "denied");
            }
        }).start();
    }

    /** Abre el selector nativo de Android (ACTION_SEND, video/*) con el archivo de la caché de la app (WhatsApp, Instagram, Drive…). */
    @PluginMethod
    public void shareVideo(final PluginCall call) {
        final String path = call.getString("path");
        final String name = call.getString("name", "video.mp4");
        final String mime = call.getString("mime", "video/mp4");
        if (path == null) { call.reject("Falta la ruta del archivo", "bad_args"); return; }
        try {
            String p = path.startsWith("file://") ? Uri.parse(path).getPath() : path;
            File src = new File(p);
            if (!src.exists()) { call.reject("El archivo temporal no existe", "missing"); return; }
            // limpia exportaciones anteriores de la caché (el actual debe seguir existiendo mientras el destino lo lee)
            File[] old = src.getParentFile() != null ? src.getParentFile().listFiles() : null;
            if (old != null) for (File f : old) if (f.getName().startsWith("AI_Video_Studio_") && !f.equals(src)) f.delete();
            Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", src);
            Intent send = new Intent(Intent.ACTION_SEND);
            send.setType(mime.startsWith("video/") ? "video/*" : mime);
            send.putExtra(Intent.EXTRA_STREAM, uri);
            send.putExtra(Intent.EXTRA_SUBJECT, name);
            send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            Intent chooser = Intent.createChooser(send, "Compartir vídeo");
            chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(chooser);
            JSObject r = new JSObject(); r.put("shared", true); call.resolve(r);
        } catch (Exception e) {
            call.reject(e.getClass().getSimpleName() + ": " + e.getMessage(), "share");
        }
    }
}
