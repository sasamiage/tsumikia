#!/usr/bin/env bash
# ツミキアのAPKを作る。Android StudioもGradleも使わない。
#   Ubuntu/Debian : sudo apt install aapt apksigner zipalign dalvik-exchange android-sdk-platform-23 default-jdk-headless
#   Termux(スマホ): pkg install nodejs openjdk-21 aapt apksigner d8 ecj   (ecj は中の android.jar を使う)
# 使い方: npm install && npm run build && npm run apk   → dist/tsumikia.apk
# 近道  : npm run build && npm run apk:game   すでにある dist/tsumikia.apk の、ゲーム本体だけを入れかえる
#         (android/ の中を変えていないときだけ。aapt・zipalign・apksigner・node があればよい。APKの版の番号は変わらない)
set -euo pipefail
cd "$(dirname "$0")/.."
OUT=dist/tsumikia.apk; TMP="${TMPDIR:-/tmp}/tsumikia-apk.$$"; A=android
# 署名の鍵と合言葉。どちらもリポジトリには入れない
#   鍵    : android/tsumikia.jks(別の場所なら TSUMIKIA_KEY=場所)
#   合言葉: 環境変数 TSUMIKIA_PASS か、鍵の隣の tsumikia.pass(1行だけ書いたファイル)
KEY="${TSUMIKIA_KEY:-$A/tsumikia.jks}"; PF="$(dirname "$KEY")/tsumikia.pass"
if [ -z "${TSUMIKIA_PASS:-}" ] && [ -f "$PF" ]; then TSUMIKIA_PASS="$(tr -d '\r\n' < "$PF")"; fi
export TSUMIKIA_PASS="${TSUMIKIA_PASS:-}"
die() { echo "エラー: $*" >&2; exit 1; }
has() { command -v "$1" >/dev/null 2>&1; }
MODE="${1:-all}"
if [ -f "$KEY" ] && [ -z "$TSUMIKIA_PASS" ]; then die "鍵の合言葉が要ります(TSUMIKIA_PASS=合言葉 をつけて実行するか、$PF に1行で書いておく)"; fi
[ -f dist/index.html ] || die "先に npm run build でゲーム本体(dist/index.html)を作ってください"
trap 'rm -rf "$TMP"' EXIT
mkdir -p "$TMP/obj" "$TMP/stub" "$TMP/assets/www" "$TMP/dex"
cp dist/index.html "$TMP/assets/www/"

# そろえて(古い資料のままでは新しいAndroidに入らないので必ず行う)、署名する
finish() {
  zipalign -f 4 "$TMP/a.apk" "$TMP/b.apk"
  apksigner sign --ks "$KEY" --ks-key-alias tsumikia --ks-pass env:TSUMIKIA_PASS --key-pass env:TSUMIKIA_PASS --min-sdk-version 24 --v1-signing-enabled true --v2-signing-enabled true --v3-signing-enabled true --out "$TMP/c.apk" "$TMP/b.apk" 2>&1 | grep -v "Picked up" || true
  [ -f "$TMP/c.apk" ] || die "署名できませんでした"
  apksigner verify --min-sdk-version 24 "$TMP/c.apk" 2>&1 | grep -v "Picked up" || true
  mv "$TMP/c.apk" "$OUT"
  echo "できあがり: $OUT($(du -k "$OUT" | cut -f1)KB)"
}

if [ "$MODE" = game ]; then
  for c in aapt zipalign apksigner; do has "$c" || die "$c が見つかりません(このファイルの頭にある入れ方を見てください)"; done
  [ -f "$OUT" ] || die "もとになる $OUT がありません(配られた tsumikia.apk を dist/ に置いてください)"
  [ -f "$KEY" ] || die "署名の鍵 $KEY がありません(同じ鍵でないと、上書きの更新として入りません)"
  echo "ゲーム本体だけを入れかえる"
  cp "$OUT" "$TMP/a.apk"
  aapt remove "$TMP/a.apk" assets/www/index.html >/dev/null
  (cd "$TMP" && aapt add a.apk assets/www/index.html >/dev/null)
  finish; exit 0
fi

for c in aapt zipalign apksigner javac keytool jar node; do has "$c" || die "$c が見つかりません(このファイルの頭にある入れ方を見てください)"; done

# android.jar(画面や音などの部品の名前一覧)をさがす
JAR="${ANDROID_JAR:-}"
for j in "${ANDROID_HOME:-/none}"/platforms/android-*/android.jar /usr/lib/android-sdk/platforms/android-*/android.jar "${PREFIX:-/none}"/share/java/android.jar "${PREFIX:-/none}"/share/java/android-*.jar; do
  if [ -z "$JAR" ] && [ -f "$j" ]; then JAR="$j"; fi
done
[ -n "$JAR" ] || die "android.jar が見つかりません(ANDROID_JAR=場所 で教えてください)"
# 画面テーマなどの資料。android.jar に入っていなければ(Termux)、スマホ自身の物を使う
RES="${ANDROID_RES:-}"
for j in "$JAR" /system/framework/framework-res.apk; do
  if [ -z "$RES" ] && [ -f "$j" ] && [ "$(jar tf "$j" 2>/dev/null | grep -cx resources.arsc)" = 1 ]; then RES="$j"; fi
done
[ -n "$RES" ] || die "resources.arsc の入った android.jar か framework-res.apk が見つかりません(ANDROID_RES=場所 で教えてください)"

VER=$(node -p 'require("./package.json").version'); CODE=$(node -p 'const v=require("./package.json").version.split(".").map(Number);v[0]*10000+v[1]*100+v[2]')

echo "1/5 Javaを組み立てる($(basename "$(dirname "$JAR")"))"
J="-encoding UTF-8 -source 8 -target 8 -nowarn -Xlint:-options"
# 古い android.jar に無い型だけは、見せかけの型(stubs)で補う。APKには入れない
javac $J -bootclasspath "$JAR" -classpath "$JAR" -d "$TMP/stub" $(find $A/stubs -name '*.java') 2>&1 | grep -v "Picked up" || true
javac $J -bootclasspath "$JAR" -classpath "$JAR:$TMP/stub" -d "$TMP/obj" $(find $A/src -name '*.java') 2>&1 | grep -v "Picked up" || true
[ -f "$TMP/obj/jp/tsumikia/app/MainActivity.class" ] || die "Javaの組み立てに失敗しました"

echo "2/5 Android用の命令に変える"
if has d8; then d8 --release --min-api 24 --lib "$JAR" --classpath "$TMP/stub" --output "$TMP/dex" $(find "$TMP/obj" -name '*.class')
elif has dalvik-exchange; then dalvik-exchange --dex --min-sdk-version=24 --output="$TMP/dex/classes.dex" "$TMP/obj" 2>&1 | grep -v "Picked up" || true
else die "d8 か dalvik-exchange が必要です"; fi
[ -f "$TMP/dex/classes.dex" ] || die "classes.dex を作れませんでした"

echo "3/5 まとめる(版 $VER / $CODE)"
aapt package -f -M $A/AndroidManifest.xml -S $A/res -A "$TMP/assets" -I "$RES" --min-sdk-version 24 --target-sdk-version 34 --version-code "$CODE" --version-name "$VER" -F "$TMP/a.apk"
(cd "$TMP/dex" && aapt add "$TMP/a.apk" classes.dex >/dev/null)

echo "4/5 署名の鍵を用意する"
if [ ! -f "$KEY" ]; then
  # 同じ鍵で署名したものだけが「更新」として入る。なくすと、上書きできずに入れ直し(=世界が消える)になるので大事にとっておく
  if [ -z "$TSUMIKIA_PASS" ]; then TSUMIKIA_PASS="$(node -p 'require("crypto").randomBytes(18).toString("base64url")')"; (umask 077; printf '%s\n' "$TSUMIKIA_PASS" > "$PF"); echo "   合言葉を作って $PF に書きました"; fi
  keytool -genkeypair -keystore "$KEY" -storetype PKCS12 -alias tsumikia -storepass:env TSUMIKIA_PASS -keypass:env TSUMIKIA_PASS -keyalg RSA -keysize 3072 -validity 36500 -dname "CN=Tsumikia" 2>&1 | grep -v "Picked up" || true
  chmod 600 "$KEY"; echo "   新しい署名の鍵を作りました: $KEY(合言葉といっしょに控えを取り、公開しないでください)"
fi

echo "5/5 そろえて署名する"
finish
