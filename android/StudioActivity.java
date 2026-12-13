package com.soundstickerstudio.app;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.system.ErrnoException;
import android.system.Os;
import android.system.OsConstants;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.TextView;
import java.io.BufferedReader;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStreamReader;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import org.json.JSONObject;

public final class StudioActivity extends Activity {
    private static final int PICK_MEDIA = 1;
    private WebView studio;
    private TextView message;
    private ValueCallback<Uri[]> upload;
    private volatile Process server;
    private volatile boolean closed;
    private final ExecutorService importWorker = Executors.newSingleThreadExecutor();
    private SharedMedia pendingShare;
    private boolean importing;
    private String shareOrigin;
    private String shareToken;

    @Override public void onCreate(Bundle saved) {
        super.onCreate(saved);
        message = new TextView(this);
        message.setGravity(android.view.Gravity.CENTER);
        message.setText("Opening Sound Sticker Studio…");
        setContentView(message);
        acceptShare(getIntent());
        new Thread(this::startStudio, "studio-runtime").start();
    }

    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        acceptShare(intent);
    }

    private void acceptShare(Intent intent) {
        SharedMedia share = SharedMedia.receive(intent);
        if (share == null) return;
        // Keep URI grants on the Activity task, but do not replay the intent on recreation.
        setIntent(new Intent(this, StudioActivity.class));
        pendingShare = share;
        deliverShare();
    }

    private void deliverShare() {
        if (closed || shareOrigin == null || importing || pendingShare == null) return;
        SharedMedia share = pendingShare;
        pendingShare = null;
        if (share.files.isEmpty()) {
            shareEvent("text", JSONObject.quote(share.text));
            return;
        }
        importing = true;
        AlertDialog.Builder prompt = new AlertDialog.Builder(this).setTitle("Import shared media")
            .setNegativeButton("Cancel", (dialog, which) -> finishShare())
            .setOnCancelListener(dialog -> finishShare());
        if (share.files.size() == 1) {
            prompt.setMessage("Import this file into the editor? A shared image or video replaces the current source.")
                .setPositiveButton("Import", (dialog, which) -> importFile(share.files.get(0)));
        } else {
            String[] choices = new String[share.files.size()];
            for (int i = 0; i < choices.length; i++) choices[i] = "File " + (i + 1);
            prompt.setTitle("Choose one shared file to import")
                .setItems(choices, (dialog, which) -> importFile(share.files.get(which)));
        }
        prompt.show();
    }

    private void importFile(Uri uri) {
        shareEvent("progress", "null");
        importWorker.execute(() -> {
            try {
                JSONObject result = SharedMedia.upload(getContentResolver(), uri, getCacheDir(), shareOrigin, shareToken);
                runOnUiThread(() -> { shareEvent("file", result.toString()); finishShare(); });
            } catch (Exception error) {
                String details = error instanceof SecurityException ? "The file permission expired. Share the file again."
                    : error instanceof IOException && error.getMessage() != null && !error.getMessage().contains("/")
                        ? error.getMessage() : "Could not import the shared file. Try choosing the file in Studio.";
                runOnUiThread(() -> { shareEvent("error", JSONObject.quote(details)); finishShare(); });
            }
        });
    }

    private void finishShare() {
        importing = false;
        deliverShare();
    }

    private void shareEvent(String type, String json) {
        if (studio == null || closed) return;
        // Only plain JSON goes to the trusted loopback editor. No JavaScript interface is exported.
        studio.evaluateJavascript("window.dispatchEvent(new CustomEvent('studio-share',{detail:{type:" +
            JSONObject.quote(type) + ",value:JSON.parse(" + JSONObject.quote(json) + ")}}))", null);
    }

    private void startStudio() {
        try {
            File root = new File(getCacheDir(), "studio");
            unpackStudio(root);
            File nativeDir = new File(getApplicationInfo().nativeLibraryDir);
            File bin = new File(root, "bin");
            File lib = new File(root, "lib");
            bin.mkdirs();
            lib.mkdirs();
            link(new File(nativeDir, "libstudio_ffmpeg.so"), new File(bin, "ffmpeg"));
            link(new File(nativeDir, "libstudio_ffprobe.so"), new File(bin, "ffprobe"));
            try (BufferedReader aliases = new BufferedReader(new InputStreamReader(
                    getAssets().open("runtime-links.txt"), StandardCharsets.UTF_8))) {
                for (String line; (line = aliases.readLine()) != null;) {
                    String[] names = line.split(" ", 2);
                    File target = new File(nativeDir, names[1]);
                    if (target.isFile()) link(target, new File(lib, names[0]));
                }
            }
            int port;
            try (ServerSocket probe = new ServerSocket(0, 1, InetAddress.getByName("127.0.0.1"))) {
                port = probe.getLocalPort();
            }
            String origin = "http://127.0.0.1:" + port;
            File node = new File(nativeDir, "libstudio_node.so");
            ProcessBuilder command = new ProcessBuilder(node.getPath(), new File(root, "server.mjs").getCanonicalPath(), "--android", "--app");
            command.directory(root).redirectErrorStream(true);
            Map<String, String> env = command.environment();
            env.put("HOME", getFilesDir().getPath());
            env.put("TMPDIR", getCacheDir().getPath());
            env.put("XDG_STATE_HOME", getFilesDir().getPath());
            env.put("LD_LIBRARY_PATH", lib.getPath());
            env.put("SSL_CERT_FILE", new File(root, "ca-bundle.crt").getPath());
            env.put("NODE_EXTRA_CA_CERTS", new File(root, "ca-bundle.crt").getPath());
            env.put("STUDIO_FFMPEG_DIR", bin.getPath());
            env.put("STUDIO_TEST_PORT", Integer.toString(port));
            server = command.start();
            if (closed) server.destroy();
            try (BufferedReader stdout = new BufferedReader(new InputStreamReader(server.getInputStream(), StandardCharsets.UTF_8))) {
                String prefix = "Sound Sticker Studio is running at " + origin + "#";
                boolean opened = false;
                String error = "";
                for (String line; (line = stdout.readLine()) != null;) {
                    if (!opened && line.startsWith(prefix) && line.substring(prefix.length()).matches("[0-9a-f]{64}")) {
                        String url = line.substring(prefix.indexOf("http://"));
                        runOnUiThread(() -> openStudio(origin, url));
                        opened = true;
                    } else if (!opened && !line.contains("http")) {
                        error = line.substring(0, Math.min(line.length(), 300));
                    }
                }
                int status = server.waitFor();
                showError(opened ? "Studio stopped. Reopen the app to restart it."
                    : "Studio could not start (" + status + "). " + error);
            }
        } catch (Exception failure) {
            showError("Studio could not start. " + failure.getClass().getSimpleName() + ": " + failure.getMessage());
        }
    }

    private void unpackStudio(File root) throws IOException {
        root.mkdirs();
        String prefix = root.getCanonicalPath() + File.separator;
        try (ZipInputStream bundle = new ZipInputStream(getAssets().open("studio.zip"))) {
            for (ZipEntry entry; (entry = bundle.getNextEntry()) != null;) {
                File path = new File(root, entry.getName());
                if (!path.getCanonicalPath().startsWith(prefix)) throw new IOException("Invalid Studio asset path");
                if (entry.isDirectory()) path.mkdirs();
                else {
                    path.getParentFile().mkdirs();
                    try (FileOutputStream output = new FileOutputStream(path)) {
                        byte[] buffer = new byte[16384];
                        for (int count; (count = bundle.read(buffer)) != -1;) output.write(buffer, 0, count);
                    }
                }
            }
        }
    }

    private static void link(File target, File link) throws Exception {
        try {
            if (Os.readlink(link.getPath()).equals(target.getPath())) return;
            Files.delete(link.toPath());
        } catch (ErrnoException error) {
            if (error.errno != OsConstants.ENOENT) throw error;
        }
        Os.symlink(target.getPath(), link.getPath());
    }

    private void showError(String error) {
        runOnUiThread(() -> {
            if (closed) return;
            message.setText(error);
            setContentView(message);
            if (studio != null) {
                studio.destroy();
                studio = null;
            }
        });
    }

    private void openStudio(String origin, String url) {
        if (closed) return;
        studio = new WebView(this);
        studio.getSettings().setJavaScriptEnabled(true);
        studio.getSettings().setDomStorageEnabled(true);
        studio.getSettings().setAllowFileAccess(false);
        studio.setWebViewClient(new WebViewClient() {
            @Override public void onPageFinished(WebView view, String loaded) {
                if (shareOrigin == null && loaded.startsWith(origin + "/")) {
                    shareOrigin = origin;
                    shareToken = url.substring(url.indexOf('#') + 1);
                    deliverShare();
                }
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !request.getUrl().toString().startsWith(origin + "/");
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                if (request.getUrl().toString().startsWith(origin + "/")) return null;
                return new WebResourceResponse("text/plain", "utf-8", 403, "Forbidden",
                    java.util.Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
            }
        });
        studio.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView web, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (upload != null) upload.onReceiveValue(null);
                upload = callback;
                try {
                    startActivityForResult(params.createIntent(), PICK_MEDIA);
                    return true;
                } catch (ActivityNotFoundException failure) {
                    upload = null;
                    return false;
                }
            }
        });
        setContentView(studio);
        studio.loadUrl(url);
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request == PICK_MEDIA && upload != null) {
            upload.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
            upload = null;
        }
    }

    @Override protected void onDestroy() {
        closed = true;
        importWorker.shutdownNow();
        if (server != null) server.destroy();
        if (studio != null) studio.destroy();
        super.onDestroy();
    }
}
