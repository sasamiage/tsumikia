// 実際のゲーム(dist/index.html)をブラウザで動かして確かめるための小道具
import http from 'node:http'; import fs from 'node:fs'; import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
export async function open(o = {}) {
  const srv = http.createServer((q, s) => { s.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); s.end(fs.readFileSync(o.file || 'dist/index.html')); }); await new Promise((r) => srv.listen(0, r));
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const cx = await b.newContext({ viewport: { width: o.w || 960, height: o.h || 540 }, deviceScaleFactor: o.dsf || 1, hasTouch: !!o.touch, isMobile: !!o.touch, acceptDownloads: true }), p = await cx.newPage(), errs = [];
  p.on('console', (m) => { const t = m.text(); if (/GPU stall|swiftshader|Automatic fallback/i.test(t)) return; if (m.type() === 'error' || m.type() === 'warning') errs.push(t); if (!o.quiet) console.log('  [' + m.type() + ']', t.slice(0, 700)); }); p.on('pageerror', (e) => { errs.push(String(e.stack)); console.log('  [err]', String(e.stack).slice(0, 1200)); });
  const set = { scale: 0.5, view: 5, sim: 4, shadows: false, clouds: 1, aa: false, first: false, ...(o.set || {}) };
  await p.addInitScript(([s, extra]) => { if (!localStorage.getItem('tsumikia.settings')) localStorage.setItem('tsumikia.settings', JSON.stringify(s)); if (extra) (0, eval)(extra); }, [set, o.init || '']);
  await p.goto('http://localhost:' + srv.address().port + '/'); await p.waitForFunction('window.app', null, { timeout: 25000 });
  const G = { p, b, errs, wait: (ms) => p.waitForTimeout(ms), ev: (f, a) => p.evaluate(f, a), shot: (n) => p.screenshot({ path: n }), key: async (c, ms = 60) => { await p.keyboard.down(c); await p.waitForTimeout(ms); await p.keyboard.up(c); await p.waitForTimeout(30); }, down: (c) => p.keyboard.down(c), up: (c) => p.keyboard.up(c),
    until: (f, ms = 60000) => p.waitForFunction(f, null, { timeout: ms, polling: 100 }), close: async () => { await b.close(); srv.close(); },
    /** 題の画面を通らずに世界を始める */
    start: async (L = {}) => { await p.evaluate(async (L) => { const a = window.app; await a.play(a.newLevel({ name: '試し', seed: 12345, kind: 'flat', mode: 1, cheats: true, ...L })); }, L); await p.waitForFunction('window.app.g.world && !window.app.ui.loading_', null, { timeout: 120000 }); },
    /** 何枚かの画面を1枚にならべる */
    grab: async (label = '', clip) => ({ label, b: (await p.screenshot(clip ? { clip } : {})).toString('base64') }),
    sheet: async (file, l, cols = 3, w = 480) => { const q = await cx.newPage(); await q.setContent(`<body style="margin:0;background:#222;display:flex;flex-wrap:wrap;width:${cols * (w + 4)}px;font:14px sans-serif;color:#fff">` + l.map((x) => `<div style="width:${w}px;margin:2px"><div>${x.label}</div><img style="width:100%;display:block;image-rendering:auto" src="data:image/png;base64,${x.b}"></div>`).join('')); await q.setViewportSize({ width: cols * (w + 4), height: 100 }); await q.waitForTimeout(150); await q.screenshot({ path: file, fullPage: true }); await q.close(); },
    cmd: (t) => p.evaluate((t) => { const a = window.app, o = []; a.runCommand(t, (s) => o.push(s)); return o.join(' / '); }, t) };
  return G;
}
