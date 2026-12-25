// コンパイルのときだけ使う型(本物はAndroid 8以降の中にある)。APKには入れない
package android.webkit;

public abstract class RenderProcessGoneDetail {
    public abstract boolean didCrash();
}
