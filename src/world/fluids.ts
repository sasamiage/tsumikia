// 水と溶岩の流れ
import { B, BLOCKS, REPLACE, SHAPE, SOLID, Shape, WATERY, st } from './blocks';
import { DX, DY, DZ } from '../core/util';
import type { World } from './world';
import * as R from './rules';

const isF = (s: number, id: number) => s >> 4 === id || (id === B.water && WATERY[s >> 4] === 1);
/** 流れの段階。-1:なし 0:源 1-7 8+:落下 */
export function level(w: World, x: number, y: number, z: number, id: number): number { const s = w.get(x, y, z); return s >> 4 === id ? s & 15 : id === B.water && WATERY[s >> 4] ? 0 : -1; }
export const delay = (w: World, id: number) => (id === B.water ? 5 : w.dim === 1 ? 10 : 30);

const STOP = new Set<number>([Shape.DOOR, Shape.SIGN, Shape.WALL_SIGN, Shape.LADDER, Shape.PORTAL, Shape.STAR_GATE, Shape.MOVING, Shape.NOBORI, Shape.CARPET, Shape.PLATE]);
/** 流れこめるマスか */
function open(w: World, s: number, id: number): boolean {
  if (!s) return true;
  const b = s >> 4;
  if (b === B.water || b === B.lava || WATERY[b]) return id === B.lava && b !== B.lava;
  if (SOLID[b] || STOP.has(SHAPE[b])) return false;
  return b !== B.sugar_cane && b !== B.gate;
}
const fizz = (w: World, x: number, y: number, z: number) => { w.game.sound('fizz', x + 0.5, y + 0.5, z + 0.5, 0.5, 2.2); w.game.fx('smoke', x + 0.5, y + 1, z + 0.5, 6); };

function flowTo(w: World, x: number, y: number, z: number, id: number, m: number): void {
  const s = w.get(x, y, z), b = s >> 4;
  if (id === B.lava && (b === B.water || WATERY[b])) { w.set(x, y, z, st('stone')); fizz(w, x, y, z); return; }
  if (b === id) return;
  if (s && !REPLACE[b]) R.destroy(w, x, y, z, { drop: id === B.water, fx: false });
  w.set(x, y, z, (id << 4) | m);
  w.schedule(x, y, z, delay(w, id));
}
/** いちばん近い落ち口のある向きを探す */
function best(w: World, x: number, y: number, z: number, id: number, max: number): number[] {
  const cost = [99, 99, 99, 99];
  const drop = (a: number, c: number) => { const b = w.get(a, y - 1, c); return b >> 4 === id || (open(w, b, id) && y > 0); };
  const go = (a: number, c: number, n: number, from: number): number => {
    let r = 99;
    for (let k = 0; k < 4; k++) {
      if (k === (from ^ 1)) continue;
      const p = a + DX[k + 2], q = c + DZ[k + 2], s = w.get(p, y, q);
      if (!open(w, s, id) || (s >> 4 === id && (s & 15) === 0)) { if (s >> 4 !== id || (s & 15) === 0) continue; }
      if (drop(p, q)) return n;
      if (n < max) r = Math.min(r, go(p, q, n + 1, k));
    }
    return r;
  };
  let lo = 99;
  for (let k = 0; k < 4; k++) {
    const p = x + DX[k + 2], q = z + DZ[k + 2], s = w.get(p, y, q);
    if (!(open(w, s, id) || (s >> 4 === id && (s & 15) > 0))) continue;
    cost[k] = drop(p, q) ? 0 : go(p, q, 1, k);
    lo = Math.min(lo, cost[k]);
  }
  const o: number[] = [];
  for (let k = 0; k < 4; k++) if (cost[k] === lo && w.loaded(x + DX[k + 2], z + DZ[k + 2])) { const s = w.get(x + DX[k + 2], y, z + DZ[k + 2]); if (open(w, s, id)) o.push(k + 2); }
  return o;
}
/** 溶岩が水にふれて固まる */
export function mixLava(w: World, x: number, y: number, z: number, s: number): boolean {
  if (s >> 4 !== B.lava) return false;
  const under = w.get(x, y - 1, z) >> 4;
  for (let d = 1; d < 6; d++) {
    const n = w.get(x + DX[d], y + DY[d], z + DZ[d]);
    if (n >> 4 === B.water || WATERY[n >> 4]) { const m = s & 15; w.set(x, y, z, st(m === 0 ? 'obsidian' : 'cobble')); fizz(w, x, y, z); return true; }
    if (n >> 4 === B.blue_ice && under === B.ash_sand) { w.set(x, y, z, st('basalt')); fizz(w, x, y, z); return true; }
  }
  return false;
}
export function fluidTick(w: World, x: number, y: number, z: number, s: number): void {
  let id = s >> 4, m = s & 15;
  if (id !== B.water && id !== B.lava) { if (!WATERY[id]) return; id = B.water; m = 0; }
  if (mixLava(w, x, y, z, s)) return;
  const step = id === B.lava ? (w.dim === 1 ? 1 : 2) : 1, below = w.get(x, y - 1, z);
  if (m !== 0) {
    let lo = 99, src = 0;
    for (let d = 2; d < 6; d++) { let l = level(w, x + DX[d], y, z + DZ[d], id); if (l < 0) continue; if (l === 0) src++; if (l >= 8) l = 0; if (l < lo) lo = l; }
    let n = lo + step; if (lo === 99 || n > 7) n = -1;
    if (level(w, x, y + 1, z, id) >= 0) n = 8;
    if (src >= 2 && id === B.water && ((SOLID[below >> 4] && !WATERY[below >> 4]) || level(w, x, y - 1, z, id) === 0)) n = 0;
    if (n !== m) {
      if (n < 0) { w.set(x, y, z, 0); return; }
      m = n; w.set(x, y, z, (id << 4) | m); w.schedule(x, y, z, delay(w, id));
    }
  }
  if (y <= 0) return;
  if (open(w, below, id) && w.loaded(x, z)) { flowTo(w, x, y - 1, z, id, 8); if (m !== 0) return; }
  else if (m !== 0 && isF(below, id)) return;
  const n = m >= 8 ? 1 : m + step;
  if (n > 7) return;
  for (const d of best(w, x, y, z, id, id === B.lava && w.dim !== 1 ? 2 : 4)) flowTo(w, x + DX[d], y, z + DZ[d], id, n);
}
/** 流れの向き(押される力) */
export function current(w: World, x: number, y: number, z: number, id: number): [number, number] {
  const m0 = level(w, x, y, z, id); if (m0 < 0) return [0, 0];
  const a = m0 >= 8 ? 0 : m0; let vx = 0, vz = 0;
  for (let d = 2; d < 6; d++) {
    const nx = x + DX[d], nz = z + DZ[d]; let l = level(w, nx, y, nz, id), k = 0;
    if (l < 0) { if (!SOLID[w.get(nx, y, nz) >> 4]) { l = level(w, nx, y - 1, nz, id); if (l >= 0) k = (l >= 8 ? 0 : l) - (a - 8); } } else k = (l >= 8 ? 0 : l) - a;
    vx += DX[d] * k; vz += DZ[d] * k;
  }
  const l = Math.hypot(vx, vz); return l > 0.01 ? [vx / l, vz / l] : [0, 0];
}
void BLOCKS;
