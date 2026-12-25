// 中身のあるブロック(かまど・チェスト・ホッパー・蜂の巣…)
import type { World } from './world';
import type { BE } from './chunk';
import { B, BLOCKS, SHAPE, SOLID, Shape, st } from './blocks';
import { DX, DY, DZ, chance, clamp, rfloat, rint, rrange } from '../core/util';
import { ITEM, Stack, copy, mk, same, maxOf } from '../item/items';
import { Bag, Inv, Pair, fill15, insert } from '../item/inventory';
import { brew, compostOf, isBrewIng, smeltFor } from '../item/recipes';
import { rollLoot } from '../item/loot';
import * as R from './rules';
import * as C from './circuit';

export const SIZE: Record<string, number> = { chest: 27, barrel: 27, furoshiki: 27, dispenser: 9, hopper: 5, furnace: 3, brewing: 5, campfire: 4 };
export function makeBE(type: string, x: number, y: number, z: number, id: number): BE {
  const b: BE = { type, x, y, z };
  if (SIZE[type]) b.items = new Array(SIZE[type]).fill(null);
  switch (type) {
    case 'furnace': b.burn = 0; b.bmax = 0; b.cook = 0; b.xp = 0; break;
    case 'brewing': b.fuel = 0; b.t = 0; break;
    case 'campfire': b.ts = [0, 0, 0, 0]; break;
    case 'spawner': b.mob = b.mob || 'dorobito'; b.delay = 40; break;
    case 'hive': b.bees = []; b.honey = 0; break;
    case 'sign': b.text = ['', '', '', '']; break;
    case 'note': b.note = 0; break;
    case 'beacon': b.lv = 0; b.fx1 = ''; b.fx2 = ''; break;
    case 'comparator': b.out = 0; break;
    case 'command': b.cmd = ''; b.mode = 0; break;
    case 'hopper': b.cd = 0; break;
  }
  void id; return b;
}
/** まだ開けていない宝箱の中身を決める */
export function fillLoot(b: BE) {
  if (!b.loot) return;
  const l = rollLoot(b.loot, b.seed || rint(1e9)), n = b.items.length; delete b.loot; delete b.seed;
  const free = Array.from({ length: n }, (_, i) => i); for (let i = n - 1; i > 0; i--) { const j = rint(i + 1); [free[i], free[j]] = [free[j], free[i]]; }
  l.forEach((s, i) => { if (i < n) b.items[free[i]] = s; });
}
const nameOf = (w: World, b: BE) => BLOCKS[w.get(b.x, b.y, b.z) >> 4].name;
/** BEの中身をInvとして見る */
export function bagOf(w: World, b: BE): Bag {
  if (!b || !b.items) return null;
  if (b._bag) return b._bag;
  fillLoot(b);
  const on = () => { w.dirtyBE(b); C.containerChanged(w, b.x, b.y, b.z); };
  let ok: (i: number, s: Stack) => boolean, take: (i: number) => boolean;
  if (b.type === 'furnace') { ok = (i, s) => (i === 0 ? true : i === 1 ? ITEM[s.i].fuel > 0 || s.i === 'bucket' : false); }
  else if (b.type === 'brewing') { ok = (i, s) => (i < 3 ? /^(potion|splash_potion|linger_potion|glass_bottle)$/.test(s.i) && !b.items[i] : i === 3 ? isBrewIng(s.i) : s.i === 'ember_powder'); }
  else if (b.type === 'furoshiki') ok = (_, s) => s.i !== 'furoshiki';
  return (b._bag = new Bag(b.items, on, ok, take));
}
/** その場所の入れ物。大きいチェストは二つまとめて */
export function invAt(w: World, x: number, y: number, z: number, whole = true): Inv {
  const s = w.get(x, y, z), b = w.be(x, y, z); if (!b || !b.items || b.type === 'campfire') return null;
  if (whole && SHAPE[s >> 4] === Shape.CHEST && (s >> 2) & 3) { const m = R.chestMate(w, x, y, z, s); if (m) { const o = w.be(m[0], m[1], m[2]); if (o) return ((s >> 2) & 3) === 2 ? new Pair(bagOf(w, b), bagOf(w, o)) : new Pair(bagOf(w, o), bagOf(w, b)); } }
  return bagOf(w, b);
}
/** 比較器で読む強さ。入れ物でなければ-1 */
export function fullness(w: World, x: number, y: number, z: number, s: number): number {
  const id = s >> 4, m = s & 15;
  switch (id) { case B.cake: return (7 - (m & 7)) * 2; case B.cauldron: return m & 3; case B.composter: return Math.min(8, m); case B.star_pedestal: return m & 4 ? 15 : 0; }
  const b = w.be(x, y, z); if (!b) { const f = w.game.frameAt?.(w, x, y, z); return f ? f : -1; }
  switch (b.type) { case 'phono': return b.disc ? 1 + (Math.max(0, DISC_IX(b.disc.i)) % 15) : 0; case 'lectern': return b.book ? 1 + Math.floor(((b.page || 0) / Math.max(1, (b.book.x?.pages?.length || 1) - 1)) * 14) : 0; case 'hive': return b.honey || 0; case 'command': return b.last || 0; }
  const v = invAt(w, x, y, z); return v ? fill15(v) : -1;
}
const DISC_IX = (i: string) => ['disc_sakura', 'disc_umi', 'disc_yama', 'disc_yoru', 'disc_matsuri', 'disc_homura', 'disc_hoshi', 'disc_yuki', 'disc_oni'].indexOf(i);

export function beRemoved(w: World, b: BE, old: number) {
  const X = b.x + 0.5, Y = b.y + 0.4, Z = b.z + 0.5, g = w.game;
  if (b.type === 'furoshiki' && b._taken) return;
  if (b.items) { if (b.loot) fillLoot(b); for (const s of b.items) if (s) g.drop(w, X, Y, Z, s, 0.1); b.items.fill(null); }
  if (b.disc) { g.drop(w, X, Y, Z, b.disc); g.stopDisc(b); }
  if (b.book) g.drop(w, X, Y, Z, b.book);
  if (b.type === 'furnace' && b.xp > 0) g.dropXp(w, X, Y, Z, Math.floor(b.xp) + (chance(b.xp % 1) ? 1 : 0));
  if (b.type === 'hive') for (const q of b.bees || []) { const e = g.spawn(w, 'hachi', X, b.y + 1, Z); if (e) e.anger = 400; void q; }
  void old;
}
// ======================== 時間で動くもの ========================
export function tickBE(w: World, b: BE) {
  switch (b.type) {
    case 'furnace': furnace(w, b); return;
    case 'hopper': hopper(w, b); return;
    case 'moving': C.tickMoving(w, b); return;
    case 'brewing': brewing(w, b); return;
    case 'campfire': campfire(w, b); return;
    case 'spawner': spawner(w, b); return;
    case 'hive': hive(w, b); return;
    case 'beacon': if (w.tickN % 80 === (b.x & 63)) beacon(w, b); return;
    case 'phono': if (b.disc && w.tickN % 20 === 0) w.game.fx('note', b.x + 0.5, b.y + 1.2, b.z + 0.5, rint(25)); return;
    case 'command': if (b.mode === 1 && b.cmd && (b.auto || C.powered(w, b.x, b.y, b.z))) w.game.runCommandBlock(w, b.x, b.y, b.z, b); return;
  }
}
function furnace(w: World, b: BE) {
  const it: Stack[] = b.items; if (b.loot) fillLoot(b);
  if (b.burn <= 0 && !it[0] && b.cook <= 0) { return; }
  const nm = nameOf(w, b), fast = nm === 'furnace' ? 1 : 2, was = b.burn > 0;
  if (b.burn > 0) b.burn -= fast === 2 ? 1 : 1;
  const r = it[0] ? smeltFor(it[0].i, nm) : null, out = r && mk(r.out, r.n), can = !!r && (!it[2] || (same(it[2], out) && it[2].n + r.n <= maxOf(out)));
  let ch = false;
  if (b.burn <= 0 && can && it[1]) { const f = ITEM[it[1].i].fuel; if (f > 0) { b.burn = b.bmax = Math.max(1, Math.floor(f / fast)); const ret = it[1].i === 'lava_bucket'; it[1].n--; if (it[1].n <= 0) it[1] = ret ? mk('bucket') : null; ch = true; } }
  if (b.burn > 0 && can) { b.cook += fast; if (b.cook >= 200) { b.cook = 0; if (it[2]) it[2].n += r.n; else it[2] = out; if (it[0].i === 'wet_sponge' && it[1]?.i === 'bucket') it[1] = mk('water_bucket'); it[0].n--; if (it[0].n <= 0) it[0] = null; b.xp += r.xp; ch = true; } }
  else if (b.cook > 0) b.cook = Math.max(0, b.cook - 2);
  const now = b.burn > 0;
  if (now !== was) { const s = w.get(b.x, b.y, b.z); w.set(b.x, b.y, b.z, now ? s | 4 : s & ~4, 4); }
  if (now && chance(0.02)) w.game.sound('fire_crackle', b.x + 0.5, b.y + 0.5, b.z + 0.5, 0.7, 1);
  if (ch) bagOf(w, b).dirty(); else if (w.tickN % 40 === 0) w.dirtyBE(b);
}
function brewing(w: World, b: BE) {
  const it: Stack[] = b.items;
  if (b.fuel <= 0 && it[4]) { b.fuel = 20; it[4].n--; if (it[4].n <= 0) it[4] = null; w.dirtyBE(b); }
  const can = it[3] && [0, 1, 2].some((i) => brew(it[i], it[3].i));
  if (b.t > 0) { b.t--; if (!can || b.ing !== it[3]?.i) b.t = 0; else if (b.t === 0) { const g = it[3].i; for (let i = 0; i < 3; i++) { const o = brew(it[i], g); if (o) it[i] = o; } it[3].n--; if (it[3].n <= 0) it[3] = null; w.game.sound('brew', b.x + 0.5, b.y + 0.5, b.z + 0.5, 1, 1); bagOf(w, b).dirty(); w.game.award('brew'); } }
  else if (can && b.fuel > 0) { b.fuel--; b.t = 400; b.ing = it[3].i; w.dirtyBE(b); }
  const m = (it[0] ? 1 : 0) | (it[1] ? 2 : 0) | (it[2] ? 4 : 0), s = w.get(b.x, b.y, b.z); if ((s & 7) !== m) w.set(b.x, b.y, b.z, (s & ~7) | m, 4);
}
function campfire(w: World, b: BE) {
  const lit = !!(w.get(b.x, b.y, b.z) & 4);
  for (let i = 0; i < 4; i++) { const s: Stack = b.items[i]; if (!s) continue; if (lit) { if (++b.ts[i] >= 600) { const r = smeltFor(s.i, 'campfire'); b.items[i] = null; b.ts[i] = 0; w.game.drop(w, b.x + 0.5, b.y + 0.7, b.z + 0.5, mk(r ? r.out : s.i)); w.dirtyBE(b); } } else if (b.ts[i] > 0) b.ts[i] = Math.max(0, b.ts[i] - 2); }
  if (lit && w.hasSky && chance(0.02) && w.game.rainAt(b.x, b.y + 1, b.z)) { w.set(b.x, b.y, b.z, w.get(b.x, b.y, b.z) & ~4, 4); w.game.sound('fizz', b.x + 0.5, b.y + 0.5, b.z + 0.5, 0.6, 1.5); }
}
function spawner(w: World, b: BE) {
  const g = w.game, p = g.player; if (p.dead || p.mode === 3 || (p.x - b.x - 0.5) ** 2 + (p.y - b.y) ** 2 + (p.z - b.z - 0.5) ** 2 > 256) return;
  if (w.tickN % 4 === 0) g.fx('flame', b.x + rfloat(0, 1), b.y + rfloat(0, 1), b.z + rfloat(0, 1), 1);
  if (b.delay > 0) { b.delay--; return; }
  b.delay = rrange(200, 799);
  if (g.level.diff === 0 || g.level.rules.doMobSpawning === false) return;
  if (w.near(b.x + 0.5, b.y, b.z + 0.5, 9, (e) => e.type === b.mob).length >= 6) return;
  let n = 0;
  for (let k = 0; k < 4; k++) { const x = b.x + rfloat(-4, 4) + 0.5, y = b.y + rrange(-1, 1), z = b.z + rfloat(-4, 4) + 0.5; const e = g.trySpawn(w, b.mob, x, y, z, true); if (e) { n++; g.fx('poof', x, y + 0.5, z, 10); } }
  if (!n) b.delay = 20;
}
function hive(w: World, b: BE) {
  for (let i = b.bees.length - 1; i >= 0; i--) { const q = b.bees[i]; if (--q.t > 0) continue; if (w.game.isNight() || w.game.rainAt(b.x, b.y + 2, b.z)) { q.t = 100; continue; } b.bees.splice(i, 1); if (q.nectar) b.honey = Math.min(5, (b.honey || 0) + 1); const e = w.game.spawn(w, 'hachi', b.x + 0.5, b.y + 1.1, b.z + 0.5); if (e) { e.home = [b.x, b.y, b.z]; e.baby = q.baby || 0; if (q.hp) e.hp = q.hp; } w.dirtyBE(b); }
}
const BASES = () => new Set([B.iron_block, B.gold_block, B.diamond_block, B.jade_block, B.meteor_block]);
let bases: Set<number>;
export function beacon(w: World, b: BE) {
  bases ||= BASES(); let lv = 0;
  if (w.topY(b.x, b.z) <= b.y + 1 || !w.hasSky || clearUp(w, b)) for (let k = 1; k <= 4; k++) { let ok = b.y - k >= 0; for (let i = -k; i <= k && ok; i++) for (let j = -k; j <= k; j++) if (!bases.has(w.get(b.x + i, b.y - k, b.z + j) >> 4)) { ok = false; break; } if (!ok) break; lv = k; }
  if (lv !== b.lv) { if (lv > b.lv) { w.game.sound('beacon_on', b.x + 0.5, b.y + 0.5, b.z + 0.5, 1, 1); w.game.award('beacon'); } b.lv = lv; w.dirtyBE(b); }
  if (!lv || !b.fx1) return;
  const p = w.game.player, r = lv * 10 + 10; if (Math.abs(p.x - b.x) > r || Math.abs(p.z - b.z) > r || p.y < b.y - r) return;
  const t = (9 + lv * 2) * 20; p.addFx(b.fx1, t, lv >= 4 && b.fx2 === b.fx1 ? 1 : 0, true); if (lv >= 4 && b.fx2 && b.fx2 !== b.fx1) p.addFx(b.fx2, t, 0, true);
}
const clearUp = (w: World, b: BE) => { for (let y = b.y + 1; y < 256; y++) { const s = w.get(b.x, y, b.z); if (s && BLOCKS[s >> 4].opaque && s >> 4 !== B.bedrock) return false; } return true; };

// ======================== ホッパー ========================
/** 方向dの面から入れられるマス */
function inSlots(b: BE, d: number): number[] { if (b.type === 'furnace') return d === 1 ? [0] : [1]; if (b.type === 'brewing') return d === 1 ? [3] : [0, 1, 2, 4]; return null; }
function outSlots(b: BE): number[] { if (b.type === 'furnace') return [2, 1]; if (b.type === 'brewing') return b.t > 0 ? [] : [0, 1, 2]; return null; }
function hopper(w: World, b: BE) {
  if (b.cd > 0) { b.cd--; return; }
  const s = w.get(b.x, b.y, b.z); if (s & 8) return; const d = Math.min(5, s & 7), me = bagOf(w, b); let act = false;
  if (b.items.some((q: Stack) => q)) act = pushOut(w, b, me, b.x + DX[d], b.y + DY[d], b.z + DZ[d], d ^ 1) || act;
  if (b.items.some((q: Stack) => !q || q.n < maxOf(q))) act = pullIn(w, me, b.x, b.y + 1, b.z) || act;
  if (act) b.cd = 7;
}
function pushOut(w: World, b: BE, me: Bag, x: number, y: number, z: number, side: number): boolean {
  const t = w.be(x, y, z), id = w.get(x, y, z) >> 4;
  if (id === B.composter && side === 1) { const m = w.get(x, y, z) & 15; if (m < 7) for (let i = 0; i < 5; i++) { const s = me.get(i); if (s && compostOf(s.i)) { composter(w, x, y, z, s.i); s.n--; me.set(i, s); return true; } } return false; }
  let inv = invAt(w, x, y, z), sl = t ? inSlots(t, side) : null;
  if (!inv) { const c = w.inBox([x, y, z, x + 1, y + 1, z + 1], (e: any) => e.bag)[0] as any; if (c) inv = c.bag; sl = null; }
  if (!inv) return false;
  for (let i = 0; i < me.size; i++) { const s = me.get(i); if (!s) continue; if (!insert(inv, copy(s, 1), sl)) { s.n--; me.set(i, s); return true; } }
  return false;
}
export function pullIn(w: World, me: Inv, x: number, y: number, z: number): boolean {
  const id = w.get(x, y, z) >> 4;
  if (id === B.composter) { if ((w.get(x, y, z) & 15) === 8 && !insert(me, mk('bone_meal'))) { w.set(x, y, z, id << 4); return true; } return false; }
  let inv = invAt(w, x, y, z), sl: number[] = null; if (inv) sl = outSlots(w.be(x, y, z)); else { const c = w.inBox([x, y, z, x + 1, y + 1, z + 1], (e: any) => e.bag && e.bag !== me)[0] as any; if (c) inv = c.bag; }
  if (inv) { for (const i of sl || Array.from({ length: inv.size }, (_, k) => k)) { const s = inv.get(i); if (!s || (inv.take && !inv.take(i)) || (sl && i === 1 && s.i !== 'bucket')) continue; if (!insert(me, copy(s, 1))) { s.n--; inv.set(i, s.n > 0 ? s : null); return true; } } return false; }
  if (SOLID[id] && BLOCKS[id].opaque) return false;
  for (const e of w.inBox([x, y - 0.4, z, x + 1, y + 1, z + 1], (q) => q.type === 'item') as any[]) { const r = insert(me, e.s); if (!r) { e.dead = true; return true; } if (r.n < e.s.n) { e.s = r; return true; } }
  return false;
}
export function composter(w: World, x: number, y: number, z: number, item: string): boolean {
  const s = w.get(x, y, z), m = s & 15; if (m >= 7) return false; const c = compostOf(item); if (!c) return false;
  if ((m === 0 && c > 0) || chance(c)) { w.set(x, y, z, s + 1, 0); w.game.sound('compost', x + 0.5, y + 0.5, z + 0.5, 0.8, 1 + m * 0.05); if (m + 1 === 7) w.schedule(x, y, z, 20); } else w.game.sound('compost', x + 0.5, y + 0.5, z + 0.5, 0.5, 0.8);
  w.game.fx('grow', x + 0.5, y + 0.9, z + 0.5, 4); C.containerChanged(w, x, y, z); return true;
}
// ======================== 発射装置 ========================
export function runDispenser(w: World, x: number, y: number, z: number, s: number) {
  const b = w.be(x, y, z); if (!b) return; const bag = bagOf(w, b), d = Math.min(5, s & 7), g = w.game;
  const has: number[] = []; for (let i = 0; i < 9; i++) if (bag.get(i)) has.push(i);
  const X = x + DX[d], Y = y + DY[d], Z = z + DZ[d];
  if (!has.length) { g.sound('click', x + 0.5, y + 0.5, z + 0.5, 0.6, 1.2); return; }
  const i = has[rint(has.length)], it = bag.get(i), use = () => { it.n--; bag.set(i, it); };
  g.fx('smoke', x + 0.5 + DX[d] * 0.7, y + 0.5 + DY[d] * 0.7, z + 0.5 + DZ[d] * 0.7, 4);
  if (s >> 4 === B.dropper) { const inv = invAt(w, X, Y, Z); if (inv) { const t = w.be(X, Y, Z); if (!insert(inv, copy(it, 1), inSlots(t, d ^ 1))) { use(); } g.sound('click', x + 0.5, y + 0.5, z + 0.5, 0.6, 1); return; } }
  else if (g.dispense(w, x, y, z, d, it, (r?: Stack) => { use(); if (r) { const l = insert(bag, r); if (l) g.drop(w, X + 0.5, Y + 0.3, Z + 0.5, l); } })) { g.sound('launch', x + 0.5, y + 0.5, z + 0.5, 0.7, 1); return; }
  const e = g.drop(w, x + 0.5 + DX[d] * 0.75, y + 0.35 + DY[d] * 0.75, z + 0.5 + DZ[d] * 0.75, copy(it, 1), 0); if (e) { const k = 0.2 + Math.random() * 0.1; e.vx = DX[d] * k + rfloat(-0.04, 0.04); e.vy = 0.2 + DY[d] * k; e.vz = DZ[d] * k + rfloat(-0.04, 0.04); }
  use(); g.sound('click', x + 0.5, y + 0.5, z + 0.5, 0.6, 1);
}
void clamp; void st;
