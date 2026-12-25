package jp.tsumikia.app;

import android.content.Context;
import android.graphics.Rect;
import android.os.Build;
import android.view.InputDevice;
import android.view.MotionEvent;
import android.view.View;
import android.webkit.WebView;

import java.util.Collections;
import java.util.List;

/** ゲームを映すWebView。マウスをつかまえて、動いた量だけをゲームへ渡す */
public class GameView extends WebView {
    interface Listener { void onCapture(boolean on); }

    private final Listener listener;
    private float dx, dy, wheel;
    private int held, pressed;
    // タッチパッド(指の位置で届く機種)のための記録
    private float px, py;
    private boolean pad;

    GameView(Context c, Listener l) {
        super(c);
        listener = l;
    }

    static boolean canCapture() { return Build.VERSION.SDK_INT >= 26; }

    /** Android 8以降: マウスをつかまえる・放す(古い部品でも組み立てられるよう、名前で呼ぶ) */
    void capture(boolean on) {
        if (!canCapture()) return;
        try {
            if (on) requestFocus();
            View.class.getMethod(on ? "requestPointerCapture" : "releasePointerCapture").invoke(this);
        } catch (Exception e) {
            listener.onCapture(false);
        }
    }

    // View.onPointerCaptureChange (API 26)
    public void onPointerCaptureChange(boolean has) {
        synchronized (this) { dx = dy = wheel = 0; held = pressed = 0; pad = false; }
        listener.onCapture(has);
    }

    // View.onCapturedPointerEvent (API 26)
    public boolean onCapturedPointerEvent(MotionEvent e) {
        int a = e.getActionMasked();
        synchronized (this) {
            if ((e.getSource() & InputDevice.SOURCE_TOUCHPAD) == InputDevice.SOURCE_TOUCHPAD) {
                if (a == MotionEvent.ACTION_DOWN || a == MotionEvent.ACTION_POINTER_DOWN || a == MotionEvent.ACTION_POINTER_UP) pad = false;
                else if (a == MotionEvent.ACTION_MOVE) {
                    float x = e.getX(), y = e.getY();
                    if (pad) {
                        if (e.getPointerCount() > 1) wheel += (py - y) / 90f;
                        else { dx += x - px; dy += y - py; }
                    }
                    px = x; py = y; pad = true;
                } else if (a == MotionEvent.ACTION_UP || a == MotionEvent.ACTION_CANCEL) pad = false;
            } else if (a == MotionEvent.ACTION_MOVE || a == MotionEvent.ACTION_HOVER_MOVE) {
                for (int i = 0; i < e.getHistorySize(); i++) { dx += e.getHistoricalX(i); dy += e.getHistoricalY(i); }
                dx += e.getX(); dy += e.getY();
            }
            if (a == MotionEvent.ACTION_SCROLL) wheel -= e.getAxisValue(MotionEvent.AXIS_VSCROLL);
            int s = e.getButtonState(), b = ((s & MotionEvent.BUTTON_PRIMARY) != 0 ? 1 : 0) | ((s & MotionEvent.BUTTON_TERTIARY) != 0 ? 2 : 0) | ((s & MotionEvent.BUTTON_SECONDARY) != 0 ? 4 : 0);
            pressed |= b & ~held;
            held = b;
        }
        return true;
    }

    /** 前に聞かれてからの動き: "横,縦,ボタン,ホイール,0"。何もなければ空(速く押して離したボタンも1回は伝える) */
    synchronized String take() {
        int b = held | pressed;
        String r = dx + "," + dy + "," + b + "," + wheel + ",0";
        dx = dy = wheel = 0;
        pressed = 0;
        return r;
    }

    @Override
    protected void onLayout(boolean changed, int l, int t, int r, int b) {
        super.onLayout(changed, l, t, r, b);
        // Android 10以降: 画面のはしをなでても「戻る」にならないようにする
        if (Build.VERSION.SDK_INT >= 29) try {
            View.class.getMethod("setSystemGestureExclusionRects", List.class).invoke(this, Collections.singletonList(new Rect(0, 0, r - l, b - t)));
        } catch (Exception e) { /* 効かなくても遊べる */ }
    }
}
