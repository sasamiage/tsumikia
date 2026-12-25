// 地上界の建造物。位置と形は種だけで決まり、各チャンクは自分の範囲だけを書く
import { B } from './blocks';
import { BI, BIOMES, isOcean } from './biomes';
import { RNG, hash2, hash3 } from '../core/util';
import type { GenBE, GenEnt, Getter, Setter } from './gen';

export interface StructCtx { X: number; Z: number; cx: number; cz: number; set: Setter; get: Getter; be: GenBE[]; ents: GenEnt[]; gen: any; inside: (x: number, z: number) => boolean }
export interface Struct { type: string; x: number; y: number; z: number; x0: number; z0: number; x1: number; z1: number; under: boolean; avoid: number[][]; draw: (c: StructCtx) => void }

const ROT = [[0, 1, 2, 3], [3, 2, 0, 1], [1, 0, 3, 2], [2, 3, 1, 0]]; // 向きを r*90度(上から見て時計回り)回す
const DXZ = [[0, -1], [0, 1], [-1, 0], [1, 0]];

/** 向きを回しながら建てる */
export class Builder {
  constructor(public c: StructCtx, public ox: number, public oy: number, public oz: number, public r = 0) {}
  w(lx: number, lz: number): [number, number] {
    switch (this.r) { case 1: return [this.ox - lz, this.oz + lx]; case 2: return [this.ox - lx, this.oz - lz]; case 3: return [this.ox + lz, this.oz - lx]; }
    return [this.ox + lx, this.oz + lz];
  }
  dir(d: number) { return ROT[this.r][d]; }
  s(x: number, y: number, z: number, name: string, meta = 0, mode = 1) {
    const [wx, wz] = this.w(x, z);
    if (!this.c.inside(wx, wz)) return;
    const id = B[name];
    if (id === undefined) { console.warn('建造物: 不明なブロック', name); return; }
    this.c.set(wx, this.oy + y, wz, (id << 4) | meta, mode);
  }
  fill(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, name: string, meta = 0, mode = 1) { for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) this.s(x, y, z, name, meta, mode); }
  /** 壁だけ */
  walls(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, name: string, meta = 0) { for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) if (x === x0 || x === x1 || z === z0 || z === z1) this.s(x, y, z, name, meta); }
  stairs(x: number, y: number, z: number, name: string, d: number, up = false) { this.s(x, y, z, name, this.dir(d) | (up ? 4 : 0)); }
  face(x: number, y: number, z: number, name: string, d: number, extra = 0) { this.s(x, y, z, name, this.dir(d) | extra); }
  log(x: number, y: number, z: number, name: string, ax: number) { if (ax && this.r & 1) ax = 3 - ax; this.s(x, y, z, name, ax); }
  /** d=入る人の向き */
  door(x: number, y: number, z: number, name: string, d: number) { this.s(x, y, z, name, this.dir(d)); this.s(x, y + 1, z, name, 8); }
  /** 頭の向きd */
  bed(x: number, y: number, z: number, name: string, d: number) { const q = DXZ[d]; this.s(x, y, z, name, this.dir(d)); this.s(x + q[0], y, z + q[1], name, this.dir(d) | 8); }
  ladder(x: number, y0: number, y1: number, z: number, d: number) { for (let y = y0; y <= y1; y++) this.face(x, y, z, 'ladder', d); }
  chest(x: number, y: number, z: number, d: number, loot: string, seed: number, name = 'chest') {
    const [wx, wz] = this.w(x, z);
    if (!this.c.inside(wx, wz)) return;
    this.face(x, y, z, name, name === 'barrel' ? 0 : d, 0);
    if (name === 'barrel') this.s(x, y, z, 'barrel', 1);
    this.c.be.push({ x: wx, y: this.oy + y, z: wz, type: name, loot, seed });
  }
  spawner(x: number, y: number, z: number, mob: string) { const [wx, wz] = this.w(x, z); if (!this.c.inside(wx, wz)) return; this.s(x, y, z, 'spawner'); this.c.be.push({ x: wx, y: this.oy + y, z: wz, type: 'spawner', mob }); }
  ent(x: number, y: number, z: number, type: string, data: any = {}) { const [wx, wz] = this.w(x, z); if (this.c.inside(wx, wz)) this.c.ents.push({ type, x: wx + 0.5, y: this.oy + y, z: wz + 0.5, ...data }); }
  sign(x: number, y: number, z: number, name: string, d: number, text: string[]) { const [wx, wz] = this.w(x, z); if (!this.c.inside(wx, wz)) return; this.face(x, y, z, name, d); this.c.be.push({ x: wx, y: this.oy + y, z: wz, type: 'sign', text }); }
  /** 下の地面まで柱を伸ばす */
  base(x0: number, z0: number, x1: number, z1: number, depth: number, name: string) { for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) { const [wx, wz] = this.w(x, z); if (!this.c.inside(wx, wz)) continue; for (let y = -1; y >= -depth; y--) { this.s(x, y, z, name, 0, 1); } } }
}

// ======================== 家 ========================
interface Style { log: string; plank: string; wall: string; roof: string; base: string; door: string; floor: string; ridge: string; fence: string }
const STYLES: Record<string, Style> = {
  plain: { log: 'cedar_log', plank: 'cedar_planks', wall: 'white_plaster', roof: 'kawara', base: 'cobble', door: 'cedar_door', floor: 'oak_planks', ridge: 'kawara', fence: 'cedar_fence' },
  sakura: { log: 'sakura_log', plank: 'sakura_planks', wall: 'white_plaster', roof: 'blue_kawara', base: 'stone_bricks', door: 'sakura_door', floor: 'sakura_planks', ridge: 'blue_kawara', fence: 'sakura_fence' },
  bamboo: { log: 'stripped_oak_log', plank: 'bamboo_planks', wall: 'bamboo_planks', roof: 'red_kawara', base: 'mossy_cobble', door: 'bamboo_door', floor: 'bamboo_planks', ridge: 'red_kawara', fence: 'bamboo_fence' },
  snow: { log: 'cedar_log', plank: 'cedar_planks', wall: 'cedar_planks', roof: 'cedar_planks', base: 'cobble', door: 'cedar_door', floor: 'cedar_planks', ridge: 'stripped_cedar_log', fence: 'cedar_fence' },
  desert: { log: 'chiseled_sandstone', plank: 'sandstone', wall: 'smooth_sandstone', roof: 'sandstone', base: 'sandstone', door: 'acacia_door', floor: 'orange_terracotta', ridge: 'sandstone', fence: 'acacia_fence' },
  savanna: { log: 'acacia_log', plank: 'acacia_planks', wall: 'mud_bricks', roof: 'red_kawara', base: 'cobble', door: 'acacia_door', floor: 'acacia_planks', ridge: 'red_kawara', fence: 'acacia_fence' },
};
const JOBS: [string, string][] = [['farmer', 'composter'], ['smith', 'blast_furnace'], ['scholar', 'lectern'], ['priest', 'brewing_stand'], ['cook', 'smoker'], ['fisher', 'barrel'], ['bowyer', 'crafting_table'], ['mason', 'stonecutter'], ['weaver', 'loom'], ['mapper', 'cartography']];

/** 切妻屋根の家。w,dは半分の大きさ。入口は+z側 */
function minka(b: Builder, w: number, d: number, S: Style, r: RNG, job: number, kind: string) {
  const wh = 3; // 壁の高さ
  b.base(-w, -d, w, d, 5, S.base);
  b.fill(-w - 1, 0, -d - 1, w + 1, 9, d + 2, 'air');
  b.fill(-w, 0, -d, w, 0, d, S.base);
  b.fill(-w + 1, 0, -d + 1, w - 1, 0, d - 1, kind === 'tatami' ? 'tatami' : S.floor);
  for (let y = 1; y <= wh; y++) for (let z = -d; z <= d; z++) for (let x = -w; x <= w; x++) {
    const ex = Math.abs(x) === w, ez = Math.abs(z) === d;
    if (!ex && !ez) continue;
    if (ex && ez) b.s(x, y, z, S.log);
    else if (y === wh) b.log(x, y, z, S.log.startsWith('chisel') ? S.log : S.log, ex ? 2 : 1);
    else b.s(x, y, z, y === 1 ? S.plank : S.wall);
  }
  // 窓
  const win = S.wall === 'smooth_sandstone' ? 'acacia_fence' : 'shoji';
  for (const sx of [-w, w]) for (let z = -d + 2; z <= d - 2; z += 2) b.s(sx, 2, z, win);
  for (let x = -w + 2; x <= w - 2; x += 2) { b.s(x, 2, -d, win); if (Math.abs(x) > 1) b.s(x, 2, d, win); }
  // 入口
  b.door(0, 1, d, S.door, 0);
  b.s(0, 0, d + 1, S.base); b.base(0, d + 1, 0, d + 1, 3, S.base);
  b.face(-1, 2, d + 1, 'torch', 1, 0);
  b.s(-1, 2, d + 1, 'torch', b.dir(1) + 1);
  // 屋根
  const st = S.roof + '_stairs', sl = S.roof + '_slab';
  if (S.wall === 'smooth_sandstone') {
    b.fill(-w, wh + 1, -d, w, wh + 1, d, 'smooth_sandstone');
    b.walls(-w, wh + 2, -d, w, wh + 2, d, 'sandstone_wall');
    b.ladder(w - 1, 1, wh + 1, -d + 1, 1);
    b.s(w - 1, wh + 2, -d + 1, 'air');
  } else {
    for (let i = 0; i <= d + 1; i++) {
      const y = wh + 1 + i;
      for (let x = -w - 1; x <= w + 1; x++) {
        const z = d + 1 - i;
        if (z === 0) { b.s(x, y, 0, S.ridge === 'kawara' || S.ridge.includes('kawara') ? sl : S.ridge, 0); break; }
        b.stairs(x, y, z, st, 0); b.stairs(x, y, -z, st, 1);
      }
      if (d + 1 - i === 0) for (let x = -w - 1; x <= w + 1; x++) b.s(x, y, 0, sl, 0);
      // 妻壁
      for (let z = -(d - i); z <= d - i; z++) if (i < d) { b.s(-w, y, z, S.wall); b.s(w, y, z, S.wall); }
    }
    for (let x = -w; x <= w; x += w * 2) b.s(x, wh + 2, 0, win);
  }
  // 家具
  const [jn, jb] = JOBS[job % JOBS.length];
  const loot = 'house_' + jn;
  if (kind === 'home' || kind === 'tatami') {
    b.bed(-w + 1, 1, -d + 2, ['red_bed', 'blue_bed', 'green_bed', 'orange_bed', 'purple_bed'][r.int(5)], 0);
    if (w > 2) b.bed(-w + 2, 1, -d + 2, ['white_bed', 'cyan_bed', 'pink_bed'][r.int(3)], 0);
    b.chest(w - 1, 1, -d + 1, 1, loot, r.int(1e9));
    b.s(w - 1, 1, d - 1, 'andon');
    if (w > 3) { b.s(0, 0, 0, S.base); b.face(0, 1, 0, 'campfire', 0, 0); }
    b.s(w - 1, 1, 0, 'crafting_table');
  } else {
    b.s(0, wh, 0, 'red_chochin', 0); b.s(0, wh, 0, 'white_chochin', 1); b.log(0, wh + 1, 0, S.log, 1);
    for (let x = -w + 1; x < w; x++) b.log(x, wh + 1, 0, S.log.startsWith('chisel') ? 'acacia_log' : S.log, 1);
    const fc = jb === 'blast_furnace' || jb === 'smoker' || jb === 'loom';
    if (jb === 'barrel') b.s(-w + 1, 1, -d + 1, 'barrel', 1); else if (fc) b.face(-w + 1, 1, -d + 1, jb, 1); else b.face(-w + 1, 1, -d + 1, jb, 1, 0);
    b.chest(w - 1, 1, -d + 1, 1, loot, r.int(1e9));
    if (jn === 'scholar') { b.fill(-w + 2, 1, -d + 1, w - 2, 2, -d + 1, 'bookshelf'); }
    if (jn === 'smith') { b.face(-w + 2, 1, -d + 1, 'anvil', 1); b.s(-w + 1, 1, 0, 'cauldron', 3); b.s(-w + 1, 1, 1, 'smithing_table'); }
    if (jn === 'cook') { b.s(-w + 2, 1, -d + 1, 'white_plaster'); b.face(-w + 1, 1, 0, 'furnace', 3); }
    if (jn === 'mason') { b.s(-w + 1, 1, 0, 'stone_bricks'); b.s(-w + 1, 2, 0, 'stone_bricks_slab'); }
    if (jn === 'weaver') { b.s(-w + 1, 1, 0, 'white_wool'); b.s(-w + 1, 2, 0, 'red_wool'); b.s(w - 1, 1, 0, 'blue_wool'); }
    if (jn === 'priest') { b.s(w - 1, 1, 0, 'cauldron', 3); }
    b.bed(w - 1, 1, d - 1, 'gray_bed', 0);
  }
  b.ent(0, 1, 0, 'donguri', { job: jn, home: true });
  if (r.chance(0.5)) b.ent(1, 1, 1, 'donguri', { job: '', baby: r.chance(0.5) });
}

function village(gen: any, x: number, z: number, seed: number): Struct {
  const biome = gen.biomeAt(x, z);
  const S = STYLES[biome === BI.desert ? 'desert' : biome === BI.savanna ? 'savanna' : biome === BI.sakura_hills ? 'sakura' : biome === BI.bamboo_grove ? 'bamboo' : [BI.snowy_plains, BI.snowy_taiga, BI.taiga].includes(biome) ? 'snow' : 'plain'];
  const r = new RNG(seed);
  type Lot = { k: string; x: number; z: number; rot: number; w: number; d: number; seed: number; y: number; job: number };
  const lots: Lot[] = [];
  const roads: number[][] = [];
  const hit = (a: Lot) => lots.some((b) => Math.abs(a.x - b.x) < a.w + b.w + 3 && Math.abs(a.z - b.z) < a.d + b.d + 3) || (Math.abs(a.x - x) < a.w + 6 && Math.abs(a.z - z) < a.d + 6);
  let job = r.int(10);
  for (let d = 0; d < 4; d++) {
    const len = r.range(26, 44), [dx, dz] = DXZ[d];
    roads.push([x, z, x + dx * len, z + dz * len]);
    for (let q = 10; q < len; q += r.range(9, 11)) for (const side of [-1, 1]) {
      const kind = r.next();
      const farm = kind < 0.24, small = kind > 0.62;
      const w = farm ? 4 : small ? 3 : r.range(3, 4), dp = farm ? 4 : small ? 3 : r.range(3, 4);
      const off = dp + 3;
      const lx = x + dx * q + (dz !== 0 ? side * off : 0), lz = z + dz * q + (dx !== 0 ? side * off : 0);
      // 入口(+z)が道を向くように
      const rot = dz !== 0 ? (side < 0 ? 3 : 1) : side < 0 ? 0 : 2;
      const y = gen.heightAt(lx, lz), yr = gen.heightAt(x + dx * q, z + dz * q);
      const lot: Lot = { k: farm ? 'farm' : r.chance(0.5) ? 'home' : 'work', x: lx, z: lz, rot, w: Math.max(w, dp), d: Math.max(w, dp), seed: r.int(1 << 30), y: Math.round((y + yr) / 2), job: job++ };
      if (Math.abs(y - yr) > 4 || y < 72 || hit(lot)) continue;
      lots.push(lot);
    }
  }
  const cy = Math.max(72, gen.heightAt(x, z));
  const draw = (c: StructCtx) => {
    // 道
    for (const [ax, az, bx, bz] of roads) {
      const x0 = Math.min(ax, bx) - 1, x1 = Math.max(ax, bx) + 1, z0 = Math.min(az, bz) - 1, z1 = Math.max(az, bz) + 1;
      for (let wx = Math.max(x0, c.X); wx <= Math.min(x1, c.X + 15); wx++) for (let wz = Math.max(z0, c.Z); wz <= Math.min(z1, c.Z + 15); wz++) {
        const y = gen.heightAt(wx, wz);
        if (y < 72) { c.set(wx, 72, wz, B[S.plank + ''] << 4, 1); continue; }
        for (let k = 1; k < 5; k++) c.set(wx, y + k, wz, 0, 1);
        c.set(wx, y, wz, (S.wall === 'smooth_sandstone' ? B.smooth_sandstone : hash3(seed, wx, 3, wz) % 9 === 0 ? B.gravel : B.dirt_path) << 4, 1);
        c.set(wx, y - 1, wz, B.dirt << 4, 0);
      }
    }
    // 広場
    const b = new Builder(c, x, cy, z, 0);
    b.fill(-5, 1, -5, 5, 6, 5, 'air');
    b.base(-5, -5, 5, 5, 4, 'dirt');
    for (let i = -5; i <= 5; i++) for (let j = -5; j <= 5; j++) if (i * i + j * j < 31) b.s(i, 0, j, hash2(seed, i, j) % 4 ? 'stone_bricks' : 'mossy_stone_bricks');
    b.walls(-1, 0, -1, 1, 1, 1, 'cobble'); b.fill(0, -3, 0, 0, 0, 0, 'water'); b.s(0, 1, 0, 'air');
    for (const [i, j] of [[-1, -1], [1, 1], [-1, 1], [1, -1]]) { b.s(i, 2, j, S.fence); b.s(i, 3, j, S.fence); }
    b.fill(-1, 4, -1, 1, 4, 1, S.roof + '_slab'); b.s(0, 4, 0, S.roof + (S.roof === 'cedar_planks' ? '' : ''));
    b.face(3, 1, 0, 'bell', 2);
    for (const [i, j] of [[-4, -4], [4, 4], [-4, 4], [4, -4]]) b.s(i, 1, j, 'stone_lantern');
    b.s(-3, 1, 3, 'red_nobori', 2); b.s(-3, 2, 3, 'red_nobori', 2); b.s(3, 1, 3, 'blue_nobori', 14); b.s(3, 2, 3, 'blue_nobori', 14);
    b.ent(2, 1, 2, 'haniwa'); b.ent(-2, 1, 2, 'donguri', { job: '' }); b.ent(-3, 1, -2, 'neko');
    if (hash2(seed, 1, 1) % 2) b.ent(3, 1, -2, 'kokko'); b.ent(-3, 1, 1, 'kokko');
    for (const l of lots) {
      if (l.x + 9 < c.X || l.x - 9 > c.X + 15 || l.z + 9 < c.Z || l.z - 9 > c.Z + 15) continue;
      const q = new Builder(c, l.x, l.y, l.z, l.rot), lr = new RNG(l.seed);
      if (l.k === 'farm') {
        q.base(-4, -4, 4, 4, 4, 'dirt');
        q.fill(-4, 1, -4, 4, 6, 4, 'air');
        q.walls(-4, 0, -4, 4, 0, 4, S.log.startsWith('chisel') ? 'sandstone' : S.log);
        q.fill(-3, 0, -3, 3, 0, 3, 'farmland', 7);
        q.fill(0, 0, -3, 0, 0, 3, 'water');
        q.fill(0, -1, -3, 0, -1, 3, 'dirt');
        const cr = lr.pick([['wheat', 'daikon'], ['carrots', 'potatoes'], ['rice', 'rice'], ['soybean', 'wheat']]);
        for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) { if (!i) continue; const cn = cr[i < 0 ? 0 : 1], g = 2 + (hash2(l.seed, i, j) % 6); if (cn === 'rice') { q.s(i, -1, j, 'dirt'); q.s(i, 0, j, 'rice', g); } else q.s(i, 1, j, cn, g); }
        q.s(4, 1, 4, 'hay'); q.s(-4, 1, 4, 'torch'); q.s(4, 1, -4, 'torch');
        q.ent(0, 1, 4, 'donguri', { job: 'farmer' });
      } else minka(q, l.w, l.d, S, lr, l.job, l.k === 'home' ? (lr.chance(0.6) ? 'tatami' : 'home') : 'work');
    }
    for (let d = 0; d < 4; d++) for (const q of [14, 26]) { const [dx, dz] = DXZ[d]; const px = x + dx * q + (dz ? 2 : 0), pz = z + dz * q + (dx ? 2 : 0); if (!c.inside(px, pz)) continue; const y = gen.heightAt(px, pz); if (y < 72) continue; c.set(px, y + 1, pz, B[S.fence] << 4, 1); c.set(px, y + 2, pz, B[S.fence] << 4, 1); c.set(px, y + 3, pz, B.lantern << 4, 1); }
  };
  const avoid = [[x - 7, z - 7, x + 7, z + 7], ...lots.map((l) => [l.x - l.w - 3, l.z - l.d - 3, l.x + l.w + 3, l.z + l.d + 3]), ...roads.map((q) => [Math.min(q[0], q[2]) - 3, Math.min(q[1], q[3]) - 3, Math.max(q[0], q[2]) + 3, Math.max(q[1], q[3]) + 3])];
  return { type: 'village', x, y: cy, z, x0: x - 58, z0: z - 58, x1: x + 58, z1: z + 58, under: false, avoid, draw };
}

// ======================== 神社・鳥居 ========================
function torii(b: Builder, y: number, z: number, w: number, h: number, mat: string, top: string) {
  for (const s of [-w, w]) { b.fill(s, y - 3, z, s, y + h - 1, z, mat); b.s(s, y, z, 'polished_andesite'); }
  b.fill(-w, y + h - 2, z, w, y + h - 2, z, mat);
  b.fill(-w - 1, y + h, z, w + 1, y + h, z, mat);
  b.fill(-w - 1, y + h + 1, z, w + 1, y + h + 1, z, top + '_slab');
  b.s(0, y + h - 1, z, mat); b.s(-w, y + h - 1, z, mat); b.s(w, y + h - 1, z, mat);
}
function shrine(gen: any, x: number, z: number, seed: number): Struct {
  const y = Math.max(72, gen.heightAt(x, z)), rot = hash2(seed, 1, 2) & 3;
  const draw = (c: StructCtx) => {
    const b = new Builder(c, x, y, z, rot), r = new RNG(seed);
    b.base(-5, -6, 5, 12, 6, 'stone');
    b.fill(-6, 1, -7, 6, 11, 13, 'air');
    for (let i = -5; i <= 5; i++) for (let j = -6; j <= 12; j++) b.s(i, 0, j, Math.abs(i) <= 1 ? 'smooth_stone' : hash2(seed, i, j) % 5 ? 'gravel' : 'moss');
    torii(b, 1, 11, 3, 5, 'red_plaster', 'blackstone');
    for (const j of [8, 4]) for (const i of [-3, 3]) b.s(i, 1, j, 'stone_lantern');
    // 本殿
    b.fill(-3, 1, -5, 3, 1, 0, 'stone_bricks'); b.fill(-2, 1, 1, 2, 1, 1, 'stone_bricks_stairs', b.dir(0));
    for (let i = -2; i <= 2; i++) b.stairs(i, 1, 1, 'stone_bricks_stairs', 0);
    b.fill(-2, 1, -4, 2, 1, -1, 'cedar_planks');
    b.walls(-2, 2, -4, 2, 4, -1, 'white_plaster');
    for (const [i, j] of [[-2, -4], [2, -4], [-2, -1], [2, -1]]) b.fill(i, 2, j, i, 4, j, 'red_plaster');
    b.fill(-1, 2, -1, 1, 4, -1, 'air'); b.s(-1, 4, -1, 'red_plaster'); b.s(0, 4, -1, 'red_plaster'); b.s(1, 4, -1, 'red_plaster');
    for (const [i, j] of [[-3, 0], [3, 0]]) b.fill(i, 2, j, i, 4, j, 'red_plaster');
    for (let i = 0; i <= 4; i++) for (let q = -4; q <= 4; q++) { const zz = 1.5 - i; b.stairs(q, 5 + i, Math.round(zz + 0.5), 'blue_kawara_stairs', 0); b.stairs(q, 5 + i, Math.round(-6 + i), 'blue_kawara_stairs', 1); }
    b.fill(-4, 9, -2, 4, 9, -2, 'blue_kawara'); b.fill(-4, 10, -2, 4, 10, -2, 'gold_block'); b.fill(-3, 10, -2, 3, 10, -2, 'blue_kawara_slab');
    b.chest(0, 2, -3, 1, 'shrine', r.int(1e9)); b.s(-1, 2, -3, 'white_candle', 7); b.s(1, 2, -3, 'white_candle', 7);
    b.s(0, 4, 0, 'red_chochin', 1); b.s(0, 5, 0, 'cedar_planks');
    b.ent(-3, 1, 6, 'kitsune'); if (r.chance(0.6)) b.ent(3, 1, 6, 'kitsune');
  };
  return { type: 'shrine', x, y, z, x0: x - 14, z0: z - 14, x1: x + 14, z1: z + 14, under: false, avoid: [[x - 14, z - 14, x + 14, z + 14]], draw };
}

// ======================== 廃城 ========================
function castle(gen: any, x: number, z: number, seed: number): Struct {
  const y = Math.max(72, gen.heightAt(x, z)), rot = hash2(seed, 1, 2) & 3;
  const draw = (c: StructCtx) => {
    const b = new Builder(c, x, y, z, rot), r = new RNG(seed);
    const rub = (i: number, j: number, k: number) => ['stone_bricks', 'mossy_stone_bricks', 'cobble', 'cracked_stone_bricks'][hash3(seed, i, j, k) % 4];
    b.base(-13, -13, 13, 13, 8, 'cobble');
    b.fill(-14, 1, -14, 14, 34, 14, 'air');
    // 石垣
    for (let q = 0; q < 6; q++) { const w = 13 - Math.floor(q * 0.5); for (let i = -w; i <= w; i++) for (let j = -w; j <= w; j++) { const e = Math.max(Math.abs(i), Math.abs(j)); if (e === w || (q === 0) || q === 5) b.s(i, q, j, rub(i, q, j)); else b.s(i, q, j, q < 5 && e < 9 && q > 0 ? 'air' : 'stone'); } }
    // 地下の蔵
    b.fill(-8, 1, -8, 8, 4, 8, 'air'); for (const [i, j] of [[-4, -4], [4, 4], [-4, 4], [4, -4]]) b.fill(i, 1, j, i, 4, j, 'stone_bricks');
    b.spawner(0, 1, 0, 'yoroi'); b.chest(-7, 1, -7, 1, 'castle', r.int(1e9)); b.chest(7, 1, 7, 0, 'castle', r.int(1e9)); b.ladder(7, 1, 5, -7, 2); b.s(8, 1, -7, 'stone_bricks'); for (let q = 1; q <= 5; q++) b.s(8, q, -7, 'stone_bricks');
    // 階段
    for (let q = 0; q < 6; q++) for (let i = -1; i <= 1; i++) { b.stairs(i, q, 13 + (6 - q) - 6 + 6 - 6, 'cobble_stairs', 0); }
    for (let q = 0; q < 6; q++) for (let i = -2; i <= 2; i++) { const zz = 18 - q; b.fill(i, -4, zz, i, q - 1, zz, 'cobble'); b.stairs(i, q, zz, 'cobble_stairs', 0); b.fill(i, q + 1, zz, i, q + 5, zz, 'air'); }
    // 天守 3層
    let fy = 6;
    const sz = [8, 6, 4];
    for (let f = 0; f < 3; f++) {
      const w = sz[f];
      b.fill(-w, fy - 1, -w, w, fy - 1, w, 'cedar_planks');
      b.walls(-w, fy, -w, w, fy + 4, w, 'white_plaster');
      b.walls(-w, fy, -w, w, fy, w, 'ebony_planks');
      for (const i of [-w, w]) for (const j of [-w, w]) b.fill(i, fy, j, i, fy + 4, j, 'ebony_log');
      for (let i = -w + 2; i <= w - 2; i += 2) { for (const s of [-w, w]) { b.s(i, fy + 2, s, 'iron_bars'); b.s(s, fy + 2, i, 'iron_bars'); } }
      if (f === 0) { b.fill(-1, fy, w, 1, fy + 2, w, 'air'); b.ent(-3, fy, 3, 'yoroi'); b.ent(4, fy, -3, 'yoroi'); for (const i of [-3, 3]) b.s(i, fy, w + 1, 'stone_lantern'); }
      if (f === 1) { b.spawner(0, fy, 0, 'yoroi'); b.chest(-w + 1, fy, -w + 1, 1, 'castle', r.int(1e9)); }
      if (f === 2) { b.chest(0, fy, -w + 1, 1, 'castle_top', r.int(1e9)); b.ent(0, fy, 0, 'yoroi', { elite: true }); b.fill(-w + 1, fy - 1, -w + 1, w - 1, fy - 1, w - 1, 'tatami'); }
      // のぼり口
      if (f < 2) b.ladder(w - 1, fy, fy + 5, w - 1, 0), b.fill(w - 1, fy, w, w - 1, fy + 4, w, 'ebony_log');
      // 屋根
      const ry = fy + 5;
      for (let q = 0; q < 3; q++) { const e = w + 2 - q; for (let i = -e; i <= e; i++) { b.stairs(i, ry + q, e, 'kawara_stairs', 0); b.stairs(i, ry + q, -e, 'kawara_stairs', 1); b.stairs(e, ry + q, i, 'kawara_stairs', 2); b.stairs(-e, ry + q, i, 'kawara_stairs', 3); } }
      if (f === 2) { for (let q = 3; q < 7; q++) { const e = w + 2 - q; if (e < 0) break; for (let i = -w - 1; i <= w + 1; i++) { if (e > 0) { b.stairs(i, ry + q, e, 'kawara_stairs', 0); b.stairs(i, ry + q, -e, 'kawara_stairs', 1); } else b.s(i, ry + q, 0, 'kawara'); } for (let j = -e; j <= e; j++) { b.s(-w, ry + q, j, 'white_plaster'); b.s(w, ry + q, j, 'white_plaster'); } } b.s(-w - 1, ry + 7, 0, 'gold_block'); b.s(w + 1, ry + 7, 0, 'gold_block'); }
      else b.ladder(w - 1, fy + 5, fy + 6, w - 1, 0);
      fy += 7;
    }
    // くずれた所
    for (let k = 0; k < 26; k++) { const f = r.int(3), w = sz[f] - 1, i = r.chance(0.5) ? (r.chance(0.5) ? w : -w) : r.range(-w, w), j = r.range(-w, w); b.s(i, 6 + f * 7 + r.range(2, 4), j, 'cobweb', 0, 0); }
    for (let k = 0; k < 5; k++) { const i = r.range(-9, 9), j = r.chance(0.5) ? 9 : -9, q = r.range(9, 22), R = r.range(1, 2); for (let a = -R; a <= R; a++) for (let d = -R; d <= R; d++) for (let e = -R; e <= R; e++) if (a * a + d * d + e * e <= R * R + 1) b.s(i + a, q + d, j + e, 'air'); }
  };
  return { type: 'castle', x, y, z, x0: x - 20, z0: z - 20, x1: x + 20, z1: z + 20, under: false, avoid: [[x - 20, z - 20, x + 20, z + 20]], draw };
}

// ======================== 古墳(砂漠) ========================
function kofun(gen: any, x: number, z: number, seed: number): Struct {
  const y = Math.max(72, gen.heightAt(x, z)), rot = hash2(seed, 1, 2) & 3;
  const inR = (i: number, j: number, g: number) => i * i + j * j < (12 - g) ** 2 || (j > 0 && j < 20 - g && Math.abs(i) < 5 + j * 0.32 - g);
  const draw = (c: StructCtx) => {
    const b = new Builder(c, x, y, z, rot), r = new RNG(seed);
    for (let q = 0; q < 9; q++) for (let i = -13; i <= 13; i++) for (let j = -13; j <= 20; j++) {
      const g = q * 1.35;
      if (!inR(i, j, g)) continue;
      if (j > 4 && q > 5) continue;
      const edge = !inR(i, j, g + 1.35) || q === 8;
      b.s(i, q, j, edge ? (q % 3 === 0 ? 'orange_terracotta' : hash3(seed, i, q, j) % 6 ? 'sandstone' : 'smooth_sandstone') : 'sandstone');
      if (q === 0) b.s(i, -1, j, 'sandstone');
      if (edge && q % 3 === 0 && (i + j) % 4 === 0 && inR(i, j, g) && !inR(i, j, g + 1)) b.s(i, q + 1, j, 'haniwa_head');
    }
    // 石室
    b.fill(-4, -6, -4, 4, -1, 4, 'sandstone'); b.fill(-3, -5, -3, 3, -1, 3, 'air'); b.walls(-3, -4, -3, 3, -4, 3, 'chiseled_sandstone'); b.fill(-3, -6, -3, 3, -6, 3, 'orange_terracotta'); b.s(0, -6, 0, 'blue_terracotta');
    b.fill(-1, 0, 5, 1, 2, 19, 'air'); b.fill(-1, 0, 0, 1, 2, 4, 'air'); b.fill(0, -5, 4, 0, 0, 4, 'air'); b.ladder(0, -5, 0, 4, 0); b.s(0, -5, 4, 'air'); b.ladder(0, -5, -1, 3, 0);
    for (const j of [7, 12, 17]) { b.s(-1, 1, j, 'torch', b.dir(3) + 1); }
    let k = 0; for (const [i, j, d] of [[-3, 0, 3], [3, 0, 2], [0, -3, 1], [-3, -3, 1]]) b.chest(i, -5, j, d, 'tomb', hash2(seed, k++, 9));
    b.s(0, -5, 0, 'stone_plate'); b.fill(-1, -7, -1, 1, -7, 1, 'powder_keg');
    b.ent(2, -5, 2, 'sunabito'); b.ent(-2, -5, 2, 'sunabito');
    void r;
  };
  return { type: 'tomb', x, y, z, x0: x - 22, z0: z - 22, x1: x + 22, z1: z + 22, under: false, avoid: [[x - 22, z - 22, x + 22, z + 22]], draw };
}

// ======================== 密林の遺跡 ========================
function jungleRuin(gen: any, x: number, z: number, seed: number): Struct {
  const y = Math.max(72, gen.heightAt(x, z)), rot = hash2(seed, 1, 2) & 3;
  const draw = (c: StructCtx) => {
    const b = new Builder(c, x, y, z, rot), r = new RNG(seed);
    const M = (i: number, j: number, k: number) => (hash3(seed, i, j, k) % 5 < 3 ? 'mossy_cobble' : 'cobble');
    b.base(-6, -7, 6, 7, 6, 'mossy_cobble');
    for (let f = 0; f < 3; f++) { const w = 6 - f, d = 7 - f; for (let q = 0; q < 4; q++) for (let i = -w; i <= w; i++) for (let j = -d; j <= d; j++) { const e = Math.abs(i) === w || Math.abs(j) === d || q === 0; b.s(i, f * 4 + q, j, e ? M(i, f * 4 + q, j) : 'air'); } }
    b.fill(-5, 12, -6, 5, 12, 6, 'air'); b.fill(-3, 12, -4, 3, 12, 4, 'mossy_stone_bricks');
    for (let f = 0; f < 3; f++) b.fill(-1, f * 4 + 1, 7 - f, 1, f * 4 + 2, 7 - f, 'air');
    b.fill(-1, 0, 8, 1, 0, 8, 'mossy_cobble'); b.ladder(-4, 1, 8, -4, 3); for (let q = 1; q <= 8; q++) b.s(-5, q, -4, 'mossy_cobble');
    b.fill(-4, 4, -4, -4, 4, -4, 'air'); b.face(-4, 4, -4, 'ladder', 3); b.face(-4, 8, -4, 'ladder', 3);
    // 地下
    b.fill(-5, -5, -6, 5, -1, 6, 'mossy_cobble'); b.fill(-4, -4, -5, 4, -2, 5, 'air'); b.ladder(4, -4, 0, 5, 0); b.s(4, -1, 5, 'air'); b.face(4, -1, 5, 'ladder', 0); b.face(4, 0, 5, 'ladder', 0);
    b.chest(-4, -4, -5, 1, 'jungle', r.int(1e9)); b.chest(0, 9, -3, 1, 'jungle', r.int(1e9));
    { const [wx, wz] = b.w(-4, 5); if (c.inside(wx, wz)) { b.s(-4, -3, 5, 'dispenser', b.dir(0) + 2); c.be.push({ x: wx, y: y - 3, z: wz, type: 'dispenser', loot: 'arrows', seed: 5 }); } }
    b.s(-4, -4, 5, 'stone_bricks'); b.s(-4, -4, -2, 'stone_plate'); for (let j = -1; j <= 4; j++) b.s(-3, -4, j, 'thunder_wire'); b.s(-3, -4, -2, 'thunder_wire'); b.s(-3, -4, 5, 'thunder_wire');
    b.spawner(1, -4, 0, 'suisho');
    for (let k = 0; k < 60; k++) { const d = r.int(4), q = r.range(1, 11), i = r.range(-6, 6); const f = Math.floor(q / 4); const w = 6 - f, dd = 7 - f; const p = [[i, -dd - 1, 2], [i, dd + 1, 1], [-w - 1, i, 8], [w + 1, i, 4]][d]; const nd = b.dir([0, 1, 2, 3][d]); b.s(p[0], q, p[1], 'vine', [2, 1, 8, 4][nd], 0); }
  };
  return { type: 'jungle_ruin', x, y, z, x0: x - 12, z0: z - 12, x1: x + 12, z1: z + 12, under: false, avoid: [[x - 12, z - 12, x + 12, z + 12]], draw };
}

// ======================== 廃坑 ========================
function mine(gen: any, x: number, z: number, seed: number): Struct {
  const r = new RNG(seed), y = r.range(18, 44);
  type P = { x: number; y: number; z: number; d: number; len: number; k: number };
  const ps: P[] = [];
  const go = (px: number, py: number, pz: number, d: number, dep: number) => {
    if (dep > 7 || ps.length > 70 || Math.abs(px - x) > 70 || Math.abs(pz - z) > 70) return;
    const len = r.range(2, 4) * 5, [dx, dz] = DXZ[d];
    ps.push({ x: px, y: py, z: pz, d, len, k: r.int(1 << 30) });
    const ex = px + dx * len, ez = pz + dz * len;
    const ny = py + (r.chance(0.2) ? (r.chance(0.5) ? 3 : -3) : 0);
    if (r.chance(0.85)) go(ex, ny < 12 ? 14 : ny, ez, d, dep + 1);
    if (r.chance(0.5)) go(px + dx * 5 * r.range(1, 2), py, pz + dz * 5 * r.range(1, 2), d < 2 ? 2 + r.int(2) : r.int(2), dep + 1);
  };
  for (let d = 0; d < 4; d++) go(x, y, z, d, 0);
  const wood = 'oak';
  const draw = (c: StructCtx) => {
    const b = new Builder(c, 0, 0, 0, 0);
    if (c.X + 15 > x - 5 && c.X < x + 5 && c.Z + 15 > z - 5 && c.Z < z + 5) { b.fill(x - 4, y, z - 4, x + 4, y + 4, z + 4, 'air'); b.fill(x - 4, y - 1, z - 4, x + 4, y - 1, z + 4, 'dirt', 0, 1); }
    for (const p of ps) {
      const [dx, dz] = DXZ[p.d];
      const ex = p.x + dx * p.len, ez = p.z + dz * p.len;
      if (Math.max(p.x, ex) + 2 < c.X || Math.min(p.x, ex) - 2 > c.X + 15 || Math.max(p.z, ez) + 2 < c.Z || Math.min(p.z, ez) - 2 > c.Z + 15) continue;
      const q = new RNG(p.k), rail = q.chance(0.55), web = q.chance(0.3), sp = q.chance(0.07);
      for (let i = 0; i <= p.len; i++) {
        const wx = p.x + dx * i, wz = p.z + dz * i;
        for (let s = -1; s <= 1; s++) {
          const ax = wx + (dz ? s : 0), az = wz + (dx ? s : 0);
          if (!c.inside(ax, az)) continue;
          for (let k = 0; k < 3; k++) c.set(ax, p.y + k, az, 0);
          const g = c.get(ax, p.y - 1, az);
          if (!g || g >> 4 === B.water || g >> 4 === B.lava) c.set(ax, p.y - 1, az, B.oak_planks << 4);
          if (i % 5 === 2) { if (s) { c.set(ax, p.y, az, B.oak_fence << 4); c.set(ax, p.y + 1, az, B.oak_fence << 4); } c.set(ax, p.y + 2, az, B.oak_planks << 4); }
          else if (s === 0 && rail && hash3(p.k, i, 1, 0) % 5) c.set(ax, p.y, az, (B.rail << 4) | (dx ? 1 : 0));
          else if (web && hash3(p.k, i, s, 2) % 6 === 0) c.set(ax, p.y + 2, az, B.cobweb << 4);
          if (i % 10 === 7 && s === 1 && hash3(p.k, i, 7, 1) % 3 === 0) c.set(ax, p.y + 1, az, 0);
        }
        if (i % 10 === 2 && hash3(p.k, i, 9, 1) % 2 === 0) { const ax = wx + (dz ? 0 : 0), az = wz; void ax; void az; }
      }
      if (sp) b.spawner(p.x + dx * 7, p.y, p.z + dz * 7, 'dokugumo');
      if (q.chance(0.3)) b.chest(p.x + dx * 8 + (dz ? 1 : 0), p.y, p.z + dz * 8 + (dx ? 1 : 0), dz ? 2 : 0, 'mine', q.int(1e9));
    }
    void wood;
  };
  return { type: 'mine', x, y, z, x0: x - 90, z0: z - 90, x1: x + 90, z1: z + 90, under: true, avoid: [], draw };
}

// ======================== 星見の神殿 ========================
function temple(gen: any, x: number, z: number, seed: number): Struct {
  const r = new RNG(seed), y = 26, N = 5, C = 14;
  // 迷路のように部屋をつなぐ
  const open: number[] = new Array(N * N).fill(0), seen = new Array(N * N).fill(false), kind: string[] = new Array(N * N).fill('');
  const walk = (i: number, j: number) => { seen[j * N + i] = true; const ds = [0, 1, 2, 3].sort(() => r.next() - 0.5); for (const d of ds) { const ni = i + DXZ[d][0], nj = j + DXZ[d][1]; if (ni < 0 || nj < 0 || ni >= N || nj >= N || seen[nj * N + ni]) continue; open[j * N + i] |= 1 << d; open[nj * N + ni] |= 1 << (d ^ 1); walk(ni, nj); } };
  walk(2, 2);
  for (let k = 0; k < 5; k++) { const i = r.int(N - 1), j = r.int(N); open[j * N + i] |= 8; open[j * N + i + 1] |= 4; }
  for (let k = 0; k < N * N; k++) kind[k] = r.pick(['hall', 'hall', 'library', 'store', 'prison', 'fountain', 'pillar', 'mush']);
  const gate = r.pick([0, 4, 20, 24]); kind[gate] = 'gate'; kind[12] = 'stairs';
  if (!kind.includes('library')) kind[7] = 'library';
  const br = (i: number, j: number, k: number) => ['stone_bricks', 'stone_bricks', 'mossy_stone_bricks', 'cracked_stone_bricks', 'stone_bricks'][hash3(seed, i, j, k) % 5];
  const gx = x + ((gate % N) - 2) * C, gz = z + (Math.floor(gate / N) - 2) * C;
  const draw = (c: StructCtx) => {
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const ox = x + (i - 2) * C, oz = z + (j - 2) * C;
      if (ox + 8 < c.X || ox - 8 > c.X + 15 || oz + 8 < c.Z || oz - 8 > c.Z + 15) continue;
      const b = new Builder(c, ox, y, oz, 0), k = kind[j * N + i], o = open[j * N + i];
      const R = new RNG(hash3(seed, i, 7, j));
      for (let q = -1; q <= 6; q++) for (let a = -7; a <= 6; a++) for (let d = -7; d <= 6; d++) { const e = a === -7 || a === 6 || d === -7 || d === 6 || q === -1 || q === 6; b.s(a, q, d, e ? br(ox + a, q, oz + d) : 'air'); }
      for (let d = 0; d < 4; d++) if (o & (1 << d)) { const w = [[-1, -7, 1, -7], [-1, 6, 1, 6], [-7, -1, -7, 1], [6, -1, 6, 1]][d]; b.fill(w[0], 0, w[1], w[2], 2, w[3], 'air'); b.fill(w[0], 3, w[1], w[2], 3, w[3], 'chiseled_stone_bricks'); }
      for (const [a, d, f] of [[-6, -3, 3], [5, 2, 2]]) b.s(a, 2, d, 'torch', f + 1);
      if (k === 'library') { for (const a of [-5, -3, 2, 4]) for (let d = -5; d <= 4; d++) if (Math.abs(d + 0.5) > 1.6) b.fill(a, 0, d, a, 2, d, 'bookshelf'); b.chest(-6, 0, -6, 1, 'library', R.int(1e9)); b.fill(-6, 4, -6, 5, 4, -6, 'cobweb', 0, 0); b.s(0, 5, 0, 'lantern', 1); }
      else if (k === 'store') { b.chest(-6, 0, 5, 0, 'temple', R.int(1e9)); b.chest(5, 0, -6, 1, 'temple', R.int(1e9)); b.fill(-5, 0, 5, -4, 1, 5, 'barrel', 1); b.s(4, 0, -6, 'hay'); b.s(4, 0, 5, 'crafting_table'); b.face(3, 0, 5, 'furnace', 0); }
      else if (k === 'prison') { b.fill(-6, 0, -2, -3, 4, -2, 'iron_bars'); b.fill(2, 0, -2, 5, 4, -2, 'iron_bars'); b.fill(-3, 0, -6, -3, 4, -2, 'iron_bars'); b.fill(2, 0, -6, 2, 4, -2, 'iron_bars'); b.door(-3, 0, -4, 'iron_door', 2); b.ent(-5, 0, -5, 'kakashi'); }
      else if (k === 'fountain') { b.walls(-2, 0, -2, 2, 0, 2, 'stone_bricks'); b.fill(-1, 0, -1, 1, 0, 1, 'water'); b.fill(0, 0, 0, 0, 2, 0, 'chiseled_stone_bricks'); b.s(0, 3, 0, 'sea_lantern'); }
      else if (k === 'pillar') { for (const a of [-4, 3]) for (const d of [-4, 3]) b.fill(a, 0, d, a, 5, d, 'quartz_pillar'); b.s(0, 5, 0, 'lantern', 1); }
      else if (k === 'mush') { for (let q = 0; q < 12; q++) b.s(R.range(-6, 5), 0, R.range(-6, 5), R.chance(0.5) ? 'glow_mushroom' : 'brown_mushroom'); }
      else if (k === 'stairs') { for (let q = 0; q < 60; q++) { const p = q % 12, pts = [[-2, -2], [-1, -2], [0, -2], [1, -2], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-2, 1], [-2, 0], [-2, -1]][p]; const yy = Math.floor(q / 1.5); if (y + yy > gen.heightAt(x, z)) break; b.walls(-3, yy, -3, 2, yy, 2, 'stone_bricks'); if (q % 3 !== 2) { /* 段 */ } for (let u = 0; u < 4; u++) b.s(pts[0], yy + 1 + u, pts[1], 'air'); } const top = gen.heightAt(x, z) - y; b.fill(-2, 0, -2, 1, top, 1, 'air'); b.walls(-3, 6, -3, 2, top, 2, 'stone_bricks'); for (let q = 0; q <= top; q++) { const p = q % 12, pt = [[-2, -2], [-1, -2], [0, -2], [1, -2], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-2, 1], [-2, 0], [-2, -1]][p]; b.s(pt[0], q, pt[1], 'stone_bricks'); b.fill(-1, q, -1, 0, q, 0, 'stone_bricks'); } b.fill(-1, 0, -1, 0, top - 1, 0, 'stone_bricks'); for (let q = 8; q < top; q += 8) b.s(-1, q, -1, 'shine_stone'); for (const [a, d] of [[-3, -3], [2, 2], [-3, 2], [2, -3]]) b.fill(a, top, d, a, top + 2, d, 'stone_bricks'); b.fill(-3, top + 3, -3, 2, top + 3, 2, 'stone_bricks_slab'); b.fill(-1, 0, 2, 0, 2, 2, 'air'); b.fill(-2, 0, 3, 1, 2, 6, 'air', 0, 1); if (!(o & 2)) b.fill(-2, 0, 6, 1, 2, 6, 'stone_bricks'); }
      else if (k === 'gate') {
        b.fill(-3, 0, -3, 2, 0, 2, 'star_bricks'); b.fill(-2, 0, -2, 1, 0, 1, 'lava');
        // 8つの台座
        const E = eyeMask(seed);
        let n = 0;
        for (const [a, d, f] of PED) { b.s(a, 1, d, 'star_pedestal', f | (E & (1 << n) ? 4 : 0)); n++; }
        for (const [a, d] of [[-3, -3], [2, -3], [-3, 2], [2, 2]]) { b.s(a, 1, d, 'star_bricks'); b.fill(a, 2, d, a, 4, d, 'starlit_pillar'); b.s(a, 5, d, 'sea_lantern'); }
        for (let a = -1; a <= 0; a++) b.stairs(a, 0, 3, 'star_bricks_stairs', 0);
        b.spawner(4, 0, 4, 'ishimushi'); b.chest(-6, 0, -6, 1, 'temple', R.int(1e9));
      }
    }
  };
  return { type: 'star_temple', x: gx, y: y + 1, z: gz, x0: x - 40, z0: z - 40, x1: x + 40, z1: z + 40, under: true, avoid: [[x - 6, z - 6, x + 6, z + 6]], draw };
}
/** 台座の位置(門の中心から) [x, z, 向き] */
export const PED: number[][] = [[-2, -3, 1], [1, -3, 1], [-2, 2, 0], [1, 2, 0], [-3, -2, 3], [-3, 1, 3], [2, -2, 2], [2, 1, 2]];
const eyeMask = (seed: number) => { let m = 0; for (let i = 0; i < 8; i++) if (hash2(seed, i, 77) % 5 === 0) m |= 1 << i; return m === 255 ? 1 : m; };

// ======================== 竜宮 ========================
function ryugu(gen: any, x: number, z: number, seed: number): Struct {
  const y = Math.min(47, gen.heightAt(x, z) + 1);
  const draw = (c: StructCtx) => {
    const b = new Builder(c, x, y, z, 0), r = new RNG(seed);
    b.base(-15, -15, 15, 15, 10, 'ryugu_stone');
    b.fill(-15, 0, -15, 15, 0, 15, 'dark_ryugu');
    b.walls(-15, 1, -15, 15, 2, 15, 'ryugu_bricks'); b.fill(-2, 1, 15, 2, 2, 15, 'water');
    for (const i of [-15, 15]) for (const j of [-15, 15]) { b.fill(i, 1, j, i, 6, j, 'ryugu_bricks'); b.s(i, 7, j, 'sea_lantern'); }
    torii(b, 1, 15, 4, 7, 'red_plaster', 'dark_ryugu');
    let fy = 1; const sz = [9, 7, 5];
    for (let f = 0; f < 3; f++) {
      const w = sz[f];
      b.fill(-w, fy, -w, w, fy + 4, w, 'water');
      b.fill(-w, fy - 1, -w, w, fy - 1, w, 'ryugu_bricks'); if (f) b.fill(-1, fy - 1, -1, 1, fy - 1, 1, 'water');
      b.walls(-w, fy, -w, w, fy + 4, w, 'ryugu_stone');
      for (let q = -w; q <= w; q += 3) for (const s of [-w, w]) { b.fill(q, fy, s, q, fy + 4, s, 'red_plaster'); b.fill(s, fy, q, s, fy + 4, q, 'red_plaster'); }
      for (let q = -w + 1; q < w; q += 3) for (const s of [-w, w]) { b.s(q, fy + 2, s, 'sea_lantern'); b.s(s, fy + 2, q, 'sea_lantern'); }
      b.fill(-1, fy, w, 1, fy + 2, w, 'water');
      for (let q = 0; q < 2; q++) { const e = w + 2 - q; b.walls(-e, fy + 5 + q, -e, e, fy + 5 + q, e, 'dark_ryugu'); }
      if (f === 0) { for (const [i, j] of [[-6, -6], [6, 6], [-6, 6], [6, -6]]) b.fill(i, fy, j, i, fy + 4, j, 'gold_block', 0, 1), b.fill(i, fy + 1, j, i, fy + 3, j, 'ryugu_bricks'); for (let k = 0; k < 8; k++) b.s(r.range(-7, 7), fy + 4, r.range(-7, 7), 'wet_sponge'); b.ent(4, fy + 1, 0, 'ryuhei'); b.ent(-4, fy + 1, 0, 'ryuhei'); b.ent(0, fy + 1, -4, 'ryuhei'); }
      if (f === 1) { b.chest(-w + 1, fy, 0, 3, 'ryugu', r.int(1e9)); b.chest(w - 1, fy, 0, 2, 'ryugu', r.int(1e9)); b.ent(3, fy + 1, 3, 'ryuhei'); }
      if (f === 2) { b.chest(0, fy, -w + 1, 1, 'ryugu_top', r.int(1e9)); b.fill(-1, fy, -w + 2 - 1, -1, fy, -w + 1, 'gold_block'); b.s(1, fy, -w + 1, 'gold_block'); b.ent(0, fy + 1, 0, 'ryuhei', { elite: true }); b.fill(-w, fy + 7, -w, w, fy + 7, w, 'dark_ryugu'); b.fill(-2, fy + 8, -2, 2, fy + 8, 2, 'dark_ryugu'); b.s(0, fy + 9, 0, 'sea_lantern'); }
      fy += 6;
    }
    for (let k = 0; k < 24; k++) { const i = r.range(-14, 14), j = r.range(-14, 14); if (Math.max(Math.abs(i), Math.abs(j)) < 11) continue; b.s(i, 1, j, 'coral_' + r.pick(['tube', 'brain', 'bubble', 'fire', 'horn'])); }
  };
  return { type: 'ryugu', x, y, z, x0: x - 18, z0: z - 18, x1: x + 18, z1: z + 18, under: false, avoid: [], draw };
}

// ======================== 小さなもの ========================
function ship(gen: any, x: number, z: number, seed: number): Struct {
  const y = gen.heightAt(x, z), rot = hash2(seed, 1, 2) & 3;
  const draw = (c: StructCtx) => {
    const b = new Builder(c, x, y, z, rot), r = new RNG(seed), W = r.pick(['oak', 'cedar', 'mahogany']);
    for (let j = -8; j <= 8; j++) { const w = j < -6 ? 1 : j < -4 ? 2 : j > 6 ? 2 : 3; for (let q = 0; q < 4; q++) { const ww = Math.min(w, 1 + q); for (let i = -ww; i <= ww; i++) { const e = Math.abs(i) === ww || q === 0 || j === -8 || j === 8; if (hash3(seed, i, q, j) % 9 === 0) continue; if (e) b.s(i, q, j, W + (q === 3 ? '_planks' : '_planks')); else if (q < 3) b.s(i, q, j, y + q <= 71 ? 'water' : 'air'); else if (hash3(seed, i, 9, j) % 3) b.s(i, q, j, W + '_planks'); } } }
    b.fill(0, 1, -2, 0, 9, -2, W + '_log'); for (let i = -3; i <= 3; i++) b.log(i, 7, -2, W + '_log', 1); for (let i = -2; i <= 2; i++) for (let q = 4; q < 7; q++) if (hash3(seed, i, q, 5) % 3) b.s(i, q, -2, 'white_wool');
    b.chest(0, 1, 5, 0, 'ship', r.int(1e9)); if (r.chance(0.6)) b.chest(0, 1, -5, 1, 'ship', r.int(1e9));
  };
  return { type: 'shipwreck', x, y, z, x0: x - 10, z0: z - 10, x1: x + 10, z1: z + 10, under: false, avoid: [[x - 9, z - 9, x + 9, z + 9]], draw };
}
function kamakura(gen: any, x: number, z: number, seed: number): Struct {
  const y = gen.heightAt(x, z);
  const draw = (c: StructCtx) => {
    const b = new Builder(c, x, y, z, hash2(seed, 1, 2) & 3), r = new RNG(seed);
    b.base(-4, -4, 4, 4, 3, 'snow_block');
    for (let q = 0; q <= 5; q++) for (let i = -5; i <= 5; i++) for (let j = -5; j <= 5; j++) { const d = i * i + j * j + q * q * 1.15; if (d < 24) b.s(i, q, j, q === 0 ? 'snow_block' : d < 14 ? 'air' : 'snow_block'); }
    b.fill(0, 1, 3, 0, 2, 5, 'air'); b.fill(-2, 0, -2, 2, 0, 2, 'cedar_planks'); b.bed(-2, 1, -1, 'red_bed', 0); b.chest(2, 1, -2, 1, 'kamakura', r.int(1e9)); b.face(2, 1, 1, 'furnace', 2); b.s(1, 1, -2, 'andon'); b.s(-1, 1, -2, 'crafting_table');
    b.ent(3, 1, 7, 'yukidaruma');
  };
  return { type: 'kamakura', x, y, z, x0: x - 8, z0: z - 8, x1: x + 8, z1: z + 8, under: false, avoid: [[x - 7, z - 7, x + 7, z + 7]], draw };
}
function hut(gen: any, x: number, z: number, seed: number): Struct {
  const y = 73;
  const draw = (c: StructCtx) => {
    const b = new Builder(c, x, y, z, hash2(seed, 1, 2) & 3), r = new RNG(seed);
    for (const i of [-3, 3]) for (const j of [-3, 3]) b.fill(i, -7, j, i, 5, j, 'ebony_log');
    b.fill(-3, 1, -3, 3, 7, 4, 'air'); b.fill(-3, 0, -3, 3, 0, 4, 'ebony_planks'); b.walls(-3, 1, -3, 3, 3, 3, 'ebony_planks'); for (const i of [-3, 3]) for (const j of [-3, 3]) b.fill(i, 1, j, i, 4, j, 'ebony_log');
    b.fill(0, 1, 3, 0, 2, 3, 'air'); b.s(-3, 2, 0, 'air'); b.s(3, 2, 0, 'purple_pane');
    for (let i = 0; i <= 4; i++) for (let q = -4; q <= 4; q++) { if (4 - i === 0) b.s(q, 4 + i, 0, 'ebony_planks'); else { b.stairs(q, 4 + i, 4 - i, 'ebony_planks_stairs', 0); b.stairs(q, 4 + i, -4 + i, 'ebony_planks_stairs', 1); } }
    b.s(-2, 1, -2, 'cauldron', 3); b.s(2, 1, -2, 'brewing_stand'); b.s(0, 1, -2, 'crafting_table'); b.chest(-2, 1, 2, 0, 'hut', r.int(1e9)); b.s(2, 1, 2, 'purple_candle', 7);
    b.ent(0, 1, 0, 'yakushi', { keep: true }); b.ent(1, 1, 1, 'neko');
  };
  return { type: 'swamp_hut', x, y, z, x0: x - 7, z0: z - 7, x1: x + 7, z1: z + 7, under: false, avoid: [[x - 7, z - 7, x + 7, z + 7]], draw };
}
function ruinGate(gen: any, x: number, z: number, seed: number): Struct {
  const y = Math.max(72, gen.heightAt(x, z));
  const draw = (c: StructCtx) => {
    const b = new Builder(c, x, y, z, hash2(seed, 1, 2) & 3), r = new RNG(seed);
    for (let i = -6; i <= 6; i++) for (let j = -5; j <= 5; j++) if (i * i + j * j < 22 + (hash2(seed, i, j) % 14)) { b.s(i, 0, j, ['scorched_rock', 'scorched_rock', 'magma', 'blackstone', 'gravel'][hash2(seed, i, j + 50) % 5]); b.s(i, -1, j, 'scorched_rock'); b.fill(i, 1, j, i, 4, j, 'air', 0, 1); }
    // こわれた黒曜石の鳥居
    const O = (i: number, q: number) => { const v = hash3(seed, i, q, 0) % 10; if (v < 7) b.s(i, q, 0, v < 2 ? 'crying_obsidian' : 'obsidian'); };
    for (let q = 0; q <= 4; q++) { O(-2, q); O(2, q); } for (let i = -3; i <= 3; i++) O(i, 5);
    b.chest(3, 1, 2, 0, 'ruin_gate', r.int(1e9)); b.s(-3, 1, 2, 'gold_block'); b.s(-3, 0, -2, 'lava');
  };
  return { type: 'ruined_gate', x, y, z, x0: x - 8, z0: z - 8, x1: x + 8, z1: z + 8, under: false, avoid: [[x - 7, z - 7, x + 7, z + 7]], draw };
}
function crater(gen: any, x: number, z: number, seed: number): Struct {
  const y = gen.heightAt(x, z);
  const draw = (c: StructCtx) => {
    const R = 7, b = new Builder(c, x, y, z, 0);
    for (let i = -R - 2; i <= R + 2; i++) for (let j = -R - 2; j <= R + 2; j++) {
      const d = Math.sqrt(i * i + j * j) + (hash2(seed, i, j) % 10) / 14;
      if (d > R + 2) continue;
      const dep = d < R ? Math.round(5 * (1 - (d / R) ** 2)) : 0;
      for (let q = 6; q > -dep; q--) b.s(i, q, j, 'air');
      if (d < R) { b.s(i, -dep, j, hash2(seed, i, j + 9) % 4 ? 'coarse_dirt' : 'gravel'); b.s(i, -dep - 1, j, 'stone'); } else if (hash2(seed, i, j) % 3) b.s(i, 1, j, 'coarse_dirt'); 
    }
    for (let i = -2; i <= 2; i++) for (let q = -2; q <= 2; q++) for (let j = -2; j <= 2; j++) if (i * i + q * q + j * j < 7) b.s(i, q - 5, j, i * i + q * q + j * j < 2 ? (hash3(seed, i, q, j) % 3 ? 'meteor_ore' : 'magma') : hash3(seed, i, q, j) % 6 ? 'meteor_rock' : 'magma');
  };
  return { type: 'crater', x, y, z, x0: x - 10, z0: z - 10, x1: x + 10, z1: z + 10, under: false, avoid: [[x - 10, z - 10, x + 10, z + 10]], draw };
}
function tower(gen: any, x: number, z: number, seed: number): Struct {
  const y = Math.max(72, gen.heightAt(x, z));
  const draw = (c: StructCtx) => {
    const b = new Builder(c, x, y, z, hash2(seed, 1, 2) & 3), r = new RNG(seed);
    b.base(-3, -3, 3, 3, 6, 'cobble'); b.fill(-4, 1, -4, 4, 18, 4, 'air'); b.fill(-3, 0, -3, 3, 0, 3, 'cobble');
    for (const i of [-3, 3]) for (const j of [-3, 3]) b.fill(i, 1, j, i, 12, j, 'stripped_cedar_log');
    for (const q of [4, 8]) { b.fill(-3, q, -3, 3, q, 3, 'cedar_planks'); b.s(2, q, -2, 'air'); }
    b.fill(-4, 12, -4, 4, 12, 4, 'cedar_planks'); b.s(2, 12, -2, 'air'); b.walls(-4, 13, -4, 4, 13, 4, 'cedar_fence'); for (const i of [-4, 4]) for (const j of [-4, 4]) b.fill(i, 13, j, i, 15, j, 'cedar_fence');
    b.ladder(2, 1, 12, -2, 1); for (let q = 1; q <= 11; q++) b.s(2, q, -3, 'cedar_planks');
    for (let i = 0; i <= 5; i++) for (let k = -(5 - i); k <= 5 - i; k++) { const e = 5 - i; if (e === 0) { b.s(0, 16 + i, 0, 'hay'); break; } b.stairs(k, 16 + i, e, 'cedar_planks_stairs', 0); b.stairs(k, 16 + i, -e, 'cedar_planks_stairs', 1); b.stairs(e, 16 + i, k, 'cedar_planks_stairs', 2); b.stairs(-e, 16 + i, k, 'cedar_planks_stairs', 3); }
    b.chest(-2, 13, 2, 0, 'tower', r.int(1e9)); b.s(0, 13, 0, 'lantern'); b.s(5, 13, 0, 'air');
    b.ent(0, 13, 1, 'sanzoku', { keep: true, chief: true }); b.ent(1, 5, 1, 'sanzoku', { keep: true }); b.ent(-1, 1, 1, 'sanzoku', { keep: true }); b.ent(5, 1, 5, 'sanzoku', { keep: true }); b.ent(-5, 1, 4, 'sanzoku', { keep: true });
    b.s(5, 1, 3, 'gray_nobori', 4); b.s(5, 2, 3, 'gray_nobori', 4); b.face(6, 1, 0, 'campfire', 0, 4);
  };
  return { type: 'watchtower', x, y, z, x0: x - 9, z0: z - 9, x1: x + 9, z1: z + 9, under: false, avoid: [[x - 8, z - 8, x + 8, z + 8]], draw };
}

// ======================== 置き方 ========================
export interface Place { type: string; gap: number; sep: number; salt: number; rad: number; ok: (gen: any, x: number, z: number, b: number, r: RNG) => boolean; make: (gen: any, x: number, z: number, seed: number) => Struct }
const flatAt = (gen: any, x: number, z: number, d: number, tol: number) => { const a = gen.heightAt(x, z); if (a < 72) return false; for (const [i, j] of [[d, 0], [-d, 0], [0, d], [0, -d]]) if (Math.abs(gen.heightAt(x + i, z + j) - a) > tol) return false; return gen.col(x, z).m < 0.12; };
const inB = (...n: string[]) => { const s = new Set(n.map((k) => BI[k])); return (b: number) => s.has(b); };
const VIL = inB('plains', 'flower_field', 'forest', 'sakura_hills', 'bamboo_grove', 'desert', 'savanna', 'taiga', 'snowy_plains', 'maple_forest', 'birch_forest', 'meadow');
const LANDY = (b: number) => !isOcean(b) && b !== BI.river && b !== BI.frozen_river;
export const PLACES: Place[] = [
  { type: 'village', gap: 22, sep: 7, salt: 101, rad: 4, ok: (g, x, z, b) => VIL(b) && flatAt(g, x, z, 14, 5), make: village },
  { type: 'shrine', gap: 16, sep: 5, salt: 202, rad: 1, ok: (g, x, z, b) => inB('forest', 'sakura_hills', 'bamboo_grove', 'maple_forest', 'taiga', 'birch_forest', 'snowy_taiga', 'meadow', 'onsen')(b) && flatAt(g, x, z, 7, 4), make: shrine },
  { type: 'castle', gap: 44, sep: 12, salt: 303, rad: 2, ok: (g, x, z, b) => inB('dark_forest', 'sakura_hills', 'plains', 'maple_forest', 'forest')(b) && flatAt(g, x, z, 14, 7), make: castle },
  { type: 'tomb', gap: 22, sep: 6, salt: 404, rad: 2, ok: (g, x, z, b) => b === BI.desert && flatAt(g, x, z, 12, 6), make: kofun },
  { type: 'jungle_ruin', gap: 20, sep: 6, salt: 505, rad: 1, ok: (g, x, z, b) => b === BI.jungle && flatAt(g, x, z, 6, 6), make: jungleRuin },
  { type: 'mine', gap: 15, sep: 4, salt: 606, rad: 6, ok: () => true, make: mine },
  { type: 'ryugu', gap: 30, sep: 8, salt: 707, rad: 2, ok: (g, x, z, b) => (b === BI.deep_ocean || b === BI.ocean || b === BI.warm_ocean) && g.heightAt(x, z) < 47, make: ryugu },
  { type: 'shipwreck', gap: 16, sep: 5, salt: 808, rad: 1, ok: (g, x, z, b) => isOcean(b) || b === BI.beach, make: ship },
  { type: 'kamakura', gap: 18, sep: 6, salt: 909, rad: 1, ok: (g, x, z, b) => inB('snowy_plains', 'snowy_taiga', 'ice_spikes')(b) && flatAt(g, x, z, 4, 3), make: kamakura },
  { type: 'swamp_hut', gap: 16, sep: 5, salt: 1010, rad: 1, ok: (g, x, z, b) => b === BI.swamp, make: hut },
  { type: 'ruined_gate', gap: 19, sep: 6, salt: 1111, rad: 1, ok: (g, x, z, b) => LANDY(b) && flatAt(g, x, z, 5, 5), make: ruinGate },
  { type: 'crater', gap: 24, sep: 7, salt: 1212, rad: 1, ok: (g, x, z, b) => LANDY(b) && flatAt(g, x, z, 7, 5), make: crater },
  { type: 'watchtower', gap: 30, sep: 9, salt: 1313, rad: 1, ok: (g, x, z, b) => inB('plains', 'savanna', 'desert', 'taiga', 'dark_forest', 'snowy_plains', 'forest')(b) && flatAt(g, x, z, 7, 5), make: tower },
];
const cache = new Map<string, Struct | null>();
export function structIn(gen: any, p: Place, rx: number, rz: number): Struct | null {
  const key = gen.seed + p.type + gen.dim + rx + ',' + rz;
  let s = cache.get(key);
  if (s !== undefined) return s;
  const r = new RNG(hash2(gen.seed ^ (p.salt * 7919), rx, rz));
  const cx = rx * p.gap + r.int(p.gap - p.sep), cz = rz * p.gap + r.int(p.gap - p.sep);
  const x = cx * 16 + 8, z = cz * 16 + 8;
  s = null;
  if (Math.max(Math.abs(x), Math.abs(z)) > (gen.dim ? (p.type === 'ember_fort' ? 40 : 24) : p.type === 'mine' ? 0 : p.type === 'village' ? 90 : 60)) { const b = gen.biomeAt(x, z); if (p.ok(gen, x, z, b, r)) s = p.make(gen, x, z, r.int(1 << 30)); }
  if (cache.size > 6000) cache.clear();
  cache.set(key, s);
  return s;
}
/** 星見の神殿の位置(輪の上に並ぶ) */
export function templePos(seed: number): [number, number][] {
  const r = new RNG(hash2(seed, 4242, 1)), out: [number, number][] = [];
  let a = r.next() * 6.283;
  for (const [n, d0] of [[3, 900], [6, 2400], [10, 4200]]) { for (let i = 0; i < n; i++) { const d = d0 + r.float(-160, 200); out.push([Math.round((Math.cos(a) * d) / 16) * 16 + 8, Math.round((Math.sin(a) * d) / 16) * 16 + 8]); a += 6.283 / n + r.float(-0.15, 0.15); } a += r.next(); }
  return out;
}
export function temples(gen: any): Struct[] {
  if (gen._temples) return gen._temples;
  return (gen._temples = templePos(gen.seed).map(([x, z], i) => temple(gen, x, z, hash2(gen.seed, i, 4343))));
}
export function structuresNear(gen: any, cx: number, cz: number): Struct[] {
  const out: Struct[] = [], X = cx * 16, Z = cz * 16;
  for (const p of gen.places || PLACES) {
    const x0 = Math.floor((cx - p.rad) / p.gap), x1 = Math.floor((cx + p.rad) / p.gap), z0 = Math.floor((cz - p.rad) / p.gap), z1 = Math.floor((cz + p.rad) / p.gap);
    for (let rx = x0; rx <= x1; rx++) for (let rz = z0; rz <= z1; rz++) { const s = structIn(gen, p, rx, rz); if (s && s.x1 >= X && s.x0 <= X + 15 && s.z1 >= Z && s.z0 <= Z + 15) out.push(s); }
  }
  if (!gen.dim) for (const s of temples(gen)) if (s.x1 >= X && s.x0 <= X + 15 && s.z1 >= Z && s.z0 <= Z + 15) out.push(s);
  return out;
}
const avoidCache = new Map<string, number[][]>();
export function avoidAt(gen: any, x: number, z: number): boolean {
  const key = gen.seed + ':' + (x >> 4) + ',' + (z >> 4);
  let a = avoidCache.get(key);
  if (!a) { a = []; for (const s of structuresNear(gen, x >> 4, z >> 4)) a.push(...s.avoid); if (avoidCache.size > 4000) avoidCache.clear(); avoidCache.set(key, a); }
  for (const q of a) if (x >= q[0] && x <= q[2] && z >= q[1] && z <= q[3]) return true;
  return false;
}
/** 一番近い建造物を探す */
export function locateStruct(gen: any, type: string, x: number, z: number, maxR = 60): Struct | null {
  let best: Struct | null = null, bd = 1e18;
  const chk = (s: Struct | null) => { if (!s) return; const d = (s.x - x) ** 2 + (s.z - z) ** 2; if (d < bd) { bd = d; best = s; } };
  if (type === 'star_temple') { if (gen.dim) return null; temples(gen).forEach(chk); return best; }
  const p = ((gen.places || PLACES) as Place[]).find((q) => q.type === type);
  if (!p) return null;
  const rx = Math.floor((x >> 4) / p.gap), rz = Math.floor((z >> 4) / p.gap);
  for (let r = 0; r <= maxR; r++) {
    for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) if (Math.max(Math.abs(i), Math.abs(j)) === r) chk(structIn(gen, p, rx + i, rz + j));
    if (best && Math.sqrt(bd) < (r - 0.5) * p.gap * 16) break;
    if (best && r > 3) break;
  }
  return best;
}
void BIOMES;
