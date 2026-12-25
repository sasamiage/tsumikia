// 灼熱界(天井のある炎の地底)と星界(宙にうかぶ島々)の生成
import { B, OPAQUE } from './blocks';
import { BI, BIOMES } from './biomes';
import { Noise } from '../core/noise';
import { RNG, clamp, hash2, hash3, smooth } from '../core/util';
import { Builder, structuresNear, Place, Struct, StructCtx } from './structures';
import { GenBE, GenEnt, GenOut, Getter, Setter, growTree } from './gen';

const tints = (biomes: Uint8Array) => { const o = new Uint32Array(768); const rev = (c: number) => ((c >> 16) & 255) | (c & 0xff00) | ((c & 255) << 16); for (let i = 0; i < 256; i++) { const b = BIOMES[biomes[i]]; o[i] = rev(b.grass); o[256 + i] = rev(b.leaf); o[512 + i] = rev(b.water); } return o; };

abstract class BaseGen {
  abstract dim: number;
  places: Place[] = [];
  constructor(public seed: number) {}
  abstract biomeAt(x: number, z: number): number;
  abstract heightAt(x: number, z: number): number;
  abstract generate(cx: number, cz: number): GenOut;
  col(x: number, z: number) { return { m: 0, b: this.biomeAt(x, z), h: this.heightAt(x, z) }; }
  tools(blocks: Uint16Array, cx: number, cz: number) {
    const X = cx * 16, Z = cz * 16;
    const get: Getter = (x, y, z) => { x -= X; z -= Z; return x < 0 || z < 0 || x > 15 || z > 15 || y < 0 || y > 255 ? 0 : blocks[(y << 8) | (z << 4) | x]; };
    const set: Setter = (x, y, z, s, mode = 1) => {
      x -= X; z -= Z;
      if (x < 0 || z < 0 || x > 15 || z > 15 || y < 1 || y > 254) return;
      const i = (y << 8) | (z << 4) | x;
      if (mode === 0 && blocks[i] && OPAQUE[blocks[i]]) return;
      if (mode === 2 && blocks[i] >> 4 !== B.scorched_rock) return;
      blocks[i] = s;
    };
    return { get, set, X, Z };
  }
}

// ======================== 灼熱界 ========================
export const LAVA_SEA = 31;
export class EmberGen extends BaseGen {
  dim = 1;
  n1: Noise; n2: Noise; n3: Noise; nb: Noise; nc: Noise; nd: Noise;
  constructor(seed: number) {
    super(seed);
    const n = (k: number) => new Noise(hash2(seed, k, 0x7a11));
    this.n1 = n(1); this.n2 = n(2); this.n3 = n(3); this.nb = n(4); this.nc = n(5); this.nd = n(6);
    this.places = [
      { type: 'ember_fort', gap: 22, sep: 6, salt: 3001, rad: 5, ok: () => true, make: emberFort },
      { type: 'mogura_den', gap: 20, sep: 6, salt: 3002, rad: 2, ok: (g, x, z, b) => b !== BI.basalt_land, make: moguraDen },
      { type: 'ember_ruin', gap: 16, sep: 5, salt: 3003, rad: 1, ok: () => true, make: emberRuin },
    ];
  }
  biomeAt(x: number, z: number): number {
    const a = this.nb.fbm2(x / 260, z / 260, 2) * 1.3, b = this.nc.fbm2(x / 260, z / 260, 2) * 1.3;
    if (a > 0.3 && b < 0.32) return BI.ember_forest;
    if (a < -0.3 && b < 0.3) return BI.azure_forest;
    if (b > 0.36) return BI.basalt_land;
    if (b < -0.34) return BI.ash_valley;
    return BI.ember_wastes;
  }
  heightAt(): number { return 64; }
  generate(cx: number, cz: number): GenOut {
    const blocks = new Uint16Array(65536), biomes = new Uint8Array(256), be: GenBE[] = [], ents: GenEnt[] = [];
    const { get, set, X, Z } = this.tools(blocks, cx, cz);
    for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) biomes[z * 16 + x] = this.biomeAt(X + x, Z + z);
    const G = new Float32Array(25 * 34);
    let i = 0;
    for (let y = 0; y < 34; y++) for (let z = 0; z < 5; z++) for (let x = 0; x < 5; x++) {
      const wx = X + x * 4, wy = y * 4, wz = Z + z * 4;
      let d = this.n1.n3(wx / 76, wy / 48, wz / 76) * 0.75 + this.n2.n3(wx / 30, wy / 26, wz / 30) * 0.36 + this.n3.n3(wx / 13, wy / 11, wz / 13) * 0.1;
      d -= 0.17;
      d += smooth(34, 8, wy) * 0.72 + smooth(98, 124, wy) * 1.25 - smooth(30, 46, wy) * smooth(92, 60, wy) * 0.16;
      G[i++] = d;
    }
    const rock = B.scorched_rock << 4, lava = B.lava << 4, bed = B.bedrock << 4;
    for (let y = 0; y < 128; y++) for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
      const xi = x >> 2, yi = y >> 2, zi = z >> 2, fx = (x & 3) / 4, fy = (y & 3) / 4, fz = (z & 3) / 4, o = yi * 25 + zi * 5 + xi;
      const a = G[o] + (G[o + 1] - G[o]) * fx, b = G[o + 5] + (G[o + 6] - G[o + 5]) * fx, c = G[o + 25] + (G[o + 26] - G[o + 25]) * fx, d = G[o + 30] + (G[o + 31] - G[o + 30]) * fx;
      const e = a + (b - a) * fz, v = e + (c + (d - c) * fz - e) * fy;
      const q = (y << 8) | (z << 4) | x;
      if (y === 0 || y === 127 || (y < 4 && hash3(this.seed, X + x, y, Z + z) % 4 >= y) || (y > 123 && hash3(this.seed, X + x, y, Z + z) % 4 >= 127 - y)) blocks[q] = bed;
      else if (v > 0) blocks[q] = rock;
      else if (y <= LAVA_SEA) blocks[q] = lava;
    }
    // 表面
    const r = new RNG(hash3(this.seed, cx, 21, cz));
    for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
      const bi = biomes[z * 16 + x], bd = BIOMES[bi], ci = (z << 4) | x;
      const sn = this.nd.n2((X + x) / 11, (Z + z) / 11), sn2 = this.nd.n2((X + x) / 38 + 50, (Z + z) / 38);
      let dep = 0;
      for (let y = 123; y > 3; y--) {
        const q = (y << 8) | ci;
        if (blocks[q] !== rock) { dep = 0; continue; }
        const up = blocks[q + 256];
        if (dep === 0 && up !== 0 && up !== lava) { dep = 9; continue; }
        if (dep >= 4) continue;
        const lv = up === lava || (dep > 0 && y < LAVA_SEA);
        if (dep === 0) {
          if (lv) blocks[q] = (sn > 0.2 ? B.magma : B.scorched_rock) << 4;
          else if (y <= LAVA_SEA + 3 && sn2 > 0.25) blocks[q] = (sn > 0 ? B.gravel : B.ash_sand) << 4;
          else if (bi === BI.basalt_land) blocks[q] = (sn > 0.25 ? B.blackstone : B.basalt) << 4;
          else if (bi === BI.ash_valley) blocks[q] = (sn > 0.45 ? B.gravel : B.ash_sand) << 4;
          else blocks[q] = B[bd.top] << 4;
        } else if (bi === BI.basalt_land) blocks[q] = (sn > 0.25 ? B.blackstone : B.basalt) << 4;
        else if (bi === BI.ash_valley && dep < 3) blocks[q] = B.ash_sand << 4;
        dep++;
      }
    }
    // 鉱石
    const vein = (id: number, n: number, size: number, y0: number, y1: number) => { for (let k = 0; k < n; k++) { let x = X + r.int(16), y = r.range(y0, y1), z = Z + r.int(16); for (let j = 0; j < size; j++) { set(x, y, z, id << 4, 2); x += r.range(-1, 1); y += r.range(-1, 1); z += r.range(-1, 1); } } };
    vein(B.quartz_ore, 13, 11, 10, 118); vein(B.ember_gold_ore, 9, 9, 10, 118); vein(B.magma, 4, 26, 26, 38); vein(B.blackstone, 3, 30, 8, 60); vein(B.gravel, 1, 26, 8, 110);
    if (r.chance(0.55)) vein(B.meteor_ore, 1, 2, 8, 24);
    // 建造物
    const ctx: StructCtx = { X, Z, cx, cz, set, get, be, ents, gen: this, inside: (x, z) => x >= X && z >= Z && x < X + 16 && z < Z + 16 };
    for (const s of structuresNear(this, cx, cz)) s.draw(ctx);
    // 飾り
    const floor = (x: number, z: number, y: number) => { while (y > 32 && blocks[(y << 8) | (z << 4) | x]) y--; while (y > 32 && !blocks[(y << 8) | (z << 4) | x]) y--; return y; };
    const bm = biomes[136];
    for (let k = 0; k < 3; k++) { // 輝石のつらら
      const x = r.range(2, 13), z = r.range(2, 13); let y = r.range(50, 118);
      while (y < 122 && !blocks[(y << 8) | (z << 4) | x]) y++;
      if (y >= 122 || !OPAQUE[blocks[(y << 8) | (z << 4) | x]] || blocks[((y - 1) << 8) | (z << 4) | x]) continue;
      if (!r.chance(0.45)) continue;
      const pts = [[x, y - 1, z]]; set(X + x, y - 1, Z + z, B.shine_stone << 4);
      for (let j = 0; j < 160; j++) { const p = pts[r.int(pts.length)], d = r.int(6), nx = p[0] + [0, 0, 0, 0, -1, 1][d], ny = p[1] + [-1, 1, 0, 0, 0, 0][d], nz = p[2] + [0, 0, -1, 1, 0, 0][d]; if (nx < 0 || nz < 0 || nx > 15 || nz > 15 || ny < y - 9 || blocks[(ny << 8) | (nz << 4) | nx]) continue; if (Math.abs(nx - x) + Math.abs(nz - z) > 5) continue; blocks[(ny << 8) | (nz << 4) | nx] = B.shine_stone << 4; pts.push([nx, ny, nz]); if (pts.length > 34) break; }
    }
    for (let k = 0; k < (bm === BI.ember_forest || bm === BI.azure_forest ? 3 : 1); k++) {
      const x = r.int(16), z = r.int(16), y = floor(x, z, r.range(40, 110)), g = blocks[(y << 8) | (z << 4) | x] >> 4;
      if (r.chance(0.6)) for (let j = 0; j < 16; j++) { const a = clamp(x + r.range(-4, 4), 0, 15), c = clamp(z + r.range(-4, 4), 0, 15), h = floor(a, c, y + 4), q = (h << 8) | (c << 4) | a; const s = blocks[q] >> 4; if (blocks[q + 256]) continue; if (s === B.scorched_rock && g === B.scorched_rock) blocks[q + 256] = B.fire << 4; else if (s === B.ash_sand && r.chance(0.4)) blocks[q + 256] = B.azure_fire << 4; }
    }
    if (r.chance(0.35)) { const x = r.int(16), z = r.int(16), y = r.range(60, 116), q = (y << 8) | (z << 4) | x; if (blocks[q] === rock && !blocks[q - 256]) blocks[q] = lava; } // 溶岩の滝の元
    for (let k = 0; k < 30; k++) {
      const x = r.int(16), z = r.int(16), y = floor(x, z, r.range(34, 116)), q = (y << 8) | (z << 4) | x, g = blocks[q] >> 4;
      if (blocks[q + 256]) continue;
      if (g === B.ember_nylium) blocks[q + 256] = (r.chance(0.3) ? B.emberwood_sapling : B.red_mushroom) << 4;
      else if (g === B.azure_nylium) blocks[q + 256] = (r.chance(0.3) ? B.azurewood_sapling : B.glow_mushroom) << 4;
      else if (g === B.scorched_rock && r.chance(0.08)) blocks[q + 256] = (r.chance(0.5) ? B.red_mushroom : B.brown_mushroom) << 4;
    }
    // 木(となりのチャンクぶんも。床は高さが場所で変わるので、このチャンクの中心寄りにだけ生やす)
    if (bm === BI.ember_forest || bm === BI.azure_forest) for (let k = 0; k < 9; k++) {
      const x = r.range(3, 12), z = r.range(3, 12), y = floor(x, z, r.range(36, 112)), g = blocks[(y << 8) | (z << 4) | x] >> 4;
      if (g !== B.ember_nylium && g !== B.azure_nylium) continue;
      let ok = true; for (let j = 1; j < 8; j++) if (OPAQUE[blocks[((y + j) << 8) | (z << 4) | x]]) ok = false;
      if (ok) growTree(g === B.ember_nylium ? 'emberwood' : 'azurewood', X + x, y + 1, Z + z, new RNG(r.int(1 << 30)), set, get);
    }
    if (bm === BI.basalt_land) for (let k = 0; k < 5; k++) { // 玄武岩の柱
      const x0 = r.int(16), z0 = r.int(16), y = floor(x0, z0, r.range(34, 100)), h = r.range(3, 11);
      for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) { const x = x0 + dx, z = z0 + dz; if (x < 0 || z < 0 || x > 15 || z > 15) continue; const t = h - (Math.abs(dx) + Math.abs(dz)) * r.range(1, 3); for (let j = -1; j < t; j++) set(X + x, y + j, Z + z, B.basalt << 4, 0); }
    }
    if (bm === BI.ash_valley && r.chance(0.12)) { // 大きな骨
      const y = floor(8, 8, r.range(40, 90)), ax = r.chance(0.5);
      for (let j = 0; j < 12; j++) set(X + (ax ? j + 2 : 8), y + 5 - Math.round(Math.abs(j - 6) * 0.4), Z + (ax ? 8 : j + 2), (B.bone_block << 4) | (ax ? 1 : 2));
      for (let j = 1; j < 11; j += 2) for (const s of [-1, 1]) for (let q = 0; q < 5; q++) { const o = q < 1 ? 1 : q < 4 ? 2 : 1; set(X + (ax ? j + 2 : 8 + s * o), y + 5 - q, Z + (ax ? 8 + s * o : j + 2), B.bone_block << 4); }
    }
    return { blocks, biomes, tint: tints(biomes), be, ents };
  }
}
/** 焦土レンガの砦: 長い渡り廊下と小部屋 */
function emberFort(gen: any, x: number, z: number, seed: number): Struct {
  const r = new RNG(seed), y = 58 + r.int(8);
  type S = { x: number; z: number; d: number; len: number; k: string; seed: number };
  const segs: S[] = [], used = new Set<string>();
  const D = [[0, -1], [0, 1], [-1, 0], [1, 0]];
  const go = (px: number, pz: number, d: number, n: number) => {
    const key = px + ',' + pz + ',' + (d >> 1);
    if (n > 5 || segs.length > 34 || used.has(key) || Math.abs(px - x) > 66 || Math.abs(pz - z) > 66) return;
    used.add(key);
    const len = 14, ex = px + D[d][0] * len, ez = pz + D[d][1] * len;
    segs.push({ x: px, z: pz, d, len, k: r.pick(['open', 'open', 'hall', 'hall']), seed: r.int(1 << 30) });
    const end = n > 2 && r.chance(0.35);
    segs.push({ x: ex, z: ez, d, len: 0, k: end ? r.pick(['blaze', 'chest', 'garden', 'blaze']) : 'cross', seed: r.int(1 << 30) });
    if (end) return;
    go(ex, ez, d, n + 1);
    if (r.chance(0.6)) go(ex, ez, d < 2 ? 2 + r.int(2) : r.int(2), n + 1);
  };
  for (let d = 0; d < 4; d++) go(x, z, d, 0);
  segs.push({ x, z, d: 0, len: 0, k: 'cross', seed: 7 });
  if (!segs.some((s) => s.k === 'blaze')) segs[1].k = 'blaze';
  const N = 'scorched_bricks', draw = (c: StructCtx) => {
    for (const s of segs) {
      if (s.x + 20 < c.X || s.x - 20 > c.X + 15 || s.z + 20 < c.Z || s.z - 20 > c.Z + 15) continue;
      if (s.len) {
        const b = new Builder(c, s.x, y, s.z, [2, 0, 1, 3][s.d]);
        for (let j = 4; j < s.len - 3; j++) {
          b.fill(-2, -1, j, 2, 0, j, N); b.fill(-2, 1, j, 2, 5, j, 'air');
          b.s(-2, 1, j, N); b.s(2, 1, j, N);
          if (s.k === 'hall') { for (const q of [-2, 2]) { b.s(q, 2, j, j % 3 === 1 ? 'scorched_bricks_wall' : N); b.s(q, 3, j, j % 3 === 1 ? 'scorched_bricks_wall' : N); b.s(q, 4, j, N); } b.fill(-2, 5, j, 2, 5, j, N); if (j === 7) b.s(0, 4, j, 'lantern', 1); }
          else if (j % 2) { b.s(-2, 2, j, 'scorched_bricks_wall'); b.s(2, 2, j, 'scorched_bricks_wall'); }
          if (j === 7) for (const q of [-2, -1, 0, 1, 2]) for (let k = -2; k > -46; k--) { const [wx, wz] = b.w(q, j); if (!c.inside(wx, wz)) continue; const cur = c.get(wx, y + k, wz); if (OPAQUE[cur] && cur >> 4 !== B[N]) break; b.s(q, k, j, N); }
        }
        const q = new RNG(s.seed); if (q.chance(0.35)) b.ent(0, 1, 7, q.chance(0.6) ? 'homusha' : 'yoroi');
      } else {
        const b = new Builder(c, s.x, y, s.z, [2, 0, 1, 3][s.d]), q = new RNG(s.seed);
        b.fill(-4, -1, -4, 4, 0, 4, N); b.fill(-4, 1, -4, 4, 7, 4, 'air');
        for (const i of [-4, 4]) for (const j of [-4, 4]) { b.fill(i, 1, j, i, 6, j, N); for (let k = -2; k > -46; k--) { const [wx, wz] = b.w(i, j); if (!c.inside(wx, wz)) break; const cur = c.get(wx, y + k, wz); if (OPAQUE[cur] && cur >> 4 !== B[N]) break; b.s(i, k, j, N); } }
        if (s.k === 'cross' || s.k === 'chest' || s.k === 'garden') {
          for (let i = -3; i <= 3; i++) for (const e of [-4, 4]) if (Math.abs(i) > 1) { b.fill(i, 1, e, i, 4, e, N); b.fill(e, 1, i, e, 4, i, N); }
          b.walls(-4, 5, -4, 4, 6, 4, N); b.fill(-4, 7, -4, 4, 7, 4, N); b.s(0, 6, 0, 'lantern', 1);
        }
        if (s.k === 'chest') { b.chest(-3, 1, 3, 0, 'ember_fort', q.int(1e9)); b.chest(3, 1, 3, 0, 'ember_fort', q.int(1e9)); b.ent(0, 1, 0, 'homusha'); b.ent(1, 1, 1, 'homusha'); }
        if (s.k === 'garden') { b.fill(-3, 0, 1, 3, 0, 3, 'ember_nylium'); for (let i = -3; i <= 3; i++) for (let j = 1; j <= 3; j++) if (q.chance(0.75)) b.s(i, 1, j, 'emberwood_sapling'); b.chest(3, 1, -3, 1, 'ember_fort', q.int(1e9)); }
        if (s.k === 'blaze') { for (let i = -3; i <= 3; i++) for (const e of [-4, 4]) if (Math.abs(i) > 1) { b.s(i, 1, e, 'scorched_bricks_wall'); b.s(e, 1, i, 'scorched_bricks_wall'); } b.fill(-2, 1, -2, 2, 1, 2, N); b.fill(-1, 2, -1, 1, 2, 1, 'red_scorched_bricks'); b.spawner(0, 3, 0, 'rinen'); }
        if (s.k === 'cross' && q.chance(0.4)) b.ent(1, 1, 1, 'homusha');
      }
    }
  };
  return { type: 'ember_fort', x, y: y + 1, z, x0: x - 86, z0: z - 86, x1: x + 86, z1: z + 86, under: false, avoid: [], draw };
}
/** モグラ族のすみか */
function moguraDen(gen: any, x: number, z: number, seed: number): Struct {
  const y = 40 + (hash2(seed, 1, 1) % 20);
  const draw = (c: StructCtx) => {
    const b = new Builder(c, x, y, z, hash2(seed, 2, 2) & 3), r = new RNG(seed), K = 'blackstone_bricks';
    for (let i = -11; i <= 11; i++) for (let j = -11; j <= 11; j++) { const [wx, wz] = b.w(i, j); if (!c.inside(wx, wz)) continue; for (let k = 0; k > -30; k--) { const cur = c.get(wx, y + k, wz); if (k < -1 && OPAQUE[cur]) break; b.s(i, k, j, hash3(seed, i, k, j) % 4 ? 'blackstone' : 'blackstone_bricks'); } }
    b.fill(-11, 1, -11, 11, 12, 11, 'air');
    b.walls(-11, 1, -11, 11, 4, 11, 'blackstone'); b.fill(-2, 1, 11, 2, 4, 11, 'air'); b.fill(-2, 1, -11, 2, 4, -11, 'air');
    for (let i = -11; i <= 11; i += 2) { b.s(i, 5, 11, 'blackstone_bricks_wall'); b.s(i, 5, -11, 'blackstone_bricks_wall'); b.s(11, 5, i, 'blackstone_bricks_wall'); b.s(-11, 5, i, 'blackstone_bricks_wall'); }
    for (const [i, j] of [[-7, -7], [7, 7], [-7, 7], [7, -7]]) { b.fill(i - 2, 1, j - 2, i + 2, 5, j + 2, K); b.fill(i - 1, 1, j - 1, i + 1, 4, j + 1, 'air'); b.fill(i, 1, j < 0 ? j + 2 : j - 2, i, 2, j < 0 ? j + 2 : j - 2, 'air'); b.s(i, 5, j, 'shine_stone'); b.chest(i, 1, j < 0 ? j - 1 : j + 1, j < 0 ? 1 : 0, 'mogura', r.int(1e9)); }
    b.fill(-2, 1, -2, 2, 1, 2, K); b.fill(-1, 2, -1, 1, 2, 1, 'gold_block'); b.s(0, 3, 0, 'gold_block'); b.s(0, 4, 0, 'shine_stone');
    for (const [i, j] of [[-4, 0], [4, 0], [0, 5], [0, -5], [3, 3]]) b.ent(i, 1, j, 'mogura', { keep: true }); b.ent(-3, 1, 3, 'mogura', { keep: true, chief: true });
  };
  return { type: 'mogura_den', x, y: y + 1, z, x0: x - 12, z0: z - 12, x1: x + 12, z1: z + 12, under: false, avoid: [], draw };
}
function emberRuin(gen: any, x: number, z: number, seed: number): Struct {
  const y = 36 + (hash2(seed, 1, 1) % 40);
  const draw = (c: StructCtx) => {
    const b = new Builder(c, x, y, z, hash2(seed, 2, 2) & 3), r = new RNG(seed);
    b.fill(-4, 0, -4, 4, 0, 4, 'blackstone'); b.fill(-3, 1, -3, 3, 6, 3, 'air');
    for (let q = 0; q <= 4; q++) for (const i of [-2, 2]) if (r.chance(0.75)) b.s(i, 1 + q, 0, r.chance(0.3) ? 'crying_obsidian' : 'obsidian'); for (let i = -3; i <= 3; i++) if (r.chance(0.7)) b.s(i, 6, 0, 'obsidian');
    b.chest(3, 1, 2, 0, 'ruin_gate', r.int(1e9)); b.s(-3, 1, -2, 'gold_block');
  };
  return { type: 'ember_ruin', x, y, z, x0: x - 6, z0: z - 6, x1: x + 6, z1: z + 6, under: false, avoid: [], draw };
}

// ======================== 星界 ========================
export const STAR_Y = 62;
export const STAR_PILLARS = (seed: number): { x: number; z: number; h: number; r: number; cage: boolean }[] => {
  const r = new RNG(hash2(seed, 88, 3)), hs = [76, 79, 82, 85, 88, 91, 94, 97, 100, 103];
  for (let i = 9; i > 0; i--) { const j = r.int(i + 1); [hs[i], hs[j]] = [hs[j], hs[i]]; }
  return hs.map((h, i) => ({ x: Math.round(Math.cos((i * Math.PI) / 5) * 43), z: Math.round(Math.sin((i * Math.PI) / 5) * 43), h, r: h > 94 ? 4 : h > 84 ? 3 : 2, cage: h === 79 || h === 82 }));
};
export class StarGen extends BaseGen {
  dim = 2;
  n1: Noise; n2: Noise; n3: Noise;
  constructor(seed: number) {
    super(seed);
    const n = (k: number) => new Noise(hash2(seed, k, 0x7a22));
    this.n1 = n(1); this.n2 = n(2); this.n3 = n(3);
    this.places = [{ type: 'star_castle', gap: 14, sep: 5, salt: 4001, rad: 2, ok: (g, x, z) => Math.hypot(x, z) > 820 && g.thick(x, z) > 16, make: starCastle }];
  }
  /** 島の厚み(0以下なら虚空) */
  thick(x: number, z: number): number {
    const d = Math.sqrt(x * x + z * z);
    const e = this.n1.fbm2(x / 34, z / 34, 3);
    if (d < 420) return (92 - d + e * 16) * 0.42;
    if (d < 640) return -9;
    const v = this.n2.fbm2(x / 190, z / 190, 3) * 1.3;
    return (v - 0.2 - smooth(760, 640, d) * 1.4) * 74 + e * 5;
  }
  heightAt(x: number, z: number): number { const t = this.thick(x, z); return t <= 0 ? 0 : Math.floor(STAR_Y + Math.min(t * 0.3, 7) + this.n3.n2(x / 26, z / 26) * 2.2 * smooth(0, 9, t)); }
  biomeAt(x: number, z: number): number { return Math.hypot(x, z) < 420 ? BI.star_isle : this.thick(x, z) > 0 ? BI.star_isle : BI.star_void; }
  generate(cx: number, cz: number): GenOut {
    const blocks = new Uint16Array(65536), biomes = new Uint8Array(256), be: GenBE[] = [], ents: GenEnt[] = [];
    const { get, set, X, Z } = this.tools(blocks, cx, cz);
    const S = B.star_stone << 4;
    for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
      const wx = X + x, wz = Z + z, t = this.thick(wx, wz);
      biomes[z * 16 + x] = this.biomeAt(wx, wz);
      if (t <= 0) continue;
      const top = this.heightAt(wx, wz), bot = Math.max(4, Math.floor(STAR_Y - Math.min(46, t * 1.25) - this.n3.n2(wx / 9, wz / 9) * 3 * smooth(0, 8, t)));
      for (let y = bot; y <= top; y++) blocks[(y << 8) | (z << 4) | x] = S;
    }
    const r = new RNG(hash3(this.seed, cx, 31, cz));
    const ctx: StructCtx = { X, Z, cx, cz, set, get, be, ents, gen: this, inside: (x, z) => x >= X && z >= Z && x < X + 16 && z < Z + 16 };
    if (Math.abs(cx) < 6 && Math.abs(cz) < 6) {
      const b = new Builder(ctx, 0, 0, 0);
      // 黒曜石の柱
      for (const p of STAR_PILLARS(this.seed)) {
        if (p.x + 6 < X || p.x - 6 > X + 15 || p.z + 6 < Z || p.z - 6 > Z + 15) continue;
        for (let dx = -p.r; dx <= p.r; dx++) for (let dz = -p.r; dz <= p.r; dz++) if (dx * dx + dz * dz <= p.r * p.r + 1) b.fill(p.x + dx, 40, p.z + dz, p.x + dx, p.h, p.z + dz, 'obsidian');
        b.s(p.x, p.h + 1, p.z, 'bedrock');
        if (p.cage) { for (let q = 1; q <= 4; q++) for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) if (Math.max(Math.abs(dx), Math.abs(dz)) === 2 || q === 4) b.s(p.x + dx, p.h + q, p.z + dz, 'iron_bars'); }
        b.ent(p.x, p.h + 2, p.z, 'star_crystal');
      }
      // 中央の帰り道(ボスを倒すと開く)
      const y = STAR_Y + 7;
      for (let dx = -4; dx <= 4; dx++) for (let dz = -4; dz <= 4; dz++) { const d = dx * dx + dz * dz; if (d > 17) continue; b.fill(dx, y - 6, dz, dx, y - 1, dz, d <= 12 ? 'bedrock' : 'star_stone'); b.fill(dx, y, dz, dx, y + 6, dz, 'air'); if (d > 9 && d <= 13) b.s(dx, y, dz, 'bedrock'); }
      b.fill(0, y, 0, 0, y + 3, 0, 'bedrock');
      for (const [a, c, m] of [[1, 0, 4], [-1, 0, 3], [0, 1, 2], [0, -1, 1]]) b.s(a, y + 2, c, 'torch', m);
    } else {
      for (const s of structuresNear(this, cx, cz)) s.draw(ctx);
      for (let k = 0; k < 2; k++) { const x = r.range(4, 11), z = r.range(4, 11), y = this.heightAt(X + x, Z + z); if (this.thick(X + x, Z + z) > 7 && blocks[(y << 8) | (z << 4) | x] === S && !blocks[((y + 1) << 8) | (z << 4) | x] && r.chance(0.5)) growTree('startree', X + x, y + 1, Z + z, r, set, get); }
      if (r.chance(0.02)) { const x = r.range(3, 12), z = r.range(3, 12), y = this.heightAt(X + x, Z + z); if (y) { for (let q = 0; q < 3; q++) for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) if (hash3(3, a, q, c) % 3) set(X + x + a, y + q, Z + z + c, B.meteor_rock << 4); set(X + x, y + 1, Z + z, B.meteor_ore << 4); } }
    }
    return { blocks, biomes, tint: tints(biomes), be, ents };
  }
}
/** 天狗の館: 夜光石の塔 */
function starCastle(gen: any, x: number, z: number, seed: number): Struct {
  const y = gen.heightAt(x, z), rot = hash2(seed, 1, 2) & 3;
  const draw = (c: StructCtx) => {
    const b = new Builder(c, x, y, z, rot), r = new RNG(seed);
    const n = 3 + (hash2(seed, 5, 5) % 2);
    b.base(-6, -6, 6, 6, 8, 'star_bricks');
    b.fill(-6, 0, -6, 6, 0, 6, 'star_bricks');
    for (let f = 0; f < n; f++) {
      const y0 = f * 7, w = 5 - (f === n - 1 ? 0 : 0);
      b.fill(-w, y0 + 1, -w, w, y0 + 6, w, 'air'); b.walls(-w, y0 + 1, -w, w, y0 + 6, w, 'starlit_block'); b.fill(-w, y0 + 7, -w, w, y0 + 7, w, 'star_bricks');
      for (const i of [-w, w]) for (const j of [-w, w]) b.fill(i, y0 + 1, j, i, y0 + 6, j, 'starlit_pillar');
      for (const i of [-2, 0, 2]) for (const e of [-w, w]) { b.fill(i, y0 + 3, e, i, y0 + 4, e, 'purple_glass'); b.fill(e, y0 + 3, i, e, y0 + 4, i, 'purple_glass'); }
      for (let i = -w - 1; i <= w + 1; i++) for (const e of [-w - 1, w + 1]) { b.stairs(i, y0 + 7, e, 'starlit_block_stairs', e < 0 ? 1 : 0, true); b.stairs(e, y0 + 7, i, 'starlit_block_stairs', e < 0 ? 3 : 2, true); }
      // らせんの足場
      for (let q = 0; q < 6; q++) { const p = [[4, -4], [4, -2], [4, 0], [4, 2], [4, 4], [2, 4]][q]; b.s(p[0], y0 + 1 + q, p[1], 'star_bricks_slab', 1); b.s(p[0], y0 + 1 + q, p[1] + (q < 5 ? 1 : 0), 'star_bricks_slab', 0); }
      b.fill(1, y0 + 7, 3, 4, y0 + 7, 4, 'air');
      b.s(-w + 1, y0 + 4, 0, 'star_rod', 4); b.s(0, y0 + 4, -w + 1, 'star_rod', 2);
      b.ent(-2 + f, y0 + 1, -2, 'hakogai', { keep: true }); if (f) b.ent(-4, y0 + 3, 3, 'hakogai', { keep: true });
      if (f > 0) { b.chest(-w + 1, y0 + 1, -w + 1, 1, 'star_castle', r.int(1e9)); if (f === 1) b.chest(-w + 1, y0 + 1, 1, 3, 'star_castle', r.int(1e9)); }
    }
    b.fill(-1, 1, 5, 1, 3, 5, 'air');
    const ty = n * 7 + 1;
    b.walls(-5, ty, -5, 5, ty, 5, 'star_bricks_wall'); b.fill(-1, ty, -1, 1, ty, 1, 'starlit_pillar'); b.chest(0, ty + 1, 0, 0, 'tengu', r.int(1e9)); b.ent(-3, ty, -3, 'hakogai', { keep: true }); b.ent(3, ty, -3, 'hakogai', { keep: true });
    for (const i of [-5, 5]) for (const j of [-5, 5]) { b.fill(i, ty, j, i, ty + 2, j, 'starlit_pillar'); b.s(i, ty + 3, j, 'star_rod', 0); }
  };
  return { type: 'star_castle', x, y, z, x0: x - 8, z0: z - 8, x1: x + 8, z1: z + 8, under: false, avoid: [], draw };
}
