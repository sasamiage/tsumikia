package jp.tsumikia.app;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.graphics.Rect;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.ViewTreeObserver;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.webkit.ConsoleMessage;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.TextView;
import android.widget.Toast;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Map;

/** ツミキア本体の入れ物。assets/www/index.html を全画面で動かす。通信はしない */
public class MainActivity extends Activity implements GameView.Listener {
    private static final String TAG = "tsumikia";
    // 端末の中のファイルを https の場所として見せる(保存とワーカーが使えるように)。実際には通信しない
    private static final String HOST = "appassets.androidplatform.net", HOME = "https://" + HOST + "/";
    private static final int BG = 0xff0c1222, PICK = 1;

    private final Handler h = new Handler(Looper.getMainLooper());
    private FrameLayout root;
    private ValueCallback<Uri[]> pick;
    private boolean paused, plain;
    private int imeA, imeB, ime;
    private String safe = "0,0,0,0", way = "";
    volatile GameView web;
    boolean ready;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        Window w = getWindow();
        w.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON | WindowManager.LayoutParams.FLAG_FULLSCREEN | WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED);
        if (Build.VERSION.SDK_INT >= 28) try { // カメラの穴のところまで使う
            WindowManager.LayoutParams p = w.getAttributes();
            WindowManager.LayoutParams.class.getField("layoutInDisplayCutoutMode").setInt(p, 1);
            w.setAttributes(p);
        } catch (Exception e) { /* 使えなくても遊べる */ }
        setVolumeControlStream(AudioManager.STREAM_MUSIC);
        orient(getPreferences(MODE_PRIVATE).getString("orient", "land"));
        root = new FrameLayout(this);
        root.setBackgroundColor(BG);
        setContentView(root);
        root.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
            @Override public WindowInsets onApplyWindowInsets(View v, WindowInsets i) { insets(i); return i; }
        });
        root.getViewTreeObserver().addOnGlobalLayoutListener(new ViewTreeObserver.OnGlobalLayoutListener() {
            @Override public void onGlobalLayout() {
                Rect r = new Rect();
                int[] at = new int[2];
                root.getWindowVisibleDisplayFrame(r);
                root.getLocationOnScreen(at);
                imeA = Math.max(0, at[1] + root.getHeight() - r.bottom);
                tellIme();
            }
        });
        w.getDecorView().setOnSystemUiVisibilityChangeListener(new View.OnSystemUiVisibilityChangeListener() {
            @Override public void onSystemUiVisibilityChange(int v) { if ((v & View.SYSTEM_UI_FLAG_FULLSCREEN) == 0) h.postDelayed(new Runnable() { @Override public void run() { immerse(); } }, 1200); }
        });
        immerse();
        start();
    }

    /** ゲームの画面を作る(画面が落ちたときは作り直す) */
    private void start() {
        ready = plain = false;
        final GameView v;
        try { v = new GameView(this, this); } catch (Throwable e) {
            Log.e(TAG, "WebViewが使えない", e);
            TextView t = new TextView(this);
            t.setText("この端末では画面を出せませんでした。\n「Android System WebView」を有効にするか、ストアで新しくしてからもう一度ひらいてください。");
            t.setTextColor(0xfff4ead0);
            t.setTextSize(16);
            t.setGravity(Gravity.CENTER);
            root.addView(t);
            return;
        }
        WebSettings s = v.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setSupportZoom(false);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(true);
        s.setTextZoom(100); // 端末の文字の大きさで画面がくずれないように
        v.setBackgroundColor(BG);
        v.setOverScrollMode(View.OVER_SCROLL_NEVER);
        v.setVerticalScrollBarEnabled(false);
        v.setHorizontalScrollBarEnabled(false);
        v.setHapticFeedbackEnabled(false);
        v.setFocusableInTouchMode(true);
        v.setOnLongClickListener(new View.OnLongClickListener() { // 長押しで文字の選択などを出さない(入力欄だけは残す)
            @Override public boolean onLongClick(View q) { return v.getHitTestResult().getType() != WebView.HitTestResult.EDIT_TEXT_TYPE; }
        });
        v.setWebViewClient(new Client());
        v.setWebChromeClient(new Chrome());
        v.addJavascriptInterface(new Bridge(this), "Tsumikia");
        web = v;
        root.addView(v, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        v.loadUrl(HOME + "index.html");
        v.requestFocus();
        h.removeCallbacks(watch);
        h.postDelayed(watch, 15000);
    }

    /** ゲームが動きだした */
    void onReady() { ready = true; h.removeCallbacks(watch); js("window.__nsafe&&__nsafe(" + safe + ")"); ime = 0; tellIme(); }

    private final Runnable watch = new Runnable() { @Override public void run() { if (!ready) direct(); } };

    /** ふつうの読みこみがだめなとき: 中身を直接わたす(保存の場所は同じ) */
    private void direct() {
        if (plain || web == null) return;
        plain = true;
        Log.w(TAG, "中身を直接わたして開き直す");
        try {
            InputStream in = getAssets().open("www/index.html");
            ByteArrayOutputStream o = new ByteArrayOutputStream();
            byte[] q = new byte[65536];
            for (int n; (n = in.read(q)) > 0; ) o.write(q, 0, n);
            in.close();
            web.loadDataWithBaseURL(HOME + "index.html", o.toString("UTF-8"), "text/html", "utf-8", null);
        } catch (IOException e) { Log.e(TAG, "中身が読めない", e); }
    }

    private WebResourceResponse serve(Uri u) {
        String sc = u.getScheme();
        if (sc == null || !sc.startsWith("http")) return null; // data: や blob: はそのまま
        Map<String, String> head = new HashMap<String, String>();
        head.put("Cache-Control", "no-store");
        if (HOST.equals(u.getHost())) {
            String p = u.getPath();
            if (p == null || p.length() < 2) p = "/index.html";
            String m = p.endsWith(".html") ? "text/html" : p.endsWith(".js") ? "text/javascript" : p.endsWith(".png") ? "image/png" : "application/octet-stream";
            try { return new WebResourceResponse(m, "utf-8", 200, "OK", head, getAssets().open("www" + p)); } catch (IOException e) { /* 無い */ }
        }
        return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", head, new ByteArrayInputStream(new byte[0]));
    }

    private class Client extends WebViewClient {
        @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) { return serve(r.getUrl()); }
        @Override public boolean shouldOverrideUrlLoading(WebView v, String url) { return !url.startsWith(HOME); }
        @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
            if (r.isForMainFrame()) { Log.w(TAG, "読みこみ失敗 " + e.getErrorCode() + " " + e.getDescription()); h.post(new Runnable() { @Override public void run() { direct(); } }); }
        }
        // WebViewClient.onRenderProcessGone (API 26): 画面の係が落ちても、アプリごと落とさない
        public boolean onRenderProcessGone(final WebView v, RenderProcessGoneDetail d) {
            Log.e(TAG, "画面の係が止まった");
            if (v != web) return true;
            web = null;
            root.removeView(v);
            v.destroy();
            Toast.makeText(MainActivity.this, "画面を作り直しました。最後の保存から続けられます", Toast.LENGTH_LONG).show();
            start();
            return true;
        }
    }

    private class Chrome extends WebChromeClient {
        @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
            if (pick != null) pick.onReceiveValue(null);
            pick = cb;
            Intent i = new Intent(Intent.ACTION_GET_CONTENT);
            i.addCategory(Intent.CATEGORY_OPENABLE);
            i.setType("*/*");
            try { startActivityForResult(Intent.createChooser(i, "世界のファイルをえらぶ"), PICK); } catch (Exception e) { pick = null; cb.onReceiveValue(null); }
            return true;
        }
        @Override public boolean onConsoleMessage(ConsoleMessage m) {
            ConsoleMessage.MessageLevel l = m.messageLevel();
            Log.println(l == ConsoleMessage.MessageLevel.ERROR ? Log.ERROR : l == ConsoleMessage.MessageLevel.WARNING ? Log.WARN : Log.INFO, TAG, m.message() + " @" + m.lineNumber());
            return true;
        }
    }

    @Override
    protected void onActivityResult(int req, int res, Intent d) {
        if (req != PICK) { super.onActivityResult(req, res, d); return; }
        if (pick == null) return;
        Uri u = res == RESULT_OK && d != null ? d.getData() : null;
        pick.onReceiveValue(u == null ? null : new Uri[]{u});
        pick = null;
    }

    private void js(String s) { if (web != null) web.evaluateJavascript(s, null); }

    @Override public void onCapture(boolean on) { js("window.__ncap&&__ncap(" + (on ? 1 : 0) + ")"); }

    void orient(String m) {
        if (m == null || m.equals(way)) return;
        way = m;
        setRequestedOrientation("auto".equals(m) ? ActivityInfo.SCREEN_ORIENTATION_FULL_USER : ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE);
        getPreferences(MODE_PRIVATE).edit().putString("orient", m).apply();
    }

    /** 上下のバーをかくして全画面にする */
    private void immerse() {
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
            | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
    }

    /** カメラの穴と、画面のキーボードの高さをゲームに伝える */
    private void insets(WindowInsets i) {
        imeB = i.getSystemWindowInsetBottom();
        if (Build.VERSION.SDK_INT >= 28) try {
            Object c = WindowInsets.class.getMethod("getDisplayCutout").invoke(i);
            String[] n = {"getSafeInsetLeft", "getSafeInsetTop", "getSafeInsetRight", "getSafeInsetBottom"};
            StringBuilder q = new StringBuilder();
            float k = getResources().getDisplayMetrics().density;
            for (int j = 0; j < 4; j++) q.append(j > 0 ? "," : "").append(c == null ? 0 : Math.round((Integer) c.getClass().getMethod(n[j]).invoke(c) / k));
            if (!q.toString().equals(safe)) { safe = q.toString(); js("window.__nsafe&&__nsafe(" + safe + ")"); }
        } catch (Exception e) { /* 分からなければ 0 */ }
        tellIme();
    }

    private void tellIme() {
        int v = Math.max(imeA, imeB);
        if (v < root.getHeight() * 0.18f) v = 0;
        if (v == ime) return;
        ime = v;
        js("window.__nime&&__nime(" + v / getResources().getDisplayMetrics().density + ")");
    }

    @Override
    public void onBackPressed() {
        if (web == null) { finish(); return; }
        web.evaluateJavascript("(function(){return window.__nback&&window.app?(__nback(),1):0})()", new ValueCallback<String>() {
            @Override public void onReceiveValue(String r) { if (!"1".equals(r)) finish(); }
        });
    }

    @Override
    public void onWindowFocusChanged(boolean has) {
        super.onWindowFocusChanged(has);
        if (has) { immerse(); if (web != null) web.requestFocus(); }
    }

    private final Runnable rest = new Runnable() { @Override public void run() { if (paused && web != null) web.onPause(); } };

    @Override
    protected void onPause() {
        paused = true;
        js("window.__npause&&__npause()"); // ここで保存される
        h.postDelayed(rest, 4000); // 保存が終わるまで少し待ってから休ませる
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        paused = false;
        h.removeCallbacks(rest);
        if (web != null) web.onResume();
        js("window.__nresume&&__nresume()");
        immerse();
    }

    @Override
    protected void onDestroy() {
        h.removeCallbacksAndMessages(null);
        if (web != null) { root.removeView(web); web.destroy(); web = null; }
        super.onDestroy();
    }
}
