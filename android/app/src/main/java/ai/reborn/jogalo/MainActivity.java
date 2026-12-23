package ai.reborn.jogalo;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.res.AssetManager;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.KeyEvent;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.HashMap;
import java.util.Map;

/**
 * Jogalo Reborn — app Android.
 *
 * O site é servido do próprio APK (assets/www) em http://www.jogalo.com, para que
 * todos os caminhos relativos do site continuem válidos. Jogos Flash fora do starter
 * pack são baixados de static.jogalo.com pelo lado Java e guardados em cache — assim
 * o Ruffle recebe o SWF da mesma origem e não esbarra em CORS.
 */
public class MainActivity extends Activity {

    private static final String APP_HOST = "http://www.jogalo.com";
    private static final String REMOTE_SWF = "https://static.jogalo.com/j/";
    private static final Map<String, String> MIME = new HashMap<>();

    static {
        MIME.put("html", "text/html");
        MIME.put("js", "text/javascript");
        MIME.put("css", "text/css");
        MIME.put("json", "application/json");
        MIME.put("wasm", "application/wasm");
        MIME.put("swf", "application/x-shockwave-flash");
        MIME.put("png", "image/png");
        MIME.put("jpg", "image/jpeg");
        MIME.put("jpeg", "image/jpeg");
        MIME.put("gif", "image/gif");
        MIME.put("svg", "image/svg+xml");
        MIME.put("ico", "image/x-icon");
        MIME.put("xml", "application/xml");
        MIME.put("txt", "text/plain");
    }

    private WebView web;
    private File cacheDir;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        requestWindowFeature(Window.FEATURE_NO_TITLE);
        getWindow().setFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN, WindowManager.LayoutParams.FLAG_FULLSCREEN);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            getWindow().getAttributes().layoutInDisplayCutoutMode =
                    WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
        }

        cacheDir = new File(getCacheDir(), "swf");
        if (!cacheDir.exists()) cacheDir.mkdirs();

        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#fdfdfd"));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);

        web.setFocusable(true);
        web.setFocusableInTouchMode(true);
        web.addJavascriptInterface(new PadBridge(), "JogaloNative");

        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                String method = request.getMethod();
                if ("GET".equals(method) || "HEAD".equals(method)) {
                    WebResourceResponse response = serve(request.getUrl().toString());
                    if (response != null) return response;
                }
                return null;
            }
        });

        web.setWebChromeClient(new WebChromeClient());
        setContentView(web);
        web.loadUrl(APP_HOST + "/index.html");
    }

    /** Entrega arquivos do APK; se for um SWF ausente, busca na origem e guarda em cache. */
    private WebResourceResponse serve(String rawUrl) {
        if (rawUrl == null || !rawUrl.startsWith(APP_HOST)) return null;
        String path = rawUrl.substring(APP_HOST.length());
        int q = path.indexOf('?');
        if (q >= 0) path = path.substring(0, q);
        if (path.startsWith("/")) path = path.substring(1);
        if (path.isEmpty()) path = "index.html";

        try {
            AssetManager assets = getAssets();
            InputStream asset = assets.open("www/" + path);
            return new WebResourceResponse(mimeOf(path), "utf-8", asset);
        } catch (IOException notInAssets) {
            // segue para o proxy/cache
        }

        if (!path.toLowerCase().endsWith(".swf")) return null;

        String name = path.substring(path.lastIndexOf('/') + 1);
        File cached = new File(cacheDir, name);
        if (cached.exists() && cached.length() > 512) {
            try {
                return new WebResourceResponse("application/x-shockwave-flash", null, new FileInputStream(cached));
            } catch (IOException ignored) {
                // tenta baixar de novo
            }
        }

        HttpURLConnection connection = null;
        try {
            connection = (HttpURLConnection) new URL(REMOTE_SWF + name).openConnection();
            connection.setConnectTimeout(15000);
            connection.setReadTimeout(60000);
            connection.setInstanceFollowRedirects(true);
            connection.setRequestProperty("User-Agent", "JogaloReborn/1.0 (android)");
            if (connection.getResponseCode() != HttpURLConnection.HTTP_OK) return null;
            byte[] data = readAll(connection.getInputStream());
            if (data.length < 512) return null;
            FileOutputStream out = new FileOutputStream(cached);
            out.write(data);
            out.close();
            return new WebResourceResponse("application/x-shockwave-flash", null, new ByteArrayInputStream(data));
        } catch (IOException error) {
            return null;
        } finally {
            if (connection != null) connection.disconnect();
        }
    }

    private static byte[] readAll(InputStream input) throws IOException {
        java.io.ByteArrayOutputStream buffer = new java.io.ByteArrayOutputStream();
        byte[] chunk = new byte[8192];
        int read;
        while ((read = input.read(chunk)) != -1) buffer.write(chunk, 0, read);
        input.close();
        return buffer.toByteArray();
    }

    private static String mimeOf(String path) {
        int dot = path.lastIndexOf('.');
        if (dot >= 0) {
            String mime = MIME.get(path.substring(dot + 1).toLowerCase());
            if (mime != null) return mime;
        }
        return "application/octet-stream";
    }

    /**
     * Ponte dos controles virtuais: o pad HTML chama JogaloNative.key("SPACE", true).
     * A tecla entra no motor do WebView (dispatchKeyEvent), então alcança também os
     * jogos HTML5 que rodam em iframe de outra origem — o mesmo caminho de um teclado físico.
     */
    private final class PadBridge {
        @JavascriptInterface
        public boolean key(String name, boolean down) {
            final int code = KeyEvent.keyCodeFromString("KEYCODE_" + name);
            if (code == KeyEvent.KEYCODE_UNKNOWN) return false;
            web.post(new Runnable() {
                @Override
                public void run() {
                    long now = SystemClock.uptimeMillis();
                    KeyEvent event = new KeyEvent(now, now, down ? KeyEvent.ACTION_DOWN : KeyEvent.ACTION_UP, code, 0);
                    web.requestFocus();
                    web.dispatchKeyEvent(event);
                }
            });
            return true;
        }
    }

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        if (keyCode == KeyEvent.KEYCODE_BACK && web != null && web.canGoBack()) {
            web.goBack();
            return true;
        }
        return super.onKeyDown(keyCode, event);
    }
}
