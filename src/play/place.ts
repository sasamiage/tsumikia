// ブロックを置く向きと形を決める
import { B, BLOCKS, POT_PLANTS, SHAPE, SOLID, Shape, WATERY, byName, st } from '../world/blocks';
import { AABB, DX, DY, DZ, chance, mod } from '../core/util';
import { Mode, getBoxes, solidFace, solidTop } from '../world/shapes';
import { canReplace, canStay, destroy, mate } from '../world/rules';
import * as C from '../world/circuit';
import type { Hit, World } from '../world/world';
import type { Player } from '../entity/player';
import { ITEM, Stack, copy } from '../item/items';

/** 見ている向き(0北1南2西3東) */
export const face4 = (yaw: number) => { const x = -Math.sin(yaw), z = -Math.cos(yaw); return Math.abs(x) > Math.abs(z) ? (x < 0 ? 2 : 3) : z < 0 ? 0 : 1; };
export const face6 = (p: { yaw: number; pitch: number }) => (p.pitch < -0.8 ? 0 : p.pitch > 0.8 ? 1 : face4(p.yaw) + 2);
/** 看板の向き(0=南 4=西 8=北 12=東)。置いた人の方を向く */
export const rot16 = (yaw: number) => mod(Math.round((-yaw / (Math.PI * 2)) * 16), 16);
const LEFT = [2, 3, 1, 0], RIGHT = [3, 2, 0, 1];

/** 置いたあとの状態。置けなければ-1。cellは置くマス */
export function stateFor(w: World, p: Player, id: number, h: Hit, x: number, y: number, z: number): number {
  const b = BLOCKS[id], f = face4(p.yaw), F = h.face, S = (m: number) => (id << 4) | m, hy = h.hy - Math.floor(h.hy + 1e-6), old = w.get(x, y, z);
  const inWater = old >> 4 === B.water && (old & 15) === 0;
  switch (b.shape) {
    case Shape.SLAB: return S(F === 0 || (F > 1 && h.hy - y > 0.5) ? 1 : 0);
    case Shape.STAIRS: return S(f | (F === 0 || (F > 1 && h.hy - y > 0.5) ? 4 : 0));
    case Shape.GATE: return S(f);
    case Shape.TORCH: { const list = F === 1 ? [0] : F === 0 ? [] : [F - 1]; for (const m of [...list, 0, 1, 2, 3, 4]) if (canStay(w, x, y, z, S(m))) return S(m); return -1; }
    case Shape.LADDER: { for (const m of [F > 1 ? F - 2 : f ^ 1, 0, 1, 2, 3]) if (canStay(w, x, y, z, S(m))) return S(m); return -1; }
    case Shape.LANTERN: { for (const m of F === 0 ? [1, 0] : [0, 1]) if (canStay(w, x, y, z, S(m))) return S(m); return -1; }
    case Shape.TRAPDOOR: return S((F > 1 ? (F ^ 1) - 2 : f) | (F === 0 || (F > 1 && h.hy - y > 0.5) ? 4 : 0));
    case Shape.LEVER: case Shape.BUTTON: case Shape.CLUSTER: { for (const d of [F ^ 1, 0, 1, 2, 3, 4, 5]) if (canStay(w, x, y, z, S(d))) return S(d); return -1; }
    case Shape.ROD: return S(F ^ 1);
    case Shape.CHAIN: return S(F >> 1 === 0 ? 0 : F >> 1 === 2 ? 1 : 2);
    case Shape.HOPPER: return S(F === 0 ? 0 : F === 1 ? 0 : F ^ 1);
    case Shape.REPEATER: case Shape.COMPARATOR: return S(f);
    case Shape.RAIL: { const q = C.railShape(w, x, y, z, id, f < 2 ? 0 : 1, true); return S(q); }
    case Shape.VINE: { const m = old >> 4 === id ? old & 15 : 0; const bit = F > 1 ? 1 << ((F ^ 1) - 2) : 0; for (const q of [bit, 1, 2, 4, 8]) if (q && !(m & q) && canStay(w, x, y, z, S(q))) return S(m | q); return -1; }
    case Shape.SIGN: case Shape.NOBORI: { if (F > 1 && b.shape === Shape.SIGN) { const n = byName[b.wood + '_wall_sign']; if (n && solidFace(w.get(x + DX[F ^ 1], y, z + DZ[F ^ 1]), F)) return (n.id << 4) | (F - 2); } return S(rot16(p.yaw)); }
    case Shape.CAMPFIRE: return S((f ^ 1) | (inWater ? 0 : 4));
    case Shape.DRIPSTONE: { const up = F === 0 ? 0 : F === 1 ? 1 : solidTop(w.get(x, y - 1, z)) ? 1 : 0; for (const m of [up, up ^ 1]) if (canStay(w, x, y, z, S(m))) return S(m); return -1; }
    case Shape.CANDLE: return S(0);
    case Shape.SNOW: return old >> 4 === id ? S(Math.min(7, (old & 15) + 1)) : S(0);
    case Shape.BED: case Shape.ANVIL: case Shape.LECTERN: case Shape.STONECUTTER: case Shape.GRINDSTONE: case Shape.BELL: return S(b.shape === Shape.BED ? f : b.shape === Shape.ANVIL ? RIGHT[f] : f ^ 1);
    case Shape.HEAD: case Shape.STAR_PEDESTAL: return S(f ^ 1);
    case Shape.DOOR: return S(f);
    case Shape.CHEST: {
      const m = f ^ 1; if (p.sneak) return S(m);
      for (const side of [1, 2]) { const right = [5, 4, 2, 3][m], d = side === 1 ? right ^ 1 : right, n = w.get(x + DX[d], y, z + DZ[d]); if (n >> 4 === id && (n & 3) === m && !((n >> 2) & 3)) return S(m | (side << 2)); }
      return S(m);
    }
    case Shape.PISTON: return S(face6(p) ^ 1);
  }
  if (b.rot === 'axis') return S(F >> 1 === 0 ? 0 : F >> 1 === 2 ? 1 : 2);
  if (b.rot === 'axis2') return S(f < 2 ? 0 : 1);
  if (b.rot === 'face4') return S(f ^ 1);
  if (b.rot === 'face6') return S(b.name === 'observer' ? face6(p) : face6(p) ^ 1);
  if (b.family === 'leaves') return S(1);
  if (b.shape === Shape.PORTAL || b.shape === Shape.STAR_GATE) return S(f < 2 ? 0 : 1);
  void hy; return S(0);
}
/** 体が重ならないか */
function blocked(w: World, x: number, y: number, z: number, s: number): boolean {
  if (!SOLID[s >> 4]) return false;
  for (const q of getBoxes((a, b, c) => (a || b || c ? w.get(x + a, y + b, z + c) : s), s, Mode.COL)) { const b: AABB = [x + q[0] / 16 + 0.001, y + q[1] / 16 + 0.001, z + q[2] / 16 + 0.001, x + q[3] / 16 - 0.001, y + q[4] / 16 - 0.001, z + q[5] / 16 - 0.001]; if (w.inBox(b, (e: any) => (e.living && !e.ghost && !e.spectator) || e.type === 'boat' || e.cart || e.type === 'star_crystal').length) return true; }
  return false;
}
/** 置く。置けたらtrue */
export function placeBlock(p: Player, h: Hit, s: Stack, hand: number, idOver = -1): boolean {
  const w = p.w, g = w.game, id = idOver >= 0 ? idOver : ITEM[s.i].block; if (id < 0) return false;
  const b = BLOCKS[id]; let x = h.x, y = h.y, z = h.z; const cur = w.get(x, y, z);
  if (!p.canEdit(x, y, z)) return false;
  // ハーフを重ねて1ブロックに・ロウソクを足す
  if (b.shape === Shape.SLAB && cur >> 4 === id && (cur & 15) < 2 && ((cur & 1) === 0 ? h.face === 1 : h.face === 0)) return put(p, x, y, z, (id << 4) | 2, s, hand, cur);
  if (b.shape === Shape.CANDLE && cur >> 4 === id && (cur & 3) < 3) return put(p, x, y, z, cur + 1, s, hand, cur);
  if (!(canReplace(cur, id) || (cur >> 4 === id && (b.shape === Shape.VINE || (b.shape === Shape.SNOW && (cur & 15) < 7)))) || (b.shape === Shape.VINE && cur >> 4 === id && h.face < 2)) { x += DX[h.face]; y += DY[h.face]; z += DZ[h.face]; }
  if (y < 0 || y > 255) { if (y > 255) g.toast('これより高くは置けません'); return false; }
  const old = w.get(x, y, z);
  if (b.shape === Shape.SLAB && old >> 4 === id && (old & 15) < 2) return put(p, x, y, z, (id << 4) | 2, s, hand, old);
  if (b.shape === Shape.CANDLE && old >> 4 === id && (old & 3) < 3) return put(p, x, y, z, old + 1, s, hand, old);
  if (!canReplace(old, id) && !(old >> 4 === id && (b.shape === Shape.VINE || b.shape === Shape.SNOW))) return false;
  const water = old >> 4 === B.water && (old & 15) === 0;
  if (b.water && b.name !== 'rice' && !water) return false; if (b.name === 'kelp' && !water) return false;
  if (w.dim === 1 && b.name === 'ice') return false;
  let v = stateFor(w, p, id, h, x, y, z); if (v < 0) return false;
  if (!canStay(w, x, y, z, v)) return false;
  if (blocked(w, x, y, z, v)) return false;
  // 二つで一組
  if (b.shape === Shape.TALL) { if (y > 254 || !canReplace(w.get(x, y + 1, z))) return false; w.set(x, y, z, v, 0); w.set(x, y + 1, z, v | 8, 0); w.notify(x, y, z); done(p, x, y, z, v, s, hand); return true; }
  if (b.shape === Shape.DOOR) {
    if (y > 254 || !canReplace(w.get(x, y + 1, z))) return false; const f = v & 3, L = LEFT[f] + 2, R = RIGHT[f] + 2;
    const at = (d: number, u: number) => w.get(x + DX[d], y + u, z + DZ[d]), isD = (d: number) => at(d, 0) >> 4 === id, sol = (d: number) => (SOLID[at(d, 0) >> 4] && BLOCKS[at(d, 0) >> 4].opaque ? 1 : 0) + (SOLID[at(d, 1) >> 4] && BLOCKS[at(d, 1) >> 4].opaque ? 1 : 0);
    let right = false; if (isD(L) && !isD(R)) right = true; else if (isD(R) && !isD(L)) right = false; else if (sol(R) > sol(L)) right = true; else if (sol(L) === sol(R)) { const q = f < 2 ? h.hx - Math.floor(h.hx) : h.hz - Math.floor(h.hz); right = f === 0 ? q > 0.5 : f === 1 ? q < 0.5 : f === 2 ? q < 0.5 : q > 0.5; }
    w.set(x, y, z, v, 0); w.set(x, y + 1, z, (id << 4) | 8 | (right ? 1 : 0), 0); w.notify(x, y, z); w.notify(x, y + 1, z); w.touch(x, y, z); done(p, x, y, z, v, s, hand); return true;
  }
  if (b.shape === Shape.BED) { const d = (v & 3) + 2, X = x + DX[d], Z = z + DZ[d]; if (!canReplace(w.get(X, y, Z)) || blocked(w, X, y, Z, v)) return false; w.set(x, y, z, v, 0); w.set(X, y, Z, v | 8, 0); w.notify(x, y, z); w.notify(X, y, Z); done(p, x, y, z, v, s, hand); return true; }
  return put(p, x, y, z, v, s, hand, old);
}
function put(p: Player, x: number, y: number, z: number, v: number, s: Stack, hand: number, old: number): boolean {
  const w = p.w, b = BLOCKS[v >> 4]; if (blocked(w, x, y, z, v)) return false;
  if (old && !canReplace(old) && old >> 4 !== v >> 4) destroy(w, x, y, z);
  w.set(x, y, z, v);
  if (b.shape === Shape.CHEST && (v >> 2) & 3) { const side = (v >> 2) & 3, f = v & 3, right = [5, 4, 2, 3][f], d = side === 1 ? right ^ 1 : right; const n = w.get(x + DX[d], y, z + DZ[d]); if (n >> 4 === v >> 4) w.set(x + DX[d], y, z + DZ[d], (v & ~12) | ((side ^ 3) << 2), 0); }
  if (b.shape === Shape.RAIL) { C.railPlaced(w, x, y, z); }
  if (b.shape === Shape.DRIPSTONE) dripFix(w, x, y, z);
  done(p, x, y, z, v, s, hand); return true;
}
function done(p: Player, x: number, y: number, z: number, v: number, s: Stack, hand: number) {
  const w = p.w, g = w.game, b = BLOCKS[v >> 4], e = w.be(x, y, z);
  if (e) { if (b.be === 'furoshiki' && s.x?.items) { e.items = s.x.items.map((q: Stack) => copy(q)); e._bag = null; } if (s.x?.col !== undefined) e.col = s.x.col; if (s.nm) e.nm = s.nm; if (b.be === 'sign') g.editSign(x, y, z); if (b.be === 'hive' && s.x) Object.assign(e, s.x); w.dirtyBE(e); }
  g.blockSound(w, 'place', v, x, y, z); p.swing(); p.stat('placed'); p.stat('p:' + b.name); p.consume(hand); g.placed(b.name, x, y, z);
  if (b.name === 'haniwa_head' || b.name === 'carved_pumpkin') golem(w, x, y, z, p);
  if (b.name === 'star_pedestal') void 0;
}
/** つららの太さをそろえる */
export function dripFix(w: World, x: number, y: number, z: number) {
  const s = w.get(x, y, z); if (s >> 4 !== B.dripstone) return; const up = s & 1, d = up ? 1 : -1;
  let a = y; while (w.get(x, a - d, z) >> 4 === B.dripstone && (w.get(x, a - d, z) & 1) === up) a -= d; let b = y; while (w.get(x, b + d, z) >> 4 === B.dripstone && (w.get(x, b + d, z) & 1) === up) b += d;
  const n = Math.abs(b - a) + 1; for (let k = 0; k < n; k++) { const q = b - k * d; w.set(x, q, z, (B.dripstone << 4) | up | ((k === 0 ? 0 : k === n - 1 && n > 2 ? 3 : k === 1 ? 1 : 2) << 1), 0); }
}
/** ハニワ番人・雪だるまを作る形になったか */
function golem(w: World, x: number, y: number, z: number, p: Player) {
  const g = w.game, is = (n: string, a: number, b: number, c: number) => w.get(a, b, c) >> 4 === B[n];
  const clear = (l: number[][]) => { for (const [a, b, c] of l) { g.breakFx(w, a, b, c, w.get(a, b, c)); w.set(a, b, c, 0); } };
  if (is('carved_pumpkin', x, y, z) && is('snow_block', x, y - 1, z) && is('snow_block', x, y - 2, z)) { clear([[x, y, z], [x, y - 1, z], [x, y - 2, z]]); g.spawn(w, 'yukidaruma', x + 0.5, y - 2, z + 0.5); g.award('golem'); return; }
  if (!is('haniwa_head', x, y, z) || !is('iron_block', x, y - 1, z) || !is('iron_block', x, y - 2, z)) return;
  for (const [a, c] of [[1, 0], [0, 1]]) if (is('iron_block', x + a, y - 1, z + c) && is('iron_block', x - a, y - 1, z - c)) { clear([[x, y, z], [x, y - 1, z], [x, y - 2, z], [x + a, y - 1, z + c], [x - a, y - 1, z - c]]); const e = g.spawn(w, 'haniwa', x + 0.5, y - 2, z + 0.5); if (e) { e.made = true; e.keep = true; } g.award('golem'); return; }
  void p;
}
void chance; void WATERY; void st; void mate; void POT_PLANTS; void SHAPE;
