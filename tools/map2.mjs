import { load, png } from './lib.mjs';
const m = await load(`export * from './src/world/gen2'; export * from './src/world/biomes'; export * from './src/world/blocks'; export * from './src/world/structures'; export {pic} from './src/render/texgen';`);
const seed = +(process.argv[2] || 12345), out = process.argv[3];
const avg = new Map(); const colorOf = (s) => { if (avg.has(s)) return avg.get(s); let c = [128, 128, 128]; const nm = m.TEX_NAMES[m.STATE_TEX[s * 6 + 1]]; const p = m.pic(nm); let r = 0, g = 0, b = 0, n = 0; for (let i = 0; i < 256; i++) if (p.d[i * 4 + 3] > 40) { r += p.d[i * 4]; g += p.d[i * 4 + 1]; b += p.d[i * 4 + 2]; n++; } if (n) c = [r / n, g / n, b / n]; avg.set(s, c); return c; };
for (const [nm, G, R, ox, oz] of [['ember', new m.EmberGen(seed), 12, 0, 0], ['star', new m.StarGen(seed), 16, 0, 0]]) {
  const ch = new Map(); let t = performance.now(), be = 0, en = 0;
  for (let z = 0; z < R; z++) for (let x = 0; x < R; x++) { const o = G.generate(ox + x - R / 2, oz + z - R / 2); ch.set(x + ',' + z, o); be += o.be.length; en += o.ents.length; }
  console.log(nm, ((performance.now() - t) / R / R).toFixed(1) + 'ms', 'BE', be, 'E', en);
  const Z = 4, cutY = nm === 'ember' ? 70 : 254;
  png(out + '_' + nm + '_top.png', R * 16 * Z, R * 16 * Z, (px, py) => { const x = (px / Z) | 0, z = (py / Z) | 0, o = ch.get((x >> 4) + ',' + (z >> 4)), ci = ((z & 15) << 4) | (x & 15); let y = cutY; while (y > 0 && !o.blocks[(y << 8) | ci]) y--; const s = o.blocks[(y << 8) | ci]; if (!s) return 0x0a0a18; if (y === cutY && nm === 'ember') return 0x181010; const c = colorOf(s), k = 0.5 + y / 120; return (Math.min(255, c[0] * k) << 16) | (Math.min(255, c[1] * k) << 8) | Math.min(255, c[2] * k); });
  png(out + '_' + nm + '_cut.png', R * 16 * Z, 130 * Z, (px, py) => { const x = (px / Z) | 0, y = 129 - ((py / Z) | 0), o = ch.get((x >> 4) + ',' + (R >> 1)), s = o.blocks[(y << 8) | (8 << 4) | (x & 15)]; if (!s) return 0x281418; const c = colorOf(s); return (c[0] << 16) | (c[1] << 8) | (c[2] | 0); });
  for (const p of G.places) { const s = m.locateStruct(G, p.type, 0, 0); console.log(p.type, s ? `${s.x},${s.y},${s.z}` : 'なし'); }
}
