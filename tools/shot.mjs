// 確認用の撮影: node tools/shot.mjs 出力の頭 '[{...},...]'
import { build } from 'esbuild'; import fs from 'node:fs'; import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const r = await build({ entryPoints: ['test/view.ts'], bundle: true, format: 'iife', write: false, logLevel: 'warning', target: 'es2020' });
const html = '<!DOCTYPE html><meta charset=utf-8><body><script id=game>' + r.outputFiles[0].text.replace(/<\/script/g, '<\\/script') + '</script>';
const f = '/tmp/tsu-view.html'; fs.writeFileSync(f, html);
const shots = JSON.parse(process.argv[3]);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
p.on('console', (m) => { const t = m.text(); if (!/GPU stall|swiftshader/i.test(t)) console.log('  [page]', t.slice(0, 600)); }); p.on('pageerror', (e) => console.log('  [err]', String(e.stack).slice(0, 900)));
await p.goto('file://' + f); await p.waitForFunction('window.ready', { timeout: 60000 });
for (let i = 0; i < shots.length; i++) { const o = shots[i]; const res = await p.evaluate((o) => window.view(o), o); console.log(i, JSON.stringify(res)); await p.screenshot({ path: `${process.argv[2]}${o.name || i}.png` }); }
await b.close();
