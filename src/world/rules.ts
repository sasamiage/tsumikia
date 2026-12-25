// 世界のルール: 支え・成長・火・爆発・落とし物
import { B, BLOCKS, EMIT, FULLCUBE, OPAQUE, REPLACE, SHAPE, SOLID, Shape, Tool, WATERY, st } from './blocks';
import { DX, DY, DZ, RNG, chance, clamp, rint, rrange } from '../core/util';
import { centerTop, solidFace, solidTop } from './shapes';
import { BIOMES } from './biomes';
import { growTree, isSoft } from './gen';
import type { World } from './world';
import type { Chunk } from './chunk';
import type { Entity } from '../entity/entity';
import { ITEM, Stack, elv, mk } from '../item/items';
import { delay, fluidTick, mixLava } from './fluids';
import * as C from './circuit';

const ids = (...n: string[]) => new Set(n.map((x) => B[x]));
const SOIL = ids('grass', 'dirt', 'coarse_dirt', 'podzol', 'mycelium', 'moss', 'farmland', 'mud', 'clay', 'ember_nylium', 'azure_nylium');
const SANDY = ids('sand', 'red_sand', 'gravel', 'terracotta', 'ash_sand', ...['red', 'orange', 'yellow', 'white', 'brown', 'lgray'].map((c) => c + '_terracotta'));
const LOGS = new Set(BLOCKS.filter((b) => b.family === 'log' || b.name === 'mushroom_stem').map((b) => b.id)), LEAVES = new Set(BLOCKS.filter((b) => b.family === 'leaves').map((b) => b.id));
export const isLog = (id: number) => LOGS.has(id), isLeaf = (id: number) => LEAVES.has(id), isSoil = (id: number) => SOIL.has(id);
export const hotDim = (w: World) => w.dim === 1;

// ======================== 支え ========================
export function canStay(w: World, x: number, y: number, z: number, s: number): boolean {
  const id = s >> 4, m = s & 15, b = BLOCKS[id], un = w.get(x, y - 1, z), u = un >> 4;
  const at = (d: number) => { const X = x + DX[d], Z = z + DZ[d]; return !w.loaded(X, Z) || solidFace(w.get(X, y + DY[d], Z), d ^ 1); };
  switch (b.support) {
    case '': case 'attach0': return true;
    case 'plant': return SHAPE[id] === Shape.TALL && m & 8 ? u === id && !(un & 8) : SOIL.has(u);
    case 'sandy': return SOIL.has(u) || SANDY.has(u);
    case 'mushroom': return OPAQUE[un] === 1 && (w.dim === 1 || u === B.mycelium || u === B.podzol || u === B.ember_nylium || u === B.azure_nylium || b.name === 'glow_mushroom' || w.bright(x, y, z) < 14);
    case 'cane': { if (u === id) return true; if (!SOIL.has(u) && !SANDY.has(u)) return false; for (let d = 2; d < 6; d++) { const n = w.get(x + DX[d], y - 1, z + DZ[d]) >> 4; if (WATERY[n] || n === B.ice) return true; } return false; }
    case 'bamboo': return u === id || SOIL.has(u) || SANDY.has(u);
    case 'cactus': { if (u !== id && !SANDY.has(u)) return false; for (let d = 2; d < 6; d++) { const n = w.get(x + DX[d], y, z + DZ[d]); if (SOLID[n >> 4] || n >> 4 === B.lava) return false; } return true; }
    case 'vine': { if (!m) return at(1) || w.get(x, y + 1, z) >> 4 === id; return vineMask(w, x, y, z, s) !== 0; }
    case 'water': return (un >> 4 === B.water && (un & 15) === 0) || u === B.ice;
    case 'seabed': return solidTop(un) && u !== B.magma;
    case 'kelp': return u === id || solidTop(un);
    case 'farm': return u === B.farmland;
    case 'paddy': return SOIL.has(u);
    case 'hang': { const a = w.get(x, y + 1, z); return a >> 4 === id || solidFace(a, 0) || isLeaf(a >> 4); }
    case 'drip': return m & 1 ? solidTop(un) || (u === id && (un & 1) === 1) : solidFace(w.get(x, y + 1, z), 0) || (w.get(x, y + 1, z) >> 4 === id && !(w.get(x, y + 1, z) & 1));
    case 'attach': return at(Math.min(5, m & 7));
    case 'nylium': return SOIL.has(u);
    case 'door': return m & 8 ? u === id && !(un & 8) : solidTop(un);
    case 'floor': return b.family === 'sign' || b.family === 'nobori' ? SOLID[u] === 1 : SHAPE[id] === Shape.PLATE ? centerTop(un) : solidTop(un);
    case 'wall': return at(((m & 3) + 2) ^ 1);
    case 'any': return u !== 0 && !(un >> 4 === B.water || un >> 4 === B.lava) || (u === B.water && false);
    case 'torch': return m === 0 ? centerTop(un) : at((((m - 1) & 3) + 2) ^ 1);
    case 'lantern': { if (!(m & 1)) return centerTop(un); const a = w.get(x, y + 1, z); return solidFace(a, 0) || isLeaf(a >> 4) || [Shape.CHAIN, Shape.FENCE, Shape.WALL, Shape.LANTERN, Shape.SLAB, Shape.STAIRS, Shape.HOPPER].includes(SHAPE[a >> 4]); }
    case 'full': return solidTop(un) || isLeaf(u);
  }
  return true;
}
function vineMask(w: World, x: number, y: number, z: number, s: number): number {
  const up = w.get(x, y + 1, z); let m = s & 15;
  for (let k = 0; k < 4; k++) if (m & (1 << k)) { const d = k + 2; if (!solidFace(w.get(x + DX[d], y, z + DZ[d]), d ^ 1) && !(up >> 4 === s >> 4 && up & (1 << k)) && !isLeaf(w.get(x + DX[d], y, z + DZ[d]) >> 4)) m &= ~(1 << k); }
  return m;
}
const PAIRS = new Set<number>([Shape.DOOR, Shape.TALL, Shape.BED]);
/** 二つで一組のブロックの相方の位置 [dx,dy,dz] */
export function mate(s: number): [number, number, number] {
  const m = s & 15;
  if (SHAPE[s >> 4] === Shape.BED) { const d = (m & 3) + 2, k = m & 8 ? -1 : 1; return [DX[d] * k, 0, DZ[d] * k]; }
  return [0, m & 8 ? -1 : 1, 0];
}
const isMate = (s: number, o: number) => o >> 4 === s >> 4 && (o & 8) !== (s & 8);
/** 大きいチェストのもう片方の位置 */
export function chestMate(w: World, x: number, y: number, z: number, s: number): [number, number, number] {
  const p = (s >> 2) & 3; if (!p) return null;
  const f = s & 3, right = [5, 4, 2, 3][f]; // 正面から見て…置く人から見た右
  const d = p === 1 ? right ^ 1 : right, o = w.get(x + DX[d], y, z + DZ[d]);
  return o >> 4 === s >> 4 && (o & 3) === f && ((o >> 2) & 3) === (p ^ 3) ? [x + DX[d], y, z + DZ[d]] : null;
}

// ======================== 変化の知らせ ========================
export function neighbor(w: World, x: number, y: number, z: number, fx: number, fy: number, fz: number, d: number): void {
  const s = w.get(x, y, z); if (!s) return;
  const id = s >> 4, b = BLOCKS[id], sh = SHAPE[id], m = s & 15;
  if (id === B.water || id === B.lava) { if (id === B.lava && mixLava(w, x, y, z, s)) return; w.schedule(x, y, z, delay(w, id)); return; }
  if (WATERY[id]) w.schedule(x, y, z, 5);
  if (b.fall) { w.schedule(x, y, z, 2); return; }
  if (PAIRS.has(sh)) { const o = mate(s); if (w.loaded(x + o[0], z + o[2]) && !isMate(s, w.get(x + o[0], y + o[1], z + o[2]))) { w.set(x, y, z, WATERY[id] ? st('water') : 0); return; } }
  if (b.support && !canStay(w, x, y, z, s)) { destroy(w, x, y, z); return; }
  if (sh === Shape.VINE && m) { const v = vineMask(w, x, y, z, s); if (v !== m && v) w.set(x, y, z, (id << 4) | v); return; }
  if (sh === Shape.CHEST && m >> 2 && !chestMate(w, x, y, z, s)) { w.set(x, y, z, (id << 4) | (m & 3), 5); return; }
  if (d === 1 && (id === B.farmland || id === B.dirt_path) && solidTop(w.get(x, y + 1, z))) { w.set(x, y, z, st('dirt')); return; }
  if (id === B.fire || id === B.azure_fire) { if (!fireOk(w, x, y, z)) w.set(x, y, z, 0); return; }
  if (id === B.gate) { if (!gateOk(w, x, y, z, m & 1)) breakGate(w, x, y, z); return; }
  if (id === B.sponge && w.get(fx, fy, fz) >> 4 === B.water) { soak(w, x, y, z); return; }
  C.neighbor(w, x, y, z, s, fx, fy, fz, d);
}
/** ブロックの種類が変わった直後 */
export function replaced(w: World, x: number, y: number, z: number, old: number, s: number): void {
  const id = s >> 4, o = old >> 4, b = BLOCKS[id];
  if ((LOGS.has(o) || LEAVES.has(o)) && !LOGS.has(id) && !LEAVES.has(id)) leafCheck(w, x, y, z, LOGS.has(o) ? 4 : 1);
  if (id === B.water || id === B.lava) { if (id === B.lava && mixLava(w, x, y, z, s)) return; w.schedule(x, y, z, delay(w, id)); }
  else if (WATERY[id]) w.schedule(x, y, z, 5);
  if (b.fall) w.schedule(x, y, z, 2);
  if (id === B.fire) w.schedule(x, y, z, 30 + rint(10));
  if (id === B.sponge) soak(w, x, y, z);
  if (id === B.wet_sponge && w.dim === 1) { w.set(x, y, z, st('sponge')); w.game.sound('fizz', x, y, z, 0.6, 1); }
  if (o === B.obsidian || o === B.gate) for (let d = 0; d < 6; d++) { const n = w.get(x + DX[d], y + DY[d], z + DZ[d]); if (n >> 4 === B.gate && !gateOk(w, x + DX[d], y + DY[d], z + DZ[d], n & 1)) breakGate(w, x + DX[d], y + DY[d], z + DZ[d]); }
  C.replaced(w, x, y, z, old, s);
}
export function scheduled(w: World, x: number, y: number, z: number, s: number): void {
  const id = s >> 4, b = BLOCKS[id];
  if (id === B.water || id === B.lava) { fluidTick(w, x, y, z, s); return; }
  if (b.fall) { if (fallable(w.get(x, y - 1, z)) && y > 0) w.game.falling(w, x, y, z, s); return; }
  if (id === B.fire) { fireTick(w, x, y, z, s); return; }
  if (LEAVES.has(id)) { if (!(s & 1) && !nearLog(w, x, y, z)) destroy(w, x, y, z, { fx: false }); return; }
  if (id === B.ice && s & 15) { const m = s & 15; if (m >= 4 || chance(0.4)) melt(w, x, y, z); else { w.set(x, y, z, (id << 4) | (m + 1), 0); w.schedule(x, y, z, 20 + rint(20)); } return; }
  if (id === B.composter) { if ((s & 15) === 7) { w.set(x, y, z, s + 1, 0); w.game.sound('compost', x + 0.5, y + 0.5, z + 0.5, 1, 1.5); C.containerChanged(w, x, y, z); } return; }
  C.scheduled(w, x, y, z, s);
  if (WATERY[id]) fluidTick(w, x, y, z, s);
}
export function afterTick(w: World): void { C.afterTick(w); }
export const fallable = (s: number) => { const id = s >> 4; return !s || id === B.water || id === B.lava || id === B.fire || (REPLACE[id] === 1 && !SOLID[id]) || WATERY[id] === 1 || (!SOLID[id] && [Shape.CROSS, Shape.TALL].includes(SHAPE[id])); };
const melt = (w: World, x: number, y: number, z: number) => { w.set(x, y, z, hotDim(w) ? 0 : st('water')); };

// ======================== 葉が枯れる ========================
function leafCheck(w: World, x: number, y: number, z: number, r: number) {
  for (let dy = -r; dy <= r; dy++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) { const s = w.get(x + dx, y + dy, z + dz); if (LEAVES.has(s >> 4) && !(s & 1)) w.schedule(x + dx, y + dy, z + dz, rrange(20, r > 1 ? 160 : 70)); }
}
const mark = new Uint8Array(11 * 11 * 11);
function nearLog(w: World, x: number, y: number, z: number): boolean {
  mark.fill(0);
  const q: number[] = [5, 5, 5, 0]; mark[5 * 121 + 5 * 11 + 5] = 1;
  for (let i = 0; i < q.length; i += 4) {
    if (q[i + 3] >= 5) continue;
    for (let d = 0; d < 6; d++) {
      const a = q[i] + DX[d], b = q[i + 1] + DY[d], c = q[i + 2] + DZ[d], k = b * 121 + c * 11 + a;
      if (a < 0 || b < 0 || c < 0 || a > 10 || b > 10 || c > 10 || mark[k]) continue;
      mark[k] = 1;
      if (!w.loaded(x + a - 5, z + c - 5)) return true;
      const v = w.get(x + a - 5, y + b - 5, z + c - 5) >> 4;
      if (LOGS.has(v)) return true;
      if (LEAVES.has(v)) q.push(a, b, c, q[i + 3] + 1);
    }
  }
  return false;
}
// ======================== 火 ========================
const burnOf = (w: World, x: number, y: number, z: number) => BLOCKS[w.get(x, y, z) >> 4].burn;
const forever = (w: World, id: number) => id === B.scorched_rock || id === B.magma || id === B.ash_sand;
function fireOk(w: World, x: number, y: number, z: number): boolean { if (solidTop(w.get(x, y - 1, z))) return true; for (let d = 0; d < 6; d++) if (burnOf(w, x + DX[d], y + DY[d], z + DZ[d])[0] > 0) return true; return false; }
export function canBurnAt(w: World, x: number, y: number, z: number): boolean { return w.get(x, y, z) === 0 && fireOk(w, x, y, z); }
export function setFire(w: World, x: number, y: number, z: number): boolean {
  if (!canBurnAt(w, x, y, z)) return false;
  if (openGate(w, x, y, z)) return true;
  w.set(x, y, z, st(w.get(x, y - 1, z) >> 4 === B.ash_sand ? 'azure_fire' : 'fire')); return true;
}
const rainedOn = (w: World, x: number, y: number, z: number) => w.hasSky && w.game.rainAt(x, y, z);
function fireTick(w: World, x: number, y: number, z: number, s: number) {
  if (w.game.level.rules.fireTick === false) return;
  if (!fireOk(w, x, y, z)) { w.set(x, y, z, 0); return; }
  w.schedule(x, y, z, 30 + rint(10));
  const age = s & 15, un = w.get(x, y - 1, z) >> 4, inf = forever(w, un);
  if (!inf && rainedOn(w, x, y, z) && chance(0.2 + age * 0.03)) { w.set(x, y, z, 0); return; }
  if (age < 15) w.set(x, y, z, (B.fire << 4) | Math.min(15, age + (rint(3) >> 1)), 0);
  if (!inf) {
    let fuel = false; for (let d = 0; d < 6; d++) if (burnOf(w, x + DX[d], y + DY[d], z + DZ[d])[0] > 0) { fuel = true; break; }
    if (!fuel) { if (!solidTop(w.get(x, y - 1, z)) || age > 3) w.set(x, y, z, 0); return; }
    if (burnOf(w, x, y - 1, z)[0] === 0 && age === 15 && chance(0.25)) { w.set(x, y, z, 0); return; }
  }
  const lose = (a: number, b: number, c: number, r: number) => {
    const v = w.get(a, b, c), f = BLOCKS[v >> 4].burn[1];
    if (rint(r) < f) { if (v >> 4 === B.powder_keg) { C.ignite(w, a, b, c); return; } if (rint(age + 10) < 5 && !rainedOn(w, a, b, c)) { w.set(a, b, c, (B.fire << 4) | Math.min(15, age + (rint(5) >> 2))); w.schedule(a, b, c, 30 + rint(10)); } else w.set(a, b, c, 0); }
  };
  lose(x + 1, y, z, 300); lose(x - 1, y, z, 300); lose(x, y - 1, z, 250); lose(x, y + 1, z, 250); lose(x, y, z - 1, 300); lose(x, y, z + 1, 300);
  for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) for (let b = -1; b <= 4; b++) {
    if (!a && !b && !c) continue;
    if (w.get(x + a, y + b, z + c) !== 0) continue;
    let e = 0; for (let d = 0; d < 6; d++) e = Math.max(e, burnOf(w, x + a + DX[d], y + b + DY[d], z + c + DZ[d])[0]);
    if (!e) continue;
    const k = ((e + 40 + w.game.level.diff * 7) / (age + 30)) | 0;
    if (k > 0 && rint(b > 1 ? 100 + (b - 1) * 100 : 100) <= k && !rainedOn(w, x + a, y + b, z + c)) { w.set(x + a, y + b, z + c, (B.fire << 4) | Math.min(15, age + (rint(5) >> 2))); }
  }
}
// ======================== 灼熱界の門 ========================
function frame(w: World, x: number, y: number, z: number, ax: number): [number, number, number, number, number] { // 左下のすみ, 幅, 高さ
  const ob = (a: number, b: number, c: number) => w.get(a, b, c) >> 4 === B.obsidian, ok = (a: number, b: number, c: number) => { const v = w.get(a, b, c) >> 4; return v === 0 || v === B.fire || v === B.gate || v === B.azure_fire; };
  const ux = ax ? 0 : 1, uz = ax ? 1 : 0;
  let b = y; while (b > 1 && y - b < 21 && ok(x, b - 1, z)) b--;
  if (!ob(x, b - 1, z)) return null;
  let l = 0; while (l < 21 && ok(x - ux * (l + 1), b, z - uz * (l + 1)) && ob(x - ux * (l + 1), b - 1, z - uz * (l + 1))) l++;
  if (!ob(x - ux * (l + 1), b, z - uz * (l + 1))) return null;
  const X = x - ux * l, Z = z - uz * l; let W = 0;
  while (W < 22 && ok(X + ux * W, b, Z + uz * W) && ob(X + ux * W, b - 1, Z + uz * W)) W++;
  if (W < 2 || W > 21 || !ob(X + ux * W, b, Z + uz * W)) return null;
  let H = 0;
  outer: for (; H < 22; H++) { for (let k = 0; k < W; k++) if (!ok(X + ux * k, b + H, Z + uz * k)) break outer; if (!ob(X - ux, b + H, Z - uz) || !ob(X + ux * W, b + H, Z + uz * W)) return null; }
  if (H < 3 || H > 21) return null;
  for (let k = 0; k < W; k++) if (!ob(X + ux * k, b + H, Z + uz * k)) return null;
  return [X, b, Z, W, H];
}
export function openGate(w: World, x: number, y: number, z: number): boolean {
  if (w.dim === 2) return false;
  for (const ax of [0, 1]) {
    const f = frame(w, x, y, z, ax); if (!f) continue;
    for (let i = 0; i < f[3]; i++) for (let j = 0; j < f[4]; j++) w.set(f[0] + (ax ? 0 : i), f[1] + j, f[2] + (ax ? i : 0), (B.gate << 4) | ax, 0);
    w.game.sound('gate_open', x, y, z, 1, 1); return true;
  }
  return false;
}
function gateOk(w: World, x: number, y: number, z: number, ax: number): boolean {
  const ok = (d: number) => { const v = w.get(x + DX[d], y + DY[d], z + DZ[d]) >> 4; return v === B.gate || v === B.obsidian; };
  return ok(0) && ok(1) && (ax ? ok(2) && ok(3) : ok(4) && ok(5));
}
function breakGate(w: World, x: number, y: number, z: number) {
  const q = [[x, y, z]]; let n = 0;
  while (q.length && n < 600) { const [a, b, c] = q.pop(); if (w.get(a, b, c) >> 4 !== B.gate) continue; w.set(a, b, c, 0, 16); n++; for (let d = 0; d < 6; d++) q.push([a + DX[d], b + DY[d], c + DZ[d]]); }
  if (n) w.game.sound('glass_break', x, y, z, 1, 0.8);
}
// ======================== スポンジ ========================
function soak(w: World, x: number, y: number, z: number) {
  const q: number[][] = [[x, y, z, 0]]; let n = 0;
  for (let i = 0; i < q.length && n < 65; i++) { const [a, b, c, k] = q[i]; if (k >= 6) continue; for (let d = 0; d < 6; d++) { const p = a + DX[d], r = b + DY[d], t = c + DZ[d], v = w.get(p, r, t); if (v >> 4 === B.water) { w.set(p, r, t, 0, 0); n++; q.push([p, r, t, k + 1]); } else if (WATERY[v >> 4] && v >> 4 !== B.rice) { destroy(w, p, r, t, { fx: false }); w.set(p, r, t, 0, 0); n++; q.push([p, r, t, k + 1]); } } }
  if (n) { w.set(x, y, z, st('wet_sponge')); for (const [a, b, c] of q) w.notify(a, b, c); w.game.sound('splash', x, y, z, 0.7, 0.8); }
}
// ======================== 成長 ========================
const TREE: Record<string, string> = { oak: 'oak', birch: 'birch', cedar: 'cedar', sakura: 'sakura', maple: 'maple', mahogany: 'mahogany', acacia: 'acacia', ebony: 'ebony', emberwood: 'emberwood', azurewood: 'azurewood' };
export function growSapling(w: World, x: number, y: number, z: number, s: number): boolean {
  const kind = BLOCKS[s >> 4].wood; let X = x, Z = z, big = false;
  if (kind === 'mahogany') sq: for (let i = 0; i > -2; i--) for (let j = 0; j > -2; j--) if ([[0, 0], [1, 0], [0, 1], [1, 1]].every(([a, b]) => w.get(x + i + a, y, z + j + b) >> 4 === s >> 4)) { X = x + i; Z = z + j; big = true; break sq; }
  const need = big ? 12 : kind === 'cedar' ? 7 : 5;
  for (let k = 1; k <= need; k++) { const v = w.get(X, y + k, Z); if (v && !isSoft(v) && !LEAVES.has(v >> 4)) return false; }
  const put = new Map<string, [number, number, number, number]>();
  const get = (a: number, b: number, c: number) => { const p = put.get(a + ',' + b + ',' + c); return p ? p[3] : w.get(a, b, c); };
  growTree(big ? 'bigmahogany' : TREE[kind] || 'oak', X, y, Z, new RNG((Math.random() * 1e9) | 0), (a: number, b: number, c: number, v: number, mode: number) => {
    const o = get(a, b, c); if (mode === 0 && o && !isSoft(o) && !(a === X && b === y && c === Z) && !(LEAVES.has(o >> 4) && LOGS.has(v >> 4)) && SHAPE[o >> 4] !== Shape.CROSS && !(o >> 4 === B.grass)) return;
    put.set(a + ',' + b + ',' + c, [a, b, c, v]);
  }, get);
  if (put.size < 4) return false;
  if (big) for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) w.set(X + a, y, Z + b, 0, 16); else w.set(x, y, z, 0, 16);
  for (const [a, b, c, v] of put.values()) { const o = w.get(a, b, c); if (o && BLOCKS[o >> 4].hard < 0) continue; w.set(a, b, c, v, 0); }
  return true;
}
const farmWet = (w: World, x: number, y: number, z: number) => { for (let b = 0; b <= 1; b++) for (let c = -4; c <= 4; c++) for (let a = -4; a <= 4; a++) if (WATERY[w.get(x + a, y + b, z + c) >> 4]) return true; return false; };
export function randomTick(w: World, x: number, y: number, z: number, s: number): void {
  const id = s >> 4, m = s & 15, b = BLOCKS[id];
  if (LEAVES.has(id)) return;
  switch (SHAPE[id]) {
    case Shape.CROP: {
      if (m >= 7 || w.bright(x, y + 1, z) < 9) return;
      const wet = (w.get(x, y - 1, z) & 15) > 0; let row = 0; for (let d = 2; d < 6; d++) if (w.get(x + DX[d], y, z + DZ[d]) >> 4 === id) row++;
      if (chance((wet ? 0.3 : 0.12) * (row > 2 ? 0.75 : 1))) w.set(x, y, z, s + 1, 0); return;
    }
    case Shape.RICE: if (m < 7 && w.bright(x, y + 1, z) >= 9 && chance(0.28)) w.set(x, y, z, s + 1, 0); return;
    case Shape.STEM: {
      if (w.bright(x, y + 1, z) < 9 || m >= 8 || !chance((w.get(x, y - 1, z) & 15) > 0 ? 0.3 : 0.12)) return;
      if (m < 7) { w.set(x, y, z, s + 1, 0); return; }
      const d = 2 + rint(4), X = x + DX[d], Z = z + DZ[d], un = w.get(X, y - 1, Z) >> 4;
      const fruit = id === B.melon_stem ? B.melon : B.pumpkin;
      for (let k = 2; k < 6; k++) if (w.get(x + DX[k], y, z + DZ[k]) >> 4 === fruit) return;
      if (w.get(X, y, Z) === 0 && SOIL.has(un)) w.set(X, y, Z, fruit << 4);
      return;
    }
    case Shape.BERRY: if (m < 3 && w.bright(x, y + 1, z) >= 9 && chance(0.2)) w.set(x, y, z, s + 1, 0); return;
    case Shape.SNOW: if ((w.lit(x, y, z) & 15) > 11) destroy(w, x, y, z, { fx: false, drop: false }); return;
  }
  switch (id) {
    case B.grass: case B.mycelium: {
      const up = w.get(x, y + 1, z);
      if (OPAQUE[up] || up >> 4 === B.water || up >> 4 === B.lava) { w.set(x, y, z, st('dirt'), 0); return; }
      if (w.bright(x, y + 1, z) >= 9) for (let k = 0; k < 4; k++) { const X = x + rrange(-1, 1), Y = y + rrange(-3, 1), Z = z + rrange(-1, 1); if (w.get(X, Y, Z) >> 4 === B.dirt) { const u = w.get(X, Y + 1, Z); if (!OPAQUE[u] && u >> 4 !== B.water && u >> 4 !== B.lava && w.bright(X, Y + 1, Z) >= 4) w.set(X, Y, Z, id << 4, 0); } }
      return;
    }
    case B.ice: if (m === 0 && (w.lit(x, y + 1, z) & 15) > 11) melt(w, x, y, z); return;
    case B.farmland: {
      if (farmWet(w, x, y, z) || (w.hasSky && w.game.rainAt(x, y + 1, z))) { if (m < 7) w.set(x, y, z, (id << 4) | 7, 0); }
      else if (m > 0) w.set(x, y, z, s - 1, 0);
      else { const u = SHAPE[w.get(x, y + 1, z) >> 4]; if (u !== Shape.CROP && u !== Shape.STEM) w.set(x, y, z, st('dirt')); }
      return;
    }
    case B.sugar_cane: case B.cactus: {
      if (w.get(x, y + 1, z) !== 0) return;
      let h = 1; while (w.get(x, y - h, z) >> 4 === id) h++;
      if (h >= 3) return;
      if (m >= 15) { w.set(x, y + 1, z, id << 4); w.set(x, y, z, id << 4, 0); if (id === B.cactus && !canStay(w, x, y + 1, z, id << 4)) destroy(w, x, y + 1, z); } else w.set(x, y, z, s + 1, 0);
      return;
    }
    case B.bamboo: growBamboo(w, x, y, z, 0.33); return;
    case B.kelp: if (w.get(x, y + 1, z) >> 4 === B.water && w.get(x, y + 2, z) >> 4 === B.water && chance(0.14)) { let h = 1; while (h < 26 && w.get(x, y - h, z) >> 4 === id) h++; if (h < 24) w.set(x, y + 1, z, id << 4); } return;
    case B.vine: {
      if (!chance(0.2)) return;
      const d = rint(6), n = w.get(x + DX[d], y + DY[d], z + DZ[d]);
      if (d === 0) { if (n === 0 && m) w.set(x, y - 1, z, (id << 4) | (m & rint(16) || m)); }
      else if (d > 1 && n === 0) { const X = x + DX[d], Z = z + DZ[d]; for (let k = 2; k < 6; k++) if (solidFace(w.get(X + DX[k], y, Z + DZ[k]), k ^ 1) && m & (1 << (k - 2))) { let c = 0; for (let a = -3; a <= 3; a++) for (let e = -3; e <= 3; e++) if (w.get(x + a, y, z + e) >> 4 === id) c++; if (c < 6) w.set(X, y, Z, (id << 4) | (1 << (k - 2))); return; } }
      return;
    }
    case B.red_mushroom: case B.brown_mushroom: {
      if (!chance(0.04)) return;
      let n = 5; for (let a = -4; a <= 4; a++) for (let c = -4; c <= 4; c++) for (let e = -1; e <= 1; e++) if (w.get(x + a, y + e, z + c) >> 4 === id && --n <= 0) return;
      const X = x + rrange(-2, 2), Y = y + rrange(-1, 1), Z = z + rrange(-2, 2); if (w.get(X, Y, Z) === 0 && canStay(w, X, Y, Z, s)) w.set(X, Y, Z, s); return;
    }
    case B.firefly_vine: if (w.get(x, y - 1, z) === 0 && chance(0.1)) { let h = 1; while (w.get(x, y + h, z) >> 4 === id) h++; if (h < 12) w.set(x, y - 1, z, (id << 4) | (chance(0.2) ? 1 : 0)); } return;
    case B.lava: if (w.game.level.rules.fireTick !== false && chance(0.3)) { const n = rint(3); let X = x, Y = y, Z = z; for (let k = 0; k <= n; k++) { X += rrange(-1, 1); Y++; Z += rrange(-1, 1); const v = w.get(X, Y, Z); if (v === 0) { for (let d = 0; d < 6; d++) if (burnOf(w, X + DX[d], Y + DY[d], Z + DZ[d])[0] > 0) { w.set(X, Y, Z, st('fire')); return; } } else if (SOLID[v >> 4]) return; } } return;
  }
  if (b.family === 'sapling') { if (w.bright(x, y + 1, z) >= 9 && chance(0.14)) { if (!(m & 8)) w.set(x, y, z, s | 8, 0); else growSapling(w, x, y, z, s); } return; }
  C.randomTick(w, x, y, z, s);
}
function growBamboo(w: World, x: number, y: number, z: number, p: number): boolean {
  if (w.get(x, y + 1, z) !== 0 || !chance(p) || y > 250) return false;
  let h = 1; while (w.get(x, y - h, z) >> 4 === B.bamboo) h++;
  if (h >= 12 + ((x * 7 + z * 13) & 7)) return false;
  const L = (m: number) => (B.bamboo << 4) | m, th = h >= 4 ? 1 : 0;
  w.set(x, y + 1, z, L(th | 4)); w.set(x, y, z, L(th | (h > 1 ? 4 : 2)), 0);
  if (h > 1) w.set(x, y - 1, z, L(th | 2), 0); if (h > 2) w.set(x, y - 2, z, L(th), 0);
  return true;
}
/** 骨粉をまく */
export function bonemeal(w: World, x: number, y: number, z: number): boolean {
  const s = w.get(x, y, z), id = s >> 4, m = s & 15, b = BLOCKS[id];
  switch (SHAPE[id]) {
    case Shape.CROP: case Shape.RICE: if (m >= 7) return false; w.set(x, y, z, (id << 4) | Math.min(7, m + rrange(2, 5)), 0); return true;
    case Shape.STEM: if (m >= 7) return false; w.set(x, y, z, (id << 4) | Math.min(7, m + rrange(2, 5)), 0); return true;
    case Shape.BERRY: if (m >= 3) return false; w.set(x, y, z, s + 1, 0); return true;
  }
  if (b.family === 'sapling') { if (chance(0.45)) { if (!(m & 8) && chance(0.4)) w.set(x, y, z, s | 8, 0); else growSapling(w, x, y, z, s); } return true; }
  if (id === B.bamboo) { let t = y; while (w.get(x, t + 1, z) >> 4 === id) t++; return growBamboo(w, x, t, z, 1); }
  if (id === B.sugar_cane) { let t = y; while (w.get(x, t + 1, z) >> 4 === id) t++; let h = 1; while (w.get(x, t - h, z) >> 4 === id) h++; if (h < 3 && w.get(x, t + 1, z) === 0) { w.set(x, t + 1, z, id << 4); return true; } return false; }
  if (id === B.kelp) { let t = y; while (w.get(x, t + 1, z) >> 4 === id) t++; if (w.get(x, t + 1, z) >> 4 === B.water && w.get(x, t + 2, z) >> 4 === B.water) { w.set(x, t + 1, z, id << 4); return true; } return false; }
  if (id === B.red_mushroom || id === B.brown_mushroom) {
    if (!chance(0.4)) return true;
    const put: [number, number, number, number][] = []; for (let k = 1; k < 7; k++) { const v = w.get(x, y + k, z); if (v && !isSoft(v) && !LEAVES.has(v >> 4)) return true; }
    growTree('bigshroom', x, y, z, new RNG((Math.random() * 1e9) | 0), (a: number, c: number, e: number, v: number) => put.push([a, c, e, v]), w.get);
    w.set(x, y, z, 0, 16); for (const [a, c, e, v] of put) { const o = w.get(a, c, e); if (!o || isSoft(o) || LEAVES.has(o >> 4)) w.set(a, c, e, v, 0); }
    return true;
  }
  if (id === B.firefly_vine) { if (!(m & 1)) { w.set(x, y, z, s | 1, 0); return true; } return false; }
  if (SHAPE[id] === Shape.TALL && b.family === 'tallflower') { w.game.drop(w, x + 0.5, y + 0.5, z + 0.5, mk(b.name)); return true; }
  if (id === B.tall_grass || id === B.fern) { if (w.get(x, y + 1, z) === 0) { w.set(x, y, z, 0, 0); w.set(x, y, z, st('double_grass'), 0); w.set(x, y + 1, z, st('double_grass', 8), 0); return true; } return false; }
  if (id === B.grass || id === B.moss || id === B.ember_nylium || id === B.azure_nylium) {
    if (w.get(x, y + 1, z) !== 0) return false;
    const F = ['dandelion', 'poppy', 'cornflower', 'cosmos', 'tulip', 'kikyo', 'lily_bell'];
    for (let k = 0; k < 60; k++) {
      let X = x, Y = y + 1, Z = z, ok = true;
      for (let i = 0; i < k / 8; i++) { X += rrange(-1, 1); Y += (rint(3) - 1) * (rint(3) >> 1); Z += rrange(-1, 1); if (w.get(X, Y - 1, Z) >> 4 !== id || OPAQUE[w.get(X, Y, Z)]) { ok = false; break; } }
      if (!ok || w.get(X, Y, Z) !== 0) continue;
      w.set(X, Y, Z, id === B.ember_nylium ? st(chance(0.8) ? 'red_mushroom' : 'emberwood_sapling') : id === B.azure_nylium ? st(chance(0.8) ? 'brown_mushroom' : 'azurewood_sapling') : st(chance(0.13) ? F[rint(F.length)] : chance(0.1) ? 'fern' : 'tall_grass'), 0);
    }
    return true;
  }
  if (WATERY[id] === 1 && solidTop(w.get(x, y - 1, z)) && id === B.water) {
    let done = false; for (let k = 0; k < 40; k++) { const X = x + rrange(-3, 3), Z = z + rrange(-3, 3), Y = y + rrange(-1, 1); if (w.get(X, Y, Z) === st('water') && solidTop(w.get(X, Y - 1, Z))) { w.set(X, Y, Z, st('seagrass')); done = true; } } return done;
  }
  return false;
}
// ======================== 天気 ========================
export function weatherTick(w: World, c: Chunk): void {
  const x = c.cx * 16 + rint(16), z = c.cz * 16 + rint(16), y = w.topY(x, z); if (y < 1 || y > 254) return;
  const bi = BIOMES[w.biome(x, z)]; if (!bi) return;
  const cold = bi.rain === 2 || y > 175, rain = w.game.level.rain > 0;
  if (cold) {
    const un = w.get(x, y - 1, z);
    if (un === st('water') && (w.lit(x, y, z) & 15) < 10) { let e = false; for (let d = 2; d < 6; d++) if (w.get(x + DX[d], y - 1, z + DZ[d]) >> 4 !== B.water) e = true; if (e) w.set(x, y - 1, z, st('ice')); return; }
    if (rain && (w.lit(x, y, z) & 15) < 10) { const s = w.get(x, y, z); if (s === 0) { if (canStay(w, x, y, z, st('snow')) && un >> 4 !== B.ice && un >> 4 !== B.packed_ice) w.set(x, y, z, st('snow'), 0); } else if (s >> 4 === B.snow && (s & 15) < 2 && chance(0.15)) w.set(x, y, z, s + 1, 0); }
  } else if (rain && bi.rain === 1) {
    const un = w.get(x, y - 1, z); if (un >> 4 === B.cauldron && (un & 15) < 3 && chance(0.3)) w.set(x, y - 1, z, un + 1, 0);
  }
}
// ======================== 落とし物 ========================
export const canHarvest = (id: number, tool: Stack) => { const b = BLOCKS[id]; if (!b.need) return true; const t = tool && ITEM[tool.i]; return !!t && t.tool === b.tool && t.lvl >= b.lvl; };
export function drops(w: World, x: number, y: number, z: number, s: number, tool?: Stack): Stack[] {
  const id = s >> 4, m = s & 15, b = BLOCKS[id], t = tool && ITEM[tool.i], silk = elv(tool, 'silk_touch') > 0, f = elv(tool, 'fortune'), sh = !!t && t.tool === Tool.SHEARS;
  if (!canHarvest(id, tool)) return [];
  const self = (n = 1) => (ITEM[b.name] ? [mk(b.name, n)] : []);
  if (SHAPE[id] === Shape.CANDLE) return self((m & 3) + 1);
  if (silk && ITEM[b.name] && b.family !== 'slab' && b.name !== 'spawner' && b.name !== 'cake' && b.be !== 'furoshiki' && !b.name.endsWith('_door') && b.drop !== b.name) return self(SHAPE[id] === Shape.SNOW ? m + 1 : 1);
  const d = b.drop;
  if (d === null) return [];
  if (Array.isArray(d)) { const n = rrange(d[1], d[2]); return n > 0 ? [mk(d[0], Math.min(d[0] === 'melon_slice' ? 9 : 99, n + (d[0] === 'melon_slice' || d[0] === 'amethyst_shard' ? rint(f + 1) : 0)))] : []; }
  if (!d.startsWith('fn:')) return ITEM[d] ? [mk(d)] : [];
  const a = d.slice(3).split(':');
  switch (a[0]) {
    case 'gravel': return [mk(chance([0.1, 0.14, 0.25, 1][Math.min(3, f)]) ? 'flint' : 'gravel')];
    case 'snow': return t && t.tool === Tool.SHOVEL ? [mk('snowball', m + 1)] : [];
    case 'silk': return [];
    case 'ore': { let n = rrange(+a[2], +a[3]); if (f) n = a[1] === 'thunder_dust' || a[1] === 'shine_dust' ? n + rint(f + 1) : n * Math.max(1, rint(f + 2)); return [mk(a[1], n)]; }
    case 'grass': return sh ? [mk(b.name === 'double_grass' ? 'tall_grass' : b.name, b.name === 'double_grass' ? 2 : 1)] : chance(0.125) ? [mk('wheat_seeds')] : chance(0.03) ? [mk('daikon_seeds')] : chance(0.03) ? [mk('soybean')] : chance(0.035) ? [mk('rice_item')] : [];
    case 'shears': return sh ? self() : [];
    case 'shroom': { const n = Math.max(0, rrange(-6, 2)); return n ? [mk(a[1], n)] : []; }
    case 'leaves': { if (sh) return self(); const o: Stack[] = []; if (chance((a[1] === 'mahogany' ? 0.025 : 0.05) * (1 + f * 0.25))) o.push(mk(a[1] + '_sapling')); if (chance(0.02 * (1 + f * 0.1))) o.push(mk('stick', rrange(1, 2))); if ((a[1] === 'oak' || a[1] === 'ebony') && chance(0.008 * (1 + f * 0.25))) o.push(mk('apple')); return o; }
    case 'slab': return [mk(b.name, m === 2 ? 2 : 1)];
    case 'warpchest': return [mk('obsidian', 8)];
    case 'furoshiki': { const e = w.be(x, y, z); const st = mk('furoshiki', 1); if (e && e.items && e.items.some((q: Stack) => q)) st.x = { items: e.items }; if (e?.nm) st.nm = e.nm; if (e) e._taken = true; return [st]; }
    case 'fireflyvine': return [mk('firefly_vine')];
    case 'berry': return [mk('berries', m === 3 ? rrange(2, 3) : m === 2 ? rrange(1, 2) : 1)];
    case 'crop': {
      const full = m >= 7, many = (p: number, n: number) => { let k = 0; for (let i = 0; i < n + f; i++) if (chance(p)) k++; return k; };
      const o: Stack[] = [], add = (i: string, n: number) => { if (n > 0) o.push(mk(i, n)); };
      switch (b.name) {
        case 'wheat': if (full) { add('wheat_item', 1); add('wheat_seeds', many(0.57, 3)); add('straw', rint(2)); } else add('wheat_seeds', 1); break;
        case 'rice': if (full) { add('rice_item', 2 + many(0.57, 2)); add('straw', 1 + rint(2)); } else add('rice_item', 1); break;
        case 'carrots': add('carrot', full ? 2 + many(0.57, 3) : 1); break;
        case 'potatoes': add('potato', full ? 2 + many(0.57, 3) : 1); if (full && chance(0.02)) add('bad_potato', 1); break;
        case 'daikon': if (full) { add('daikon_root', 1); add('daikon_seeds', many(0.57, 3)); } else add('daikon_seeds', 1); break;
        case 'soybean': add('soybean', full ? 2 + many(0.57, 3) : 1); break;
        case 'melon_stem': add('melon_seeds', m > 5 ? 1 + rint(2) : rint(2)); break;
        case 'pumpkin_stem': add('pumpkin_seeds', m > 5 ? 1 + rint(2) : rint(2)); break;
      }
      return o;
    }
  }
  return [];
}
export interface DestroyOpt { drop?: boolean; tool?: Stack; by?: Entity; fx?: boolean }
/** ブロックをこわす。落とし物・音・粒もまとめて */
export function destroy(w: World, x: number, y: number, z: number, o: DestroyOpt = {}): boolean {
  const s = w.get(x, y, z); if (!s) return false;
  const id = s >> 4, b = BLOCKS[id];
  if (id === B.water || id === B.lava) { w.set(x, y, z, 0); return true; }
  const list = o.drop === false ? [] : drops(w, x, y, z, s, o.tool);
  if (o.fx !== false) w.game.breakFx(w, x, y, z, s);
  if (SHAPE[id] === Shape.POT && (s & 15) && o.drop !== false) list.push(...C.potDrop(s));
  let leave = b.water ? st('water') : 0;
  if (id === B.ice && o.drop !== false && w.dim !== 1 && !elv(o.tool, 'silk_touch')) { const u = w.get(x, y - 1, z); if (SOLID[u >> 4] || u >> 4 === B.water) leave = st('water'); }
  if (o.drop === false) { const e = w.be(x, y, z); if (e && b.be === 'furoshiki') e._taken = true; }
  w.set(x, y, z, leave);
  if (SHAPE[id] === Shape.TALL && b.water) void 0;
  for (const q of list) w.game.drop(w, x + 0.5, y + 0.4, z + 0.5, q);
  return true;
}
/** そのマスに物を置けるか(草や水は置きかえる) */
export const canReplace = (s: number, by = -1) => { const id = s >> 4; if (!s) return true; if (id === B.snow) return (s & 15) === 0 || by === B.snow; return REPLACE[id] === 1 || id === B.water || id === B.lava || id === B.fire || id === B.azure_fire || id === B.seagrass; };

// ======================== 爆発 ========================
const RAYS: number[][] = [];
for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) for (let k = 0; k < 12; k++) if (i % 11 === 0 || j % 11 === 0 || k % 11 === 0) { const a = i / 5.5 - 1, b = j / 5.5 - 1, c = k / 5.5 - 1, l = Math.hypot(a, b, c); RAYS.push([a / l, b / l, c / l]); }
export function explode(w: World, x: number, y: number, z: number, p: number, o: { fire?: boolean; src?: Entity; blocks?: boolean; by?: Entity } = {}): void {
  const g = w.game, hit = new Set<number>(), list: [number, number, number][] = [];
  if (o.blocks !== false && !w.inFluid([x - 0.2, y - 0.1, z - 0.2, x + 0.2, y + 0.3, z + 0.2], B.water)) for (const [a, b, c] of RAYS) {
    let f = p * (0.7 + Math.random() * 0.6), X = x, Y = y, Z = z;
    while (f > 0) {
      const i = Math.floor(X), j = Math.floor(Y), k = Math.floor(Z); if (j < 0 || j > 255) break;
      const s = w.get(i, j, k);
      if (s) { const d = BLOCKS[s >> 4]; f -= ((d.hard < 0 ? 1e6 : s >> 4 === B.water || s >> 4 === B.lava ? 100 : d.blast) + 0.3) * 0.3; if (f > 0) { const key = (i + 32768) * 65536 * 256 + (k + 32768) * 256 + j; if (!hit.has(key)) { hit.add(key); list.push([i, j, k]); } } }
      X += a * 0.3; Y += b * 0.3; Z += c * 0.3; f -= 0.225;
    }
  }
  g.sound('explode', x, y, z, 4, 0.9 + Math.random() * 0.2); g.fx('explode', x, y, z, p);
  const r = p * 2;
  for (const e of w.near(x, y, z, r + 1)) {
    if (e === o.src || !e.hurt) continue;
    const d = Math.hypot(e.x - x, e.y + e.h * 0.4 - y, e.z - z) / r; if (d > 1) continue;
    let seen = 0, n = 0; for (const h of [0.1, 0.5, 0.9]) for (const q of [-0.4, 0.4]) { n++; if (w.clear(x, y + 0.05, z, e.x + e.width * q, e.y + e.h * h, e.z + e.width * q)) seen++; }
    const ex = (1 - d) * (seen / n); if (ex <= 0) continue;
    e.hurt(Math.floor(((ex * ex + ex) / 2) * 7 * r + 1), 'explode', o.by || o.src);
    const l = Math.hypot(e.x - x, e.y + e.h * 0.8 - y, e.z - z) || 1; e.push((e.x - x) / l * ex, (e.y + e.h * 0.8 - y) / l * ex, (e.z - z) / l * ex);
  }
  const tool = mk('meteor_pickaxe');
  for (const [i, j, k] of list) {
    const s = w.get(i, j, k); if (!s) continue;
    if (s >> 4 === B.powder_keg) { w.set(i, j, k, 0, 0); g.primed(w, i + 0.5, j, k + 0.5, rrange(10, 30), o.by); continue; }
    const dr = chance(1 / p) || BLOCKS[s >> 4].be ? drops(w, i, j, k, s, tool) : [];
    w.set(i, j, k, 0, 0); for (const q of dr) g.drop(w, i + 0.5, j + 0.5, k + 0.5, q);
  }
  for (const [i, j, k] of list) w.notify(i, j, k);
  if (o.fire) for (const [i, j, k] of list) if (rint(3) === 0 && w.get(i, j, k) === 0 && FULLCUBE[w.get(i, j - 1, k)]) w.set(i, j, k, st('fire'));
}
void EMIT; void clamp;
