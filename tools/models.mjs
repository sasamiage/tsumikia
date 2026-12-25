// 生き物の見本: node tools/models.mjs 出力.png '[{"n":"neko","e":{"vr":1}},…]' '{"cols":8,"w":1280,"h":720}'  ('ALL:正規表現' で名前から選ぶ)
import { build } from 'esbuild'; import fs from 'node:fs'; import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const r = await build({ entryPoints: ['test/models.ts'], bundle: true, format: 'iife', write: false, logLevel: 'warning', target: 'es2020' });
const f = process.argv[2].replace(/\.png$/, '') + '.html'; fs.writeFileSync(f, '<!DOCTYPE html><meta charset=utf-8><body><script>' + r.outputFiles[0].text.replace(/<\/script/g, '<\\/script') + '</script>');
const o = JSON.parse(process.argv[4] || '{}'); const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: o.w || 1280, height: o.h || 720 } }); p.on('console', (m) => { const t = m.text(); if (!/GPU stall|swiftshader/i.test(t)) console.log('[page]', t.slice(0, 500)); }); p.on('pageerror', (e) => console.log('[err]', String(e.stack).slice(0, 700)));
await p.goto('file://' + f); await p.waitForFunction('window.ready', { timeout: 60000 });
let l = process.argv[3]; if (l.startsWith('ALL:')) { const re = new RegExp(l.slice(4)); l = (await p.evaluate(() => window.names())).filter((n) => re.test(n)).map((n) => ({ n })); } else l = JSON.parse(l);
console.log('数', l.length, '問題', JSON.stringify(await p.evaluate(([l, o]) => window.show(l, o), [l, o])), 'はみ出し', JSON.stringify(await p.evaluate(() => window.over())));
await p.screenshot({ path: process.argv[2] }); await b.close(); fs.unlinkSync(f);
