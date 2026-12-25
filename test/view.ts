import { Renderer } from '../src/render/renderer';
import { World } from '../src/world/world';
import { Pool, workerMain } from '../src/worker';
import { newEnv, updateEnv } from '../src/render/sky';
import { BIOMES } from '../src/world/biomes';
import { locateStruct } from '../src/world/structures';
if (typeof document === 'undefined') workerMain();
else {
  const cv = document.createElement('canvas'); document.body.appendChild(cv); document.body.style.margin = '0';
  const r = new Renderer(cv, true); r.env = newEnv();
  const src = document.getElementById('game').textContent;
  const pool = new Pool(3, src);
  const level = { rules: {} }, player = { x: 0, z: 0 };
  let w: World = null;
  const G: any = { r, store: null, level, player, loadEnts() {}, remap: null, skyDark: () => 0 };
  (window as any).view = async (o: any) => {
    r.resize(o.w || 1280, o.h || 720); cv.style.width = '100vw'; cv.style.height = '100vh';
    if (!w || w.dim !== (o.dim || 0) || w.seed !== o.seed) { if (w) w.close(); w = new World(G, o.dim || 0, o.seed, o.kind || 'normal', pool); }
    w.viewR = o.R || 8;
    let x = o.x || 0, z = o.z || 0, y = o.y;
    if (o.loc) { const s = locateStruct(w.gen, o.loc, 0, 0); if (!s) return 'なし'; const d = o.dist ?? 40, a = o.ang ?? 0.8; x = s.x + Math.sin(a) * d; z = s.z + Math.cos(a) * d; y = s.y + (o.up ?? 22); o.yaw = a; o.pitch = o.pitch ?? -Math.atan2((o.up ?? 22) - (o.aim ?? 4), d); }
    player.x = x; player.z = z;
    const t0 = performance.now();
    while (performance.now() - t0 < (o.wait || 30000)) { w.update(x, z, 30); await new Promise((q) => setTimeout(q, 4)); if (w.idle()) break; }
    const loadMs = performance.now() - t0;
    if (y === undefined) y = w.surface(Math.floor(x), Math.floor(z)) + (o.up ?? 2);
    if (o.shadows !== undefined) r.opts.shadows = o.shadows;
    const b = w.gen.biomeAt(x, z);
    const eye = w.get(Math.floor(x), Math.floor(y), Math.floor(z)) >> 4;
    updateEnv(r.env, { dim: w.dim, time: o.time ?? 4000, day: o.day ?? 0, rain: o.rain || 0, thunder: 0, flash: 0, biome: b, viewR: w.viewR, under: eye === 2 ? 1 : 0, dt: 10, gamma: 0.2, night: 0, y, blind: 0, boss: 0, waterC: BIOMES[b].water });
    let ms = 0;
    for (let i = 0; i < 5; i++) { const t = performance.now(); r.setCamera({ x, y, z, yaw: o.yaw || 0, pitch: o.pitch || 0, roll: 0, fov: o.fov || 70 }); r.begin(w, 0.4); r.opaque(); r.sky(); r.clouds(); r.trans(); if (o.rain) r.weather((a, c) => [w.topY(a, c), BIOMES[w.biome(a, c)].rain], o.rain); r.gl.finish(); ms = performance.now() - t; }
    await new Promise((q) => requestAnimationFrame(q));
    r.setCamera(r.cam); r.begin(w, 0); r.opaque(); r.sky(); r.clouds(); r.trans(); if (o.rain) r.weather((a, c) => [w.topY(a, c), BIOMES[w.biome(a, c)].rain], o.rain);
    return { biome: BIOMES[b].ja, x: Math.round(x), y: Math.round(y), z: Math.round(z), load: Math.round(loadMs), chunks: w.chunks.size, ...r.stats, frame: Math.round(ms), workers: pool.ws.length };
  };
  (window as any).ready = true;
}
