// ブロックの絵をすべてプログラムで描く
import { COLORS, TEX_ANIM, TEX_NAMES, WOODS } from '../world/blocks';
import { hash2, hashStr } from '../core/util';
import { Pic, RGB, cells, fb, hex, mix, ramp, vn } from './paint';

type Fn = (t: Pic, frame: number) => void;
const R: Record<string, Fn> = {};
const reg = (n: string, f: Fn) => (R[n] = f);
const made: Record<string, Pic> = {};
export function pic(name: string): Pic {
  if (made[name]) return made[name];
  const [base, fr] = name.split('#');
  const t = new Pic(base);
  const f = R[base];
  if (f) f(t, fr ? +fr : 0);
  else {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) t.px(x, y, (x >> 3) ^ (y >> 3) ? [240, 60, 200] : [30, 10, 40]);
    if (base !== 'missing') missing.push(base);
  }
  return (made[name] = t);
}
export const missing: string[] = [];
const W: RGB = [255, 255, 255], K: RGB = [20, 16, 28];
const h01 = (s: number, x: number, y: number) => hash2(s, x, y) / 4294967295;

// ---------- 石 ----------
const stoneP = (base: string, sp = 0.3, k = 1): Fn => (t) => {
  const rp = ramp(base, 6, sp), s = t.seed;
  t.tone(rp, (x, y) => 0.12 + 0.76 * (vn(s, x, y, 4) * 0.45 + vn(s + 3, x + y * 0.6, y * 2, 4) * 0.35 + h01(s, x >> 1, y) * 0.2), 0.16 * k);
  for (let i = 0; i < 3; i++) {
    let x = t.r.int(16), y = t.r.int(16);
    for (let j = 0; j < 4 + t.r.int(3); j++) { t.wpx(x, y, rp[0]); t.wpx(x, y + 1, rp[4]); x += 1; if (t.r.chance(0.4)) y += t.r.chance(0.5) ? 1 : -1; }
  }
};
reg('stone', stoneP('#888c93', 0.24));
reg('smooth_stone', (t) => { t.tone(ramp('#9b9fa4', 5, 0.14), (x, y) => fb(t.seed, x, y, 3)); t.frame(1.14, 0.84); });
const speck = (base: string, dots: [string, number][], sp = 0.22): Fn => (t) => {
  t.tone(ramp(base, 5, sp), (x, y) => fb(t.seed, x, y, 4));
  for (const [c, n] of dots) {
    const rp = ramp(c, 3, 0.3);
    for (let i = 0; i < n; i++) {
      const x = t.r.int(16), y = t.r.int(16);
      t.wpx(x, y, rp[1]);
      if (t.r.chance(0.5)) t.wpx(x + 1, y, rp[2]);
      if (t.r.chance(0.35)) t.wpx(x, y + 1, rp[0]);
    }
  }
};
reg('granite', speck('#a5705c', [['#7d4d40', 14], ['#d2a08a', 14], ['#5d5358', 6]]));
reg('diorite', speck('#c9cacc', [['#8a8c93', 16], ['#f3f2ee', 14], ['#5e6068', 5]]));
reg('andesite', speck('#85888b', [['#a5a8a8', 12], ['#686c70', 14]], 0.18));
const polished = (src: string): Fn => (t) => { t.copy(pic(src)); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) t.px(x, y, mix(t.get(x, y), pic(src).get(x + 5, y + 3), 0.5)); t.frame(1.16, 0.72); for (let i = 1; i < 15; i++) { t.shade(i, 1, 1.05); t.shade(1, i, 1.05); } };
for (const n of ['granite', 'diorite', 'andesite']) reg('polished_' + n, polished(n));
reg('deepstone', (t) => { const rp = ramp('#4c4f5b', 6, 0.36); t.tone(rp, (x, y) => vn(t.seed, x, y * 1.0, 4) * 0.35 + vn(t.seed + 1, x * 0.5, y * 2, 8) * 0.5 + 0.08, 0.16); });
reg('tuff', speck('#6f7368', [['#54584f', 14], ['#8b8f80', 12]], 0.2));
reg('calcite', (t) => { t.tone(ramp('#dcdcd6', 5, 0.14), (x, y) => fb(t.seed, x, y, 3)); for (let i = 0; i < 3; i++) t.line(t.r.int(16), t.r.int(16), t.r.int(16), t.r.int(16), hex('#c4c6c4')); });
reg('basalt', (t) => { const rp = ramp('#4a4b52', 6, 0.34); t.tone(rp, (x, y) => vn(t.seed, x * 2, y * 0.5, 8) * 0.75 + 0.1); });
reg('basalt_top', (t) => { const rp = ramp('#55565d', 6, 0.3); const c = cells(t.seed, 7); t.tone(rp, (x, y) => (c(x, y)[1] < 1.1 ? 0.05 : 0.45 + vn(t.seed, x, y, 8) * 0.4)); });
reg('polished_basalt', (t) => { const rp = ramp('#5c5d65', 6, 0.3); t.tone(rp, (x, y) => (x % 8 === 0 ? 0.02 : x % 8 === 1 ? 0.92 : 0.35 + vn(t.seed, x * 2, y * 0.6, 8) * 0.4)); });
reg('polished_basalt_top', (t) => { t.copy(pic('basalt_top')); t.frame(1.2, 0.7); });
reg('bedrock', (t) => { const rp = ramp('#4b4b52', 6, 0.7); t.tone(rp, (x, y) => (vn(t.seed, x, y, 8) - 0.5) * 1.8 + 0.5, 0.3); });
reg('obsidian', (t) => { const rp = ramp('#241b38', 6, 0.42); t.tone(rp, (x, y) => vn(t.seed, x, y, 4) * 0.5 + vn(t.seed + 5, x + y, y, 8) * 0.35); for (let i = 0; i < 7; i++) t.wpx(t.r.int(16), t.r.int(16), hex('#6b51a8')); for (let i = 0; i < 4; i++) { const x = t.r.int(13), y = t.r.int(13); t.line(x, y + 2, x + 2, y, hex('#4c3b78')); } });
reg('crying_obsidian', (t) => { t.copy(pic('obsidian')); for (let i = 0; i < 7; i++) { const x = t.r.int(16), y = t.r.int(12); for (let j = 0; j < 2 + t.r.int(4); j++) t.wpx(x, y + j, hex(j ? '#8a4dff' : '#d9b3ff')); } });
// ---------- 土・砂 ----------
reg('dirt', (t) => { const rp = ramp('#80583b', 6, 0.36); t.tone(rp, (x, y) => vn(t.seed, x, y, 8) * 0.55 + vn(t.seed + 2, x, y, 4) * 0.3 + 0.05, 0.25); for (let i = 0; i < 7; i++) { const x = t.r.int(16), y = t.r.int(16); t.wpx(x, y, rp[5]); t.wpx(x, y + 1, rp[0]); } });
reg('coarse_dirt', (t) => { t.copy(pic('dirt')); const rp = ramp('#8d7a68', 4, 0.3); for (let i = 0; i < 12; i++) { const x = t.r.int(16), y = t.r.int(16); t.wpx(x, y, rp[3]); t.wpx(x + 1, y, rp[2]); t.wpx(x, y + 1, rp[0]); } });
reg('grass_side', (t) => { t.copy(pic('dirt')); });
const GR: RGB[] = [[148, 152, 146], [172, 176, 168], [196, 200, 190], [218, 222, 210], [238, 242, 228], [255, 255, 246]];
reg('grass_top', (t) => {
  t.tone(GR, (x, y) => 0.1 + vn(t.seed, x, y, 4) * 0.34 + vn(t.seed + 1, x, y, 8) * 0.24 + h01(t.seed, x, y) * 0.3, 0.1);
  for (let i = 0; i < 16; i++) { const x = t.r.int(16), y = t.r.int(16); t.wpx(x, y, GR[5]); t.wpx(x, y + 1, GR[3]); t.wpx(x + 1, y + 1, GR[0]); }
});
reg('grass_side_overlay', (t) => {
  for (let x = 0; x < 16; x++) {
    const h = 2 + ((h01(t.seed, x, 1) * 3.2) | 0) + (h01(t.seed, x >> 1, 9) > 0.6 ? 1 : 0);
    for (let y = 0; y < h; y++) t.px(x, y, y === h - 1 ? GR[0] : y === 0 ? GR[5] : GR[2 + ((h01(t.seed, x, y + 3) * 3) | 0)]);
  }
});
reg('fresh_snow', (t) => { t.tone([[222, 232, 246], [234, 241, 251], [244, 248, 254], [252, 254, 255]], (x, y) => 0.35 + fb(t.seed, x, y, 5) * 0.65); for (let i = 0; i < 9; i++) { const x = t.r.int(16), y = t.r.int(16); t.wpx(x, y, W); t.wpx(x + 1, y + 1, [206, 219, 240]); } });
reg('snow', (t) => { t.tone([[214, 226, 240], [228, 237, 247], [240, 246, 252], [250, 252, 255]], (x, y) => 0.25 + fb(t.seed, x, y, 3) * 0.75); for (let i = 0; i < 5; i++) t.wpx(t.r.int(16), t.r.int(16), W); });
reg('snow_side', (t) => { t.copy(pic('dirt')); const s = pic('snow'); for (let x = 0; x < 16; x++) { const h = 3 + ((h01(77, x, 1) * 3) | 0); for (let y = 0; y < h; y++) t.px(x, y, y === h - 1 ? [196, 210, 230] : s.get(x, y)); } });
const topSide = (top: string, base: string, c: string, seed: number): void => {
  reg(top, (t) => t.tone(ramp(c, 6, 0.36), (x, y) => vn(t.seed, x, y, 8) * 0.5 + vn(t.seed + 1, x, y, 4) * 0.35 + 0.05, 0.25));
  reg(top.replace('_top', '_side'), (t) => { t.copy(pic(base)); const s = pic(top); for (let x = 0; x < 16; x++) { const h = 2 + ((h01(seed, x, 1) * 3) | 0); for (let y = 0; y < h; y++) t.px(x, y, s.get(x, y)); t.shade(x, h, 0.75); } });
};
topSide('podzol_top', 'dirt', '#7c5424', 5);
topSide('mycelium_top', 'dirt', '#8a7c8c', 6);
reg('moss', (t) => { t.tone(ramp('#6a8a3a', 6, 0.36), (x, y) => fb(t.seed, x, y, 4) * 0.8 + h01(t.seed, x, y) * 0.2); });
reg('mud', (t) => { t.tone(ramp('#4b4142', 5, 0.3), (x, y) => fb(t.seed, x, y, 3)); });
reg('clay', (t) => { t.tone(ramp('#9aa1ad', 5, 0.18), (x, y) => fb(t.seed, x, y + x * 0.2, 3)); });
const sandP = (c: string): Fn => (t) => { const rp = ramp(c, 6, 0.2); t.tone(rp, (x, y) => 0.45 + Math.sin(y * 1.18 + vn(t.seed, x, y, 4) * 5) * 0.2 + (h01(t.seed, x, y) - 0.5) * 0.4, 0.1); };
reg('sand', sandP('#e0cf9c'));
reg('red_sand', sandP('#c4703a'));
reg('ash_sand', (t) => { const rp = ramp('#5e4a40', 6, 0.36); t.tone(rp, (x, y) => vn(t.seed, x, y, 8) * 0.6 + vn(t.seed + 1, x, y, 4) * 0.3, 0.3); for (let i = 0; i < 4; i++) { const x = t.r.int(14), y = t.r.int(14); t.disc(x + 1, y + 1, 1, rp[0]); t.px(x + 1, y, rp[5]); } });
const stoneCells = (c: string, n: number, mortar: number, sp = 0.4): Fn => (t) => {
  const rp = ramp(c, 7, sp), f = cells(t.seed, n);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const [k, e, ox, oy] = f(x, y);
    const b = 0.42 + (h01(t.seed, k, 3) - 0.5) * 0.34 - (ox + oy) * 0.055 + (h01(t.seed, x, y) - 0.5) * 0.12;
    t.px(x, y, e < mortar ? rp[0] : rp[Math.max(1, Math.min(6, (b * 7) | 0))]);
  }
};
reg('gravel', stoneCells('#837d7a', 22, 0.35, 0.4));
reg('cobble', stoneCells('#858990', 9, 1.0, 0.42));
reg('deep_cobble', stoneCells('#4d505c', 9, 1.0, 0.44));
const mossOn = (src: string, amt = 0.5): Fn => (t) => { t.copy(pic(src)); const rp = ramp('#6f9040', 5, 0.4); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const v = vn(991, x, y, 4) * 0.7 + vn(992, x, y, 8) * 0.3; if (v > 1 - amt) t.px(x, y, rp[Math.min(4, ((v - (1 - amt)) / amt * 3 + h01(4, x, y) * 2.4) | 0)]); } };
reg('mossy_cobble', mossOn('cobble', 0.52));
reg('mossy_stone_bricks', mossOn('stone_bricks', 0.46));
reg('sandstone', (t) => { const rp = ramp('#dcc88f', 6, 0.26); t.tone(rp, (x, y) => (y < 3 ? 0.75 : y === 3 || y === 11 ? 0.12 : y > 11 ? 0.42 : 0.55) + (vn(t.seed, x * 0.6, y * 3, 8) - 0.5) * 0.3, 0.14); });
reg('sandstone_top', (t) => { t.tone(ramp('#dfcc95', 5, 0.14), (x, y) => fb(t.seed, x, y, 3)); });
reg('sandstone_bottom', (t) => { t.tone(ramp('#cfba82', 5, 0.24), (x, y) => fb(t.seed, x, y, 4)); });
reg('chiseled_sandstone', (t) => { t.copy(pic('sandstone_top')); const d = hex('#a88f56'), l = hex('#f3e5b6'); t.rect(0, 0, 16, 1, l); t.rect(0, 15, 16, 1, d); for (let i = 0; i < 4; i++) { t.line(i * 4, 11, i * 4 + 2, 5, d); t.line(i * 4 + 1, 11, i * 4 + 3, 5, l); } t.rect(0, 3, 16, 1, d); t.rect(0, 13, 16, 1, d); });
reg('red_sandstone', (t) => { const rp = ramp('#bf6a36', 6, 0.28); t.tone(rp, (x, y) => (y < 3 ? 0.75 : y === 3 || y === 11 ? 0.12 : y > 11 ? 0.42 : 0.55) + (vn(t.seed, x * 0.6, y * 3, 8) - 0.5) * 0.3, 0.14); });
reg('red_sandstone_top', (t) => { t.tone(ramp('#c56f3a', 5, 0.14), (x, y) => fb(t.seed, x, y, 3)); });
reg('red_sandstone_bottom', (t) => { t.tone(ramp('#b0602f', 5, 0.24), (x, y) => fb(t.seed, x, y, 4)); });
const iceP = (c: string, a: number): Fn => (t) => { const rp = ramp(c, 6, 0.3); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) t.px(x, y, rp[Math.min(5, (fb(t.seed, x, y, 3) * 6) | 0)], a); for (let i = 0; i < 4; i++) { const x = t.r.int(12), y = t.r.int(12); t.line(x, y + 4, x + 4, y, rp[5], a); } };
reg('ice', iceP('#9cc6f2', 178));
reg('packed_ice', iceP('#8fb6ec', 255));
reg('blue_ice', iceP('#5f94ea', 255));
reg('magma', (t, f) => { const c = cells(hashStr('magma'), 9); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const [k, e] = c(x, y); const p = 0.6 + 0.4 * Math.sin((f / 8) * 6.283 + k); t.px(x, y, e < 1.4 ? mix(hex('#ff7a1c'), hex('#ffd45a'), p * (1.4 - e)) : mix(hex('#3b1a14'), hex('#6a2a18'), h01(3, x, y))); } });

// ---------- 鉱石 ----------
const GEM: Record<string, [string, string[]]> = {
  coal: ['#2e2e36', ['.aa.', 'abba', 'abca', '.aa.']],
  copper: ['#d97b4a', ['ab..', 'cba.', '.abc', '..a.']],
  iron: ['#dcb394', ['.abc.', 'abca.', '..ab.']],
  gold: ['#f5c93a', ['..c.', '.cba', 'cba.', '.a..']],
  thunder: ['#38d8ee', ['..c', '.cb', 'cba', '.ba', 'b..']],
  azure: ['#2f62d8', ['.c.', 'cba', 'bab', '.a.']],
  diamond: ['#7deaf0', ['.cc.', 'cbba', 'abba', '.aa.']],
  jade: ['#3fc77a', ['.c.', 'cbb', 'bba', 'baa', '.a.']],
  quartz: ['#efe7de', ['c..b', 'cb.b', '.bab', '..a.']],
  ember_gold: ['#f5c93a', ['c.b', '.ba', 'c..']],
};
const oreP = (base: string, k: string): Fn => (t) => {
  t.copy(pic(base));
  const [c, a] = GEM[k];
  const rp = ramp(c, 5, 0.52);
  const pts = [[1, 2], [9, 1], [5, 7], [12, 8], [2, 11], [9, 12]];
  const sh = hash2(5, hashStr(k), 1) % 3;
  pts.forEach((p, i) => {
    if (i === sh + 3) return;
    const ox = p[0] + (hash2(hashStr(k), i, 1) % 3) - 1, oy = p[1] + (hash2(hashStr(k), i, 2) % 3) - 1;
    const fl = hash2(hashStr(k), i, 3) & 1;
    a.forEach((row, y) => { for (let x = 0; x < row.length; x++) { const ch = row[fl ? row.length - 1 - x : x]; if (ch !== '.') { t.wpx(ox + x, oy + y, ch === 'a' ? rp[1] : ch === 'b' ? rp[2] : rp[4]); } } });
    // 影
    a.forEach((row, y) => { for (let x = 0; x < row.length; x++) { const ch = row[fl ? row.length - 1 - x : x]; const below = a[y + 1]?.[fl ? row.length - 1 - x : x]; if (ch !== '.' && (!below || below === '.')) { const g = t.get(ox + x, oy + y + 1); t.wpx(ox + x, oy + y + 1, mix(g, K, 0.35)); } } });
  });
};
for (const k of ['coal', 'copper', 'iron', 'gold', 'thunder', 'azure', 'diamond', 'jade']) { reg(k + '_ore', oreP('stone', k)); reg('deep_' + k + '_ore', oreP('deepstone', k)); }
reg('quartz_ore', oreP('scorched_rock', 'quartz'));
reg('ember_gold_ore', oreP('scorched_rock', 'ember_gold'));
reg('meteor_rock', (t) => { const rp = ramp('#3d3a42', 6, 0.4); t.tone(rp, (x, y) => fb(t.seed, x, y, 4) * 0.8 + 0.1); for (let i = 0; i < 5; i++) { const x = t.r.int(16), y = t.r.int(16); t.wpx(x, y, rp[0]); t.wpx(x + 1, y, rp[0]); t.wpx(x, y + 1, rp[5]); } });
reg('meteor_ore', (t) => { t.copy(pic('meteor_rock')); const rp = ramp('#8b7f9c', 5, 0.5); for (let i = 0; i < 6; i++) { let x = t.r.int(16), y = t.r.int(16); for (let j = 0; j < 6; j++) { t.wpx(x, y, rp[1 + t.r.int(4)]); t.r.chance(0.5) ? x++ : y++; } } });
reg('meteor_ore_top', (t) => { t.copy(pic('meteor_ore')); t.frame(1.1, 0.8); });

// ---------- 木 ----------
for (const w of WOODS) {
  reg('log_' + w.n, (t) => {
    if (w.n === 'birch') {
      t.tone(ramp(w.bark, 5, 0.16), (x, y) => fb(t.seed, x, y * 0.5, 4));
      for (let i = 0; i < 9; i++) { const y = t.r.int(16), x = t.r.int(16), n = 2 + t.r.int(4); for (let j = 0; j < n; j++) t.wpx(x + j, y, hex(j === 0 || j === n - 1 ? '#6e685e' : '#2f2b2a')); }
      return;
    }
    const rp = ramp(w.bark, 6, w.fire ? 0.42 : 0.5);
    if (w.n === 'sakura') {
      t.tone(rp, (x, y) => 0.45 + (vn(t.seed, x * 0.7, y * 2, 8) - 0.5) * 0.7);
      for (let i = 0; i < 6; i++) { const y = t.r.int(16), x = t.r.int(16); for (let j = 0; j < 3; j++) t.wpx(x + j, y, rp[5]); }
      return;
    }
    if (w.n === 'cedar') { t.tone(rp, (x, y) => ((x + (vn(t.seed, 0, y, 4) * 2 | 0)) % 4 === 0 ? 0.02 : 0.35 + h01(t.seed, x, y >> 2) * 0.5)); return; }
    t.tone(rp, (x, y) => { const c = (x + ((vn(t.seed, x, y, 4) * 3) | 0)) % 5; return c === 0 ? 0.03 : c === 1 ? 0.8 : 0.3 + h01(t.seed, x, y >> 1) * 0.4; });
    if (!w.fire) for (let i = 0; i < 10; i++) { const x = t.r.int(16), y = t.r.int(16); const g = ramp(w.leaf, 5, 0.3); t.wpx(x, y, g[4]); t.wpx(x, y + 1, g[2]); }
  });
  const ring = (t: Pic, bark: RGB[] | null) => {
    const rp = ramp(w.wood, 6, 0.3);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)) * 0.62 + Math.hypot(x - 7.5, y - 7.5) * 0.38;
      const q = (d + vn(t.seed, x, y, 4) * 0.9) % 2;
      t.px(x, y, rp[q < 0.75 ? 1 : 3 + ((h01(t.seed, x, y) * 2) | 0)]);
      if (bark && (x === 0 || y === 0 || x === 15 || y === 15)) t.px(x, y, bark[1 + ((h01(t.seed, x, y) * 3) | 0)]);
    }
  };
  reg('log_top_' + w.n, (t) => ring(t, ramp(w.bark, 6, 0.3)));
  reg('slog_top_' + w.n, (t) => { ring(t, null); t.frame(1.12, 0.86); });
  reg('slog_' + w.n, (t) => { const rp = ramp(w.wood, 6, 0.24); t.tone(rp, (x, y) => 0.25 + vn(t.seed, x * 2, y * 0.4, 8) * 0.55); });
  reg('planks_' + w.n, (t) => plank(t, w.plank));
  reg('door_' + w.n, (t) => door(t, w.plank, false, WOODS.indexOf(w)));
  reg('door_top_' + w.n, (t) => door(t, w.plank, true, WOODS.indexOf(w)));
  reg('trapdoor_' + w.n, (t) => trap(t, w.plank, WOODS.indexOf(w)));
  reg('leaves_' + w.n, (t) => leaves(t, w));
  reg(w.n + '_sapling', (t) => {
    const g = ramp(w.tint ? '#5f9a35' : w.leaf, 5, 0.42), b = ramp(w.bark, 4, 0.3);
    if (!w.fire) { t.line(7, 15, 7, 8, b[2]); t.line(8, 15, 8, 9, b[1]); t.disc(7.5, 6, 3.2, g[2]); t.disc(7, 5, 1.6, g[3]); t.px(9, 4, g[4]); t.px(5, 6, g[4]); return; }
    t.line(7, 15, 7, 7, b[1]); t.line(8, 15, 8, 9, b[2]);
    if (w.n === 'cedar') { for (let i = 0; i < 5; i++) { const y = 2 + i * 2.4; for (let x = -i * 0.9 - 1; x <= i * 0.9 + 1; x++) { t.px(7.5 + x, y, g[2 + (i & 1)]); t.px(7.5 + x, y + 1, g[1]); } } t.px(7, 1, g[4]); return; }
    for (const [x, y, r] of [[7, 4, 2.6], [4, 7, 2.1], [11, 6, 2.1], [8, 7, 1.8]]) { t.disc(x, y, r, g[1]); t.disc(x - 0.5, y - 0.6, r - 0.9, g[3]); t.px(x - 1, y - 1, g[4]); }
  });
}
function plank(t: Pic, c: string) {
  const rp = ramp(c, 6, 0.32);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const b = y >> 2, ly = y & 3;
    const joint = (b * 7 + 3) % 16;
    let v = 0.42 + (h01(t.seed, b, 7) - 0.5) * 0.22 + (vn(t.seed + b * 9, x * 0.7, ly * 4, 8) - 0.5) * 0.42;
    if (ly === 3) v = 0.05; else if (ly === 0) v += 0.16;
    if (x === joint) v = 0.08;
    t.px(x, y, rp[Math.max(0, Math.min(5, (v * 6) | 0))]);
    if (ly === 1 && (x === (joint + 2) % 16 || x === (joint + 14) % 16)) t.px(x, y, rp[0]);
  }
}
reg('planks_bamboo', (t) => { const rp = ramp('#d6b95a', 6, 0.34); t.tone(rp, (x, y) => (x % 4 === 3 ? 0.05 : x % 4 === 0 ? 0.85 : 0.45) + (y === ((x >> 2) * 5 + 3) % 16 ? -0.4 : 0) + (h01(t.seed, x >> 2, y) - 0.5) * 0.12, 0.05); });
function door(t: Pic, c: string, top: boolean, v: number) {
  const rp = ramp(c, 6, 0.4), ir = hex('#d9a441');
  t.tone(rp, (x, y) => 0.45 + (vn(t.seed, x * 2, y * 0.4, 8) - 0.5) * 0.3, 0.05);
  t.rect(0, 0, 1, 16, rp[1]); t.rect(15, 0, 1, 16, rp[0]);
  for (let y = 0; y < 16; y++) { t.px(1, y, rp[4]); t.px(14, y, rp[1]); }
  if (top) { t.rect(0, 0, 16, 1, rp[1]); t.rect(1, 1, 14, 1, rp[4]); } else { t.rect(0, 15, 16, 1, rp[0]); t.rect(1, 14, 14, 1, rp[1]); }
  const k = v % 5;
  if (top) {
    if (k === 0) { for (let y = 3; y < 12; y++) for (let x = 3; x < 13; x++) if (x % 3 !== 2 && y % 4 !== 2) t.px(x, y, W, 0); else t.px(x, y, rp[1]); }
    else if (k === 1) { t.disc(7.5, 7, 4.2, rp[1]); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if ((x - 7.5) ** 2 + (y - 7) ** 2 < 11 && x !== 7 && x !== 8) t.px(x, y, W, 0); }
    else if (k === 2) { for (const x of [3, 6, 9, 12]) t.rect(x, 3, 1, 10, W, 0); }
    else if (k === 3) { t.rect(3, 3, 10, 6, rp[1]); for (let x = 4; x < 12; x++) for (let y = 4; y < 8; y++) if (x !== 7 && x !== 8) t.px(x, y, W, 0); }
    else { for (let y = 3; y < 13; y++) for (let x = 3; x < 13; x++) if ((x + y) % 4 !== 0 && (x - y + 16) % 4 !== 0) t.px(x, y, W, 0); else t.px(x, y, rp[1]); }
    t.rect(12, 14, 2, 2, ir);
  } else {
    t.rect(3, 3, 10, 9, rp[1]); t.rect(4, 4, 9, 8, rp[4]); t.rect(4, 4, 8, 7, rp[3]);
    if (k === 1 || k === 3) t.rect(7, 4, 1, 7, rp[1]);
    if (k === 2) for (let y = 5; y < 11; y += 2) t.rect(4, y, 8, 1, rp[1]);
    t.rect(12, 0, 2, 2, mix(ir, K, 0.35));
  }
}
function trap(t: Pic, c: string, v: number) {
  const rp = ramp(c, 6, 0.4);
  t.tone(rp, (x, y) => 0.45 + (vn(t.seed, x * 0.5, y * 2, 8) - 0.5) * 0.3, 0.05);
  t.frame(1.2, 0.6);
  t.rect(3, 3, 10, 10, rp[1]);
  for (let y = 4; y < 12; y++) for (let x = 4; x < 12; x++) { const hole = v % 3 === 0 ? (x & 3) < 3 && (y & 3) < 3 : v % 3 === 1 ? (x + y) % 3 !== 0 : x % 2 === 0; t.px(x, y, hole ? W : rp[2], hole ? 0 : 255); }
  t.rect(7, 0, 2, 2, hex('#6a6a72')); t.rect(7, 14, 2, 2, hex('#6a6a72'));
}
function leaves(t: Pic, w: (typeof WOODS)[number]) {
  if (!w.fire) { const rp = ramp(w.leaf, 6, 0.42); t.tone(rp, (x, y) => fb(t.seed, x, y, 4) * 0.9 + 0.05, 0.2); for (let i = 0; i < 6; i++) t.wpx(t.r.int(16), t.r.int(16), rp[5]); return; }
  const rp = w.tint ? [[120, 126, 116], [156, 162, 150], [190, 196, 182], [222, 228, 212], [250, 254, 238]] as RGB[] : ramp(w.leaf, 5, w.n === 'sakura' ? 0.3 : 0.44);
  // 葉のかたまりを重ねて描く
  t.fill(rp[0], 0);
  const n = w.n === 'cedar' ? 46 : 40;
  for (let i = 0; i < n; i++) {
    const x = t.r.int(16), y = t.r.int(16), k = i < n * 0.35 ? 0 : i < n * 0.7 ? 1 : 2;
    if (w.n === 'cedar') { t.wpx(x, y, rp[k + 1]); t.wpx(x + 1, y + 1, rp[k]); t.wpx(x - 1, y + 1, rp[k]); t.wpx(x, y + 1, rp[k]); if (k === 2) t.wpx(x, y - 1, rp[4]); }
    else if (w.n === 'maple') { for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1]]) t.wpx(x + a, y + b, rp[k]); t.wpx(x, y, rp[k + 1]); if (k === 2) t.wpx(x, y - 1, rp[4]); }
    else if (w.n === 'sakura') { for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) t.wpx(x + a, y + b, rp[k + 1]); if (k === 2) { t.wpx(x, y, rp[4]); t.wpx(x + 1, y + 1, hex('#e57ba1')); } }
    else { for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1], [2, 1]]) t.wpx(x + a, y + b, rp[k + ((a + b) & 1 ? 0 : 1)]); if (k === 2) t.wpx(x, y, rp[4]); }
  }
}
// ---------- レンガ・瓦 ----------
const brickP = (c: string, bw: number, bh: number, mortar: string | null, sp = 0.36): Fn => (t) => {
  const rp = ramp(c, 6, sp), m = mortar ? ramp(mortar, 3, 0.2) : null;
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const row = (y / bh) | 0, off = row & 1 ? bw >> 1 : 0, xx = (x + off) % 16, col = (xx / bw) | 0, lx = xx % bw, ly = y % bh;
    if (lx === bw - 1 || ly === bh - 1) t.px(x, y, m ? m[(h01(t.seed, x, y) * 3) | 0] : rp[0]);
    else {
      let v = 0.46 + (h01(t.seed, row * 9 + col, 1) - 0.5) * 0.3 + (vn(t.seed, x, y, 8) - 0.5) * 0.3;
      if (ly === 0 || lx === 0) v += 0.2;
      if (ly === bh - 2 || lx === bw - 2) v -= 0.14;
      t.px(x, y, rp[Math.max(1, Math.min(5, (v * 6) | 0))]);
    }
  }
};
reg('stone_bricks', brickP('#84888e', 8, 8, null, 0.36));
reg('cracked_stone_bricks', (t) => { t.copy(pic('stone_bricks')); const d = hex('#3c3e46'); for (const [x, y] of [[2, 1], [10, 9], [5, 10], [12, 2]]) { let a = x, b = y; for (let i = 0; i < 6; i++) { t.wpx(a, b, d); t.r.chance(0.5) ? a++ : b++; } } });
reg('chiseled_stone_bricks', (t) => { t.copy(pic('smooth_stone')); const d = hex('#4e5158'), l = hex('#c0c3c6'); t.frame(1.1, 0.7); for (let i = 3; i < 13; i++) { t.px(i, 3, d); t.px(3, i, d); t.px(12, i, l); t.px(i, 12, l); } t.disc(7.5, 7.5, 2.4, d); t.disc(7.5, 7.5, 1.2, l); });
reg('polished_deepstone', (t) => { t.copy(pic('deepstone')); t.frame(1.2, 0.6); });
reg('deep_bricks', brickP('#50535f', 8, 8, null, 0.44));
reg('deep_tiles', brickP('#454853', 8, 4, null, 0.42));
reg('chiseled_deepstone', (t) => { t.copy(pic('polished_deepstone')); const l = hex('#7c8090'), d = hex('#24252e'); t.rect(4, 4, 8, 8, d); t.rect(5, 5, 6, 6, l); t.rect(6, 6, 4, 4, d); });
reg('bricks', brickP('#a5533f', 8, 4, '#b9aea0', 0.36));
reg('mud_bricks', brickP('#93735a', 8, 4, '#6f5644', 0.26));
reg('quartz_block', (t) => { t.tone(ramp('#ebe5dc', 5, 0.1), (x, y) => fb(t.seed, x, y, 3)); t.frame(1.2, 0.93); });
reg('quartz_bricks', brickP('#ebe5dc', 8, 8, '#cfc7bb', 0.12));
reg('quartz_pillar', (t) => t.tone(ramp('#ebe5dc', 5, 0.18), (x) => (x % 4 === 0 ? 0.1 : x % 4 === 1 ? 0.95 : 0.6)));
reg('quartz_pillar_top', (t) => { t.copy(pic('quartz_block')); const d = hex('#c9c0b3'); for (let i = 3; i < 13; i++) { t.px(i, 3, d); t.px(i, 12, d); t.px(3, i, d); t.px(12, i, d); } t.rect(6, 6, 4, 4, d); });
reg('ryugu_stone', (t) => { const c = cells(t.seed, 8); const rp = ramp('#5b9f95', 6, 0.36); t.tone(rp, (x, y) => { const [k, e] = c(x, y); return e < 0.9 ? 0.1 : 0.35 + h01(t.seed, k, 1) * 0.5; }); });
reg('ryugu_bricks', brickP('#6bb3a6', 8, 8, '#3b7a74', 0.3));
reg('dark_ryugu', (t) => { t.tone(ramp('#2f5f5c', 5, 0.36), (x, y) => ((x >> 2) + (y >> 2)) % 2 ? 0.65 : 0.35); });
reg('namako', (t) => { const bk = ramp('#33353f', 5, 0.36), w = ramp('#eceae2', 4, 0.14); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const a = (x + y) % 16, b = (x - y + 32) % 16; const m = Math.min(a, 16 - a), n = Math.min(b, 16 - b); t.px(x, y, m < 2 || n < 2 ? w[m < 1 || n < 1 ? 3 : 2] : bk[1 + ((fb(t.seed, x, y, 4) * 4) | 0)]); } });
const kawara = (c: string): Fn => (t) => {
  const rp = ramp(c, 7, 0.5);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const row = y >> 3, ly = y & 7, lx = (x + row * 4) & 7;
    const curve = Math.cos(((lx - 3.5) / 4) * 1.5);
    let v = 0.2 + curve * 0.55 - ly * 0.03;
    if (ly === 7) v = 0.02; else if (ly === 0) v += 0.22;
    if (lx === 0) v = 0.08;
    t.px(x, y, rp[Math.max(0, Math.min(6, ((v + (h01(t.seed, x, y) - 0.5) * 0.08) * 7) | 0))]);
  }
};
reg('kawara', kawara('#4e535f'));
reg('blue_kawara', kawara('#2f5f8f'));
reg('red_kawara', kawara('#a3462f'));
// ---------- 灼熱界・星界 ----------
reg('scorched_rock', (t) => { const rp = ramp('#7a3432', 6, 0.42); t.tone(rp, (x, y) => vn(t.seed, x, y, 8) * 0.6 + vn(t.seed + 1, x, y, 4) * 0.3, 0.25); });
reg('scorched_bricks', brickP('#472228', 8, 4, null, 0.42));
reg('red_scorched_bricks', brickP('#7c1f24', 8, 4, null, 0.42));
const nyl = (n: string, c: string) => { reg(n, (t) => t.tone(ramp(c, 6, 0.42), (x, y) => fb(t.seed, x, y, 4) * 0.85 + 0.05, 0.3)); reg(n + '_side', (t) => { t.copy(pic('scorched_rock')); const s = pic(n); for (let x = 0; x < 16; x++) { const h = 2 + ((h01(9, x, 1) * 4) | 0); for (let y = 0; y < h; y++) t.px(x, y, s.get(x, y)); } }); };
nyl('ember_nylium', '#c2362c');
nyl('azure_nylium', '#2a9c90');
reg('blackstone', (t) => { const rp = ramp('#302c36', 6, 0.36); t.tone(rp, (x, y) => vn(t.seed, x * 0.7, y * 1.6, 8) * 0.7 + 0.1, 0.2); });
reg('blackstone_bricks', brickP('#35313c', 8, 8, null, 0.42));
reg('star_stone', (t) => { const rp = ramp('#6a6ea8', 6, 0.34); const c = cells(t.seed, 8); t.tone(rp, (x, y) => { const [, e] = c(x, y); return (e < 0.8 ? 0.15 : 0.45) + vn(t.seed, x, y, 8) * 0.35; }); for (let i = 0; i < 5; i++) t.wpx(t.r.int(16), t.r.int(16), hex('#e9e6ff')); });
reg('star_bricks', brickP('#7a7eb8', 8, 8, '#4b4e86', 0.3));
reg('starlit_block', (t) => { t.tone(ramp('#a07ac2', 5, 0.26), (x, y) => ((x >> 3) + (y >> 3)) % 2 ? 0.6 : 0.4 + (vn(t.seed, x, y, 8) - 0.5) * 0.2); t.frame(1.15, 0.8); });
reg('starlit_pillar', (t) => t.tone(ramp('#a07ac2', 5, 0.3), (x) => (x % 5 === 0 ? 0.08 : x % 5 === 1 ? 0.95 : 0.55)));
reg('starlit_pillar_top', (t) => { t.copy(pic('starlit_block')); t.rect(4, 4, 8, 8, hex('#7d5a9e')); t.rect(5, 5, 6, 6, hex('#c4a0e2')); });
// ---------- 植物 ----------
const blades = (t: Pic, rp: RGB[], n: number, hmin: number, hmax: number, base = 15) => { for (let i = 0; i < n; i++) { const x = 1 + t.r.int(14), h = t.r.range(hmin, hmax), lean = t.r.range(-2, 2), c = t.r.int(rp.length - 1); for (let j = 0; j < h; j++) { const q = j / h; t.px(Math.round(x + lean * q * q), base - j, q > 0.8 ? rp[rp.length - 1] : rp[Math.min(rp.length - 1, c + (q > 0.5 ? 1 : 0))]); } } };
reg('tall_grass', (t) => blades(t, GR.slice(0, 5), 15, 5, 12));
reg('fern', (t) => { const rp = GR; for (const [l, h] of [[-1, 11], [0, 14], [1, 11]]) { for (let j = 0; j < h; j++) { const x = 7.5 + l * j * 0.42, y = 15 - j; t.px(x, y, rp[1]); if (j > 2 && j % 2 === 0) { const w = Math.min(3, (h - j) * 0.5); for (let k = 1; k <= w; k++) { t.px(x - k, y + (k > 1 ? 0 : -1) + 0, rp[3]); t.px(x + k, y - 1, rp[4]); } } } } });
reg('dead_bush', (t) => { const rp = ramp('#8a6236', 4, 0.36); for (const [x, y] of [[2, 4], [5, 2], [8, 1], [11, 3], [13, 6], [3, 8], [12, 9]]) t.line(7, 15, x, y, rp[1 + ((x * y) % 3)]); });
reg('double_grass_bottom', (t) => blades(t, GR.slice(0, 5), 20, 12, 17));
reg('double_grass_top', (t) => blades(t, GR.slice(1, 6), 13, 5, 14));
const stem = (t: Pic, top: number, x = 7, leaves = true) => { const g = ramp('#4f8a34', 4, 0.36); for (let y = top; y < 16; y++) t.px(x, y, g[y & 1 ? 1 : 2]); if (leaves) { t.px(x + 1, 13, g[2]); t.px(x + 2, 12, g[3]); t.px(x - 1, 12, g[1]); t.px(x - 2, 11, g[2]); } };
const flower = (n: string, c: string, art: string[], y = 3, center = '#f4c742') => reg(n, (t) => { stem(t, y + art.length - 2); const rp = ramp(c, 4, 0.4); t.art(art, { a: rp[0], b: rp[1], c: rp[2], d: rp[3], o: hex(center) }, 7 - (art[0].length >> 1), y); });
flower('dandelion', '#f7c92e', ['.cdc.', 'cdodc', 'bcccb', '.bbb.'], 6, '#ffe98a');
flower('poppy', '#e0402f', ['.cc.dc', 'cddcdc', 'bcoocb', '.bccb.'], 5, '#2a1a1e');
flower('cornflower', '#4a6ae0', ['d.c.d', '.cdc.', 'cbobc', '.cbc.', 'd.b.d'], 4, '#8a4fc0');
reg('lily_bell', (t) => { const g = ramp('#4f8a34', 4, 0.36); for (let i = 0; i < 9; i++) t.px(5 + i * 0.5, 15 - i, g[1]); t.line(9, 6, 12, 5, g[1]); for (const [x, y] of [[7, 5], [10, 6], [12, 7]]) { t.rect(x, y, 2, 2, hex('#fbfbf4')); t.px(x, y + 2, hex('#dfe4ea')); t.px(x + 1, y + 2, W); } t.line(3, 15, 1, 8, g[2]); t.line(4, 15, 3, 7, g[3]); });
reg('higanbana', (t) => { const g = ramp('#4f8a34', 4, 0.36), r = ramp('#e02c2c', 4, 0.4); for (let y = 7; y < 16; y++) t.px(7, y, g[2]); for (const [x, y] of [[1, 5], [2, 2], [5, 0], [9, 0], [12, 2], [13, 5], [3, 8], [11, 8]]) { t.line(7, 6, x, y, r[1]); t.px(x, y, r[3]); } t.disc(7, 5, 1.6, r[2]); t.px(6, 4, r[3]); t.px(3, 4, hex('#ffc9a0')); t.px(11, 3, hex('#ffc9a0')); });
flower('kikyo', '#6a4fc4', ['c...c', '.cdc.', 'cdodc', '.cdc.', 'b.c.b'], 4, '#f2f0ff');
flower('cosmos', '#ea7fae', ['.c.c.', 'cdcdc', '.cod.', 'cdcdc', '.b.b.'], 4);
flower('tulip', '#f0832a', ['c.d.c', 'ccdcc', 'bcdcb', 'bcccb', '.bbb.'], 4);
reg('hydrangea', (t) => { stem(t, 9); const g = ramp('#4f8a34', 4, 0.36); t.disc(4, 11, 2, g[2]); t.disc(11, 11, 2, g[1]); const p = ['#6f9fe8', '#8f7fe0', '#c08ae0', '#9fc4f4']; for (let i = 0; i < 42; i++) { const a = t.r.next() * 6.28, r = t.r.next() * 4.6; const x = 7.5 + Math.cos(a) * r, y = 6 + Math.sin(a) * r * 0.85; t.px(x, y, hex(p[t.r.int(4)])); } });
reg('sunflower_bottom', (t) => { stem(t, 0); const g = ramp('#4f8a34', 4, 0.36); t.disc(3, 6, 2, g[2]); t.disc(11, 9, 2.2, g[1]); t.line(7, 8, 4, 6, g[1]); t.line(7, 11, 10, 9, g[2]); });
reg('sunflower_top', (t) => { stem(t, 8, 7, false); for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.283; t.line(7.5 + Math.cos(a) * 3, 6 + Math.sin(a) * 3, 7.5 + Math.cos(a) * 6, 6 + Math.sin(a) * 5.6, hex(i & 1 ? '#f7b91e' : '#ffd84a')); } t.disc(7.5, 6, 3, hex('#6b3f1e')); for (let i = 0; i < 6; i++) t.px(6 + t.r.int(4), 4 + t.r.int(4), hex('#9a6530')); });
reg('susuki_bottom', (t) => blades(t, ramp('#a8a04a', 5, 0.36), 16, 11, 17));
reg('susuki_top', (t) => { const g = ramp('#a8a04a', 4, 0.36), w = ramp('#eadfbd', 4, 0.2); for (const [x, l] of [[3, -2], [6, 0], [9, 2], [12, 3]]) { t.line(x, 15, x + l * 0.3, 8, g[2]); for (let j = 0; j < 8; j++) { t.px(x + l * (0.3 + j * 0.09), 8 - j, w[2]); t.px(x + l * (0.3 + j * 0.09) + (j & 1 ? 1 : -1), 8 - j, w[1 + (j & 1) * 2]); } } });
reg('rose_bush_bottom', (t) => { const g = ramp('#3f7a30', 5, 0.42); for (let i = 0; i < 34; i++) t.px(2 + t.r.int(12), t.r.int(16), g[t.r.int(5)]); for (let y = 0; y < 16; y++) t.px(7, y, g[0]); for (const [x, y] of [[4, 4], [11, 8], [5, 11]]) { t.disc(x, y, 1.4, hex('#c9283a')); t.px(x, y, hex('#ff7484')); } });
reg('rose_bush_top', (t) => { const g = ramp('#3f7a30', 5, 0.42); for (let i = 0; i < 30; i++) t.px(3 + t.r.int(10), 5 + t.r.int(11), g[t.r.int(5)]); for (const [x, y] of [[7, 3], [4, 7], [11, 7], [8, 11]]) { t.disc(x, y, 1.7, hex('#c9283a')); t.px(x, y - 1, hex('#ff7484')); t.px(x + 1, y, hex('#8f1526')); } });
const shroom = (n: string, c: string, dots: string | null) => reg(n, (t) => { const rp = ramp(c, 5, 0.4), s = ramp('#e9dfc8', 3, 0.24); t.rect(7, 9, 2, 7, s[1]); t.rect(7, 9, 1, 7, s[2]); t.disc(7.5, 7.5, 4, rp[2]); t.rect(2, 9, 12, 4, W, 0); t.rect(7, 9, 2, 7, s[1]); t.rect(7, 9, 1, 7, s[2]); t.rect(4, 8, 8, 1, rp[0]); t.disc(6, 6, 1.4, rp[4]); if (dots) for (const [x, y] of [[5, 7], [9, 5], [10, 7], [7, 4]]) t.px(x, y, hex(dots)); });
shroom('red_mushroom', '#d23a2e', '#fff4e4');
shroom('brown_mushroom', '#9a6b48', null);
shroom('glow_mushroom', '#38c9b4', '#d8fff4');
reg('star_fruit', (t) => { const f = ramp('#b86ae0', 5, 0.42), v = ramp('#7a6ab0', 3, 0.3); t.line(8, 0, 8, 3, v[1]); t.line(8, 3, 4, 6, v[1]); t.line(8, 3, 11, 5, v[2]); t.line(8, 3, 8, 9, v[0]); for (const [x, y, r] of [[4, 8.5, 2.3], [11.5, 7.5, 2.3], [8, 12, 2.6]]) { t.disc(x, y, r, f[1]); t.disc(x - 0.5, y - 0.6, r - 0.8, f[3]); t.px(x - 1, y - 1, f[4]); t.px(x, y + 1, hex('#ffe9a0')); } });
reg('red_mushroom_block', (t) => { t.tone(ramp('#c8372c', 5, 0.3), (x, y) => fb(t.seed, x, y, 3)); for (const [x, y, r] of [[4, 4, 2], [12, 9, 2.4], [5, 12, 1.5], [12, 2, 1.2]]) { t.disc(x, y, r, hex('#f3e9d8')); } });
reg('brown_mushroom_block', (t) => t.tone(ramp('#9a7050', 5, 0.26), (x, y) => fb(t.seed, x, y, 3)));
reg('mushroom_stem', (t) => t.tone(ramp('#d8cdb6', 5, 0.18), (x, y) => vn(t.seed, x * 2, y * 0.5, 8)));
reg('sugar_cane', (t) => { const g = ramp('#8fbf5a', 5, 0.42); for (const x of [3, 7, 12]) for (let y = 0; y < 16; y++) { t.px(x, y, g[y % 5 === 0 ? 0 : 3]); t.px(x + 1, y, g[y % 5 === 0 ? 1 : 2]); } for (const [x, y, d] of [[5, 3, 1], [9, 8, 1], [2, 10, -1], [6, 12, -1], [11, 5, -1]]) { t.px(x, y, g[4]); t.px(x + d, y - 1, g[3]); } });
reg('bamboo_stalk', (t) => { const g = ramp('#7fae3e', 6, 0.44); t.tone(g, (x, y) => 0.25 + ((x % 4) / 4) * 0.5 + (y % 8 === 0 ? -0.35 : y % 8 === 1 ? 0.25 : 0), 0.06); });
const bl = (n: string, k: number): void => { reg(n, (t) => { const g = ramp('#6ea83a', 5, 0.42); for (let i = 0; i < k; i++) { const x = 2 + t.r.int(12), y = 1 + t.r.int(11), d = x < 8 ? -1 : 1; for (let j = 0; j < 4; j++) { t.px(x + d * j, y + (j >> 1), g[4 - (j >> 1)]); t.px(x + d * j, y + 1 + (j >> 1), g[1 + (j & 1)]); } } }); };
bl('bamboo_leaf_s', 5); bl('bamboo_leaf_l', 12);
reg('bamboo_item', (t) => { const g = ramp('#7fae3e', 5, 0.44); for (let y = 0; y < 16; y++) { t.px(7, y, g[y % 5 === 0 ? 0 : 4]); t.px(8, y, g[y % 5 === 0 ? 0 : 2]); } t.line(9, 5, 13, 3, g[3]); t.line(6, 9, 2, 7, g[3]); t.line(9, 12, 12, 11, g[2]); });
reg('cactus', (t) => { const g = ramp('#4f8f3e', 6, 0.42); t.tone(g, (x) => (x % 4 === 0 ? 0.08 : x % 4 === 2 ? 0.85 : 0.5), 0.14); for (let i = 0; i < 9; i++) t.px(((i * 5) % 4) * 4 + 2, (i * 7) % 16, hex('#f4efc9')); });
reg('cactus_top', (t) => { const g = ramp('#4f8f3e', 6, 0.36); t.tone(g, (x, y) => { const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)); return d > 6.5 ? 0.15 : d % 3 < 1 ? 0.4 : 0.7; }); });
reg('vine', (t) => { for (let i = 0; i < 6; i++) { let x = t.r.int(16); for (let y = 0; y < 16; y++) { if (t.r.chance(0.12)) continue; t.wpx(x, y, GR[t.r.int(3)]); if (t.r.chance(0.55)) t.wpx(x + (t.r.chance(0.5) ? 1 : -1), y, GR[2 + t.r.int(3)]); if (t.r.chance(0.25)) x += t.r.chance(0.5) ? 1 : -1; } } });
reg('glow_lichen', (t) => { const g = ramp('#6fd0b0', 5, 0.42); for (let i = 0; i < 44; i++) { const x = t.r.int(16), y = t.r.int(16); if (vn(3, x, y, 4) > 0.42) t.px(x, y, g[t.r.int(5)]); } });
const pad = (t: Pic, rp: RGB[]) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const dx = x - 7.5, dy = y - 7.5, d = Math.hypot(dx, dy); if (d < 7 && !(Math.abs(dx) < dy * 0.5 && dy > 0)) t.px(x, y, d > 6 ? rp[1] : (Math.atan2(dy, dx) * 4) % 1 < 0.2 ? rp[2] : rp[3]); } };
reg('lily_pad', (t) => pad(t, GR));
reg('lotus_leaf', (t) => pad(t, ramp('#4f9a4a', 6, 0.36)));
reg('lotus_flower', (t) => { const p = ramp('#f08ab8', 5, 0.42); for (const [x, y] of [[2, 9], [4, 6], [7, 4], [11, 6], [13, 9]]) { t.line(7, 12, x, y, p[2]); t.line(8, 12, x + 1, y + 1, p[3]); t.px(x, y, p[4]); } t.disc(7.5, 11, 3, p[2]); t.disc(7.5, 10, 2, p[4]); t.px(7, 9, hex('#ffd84a')); t.px(8, 10, hex('#ffd84a')); });
reg('seagrass', (t) => blades(t, ramp('#3f8f4a', 5, 0.42), 12, 7, 15));
reg('kelp', (t) => { const g = ramp('#5f7f2e', 5, 0.42); for (let y = 3; y < 16; y++) t.px(7 + Math.round(Math.sin(y * 0.8)), y, g[2]); for (let i = 0; i < 5; i++) { const y = 4 + i * 2.6; t.line(7, y, i & 1 ? 3 : 12, y - 2, g[3]); t.line(7, y + 1, i & 1 ? 4 : 11, y - 1, g[1]); } });
reg('kelp_body', (t) => { const g = ramp('#5f7f2e', 5, 0.42); for (let y = 0; y < 16; y++) t.px(7 + Math.round(Math.sin(y * 0.785)), y, g[2]); for (let i = 0; i < 6; i++) { const y = 2 + i * 2.7; t.line(7, y, i & 1 ? 2 : 13, y - 2, g[3]); t.line(7, y + 1, i & 1 ? 3 : 12, y - 1, g[1]); } });
for (const [n, c] of [['tube', '#3f62d8'], ['brain', '#dc6aa8'], ['bubble', '#a63ac0'], ['fire', '#d8343c'], ['horn', '#e2cf3c']]) {
  reg('coral_' + n, (t) => { const rp = ramp(c, 6, 0.4), f = cells(t.seed, 11); t.tone(rp, (x, y) => { const [, e, ox, oy] = f(x, y); return e < 0.9 ? 0.12 : 0.55 - (ox + oy) * 0.06; }); });
  reg('coral_fan_' + n, (t) => { const rp = ramp(c, 5, 0.4); for (let i = -4; i <= 4; i++) { t.line(7.5, 15, 7.5 + i * 1.7, 4 + Math.abs(i) * 0.8, rp[1 + (Math.abs(i) % 3)]); t.px(7.5 + i * 1.7, 4 + Math.abs(i) * 0.8, rp[4]); } t.line(3, 9, 12, 9, rp[2]); });
}
reg('melon', (t) => t.tone(ramp('#5f9a34', 6, 0.44), (x, y) => { const q = (x + ((vn(t.seed, x, y, 4) * 2) | 0)) % 5; return q < 2 ? 0.15 : 0.65 + vn(t.seed, x, y, 8) * 0.2; }));
reg('melon_top', (t) => { t.tone(ramp('#5f9a34', 6, 0.4), (x, y) => { const a = Math.atan2(y - 7.5, x - 7.5); return Math.sin(a * 6) > 0.2 ? 0.2 : 0.7; }); t.rect(7, 7, 2, 2, hex('#6d5a2e')); });
reg('pumpkin', (t) => t.tone(ramp('#dc7f22', 6, 0.42), (x, y) => (x % 5 === 0 ? 0.08 : x % 5 === 2 ? 0.82 : 0.5) + (vn(t.seed, x, y, 8) - 0.5) * 0.2));
reg('pumpkin_top', (t) => { t.tone(ramp('#dc7f22', 6, 0.4), (x, y) => { const a = Math.atan2(y - 7.5, x - 7.5); return Math.sin(a * 7) > 0.4 ? 0.2 : 0.6; }); t.rect(6, 6, 4, 4, hex('#6f8a36')); t.rect(7, 7, 2, 2, hex('#4c6424')); });
const face = (lit: boolean): Fn => (t) => { t.copy(pic('pumpkin')); const c = lit ? hex('#ffe27a') : hex('#3b1c10'), c2 = lit ? hex('#ffb52e') : hex('#24100c'); t.art(['cc....cc', 'cccc..cc', '........', '........', 'c.c..c.c', 'cddddddc', '.cddddc.'].map((s) => s), { c, d: c2 }, 4, 4); };
reg('pumpkin_face', face(false)); reg('pumpkin_lit', face(true));
reg('hay', (t) => { t.tone(ramp('#d9b640', 6, 0.38), (x, y) => vn(t.seed, x * 0.6, y * 3, 8) * 0.8 + 0.1); for (const y of [3, 12]) { t.rect(0, y, 16, 1, hex('#8a5a26')); t.rect(0, y + 1, 16, 1, hex('#b97a34')); } });
reg('hay_top', (t) => { t.tone(ramp('#d9b640', 6, 0.38), (x, y) => { const d = Math.hypot(x - 7.5, y - 7.5); return (d % 2.4) / 2.4 * 0.7 + h01(t.seed, x, y) * 0.3; }); });
reg('cobweb', (t) => { const c = hex('#eef0f2'); for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; t.line(7.5, 7.5, 7.5 + Math.cos(a) * 8, 7.5 + Math.sin(a) * 8, c); } for (const r of [3, 5.4, 7.4]) for (let a = 0; a < 6.28; a += 0.16) if (t.r.chance(0.85)) t.px(7.5 + Math.cos(a) * r, 7.5 + Math.sin(a) * r, hex('#d5d9de')); });
const ffv = (lit: boolean): Fn => (t) => { const g = ramp('#5f8f34', 5, 0.42); for (const x0 of [4, 8, 11]) { let x = x0; for (let y = 0; y < 16; y++) { t.px(x, y, g[1 + (y & 1)]); if (t.r.chance(0.6)) t.px(x + (y & 1 ? 1 : -1), y, g[3]); if (t.r.chance(0.2)) x += t.r.chance(0.5) ? 1 : -1; } } if (lit) for (const [x, y] of [[5, 6], [9, 11], [11, 4]]) { t.disc(x, y, 1.3, hex('#ffcf4a')); t.px(x, y, hex('#fff6c0')); } };
reg('firefly_vine', ffv(false)); reg('firefly_vine_lit', ffv(true));
reg('dripstone', (t) => t.tone(ramp('#8d6b58', 6, 0.36), (x, y) => vn(t.seed, x, y * 2, 8) * 0.6 + 0.2));
const drip = (w0: number, w1: number): Fn => (t) => { const rp = ramp('#957260', 5, 0.4); for (let y = 0; y < 16; y++) { const w = w0 + ((w1 - w0) * y) / 15; for (let x = -w; x <= w; x++) t.px(7.5 + x, y, rp[Math.min(4, Math.max(0, 3 - Math.round((x / (w + 0.5)) * 1.6) + ((y & 3) === 0 ? -1 : 0)))]); } };
reg('dripstone_tip', drip(0.4, 3)); reg('dripstone_mid', drip(3, 4.5)); reg('dripstone_base', drip(4.5, 6.5));
reg('amethyst', (t) => { const rp = ramp('#8a5cc8', 7, 0.46), f = cells(t.seed, 10); t.tone(rp, (x, y) => { const [k, e, ox, oy] = f(x, y); return e < 0.6 ? 0.9 : 0.2 + h01(t.seed, k, 2) * 0.4 - (ox - oy) * 0.06; }); });
reg('amethyst_cluster', (t) => { const rp = ramp('#a87ae0', 6, 0.46); for (const [x, h, w] of [[3, 7, 1], [6, 12, 2], [10, 9, 1.6], [12, 6, 1]]) for (let j = 0; j < h; j++) { const ww = j > h - 3 ? w * ((h - j) / 3) : w; for (let i = -ww; i <= ww; i++) t.px(x + i, 15 - j, rp[Math.min(5, Math.max(0, Math.round(3 - i)))]); } });
reg('sponge', (t) => { t.tone(ramp('#d8c04a', 5, 0.3), (x, y) => fb(t.seed, x, y, 4)); for (let i = 0; i < 14; i++) t.wpx(t.r.int(16), t.r.int(16), hex('#8f7a22')); for (const [x, y] of [[3, 4], [10, 2], [12, 10], [5, 11]]) t.disc(x, y, 1.2, hex('#8f7a22')); });
reg('wet_sponge', (t) => { t.copy(pic('sponge')); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) t.px(x, y, mix(t.get(x, y), hex('#4f7a5e'), 0.45)); });
reg('jelly_block', (t) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const e = x < 1 || y < 1 || x > 14 || y > 14, i = x > 3 && x < 12 && y > 3 && y < 12; t.px(x, y, e ? hex('#5fcfa0') : i ? hex('#48b88c') : hex('#74dcb0'), e ? 215 : i ? 235 : 150); } t.rect(2, 2, 3, 1, W, 220); t.rect(2, 3, 1, 2, W, 220); });
reg('hive_top', (t) => plank(t, '#d9a955'));
reg('hive_side', (t) => { plank(t, '#d9a955'); t.rect(0, 5, 16, 1, hex('#8a5f26')); t.rect(0, 10, 16, 1, hex('#8a5f26')); });
reg('hive_front', (t) => { t.copy(pic('hive_side')); t.rect(4, 11, 8, 3, hex('#3a2412')); t.rect(4, 13, 8, 1, hex('#f2b53a')); });
// ---------- 作物 ----------
const cropP = (n: string, f: (t: Pic, g: number) => void) => { for (let i = 0; i < 8; i++) reg(n + '_' + i, (t) => { t.r = new (t.r.constructor as any)(hashStr(n)); f(t, i); }); };
cropP('wheat', (t, g) => { const h = 3 + g * 1.6; const rp = g < 6 ? ramp('#6a9f3a', 4, 0.36) : ramp(g === 6 ? '#b5a83c' : '#d9ae3c', 4, 0.36); for (let i = 0; i < 8; i++) { const x = i * 2 + (i & 1 ? 0 : 1), hh = h - (i % 3); for (let j = 0; j < hh; j++) t.px(x, 15 - j, rp[1 + (j & 1)]); if (g >= 5) for (let j = 0; j < 4; j++) { t.px(x, 15 - hh - j + 2, rp[3]); t.px(x + (j & 1 ? 1 : -1), 15 - hh - j + 2, rp[2]); } } });
const leafy = (c: string, root: string | null, tall: number) => (t: Pic, g: number) => { const rp = ramp(c, 5, 0.42); for (const x0 of [3, 8, 13]) { const h = 2 + (g * tall) / 7; for (const l of [-1, 0, 1]) for (let j = 0; j < h; j++) { const x = x0 + l * j * 0.5; t.px(x, 15 - j, rp[2 + (j & 1)]); if (j > 1 && g > 2) t.px(x + 1, 15 - j, rp[1 + (j % 3)]); } if (g === 7 && root) { t.rect(x0 - 1, 14, 3, 2, hex(root)); t.px(x0, 14, mix(hex(root), W, 0.4)); } } };
cropP('carrots', leafy('#4f9a3a', '#f08a24', 9));
cropP('potatoes', leafy('#5f8f3f', '#d8b066', 7));
cropP('daikon', leafy('#5aa044', '#f6f4ea', 11));
cropP('soybean', (t, g) => { const rp = ramp('#6a9a3a', 5, 0.42); for (const x of [3, 8, 13]) { const h = 3 + g * 1.4; for (let j = 0; j < h; j++) { t.px(x, 15 - j, rp[1]); if (j % 3 === 2) { t.px(x - 1, 15 - j, rp[3]); t.px(x + 1, 14 - j, rp[3]); t.px(x - 2, 15 - j, rp[2]); t.px(x + 2, 14 - j, rp[2]); } } if (g >= 6) for (let j = 2; j < h; j += 3) { t.px(x - 1, 14 - j, hex(g === 7 ? '#c9a94e' : '#9fbf55')); t.px(x - 1, 13 - j, hex(g === 7 ? '#e0c46a' : '#b5d068')); } } });
cropP('rice', (t, g) => { const h = 5 + g * 1.5; const rp = g < 6 ? ramp('#7dbb45', 5, 0.42) : ramp(g === 6 ? '#b9bc4a' : '#d8bd4e', 5, 0.4); for (let i = 0; i < 9; i++) { const x = 1 + i * 1.7, l = (i % 3) - 1; for (let j = 0; j < h - (i % 4); j++) t.px(x + l * (j / h) * 2, 15 - j, rp[1 + ((i + j) % 3)]); if (g >= 6) for (let j = 0; j < 4; j++) t.px(x + l * 2 + l * j * 0.6, 15 - h + (i % 4) + j * 0.8, rp[4]); } });
for (const n of ['melon_stem', 'pumpkin_stem']) for (let i = 0; i < 9; i++) reg(n + '_' + i, (t) => { const rp = ramp(i < 7 ? '#6a9f3a' : '#b0a040', 4, 0.36); const h = i === 8 ? 9 : 2 + i * 1.6; for (let j = 0; j < h; j++) { t.px(7 + (j % 4 === 1 ? 1 : 0), 15 - j, rp[1 + (j & 1)]); if (j % 3 === 2) t.px(6 + (j & 1) * 3, 15 - j, rp[3]); } });
for (let i = 0; i < 4; i++) reg('berry_bush_' + i, (t) => { t.r = new (t.r.constructor as any)(5); const g = ramp('#3f7f35', 5, 0.42); const n = 16 + i * 16, h = 6 + i * 3; for (let k = 0; k < n; k++) t.px(2 + t.r.int(12), 15 - t.r.int(h), g[t.r.int(5)]); if (i >= 2) for (const [x, y] of [[4, 8], [10, 6], [8, 11], [12, 10], [5, 12]].slice(0, i === 2 ? 2 : 5)) { t.disc(x, y, 1, hex('#f0a020')); t.px(x, y - 1, hex('#ffd870')); } });
reg('farmland', (t) => { t.copy(pic('dirt')); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (x % 4 === 0) t.shade(x, y, 0.62); else if (x % 4 === 2) t.shade(x, y, 1.08); });
reg('farmland_wet', (t) => { t.copy(pic('farmland')); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) t.shade(x, y, 0.68); });
reg('path_top', (t) => t.tone(ramp('#a58a54', 6, 0.28), (x, y) => fb(t.seed, x, y, 4)));
reg('path_side', (t) => { t.copy(pic('dirt')); const s = pic('path_top'); for (let x = 0; x < 16; x++) for (let y = 0; y < 3 + (x & 1); y++) t.px(x, y, s.get(x, y)); });
// ---------- 色もの ----------
for (const c of COLORS) {
  reg('wool_' + c.n, (t) => { const rp = ramp(c.hex, 6, c.n === 'black' ? 0.5 : 0.26); t.tone(rp, (x, y) => { const q = (x + (y >> 1)) % 4, w = (y + (x >> 2)) % 4; return 0.32 + (q === 0 ? -0.12 : q === 2 ? 0.2 : 0.05) + (w === 0 ? -0.1 : 0.08) + (h01(t.seed, x, y) - 0.5) * 0.2; }, 0.05); });
  reg('plaster_' + c.n, (t) => t.tone(ramp(c.hex, 5, 0.09), (x, y) => fb(t.seed, x, y, 4)));
  reg('terracotta_' + c.n, (t) => t.tone(ramp(mix(hex(c.hex), hex('#96604a'), 0.45), 5, 0.16), (x, y) => fb(t.seed, x, y * 2, 4)));
  reg('glass_' + c.n, (t) => { const b = hex(c.hex), l = mix(b, W, 0.5); t.fill(b, 96); for (let i = 0; i < 16; i++) { t.px(i, 0, l, 190); t.px(0, i, l, 190); t.px(i, 15, mix(b, K, 0.25), 190); t.px(15, i, mix(b, K, 0.25), 190); } t.line(3, 6, 6, 3, W, 130); t.line(3, 8, 8, 3, W, 90); });
  reg('chochin_' + c.n, (t) => { const b = mix(hex(c.hex), hex('#ffcf70'), 0.32), rp = ramp(b, 6, 0.36); t.tone(rp, (x, y) => (y % 3 === 2 ? 0.22 : 0.62) + (1 - Math.abs(x - 7.5) / 8) * 0.34, 0.04); });
  reg('bed_' + c.n, (t) => { t.copy(pic('wool_' + c.n)); const w = hex('#f7f3e8'); t.rect(0, 0, 16, 3, w); t.rect(0, 3, 16, 1, mix(hex(c.hex), K, 0.3)); const l = mix(hex(c.hex), W, 0.45); for (const [x, y] of [[4, 8], [11, 6], [8, 12], [2, 13], [13, 13]]) { t.px(x, y, l); t.px(x + 1, y, l); t.px(x - 1, y, l); t.px(x, y + 1, l); t.px(x, y - 1, l); t.px(x, y, w); } });
  reg('bed_side_' + c.n, (t) => { t.copy(pic('wool_' + c.n)); t.rect(0, 13, 16, 3, hex('#e6e0d0')); t.rect(0, 13, 16, 1, hex('#c8c0ae')); });
  reg('item_bed_' + c.n, (t) => { const rp = ramp(c.hex, 4, 0.3); t.rect(1, 8, 14, 5, rp[1]); t.rect(1, 7, 14, 2, rp[2]); t.rect(1, 6, 5, 3, hex('#f7f3e8')); t.rect(1, 12, 14, 1, hex('#d9d2c0')); t.rect(8, 9, 1, 1, W); t.rect(11, 10, 1, 1, W); t.outline(); });
  reg('item_nobori_' + c.n, (t) => { const rp = ramp(c.hex, 4, 0.3), w = hex('#c9a85a'); t.rect(4, 0, 1, 16, w); t.rect(4, 1, 8, 1, w); t.rect(5, 2, 7, 11, rp[2]); t.rect(5, 2, 1, 11, rp[1]); t.rect(8, 4, 2, 6, W); t.outline(); });
  reg('item_candle_' + c.n, (t) => { const rp = ramp(c.hex, 4, 0.3); t.rect(6, 6, 4, 9, rp[2]); t.rect(6, 6, 1, 9, rp[3]); t.rect(9, 6, 1, 9, rp[1]); t.rect(7, 4, 1, 2, K); t.px(7, 3, hex('#ffb52e')); t.px(7, 2, hex('#ffe27a')); t.outline(); });
}
reg('terracotta', (t) => t.tone(ramp('#9a5c42', 5, 0.16), (x, y) => fb(t.seed, x, y * 2, 4)));
reg('bed_pillow', (t) => { t.tone(ramp('#f1ebdc', 4, 0.12), (x, y) => fb(t.seed, x, y, 3)); });
reg('bed_bottom', (t) => plank(t, '#9a6540'));
reg('white', (t) => { t.tone([[232, 228, 218], [244, 241, 232], [252, 250, 244]], (x, y) => fb(t.seed, x, y, 3)); });
reg('glass', (t) => { const l = hex('#e6f4f4'), d = hex('#a9c7cc'); for (let i = 0; i < 16; i++) { t.px(i, 0, l); t.px(0, i, l); t.px(i, 15, d); t.px(15, i, d); } t.line(3, 6, 6, 3, W); t.line(3, 8, 8, 3, l); t.line(10, 13, 13, 10, l); });
reg('shoji', (t) => { const p = ramp('#f6efdc', 4, 0.08), w = ramp('#8a5f3a', 4, 0.36); t.tone(p, (x, y) => fb(t.seed, x, y, 4)); for (let i = 0; i < 16; i++) for (const k of [0, 5, 10, 15]) { t.px(k, i, w[2]); t.px(i, k, w[1]); } });
reg('shoji_door', (t) => { t.copy(pic('shoji')); const w = ramp('#8a5f3a', 5, 0.36); t.rect(0, 10, 16, 6, w[2]); t.rect(1, 11, 14, 4, w[3]); t.rect(0, 0, 1, 16, w[1]); t.rect(15, 0, 1, 16, w[1]); t.rect(12, 2, 2, 3, K); });
reg('shoji_door_top', (t) => { t.copy(pic('shoji')); const w = ramp('#8a5f3a', 5, 0.36); t.rect(0, 0, 16, 2, w[2]); t.rect(0, 0, 1, 16, w[1]); t.rect(15, 0, 1, 16, w[1]); });
reg('door_iron', (t) => { t.tone(ramp('#c3c6ca', 5, 0.2), (x, y) => 0.5 + (vn(t.seed, x, y, 4) - 0.5) * 0.3); t.frame(1.2, 0.6); t.rect(3, 3, 10, 10, hex('#9fa3a9')); t.rect(4, 4, 8, 8, hex('#cfd2d6')); for (const [x, y] of [[1, 1], [14, 1], [1, 14], [14, 14]]) t.px(x, y, hex('#6a6e76')); t.rect(12, 0, 2, 2, hex('#55585f')); });
reg('door_top_iron', (t) => { t.copy(pic('door_iron')); t.tone(ramp('#c3c6ca', 5, 0.2), (x, y) => 0.5 + (vn(t.seed, x, y, 4) - 0.5) * 0.3); t.frame(1.2, 0.6); for (let y = 3; y < 9; y++) for (let x = 3; x < 13; x++) t.px(x, y, x === 7 || x === 8 ? hex('#9fa3a9') : W, x === 7 || x === 8 ? 255 : 0); t.rect(12, 14, 2, 2, hex('#55585f')); });
reg('trapdoor_iron', (t) => { t.copy(pic('door_iron')); for (const [x, y] of [[4, 4], [9, 4], [4, 9], [9, 9]]) t.rect(x, y, 3, 3, W, 0); });
reg('iron_bars', (t) => { const rp = ramp('#8a8e96', 4, 0.36); for (const x of [1, 5, 9, 13]) { t.rect(x, 0, 1, 16, rp[3]); t.rect(x + 1, 0, 1, 16, rp[1]); } t.rect(0, 2, 16, 1, rp[2]); t.rect(0, 13, 16, 1, rp[2]); });
reg('tatami', (t) => { t.tone(ramp('#b9bb72', 6, 0.24), (x, y) => ((y & 1) ? 0.35 : 0.65) + (vn(t.seed, x * 0.5, y * 3, 8) - 0.5) * 0.3, 0.06); t.rect(0, 0, 2, 16, hex('#2f5a3f')); t.rect(14, 0, 2, 16, hex('#2f5a3f')); for (let y = 1; y < 16; y += 4) { t.px(0, y, hex('#c9a441')); t.px(15, y + 2, hex('#c9a441')); } });
reg('tatami_side', (t) => { plank(t, '#9a6540'); t.rect(0, 0, 16, 4, hex('#c5bf7c')); t.rect(0, 3, 16, 1, hex('#8d8a4c')); });
reg('bookshelf', (t) => { plank(t, WOODS[0].plank); const cs = ['#b5432f', '#2f5a8f', '#3f7a45', '#c9a03a', '#6a3f7a', '#d9d2c0', '#8a5a34']; for (const y0 of [1, 9]) { t.rect(1, y0, 14, 6, hex('#2e1f16')); let x = 1; while (x < 15) { const w = 1 + t.r.int(2), h = 4 + t.r.int(3), c = hex(t.r.pick(cs)); t.rect(x, y0 + 6 - h, Math.min(w, 15 - x), h, c); t.px(x, y0 + 6 - h + 1, mix(c, W, 0.5)); x += w; } } });
reg('ladder', (t) => { const rp = ramp('#a87a45', 5, 0.42); for (const x of [2, 12]) { t.rect(x, 0, 2, 16, rp[2]); t.rect(x, 0, 1, 16, rp[4]); } for (const y of [1, 5, 9, 13]) { t.rect(1, y, 14, 1, rp[3]); t.rect(1, y + 1, 14, 1, rp[1]); } });
reg('scaffold_top', (t) => { const rp = ramp('#d6b95a', 5, 0.4); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { if (x < 2 || y < 2 || x > 13 || y > 13) t.px(x, y, rp[2 + ((x + y) & 1)]); else if ((x + y) % 4 < 2) t.px(x, y, rp[(x + y) & 1 ? 1 : 3]); } });
reg('scaffold_side', (t) => { t.tone(ramp('#d6b95a', 5, 0.36), (x, y) => (x % 4) / 4 + (y % 7 === 0 ? -0.3 : 0)); });
reg('chain', (t) => { const rp = ramp('#6a6e78', 4, 0.4); t.fill(rp[1]); for (let y = 0; y < 16; y++) { t.px(6, y, rp[y % 4 < 2 ? 3 : 0]); t.px(7, y, rp[y % 4 < 2 ? 2 : 1]); t.px(8, y, rp[y % 4 < 2 ? 0 : 3]); } });
reg('pot', (t) => { t.tone(ramp('#a85a3e', 5, 0.3), (x, y) => 0.6 - Math.abs(x - 7) * 0.05 + (y < 12 ? 0.2 : 0)); });
// ---------- 明かり ----------
const torchP = (f: string[], w = '#8a6236'): Fn => (t) => { const rp = ramp(w, 4, 0.36); t.rect(7, 8, 1, 8, rp[3]); t.rect(8, 8, 1, 8, rp[1]); t.px(7, 6, hex(f[0])); t.px(8, 6, hex(f[1])); t.px(7, 7, hex(f[1])); t.px(8, 7, hex(f[2])); };
reg('torch', torchP(['#fff6c0', '#ffd45a', '#ff9a2e']));
reg('azure_torch', torchP(['#e4ffff', '#7ff0f4', '#2fb5d8']));
reg('thunder_torch', torchP(['#eaffff', '#6ff4ff', '#28b8e8'], '#7a7580'));
reg('thunder_torch_off', torchP(['#3a5a66', '#2a4654', '#1f3642'], '#7a7580'));
reg('lantern', (t) => { t.fill(hex('#3e4048')); t.rect(5, 5, 6, 8, hex('#ffcf5a')); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (x === 5 || x === 10 || y % 7 === 2) t.px(x, y, hex('#3e4048')); else t.px(x, y, hex((x + y) & 1 ? '#ffd76a' : '#fff0b0')); });
reg('andon', (t) => { t.tone(ramp('#ffe6a4', 5, 0.16), (x, y) => 0.9 - Math.hypot(x - 7.5, y - 8) * 0.07); const w = hex('#5a3a26'); for (const k of [3, 12]) t.rect(k, 0, 1, 16, w); t.rect(7, 0, 1, 16, hex('#8a6236')); t.rect(0, 7, 16, 1, hex('#8a6236')); });
reg('andon_top', (t) => plank(t, '#5a3a26'));
reg('stone_lantern', (t) => { t.copy(pic('smooth_stone')); t.rect(5, 4, 6, 6, hex('#ffd35a')); t.rect(6, 5, 4, 4, hex('#fff3b8')); t.rect(7, 4, 2, 6, hex('#7d8187')); t.rect(5, 6, 6, 1, hex('#7d8187')); });
reg('campfire_log', (t) => { t.copy(pic('log_oak')); for (let i = 0; i < 6; i++) t.wpx(t.r.int(16), t.r.int(16), hex('#2a1c14')); });
reg('campfire_ember', (t) => { t.tone([[70, 24, 16], [160, 50, 20], [240, 110, 30], [255, 200, 90]], (x, y) => fb(t.seed, x, y, 4)); });
const flame = (cols: string[]): Fn => (t, f) => {
  const c = cols.map(hex);
  for (let x = 0; x < 16; x++) {
    const ph = (f / 8) * 6.283;
    const h = 7 + 4 * Math.sin(x * 0.9 + ph) + 3 * Math.sin(x * 2.1 - ph * 2) + (x > 3 && x < 12 ? 2 : -1);
    for (let y = 0; y < 16; y++) {
      const q = (15 - y) / Math.max(2, h);
      if (q > 1) continue;
      const n = h01(7, x, (y + f * 2) % 16) * 0.25;
      const k = q + n;
      t.px(x, y, k < 0.35 ? c[0] : k < 0.65 ? c[1] : k < 0.95 ? c[2] : c[3]);
    }
  }
};
reg('fire', flame(['#fff4b8', '#ffcf4a', '#ff8a24', '#d8401c']));
reg('campfire_fire', flame(['#fff4b8', '#ffcf4a', '#ff8a24', '#d8401c']));
reg('azure_fire', flame(['#e4ffff', '#7ff0f4', '#2fb5d8', '#1f6aa8']));
reg('white_flame', flame(['#ffffff', '#ffffff', '#eeeeee', '#dddddd']));
reg('shine_stone', (t) => { const f = cells(t.seed, 9), rp = ramp('#f2c65a', 6, 0.42); t.tone(rp, (x, y) => { const [k, e] = f(x, y); return e < 0.8 ? 0.15 : 0.5 + h01(t.seed, k, 1) * 0.48; }); });
reg('sea_lantern', (t) => { t.tone(ramp('#cfeee6', 5, 0.2), (x, y) => 1 - Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)) * 0.1); t.frame(0.9, 0.75); t.rect(5, 5, 6, 6, W); });
reg('shroom_light', (t) => t.tone(ramp('#f0a050', 5, 0.36), (x, y) => fb(t.seed, x, y, 4)));
reg('star_rod', (t) => { t.fill(hex('#f4eeff')); t.rect(0, 13, 16, 3, hex('#8a7ab0')); });
reg('moon_light', (t) => { t.tone(ramp('#e2dcf4', 5, 0.18), (x, y) => fb(t.seed, x, y, 3)); t.disc(5, 5, 1.6, hex('#c9c0e6')); t.disc(11, 10, 2, hex('#c9c0e6')); });
// ---------- 鉱物ブロック ----------
const metalB = (c: string): Fn => (t) => { const rp = ramp(c, 6, 0.42); t.tone(rp, (x, y) => 0.55 + (x - y) * -0.012 + (vn(t.seed, x + y, y, 4) - 0.5) * 0.2, 0.05); t.frame(1.35, 0.6); for (let i = 2; i < 14; i++) { t.shade(i, 2, 1.12); t.shade(i, 13, 0.85); } };
reg('coal_block', (t) => { const rp = ramp('#24242b', 5, 0.36), f = cells(t.seed, 8); t.tone(rp, (x, y) => { const [, e, ox] = f(x, y); return e < 0.7 ? 0.05 : 0.5 - ox * 0.08; }); });
reg('copper_block', metalB('#c9764c')); reg('iron_block', metalB('#d8dade')); reg('gold_block', metalB('#f5c63c'));
reg('thunder_block', (t) => { t.tone(ramp('#1f9fc4', 6, 0.46), (x, y) => fb(t.seed, x, y, 4)); for (const [x, y] of [[3, 2], [10, 8]]) { t.line(x + 2, y, x, y + 3, hex('#c8fbff')); t.line(x, y + 3, x + 3, y + 3, hex('#c8fbff')); t.line(x + 3, y + 3, x + 1, y + 6, hex('#c8fbff')); } t.frame(1.2, 0.7); });
reg('azure_block', (t) => { t.tone(ramp('#2a55c4', 6, 0.42), (x, y) => fb(t.seed, x, y, 5)); t.frame(1.2, 0.7); for (let i = 0; i < 7; i++) t.wpx(t.r.int(16), t.r.int(16), hex('#e2c56a')); });
reg('diamond_block', (t) => { const rp = ramp('#6fe0e8', 6, 0.42); t.tone(rp, (x, y) => (Math.abs(x - 7.5) + Math.abs(y - 7.5) < 6 ? 0.75 : 0.45)); t.frame(1.4, 0.6); t.line(2, 7, 7, 2, W); });
reg('jade_block', (t) => { t.tone(ramp('#3fb874', 6, 0.42), (x, y) => fb(t.seed, x, y, 3)); t.frame(1.35, 0.6); t.rect(4, 4, 8, 8, hex('#58d08c')); t.rect(4, 4, 8, 1, hex('#a8f0c4')); });
reg('meteor_block', metalB('#4a4452'));
reg('bone_block', (t) => t.tone(ramp('#e4dcc4', 5, 0.24), (x, y) => vn(t.seed, x * 2, y * 0.5, 8)));
reg('bone_block_top', (t) => { t.tone(ramp('#e4dcc4', 5, 0.2), (x, y) => fb(t.seed, x, y, 4)); t.disc(7.5, 7.5, 4, hex('#b9ae90')); t.disc(7.5, 7.5, 2.6, hex('#8f8468')); });
// ---------- 設備 ----------
reg('crafting_top', (t) => { plank(t, '#b98f55'); const d = hex('#5e4022'), l = hex('#e0bd82'); t.frame(1.1, 0.7); for (const k of [2, 6, 10, 13]) { for (let i = 2; i < 14; i++) { t.px(k, i, d); t.px(i, k, d); } } for (const [x, y] of [[3, 3], [7, 3], [11, 3], [3, 7], [7, 7], [11, 7]]) t.px(x, y, l); });
reg('crafting_side', (t) => { plank(t, '#b98f55'); const d = hex('#5e4022'); t.rect(0, 0, 16, 3, hex('#8a5f34')); t.rect(0, 3, 16, 1, d); t.rect(3, 5, 1, 8, hex('#7a5530')); t.rect(4, 5, 5, 3, hex('#c9ccd2')); t.rect(4, 7, 5, 1, hex('#8d929b')); t.rect(11, 5, 2, 8, hex('#7a5530')); });
reg('crafting_front', (t) => { plank(t, '#b98f55'); const d = hex('#5e4022'); t.rect(0, 0, 16, 3, hex('#8a5f34')); t.rect(0, 3, 16, 1, d); t.line(3, 12, 11, 5, hex('#c9ccd2')); t.line(4, 13, 12, 6, hex('#8d929b')); t.rect(2, 12, 3, 2, hex('#7a5530')); });
const stoneBox = (n: string, c: string) => { reg(n + '_side', (t) => { brickP(c, 8, 8, null, 0.3)(t, 0); t.frame(1.12, 0.75); }); reg(n + '_top', (t) => { t.tone(ramp(c, 5, 0.18), (x, y) => fb(t.seed, x, y, 3)); t.frame(1.15, 0.7); t.rect(5, 5, 6, 6, mix(hex(c), K, 0.45)); }); };
stoneBox('furnace', '#7f8085'); stoneBox('blast', '#5c6068'); stoneBox('smoker', '#7a6450');
const mouth = (n: string, base: string, on: boolean, blast = false): Fn => (t) => { t.copy(pic(base + '_side')); const d = hex('#1f1a20'); if (blast) { t.rect(3, 4, 10, 8, d); if (on) t.tone([[60, 24, 20]], () => 0) , t.copy(pic(base + '_side')), t.rect(3, 4, 10, 8, hex(on ? '#ff9a2e' : '#1f1a20')); for (let x = 4; x < 13; x += 2) t.rect(x, 4, 1, 8, hex('#8a8e96')); } else { t.rect(3, 8, 10, 6, d); t.rect(4, 7, 8, 1, d); if (on) { for (let x = 4; x < 12; x++) { const h = 2 + ((h01(3, x, 1) * 4) | 0); for (let j = 0; j < h; j++) t.px(x, 13 - j, hex(j === 0 ? '#fff0a8' : j < 2 ? '#ffb52e' : '#f0641c')); } } t.rect(3, 2, 10, 3, mix(hex('#7f8085'), K, 0.3)); for (let x = 4; x < 12; x += 2) t.rect(x, 3, 1, 1, d); } void n; };
reg('furnace_front', mouth('f', 'furnace', false)); reg('furnace_front_on', mouth('f', 'furnace', true));
reg('blast_front', mouth('b', 'blast', false, true)); reg('blast_front_on', mouth('b', 'blast', true, true));
reg('smoker_front', mouth('s', 'smoker', false)); reg('smoker_front_on', mouth('s', 'smoker', true));
reg('chest_side', (t) => { plank(t, '#a8733c'); const d = hex('#4a2f1a'), ir = hex('#5d4a3a'); for (let i = 0; i < 16; i++) { for (const y of [2, 6, 15]) t.px(i, y, d); } t.rect(1, 2, 1, 14, ir); t.rect(14, 2, 1, 14, ir); t.rect(0, 2, 1, 14, d); t.rect(15, 2, 1, 14, d); });
reg('chest_top', (t) => { plank(t, '#a8733c'); const d = hex('#4a2f1a'); t.rect(1, 1, 14, 1, d); t.rect(1, 14, 14, 1, d); t.rect(1, 1, 1, 14, d); t.rect(14, 1, 1, 14, d); });
reg('warp_side', (t) => { t.copy(pic('obsidian')); const g = hex('#2fb58a'); for (const y of [2, 6, 15]) t.rect(1, y, 14, 1, g); for (const [x, y] of [[4, 10], [11, 11], [7, 13]]) { t.px(x, y, hex('#9fffd8')); t.px(x, y + 1, g); } });
reg('warp_top', (t) => { t.copy(pic('obsidian')); const g = hex('#2fb58a'); for (let a = 0; a < 6.28; a += 0.14) t.px(7.5 + Math.cos(a) * 4.5, 7.5 + Math.sin(a) * 4.5, g); t.rect(7, 7, 2, 2, hex('#9fffd8')); });
reg('barrel_side', (t) => { t.tone(ramp('#94673a', 6, 0.4), (x, y) => (x % 4 === 3 ? 0.06 : 0.5) + (vn(t.seed, x * 2, y * 0.4, 8) - 0.5) * 0.3); for (const y of [2, 12]) { t.rect(0, y, 16, 1, hex('#6a6e76')); t.rect(0, y + 1, 16, 1, hex('#484b52')); } });
reg('barrel_bottom', (t) => { plank(t, '#94673a'); t.frame(0.8, 0.6); });
reg('barrel_top', (t) => { plank(t, '#94673a'); t.frame(0.8, 0.6); t.rect(6, 6, 4, 4, hex('#3a2616')); t.rect(6, 6, 4, 1, hex('#6a6e76')); });
reg('furoshiki', (t) => { t.tone(ramp('#3f5a8f', 5, 0.32), (x, y) => fb(t.seed, x, y, 3)); const w = hex('#e8eef8'); for (let y = 0; y < 16; y += 4) for (let x = (y >> 2) & 1 ? 2 : 0; x < 16; x += 4) { t.px(x, y, w); t.px(x + 1, y + 1, w); t.px(x + 2, y, w); } });
reg('enchant_top', (t) => { t.copy(pic('obsidian')); t.rect(2, 2, 12, 12, hex('#5a1f3a')); t.rect(3, 3, 10, 10, hex('#7a2a4a')); const g = hex('#f0c860'); for (let a = 0; a < 6.28; a += 0.12) t.px(7.5 + Math.cos(a) * 4, 7.5 + Math.sin(a) * 4, g); t.line(5, 5, 10, 10, g); t.line(10, 5, 5, 10, g); for (const [x, y] of [[0, 0], [14, 0], [0, 14], [14, 14]]) t.rect(x, y, 2, 2, hex('#6fe0e8')); });
reg('enchant_side', (t) => { t.copy(pic('obsidian')); t.rect(0, 4, 16, 3, hex('#7a2a4a')); t.rect(0, 4, 16, 1, hex('#f0c860')); for (let x = 1; x < 16; x += 4) t.px(x, 6, hex('#f0c860')); t.rect(0, 4, 2, 2, hex('#6fe0e8')); t.rect(14, 4, 2, 2, hex('#6fe0e8')); });
reg('anvil', (t) => t.tone(ramp('#4d5058', 6, 0.36), (x, y) => fb(t.seed, x, y, 4)));
reg('grindstone', (t) => { t.tone(ramp('#9a9da0', 6, 0.26), (x, y) => fb(t.seed, x, y, 5)); });
reg('brewing', (t) => { t.tone(ramp('#d8b45a', 5, 0.36), (x, y) => 0.3 + ((x * 3) % 5) * 0.12); });
reg('cauldron', (t) => { t.tone(ramp('#45484f', 6, 0.36), (x, y) => fb(t.seed, x, y, 4)); t.frame(1.2, 0.7); });
reg('cauldron_top', (t) => { t.copy(pic('cauldron')); });
reg('composter', (t) => { t.tone(ramp('#8f6a3c', 6, 0.42), (x, y) => (x % 4 === 3 ? 0.04 : 0.5) + (vn(t.seed, x * 2, y * 0.5, 8) - 0.5) * 0.3); t.rect(0, 0, 16, 1, hex('#b98f55')); t.rect(0, 8, 16, 1, hex('#5a3f22')); });
reg('composter_top', (t) => plank(t, '#8f6a3c'));
reg('smithing_top', (t) => { t.tone(ramp('#5a5e68', 5, 0.3), (x, y) => fb(t.seed, x, y, 3)); t.frame(1.2, 0.7); t.rect(3, 3, 6, 3, hex('#8d929b')); t.rect(10, 4, 2, 8, hex('#7a5530')); });
reg('smithing_side', (t) => { plank(t, '#4b372c'); t.rect(0, 0, 16, 4, hex('#5a5e68')); t.rect(0, 0, 16, 1, hex('#8d929b')); t.rect(4, 7, 8, 5, hex('#3a2a20')); t.rect(5, 8, 6, 1, hex('#8d929b')); });
reg('stonecutter_top', (t) => { t.copy(pic('smooth_stone')); t.rect(1, 7, 14, 2, hex('#4e5158')); });
reg('stonecutter_side', (t) => { t.copy(pic('smooth_stone')); t.rect(0, 9, 16, 1, hex('#5f636a')); t.rect(4, 11, 8, 3, hex('#7a5530')); });
reg('loom_top', (t) => { plank(t, '#b98f55'); for (let x = 2; x < 14; x += 2) t.rect(x, 2, 1, 12, hex('#f1ebdc')); });
reg('loom_side', (t) => plank(t, '#a07a45'));
reg('loom_front', (t) => { plank(t, '#a07a45'); t.rect(2, 2, 12, 11, hex('#f1ebdc')); const cs = ['#c93a2c', '#35509c', '#f0c23a']; for (let y = 3; y < 12; y += 3) for (let x = 2; x < 14; x++) if ((x + y) & 1) t.px(x, y, hex(cs[(y / 3) % 3 | 0])); t.rect(1, 13, 14, 1, hex('#5e4022')); });
reg('carto_top', (t) => { plank(t, '#4b372c'); t.rect(2, 2, 12, 12, hex('#e6d9b4')); t.line(4, 11, 8, 6, hex('#3f7a45')); t.line(8, 6, 12, 8, hex('#35509c')); t.px(8, 6, hex('#c93a2c')); });
reg('carto_side', (t) => { plank(t, '#4b372c'); t.rect(0, 0, 16, 2, hex('#e6d9b4')); t.rect(4, 6, 8, 5, hex('#c9b88a')); });
reg('phono_top', (t) => { plank(t, '#7a4f31'); t.disc(7.5, 7.5, 5.4, hex('#1e1c24')); t.disc(7.5, 7.5, 3.6, hex('#34323e')); t.disc(7.5, 7.5, 1.4, hex('#d9a441')); t.line(12, 2, 10, 7, hex('#c9ccd2')); });
reg('phono_side', (t) => { plank(t, '#7a4f31'); t.frame(1.15, 0.7); t.disc(7.5, 8, 4, hex('#2e1f16')); for (let y = 5; y < 12; y += 2) t.rect(5, y, 6, 1, hex('#d9a441')); });
reg('note_block', (t) => { plank(t, '#8a5f3f'); t.frame(1.15, 0.65); const c = hex('#f1ebdc'); t.rect(6, 4, 1, 6, c); t.rect(6, 4, 4, 1, c); t.rect(10, 4, 1, 5, c); t.rect(4, 9, 3, 2, c); t.rect(8, 8, 3, 2, c); });
reg('bell', (t) => t.tone(ramp('#d9a93a', 6, 0.42), (x, y) => 0.3 + ((x * 5) % 7) * 0.08 + (y % 6 === 0 ? -0.2 : 0)));
reg('prayer_light', (t) => { t.copy(pic('glass')); t.rect(3, 3, 10, 10, hex('#fff0c0')); t.rect(4, 4, 8, 8, hex('#fffbe8')); t.line(7, 3, 7, 12, hex('#f0a03a')); t.line(3, 7, 12, 7, hex('#f0a03a')); });
reg('spawner', (t) => { const d = ramp('#2f3440', 4, 0.4); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (x % 5 === 0 || y % 5 === 0) t.px(x, y, d[1 + ((x + y) % 3)]); });
reg('keg_side', (t) => { t.copy(pic('barrel_side')); for (let y = 5; y < 11; y++) t.rect(0, y, 16, 1, hex(y === 5 || y === 10 ? '#7d1e18' : '#b8301f')); const w = hex('#ffe6b0'); t.line(4, 9, 5, 6, w); t.line(8, 6, 8, 9, w); t.line(6, 8, 10, 8, w); t.line(12, 9, 11, 6, w); });
reg('keg_top', (t) => { t.copy(pic('barrel_bottom')); t.rect(7, 7, 2, 2, K); t.line(8, 7, 11, 4, hex('#e6d9b4')); });
reg('target', (t) => { t.fill(hex('#e8dcc0')); for (const [r, c] of [[7.4, '#c93a2c'], [5.6, '#f1ebdc'], [3.8, '#c93a2c'], [2, '#25252c']] as [number, string][]) t.disc(7.5, 7.5, r, hex(c)); });
reg('target_side', (t) => t.copy(pic('hay')));
reg('cake_top', (t) => { t.fill(hex('#fbf4ea')); for (const [x, y] of [[4, 4], [11, 4], [7, 8], [4, 11], [11, 11]]) { t.disc(x, y, 1.4, hex('#d8303a')); t.px(x, y - 1, hex('#ff8a90')); } });
reg('cake_side', (t) => { t.tone(ramp('#d9a45a', 4, 0.2), (x, y) => fb(t.seed, x, y, 4)); t.rect(0, 8, 16, 3, hex('#fbf4ea')); for (let x = 0; x < 16; x += 3) t.px(x, 11, hex('#fbf4ea')); t.rect(0, 13, 16, 1, hex('#d8303a')); });
reg('cake_inner', (t) => t.copy(pic('cake_side'))); reg('cake_bottom', (t) => t.tone(ramp('#b9803e', 4, 0.2), (x, y) => fb(t.seed, x, y, 4)));
reg('pedestal_top', (t) => { t.copy(pic('star_stone')); t.rect(3, 3, 10, 10, hex('#2f3266')); t.rect(4, 4, 8, 8, hex('#4b4e86')); const g = hex('#ffe9a0'); t.line(7, 1, 7, 2, g); t.line(7, 13, 7, 14, g); t.line(1, 7, 2, 7, g); t.line(13, 7, 14, 7, g); });
reg('pedestal_side', (t) => { t.copy(pic('star_bricks')); t.rect(0, 3, 16, 2, hex('#2f3266')); for (let x = 1; x < 16; x += 4) t.px(x, 4, hex('#ffe9a0')); });
reg('pedestal_eye', (t) => { t.fill(hex('#ffdc7a')); t.disc(7.5, 7.5, 4, hex('#2f3266')); t.disc(7.5, 7.5, 2, hex('#9fd8ff')); t.px(6, 6, W); });
reg('whale_egg', (t) => { t.tone(ramp('#1d1a3a', 5, 0.36), (x, y) => fb(t.seed, x, y, 4)); for (let i = 0; i < 12; i++) t.wpx(t.r.int(16), t.r.int(16), hex(i & 1 ? '#bfe4ff' : '#ffe9a0')); });
reg('destroy_', () => {});
for (let i = 0; i < 10; i++) reg('destroy' + i, (t) => { t.r = new (t.r.constructor as any)(99); const c: RGB = [16, 12, 20]; const n = 2 + i * 2; for (let k = 0; k < n; k++) { let x = 7.5, y = 7.5; const a = (k * 2.4) % 6.283; const len = 3 + i * 0.8; for (let j = 0; j < len; j++) { x += Math.cos(a + (t.r.next() - 0.5) * 1.6); y += Math.sin(a + (t.r.next() - 0.5) * 1.6); t.px(x, y, c, 190); if (i > 6) t.px(x + 1, y, c, 130); } } });
// ---------- 水・溶岩・門 ----------
const loopN = (s: number, x: number, y: number, z: number, p: number, zp: number) => { const z0 = Math.floor(z), tz = z - z0; const a = vn(s + (z0 % zp) * 31, x, y, p), b = vn(s + ((z0 + 1) % zp) * 31, x, y, p); return a + (b - a) * (tz * tz * (3 - 2 * tz)); };
reg('water', (t, f) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const z = (f / 16) * 4; const v = loopN(11, x, y, z, 4, 4) * 0.6 + loopN(12, x, y, z, 8, 4) * 0.4; const c: RGB = v > 0.68 ? [255, 255, 255] : v > 0.56 ? [226, 236, 244] : v > 0.4 ? [198, 212, 226] : [176, 194, 212]; t.px(x, y, c, v > 0.68 ? 205 : 172); } });
reg('water_flow', (t, f) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const v = vn(13, x, (y - f + 32) % 16, 4) * 0.4 + vn(14, x * 1, ((y - f + 32) % 16) * 0.5, 8) * 0.6; const c: RGB = v > 0.68 ? [255, 255, 255] : v > 0.56 ? [226, 236, 244] : v > 0.4 ? [198, 212, 226] : [176, 194, 212]; t.px(x, y, c, v > 0.68 ? 205 : 172); } });
const LV = ['#8f2408', '#c43c0a', '#e8620e', '#f78f1e', '#ffc040', '#ffe884'].map(hex);
reg('lava', (t, f) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const z = (f / 16) * 4; const v = loopN(21, x, y, z, 3, 4) * 0.65 + loopN(22, x, y, z, 6, 4) * 0.35; t.px(x, y, LV[Math.max(0, Math.min(5, ((v - 0.12) * 7.4) | 0))]); } });
reg('lava_flow', (t, f) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const v = vn(23, x, (y - f + 32) % 16, 4) * 0.6 + vn(24, x, (y - f + 32) % 16, 8) * 0.4; t.px(x, y, LV[Math.max(0, Math.min(5, ((v - 0.12) * 7.4) | 0))]); } });
reg('gate', (t, f) => { const ph = (f / 16) * 6.283; for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const v = 0.5 + 0.25 * Math.sin(x * 0.785 + ph + Math.sin(y * 0.785) * 1.5) + 0.25 * Math.sin(y * 0.785 * 1 - ph + Math.cos(x * 0.785) * 1.5); t.px(x, y, mix(hex('#b01e10'), hex('#ffd060'), v * v), 170); } });
reg('star_gate', (t, f) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const n = vn(31, x, y, 4); t.px(x, y, mix(hex('#070a24'), hex('#2a2466'), n)); } const r = t.r; r.s = 5; for (let i = 0; i < 16; i++) { const x = r.int(16), y = (r.int(16) + ((f * (1 + (i % 2))) | 0)) % 16; t.px(x, y, hex(['#ffffff', '#9fd8ff', '#ffe9a0', '#c9a0ff'][i % 4])); } });
// ---------- 回路 ----------
reg('wire_dot', (t) => { for (let y = 5; y < 11; y++) for (let x = 5; x < 11; x++) if ((x - 7.5) ** 2 + (y - 7.5) ** 2 < 8.5) t.px(x, y, (x + y) & 1 ? [230, 230, 230] : W); });
reg('wire_line', (t) => { for (let y = 0; y < 16; y++) { const w = y % 3 === 0 ? 0 : 1; for (let x = 7 - w; x <= 8 + w; x++) t.px(x, y, h01(3, x, y) > 0.3 ? W : [205, 205, 205]); } });
reg('wire_cross', (t) => { t.over(pic('wire_dot')); });
const rep = (on: boolean): Fn => (t) => { t.copy(pic('smooth_stone')); const c = on ? hex('#5ff0ff') : hex('#1f4a5c'); t.rect(7, 2, 2, 12, c); t.line(7, 1, 4, 5, c); t.line(8, 1, 11, 5, c); };
reg('repeater', rep(false)); reg('repeater_on', rep(true));
reg('comparator', (t) => { t.copy(pic('smooth_stone')); const c = hex('#1f4a5c'); t.line(4, 12, 7, 4, c); t.line(12, 12, 8, 4, c); t.line(5, 12, 11, 12, c); });
reg('lever', (t) => { const rp = ramp('#8a6236', 4, 0.36); t.rect(7, 6, 1, 10, rp[3]); t.rect(8, 6, 1, 10, rp[1]); t.rect(7, 6, 2, 2, hex('#c9ccd2')); });
reg('piston_side', (t) => { t.copy(pic('cobble')); const w = pic('planks_oak'); for (let y = 0; y < 4; y++) for (let x = 0; x < 16; x++) t.px(x, y, w.get(x, y)); t.rect(0, 4, 16, 1, hex('#3a3c44')); t.rect(0, 15, 16, 1, hex('#4a4d55')); });
reg('piston_top', (t) => { plank(t, '#b98f55'); t.frame(1.2, 0.65); for (const [x, y] of [[2, 2], [13, 2], [2, 13], [13, 13]]) t.px(x, y, hex('#c9ccd2')); });
reg('piston_top_sticky', (t) => { t.copy(pic('piston_top')); t.disc(7.5, 7.5, 4.6, hex('#48b88c')); t.disc(6.8, 6.8, 2.6, hex('#8aeac4')); });
reg('piston_bottom', (t) => { t.copy(pic('cobble')); t.frame(1.1, 0.6); });
reg('piston_inner', (t) => { t.copy(pic('cobble')); t.rect(5, 5, 6, 6, hex('#2a2c34')); t.rect(6, 6, 4, 4, hex('#b98f55')); });
reg('observer_side', (t) => { t.copy(pic('cobble')); t.rect(0, 6, 16, 4, hex('#3a3c44')); t.line(7, 7, 4, 8, hex('#8d929b')); t.line(8, 7, 11, 8, hex('#8d929b')); });
reg('observer_front', (t) => { t.copy(pic('cobble')); t.rect(2, 3, 12, 9, hex('#33353d')); t.disc(5, 7, 1.8, hex('#d8dade')); t.disc(10.5, 7, 1.8, hex('#d8dade')); t.px(5, 7, K); t.px(10, 7, K); });
const ob = (on: boolean): Fn => (t) => { t.copy(pic('cobble')); t.rect(5, 5, 6, 6, hex('#33353d')); t.rect(6, 6, 4, 4, hex(on ? '#5ff0ff' : '#1f4a5c')); };
reg('observer_back', ob(false)); reg('observer_back_on', ob(true));
reg('dispenser_front', (t) => { t.copy(pic('furnace_side')); t.disc(7.5, 7.5, 4, hex('#4a4d55')); t.disc(7.5, 7.5, 2.8, hex('#1f1a20')); t.rect(3, 3, 2, 1, K); t.rect(11, 3, 2, 1, K); });
reg('dropper_front', (t) => { t.copy(pic('furnace_side')); t.rect(4, 6, 8, 5, hex('#1f1a20')); t.rect(4, 5, 8, 1, hex('#4a4d55')); t.rect(4, 2, 2, 2, K); t.rect(10, 2, 2, 2, K); });
reg('hopper', (t) => t.copy(pic('cauldron'))); reg('hopper_top', (t) => t.copy(pic('cauldron'))); reg('hopper_inner', (t) => t.copy(pic('cauldron')));
const lamp = (on: boolean): Fn => (t) => { const c = on ? '#ffe28a' : '#6a5238'; t.tone(ramp(c, 5, 0.36), (x, y) => ((x >> 2) + (y >> 2)) & 1 ? 0.75 : 0.45); for (let i = 0; i < 16; i++) for (const k of [0, 5, 10, 15]) { t.px(k, i, hex(on ? '#b8863a' : '#3a2c20')); t.px(i, k, hex(on ? '#b8863a' : '#3a2c20')); } if (on) for (const [x, y] of [[2, 2], [7, 7], [12, 12], [12, 2], [2, 12]]) t.rect(x, y, 2, 2, W); };
reg('lamp', lamp(false)); reg('lamp_on', lamp(true));
reg('sensor_top', (t) => { t.tone(ramp('#d8c8a0', 5, 0.3), (x, y) => ((x >> 2) + (y >> 2)) & 1 ? 0.8 : 0.4); t.frame(0.75, 0.6); }); reg('sensor_top_inv', (t) => { t.tone(ramp('#5a6a9a', 5, 0.3), (x, y) => ((x >> 2) + (y >> 2)) & 1 ? 0.8 : 0.4); t.frame(0.75, 0.6); });
reg('sensor_side', (t) => plank(t, '#8a6236'));
const railP = (metal: string, mid: string | null, curve = false): Fn => (t) => {
  const w = ramp('#7a5530', 4, 0.36), m = ramp(metal, 4, 0.36);
  if (!curve) { for (const y of [1, 5, 9, 13]) { t.rect(1, y, 14, 2, w[2]); t.rect(1, y + 1, 14, 1, w[1]); } t.rect(3, 0, 1, 16, m[3]); t.rect(4, 0, 1, 16, m[1]); t.rect(11, 0, 1, 16, m[3]); t.rect(12, 0, 1, 16, m[1]); if (mid) t.rect(7, 0, 2, 16, hex(mid)); }
  else { for (let a = 0; a <= 1.571; a += 0.26) t.line(16 - Math.cos(a) * 2, 16 - Math.sin(a) * 2, 16 - Math.cos(a) * 15, 16 - Math.sin(a) * 15, w[2]); for (const r of [4, 12]) for (let a = 0; a <= 1.571; a += 0.03) { t.px(16 - Math.cos(a) * r, 16 - Math.sin(a) * r, m[3]); t.px(16 - Math.cos(a) * (r - 1), 16 - Math.sin(a) * (r - 1), m[1]); } }
};
reg('rail', railP('#b9bdc4', null)); reg('rail_curve', railP('#b9bdc4', null, true));
reg('powered_rail', railP('#f0c23a', '#1f4a5c')); reg('powered_rail_on', railP('#f7d25a', '#5ff0ff'));
reg('detector_rail', (t) => { railP('#b9bdc4', null)(t, 0); t.rect(5, 6, 6, 4, hex('#6a6e76')); }); reg('detector_rail_on', (t) => { railP('#b9bdc4', null)(t, 0); t.rect(5, 6, 6, 4, hex('#5ff0ff')); });
reg('activator_rail', railP('#b9bdc4', '#5a2420')); reg('activator_rail_on', railP('#b9bdc4', '#ff5a3a'));
reg('haniwa_face', (t) => { t.tone(ramp('#c4814e', 5, 0.26), (x, y) => fb(t.seed, x, y, 4)); });
reg('haniwa_front', (t) => { t.copy(pic('haniwa_face')); const d = hex('#4a2a18'), e = hex('#8a5230'), l = hex('#dca070'); t.rect(4, 6, 8, 1, l); for (const x of [5, 9]) { t.rect(x, 8, 2, 2, d); t.rect(x, 10, 2, 1, e); } t.rect(7, 12, 2, 2, d); t.rect(7, 14, 2, 1, e); t.rect(7, 10, 2, 1, l); });
reg('serpent_scale_block', (t) => { const rp = ramp('#3f7a5e', 6, 0.44); t.tone(rp, (x, y) => { const r = y >> 2, lx = ((x + (r & 1) * 2) % 4) - 1.5, ly = y & 3; return ly === 3 || Math.abs(lx) + ly * 0.4 > 2 ? 0.1 : 0.8 - ly * 0.16; }); });
reg('altar_top', (t) => { t.copy(pic('polished_deepstone')); t.disc(7.5, 7.5, 5, hex('#2a1f3a')); const g = hex('#4fd08a'); t.disc(6, 6, 2, g); t.line(8, 6, 9, 9, g); t.line(9, 9, 7, 11, g); t.px(6, 6, K); });
reg('altar_side', (t) => { t.copy(pic('deep_bricks')); t.rect(3, 4, 10, 1, hex('#d9a441')); t.rect(3, 11, 10, 1, hex('#d9a441')); });
reg('lectern_top', (t) => { plank(t, '#b98f55'); t.rect(2, 3, 12, 10, hex('#f1ebdc')); t.rect(7, 3, 1, 10, hex('#b9ae90')); for (let y = 5; y < 12; y += 2) { t.rect(3, y, 3, 1, hex('#8a8070')); t.rect(9, y, 4, 1, hex('#8a8070')); } });
const cmd = (k: number): Fn => (t) => { t.tone(ramp('#b0813f', 5, 0.3), (x, y) => fb(t.seed, x, y, 4)); t.frame(1.2, 0.65); const w = hex('#fff0c8'); if (k === 0) { t.rect(4, 4, 8, 8, K); t.line(5, 6, 7, 8, w); t.line(7, 8, 5, 10, w); t.rect(8, 10, 3, 1, w); } else { t.rect(4, 4, 8, 8, hex('#6a4a20')); for (let y = 5; y < 11; y += 2) t.rect(5, y, 6, 1, w); } };
reg('command_front', cmd(0)); reg('command_side', cmd(1)); reg('command_back', cmd(1));
reg('shimenawa', (t) => t.tone(ramp('#dcc88a', 5, 0.3), (x, y) => ((x + y) % 5) / 5));
reg('tray', (t) => plank(t, '#8a5a34')); reg('pages', (t) => t.fill(hex('#f1ebdc')));
// ---------- 平らなアイコン ----------
for (const w of [...WOODS.map((w) => [w.n, w.plank]), ['bamboo', '#d6b95a'], ['shoji', '#f6efdc'], ['iron', '#c3c6ca']]) {
  reg('item_door_' + w[0], (t) => { const rp = ramp(w[1], 5, 0.36), f = w[0] === 'shoji' ? hex('#8a5f3a') : rp[1]; t.rect(4, 1, 8, 14, rp[3]); t.rect(4, 1, 1, 14, f); t.rect(11, 1, 1, 14, f); t.rect(4, 1, 8, 1, f); t.rect(4, 14, 8, 1, f); t.rect(4, 8, 8, 1, f); t.rect(6, 3, 1, 4, f); t.rect(9, 3, 1, 4, f); t.px(10, 9, hex('#d9a441')); t.outline(); });
  reg('item_sign_' + w[0], (t) => { const rp = ramp(w[1], 5, 0.36); t.rect(7, 10, 2, 6, rp[1]); t.rect(2, 2, 12, 8, rp[3]); t.rect(2, 9, 12, 1, rp[1]); t.rect(4, 4, 8, 1, rp[0]); t.rect(4, 6, 6, 1, rp[0]); t.outline(); });
}
reg('door_bamboo', (t) => door(t, '#d6b95a', false, 2)); reg('door_top_bamboo', (t) => door(t, '#d6b95a', true, 2)); reg('trapdoor_bamboo', (t) => trap(t, '#d6b95a', 2));
reg('item_pot', (t) => { const rp = ramp('#a85a3e', 5, 0.36); t.rect(4, 7, 8, 2, rp[3]); t.rect(5, 9, 6, 5, rp[2]); t.rect(5, 9, 1, 5, rp[3]); t.rect(6, 7, 4, 1, hex('#4a2f1a')); t.outline(); });
reg('item_chain', (t) => { const rp = ramp('#7a7e88', 4, 0.4); for (let y = 0; y < 16; y += 4) { t.rect(6, y, 4, 1, rp[3]); t.rect(6, y, 1, 3, rp[2]); t.rect(9, y, 1, 3, rp[1]); t.rect(7, y + 2, 2, 2, rp[2]); } t.outline(); });
reg('item_campfire', (t) => { const w = ramp('#6d5436', 4, 0.36); t.line(2, 14, 13, 11, w[2]); t.line(2, 13, 13, 10, w[3]); t.line(2, 11, 13, 14, w[1]); t.disc(7.5, 7, 3, hex('#ff8a24')); t.disc(7.5, 8, 2, hex('#ffcf4a')); t.px(7, 2, hex('#ff8a24')); t.px(8, 3, hex('#ff8a24')); t.outline(); });
reg('item_brewing', (t) => { t.rect(7, 2, 2, 11, hex('#d8b45a')); t.rect(2, 13, 12, 2, hex('#8a8d92')); t.disc(4, 10, 1.6, hex('#ec7fb8')); t.disc(11, 10, 1.6, hex('#6fb3dc')); t.rect(4, 5, 8, 1, hex('#b08a3a')); t.outline(); });
reg('item_bell', (t) => { const rp = ramp('#e2b23c', 5, 0.42); t.rect(5, 4, 6, 7, rp[2]); t.rect(5, 4, 2, 7, rp[4]); t.rect(3, 11, 10, 2, rp[3]); t.rect(6, 2, 4, 2, rp[1]); t.rect(7, 13, 2, 1, rp[0]); t.outline(); });
reg('item_cake', (t) => { t.rect(2, 6, 12, 3, hex('#fbf4ea')); t.rect(2, 9, 12, 5, hex('#d9a45a')); t.rect(2, 11, 12, 1, hex('#d8303a')); for (const x of [4, 7, 10]) { t.rect(x, 4, 2, 2, hex('#d8303a')); t.px(x, 4, hex('#ff8a90')); } t.outline(); });
reg('item_barrier', (t) => { for (let a = 0; a < 6.28; a += 0.05) { t.px(7.5 + Math.cos(a) * 6, 7.5 + Math.sin(a) * 6, hex('#e0402f')); t.px(7.5 + Math.cos(a) * 5, 7.5 + Math.sin(a) * 5, hex('#b02a20')); } t.line(4, 4, 11, 11, hex('#e0402f')); t.line(4, 5, 10, 11, hex('#b02a20')); });
reg('item_repeater', (t) => { t.rect(1, 10, 14, 4, hex('#9b9fa4')); t.rect(1, 13, 14, 1, hex('#6c7076')); for (const x of [4, 10]) { t.rect(x, 5, 2, 5, hex('#7a7580')); t.rect(x, 4, 2, 2, hex('#6ff4ff')); } t.rect(6, 11, 4, 1, hex('#28b8e8')); t.outline(); });
reg('item_comparator', (t) => { t.rect(1, 10, 14, 4, hex('#9b9fa4')); t.rect(1, 13, 14, 1, hex('#6c7076')); for (const x of [3, 11]) { t.rect(x, 5, 2, 5, hex('#7a7580')); t.rect(x, 4, 2, 2, hex('#6ff4ff')); } t.rect(7, 7, 2, 3, hex('#7a7580')); t.rect(7, 6, 2, 2, hex('#2a4654')); t.outline(); });
reg('item_lever', (t) => { t.rect(4, 11, 8, 3, hex('#858990')); t.line(8, 10, 12, 3, hex('#a87a45')); t.line(7, 10, 11, 3, hex('#7a5530')); t.rect(11, 2, 2, 2, hex('#c9ccd2')); t.outline(); });
reg('item_hopper', (t) => { const rp = ramp('#55585f', 4, 0.36); t.rect(2, 3, 12, 4, rp[2]); t.rect(2, 3, 12, 1, rp[3]); t.rect(5, 7, 6, 4, rp[1]); t.rect(7, 11, 2, 3, rp[1]); t.outline(); });

// 代表の絵(こわれたときの粉などに使う)
const alias = (a: string, b: string) => reg(a, (t) => t.copy(pic(b)));
alias('air', 'white'); alias('double_grass', 'tall_grass'); alias('sunflower', 'sunflower_top'); alias('susuki', 'susuki_top'); alias('rose_bush', 'rose_bush_top');
alias('bamboo', 'bamboo_stalk'); for (const n of ['wheat', 'carrots', 'potatoes', 'daikon', 'soybean', 'rice', 'melon_stem', 'pumpkin_stem']) alias(n, n + '_7'); alias('berry_bush', 'berry_bush_1');

/** 全部の層を1つの配列に */
export function buildTextures(): Uint8Array {
  const out = new Uint8Array(TEX_NAMES.length * 1024);
  TEX_NAMES.forEach((n, i) => out.set(pic(n).d, i * 1024));
  void TEX_ANIM;
  return out;
}
