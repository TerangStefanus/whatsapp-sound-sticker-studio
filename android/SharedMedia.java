package com.soundstickerstudio.app;

import android.content.ClipData;
import android.content.ContentResolver;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.BadParcelableException;
import android.provider.OpenableColumns;
import android.webkit.MimeTypeMap;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.Proxy;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import org.json.JSONObject;

final class SharedMedia {
    static final int MAX_ITEMS = 10;
    private static final int MAX_TEXT = 4096;
    private static final String VISUAL = " mp4 mov webm gif png jpg jpeg webp bmp ";
    private static final String AUDIO = " mp3 wav m4a aac ogg opus flac ";
    final List<Uri> files;
    final String text;

    private SharedMedia(List<Uri> files, String text) {
        this.files = files;
        this.text = text;
    }

    @SuppressWarnings("deprecation")
    static SharedMedia receive(Intent intent) {
        if (intent == null) return null;
        String action = intent.getAction();
        if (!Intent.ACTION_SEND.equals(action) && !Intent.ACTION_SEND_MULTIPLE.equals(action)) return null;
        LinkedHashSet<Uri> items = new LinkedHashSet<>();
        String text = "";
        try {
            if (Intent.ACTION_SEND_MULTIPLE.equals(action)) {
                ArrayList<?> streams = intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
                if (streams != null) for (Object stream : streams) add(items, stream);
            } else add(items, intent.getParcelableExtra(Intent.EXTRA_STREAM));
            ClipData clip = intent.getClipData();
            if (clip != null) for (int i = 0; i < Math.min(clip.getItemCount(), MAX_ITEMS); i++) {
                add(items, clip.getItemAt(i).getUri());
                if (text.isEmpty()) text = bounded(clip.getItemAt(i).getText());
            }
            String supplied = bounded(intent.getCharSequenceExtra(Intent.EXTRA_TEXT));
            if (!supplied.isEmpty()) text = supplied;
        } catch (BadParcelableException | ClassCastException ignored) {
            // Ignore malformed data from an external sender.
        }
        return new SharedMedia(new ArrayList<>(items), text);
    }

    private static String bounded(CharSequence text) {
        return text == null ? "" : text.subSequence(0, Math.min(text.length(), MAX_TEXT)).toString();
    }

    private static void add(LinkedHashSet<Uri> items, Object value) {
        if (items.size() < MAX_ITEMS && value instanceof Uri && "content".equals(((Uri) value).getScheme())) items.add((Uri) value);
    }

    private static String extension(String name) {
        return name.substring(name.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT);
    }

    private static boolean supports(String set, String ext) {
        return ext.matches("[a-z0-9]{2,5}") && set.contains(" " + ext + " ");
    }

    static JSONObject upload(ContentResolver resolver, Uri uri, File cache, String origin, String token) throws Exception {
        String name = "Shared media";
        try (Cursor data = resolver.query(uri, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (data != null && data.moveToFirst() && !data.isNull(0)) name = bounded(data.getString(0));
        }
        String ext = extension(name);
        if (!supports(VISUAL, ext) && !supports(AUDIO, ext)) {
            String mime = resolver.getType(uri);
            String detected = mime == null ? null : MimeTypeMap.getSingleton().getExtensionFromMimeType(mime);
            ext = detected == null ? "" : detected;
        }
        boolean audio = supports(AUDIO, ext);
        if (!audio && !supports(VISUAL, ext)) throw new IOException("Choose a supported video, image, or audio file.");
        long limit = audio ? 25_000_000 : 100_000_000;
        File staged = File.createTempFile("incoming-share-", ".tmp", cache);
        HttpURLConnection connection = null;
        try {
            try (InputStream input = resolver.openInputStream(uri); OutputStream out = new FileOutputStream(staged)) {
                if (input == null) throw new IOException("The shared file is unavailable.");
                copy(input, out, limit);
            }
            if (staged.length() == 0) throw new IOException("The shared file is empty.");
            connection = (HttpURLConnection) new URL(origin + (audio ? "/api/audio" : "/api/source")).openConnection(Proxy.NO_PROXY);
            connection.setRequestMethod("POST");
            connection.setInstanceFollowRedirects(false);
            connection.setConnectTimeout(5_000);
            connection.setReadTimeout(120_000);
            connection.setDoOutput(true);
            connection.setRequestProperty("Origin", origin);
            connection.setRequestProperty("X-Studio-Token", token);
            connection.setRequestProperty("X-Studio-Extension", ext);
            connection.setRequestProperty("Content-Type", "application/octet-stream");
            connection.setFixedLengthStreamingMode(staged.length());
            try (InputStream input = new FileInputStream(staged); OutputStream out = connection.getOutputStream()) {
                copy(input, out, limit);
            }
            int status = connection.getResponseCode();
            try (InputStream in = status == 200 ? connection.getInputStream() : connection.getErrorStream()) {
                if (in == null) throw new IOException("Studio could not import this file.");
                ByteArrayOutputStream bytes = new ByteArrayOutputStream();
                copy(in, bytes, 32_768);
                JSONObject response = new JSONObject(new String(bytes.toByteArray(), StandardCharsets.UTF_8));
                if (status != 200) throw new IOException(response.optString("error", "Studio could not import this file."));
                return response.put("name", name).put("audio", audio);
            }
        } finally {
            if (connection != null) connection.disconnect();
            staged.delete();
        }
    }

    private static void copy(InputStream input, OutputStream out, long limit) throws IOException {
        byte[] buffer = new byte[32_768];
        long total = 0;
        for (int size; (size = input.read(buffer)) != -1;) {
            if (Thread.currentThread().isInterrupted()) throw new IOException("Import cancelled.");
            total += size;
            if (total > limit) throw new IOException("The shared file exceeds the import size limit.");
            out.write(buffer, 0, size);
        }
    }
}
