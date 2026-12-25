package jp.tsumikia.app;

import android.Manifest;
import android.content.ContentValues;
import android.content.Context;
import android.content.pm.PackageManager;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.os.Vibrator;
import android.util.Base64;
import android.util.Log;
import android.webkit.JavascriptInterface;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.util.HashMap;
import java.util.Map;

/** ゲーム(JavaScript)から Tsumikia.～ で呼ばれる窓口。画面とは別のスレッドで動く */
public class Bridge {
    private static final String DIR = "ツミキア";

    private static class Out { OutputStream o; Uri uri; File file; String at; boolean bad; }

    private final MainActivity act;
    private final Map<String, Out> outs = new HashMap<String, Out>();
    private int seq;

    Bridge(MainActivity a) { act = a; }

    /** マウスをつかまえる・放す。使えない機種ではfalse */
    @JavascriptInterface
    public boolean capture(final boolean on) {
        if (!GameView.canCapture()) return false;
        act.runOnUiThread(new Runnable() { public void run() { if (act.web != null) act.web.capture(on); } });
        return true;
    }

    @JavascriptInterface
    public String mouse() { GameView v = act.web; return v == null ? "" : v.take(); }

    @JavascriptInterface
    public void vibrate(int ms) {
        try {
            Vibrator v = (Vibrator) act.getSystemService(Context.VIBRATOR_SERVICE);
            if (v != null && ms > 0) v.vibrate(Math.min(ms, 1000));
        } catch (Exception e) { /* ふるえない機種 */ }
    }

    @JavascriptInterface
    public void ready() { act.runOnUiThread(new Runnable() { public void run() { act.onReady(); } }); }

    /** 画面の向き: "land"(横) / "auto"(自動でまわる) */
    @JavascriptInterface
    public void orient(final String m) { act.runOnUiThread(new Runnable() { public void run() { act.orient(m); } }); }

    @JavascriptInterface
    public void quit() { act.runOnUiThread(new Runnable() { public void run() { act.finishAndRemoveTask(); } }); }

    // ================ ファイルに残す(世界の書き出し・写真) ================
    @JavascriptInterface
    public synchronized String saveBegin(String name, String mime) {
        boolean img = mime != null && mime.startsWith("image/");
        String id = "f" + (++seq);
        name = name.replaceAll("[\\\\/:*?\"<>|\\x00-\\x1f]", "_");
        Out q = new Out();
        outs.put(id, q);
        try {
            if (Build.VERSION.SDK_INT >= 29) {
                ContentValues v = new ContentValues();
                v.put("_display_name", name);
                v.put("mime_type", img ? mime : "application/octet-stream"); // zipにすると名前のうしろに.zipが付いてしまう
                v.put("relative_path", (img ? "Pictures/" : "Download/") + DIR);
                v.put("is_pending", 1);
                q.uri = act.getContentResolver().insert(Uri.parse(img ? "content://media/external/images/media" : "content://media/external/downloads"), v);
                q.o = act.getContentResolver().openOutputStream(q.uri, "w");
                q.at = (img ? "画像/" : "ダウンロード/") + DIR + "/" + name;
            } else {
                boolean ok = act.checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE) == PackageManager.PERMISSION_GRANTED;
                if (!ok) act.runOnUiThread(new Runnable() { public void run() { act.requestPermissions(new String[]{Manifest.permission.WRITE_EXTERNAL_STORAGE}, 7); } });
                File d = ok ? new File(Environment.getExternalStoragePublicDirectory(img ? Environment.DIRECTORY_PICTURES : Environment.DIRECTORY_DOWNLOADS), DIR) : act.getExternalFilesDir(null);
                if (d == null) d = act.getFilesDir();
                d.mkdirs();
                q.file = new File(d, name);
                q.o = new FileOutputStream(q.file);
                q.at = ok ? (img ? "画像/" : "ダウンロード/") + DIR + "/" + name : q.file.getAbsolutePath();
            }
        } catch (Exception e) {
            Log.w("tsumikia", "保存を始められない", e);
            q.bad = true;
        }
        return id;
    }

    @JavascriptInterface
    public synchronized void saveChunk(String id, String b64) {
        Out q = outs.get(id);
        if (q == null || q.bad) return;
        try { q.o.write(Base64.decode(b64, Base64.DEFAULT)); } catch (Exception e) { Log.w("tsumikia", "書けない", e); q.bad = true; }
    }

    /** 残した場所の名前。だめなら空 */
    @JavascriptInterface
    public synchronized String saveEnd(String id) {
        Out q = outs.remove(id);
        if (q == null) return "";
        try { if (q.o != null) q.o.close(); } catch (Exception e) { q.bad = true; }
        try {
            if (q.uri != null) {
                if (q.bad) { act.getContentResolver().delete(q.uri, null, null); return ""; }
                ContentValues v = new ContentValues();
                v.put("is_pending", 0);
                act.getContentResolver().update(q.uri, v, null, null);
            } else if (q.file != null) {
                if (q.bad) { q.file.delete(); return ""; }
                MediaScannerConnection.scanFile(act, new String[]{q.file.getAbsolutePath()}, null, null);
            }
        } catch (Exception e) { Log.w("tsumikia", "保存を終えられない", e); return ""; }
        return q.bad ? "" : q.at;
    }
}
