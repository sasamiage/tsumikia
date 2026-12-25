// 地上界の生成。どのチャンクも(種, 位置)だけで決まる
import { B, OPACITY, OPAQUE, SHAPE, Shape, WATERY, st } from './blocks';
import { BI, BIOMES, isOcean } from './biomes';
import { Noise } from '../core/noise';
import { RNG, clamp, hash2, hash3, lerp, smooth } from '../core/util';
import { structuresNear, StructCtx, avoidAt } from './structures';

export const SEA = 71; // 海面(この高さまで水)
export const H = 256;
export interface GenBE { x: number; y: number; z: number; type: string; [k: string]: any }
export interface GenEnt { type: string; x: number; y: number; z: number; [k: string]: any }
export interface GenOut {
  blocks: Uint16Array;
  biomes: Uint8Array;
  tint: Uint32Array;
  be: GenBE[];
  ents: GenEnt[];
}
export interface Col { h: number; b: number; m: number; t: number; hu: number; c: number; river: number }
export interface BaseChunk { blocks: Uint16Array; top: Int16Array; biomes: Uint8Array; cols: Col[]; cx: number; cz: number }
export type Setter = (x: number, y: number, z: number, s: number, mode?: number) => void;
export type Getter = (x: number, y: number, z: number) => number;

const spl = (v: number, p: number[][]) => {
  if (v <= p[0][0]) return p[0][1];
  for (let i = 1; i < p.length; i++) if (v <= p[i][0]) { const t = (v - p[i - 1][0]) / (p[i][0] - p[i - 1][0]); return p[i - 1][1] + (p[i][1] - p[i - 1][1]) * t * t * (3 - 2 * t); }
  return p[p.length - 1][1];
};
const CONT = [[-1, 30], [-0.52, 36], [-0.3, 50], [-0.16, 62], [-0.07, 70], [0.0, 74], [0.12, 77], [0.35, 84], [1, 96]];

export class OverGen {
  dim = 0;
  nC: Noise; nE: Noise; nT: Noise; nH: Noise; nR: Noise; nHill: Noise; nRiv: Noise; nV: Noise; n3a: Noise; n3b: Noise; n3c: Noise; nd: Noise; nAq: Noise; n3m: Noise; nW: Noise; n3d: Noise; n3e: Noise;
  cache = new Map<string, BaseChunk>();
  constructor(public seed: number) {
    const n = (k: number) => new Noise(hash2(seed, k, 0x51f3));
    this.nC = n(1); this.nE = n(2); this.nT = n(3); this.nH = n(4); this.nR = n(5); this.nHill = n(6); this.nRiv = n(7); this.nV = n(8);
    this.n3a = n(9); this.n3b = n(10); this.n3c = n(11); this.nd = n(12); this.nAq = n(13); this.n3m = n(14); this.nW = n(15); this.n3d = n(16); this.n3e = n(17);
  }
  /** その列の高さと地域 */
  col(x: number, z: number): Col {
    // 少しゆがめて自然な境目にする
    const wx = x + this.nW.n2(x / 90, z / 90) * 14, wz = z + this.nW.n2(x / 90 + 300, z / 90) * 14;
    let c = this.nC.fbm2(wx / 1150, wz / 1150, 4) * 1.25 + 0.1;
    // 原点の近くは必ず陸にする
    const d0 = Math.sqrt(x * x + z * z);
    if (d0 < 420) c = lerp(0.16 + c * 0.25, c, smooth(140, 420, d0));
    const e = this.nE.fbm2(wx / 760, wz / 760, 3) * 1.3;
    const t = this.nT.fbm2(wx / 1050, wz / 1050, 3) * 1.35;
    const hu = this.nH.fbm2(wx / 820, wz / 820, 3) * 1.35;
    const v = this.nV.fbm2(wx / 520, wz / 520, 2) * 1.2;
    let m = smooth(0.12, 0.62, -e) * smooth(0.02, 0.24, c);
    if (d0 < 300) m *= smooth(120, 300, d0);
    let h = spl(c, CONT);
    const hill = this.nHill.fbm2(x / 190, z / 190, 3);
    const land = smooth(-0.1, 0.06, c);
    const flat = smooth(0.1, 0.6, e);
    h += land * (hill * 11 * (1 - flat * 0.75) + 2) + this.nHill.fbm2(x / 46 + 91, z / 46, 2) * lerp(1.4, 3.2, 1 - flat);
    if (m > 0) {
      const r = 1 - Math.abs(this.nR.fbm2(wx / 330, wz / 330, 4)) * 1.9;
      const rr = Math.max(0, r);
      h += m * (rr * rr * 92 + 14 + this.nHill.fbm2(x / 70 + 7, z / 70, 3) * 14);
    }
    // 沼: 平らに低く
    const sw = smooth(0.26, 0.42, hu) * smooth(0.05, 0.2, t) * smooth(0.55, 0.45, t) * smooth(0.0, 0.2, e) * land * (1 - m) * smooth(0.45, 0.25, c);
    if (sw > 0) h = lerp(h, SEA + 0.6 + this.nHill.n2(x / 17, z / 17) * 1.7, sw);
    // 赤土の峡谷: 台地
    const bad = smooth(0.5, 0.62, t) * smooth(-0.12, -0.3, hu) * smooth(0.0, 0.25, v) * land;
    if (bad > 0.01) { const p = smooth(-0.05, 0.12, this.nHill.fbm2(x / 130 + 40, z / 130, 3)); h += bad * (p * 26 + smooth(0.1, 0.2, this.nHill.fbm2(x / 90 - 40, z / 90, 2)) * 14); }
    // 川
    const rn = Math.abs(this.nRiv.fbm2(wx / 640, wz / 640, 3));
    let river = 0;
    if (c > -0.12) {
      const val = smooth(0.13, 0.045, rn) * (1 - m * 0.72) * smooth(-0.12, 0.0, c);
      if (h > SEA + 2) h = lerp(h, SEA + 2 + (h - SEA - 2) * 0.12, val);
      river = smooth(0.048, 0.02, rn) * (1 - smooth(0.35, 0.7, m));
      if (river > 0) h = Math.min(h, lerp(h, SEA - 4.5, river));
    }
    h = clamp(h, 6, 228);
    // 地域を決める
    let b: number;
    const cold = t < -0.42, hot = t > 0.5;
    if (h < SEA - 0.5 && river < 0.35) {
      if (c < -0.62 && v > 0.52) b = BI.mushroom_isle;
      else b = c < -0.42 ? (cold ? BI.frozen_ocean : BI.deep_ocean) : cold ? BI.frozen_ocean : t > 0.42 ? BI.warm_ocean : BI.ocean;
    } else if (river >= 0.35 && h < SEA + 0.8) b = cold ? BI.frozen_river : BI.river;
    else if (h < SEA + 2.6 && c < 0.03) b = m > 0.25 ? BI.stone_shore : cold ? BI.snowy_beach : BI.beach;
    else if (m > 0.42 && h > 118) b = t < -0.05 || h > 158 + this.nHill.n2(x / 20, z / 20) * 6 ? BI.snowy_peaks : h > 134 ? BI.stony_peaks : BI.meadow;
    else if (m > 0.3 && !hot) b = cold ? BI.snowy_taiga : v > 0.28 && t > -0.1 ? BI.onsen : t < -0.12 ? BI.taiga : BI.meadow;
    else if (cold) b = hu > 0.12 ? BI.snowy_taiga : v > 0.42 ? BI.ice_spikes : BI.snowy_plains;
    else if (t < -0.14) b = hu < -0.3 ? BI.plains : hu > 0.16 ? BI.maple_forest : BI.taiga;
    else if (hot) b = hu < -0.12 ? (bad > 0.4 ? BI.badlands : BI.desert) : hu < 0.2 ? BI.savanna : BI.jungle;
    else if (sw > 0.55) b = BI.swamp;
    else if (hu < -0.28) b = t > 0.25 ? BI.savanna : v > 0.25 ? BI.flower_field : BI.plains;
    else if (hu < 0.14) b = v > 0.22 ? BI.sakura_hills : v < -0.32 ? BI.birch_forest : hu < -0.1 ? BI.plains : BI.forest;
    else b = v > 0.2 ? BI.bamboo_grove : v < -0.12 ? BI.dark_forest : t > 0.3 ? BI.jungle : BI.maple_forest;
    return { h, b, m, t, hu, c, river };
  }
  heightAt(x: number, z: number): number { return Math.floor(this.col(x, z).h); }
  biomeAt(x: number, z: number): number { return this.col(x, z).b; }

  base(cx: number, cz: number): BaseChunk {
    const key = cx + ',' + cz;
    const hit = this.cache.get(key);
    if (hit) { this.cache.delete(key); this.cache.set(key, hit); return hit; }
    const blocks = new Uint16Array(65536), top = new Int16Array(256), biomes = new Uint8Array(256), cols: Col[] = new Array(256);
    const X = cx * 16, Z = cz * 16;
    let maxH = 0, maxM = 0;
    for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) { const q = this.col(X + x, Z + z); cols[z * 16 + x] = q; biomes[z * 16 + x] = q.b; if (q.h > maxH) maxH = q.h; if (q.m > maxM) maxM = q.m; }
    const stone = B.stone << 4, deep = B.deepstone << 4, water = B.water << 4, lava = B.lava << 4, bed = B.bedrock << 4;
    // 山の張り出し(3Dノイズ)
    const over = maxM > 0.12;
    const topY = Math.min(250, Math.ceil(maxH + (over ? 20 : 2)));
    const gy = (topY >> 2) + 2;
    let g1: Float32Array | null = null;
    if (over) { g1 = new Float32Array(25 * gy); let i = 0; for (let y = 0; y < gy; y++) for (let z = 0; z < 5; z++) for (let x = 0; x < 5; x++) g1[i++] = y * 4 < 60 ? 0 : this.n3m.n3((X + x * 4) / 34, (y * 4) / 26, (Z + z * 4) / 34) * 0.7 + this.n3m.n3((X + x * 4) / 15, (y * 4) / 13, (Z + z * 4) / 15) * 0.3; }
    // 洞窟
    const cy = ((Math.min(topY, 190) >> 2) + 2);
    const gA = new Float32Array(25 * cy), gB = new Float32Array(25 * cy), gC = new Float32Array(25 * cy), gD = new Float32Array(25 * cy), gE = new Float32Array(25 * cy);
    { let i = 0; for (let y = 0; y < cy; y++) for (let z = 0; z < 5; z++) for (let x = 0; x < 5; x++, i++) { const wx = X + x * 4, wy = y * 4, wz = Z + z * 4; gA[i] = this.n3a.n3(wx / 72, wy / 46, wz / 72); gB[i] = this.n3b.n3(wx / 72, wy / 46, wz / 72); gC[i] = this.n3c.n3(wx / 86, wy / 50, wz / 86) * 0.72 + this.n3c.n3(wx / 34, wy / 24, wz / 34) * 0.28; gD[i] = this.n3d.n3(wx / 50, wy / 34, wz / 50); gE[i] = this.n3e.n3(wx / 50, wy / 34, wz / 50); } }
    const tri = (g: Float32Array, x: number, y: number, z: number) => {
      const xi = x >> 2, yi = y >> 2, zi = z >> 2, fx = (x & 3) / 4, fy = (y & 3) / 4, fz = (z & 3) / 4;
      const o = yi * 25 + zi * 5 + xi;
      const a = g[o] + (g[o + 1] - g[o]) * fx, b = g[o + 5] + (g[o + 6] - g[o + 5]) * fx;
      const c = g[o + 25] + (g[o + 26] - g[o + 25]) * fx, d = g[o + 30] + (g[o + 31] - g[o + 30]) * fx;
      const e = a + (b - a) * fz, f = c + (d - c) * fz;
      return e + (f - e) * fy;
    };
    for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
      const q = cols[z * 16 + x], wx = X + x, wz = Z + z, ci = z * 16 + x;
      const bi = BIOMES[q.b];
      const h = Math.floor(q.h);
      const amp = over ? smooth(0.12, 0.5, q.m) * 17 : 0;
      const lim = Math.min(250, amp > 0.5 ? h + Math.ceil(amp) : h);
      const deepY = 24 + this.nd.n2(wx / 40, wz / 40) * 5;
      let t = 0;
      for (let y = 1; y <= lim; y++) {
        let sol = y <= h;
        if (amp > 0.5 && y > h - amp && y > SEA - 4) sol = q.h + tri(g1!, x, y, z) * amp > y;
        if (!sol) continue;
        blocks[(y << 8) | ci] = y < deepY ? deep : stone;
        t = y;
      }
      blocks[ci] = bed;
      for (let y = 1; y < 5; y++) if (hash3(this.seed, wx, y, wz) % 5 >= y) blocks[(y << 8) | ci] = bed;
      // 洞窟を掘る
      const under = t < SEA + 2;
      const ent = this.nAq.n2(wx / 130 + 50, wz / 130);
      const aq = this.nAq.n2(wx / 170, wz / 170);
      const aqL = 22 + Math.round(this.nAq.n2(wx / 400, wz / 400 + 9) * 12 + 10);
      const rav = Math.abs(this.nd.n2(wx / 240 + 77, wz / 240)), ravM = this.nd.n2(wx / 520, wz / 520 + 33);
      const ctop = Math.min(t, 186), t0 = t;
      for (let y = 5; y <= ctop; y++) {
        const i = (y << 8) | ci;
        if (!blocks[i]) continue;
        const depth = t - y;
        if (under && depth < 8) break;
        let carve = false;
        const a = tri(gA, x, y, z), b2 = tri(gB, x, y, z);
        let r = 0.085 + 0.05 * smooth(80, 12, y);
        if (depth < 9) r *= ent > 0.18 ? 1.05 : depth / 9 - 0.25;
        if (r > 0 && a * a + b2 * b2 < r * r) carve = true;
        if (!carve && depth > 5 && y < 64) { const d4 = tri(gD, x, y, z), e4 = tri(gE, x, y, z), r2 = 0.075 + 0.03 * smooth(60, 14, y); if (d4 * d4 + e4 * e4 < r2 * r2) carve = true; }
        if (!carve && depth > 7) { const c3 = tri(gC, x, y, z); if (c3 > 0.6 - 0.2 * smooth(66, 14, y)) carve = true; }
        if (!carve && ravM > 0.4 && t > SEA + 4 && y > 16) { const k = 0.02 * smooth(0.4, 0.5, ravM) * (0.35 + 0.65 * smooth(16, t, y)); if (rav < k) carve = true; }
        if (!carve) continue;
        if (aq > 0.36 && aq < 0.41 && y <= aqL + 1 && y > 10) continue;
        blocks[i] = y <= 10 ? lava : aq >= 0.41 && y <= aqL ? water : 0;
      }
      while (t > 0 && (!blocks[(t << 8) | ci] || blocks[(t << 8) | ci] === water)) t--;
      // 表面
      const uw = t < SEA;
      const sn = this.nd.n2(wx / 9, wz / 9);
      let topS = B[bi.top] << 4, undS = B[bi.under] << 4;
      let dep = 3 + Math.round(sn * 1.4 + 0.4), soft = 0;
      if (q.b === BI.onsen && sn > 0.5) topS = undS = B.calcite << 4;
      if (uw) {
        if (isOcean(q.b)) { if (sn > 0.55) topS = undS = B.clay << 4; else if (q.b !== BI.warm_ocean && this.nd.n2(wx / 34, wz / 34) > 0.15) topS = undS = (q.b === BI.ocean ? B.sand : B.gravel) << 4; }
        else if (bi.top === 'grass' || q.b === BI.river || q.b === BI.frozen_river) { topS = undS = (sn > 0.35 ? B.clay : t < SEA - 2 ? (sn < -0.4 ? B.gravel : B.sand) : B.dirt) << 4; if (q.b === BI.swamp) topS = undS = (sn > 0.1 ? B.mud : B.dirt) << 4; }
      }
      if (q.m > 0.2) {
        // 急な斜面は岩肌
        const hx = this.steep(cols, x, z);
        if (hx > 1.7 && t > SEA + 4) { topS = undS = B.stone << 4; if (q.b === BI.snowy_peaks && hx < 3) topS = B.snow_block << 4; }
        else if (q.b === BI.snowy_peaks) { undS = hx > 1.1 ? B.packed_ice << 4 : B.snow_block << 4; if (hx < 1.1 && this.nd.n2(wx / 13 + 40, wz / 13 - 7) > 0.34) soft = 1 + (sn > 0 ? 1 : 0) + (sn > 0.4 ? 1 : 0); }
      }
      if (q.b === BI.badlands && t > SEA + 1) { topS = t < SEA + 14 ? B.red_sand << 4 : 0; dep = 40; }
      let put = 0;
      for (let y = t; y > 4 && put <= dep; y--) {
        const i = (y << 8) | ci;
        const s = blocks[i];
        if (s !== stone && s !== deep) { if (!s && put > 0) break; if (!s) continue; break; }
        if (q.b === BI.badlands && t > SEA + 1) {
          if (put < 2 && topS) blocks[i] = topS;
          else { const band = hash2(77, (y + Math.round(this.nd.n2(wx / 120, wz / 120) * 2)) % 24, 5) % 9; blocks[i] = (band === 0 ? B.white_terracotta : band === 1 ? B.yellow_terracotta : band === 2 ? B.red_terracotta : band === 3 ? B.brown_terracotta : band < 6 ? B.orange_terracotta : B.terracotta) << 4; }
        } else if (put < soft) {
          blocks[i] = B.fresh_snow << 4;
        } else if (put === 0) {
          blocks[i] = topS === B.grass << 4 && y < SEA ? B.dirt << 4 : topS;
        } else {
          blocks[i] = undS;
          if ((q.b === BI.desert || q.b === BI.beach) && put >= 3) blocks[i] = B.sandstone << 4;
        }
        put++;
        if (put === dep && (q.b === BI.desert) && dep < 8) dep = 9;
      }
      // 海・川の水
      if (t0 < SEA) for (let y = Math.max(t + 1, 30); y <= SEA; y++) { const i = (y << 8) | ci; if (!blocks[i]) blocks[i] = water; }
      top[ci] = t;
    }
    const r: BaseChunk = { blocks, top, biomes, cols, cx, cz };
    this.cache.set(key, r);
    if (this.cache.size > 90) this.cache.delete(this.cache.keys().next().value!);
    return r;
  }
  steep(cols: Col[], x: number, z: number): number {
    const a = cols[z * 16 + Math.max(0, x - 1)].h, b = cols[z * 16 + Math.min(15, x + 1)].h, c = cols[Math.max(0, z - 1) * 16 + x].h, d = cols[Math.min(15, z + 1) * 16 + x].h;
    return Math.max(Math.abs(a - b), Math.abs(c - d)) * (x === 0 || x === 15 || z === 0 || z === 15 ? 0.8 : 0.5);
  }

  generate(cx: number, cz: number): GenOut {
    const base = this.base(cx, cz);
    const blocks = base.blocks.slice();
    const X = cx * 16, Z = cz * 16;
    const be: GenBE[] = [], ents: GenEnt[] = [];
    const get: Getter = (x, y, z) => { x -= X; z -= Z; return x < 0 || z < 0 || x > 15 || z > 15 || y < 0 || y > 255 ? 0 : blocks[(y << 8) | (z << 4) | x]; };
    /** mode 0:空気や草だけ 1:上書き 2:石だけ */
    const set: Setter = (x, y, z, s, mode = 1) => {
      x -= X; z -= Z;
      if (x < 0 || z < 0 || x > 15 || z > 15 || y < 1 || y > 254) return;
      const i = (y << 8) | (z << 4) | x;
      if (mode === 0) { const c = blocks[i]; if (c && !isSoft(c)) return; }
      else if (mode === 2) { const c = blocks[i] >> 4; if (c !== B.stone && c !== B.deepstone) return; }
      blocks[i] = s;
    };
    const r = new RNG(hash3(this.seed, cx, 17, cz));
    this.ores(base, r, set);
    this.caveDecor(blocks, cx, cz, r, be);
    // 建造物
    const ctx: StructCtx = { X, Z, cx, cz, set, get, be, ents, gen: this, inside: (x, z) => x >= X && z >= Z && x < X + 16 && z < Z + 16 };
    const under: any[] = [], surface: any[] = [];
    for (const s of structuresNear(this, cx, cz)) (s.under ? under : surface).push(s);
    for (const s of under) s.draw(ctx);
    // 木(となりのチャンクから張り出すぶんも)
    for (let ox = cx - 1; ox <= cx + 1; ox++) for (let oz = cz - 1; oz <= cz + 1; oz++) this.trees(this.base(ox, oz), set, get);
    for (const s of surface) s.draw(ctx);
    this.plants(base, blocks, r, set, get);
    this.freeze(base, blocks);
    this.animals(base, blocks, cx, cz, r, ents);
    return { blocks, biomes: base.biomes.slice(), tint: this.tints(cx, cz), be, ents };
  }
  tints(cx: number, cz: number): Uint32Array {
    // 4マスごとに地域の色を取り、なめらかにつなぐ
    const N = 9, g: number[][] = [];
    for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) { const b = BIOMES[this.col(cx * 16 + (x - 2) * 4, cz * 16 + (z - 2) * 4).b]; g.push([b.grass, b.leaf, b.water]); }
    const out = new Uint32Array(768);
    for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) for (let k = 0; k < 3; k++) {
      let r = 0, gg = 0, bb = 0, w = 0;
      const fx = x / 4 + 2, fz = z / 4 + 2;
      for (let j = Math.floor(fz) - 1; j <= Math.floor(fz) + 2; j++) for (let i = Math.floor(fx) - 1; i <= Math.floor(fx) + 2; i++) {
        const c = g[clamp(j, 0, N - 1) * N + clamp(i, 0, N - 1)][k];
        const d = Math.max(0, 1 - Math.abs(fx - i) / 2) * Math.max(0, 1 - Math.abs(fz - j) / 2);
        r += ((c >> 16) & 255) * d; gg += ((c >> 8) & 255) * d; bb += (c & 255) * d; w += d;
      }
      out[k * 256 + z * 16 + x] = ((r / w) | 0) | (((gg / w) | 0) << 8) | (((bb / w) | 0) << 16);
    }
    return out;
  }
  ores(b: BaseChunk, r: RNG, set: Setter) {
    const X = b.cx * 16, Z = b.cz * 16;
    const blob = (id: number, deepId: number, n: number, size: number, y0: number, y1: number, mode = 2) => {
      const cnt = Math.floor(n) + (r.next() < n % 1 ? 1 : 0);
      for (let k = 0; k < cnt; k++) {
        const x = r.int(16), y = r.range(y0, y1), z = r.int(16);
        const a = r.next() * 6.28, len = size / 8, dy = r.float(-1, 1);
        for (let i = 0; i < size; i++) {
          const t = i / size - 0.5, rad = Math.max(0.35, Math.sin((i / size) * Math.PI) * (size / 14));
          const px = X + x + Math.cos(a) * t * len * 2 + r.gauss() * rad, py = y + dy * t * len + r.gauss() * rad * 0.8, pz = Z + z + Math.sin(a) * t * len * 2 + r.gauss() * rad;
          const fx = Math.floor(px), fy = Math.floor(py), fz = Math.floor(pz);
          if (fx < X || fz < Z || fx > X + 15 || fz > Z + 15 || fy < 5) continue;
          const cur = b.blocks[(fy << 8) | ((fz - Z) << 4) | (fx - X)] >> 4;
          set(fx, fy, fz, (cur === B.deepstone ? deepId : id) << 4, mode);
        }
      }
    };
    const lump = (id: number, n: number, rad: number, y0: number, y1: number) => {
      for (let k = 0; k < n; k++) {
        const x = X + r.int(16), y = r.range(y0, y1), z = Z + r.int(16), a = rad * r.float(0.7, 1.2);
        for (let dy = -a; dy <= a; dy++) for (let dz = -a; dz <= a; dz++) for (let dx = -a; dx <= a; dx++) if (dx * dx + dy * dy * 1.6 + dz * dz < a * a - r.next() * 2) set(Math.round(x + dx), Math.round(y + dy), Math.round(z + dz), id << 4, 2);
      }
    };
    lump(B.dirt, 2, 3, 30, 120); lump(B.gravel, 2, 3, 10, 100); lump(B.granite, 2, 3.6, 10, 110); lump(B.diorite, 2, 3.6, 10, 110); lump(B.andesite, 2, 3.6, 10, 110); lump(B.tuff, 1, 3.6, 5, 26);
    blob(B.coal_ore, B.deep_coal_ore, 9, 15, 14, 130); blob(B.coal_ore, B.deep_coal_ore, 4, 15, 90, 190);
    blob(B.copper_ore, B.deep_copper_ore, 5, 11, 24, 86);
    blob(B.iron_ore, B.deep_iron_ore, 9, 8, 8, 74); blob(B.iron_ore, B.deep_iron_ore, 5, 8, 84, 200);
    blob(B.gold_ore, B.deep_gold_ore, 2.4, 8, 6, 34);
    blob(B.thunder_ore, B.deep_thunder_ore, 4, 7, 5, 22); blob(B.azure_ore, B.deep_azure_ore, 1.6, 7, 8, 42);
    blob(B.diamond_ore, B.deep_diamond_ore, 1.5, 6, 5, 19);
    const bi = b.biomes[136];
    if (bi === BI.badlands) blob(B.gold_ore, B.deep_gold_ore, 6, 8, 40, 100);
    if ([BI.meadow, BI.stony_peaks, BI.snowy_peaks, BI.onsen].includes(bi)) blob(B.jade_ore, B.deep_jade_ore, 7, 3, 40, 180);
    else blob(B.jade_ore, B.deep_jade_ore, 0.3, 3, 16, 60);
  }
  caveDecor(blk: Uint16Array, cx: number, cz: number, r: RNG, be: GenBE[]) {
    const X = cx * 16, Z = cz * 16;
    const reg = this.nAq.n2((X + 8) / 230 + 700, (Z + 8) / 230), reg2 = this.nAq.n2((X + 8) / 210, (Z + 8) / 210 + 900);
    const lush = reg > 0.42, drip = reg < -0.45, glow = reg2 > 0.5;
    const at = (x: number, y: number, z: number) => blk[(y << 8) | (z << 4) | x];
    const isSt = (s: number) => { const i = s >> 4; return i === B.stone || i === B.deepstone || i === B.andesite || i === B.granite || i === B.diorite || i === B.tuff || i === B.dirt; };
    if (lush || drip || glow) {
      for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) for (let y = 12; y < 62; y++) {
        const i = (y << 8) | (z << 4) | x;
        if (blk[i]) continue;
        const dn = blk[i - 256], up = blk[i + 256];
        const v = hash3(this.seed + 5, X + x, y, Z + z) % 1000;
        if (isSt(dn)) {
          if (lush) { blk[i - 256] = (v < 60 ? B.clay : B.moss) << 4; if (v > 600 && v < 760) blk[i] = B.tall_grass << 4; else if (v > 960) blk[i] = B.fern << 4; else if (v > 940) blk[i] = B.hydrangea << 4; }
          else if (drip) { if (v < 500) blk[i - 256] = B.dripstone_block << 4; if (v < 60) { blk[i] = (B.dripstone << 4) | 1 | (v < 25 && !at(x, y + 1, z) ? 6 : 0); if (v < 25 && !blk[i + 256] && !blk[i + 512]) blk[i + 256] = (B.dripstone << 4) | 1; } }
          else if (glow) { if (v < 90) blk[i] = B.glow_mushroom << 4; else if (v < 400) blk[i - 256] = B.podzol << 4; }
        } else if (isSt(up)) {
          if (lush) { blk[i + 256] = B.moss << 4; if (v < 70) { const n = 1 + (v % 5); for (let k = 0; k < n; k++) { const q = i - k * 256; if (blk[q]) break; blk[q] = (B.firefly_vine << 4) | (hash3(9, x, y - k, z) % 3 === 0 ? 1 : 0); } } }
          else if (drip) { if (v < 500) blk[i + 256] = B.dripstone_block << 4; if (v < 110) { const big = v < 50 && !blk[i - 256] && !blk[i - 512]; blk[i] = (B.dripstone << 4) | (big ? 6 : 0); if (big) blk[i - 256] = B.dripstone << 4; } }
        }
      }
    }
    // ヒカリゴケ
    for (let k = 0; k < 10; k++) {
      const x = r.int(16), y = r.range(8, 56), z = r.int(16);
      if (at(x, y, z)) continue;
      let m = 0;
      if (z > 0 && OPAQUE[at(x, y, z - 1)]) m |= 1; if (z < 15 && OPAQUE[at(x, y, z + 1)]) m |= 2; if (x > 0 && OPAQUE[at(x - 1, y, z)]) m |= 4; if (x < 15 && OPAQUE[at(x + 1, y, z)]) m |= 8;
      if (m) blk[(y << 8) | (z << 4) | x] = (B.glow_lichen << 4) | m;
    }
    // 紫水晶のかたまり
    if (r.chance(0.035)) {
      const x0 = r.range(6, 9), y0 = r.range(14, 46), z0 = r.range(6, 9), R = r.range(4, 5);
      for (let y = -R - 1; y <= R + 1; y++) for (let z = -R - 1; z <= R + 1; z++) for (let x = -R - 1; x <= R + 1; x++) {
        const d = Math.sqrt(x * x + y * y + z * z), px = x0 + x, pz = z0 + z, py = y0 + y;
        if (px < 0 || pz < 0 || px > 15 || pz > 15) continue;
        const i = (py << 8) | (pz << 4) | px;
        if (d <= R - 1.5) blk[i] = 0; else if (d <= R - 0.5) blk[i] = B.amethyst << 4; else if (d <= R + 0.3) blk[i] = B.calcite << 4; else if (d <= R + 1) blk[i] = B.basalt << 4;
      }
      for (let k = 0; k < 26; k++) {
        const d = r.int(6), dx = [0, 0, 0, 0, -1, 1][d], dy = [-1, 1, 0, 0, 0, 0][d], dz = [0, 0, -1, 1, 0, 0][d];
        let x = x0 + r.range(-1, 1), y = y0 + r.range(-1, 1), z = z0 + r.range(-1, 1);
        for (let q = 0; q < 8; q++) { const nx = x + dx, ny = y + dy, nz = z + dz; if (nx < 0 || nz < 0 || nx > 15 || nz > 15) break; const s = at(nx, ny, nz); if (s) { if (s >> 4 === B.amethyst && !at(x, y, z)) blk[(y << 8) | (z << 4) | x] = (B.amethyst_cluster << 4) | d; break; } x = nx; y = ny; z = nz; }
      }
    }
    // 小さな地下室
    for (let k = 0; k < 7; k++) {
      const x0 = r.range(4, 11), z0 = r.range(4, 11), y0 = r.range(10, 58), w = r.range(2, 3), d = r.range(2, 3);
      let open = 0, bad = false;
      for (let x = -w - 1; x <= w + 1 && !bad; x++) for (let z = -d - 1; z <= d + 1 && !bad; z++) {
        if (!OPAQUE[at(x0 + x, y0 - 1, z0 + z)] || !OPAQUE[at(x0 + x, y0 + 4, z0 + z)]) bad = true;
        const edge = Math.abs(x) === w + 1 || Math.abs(z) === d + 1;
        if (edge && !at(x0 + x, y0, z0 + z) && !at(x0 + x, y0 + 1, z0 + z)) open++;
      }
      if (bad || open < 1 || open > 5) continue;
      for (let x = -w - 1; x <= w + 1; x++) for (let z = -d - 1; z <= d + 1; z++) for (let y = -1; y <= 3; y++) {
        const i = ((y0 + y) << 8) | ((z0 + z) << 4) | (x0 + x);
        const edge = Math.abs(x) === w + 1 || Math.abs(z) === d + 1;
        if (y === -1) blk[i] = (r.chance(0.7) ? B.mossy_cobble : B.cobble) << 4;
        else if (edge) { if (blk[i]) blk[i] = B.cobble << 4; } else blk[i] = 0;
      }
      be.push({ x: X + x0, y: y0, z: Z + z0, type: 'spawner', mob: r.pick(['dorobito', 'dorobito', 'kakashi', 'suisho']) });
      blk[(y0 << 8) | (z0 << 4) | x0] = B.spawner << 4;
      for (let c = 0; c < 2; c++) { const x = r.chance(0.5) ? -w : w, z = r.range(-d, d); const i = (y0 << 8) | ((z0 + z) << 4) | (x0 + x); if (blk[i]) continue; blk[i] = (B.chest << 4) | (x < 0 ? 3 : 2); be.push({ x: X + x0 + x, y: y0, z: Z + z0 + z, type: 'chest', loot: 'dungeon', seed: r.int(1e9) }); }
      break;
    }
  }
  trees(b: BaseChunk, set: Setter, get: Getter) {
    const r = new RNG(hash3(this.seed, b.cx, 99, b.cz));
    const X = b.cx * 16, Z = b.cz * 16;
    const bio = BIOMES[b.biomes[8 * 16 + 8]];
    const place = (k: string, n: number) => {
      const cnt = Math.floor(n) + (r.next() < n % 1 ? 1 : 0);
      for (let i = 0; i < cnt; i++) {
        const x = r.int(16), z = r.int(16), s = r.int(1 << 30);
        const ci = z * 16 + x, y = b.top[ci];
        const g = b.blocks[(y << 8) | ci] >> 4;
        const here = BIOMES[b.biomes[ci]];
        if (y < SEA - (k === 'swampoak' ? 2 : 0) || y > 210) continue;
        if (here.id !== bio.id && !here.trees.some((t) => t[0] === k)) continue;
        if (g !== B.grass && g !== B.dirt && g !== B.podzol && g !== B.mycelium && g !== B.mud && g !== B.snow_block) continue;
        if (g === B.snow_block && k !== 'cedar') continue;
        if (b.blocks[((y + 1) << 8) | ci] && k !== 'swampoak') continue;
        if (avoidAt(this, X + x, Z + z)) continue;
        growTree(k, X + x, y + 1, Z + z, new RNG(s), set, get);
      }
    };
    for (const [k, n] of bio.trees) place(k, n);
    if (bio.extra.includes('spike')) {
      for (let i = 0; i < 2; i++) { const x = r.int(16), z = r.int(16), y = b.top[z * 16 + x]; if (y < SEA) continue; const h = r.chance(0.15) ? r.range(16, 30) : r.range(5, 11), rad = h > 14 ? 2.2 : 2.8; for (let k = -2; k < h; k++) { const w = rad * (1 - k / h); for (let dx = -3; dx <= 3; dx++) for (let dz = -3; dz <= 3; dz++) if (dx * dx + dz * dz <= w * w) set(X + x + dx, y + k, Z + z + dz, B.packed_ice << 4); } }
    }
    if (bio.extra.includes('onsen') && r.chance(0.45)) {
      const x = r.range(5, 10), z = r.range(5, 10), y = b.top[z * 16 + x], R = r.range(3, 5);
      if (y > SEA && !avoidAt(this, X + x, Z + z)) {
        for (let dx = -R - 1; dx <= R + 1; dx++) for (let dz = -R - 1; dz <= R + 1; dz++) {
          const d = Math.sqrt(dx * dx + dz * dz) + (hash2(3, X + x + dx, Z + z + dz) % 100) / 130;
          if (d > R + 1) continue;
          for (let q = 1; q < 6; q++) set(X + x + dx, y + q, Z + z + dz, 0);
          if (d < R - 0.4) { set(X + x + dx, y, Z + z + dz, B.water << 4); if (d < R - 1.6) set(X + x + dx, y - 1, Z + z + dz, B.water << 4); else set(X + x + dx, y - 1, Z + z + dz, B.calcite << 4); set(X + x + dx, y - 2, Z + z + dz, (d < 1.6 ? B.magma : B.calcite) << 4); }
          else { set(X + x + dx, y, Z + z + dz, (hash2(4, dx, dz) % 3 ? B.stone : B.mossy_cobble) << 4); set(X + x + dx, y - 1, Z + z + dz, B.stone << 4); if (hash2(6, X + dx, Z + dz) % 5 === 0) set(X + x + dx, y + 1, Z + z + dz, B.mossy_cobble << 4); }
        }
      }
    }
  }
  plants(b: BaseChunk, blk: Uint16Array, r: RNG, set: Setter, get: Getter) {
    const X = b.cx * 16, Z = b.cz * 16;
    const topAt = (x: number, z: number) => { let y = Math.min(250, b.top[z * 16 + x] + 1); while (y > 1 && !blk[((y - 1) << 8) | (z << 4) | x]) y--; while (y < 250 && blk[(y << 8) | (z << 4) | x]) y++; return y; };
    const soil = (s: number) => { const i = s >> 4; return i === B.grass || i === B.dirt || i === B.podzol || i === B.mycelium || i === B.moss; };
    const put = (x: number, z: number, s: number, tall = false) => {
      const y = topAt(x, z);
      if (Math.abs(y - b.top[z * 16 + x] - 1) > 1) return false;
      if (!soil(blk[((y - 1) << 8) | (z << 4) | x]) || blk[(y << 8) | (z << 4) | x]) return false;
      blk[(y << 8) | (z << 4) | x] = s;
      if (tall) blk[((y + 1) << 8) | (z << 4) | x] = s | 8;
      return true;
    };
    const bio = BIOMES[b.biomes[136]];
    const patch = (n: number, tries: number, f: (x: number, z: number) => void) => { for (let k = 0; k < n; k++) { const x0 = r.int(16), z0 = r.int(16); for (let i = 0; i < tries; i++) { const x = x0 + r.range(-4, 4), z = z0 + r.range(-4, 4); if (x >= 0 && z >= 0 && x < 16 && z < 16) f(x, z); } } };
    const has = (k: string) => bio.extra.includes(k);
    if (has('podzol')) for (let i = 0; i < 90; i++) { const x = r.int(16), z = r.int(16), y = b.top[z * 16 + x], q = (y << 8) | (z << 4) | x; if (blk[q] >> 4 === B.grass) blk[q] = B.podzol << 4; }
    for (let i = 0; i < bio.grassN; i++) { const x = r.int(16), z = r.int(16); const v = r.next(); if (v < 0.08) put(x, z, B.double_grass << 4, true); else put(x, z, (has('fern') && v < 0.5 ? B.fern : B.tall_grass) << 4); }
    if (bio.flowers.length) { const n = Math.floor(bio.flowerN / 6) + (r.next() < (bio.flowerN % 6) / 6 ? 1 : 0); patch(n, 9, (x, z) => put(x, z, B[bio.flowers[(hash2(this.seed, (X + x) >> 3, (Z + z) >> 3) + (r.chance(0.25) ? r.int(9) : 0)) % bio.flowers.length]] << 4)); }
    if (has('sunflower')) patch(1, 14, (x, z) => put(x, z, B.sunflower << 4, true));
    if (has('susuki')) patch(2, 14, (x, z) => put(x, z, B.susuki << 4, true));
    if (has('rose') && r.chance(0.3)) patch(1, 5, (x, z) => put(x, z, B.rose_bush << 4, true));
    if (has('mushroom')) patch(1, 4, (x, z) => put(x, z, (r.chance(0.5) ? B.red_mushroom : B.brown_mushroom) << 4));
    if (has('berry') && r.chance(0.35)) patch(1, 9, (x, z) => put(x, z, (B.berry_bush << 4) | r.range(1, 3)));
    if (has('pumpkin') && r.chance(0.05)) patch(1, 9, (x, z) => put(x, z, B.pumpkin << 4));
    if (has('melon') && r.chance(0.16)) patch(1, 10, (x, z) => put(x, z, B.melon << 4));
    if (has('cactus')) for (let i = 0; i < 5; i++) { const x = r.range(1, 14), z = r.range(1, 14), y = topAt(x, z); const s = blk[((y - 1) << 8) | (z << 4) | x] >> 4; if ((s === B.sand || s === B.red_sand) && y > SEA) { let ok = true; for (const [a, c] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (blk[(y << 8) | ((z + c) << 4) | (x + a)]) ok = false; if (ok) { const n = r.range(1, 3); for (let k = 0; k < n; k++) blk[((y + k) << 8) | (z << 4) | x] = B.cactus << 4; } } }
    if (has('deadbush')) for (let i = 0; i < 3; i++) { const x = r.int(16), z = r.int(16), y = topAt(x, z); const s = blk[((y - 1) << 8) | (z << 4) | x] >> 4; if ((s === B.sand || s === B.red_sand || s === B.terracotta) && !blk[(y << 8) | (z << 4) | x]) blk[(y << 8) | (z << 4) | x] = B.dead_bush << 4; }
    // 水辺
    for (let i = 0; i < (has('cane') ? 16 : 7); i++) {
      const x = r.range(1, 14), z = r.range(1, 14), y = SEA + 1, q = (y << 8) | (z << 4) | x;
      const s = blk[q - 256] >> 4;
      if (blk[q] || !(s === B.sand || s === B.grass || s === B.dirt || s === B.red_sand || s === B.mud)) continue;
      if (blk[q - 255] >> 4 !== B.water && blk[q - 257] >> 4 !== B.water && blk[q - 240] >> 4 !== B.water && blk[q - 272] >> 4 !== B.water) continue;
      const n = r.range(2, 4); for (let k = 0; k < n; k++) blk[q + k * 256] = B.sugar_cane << 4;
    }
    if (has('lily')) for (let i = 0; i < 12; i++) { const x = r.int(16), z = r.int(16), q = ((SEA + 1) << 8) | (z << 4) | x; if (!blk[q] && blk[q - 256] === B.water << 4) blk[q] = (r.chance(0.25) ? B.lotus : B.lily_pad) << 4; }
    // 海の中
    for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
      const y = b.top[z * 16 + x];
      if (y >= SEA - 1) continue;
      const bi = b.biomes[z * 16 + x];
      if (bi === BI.frozen_ocean || bi === BI.frozen_river) continue;
      const q = ((y + 1) << 8) | (z << 4) | x;
      if (blk[q] !== B.water << 4) continue;
      const g = blk[q - 256] >> 4;
      if (g !== B.sand && g !== B.gravel && g !== B.dirt && g !== B.clay && g !== B.mud) continue;
      const v = r.next(), dn = this.nd.n2((X + x) / 40 + 500, (Z + z) / 40);
      if (bi === BI.warm_ocean) {
        if (dn > 0.1 && y < SEA - 5) { if (v < 0.3) { const k = ['tube', 'brain', 'bubble', 'fire', 'horn'][hash2(5, (X + x) >> 2, (Z + z) >> 2) % 5]; const n = r.range(1, 3); for (let j = 0; j < n && y + 1 + j < SEA - 1; j++) blk[q + j * 256] = B['coral_' + k] << 4; if (y + 1 + n < SEA) blk[q + n * 256] = B['coral_fan_' + k] << 4; } else if (v < 0.5) blk[q] = B['coral_fan_' + ['tube', 'brain', 'bubble', 'fire', 'horn'][r.int(5)]] << 4; }
        else if (v < 0.16) blk[q] = B.seagrass << 4;
      } else if (isOcean(bi) && dn > 0.25 && v < 0.12 && y < SEA - 5) { const n = Math.min(SEA - y - 1, r.range(4, 18)); for (let j = 0; j < n; j++) blk[q + j * 256] = B.kelp << 4; }
      else if (v < (dn > 0 ? 0.25 : 0.06)) blk[q] = B.seagrass << 4;
    }
    void set; void get;
  }
  freeze(b: BaseChunk, blk: Uint16Array) {
    for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
      const bi = BIOMES[b.biomes[z * 16 + x]];
      const q = b.cols[z * 16 + x];
      let y = 254;
      while (y > 1 && !blk[(y << 8) | (z << 4) | x]) y--;
      const cold = bi.rain === 2 || (q.m > 0.25 && y > 150 - q.t * 40);
      if (!cold) continue;
      const i = (y << 8) | (z << 4) | x, s = blk[i];
      if (s === B.water << 4) { if (y === SEA) blk[i] = B.ice << 4; continue; }
      if (WATERY[s >> 4]) continue;
      if (OPAQUE[s] || SHAPE[s >> 4] === Shape.CUBE && OPACITY[s] > 0) { if (y < 250 && s >> 4 !== B.fresh_snow && s >> 4 !== B.ice && s >> 4 !== B.packed_ice && s >> 4 !== B.magma) blk[i + 256] = B.snow << 4; }
    }
  }
  animals(b: BaseChunk, blk: Uint16Array, cx: number, cz: number, r: RNG, ents: GenEnt[]) {
    const bio = BIOMES[b.biomes[136]];
    if (bio.animals.length && r.chance(0.13)) {
      let tot = 0;
      for (const a of bio.animals) tot += a[1];
      let k = r.next() * tot, type = bio.animals[0][0];
      for (const a of bio.animals) { k -= a[1]; if (k <= 0) { type = a[0]; break; } }
      const n = r.range(2, 4);
      for (let i = 0; i < n; i++) {
        const x = r.int(16), z = r.int(16), y = b.top[z * 16 + x] + 1;
        if (y <= SEA || blk[(y << 8) | (z << 4) | x] && OPAQUE[blk[(y << 8) | (z << 4) | x]]) continue;
        const g = blk[((y - 1) << 8) | (z << 4) | x] >> 4;
        if (!OPAQUE[g << 4]) continue;
        ents.push({ type, x: cx * 16 + x + 0.5, y, z: cz * 16 + z + 0.5, baby: r.chance(0.1) });
      }
    }
  }
}
export function isSoft(s: number): boolean {
  const id = s >> 4;
  if (!id) return true;
  const sh = SHAPE[id];
  return sh === Shape.CROSS || sh === Shape.TALL || sh === Shape.SNOW || sh === Shape.VINE || (OPACITY[s] === 1 && sh === Shape.CUBE && id !== B.ice && !WATERY[id]);
}

// ======================== 木 ========================
export function growTree(kind: string, x: number, y: number, z: number, r: RNG, set: Setter, get: Getter): void {
  const L = (n: string, m = 0) => (B[n] << 4) | m;
  const log = (n: string, x: number, y: number, z: number, ax = 0) => set(x, y, z, L(n + '_log', ax), 0);
  const leaf = (n: string, x: number, y: number, z: number) => { set(x, y, z, L(n + '_leaves'), 0); };
  const blob = (n: string, cx: number, cy: number, cz: number, rx: number, ry: number, hole = 0.25) => {
    for (let dy = -Math.ceil(ry); dy <= ry; dy++) for (let dz = -Math.ceil(rx); dz <= rx; dz++) for (let dx = -Math.ceil(rx); dx <= rx; dx++) {
      const d = (dx * dx + dz * dz) / (rx * rx + 0.3) + (dy * dy) / (ry * ry + 0.3);
      if (d <= 1 && !(d > 0.72 && r.next() < hole)) leaf(n, cx + dx, cy + dy, cz + dz);
    }
  };
  const root = () => { const g = get(x, y - 1, z) >> 4; if (g === B.grass) set(x, y - 1, z, L('dirt')); };
  root();
  switch (kind) {
    case 'oak':
    case 'swampoak': {
      if (kind === 'oak' && r.chance(0.12)) {
        // 大きなナラ
        const h = r.range(8, 12);
        for (let i = 0; i < h; i++) log('oak', x, y + i, z);
        blob('oak', x, y + h, z, 3, 2.4);
        for (let k = 0; k < 4; k++) {
          const a = r.next() * 6.28, l = r.range(2, 4), by = y + r.range(4, h - 2);
          for (let i = 1; i <= l; i++) log('oak', Math.round(x + Math.cos(a) * i), by + (i >> 1), Math.round(z + Math.sin(a) * i), Math.abs(Math.cos(a)) > 0.7 ? 1 : 2);
          blob('oak', Math.round(x + Math.cos(a) * l), by + (l >> 1) + 1, Math.round(z + Math.sin(a) * l), 2.3, 1.7);
        }
        return;
      }
      const h = r.range(4, 6);
      const w = kind === 'swampoak' ? 3 : 2;
      for (let dy = h - 3; dy <= h; dy++) { const rad = dy >= h - 1 ? w - 1 : w; for (let dx = -rad; dx <= rad; dx++) for (let dz = -rad; dz <= rad; dz++) { if (Math.abs(dx) === rad && Math.abs(dz) === rad && (dy === h || r.chance(0.5))) continue; leaf('oak', x + dx, y + dy, z + dz); } }
      for (let i = 0; i < h; i++) { const c = get(x, y + i, z) >> 4; if (c === B.water) set(x, y + i, z, L('oak_log')); else log('oak', x, y + i, z); }
      if (kind === 'swampoak') for (let k = 0; k < 10; k++) { const d = r.int(4), a = [[0, -4], [0, 4], [-4, 0], [4, 0]][d]; const q = r.range(-2, 2), vx = x + (a[0] || q), vz = z + (a[1] || q); const n = r.range(2, 4); for (let i = 0; i < n; i++) { const c = get(vx, y + h - 2 - i, vz); if (c) break; set(vx, y + h - 2 - i, vz, L('vine', [2, 1, 8, 4][d]), 0); } }
      return;
    }
    case 'birch': {
      const h = r.range(5, 8);
      for (let dy = h - 3; dy <= h; dy++) { const rad = dy >= h - 1 ? 1 : 2; for (let dx = -rad; dx <= rad; dx++) for (let dz = -rad; dz <= rad; dz++) { if (Math.abs(dx) === rad && Math.abs(dz) === rad && (dy === h || r.chance(0.6))) continue; leaf('birch', x + dx, y + dy, z + dz); } }
      for (let i = 0; i < h; i++) log('birch', x, y + i, z);
      return;
    }
    case 'cedar': {
      const h = r.range(7, 13);
      let rad = 0;
      for (let dy = h + 1; dy >= 2; dy--) {
        const k = h + 1 - dy;
        rad = k === 0 ? 0 : k < 3 ? 1 : k % 3 === 0 ? Math.max(1, rad - 1) : Math.min(3.2, rad + 0.9);
        const q = Math.floor(rad);
        for (let dx = -q; dx <= q; dx++) for (let dz = -q; dz <= q; dz++) if (dx * dx + dz * dz <= rad * rad + 0.6) leaf('cedar', x + dx, y + dy, z + dz);
      }
      for (let i = 0; i < h; i++) log('cedar', x, y + i, z);
      return;
    }
    case 'sakura': {
      const h = r.range(4, 6);
      for (let i = 0; i < h; i++) log('sakura', x, y + i, z);
      const n = r.range(3, 4), a0 = r.next() * 6.28;
      const tips: number[][] = [[x, y + h, z]];
      for (let k = 0; k < n; k++) {
        const a = a0 + (k * 6.28) / n + r.float(-0.3, 0.3), l = r.range(3, 4);
        for (let i = 1; i <= l; i++) log('sakura', Math.round(x + Math.cos(a) * i), y + h - 2 + Math.round(i * 0.7), Math.round(z + Math.sin(a) * i), Math.abs(Math.cos(a)) > 0.7 ? 1 : 2);
        tips.push([Math.round(x + Math.cos(a) * l), y + h - 1 + Math.round(l * 0.7), Math.round(z + Math.sin(a) * l)]);
      }
      for (const t of tips) blob('sakura', t[0], t[1] + 1, t[2], 3, 1.9, 0.2);
      for (let k = 0; k < 14; k++) { const a = r.next() * 6.28, d = r.float(2.5, 5.5); const vx = Math.round(x + Math.cos(a) * d), vz = Math.round(z + Math.sin(a) * d); const vy = y + h; if (get(vx, vy, vz) >> 4 === B.sakura_leaves || get(vx, vy + 1, vz) >> 4 === B.sakura_leaves) leaf('sakura', vx, vy - 1, vz); }
      return;
    }
    case 'maple': {
      const h = r.range(5, 7);
      for (let i = 0; i < h; i++) log('maple', x, y + i, z);
      blob('maple', x, y + h, z, 2.8, 2.2);
      for (let k = 0; k < 3; k++) { const a = r.next() * 6.28; const bx = Math.round(x + Math.cos(a) * 2), bz = Math.round(z + Math.sin(a) * 2), by = y + h - r.range(1, 2); log('maple', Math.round(x + Math.cos(a)), by, Math.round(z + Math.sin(a)), Math.abs(Math.cos(a)) > 0.7 ? 1 : 2); blob('maple', bx, by, bz, 1.9, 1.3); }
      return;
    }
    case 'mahogany': {
      const h = r.range(5, 10);
      for (let dy = h - 2; dy <= h; dy++) { const rad = dy === h ? 1 : 2; for (let dx = -rad; dx <= rad; dx++) for (let dz = -rad; dz <= rad; dz++) { if (Math.abs(dx) === rad && Math.abs(dz) === rad && r.chance(0.6)) continue; leaf('mahogany', x + dx, y + dy, z + dz); } }
      for (let i = 0; i < h; i++) { log('mahogany', x, y + i, z); if (r.chance(0.35)) set(x, y + i, z - 1, L('vine', 2), 0); if (r.chance(0.35)) set(x, y + i, z + 1, L('vine', 1), 0); if (r.chance(0.35)) set(x - 1, y + i, z, L('vine', 8), 0); if (r.chance(0.35)) set(x + 1, y + i, z, L('vine', 4), 0); }
      return;
    }
    case 'bigmahogany': {
      const h = r.range(15, 25);
      for (let i = -2; i < h; i++) for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { if (i < 0) { const c = get(x + a, y + i, z + b); if (c && OPAQUE[c]) continue; set(x + a, y + i, z + b, L('mahogany_log')); } else log('mahogany', x + a, y + i, z + b); }
      blob('mahogany', x, y + h, z, 5, 2);
      blob('mahogany', x + 1, y + h + 1, z + 1, 3.4, 1.6);
      for (let k = 0; k < 4; k++) { const a = r.next() * 6.28, by = y + r.range(8, h - 4), l = r.range(3, 5); for (let i = 1; i <= l; i++) log('mahogany', Math.round(x + 0.5 + Math.cos(a) * i), by + (i >> 1), Math.round(z + 0.5 + Math.sin(a) * i)); blob('mahogany', Math.round(x + 0.5 + Math.cos(a) * l), by + (l >> 1) + 1, Math.round(z + 0.5 + Math.sin(a) * l), 2.6, 1.3); }
      for (let i = 0; i < h; i++) for (const [a, b, m] of [[-1, 0, 8], [2, 0, 4], [0, -1, 2], [0, 2, 1], [-1, 1, 8], [2, 1, 4], [1, -1, 2], [1, 2, 1]]) if (r.chance(0.3)) set(x + a, y + i, z + b, L('vine', m), 0);
      return;
    }
    case 'jbush': log('mahogany', x, y, z); blob('mahogany', x, y + 1, z, 2, 1.4); return;
    case 'acacia': {
      const h = r.range(4, 6), a = r.next() * 6.28;
      let bx = x, bz = z;
      for (let i = 0; i < h; i++) { if (i >= h - 3) { bx = Math.round(x + Math.cos(a) * (i - h + 4)); bz = Math.round(z + Math.sin(a) * (i - h + 4)); } log('acacia', bx, y + i, bz); }
      const flat = (cx: number, cy: number, cz: number, w: number) => { for (let dx = -w; dx <= w; dx++) for (let dz = -w; dz <= w; dz++) { if (dx * dx + dz * dz <= w * w + 1) leaf('acacia', cx + dx, cy, cz + dz); if (dx * dx + dz * dz <= (w - 1.6) * (w - 1.6)) leaf('acacia', cx + dx, cy + 1, cz + dz); } };
      flat(bx, y + h, bz, 3);
      if (r.chance(0.6)) { const q = a + 3.14; const ex = Math.round(x + Math.cos(q) * 2), ez = Math.round(z + Math.sin(q) * 2); log('acacia', Math.round(x + Math.cos(q)), y + h - 3, Math.round(z + Math.sin(q))); log('acacia', ex, y + h - 2, ez); flat(ex, y + h - 1, ez, 2); }
      return;
    }
    case 'ebony': {
      const h = r.range(6, 8);
      for (let i = -1; i < h; i++) for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { if (i < 0) { const c = get(x + a, y + i, z + b); if (c && OPAQUE[c]) continue; } log('ebony', x + a, y + i, z + b); }
      blob('ebony', x, y + h - 1, z, 4, 1.5, 0.15); blob('ebony', x + 1, y + h, z + 1, 3.6, 1.4, 0.15);
      return;
    }
    case 'bamboo': {
      const h = r.range(6, 13);
      for (let i = 0; i < h; i++) { const c = get(x, y + i, z); if (c && !isSoft(c)) return; set(x, y + i, z, L('bamboo', 1 | (i === h - 1 ? 4 : i === h - 2 ? 4 : i === h - 3 ? 2 : 0)), 0); }
      return;
    }
    case 'bigshroom': {
      const red = r.chance(0.5), h = r.range(5, 7), cap = L(red ? 'red_mushroom_block' : 'brown_mushroom_block'), stem = L('mushroom_stem');
      for (let i = 0; i < h; i++) set(x, y + i, z, stem, 0);
      if (red) { for (let dy = h - 3; dy <= h; dy++) { const w = dy === h ? 1 : 2; for (let dx = -w; dx <= w; dx++) for (let dz = -w; dz <= w; dz++) { if (dy < h && Math.abs(dx) < w && Math.abs(dz) < w) continue; if (dy < h && Math.abs(dx) === w && Math.abs(dz) === w) continue; set(x + dx, y + dy, z + dz, cap, 0); } } }
      else for (let dx = -3; dx <= 3; dx++) for (let dz = -3; dz <= 3; dz++) if (Math.abs(dx) + Math.abs(dz) < 6) set(x + dx, y + h, z + dz, cap, 0);
      return;
    }
    case 'emberwood':
    case 'azurewood': {
      const h = r.range(5, 11), lv = L(kind + '_leaves');
      for (let i = 0; i < h; i++) set(x, y + i, z, L(kind + '_log'), 0);
      for (let dy = h - 3; dy <= h; dy++) { const w = dy === h ? 1 : dy === h - 1 ? 2 : 3; for (let dx = -w; dx <= w; dx++) for (let dz = -w; dz <= w; dz++) { const e = Math.max(Math.abs(dx), Math.abs(dz)); if (Math.abs(dx) === w && Math.abs(dz) === w) continue; if (dy < h - 1 && (e < w || r.chance(0.25))) continue; if (dx === 0 && dz === 0 && dy < h) continue; set(x + dx, y + dy, z + dz, r.chance(0.07) ? L('shroom_light') : lv, 0); } }
      return;
    }
    case 'startree': {
      const h = r.range(6, 12);
      for (let i = 0; i < h; i++) set(x, y + i, z, L('starlit_pillar'), 0);
      for (let k = 0; k < 5; k++) { const a = r.next() * 6.28, l = r.range(2, 4), by = y + r.range(3, h - 1); for (let i = 1; i <= l; i++) set(Math.round(x + Math.cos(a) * i), by + (i >> 1), Math.round(z + Math.sin(a) * i), L('starlit_block'), 0); const tx = Math.round(x + Math.cos(a) * l), tz = Math.round(z + Math.sin(a) * l); set(tx, by + (l >> 1) + 1, tz, L('star_rod', 0), 0); if (r.chance(0.6) && (tx !== x || tz !== z)) set(tx, by + (l >> 1) - 1, tz, L('star_fruit', 0), 0); }
      set(x, y + h, z, L('star_rod', 0), 0);
      return;
    }
  }
}
void st;
