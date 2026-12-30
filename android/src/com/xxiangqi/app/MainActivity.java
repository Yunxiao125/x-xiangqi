package com.xxiangqi.app;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.ViewGroup;
import android.webkit.ConsoleMessage;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import java.io.*;

/**
 * MainActivity for x象棋 Android app.
 * Embeds LocalServer on 127.0.0.1 and displays the full web UI in a hardware-accelerated WebView,
 * with native ARM64 Pikafish 2026-09-06 NNUE engine.
 */
public class MainActivity extends Activity {
    private WebView webView;
    private LocalServer server;
    private int serverPort;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        File engineDir = new File(getFilesDir(), "engine");
        if (!engineDir.exists()) engineDir.mkdirs();
        File pikafishBin = new File(getApplicationInfo().nativeLibraryDir, "libpikafish.so");

        // Extract pikafish.nnue in background on first launch so UI opens immediately
        extractNnueAsync(engineDir);

        server = new LocalServer(getAssets(), engineDir, pikafishBin);
        try {
            serverPort = server.start();
        } catch (IOException e) {
            Toast.makeText(this, "x象棋 本地服务启动失败: " + e.getMessage(), Toast.LENGTH_LONG).show();
            finish();
            return;
        }

        if (android.os.Build.VERSION.SDK_INT >= 21) {
            getWindow().setStatusBarColor(Color.parseColor("#12161a"));
            getWindow().setNavigationBarColor(Color.parseColor("#12161a"));
        }

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("#12161a"));
        root.setOnApplyWindowInsetsListener((v, insets) -> {
            int left = 0, top = 0, right = 0, bottom = 0;
            if (android.os.Build.VERSION.SDK_INT >= 30) {
                android.graphics.Insets sys = insets.getInsets(
                    android.view.WindowInsets.Type.systemBars() | android.view.WindowInsets.Type.displayCutout()
                );
                left = sys.left;
                top = sys.top;
                right = sys.right;
                bottom = sys.bottom;
            } else {
                left = insets.getSystemWindowInsetLeft();
                top = insets.getSystemWindowInsetTop();
                right = insets.getSystemWindowInsetRight();
                bottom = insets.getSystemWindowInsetBottom();
            }
            v.setPadding(left, top, right, bottom);
            return insets;
        });

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#12161a"));
        webView.setLayoutParams(new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.MATCH_PARENT
        ));

        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(true);
        s.setAllowContentAccess(true);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(true);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onConsoleMessage(ConsoleMessage cm) {
                return true;
            }
        });

        final String localOrigin = "http://127.0.0.1:" + serverPort;
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String url = uri.toString();
                if (url.startsWith(localOrigin) || url.startsWith("data:") || url.startsWith("blob:")) {
                    return false;
                }
                if (url.startsWith("http://") || url.startsWith("https://")) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, uri));
                    } catch (Throwable ignored) {}
                    return true;
                }
                return false;
            }
        });

        root.addView(webView);
        setContentView(root);
        webView.loadUrl(localOrigin + "/");
    }

    private void extractNnueAsync(File engineDir) {
        final File target = new File(engineDir, "pikafish.nnue");
        final File tmp = new File(engineDir, "pikafish.nnue.tmp");
        Thread t = new Thread(() -> {
            try {
                // Skip if already extracted with exact asset size
                long expected = 0;
                try (InputStream probe = getAssets().open("engine/pikafish.nnue")) {
                    expected = probe.available();
                } catch (Throwable ignored) {}
                if (target.exists() && target.length() > 10_000_000L && (expected <= 0 || target.length() >= expected)) {
                    return;
                }
                try (InputStream in = getAssets().open("engine/pikafish.nnue");
                     FileOutputStream out = new FileOutputStream(tmp)) {
                    byte[] buf = new byte[65536];
                    int n;
                    while ((n = in.read(buf)) != -1) {
                        out.write(buf, 0, n);
                    }
                    out.flush();
                }
                if (target.exists()) target.delete();
                tmp.renameTo(target);
            } catch (Throwable ignored) {
                try { tmp.delete(); } catch (Throwable ignored2) {}
            }
        }, "xxq-nnue-extract");
        t.setDaemon(true);
        t.start();
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onDestroy() {
        if (server != null) {
            server.stopAll();
            server = null;
        }
        if (webView != null) {
            try { webView.destroy(); } catch (Throwable ignored) {}
            webView = null;
        }
        super.onDestroy();
    }
}
