// 雷石の回路: 粉・たいまつ・中継器・比較器・ピストン・観測器など
import { B, BLOCKS, OPAQUE, POT_PLANTS, REPLACE, SHAPE, SOLID, Shape, WATERY, st } from './blocks';
import { AABB, DX, DY, DZ, chance, clamp, rint } from '../core/util';
import { solidTop, wireConn } from './shapes';
import type { World } from './world';
import type { BE } from './chunk';
import { Stack, mk } from '../item/items';
import * as R from './rules';
import { fullness, runDispenser } from './blockents';
import { dayLight } from '../render/sky';

let noWire = false;
const conn = [0, 0, 0, 0];
/** 支えのある向き(たいまつ・レバー・ボタン) */
const torchDir = (m: number) => (m === 0 ? 0 : (((m - 1) & 3) + 2) ^ 1);
/** ブロックsがd向きの隣へ出す力 */
function weak(w: World, x: number, y: number, z: number, s: number, d: number): number {
  const id = s >> 4, m = s & 15;
  switch (SHAPE[id]) {
    case Shape.WIRE: {
      if (noWire || !m || d === 1) return 0; if (d === 0) return m;
      const mask = wireConn((a, b, c) => (a || b || c ? w.get(x + a, y + b, z + c) : s), conn);
      return mask === 0 || conn[d - 2] ? m : 0;
    }
    case Shape.TORCH: return id === B.thunder_torch && d !== torchDir(m) ? 15 : 0;
    case Shape.LEVER: case Shape.BUTTON: return m & 8 ? 15 : 0;
    case Shape.PLATE: return m;
    case Shape.REPEATER: return id === B.repeater_on && d === (m & 3) + 2 ? 15 : 0;
    case Shape.COMPARATOR: return d === (m & 3) + 2 ? w.be(x, y, z)?.out || 0 : 0;
    case Shape.SENSOR: return m;
    case Shape.CHEST: return id === B.trapped_chest ? Math.min(15, w.be(x, y, z)?._open || 0) : 0;
    case Shape.RAIL: return id === B.detector_rail && m & 8 ? 15 : 0;
  }
  if (id === B.thunder_block) return 15;
  if (id === B.observer) return m & 8 && d === ((m & 7) ^ 1) ? 15 : 0;
  if (id === B.target) return m;
  return 0;
}
function strong(w: World, x: number, y: number, z: number, s: number, d: number): number {
  const id = s >> 4, m = s & 15;
  switch (SHAPE[id]) {
    case Shape.WIRE: case Shape.REPEATER: case Shape.COMPARATOR: return weak(w, x, y, z, s, d);
    case Shape.TORCH: return id === B.thunder_torch && d === 1 ? 15 : 0;
    case Shape.LEVER: case Shape.BUTTON: return m & 8 && d === (m & 7) ? 15 : 0;
    case Shape.PLATE: return d === 0 ? m : 0;
    case Shape.RAIL: return d === 0 && id === B.detector_rail && m & 8 ? 15 : 0;
    case Shape.CHEST: return d === 0 ? weak(w, x, y, z, s, d) : 0;
  }
  return id === B.observer ? weak(w, x, y, z, s, d) : 0;
}
const conducts = (s: number) => OPAQUE[s] === 1 && s >> 4 !== B.thunder_block && SHAPE[s >> 4] !== Shape.PISTON && s >> 4 !== B.observer;
function into(w: World, x: number, y: number, z: number): number { let p = 0; for (let d = 0; d < 6 && p < 15; d++) { const X = x + DX[d], Y = y + DY[d], Z = z + DZ[d], s = w.get(X, Y, Z); if (s) p = Math.max(p, strong(w, X, Y, Z, s, d ^ 1)); } return p; }
/** (x,y,z)がdの隣から受けとる力 */
export function powerFrom(w: World, x: number, y: number, z: number, d: number): number {
  const X = x + DX[d], Y = y + DY[d], Z = z + DZ[d], s = w.get(X, Y, Z); if (!s) return 0;
  const p = weak(w, X, Y, Z, s, d ^ 1);
  return p < 15 && conducts(s) ? Math.max(p, into(w, X, Y, Z)) : p;
}
export function power(w: World, x: number, y: number, z: number, skip = -1): number { let p = 0; for (let d = 0; d < 6 && p < 15; d++) if (d !== skip) p = Math.max(p, powerFrom(w, x, y, z, d)); return p; }
export const powered = (w: World, x: number, y: number, z: number, skip = -1) => { for (let d = 0; d < 6; d++) if (d !== skip && powerFrom(w, x, y, z, d) > 0) return true; return false; };

// ======================== 粉の網 ========================
const pend: number[] = []; let busy = false;
export function wireDirty(w: World, x: number, y: number, z: number) { pend.push(x, y, z); if (!busy) flush(w); }
function flush(w: World) { busy = true; let g = 0; try { while (pend.length && g++ < 3000) { const z = pend.pop(), y = pend.pop(), x = pend.pop(); if (w.get(x, y, z) >> 4 === B.thunder_wire) solve(w, x, y, z); } } finally { pend.length = 0; busy = false; } }
const pk = (x: number, y: number, z: number) => ((x + 0x100000) * 0x200000 + (z + 0x100000)) * 256 + y;
function solve(w: World, x0: number, y0: number, z0: number) {
  const idx = new Map<number, number>(), X = [x0], Y = [y0], Z = [z0], adj: number[][] = [];
  idx.set(pk(x0, y0, z0), 0);
  for (let i = 0; i < X.length && X.length < 4000; i++) {
    const x = X[i], y = Y[i], z = Z[i], a: number[] = (adj[i] = []);
    const add = (p: number, q: number, r: number) => { if (w.get(p, q, r) >> 4 !== B.thunder_wire) return; const k = pk(p, q, r); let j = idx.get(k); if (j === undefined) { j = X.length; idx.set(k, j); X.push(p); Y.push(q); Z.push(r); } a.push(j); };
    const upOpen = !OPAQUE[w.get(x, y + 1, z)];
    for (let d = 2; d < 6; d++) { const p = x + DX[d], r = z + DZ[d], o = w.get(p, y, r); add(p, y, r); if (upOpen && (OPAQUE[o] || solidTop(o))) add(p, y + 1, r); if (!OPAQUE[o]) add(p, y - 1, r); }
  }
  const n = X.length, lev = new Uint8Array(n), bk: number[][] = Array.from({ length: 16 }, () => []);
  noWire = true;
  for (let i = 0; i < n; i++) { lev[i] = power(w, X[i], Y[i], Z[i]); if (lev[i]) bk[lev[i]].push(i); }
  noWire = false;
  for (let L = 15; L > 1; L--) for (const i of bk[L]) { if (lev[i] !== L || !adj[i]) continue; for (const j of adj[i]) if (lev[j] < L - 1) { lev[j] = L - 1; bk[L - 1].push(j); } }
  const ch: number[] = [];
  for (let i = 0; i < n; i++) { const s = w.get(X[i], Y[i], Z[i]); if ((s & 15) !== lev[i]) { w.set(X[i], Y[i], Z[i], (B.thunder_wire << 4) | lev[i], 0); ch.push(i); } }
  if (!ch.length) return;
  const seen = new Set<number>();
  for (const i of ch) for (let d = -1; d < 6; d++) {
    const a = X[i] + (d < 0 ? 0 : DX[d]), b = Y[i] + (d < 0 ? 0 : DY[d]), c = Z[i] + (d < 0 ? 0 : DZ[d]);
    for (let e = 0; e < 6; e++) { const p = a + DX[e], q = b + DY[e], r = c + DZ[e], k = pk(p, q, r); if (seen.has(k) || idx.has(k)) continue; seen.add(k); if (w.get(p, q, r)) neighbor(w, p, q, r, w.get(p, q, r), X[i], Y[i], Z[i], e ^ 1); }
  }
}
/** 二つ先まで知らせる(強い力が変わったとき) */
export function notify2(w: World, x: number, y: number, z: number, d = -1) { w.notify(x, y, z); if (d >= 0) w.notify(x + DX[d], y + DY[d], z + DZ[d]); else for (let k = 0; k < 6; k++) if (OPAQUE[w.get(x + DX[k], y + DY[k], z + DZ[k])]) w.notify(x + DX[k], y + DY[k], z + DZ[k]); }

// ======================== 部品ごとの動き ========================
const DELAY = [2, 4, 6, 8];
const inDir = (m: number) => ((m & 3) + 2) ^ 1;
const repIn = (w: World, x: number, y: number, z: number, m: number) => powerFrom(w, x, y, z, inDir(m));
function sideIn(w: World, x: number, y: number, z: number, m: number, only: boolean): number {
  let p = 0; const o = (m & 3) + 2;
  for (let d = 2; d < 6; d++) { if (d === o || d === (o ^ 1)) continue; const X = x + DX[d], Z = z + DZ[d], s = w.get(X, y, Z), sh = SHAPE[s >> 4]; if (sh === Shape.REPEATER || sh === Shape.COMPARATOR) p = Math.max(p, weak(w, X, y, Z, s, d ^ 1)); else if (!only) { if (sh === Shape.WIRE) p = Math.max(p, s & 15); else if (s >> 4 === B.thunder_block) p = 15; else if (sh === Shape.LEVER || s >> 4 === B.observer) p = Math.max(p, weak(w, X, y, Z, s, d ^ 1)); } }
  return p;
}
function compare(w: World, x: number, y: number, z: number, m: number): number {
  const d = inDir(m), X = x + DX[d], Z = z + DZ[d], s = w.get(X, y, Z);
  let a = powerFrom(w, x, y, z, d); const f = fullness(w, X, y, Z, s);
  if (f >= 0) a = f; else if (a < 15 && OPAQUE[s]) { const X2 = X + DX[d], Z2 = Z + DZ[d], g = fullness(w, X2, y, Z2, w.get(X2, y, Z2)); if (g >= 0) a = g; }
  const b = sideIn(w, x, y, z, m, false);
  return m & 4 ? Math.max(0, a - b) : a >= b ? a : 0;
}
/** 入れ物の中身が変わった */
export function containerChanged(w: World, x: number, y: number, z: number) {
  for (let d = 2; d < 6; d++) for (let k = 1; k <= 2; k++) { const X = x + DX[d] * k, Z = z + DZ[d] * k, s = w.get(X, y, Z); if (s >> 4 === B.comparator) { neighbor(w, X, y, Z, s, x, y, z, d ^ 1); break; } if (!OPAQUE[s]) break; }
}
export function neighbor(w: World, x: number, y: number, z: number, s: number, fx: number, fy: number, fz: number, d: number): void {
  const id = s >> 4, m = s & 15, b = BLOCKS[id];
  switch (b.shape) {
    case Shape.WIRE: wireDirty(w, x, y, z); return;
    case Shape.TORCH: if (id === B.thunder_torch || id === B.thunder_torch_off) { const on = powerFrom(w, x, y, z, torchDir(m)) === 0; if (on !== (id === B.thunder_torch)) w.schedule(x, y, z, 2); } return;
    case Shape.REPEATER: { if (sideIn(w, x, y, z, m, true)) return; const on = repIn(w, x, y, z, m) > 0; if (on !== (id === B.repeater_on)) w.schedule(x, y, z, DELAY[m >> 2]); return; }
    case Shape.COMPARATOR: { const e = w.be(x, y, z); if (e && compare(w, x, y, z, m) !== (e.out || 0)) w.schedule(x, y, z, 2); return; }
    case Shape.PISTON: { const on = powered(w, x, y, z, Math.min(5, m & 7)); if (on !== !!(m & 8)) w.schedule(x, y, z, 1); return; }
    case Shape.PISTON_HEAD: { const dir = Math.min(5, m & 7) ^ 1, p = w.get(x + DX[dir], y + DY[dir], z + DZ[dir]); if (!(SHAPE[p >> 4] === Shape.PISTON && p & 8 && (p & 7) === (m & 7))) w.set(x, y, z, 0); return; }
    case Shape.HOPPER: { const on = powered(w, x, y, z); if (on !== !!(m & 8)) w.set(x, y, z, s ^ 8, 0); return; }
    case Shape.DOOR: { const lo = m & 8 ? y - 1 : y, L = w.get(x, lo, z), U = w.get(x, lo + 1, z); if (L >> 4 !== id || U >> 4 !== id) return; const on = powered(w, x, lo, z) || powered(w, x, lo + 1, z); if (on !== !!(U & 2)) { w.set(x, lo + 1, z, U ^ 2, 0); if (on !== !!(L & 4)) { w.set(x, lo, z, L ^ 4, 0); w.touch(x, lo + 1, z); w.game.sound(on ? 'door_open' : 'door_close', x + 0.5, y, z + 0.5, 0.8, b.mat === 'metal' ? 0.8 : 1); } } return; }
    case Shape.GATE: { const on = powered(w, x, y, z); if (on !== !!(m & 8)) { const open = on ? m | 12 : m & 3; if ((open & 4) !== (m & 4)) w.game.sound(on ? 'door_open' : 'door_close', x + 0.5, y, z + 0.5, 0.8, 1.2); w.set(x, y, z, (id << 4) | open, 0); } return; }
    case Shape.TRAPDOOR: { const on = powered(w, x, y, z), e = w.game.trapPow; const k = pk(x, y, z), was = e.has(k); if (on !== was) { if (on) e.add(k); else e.delete(k); if (on !== !!(m & 8)) { w.set(x, y, z, s ^ 8, 0); w.game.sound(on ? 'door_open' : 'door_close', x + 0.5, y, z + 0.5, 0.8, 1.1); } } return; }
    case Shape.RAIL: railUpdate(w, x, y, z, s); return;
  }
  switch (id) {
    case B.thunder_lamp: if (powered(w, x, y, z)) w.set(x, y, z, st('thunder_lamp_on'), 0); return;
    case B.thunder_lamp_on: if (!powered(w, x, y, z)) w.schedule(x, y, z, 4); return;
    case B.powder_keg: if (powered(w, x, y, z)) ignite(w, x, y, z); return;
    case B.observer: if (d === Math.min(5, m & 7) && !(m & 8)) w.schedule(x, y, z, 2); return;
    case B.dispenser: case B.dropper: { const on = powered(w, x, y, z) || powered(w, x, y + 1, z); if (on && !(m & 8)) { w.set(x, y, z, s | 8, 0); w.schedule(x, y, z, 4); } else if (!on && m & 8) w.set(x, y, z, s & ~8, 0); return; }
    case B.note_block: { const e = w.be(x, y, z), on = powered(w, x, y, z); if (e && on !== !!e.on) { e.on = on; if (on) playNote(w, x, y, z); } return; }
    case B.bell: { const k = pk(x, y, z), on = powered(w, x, y, z), was = w.game.trapPow.has(k); if (on !== was) { if (on) { w.game.trapPow.add(k); w.game.ring(w, x, y, z); } else w.game.trapPow.delete(k); } return; }
    case B.command_block: { const e = w.be(x, y, z), on = powered(w, x, y, z); if (e && on !== !!e.on) { e.on = on; if (on && e.mode !== 1) w.game.runCommandBlock(w, x, y, z, e); } return; }
  }
}
export function replaced(w: World, x: number, y: number, z: number, old: number, s: number): void {
  const id = s >> 4, o = old >> 4, b = BLOCKS[id];
  if (o === B.thunder_wire && id !== o) { for (let d = 0; d < 6; d++) for (let e = -1; e < 6; e++) { const X = x + DX[d] + (e < 0 ? 0 : DX[e]), Y = y + DY[d] + (e < 0 ? 0 : DY[e]), Z = z + DZ[d] + (e < 0 ? 0 : DZ[e]); const v = w.get(X, Y, Z); if (v && (X !== x || Y !== y || Z !== z)) neighbor(w, X, Y, Z, v, x, y, z, e < 0 ? d ^ 1 : e ^ 1); } }
  if (SHAPE[o] === Shape.PISTON && old & 8) { const d = Math.min(5, old & 7), h = w.get(x + DX[d], y + DY[d], z + DZ[d]); if (SHAPE[h >> 4] === Shape.PISTON_HEAD || h >> 4 === B.moving_block) w.set(x + DX[d], y + DY[d], z + DZ[d], 0); }
  const act = [Shape.LEVER, Shape.BUTTON, Shape.PLATE, Shape.REPEATER, Shape.COMPARATOR, Shape.TORCH, Shape.RAIL, Shape.CHEST].includes(SHAPE[o]) || o === B.thunder_block || o === B.observer;
  if (act && id !== o) notify2(w, x, y, z);
  switch (b.shape) {
    case Shape.WIRE: wireDirty(w, x, y, z); return;
    case Shape.REPEATER: if (o !== B.repeater && o !== B.repeater_on) { neighbor(w, x, y, z, s, x, y, z, 1); } return;
    case Shape.COMPARATOR: w.schedule(x, y, z, 2); return;
    case Shape.SENSOR: w.schedule(x, y, z, 10); return;
    case Shape.RAIL: railUpdate(w, x, y, z, s); return;
    case Shape.TORCH: if (id === B.thunder_torch || id === B.thunder_torch_off) { notify2(w, x, y, z); neighbor(w, x, y, z, s, x, y, z, 1); } return;
    case Shape.PISTON: case Shape.HOPPER: case Shape.DOOR: case Shape.GATE: case Shape.TRAPDOOR: neighbor(w, x, y, z, s, x, y, z, 1); return;
  }
  if (id === B.thunder_block) notify2(w, x, y, z);
  if (id === B.thunder_lamp || id === B.powder_keg || id === B.dispenser || id === B.dropper || id === B.note_block) neighbor(w, x, y, z, s, x, y, z, 1);
}
const burn = new Map<number, number[]>();
export function scheduled(w: World, x: number, y: number, z: number, s: number): void {
  const id = s >> 4, m = s & 15, b = BLOCKS[id];
  switch (b.shape) {
    case Shape.TORCH: {
      const on = powerFrom(w, x, y, z, torchDir(m)) === 0;
      if (on === (id === B.thunder_torch)) return;
      const k = pk(x, y, z);
      if (!on) { const a = (burn.get(k) || []).filter((t) => w.tickN - t < 60 && t <= w.tickN); a.push(w.tickN); burn.set(k, a); if (burn.size > 500) burn.clear(); }
      else if ((burn.get(k) || []).filter((t) => w.tickN - t < 60).length >= 8) { w.game.sound('fizz', x + 0.5, y + 0.5, z + 0.5, 0.5, 2); w.game.fx('smoke', x + 0.5, y + 0.7, z + 0.5, 5); w.schedule(x, y, z, 160); return; }
      w.set(x, y, z, ((on ? B.thunder_torch : B.thunder_torch_off) << 4) | m, 0); notify2(w, x, y, z, 1); return;
    }
    case Shape.REPEATER: {
      if (sideIn(w, x, y, z, m, true)) return;
      const on = repIn(w, x, y, z, m) > 0;
      if (on && id === B.repeater_on) return;
      if (!on && id === B.repeater) { w.set(x, y, z, (B.repeater_on << 4) | m, 0); notify2(w, x, y, z, (m & 3) + 2); w.schedule(x, y, z, DELAY[m >> 2]); return; }
      w.set(x, y, z, ((on ? B.repeater_on : B.repeater) << 4) | m, 0); notify2(w, x, y, z, (m & 3) + 2); return;
    }
    case Shape.COMPARATOR: { const e = w.be(x, y, z); if (!e) return; const o = compare(w, x, y, z, m); if (o !== (e.out || 0)) { e.out = o; w.dirtyBE(e); if (!!(m & 8) !== o > 0) w.set(x, y, z, (id << 4) | (m & 7) | (o > 0 ? 8 : 0), 0); notify2(w, x, y, z, (m & 3) + 2); } return; }
    case Shape.BUTTON: if (m & 8) { if (b.wood && w.inBox([x, y, z, x + 1, y + 1, z + 1], (e) => e.type === 'arrow').length) { w.schedule(x, y, z, 10); return; } w.set(x, y, z, s & ~8, 0); notify2(w, x, y, z, m & 7); w.game.sound('click', x + 0.5, y + 0.5, z + 0.5, 0.3, 0.5); } return;
    case Shape.PLATE: pressPlate(w, x, y, z, s, true); return;
    case Shape.PISTON: piston(w, x, y, z, s); return;
    case Shape.SENSOR: {
      const L = w.lit(x, y, z) >> 4; let v = w.hasSky ? clamp(Math.round((L - w.game.skyDark()) * (w.game.level.time % 24000 < 13000 || w.game.level.time % 24000 > 23000 ? 1 : 1)), 0, 15) : 0;
      if (id === B.night_sensor) v = w.hasSky ? clamp(Math.round((1 - dayLight(w.game.level.time % 24000)) * L), 0, 15) : 0;
      if (v !== m) { w.set(x, y, z, (id << 4) | v, 0); notify2(w, x, y, z); }
      w.schedule(x, y, z, 20); return;
    }
    case Shape.RAIL: if (id === B.detector_rail) detector(w, x, y, z, s); return;
  }
  switch (id) {
    case B.thunder_lamp_on: if (!powered(w, x, y, z)) w.set(x, y, z, st('thunder_lamp'), 0); return;
    case B.observer: if (m & 8) { w.set(x, y, z, s & ~8, 0); } else { w.set(x, y, z, s | 8, 0); w.schedule(x, y, z, 2); } notify2(w, x, y, z, (m & 7) ^ 1); return;
    case B.dispenser: case B.dropper: runDispenser(w, x, y, z, s); return;
    case B.target: if (m) { w.set(x, y, z, id << 4, 0); w.notify(x, y, z); } return;
  }
}
export function randomTick(w: World, x: number, y: number, z: number, s: number): void {}
export function ignite(w: World, x: number, y: number, z: number, by?: any) { w.set(x, y, z, 0); w.game.primed(w, x + 0.5, y, z + 0.5, 80, by); w.game.sound('fuse', x + 0.5, y, z + 0.5, 1, 1); }
export const potDrop = (s: number): Stack[] => { const n = POT_PLANTS[s & 15]; return n ? [mk(n)] : []; };
export const NOTE_KIND = (w: World, x: number, y: number, z: number): string => { const b = BLOCKS[w.get(x, y - 1, z) >> 4]; if (b.name === 'gold_block') return 'bell'; if (b.name === 'clay') return 'flute'; if (b.name === 'packed_ice') return 'chime'; if (b.family === 'wool') return 'shamisen'; if (b.name === 'bone_block') return 'xylo'; if (b.name === 'iron_block') return 'vibra'; if (b.name === 'pumpkin') return 'didge'; if (b.name === 'jade_block') return 'bit'; if (b.name === 'hay') return 'banjo'; if (b.name === 'shine_stone') return 'pling'; if (b.mat === 'stone' || b.mat === 'deep') return 'bdrum'; if (b.mat === 'sand' || b.mat === 'gravel') return 'snare'; if (b.mat === 'glass') return 'hat'; if (b.mat === 'wood') return 'bass'; return 'koto'; };
export function playNote(w: World, x: number, y: number, z: number) { if (w.get(x, y + 1, z)) return; const n = w.be(x, y, z)?.note || 0; w.game.sound('note_' + NOTE_KIND(w, x, y, z), x + 0.5, y + 0.5, z + 0.5, 2, 2 ** ((n - 12) / 12)); w.game.fx('note', x + 0.5, y + 1.2, z + 0.5, n); }

// ======================== 感圧板 ========================
export function pressPlate(w: World, x: number, y: number, z: number, s: number, timer = false) {
  const id = s >> 4, b = BLOCKS[id], box: AABB = [x + 0.0625, y, z + 0.0625, x + 0.9375, y + 0.25, z + 0.9375];
  const all = w.inBox(box, (e) => !e.ghost), n = b.wood || b.family === 'weightplate' ? all.length : all.filter((e) => e.living).length;
  const v = b.name === 'gold_plate' ? Math.min(15, n) : b.name === 'iron_plate' ? Math.min(15, Math.ceil(n / 10)) : n ? 15 : 0;
  if (v !== (s & 15)) { w.set(x, y, z, (id << 4) | v, 0); notify2(w, x, y, z, 0); if (!v !== !(s & 15)) w.game.sound('click', x + 0.5, y, z + 0.5, 0.3, v ? 0.6 : 0.5); }
  if (v) { if (timer) w.schedule(x, y, z, 10); else w.schedule(x, y, z, 20); }
}
export function detector(w: World, x: number, y: number, z: number, s: number) {
  const on = w.inBox([x + 0.2, y, z + 0.2, x + 0.8, y + 0.8, z + 0.8], (e) => e.cart).length > 0;
  if (on !== !!(s & 8)) { w.set(x, y, z, s ^ 8, 0); notify2(w, x, y, z, 0); }
  if (on) w.schedule(x, y, z, 20);
}
// ======================== レール ========================
// 形ごとの出口 [dx,dz,dy(坂の上なら1)]
export const RAIL_EX: number[][][] = [[[0, -1, 0], [0, 1, 0]], [[-1, 0, 0], [1, 0, 0]], [[1, 0, 1], [-1, 0, 0]], [[-1, 0, 1], [1, 0, 0]], [[0, -1, 1], [0, 1, 0]], [[0, 1, 1], [0, -1, 0]], [[0, 1, 0], [1, 0, 0]], [[0, 1, 0], [-1, 0, 0]], [[0, -1, 0], [-1, 0, 0]], [[0, -1, 0], [1, 0, 0]]];
export const railForm = (s: number) => (s >> 4 === B.rail ? s & 15 : s & 7);
const isRail = (s: number) => SHAPE[s >> 4] === Shape.RAIL;
function railAt(w: World, x: number, y: number, z: number): number { return isRail(w.get(x, y, z)) ? y : isRail(w.get(x, y + 1, z)) ? y + 1 : isRail(w.get(x, y - 1, z)) ? y - 1 : -1; }
function links(w: World, x: number, y: number, z: number, tx: number, tz: number): boolean { // (x,y,z)のレールは(tx,tz)へ向いているか
  return RAIL_EX[railForm(w.get(x, y, z))]?.some((e) => x + e[0] === tx && z + e[1] === tz);
}
const freeEnds = (w: World, x: number, y: number, z: number): number => { let n = 0; for (const e of RAIL_EX[railForm(w.get(x, y, z))] || []) { const a = railAt(w, x + e[0], y + e[2], z + e[1]); if (a >= 0 && links(w, x + e[0], a, z + e[1], x, z)) n++; } return 2 - n; };
/** まわりを見てレールの形を決める */
export function railShape(w: World, x: number, y: number, z: number, id: number, pref: number, placing: boolean): number {
  const ok = [0, 0, 0, 0], up = [false, false, false, false];
  for (let k = 0; k < 4; k++) { const X = x + DX[k + 2], Z = z + DZ[k + 2], a = railAt(w, X, y, Z); if (a < 0) continue; if (links(w, X, a, Z, x, z) || (placing && freeEnds(w, X, a, Z) > 0)) { ok[k] = 1; up[k] = a > y; } }
  const [n, s, l, r] = ok, curve = id === B.rail; let f = -1;
  if ((n || s) && !(l || r)) f = 0; else if ((l || r) && !(n || s)) f = 1;
  else if (curve && s && r && !n && !l) f = 6; else if (curve && s && l && !n && !r) f = 7; else if (curve && n && l && !s && !r) f = 8; else if (curve && n && r && !s && !l) f = 9;
  else if (n || s || l || r) { if (n && s) f = 0; else if (l && r) f = 1; else f = curve ? (s && r ? 6 : s && l ? 7 : n && r ? 9 : 8) : pref; if (curve && n && s && (l || r) && powered(w, x, y, z)) f = l ? 8 : 9; }
  if (f < 0) f = pref;
  if (f === 0) { if (up[0]) f = 4; else if (up[1]) f = 5; } else if (f === 1) { if (up[3]) f = 2; else if (up[2]) f = 3; }
  return f;
}
function railPow(w: World, x: number, y: number, z: number, s: number): boolean {
  if (powered(w, x, y, z)) return true;
  const id = s >> 4;
  for (const dir of [0, 1]) {
    let X = x, Y = y, Z = z, cur = railForm(s), from: [number, number] = null;
    for (let k = 0; k < 8; k++) {
      const ex = RAIL_EX[cur], e = from ? ex.find((q) => !(X + q[0] === from[0] && Z + q[1] === from[1])) : ex[dir]; if (!e) break;
      const a = railAt(w, X + e[0], Y + e[2], Z + e[1]); if (a < 0) break;
      const v = w.get(X + e[0], a, Z + e[1]); if (v >> 4 !== id || !links(w, X + e[0], a, Z + e[1], X, Z)) break;
      from = [X, Z]; X += e[0]; Z += e[1]; Y = a; cur = railForm(v);
      if (powered(w, X, Y, Z)) return true;
    }
  }
  return false;
}
let railBusy = 0;
export function railUpdate(w: World, x: number, y: number, z: number, s: number) {
  const id = s >> 4;
  if (id === B.powered_rail || id === B.activator_rail) {
    const on = railPow(w, x, y, z, s);
    if (on !== !!(s & 8)) { w.set(x, y, z, s ^ 8, 0); if (railBusy < 24) { railBusy++; for (const e of RAIL_EX[railForm(s)]) { const a = railAt(w, x + e[0], y + e[2], z + e[1]); if (a >= 0) { const v = w.get(x + e[0], a, z + e[1]); if (v >> 4 === id) railUpdate(w, x + e[0], a, z + e[1], v); } } railBusy--; } }
  } else if (id === B.rail) { const c = [2, 3, 4, 5].filter((d) => railAt(w, x + DX[d], y, z + DZ[d]) >= 0); if (c.length === 3) { const f = railShape(w, x, y, z, id, s & 15, false); if (f !== (s & 15) && f >= 6) w.set(x, y, z, (id << 4) | f, 0); } }
}
/** レールを置いたとき、となりのレールの向きもそろえる */
export function railPlaced(w: World, x: number, y: number, z: number) {
  for (let d = 2; d < 6; d++) { const X = x + DX[d], Z = z + DZ[d], a = railAt(w, X, y, Z); if (a < 0) continue; const v = w.get(X, a, Z), id = v >> 4; if (!links(w, X, a, Z, x, z) && freeEnds(w, X, a, Z) === 0) continue; const f = railShape(w, X, a, Z, id, railForm(v), true); if (f !== railForm(v)) w.set(X, a, Z, (id << 4) | f | (id === B.rail ? 0 : v & 8), 0); }
}
// ======================== ピストン ========================
const fixed = (w: World, x: number, y: number, z: number, s: number) => { const b = BLOCKS[s >> 4]; return b.push === 2 || b.hard < 0 || (!!b.be && b.be !== 'note' && b.be !== 'comparator' && b.be !== 'pot' && b.be !== 'sign') || (SHAPE[s >> 4] === Shape.PISTON && (s & 8) !== 0) || y < 1 || y > 254 || !w.loaded(x, z); };
const soft = (s: number) => BLOCKS[s >> 4].push === 1 || (REPLACE[s >> 4] === 1 && s !== 0) || (!SOLID[s >> 4] && s !== 0 && SHAPE[s >> 4] !== Shape.RAIL && SHAPE[s >> 4] !== Shape.WIRE && !BLOCKS[s >> 4].be && SHAPE[s >> 4] !== Shape.REPEATER) || SHAPE[s >> 4] === Shape.WIRE;
interface Mv { x: number; y: number; z: number; s: number }
/** 動かすブロックを集める。だめならnull */
function gather(w: World, x: number, y: number, z: number, dir: number, bx: number, by: number, bz: number): { mv: Mv[]; br: Mv[] } {
  const mv: Mv[] = [], br: Mv[] = [], has = new Set<number>();
  const add = (a: number, b: number, c: number, first: boolean): boolean => {
    const k = pk(a, b, c); if (has.has(k)) return true;
    if (a === bx && b === by && c === bz) return !first ? true : false;
    const s = w.get(a, b, c); if (!s) return true;
    if (soft(s)) { if (first) { br.push({ x: a, y: b, z: c, s }); has.add(k); } return true; }
    if (fixed(w, a, b, c, s)) return !first;
    if (mv.length >= 12) return false;
    has.add(k); mv.push({ x: a, y: b, z: c, s });
    if (!add(a + DX[dir], b + DY[dir], c + DZ[dir], true)) return false;
    if (s >> 4 === B.jelly_block) for (let d = 0; d < 6; d++) if (d !== dir) { if (a + DX[d] === bx && b + DY[d] === by && c + DZ[d] === bz) continue; const n = w.get(a + DX[d], b + DY[d], c + DZ[d]); if (n && !soft(n) && !fixed(w, a + DX[d], b + DY[d], c + DZ[d], n)) if (!add(a + DX[d], b + DY[d], c + DZ[d], true)) return false; }
    return true;
  };
  return add(x, y, z, true) ? { mv, br } : null;
}
function move(w: World, g: { mv: Mv[]; br: Mv[] }, dir: number) {
  for (const q of g.br) R.destroy(w, q.x, q.y, q.z);
  const bes = g.mv.map((q) => { const e = w.be(q.x, q.y, q.z); return e ? { ...e } : null; });
  for (const q of g.mv) w.set(q.x, q.y, q.z, 0, 4 | 16);
  g.mv.forEach((q, i) => { const X = q.x + DX[dir], Y = q.y + DY[dir], Z = q.z + DZ[dir]; w.set(X, Y, Z, B.moving_block << 4, 4 | 16); w.setBE({ type: 'moving', x: X, y: Y, z: Z, s: q.s, d: dir, t: 0, be: bes[i] }); });
}
function piston(w: World, x: number, y: number, z: number, s: number) {
  const id = s >> 4, dir = Math.min(5, s & 7), on = powered(w, x, y, z, dir), sticky = id === B.sticky_piston;
  const hx = x + DX[dir], hy = y + DY[dir], hz = z + DZ[dir];
  if (on && !(s & 8)) {
    const f = w.get(hx, hy, hz); let g = { mv: [] as Mv[], br: [] as Mv[] };
    if (hy < 0 || hy > 255 || f >> 4 === B.moving_block) { w.schedule(x, y, z, 2); return; }
    if (f) { g = gather(w, hx, hy, hz, dir, x, y, z); if (!g) return; }
    w.set(x, y, z, s | 8, 0); move(w, g, dir);
    w.set(hx, hy, hz, B.moving_block << 4, 4 | 16); w.setBE({ type: 'moving', x: hx, y: hy, z: hz, s: (B.piston_head << 4) | dir | (sticky ? 8 : 0), d: dir, t: 0 });
    w.game.sound('piston_out', x + 0.5, y + 0.5, z + 0.5, 0.6, 0.9 + Math.random() * 0.2);
    for (const q of g.mv) w.notify(q.x, q.y, q.z);
    w.notify(x, y, z);
  } else if (!on && s & 8) {
    const h = w.get(hx, hy, hz); if (h >> 4 === B.moving_block) { w.schedule(x, y, z, 2); return; }
    w.set(x, y, z, s & ~8, 0);
    if (SHAPE[h >> 4] === Shape.PISTON_HEAD) w.set(hx, hy, hz, 0, 4 | 16);
    w.game.sound('piston_in', x + 0.5, y + 0.5, z + 0.5, 0.6, 0.9 + Math.random() * 0.2);
    if (sticky) {
      const px = hx + DX[dir], py = hy + DY[dir], pz = hz + DZ[dir], t = w.get(px, py, pz);
      if (t && !soft(t) && !fixed(w, px, py, pz, t) && w.get(hx, hy, hz) === 0) { const g = gather(w, px, py, pz, dir ^ 1, x, y, z); if (g) { move(w, g, dir ^ 1); for (const q of g.mv) w.notify(q.x, q.y, q.z); } }
    }
    w.game.fx('piston_back', hx, hy, hz, dir, sticky);
    w.notify(hx, hy, hz); w.notify(x, y, z);
  }
}
/** 動いている途中のブロック */
export function tickMoving(w: World, e: BE) {
  const d = e.d; if (d === undefined) { w.set(e.x, e.y, e.z, 0); return; } e.t += 0.5;
  // 上や前の生き物を押す
  const k = 0.5, off = e.t - 1;
  const bx = e.x + DX[d] * off, by = e.y + DY[d] * off, bz = e.z + DZ[d] * off;
  const jelly = e.s >> 4 === B.jelly_block;
  if (SOLID[e.s >> 4]) for (const q of w.inBox([bx - 0.02, by, bz - 0.02, bx + 1.02, by + 1.1, bz + 1.02])) {
    if (q.ghost) continue;
    if (d === 1 || q.y < by + 0.99) { if (jelly) { q.vx = DX[d] * 0.9 || q.vx; q.vy = d === 1 ? 1 : q.vy; q.vz = DZ[d] * 0.9 || q.vz; } q.shift(DX[d] * k, d === 1 ? Math.max(0, by + 1 - q.y) : DY[d] * k, DZ[d] * k); q.fall = 0; }
    else q.shift(DX[d] * k, 0, DZ[d] * k);
  }
  if (e.t >= 1) {
    if (w.get(e.x, e.y, e.z) >> 4 !== B.moving_block) return;
    let s = e.s; const b = BLOCKS[s >> 4];
    w.set(e.x, e.y, e.z, s, 4);
    if (e.be) w.setBE({ ...e.be, x: e.x, y: e.y, z: e.z });
    if (b.support && !R.canStay(w, e.x, e.y, e.z, s)) R.destroy(w, e.x, e.y, e.z);
    if (s >> 4 === B.observer) w.schedule(e.x, e.y, e.z, 2);
    s = w.get(e.x, e.y, e.z); if (s) neighbor(w, e.x, e.y, e.z, s, e.x, e.y, e.z, 1);
  }
}
export function afterTick(w: World): void {}
void chance; void rint; void WATERY;
