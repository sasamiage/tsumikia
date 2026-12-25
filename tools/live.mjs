// 開いたままのブラウザへ指示を送る: node tools/live.mjs 7700 '{"w":960}' を裏で動かし、curl --data-binary @指示.js localhost:7700
import http from 'node:http'; import os from 'node:os';
process.on('SIGTERM', () => setTimeout(() => process.exit(), 1500)); const port = +(process.argv[2] || 7700), o = JSON.parse(process.argv[3] || '{}'); let G = null; const logs = [];
const orig = console.log; console.log = (...a) => { logs.push(a.map(String).join(' ')); };
const S = (process.env.OUT || os.tmpdir()) + '/'; // 写真などの置き場所
http.createServer((q, s) => { let b = ''; q.on('data', (d) => (b += d)); q.on('end', async () => {
  let out; const t = Date.now(); try { if (!G || b.startsWith('//reopen')) { if (G) await G.close().catch(() => 0); G = null; const m = b.match(/^\/\/reopen (\{.*\})/); const { open } = await import('./game.mjs?' + Date.now()); G = await open({ ...o, ...(m ? JSON.parse(m[1]) : {}) }); }
    const f = new Function('G', 'S', 'p', 'return (async()=>{' + b + '\n})()'); out = await f(G, S, G.p); } catch (e) { out = 'ERR ' + (e.stack || e).toString().slice(0, 1500); }
  s.setHeader('content-type', 'text/plain; charset=utf-8'); const l = logs.splice(0); const uniq = []; for (const x of l) { const y = uniq.find((u) => u[0] === x); if (y) y[1]++; else uniq.push([x, 1]); } s.end((typeof out === 'string' ? out : JSON.stringify(out, null, 1) ?? '') + '\n' + uniq.map((u) => u[0] + (u[1] > 1 ? ' x' + u[1] : '')).join('\n') + `\n(${Date.now() - t}ms)\n`); }); }).listen(port, () => orig('ready ' + port));
