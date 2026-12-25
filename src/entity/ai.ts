// 生き物の頭の中: 道さがしと行動の部品
import { B, SHAPE, SOLID, Shape, WATERY } from '../world/blocks';
import { Mode, getBoxes } from '../world/shapes';
import { chance, clamp, rfloat, rint, wrapAngle } from '../core/util';
import type { World } from '../world/world';
import type { Mob } from './mob';
import type { Entity } from './entity';

const TOP = new Float32Array(65536).fill(-1);
/** 固さのある部分の高さ(0なら通れる) */
export function topOf(s: number): number {
  if (!s || !SOLID[s >> 4]) return 0;
  let v = TOP[s]; if (v >= 0) return v; v = 0; for (const b of getBoxes(() => 0, s, Mode.COL)) v = Math.max(v, b[4] / 16); return (TOP[s] = v);
}
const isDoor = (s: number) => SHAPE[s >> 4] === Shape.DOOR && s >> 4 !== B.iron_door;
const isGate = (s: number) => SHAPE[s >> 4] === Shape.GATE;
/** 0通れない 1歩ける 2水 3空中 4危ない */
function cell(w: World, m: Mob, x: number, y: number, z: number, H: number): number {
  const s = w.get(x, y, z), id = s >> 4; let t = topOf(s);
  if (isDoor(s)) { if (!(m.doors || open(w, x, y, z, s))) return 0; t = 0; }
  if (t > 0.6) return 0;
  if (!m.fireproof && (id === B.lava || id === B.fire || id === B.azure_fire || (id === B.campfire && s & 4))) return 0; if (id === B.cobweb && !m.bug) return 0; if (id === B.fresh_snow) return 0; if (id === B.berry_bush && m.type !== 'kitsune') return 0;
  for (let k = 1; k < H; k++) { const u = w.get(x, y + k, z); if (isDoor(u) ? !(m.doors || open(w, x, y + k, z, u)) : topOf(u) > 0) return 0; if (u >> 4 === B.lava && !m.fireproof) return 0; }
  if (t > 0 && m.h + t > H && topOf(w.get(x, y + H, z)) > 0) return 0;
  if (id === B.water || WATERY[id]) return 2; if (id === B.lava) return 2;
  if (t > 0) return 1;
  const f = w.get(x, y - 1, z), ft = topOf(f), fi = f >> 4; if (fi === B.fresh_snow) return m.snowWalk() ? 1 : 0;
  if (ft > 1.01) return 0; if (ft >= 0.6) return fi === B.magma || fi === B.cactus ? (m.fireproof && fi === B.magma ? 1 : 0) : 1;
  if (fi === B.water || WATERY[fi]) return 2; if (fi === B.lava) return m.lavaWalk ? 1 : 0;
  return 3;
}
function open(w: World, x: number, y: number, z: number, s: number) { const lo = s & 8 ? w.get(x, y - 1, z) : s; return !!(lo & 4); }
let budget = 0;
export const resetBudget = () => { budget = 7; };
/** A*。着けなければいちばん近くまでの道 */
export function findPath(w: World, m: Mob, tx: number, ty: number, tz: number, max = 260, reach = 1): number[][] {
  if (budget <= 0) return null; budget--;
  const H = Math.max(1, Math.ceil(m.h - 0.05)), drop = m.maxDrop, wide = m.width > 1.05 ? 1 : 0;
  const at = (x: number, y: number, z: number) => { let r = cell(w, m, x, y, z, H); if (wide && r) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const t = topOf(w.get(x + a, y, z + b)), u = H > 1 ? topOf(w.get(x + a, y + 1, z + b)) : 0; if (t > 1.01 || (t > 0.6 && u > 0) || (m.width > 1.6 && u > 0)) return 0; } return r; };
  let sx = Math.floor(m.x), sy = Math.floor(m.y + 0.3), sz = Math.floor(m.z);
  if (!m.ground && !m.wet) for (let k = 0; k < 4 && at(sx, sy, sz) === 3; k++) sy--;
  if (at(sx, sy, sz) === 0) for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) { if (at(sx + a, sy, sz + b) === 1) { sx += a; sz += b; break; } if (at(sx + a, sy + 1, sz + b) === 1) { sx += a; sy++; sz += b; break; } }
  const key = (x: number, y: number, z: number) => ((x - sx + 128) & 255) * 65536 + ((z - sz + 128) & 255) * 256 + y;
  const X: number[] = [sx], Y: number[] = [sy], Z: number[] = [sz], G: number[] = [0], P: number[] = [-1], C: boolean[] = [false], ix = new Map<number, number>([[key(sx, sy, sz), 0]]);
  const h = (x: number, y: number, z: number) => { const a = Math.abs(x - tx), b = Math.abs(z - tz); return Math.max(a, b) + Math.min(a, b) * 0.42 + Math.abs(y - ty) * 0.8; };
  const heap: [number, number][] = [[h(sx, sy, sz), 0]]; let best = 0, bh = heap[0][0], n = 0;
  const push = (f: number, i: number) => { heap.push([f, i]); let c = heap.length - 1; while (c > 0) { const p = (c - 1) >> 1; if (heap[p][0] <= heap[c][0]) break; const t = heap[p]; heap[p] = heap[c]; heap[c] = t; c = p; } };
  const pop = () => { const r = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let c = 0; for (;;) { let a = c * 2 + 1; if (a >= heap.length) break; if (a + 1 < heap.length && heap[a + 1][0] < heap[a][0]) a++; if (heap[a][0] >= heap[c][0]) break; const t = heap[a]; heap[a] = heap[c]; heap[c] = t; c = a; } } return r; };
  while (heap.length && n < max) {
    const i = pop()[1]; if (C[i]) continue; C[i] = true; n++; const x = X[i], y = Y[i], z = Z[i], q = h(x, y, z); if (q < bh) { bh = q; best = i; }
    if (q <= reach) { best = i; break; }
    const upOk = topOf(w.get(x, y + H, z)) === 0;
    for (let d = 0; d < 8; d++) {
      const dx = d === 0 ? 1 : d === 1 ? -1 : d < 4 ? 0 : d & 1 ? 1 : -1, dz = d < 2 ? 0 : d === 2 ? 1 : d === 3 ? -1 : d < 6 ? 1 : -1;
      const nx = x + dx, nz = z + dz; let ny = y, c = at(nx, y, nz), cost = dx && dz ? 1.42 : 1;
      if (dx && dz) { const a = cell(w, m, nx, y, z, H), b = cell(w, m, x, y, nz, H); if (a === 0 || b === 0 || c === 0) continue; }
      if (c === 0) { if (!upOk || (dx && dz)) continue; c = at(nx, y + 1, nz); if (c !== 1 && c !== 2) continue; ny = y + 1; cost += 0.6; }
      else if (c === 3) { let k = 0; while (c === 3 && k < drop) { k++; c = at(nx, y - k, nz); } if (c === 3 || c === 0) continue; ny = y - k; cost += k * 0.4; }
      if (c === 2) cost += m.aquatic ? 0 : 3; if (!w.loaded(nx, nz)) continue;
      const g = G[i] + cost, k = key(nx, ny, nz), o = ix.get(k);
      if (o === undefined) { const j = X.length; X.push(nx); Y.push(ny); Z.push(nz); G.push(g); P.push(i); C.push(false); ix.set(k, j); push(g + h(nx, ny, nz), j); }
      else if (!C[o] && g < G[o] - 0.01) { G[o] = g; P[o] = i; push(g + h(nx, ny, nz), o); }
    }
  }
  if (!best) return null; const out: number[][] = []; for (let i = best; i > 0; i = P[i]) out.push([X[i], Y[i], Z[i]]); return out.reverse();
}

// ======================== 行動の部品(trueを返すと、その行動だけをする) ========================
export type Goal = (m: Mob) => boolean;
export const swimUp: Goal = (m) => { if ((m.wet > 0.4 * Math.min(1, m.h) || (m.hot > 0 && !m.lavaWalk)) && chance(0.8)) m.jump = true; return false; };
/** 攻撃されたら逃げ回る */
export const panic = (sp = 1.6): Goal => (m) => {
  if (m.hurtMark > 0) m.hurtMark--; if (m.hurtMark <= 0 && m.fire <= 0) return false;
  if (!m.path) { const [x, y, z] = m.fire > 0 ? nearWater(m) || m.randomSpot(6, 4) : m.lastBy ? m.awayFrom(m.lastBy, 10) : m.randomSpot(8, 4); m.goTo(x, y, z, sp, 0); }
  m.follow(sp); return true;
};
function nearWater(m: Mob): [number, number, number] { for (let k = 0; k < 24; k++) { const x = Math.floor(m.x) + rint(11) - 5, y = Math.floor(m.y) + rint(5) - 3, z = Math.floor(m.z) + rint(11) - 5; if (m.w.get(x, y, z) >> 4 === B.water) return [x, y, z]; } return null; }
/** こわい相手から離れる */
export const avoid = (f: (e: Entity) => boolean, r: number, sp = 1.4): Goal => (m) => {
  if (m.age % 5 === 0 && !m.scared) { const l = m.w.near(m.x, m.y, m.z, r, (e) => e !== m && f(e) && m.sees(e)); m.scared = l[0] || null; if (m.scared) { const [x, y, z] = m.awayFrom(m.scared, 12); m.path = null; m.goTo(x, y, z, sp, 0); } }
  if (!m.scared) return false; if (m.scared.dead || m.dist(m.scared) > r * 1.6 || !m.path) { m.scared = null; return false; } m.follow(m.dist(m.scared) < r * 0.6 ? sp * 1.2 : sp); return true;
};
/** 食べ物を持った人についていく */
export const tempt = (sp = 1.15): Goal => (m) => {
  const p = m.w.game.player; if (m.temptCd > 0) { m.temptCd--; return false; }
  const like = !p.dead && !p.spectator && m.dist(p) < 9 && (m.likes(p.hand) || m.likes(p.off)); if (!like) { if (m.tempted) { m.tempted = false; m.temptCd = 60; m.path = null; } return false; }
  m.tempted = true; m.lookAt(p); if (m.dist(p) > 2.4) { m.goTo(p.x, p.y, p.z, sp, 10); m.follow(sp); } else m.path = null; return true;
};
export const mate: Goal = (m) => {
  if (m.love <= 0 || m.baby) return false; if (!m.partner || m.partner.dead || m.partner.love <= 0) { m.partner = m.w.near(m.x, m.y, m.z, 8, (e: any) => e !== m && e.type === m.type && e.love > 0 && !e.baby)[0] as Mob; if (!m.partner) return false; }
  const o = m.partner; m.lookAt(o); m.goTo(o.x, o.y, o.z, 1, 8); m.follow(1); if (m.dist(o) < 1.2 + m.width) { if (++m.mateT > 50) m.breedWith(o); } else m.mateT = Math.max(0, m.mateT - 1); return true;
};
export const followParent: Goal = (m) => { if (!m.baby) return false; if (m.age % 20 === 0) { let b: Entity = null, d = 81; for (const e of m.w.near(m.x, m.y, m.z, 9, (q: any) => q.type === m.type && !q.baby)) { const k = m.dist(e) ** 2; if (k < d) { d = k; b = e; } } m.parent = b && d > 9 ? b : null; } if (!m.parent) return false; m.goTo(m.parent.x, m.parent.y, m.parent.z, 1.1, 10); m.follow(1.1); if (m.dist(m.parent) < 3) { m.parent = null; m.path = null; } return true; };
/** なついた主人についていく */
export const followOwner = (near = 3, far = 9, sp = 1.4): Goal => (m) => {
  if (!m.tamed || m.sit || m.leash) return false; const p = m.w.game.player; if (p.dead) return false; const d = m.dist(p); if (d > 24) { if (m.age % 10 === 0) m.warpNear(p); return false; }
  if (d > far) m.following = true; if (d < near) { m.following = false; m.path = null; } if (!m.following) return false; m.lookAt(p); m.goTo(p.x, p.y, p.z, sp, 10); m.follow(sp); return true;
};
export const sitting: Goal = (m) => { if (!m.sit) return false; m.path = null; if (m.wet) m.sit = false; if (chance(0.02)) m.lookAt(m.w.game.player); return true; };
/** ぶらぶら歩く */
export const wander = (sp = 1, p = 120): Goal => (m) => {
  if (m.path && m.wandering) { if (!m.follow(sp)) { m.wandering = false; m.path = null; } return true; }
  if (rint(p) !== 0 || m.riders.length) return false; const t = m.wanderSpot(); if (!t) return false; m.path = null; m.goTo(t[0], t[1], t[2], sp, 0); m.wandering = !!m.path; return m.wandering;
};
export const lookAbout: Goal = (m) => {
  if (m.lookT > 0) { m.lookT--; if (m.looked && !m.looked.dead) m.lookAt(m.looked); else m.turnHead(m.lookYaw, 0); return false; }
  if (chance(0.02)) { const p = m.w.game.player; m.lookT = 40 + rint(40); if (chance(0.5) && m.dist(p) < 8 && !p.spectator) m.looked = p; else { m.looked = null; m.lookYaw = m.yaw + rfloat(-1.4, 1.4); } } else m.turnHead(m.yaw, 0); return false;
};
/** 相手を追いかけてなぐる */
export const chase = (sp = 1.2): Goal => (m) => {
  const t = m.target; if (!t) return false; m.lookAt(t); const d = m.dist(t), far = Math.max(0, d - t.width / 2 - m.width / 2);
  m.goTo(t.x, t.y, t.z, sp, d > 16 ? 20 : 6); if (!m.follow(sp) && d < 3 && Math.abs(t.y - m.y) < 1.5) m.steer(t.x, t.z, sp);
  if (m.atkCd <= 0 && far < m.reachR && t.y < m.y + m.h + 0.6 && t.y + t.h > m.y - 0.6 && (m.age % 2 === 0) && m.sees(t)) { m.atkCd = m.atkRate; m.strike(t); } return true;
};
/** 離れて撃つ。shotは撃つ処理、pullは構える時間 */
export const shootFrom = (range: number, every: number, pull: number, shot: (m: Mob, t: Entity) => void, sp = 1): Goal => (m) => {
  const t = m.target; if (!t) { m.aim = 0; return false; } m.lookAt(t, 0.6); const d = m.dist(t), see = m.sees(t); m.seeT = see ? Math.min(60, Math.max(0, m.seeT) + 1) : Math.max(-60, Math.min(0, m.seeT) - 1);
  if (d > range || m.seeT < -20) { m.goTo(t.x, t.y, t.z, sp, 12); m.follow(sp); m.strafe = 0; }
  else { m.path = null; m.yaw = m.hyaw; if (m.strafe === 0 || chance(0.03)) m.strafe = chance(0.5) ? 1 : -1; if (m.kites) { m.mf = d < range * 0.35 ? -0.6 : d > range * 0.8 ? 0.5 : 0; m.ms = m.strafe * 0.5; m.speed = m.bps(m.spec.walk * 0.9); } }
  if (m.shotCd > 0) m.shotCd--; if (m.aim > 0) { if (!see && m.seeT < -20) m.aim = 0; else if (see && ++m.aim > pull) { shot(m, t); m.aim = 0; m.shotCd = every; } } else if (m.shotCd <= 0 && see && d < range * 1.15) m.aim = 1; return true;
};
/** 日かげへ逃げる */
export const fleeSun: Goal = (m) => { if (!m.inSun() || m.target) return false; if (m.path) { m.follow(1.1); return true; } if (m.age % 10) return false; for (let k = 0; k < 10; k++) { const [x, y, z] = m.randomSpot(10, 3); if (m.w.topY(x, z) > y + 1) { m.goTo(x, y, z, 1.1, 0); return !!m.path; } } return false; };
/** 物を拾いに行く */
export const seekItem = (f: (i: string) => boolean, r: number, got: (m: Mob, e: any) => void): Goal => (m) => { if (m.age % 10 === 0) m.want = (m.w.near(m.x, m.y, m.z, r, (e: any) => e.type === 'item' && f(e.s.i) && e.age > 10)[0] as any) || null; if (!m.want || m.want.dead) return false; m.goTo(m.want.x, m.want.y, m.want.z, 1.1, 10); m.follow(1.1); if (m.dist(m.want) < 1.3) { got(m, m.want); m.want = null; m.path = null; } return true; };
/** 空を飛び回る */
export const flyAbout = (r = 8, h = 5, sp = 0.06): Goal => (m) => {
  if (!m.fly || m.dist({ x: m.fly[0], y: m.fly[1], z: m.fly[2] }) < 1.4 || rint(120) === 0 || m.hitWall) { const g = m.home ? { x: m.home[0], y: m.home[1], z: m.home[2] } : m; const x = g.x + rfloat(-r, r), z = g.z + rfloat(-r, r), gy = groundY(m.w, Math.floor(x), Math.floor(m.y) + 2, Math.floor(z)); m.fly = [x, clamp(rfloat(gy + 1, gy + h), 1, 250), z]; }
  m.flyTo(m.fly[0], m.fly[1], m.fly[2], sp); return true;
};
export function groundY(w: World, x: number, y: number, z: number) { y = clamp(y, 1, 255); let k = 0; while (y > 0 && k++ < 40 && !SOLID[w.get(x, y - 1, z) >> 4] && !WATERY[w.get(x, y - 1, z) >> 4] && w.get(x, y - 1, z) >> 4 !== B.water && w.get(x, y - 1, z) >> 4 !== B.lava) y--; return y; }
/** 泳ぎ回る(魚など) */
export const swimAbout = (r = 7, sp = 1): Goal => (m) => {
  if (!m.wet) { if (m.ground && chance(0.12)) { m.vy = 0.3; m.vx += rfloat(-0.12, 0.12); m.vz += rfloat(-0.12, 0.12); m.yaw = Math.random() * 6.28; m.sound('flop', 0.4); } return true; }
  const wtr = (x: number, y: number, z: number) => { const s = m.w.get(Math.floor(x), Math.floor(y), Math.floor(z)) >> 4; return s === B.water || !!WATERY[s]; };
  if (!m.fly || rint(80) === 0 || m.dist({ x: m.fly[0], y: m.fly[1], z: m.fly[2] }) < 1 || m.hitWall) { m.fly = null; for (let k = 0; k < 8; k++) { const x = m.x + rfloat(-r, r), y = m.y + rfloat(-3, 3), z = m.z + rfloat(-r, r); if (wtr(x, y, z) && wtr(x, y + 0.5, z)) { m.fly = [x, y, z]; break; } } }
  if (m.fly) m.swimTo(m.fly[0], m.fly[1], m.fly[2], sp); else { m.vx *= 0.9; m.vz *= 0.9; } return true;
};
export const hop = (every: number): Goal => (m) => { void every; void wrapAngle; return false; };
