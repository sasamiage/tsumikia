// 全部を1枚の dist/index.html にまとめる(ブラウザ版とAPKで同じものを使う)
import { build, transform } from 'esbuild';
import fs from 'node:fs';
const dev = process.argv.includes('--dev'), ver = JSON.parse(fs.readFileSync('package.json', 'utf8')).version, t0 = Date.now(), target = ['chrome80', 'safari15', 'firefox100'];
const js = await build({ entryPoints: ['src/main.ts'], bundle: true, write: false, format: 'iife', minify: !dev, target, charset: 'utf8', legalComments: 'none', logLevel: 'warning', define: { __VERSION__: JSON.stringify(ver), __WORKER__: '""' } });
const css = await transform(fs.readFileSync('src/ui/style.css', 'utf8'), { loader: 'css', minify: !dev, target, charset: 'utf8' });
let code = js.outputFiles[0].text; if (/<\/script|<!--/i.test(code)) code = code.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
// 中に入っている外部の部品(fflate)の著作権表示。MITライセンスの条件なので消さない
const lic = 'fflate https://github.com/101arrowz/fflate\n\n' + fs.readFileSync('node_modules/fflate/LICENSE', 'utf8').trim().replace(/--/g, '- -');
const html = `<!DOCTYPE html>
<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover"><meta name="theme-color" content="#0c1222"><meta name="description" content="積んで、掘って、旅をする。積み木の世界のサンドボックスゲーム ツミキア"><title>ツミキア</title>
<meta name="claude:search" content="ツミキア(TSUMIKIA)は、積み木のようなブロックの世界を掘って、積んで、旅をする3Dのサンドボックスゲーム。サバイバルとクリエイティブがあり、クラフト、農業、料理、生き物、敵、村、回路、付呪、醸造、別世界、ボスまで入っている。キーボードだけでも、マウスでも、指でも遊べる。ブロック建築・採掘・サバイバルのボクセルゲーム。世界はブラウザの中に保存される。">
<!--
${lic}
-->
<style>${css.code}</style></head>
<body><canvas id="cv" tabindex="-1"></canvas><div id="boot"><div class="cub"><i></i><i></i><i></i></div><p>積み木をならべています…</p></div>
<script>setTimeout(function(){var b=document.getElementById("boot");if(!window.app&&b&&!b.getAttribute("data-e")){b.innerHTML="<p>画面を出せませんでした。<br>スマホなら「Android System WebView」と「Chrome」を<br>ストアで新しくしてから、もう一度ひらいてください</p>"}},15000)</script>
<script id="game">${code}</script></body></html>
`;
fs.mkdirSync('dist', { recursive: true }); fs.writeFileSync('dist/index.html', html);
console.log(`dist/index.html ${(html.length / 1024).toFixed(0)}KB (JS ${(code.length / 1024).toFixed(0)}KB) 版 ${ver} ${Date.now() - t0}ms`);
