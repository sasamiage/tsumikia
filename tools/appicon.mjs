// アプリの絵(積み木3つ)をゲームの中の描き方で作り、android/res に書き出す。絵を変えたときだけ動かせばよい
import fs from 'node:fs';
import { open } from './game.mjs';
const G = await open({ w: 640, h: 360 }), R = 'android/res', Q = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
const png = async (n, round, pad, part) => Buffer.from((await G.p.evaluate(([n, r, p, q]) => app.icon(n, r, p, q).toDataURL('image/png'), [n, round, pad, part || ''])).split(',')[1], 'base64');
for (const [q, k] of Object.entries(Q)) {
  const d = `${R}/mipmap-${q}`; fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(`${d}/ic_launcher.png`, await png(48 * k, true, 0.02));
  fs.writeFileSync(`${d}/ic_fg.png`, await png(108 * k, false, 0.14, 'fg')); fs.writeFileSync(`${d}/ic_bg.png`, await png(108 * k, false, 0.14, 'bg'));
}
fs.mkdirSync(`${R}/mipmap-anydpi-v26`, { recursive: true });
fs.writeFileSync(`${R}/mipmap-anydpi-v26/ic_launcher.xml`, `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
  <background android:drawable="@mipmap/ic_bg" />
  <foreground android:drawable="@mipmap/ic_fg" />
</adaptive-icon>
`);
fs.mkdirSync('dist', { recursive: true }); fs.writeFileSync('dist/icon-512.png', await png(512, true, 0.02));
await G.close(); console.log('アイコンを書き出した');
