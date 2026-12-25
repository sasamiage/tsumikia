// 右クリック(使う)の処理: ブロックを動かす・アイテムを使う
import { B, BLOCKS, POT_PLANTS, SHAPE, SOLID, Shape, Tool, WATERY, byName, st } from '../world/blocks';
import { DX, DY, DZ, chance, clamp, rfloat, rint } from '../core/util';
import { ITEM, POTIONS, Stack, blockOf, copy, elv, maxOf, mk } from '../item/items';
import { composter, makeBE } from '../world/blockents';
import { bonemeal, canReplace, canStay, destroy, setFire } from '../world/rules';
import * as C from '../world/circuit';
import { smeltFor } from '../item/recipes';
import { insert } from '../item/inventory';
import { PED } from '../world/structures';
import { placeBlock } from './place';
import type { Hit, World } from '../world/world';
import type { Player } from '../entity/player';
import type { Entity } from '../entity/entity';

const OPEN: Record<string, string> = { crafting_table: 'craft', furnace: 'furnace', blast_furnace: 'furnace', smoker: 'furnace', chest: 'chest', trapped_chest: 'chest', barrel: 'chest', furoshiki: 'chest', warp_chest: 'warp', dispenser: 'dispenser', dropper: 'dispenser', hopper: 'hopper', brewing_stand: 'brewing', enchanting_table: 'enchant', anvil: 'anvil', grindstone: 'grind', smithing_table: 'smith', stonecutter: 'cut', loom: 'weave', cartography: 'mapping', prayer_light: 'beacon', command_block: 'command' };
/** ブロックをさわる。何か起きたらtrue */
export function activate(p: Player, h: Hit, hand: number): boolean {
  const w = p.w, g = w.game, { x, y, z } = h, s = w.get(x, y, z), id = s >> 4, m = s & 15, b = BLOCKS[id], it = p.handStack(hand), t = it && ITEM[it.i], C5: [number, number, number] = [x + 0.5, y + 0.5, z + 0.5];
  if (b.be && !w.be(x, y, z)) { const q = makeBE(b.be, x, y, z, id); if (q) w.setBE(q); } // 中身の記録が無いときは作り直す
  if (p.spectator) { if (b.be && ['chest', 'barrel', 'furoshiki', 'hopper', 'dispenser'].includes(b.be)) { g.open('chest', x, y, z); return true; } return false; }
  const snd = (n: string, v = 0.8, q = 1) => g.sound(n, ...C5, v, q);
  switch (b.shape) {
    case Shape.DOOR: { if (b.name === 'iron_door') return false; const lo = m & 8 ? y - 1 : y, L = w.get(x, lo, z); w.set(x, lo, z, L ^ 4, 0); w.touch(x, lo + 1, z); snd(L & 4 ? 'door_close' : 'door_open', 0.8, b.name === 'shoji_door' ? 1.4 : 1); return true; }
    case Shape.GATE: { let q = m ^ 4; if (q & 4) { const f = Math.abs(Math.sin(p.yaw)) > 0.7 ? (Math.sin(p.yaw) > 0 ? 2 : 3) : Math.cos(p.yaw) > 0 ? 0 : 1; if (f >> 1 === (m & 3) >> 1) q = (q & ~3) | f; } w.set(x, y, z, (id << 4) | q, 0); snd(q & 4 ? 'door_open' : 'door_close', 0.8, 1.2); return true; }
    case Shape.TRAPDOOR: if (b.name === 'iron_trapdoor') return false; w.set(x, y, z, s ^ 8, 0); snd(m & 8 ? 'door_close' : 'door_open', 0.8, 1.1); return true;
    case Shape.LEVER: w.set(x, y, z, s ^ 8, 0); C.notify2(w, x, y, z, m & 7); w.notify(x, y, z); snd('click', 0.4, m & 8 ? 0.5 : 0.6); return true;
    case Shape.BUTTON: if (!(m & 8)) { w.set(x, y, z, s | 8, 0); C.notify2(w, x, y, z, m & 7); w.schedule(x, y, z, b.wood ? 30 : 20); snd('click', 0.4, 0.6); } return true;
    case Shape.REPEATER: w.set(x, y, z, (id << 4) | (m & 3) | ((((m >> 2) + 1) & 3) << 2), 0); snd('click', 0.3, 0.55); return true;
    case Shape.COMPARATOR: w.set(x, y, z, s ^ 4, 0); w.schedule(x, y, z, 2); snd('click', 0.3, m & 4 ? 0.5 : 0.55); return true;
    case Shape.SENSOR: { const n = b.name === 'daylight_sensor' ? 'night_sensor' : 'daylight_sensor'; w.set(x, y, z, st(n)); snd('click', 0.3, 0.6); return true; }
    case Shape.BED: return sleep(p, x, y, z, s);
    case Shape.CAKE: if (p.food < 20 || p.creative) { p.feed(2, 0.4); snd('eat', 0.6); p.swing(); if (m >= 6) destroy(w, x, y, z, { drop: false, fx: false }); else w.set(x, y, z, s + 1); return true; } return false;
    case Shape.CAULDRON: return cauldron(p, x, y, z, s, it, hand);
    case Shape.POT: { if (m) { if (it && POT_PLANTS.includes(it.i)) return true; p.give(mk(POT_PLANTS[m])); w.set(x, y, z, id << 4, 0); return true; } const k = it ? POT_PLANTS.indexOf(it.i) : -1; if (k > 0) { w.set(x, y, z, (id << 4) | k, 0); p.consume(hand); g.blockSound(w, 'place', st(it.i), x, y, z); return true; } return false; }
    case Shape.CAMPFIRE: {
      const e = w.be(x, y, z);
      if (it && e && m & 4 && smeltFor(it.i, 'campfire')) { const k = e.items.findIndex((q: Stack) => !q); if (k >= 0) { e.items[k] = copy(it, 1); e.ts[k] = 0; p.consume(hand); w.dirtyBE(e); snd('place_wood', 0.5); p.swing(); return true; } return false; }
      if (t && t.tool === Tool.SHOVEL && m & 4) { w.set(x, y, z, s & ~4, 4); snd('fizz'); p.wearHand(hand); return true; }
      return false;
    }
    case Shape.CANDLE: if (!it && m & 4) { w.set(x, y, z, s & ~4, 0); snd('fizz', 0.3, 1.5); return true; } return false;
    case Shape.BERRY: if (m >= 2 && !(it?.i === 'bone_meal' && m < 3)) { p.give(mk('berries', m === 3 ? 2 + rint(2) : 1 + rint(2))); w.set(x, y, z, (id << 4) | 1, 0); snd('pick', 0.8); p.swing(); return true; } return false;
    case Shape.BELL: g.ring(w, x, y, z); p.swing(); return true;
    case Shape.SIGN: case Shape.WALL_SIGN: { const e = w.be(x, y, z); if (!e) return false; if (t?.use === 'dye' && t.color >= 0) { e.color = t.color; p.consume(hand); w.dirtyBE(e); w.touch(x, y, z); return true; } if (it?.i === 'honeycomb') { e.wax = 1; p.consume(hand); w.dirtyBE(e); return true; } if (e.wax || (e.cmd && !p.creative)) return false; g.editSign(x, y, z); return true; }
    case Shape.COMPOSTER: if (m === 8) { g.drop(w, x + 0.5, y + 1.1, z + 0.5, mk('bone_meal')); w.set(x, y, z, id << 4, 0); C.containerChanged(w, x, y, z); snd('compost', 1, 1.3); return true; } if (it && composter(w, x, y, z, it.i)) { p.consume(hand); p.swing(); return true; } return false;
    case Shape.STAR_PEDESTAL: if (it?.i === 'star_eye' && !(m & 4)) { w.set(x, y, z, s | 4, 0); p.consume(hand); snd('eye_set', 1); g.fx('eye', x + 0.5, y + 1, z + 0.5, 16); starFrame(w, x, y, z); p.swing(); return true; } return false;
  }
  if (OPEN[b.name]) {
    if ((b.name === 'chest' || b.name === 'trapped_chest' || b.name === 'warp_chest') && SOLID[w.get(x, y + 1, z) >> 4] && BLOCKS[w.get(x, y + 1, z) >> 4].opaque) return true;
    if (b.name === 'command_block' && !p.creative) return false;
    g.open(OPEN[b.name], x, y, z); p.stat('opened'); return true;
  }
  switch (b.name) {
    case 'note_block': { const e = w.be(x, y, z); if (e) { e.note = ((e.note || 0) + 1) % 25; w.dirtyBE(e); C.playNote(w, x, y, z); } return true; }
    case 'phonograph': { const e = w.be(x, y, z); if (!e) return false; if (e.disc) { g.drop(w, x + 0.5, y + 1.1, z + 0.5, e.disc); g.stopDisc(e); e.disc = null; w.dirtyBE(e); C.containerChanged(w, x, y, z); return true; } if (it?.i.startsWith('disc_')) { e.disc = copy(it, 1); p.consume(hand); g.playDisc(e); w.dirtyBE(e); C.containerChanged(w, x, y, z); g.award('disc'); return true; } return false; }
    case 'lectern': { const e = w.be(x, y, z); if (!e) return false; if (!e.book) { if (it && (it.i === 'written_book' || it.i === 'book_quill')) { e.book = copy(it, 1); e.page = 0; p.consume(hand); w.dirtyBE(e); snd('page'); return true; } return false; } if (p.sneak) { p.give(e.book); e.book = null; w.dirtyBE(e); return true; } g.openBook(e.book, null, (k: number) => { e.page = k; C.containerChanged(w, x, y, z); }); return true; }
    case 'magatama_altar': { if (it?.i === 'amazake') { if (!g.isNight()) { g.toast('夜になってからお供えしよう'); return true; } if (w.dim !== 0) { g.toast('ここでは何も起こらない'); return true; } p.consume(hand, 1, 'glass_bottle'); g.summonYamata(w, x, y, z); return true; } g.toast('甘酒を夜にお供えすると、大蛇があらわれるという…'); return true; }
    case 'whale_egg': g.eggHop(w, x, y, z); return true;
    case 'firefly_vine': if (m & 1) { p.give(mk('berries', 1 + rint(2))); w.set(x, y, z, s & ~1, 0); snd('pick', 0.8); return true; } return false;
    case 'hive': { const e = w.be(x, y, z); if (!e) return false; if ((e.honey || 0) >= 5 && it) { if (it.i === 'shears') { g.drop(w, x + 0.5, y + 1, z + 0.5, mk('honeycomb', 3)); p.wearHand(hand); } else if (it.i === 'glass_bottle') p.consume(hand, 1, 'honey_bottle'); else return false; e.honey = 0; w.dirtyBE(e); snd('shear'); g.award('honey'); if (!p.nearCampfire(x, y, z)) g.angerBees(w, x, y, z, p); return true; } return false; }
    case 'pumpkin': if (it?.i === 'shears') { w.set(x, y, z, st('carved_pumpkin', h.face > 1 ? h.face - 2 : 1)); g.drop(w, x + 0.5 + DX[h.face] * 0.7, y + 0.5, z + 0.5 + DZ[h.face] * 0.7, mk('pumpkin_seeds', 4)); snd('shear'); p.wearHand(hand); return true; } return false;
  }
  return false;
}
function sleep(p: Player, x: number, y: number, z: number, s: number): boolean {
  const w = p.w, g = w.game; let m = s & 15;
  if (w.dim !== 0) { destroy(w, x, y, z, { drop: false }); g.explode(w, x + 0.5, y + 0.5, z + 0.5, 5, { fire: true }); return true; }
  if (!(m & 8)) { const d = (m & 3) + 2; x += DX[d]; z += DZ[d]; const o = w.get(x, y, z); if (o >> 4 !== s >> 4) return true; m = o & 15; s = o; }
  if (!p.spawn || p.spawn.x !== x || p.spawn.z !== z || p.spawn.y !== y || p.spawn.dim !== w.dim) { p.spawn = { x, y, z, dim: w.dim }; g.toast('ここを帰る場所にした'); }
  if (p.dist({ x: x + 0.5, y, z: z + 0.5 }) > 4) { g.toast('寝床が遠すぎる'); return true; }
  if (!g.isNight() && !(w.game.level.thunder > 0)) { g.toast('夜か、かみなりのときだけ眠れる'); return true; }
  if (!p.creative && w.near(x + 0.5, y, z + 0.5, 9, (e: any) => e.hostile && !e.dead && Math.abs(e.y - y) < 5).length) { g.toast('近くに敵がいて眠れない'); return true; }
  if (p.ride) p.dismount(); w.set(x, y, z, s | 4, 0); p.bed = [x, y, z]; p.sleepT = 0; const f = m & 3; p.put(x + 0.5, y + 0.57, z + 0.5); p.yaw = [0, Math.PI, Math.PI / 2, -Math.PI / 2][f] + Math.PI; p.pitch = 0.4; p.vx = p.vy = p.vz = 0; g.award('sleep'); return true;
}
function cauldron(p: Player, x: number, y: number, z: number, s: number, it: Stack, hand: number): boolean {
  const w = p.w, g = w.game, m = s & 15, n = m & 3, lava = m >> 2 === 1, set = (k: number) => { w.set(x, y, z, (B.cauldron << 4) | k, 0); C.containerChanged(w, x, y, z); }; if (!it) return false;
  const fill = () => g.sound('bucket_fill', x + 0.5, y + 0.5, z + 0.5, 0.8, 1), pour = () => g.sound('bucket_empty', x + 0.5, y + 0.5, z + 0.5, 0.8, 1);
  if (it.i === 'water_bucket' && !lava) { if (n < 3) { set(3); p.consume(hand, 1, 'bucket'); pour(); } return true; }
  if (it.i === 'lava_bucket' && !n) { set(3 | 4); p.consume(hand, 1, 'bucket'); pour(); return true; }
  if (it.i === 'bucket' && n === 3) { set(0); p.consume(hand, 1, lava ? 'lava_bucket' : 'water_bucket'); if (p.creative) p.give(mk(lava ? 'lava_bucket' : 'water_bucket')); fill(); return true; }
  if (lava) return false;
  if (it.i === 'glass_bottle' && n) { set(n - 1); p.consume(hand); p.give({ i: 'potion', n: 1, x: 'water' }); fill(); return true; }
  if (it.i === 'potion' && it.x === 'water' && n < 3) { set(n + 1); p.consume(hand, 1, 'glass_bottle'); pour(); return true; }
  if (n && it.x?.col !== undefined && (it.i.startsWith('leather_') || it.i === 'furoshiki')) { set(n - 1); const q = copy(it, 1); delete q.x.col; if (!Object.keys(q.x).length) delete q.x; p.setHand(hand, q); g.sound('splash', x + 0.5, y + 0.5, z + 0.5, 0.4, 1.2); return true; }
  return false;
}
/** 台座がそろったら門を開く */
export function starFrame(w: World, x: number, y: number, z: number) {
  for (const [a, c] of PED as any) { const cx = x - a, cz = z - c; if ((PED as any).every(([i, k]: number[]) => { const s = w.get(cx + i, y, cz + k); return s >> 4 === B.star_pedestal && s & 4; })) { for (let i = -2; i <= 1; i++) for (let k = -2; k <= 1; k++) w.set(cx + i, y, cz + k, B.star_gate << 4, 0); w.game.sound('star_gate', cx, y, cz, 3, 1); w.game.award('star_gate'); return; } }
}

// ======================== アイテムを使う ========================
const start = (p: Player, hand: number, max: number) => { p.using = { hand, t: max, max, i: p.handStack(hand).i }; };
/** ブロックに向かってアイテムを使う */
export function useOnBlock(p: Player, h: Hit, hand: number): boolean {
  const w = p.w, g = w.game, s = p.handStack(hand); if (!s) return false;
  const t = ITEM[s.i], { x, y, z, face } = h, v = w.get(x, y, z), id = v >> 4, b = BLOCKS[id], ax = x + DX[face], ay = y + DY[face], az = z + DZ[face];
  if (!p.canEdit(x, y, z)) return false;
  const snd = (n: string, q = 1, vol = 0.9) => g.sound(n, x + 0.5, y + 0.5, z + 0.5, vol, q);
  switch (t.use) {
    case 'wire': return placeBlock(p, h, s, hand, B.thunder_wire);
    case 'bonemeal': { let ok = bonemeal(w, x, y, z); if (!ok && w.get(ax, ay, az) >> 4 === B.water) ok = bonemeal(w, ax, ay, az); if (ok) { g.fx('grow', x + 0.5, y + 0.6, z + 0.5, 14); p.consume(hand); p.swing(); snd('bonemeal'); return true; } return false; }
    case 'plant': {
      const n = t.x as string, B0 = B[n]; if (n === 'rice') { let py = y + 1; if (WATERY[id]) py = y; const o = w.get(x, py, z); if (o === st('water') && canStay(w, x, py, z, B0 << 4)) { w.set(x, py, z, B0 << 4); g.blockSound(w, 'place', st('wheat'), x, py, z); p.consume(hand); p.swing(); return true; } return false; }
      if (n === 'berry_bush') { if (face === 1 && w.get(x, y + 1, z) === 0 && canStay(w, x, y + 1, z, B0 << 4)) return placeBlock(p, h, s, hand, B0); return false; }
      if (id === B.farmland && face === 1 && w.get(x, y + 1, z) === 0) { w.set(x, y + 1, z, B0 << 4); g.blockSound(w, 'place', B0 << 4, x, y, z); p.consume(hand); p.swing(); g.award('farm'); return true; } return false;
    }
    case 'axe': { if (b.family === 'log' && !b.name.startsWith('stripped_') && byName['stripped_' + b.name]) { w.set(x, y, z, st('stripped_' + b.name, v & 15), 0); snd('strip'); p.wearHand(hand); p.swing(); return true; } return false; }
    case 'shovel': { if (face !== 0 && (id === B.grass || id === B.dirt || id === B.podzol || id === B.coarse_dirt || id === B.mycelium) && w.get(x, y + 1, z) === 0) { w.set(x, y, z, st('dirt_path')); snd('dig_grass'); p.wearHand(hand); p.swing(); return true; } return false; }
    case 'hoe': { if (face !== 0 && (id === B.grass || id === B.dirt || id === B.dirt_path || id === B.coarse_dirt) && w.get(x, y + 1, z) === 0) { w.set(x, y, z, id === B.coarse_dirt ? st('dirt') : st('farmland')); snd('dig_gravel'); p.wearHand(hand); p.swing(); return true; } return false; }
    case 'shears': return false;
    case 'ignite': {
      if (id === B.powder_keg) { C.ignite(w, x, y, z, p); fired(p, s, hand); return true; }
      if (b.shape === Shape.CANDLE && !(v & 4)) { w.set(x, y, z, v | 4, 0); snd('ignite'); fired(p, s, hand); return true; }
      if (id === B.campfire && !(v & 4)) { w.set(x, y, z, v | 4, 4); snd('ignite'); fired(p, s, hand); return true; }
      if (setFire(w, ax, ay, az)) { g.sound(s.i === 'fire_charge' ? 'fireball' : 'ignite', ax + 0.5, ay + 0.5, az + 0.5, 1, 1); fired(p, s, hand); return true; } return false;
    }
    case 'wax': return false;
    case 'star_eye': return false;
    case 'star_crystal': { if ((id === B.obsidian || id === B.bedrock) && face === 1 && w.get(x, y + 1, z) === 0) { const e = g.spawn(w, 'star_crystal', x + 0.5, y + 1, z + 0.5); if (e) { p.consume(hand); g.crystalPlaced(w, x, y + 1, z); } return true; } return false; }
    case 'cart': { if (b.shape !== Shape.RAIL) return false; const e = g.spawn(w, s.i, x + 0.5, y + 0.1, z + 0.5); if (e) { e.nm = s.nm || ''; p.consume(hand); snd('place_metal'); } return true; }
    case 'armor_stand': { const X = ax, Y = face === 1 ? y + 1 : ay, Z = az; if (w.get(X, Y, Z) !== 0 || w.hits([X + 0.2, Y + 0.01, Z + 0.2, X + 0.8, Y + 1.9, Z + 0.8])) return false; const e = g.spawn(w, 'armor_stand', X + 0.5, Y, Z + 0.5); if (e) { e.yaw = e.pyaw = p.yaw + Math.PI; p.consume(hand); snd('place_wood'); } return true; }
    case 'frame': case 'painting': { if (t.use === 'painting' && face < 2) return false; if (!b.opaque && !SOLID[id]) return false; if (w.inBox([ax, ay, az, ax + 1, ay + 1, az + 1], (e) => e.type === 'item_frame' || e.type === 'painting').length) return false; if (!canReplace(w.get(ax, ay, az))) return false; const e = g.spawn(w, s.i, ax + 0.5, ay, az + 0.5, { d: face }); if (e) { if (e.fit && !e.fit()) { e.dead = true; return false; } p.consume(hand); snd('place_wood'); } return true; }
    case 'spawn_egg': { if (id === B.spawner) { const e = w.be(x, y, z); if (e) { e.mob = t.x; w.dirtyBE(e); p.consume(hand); return true; } } const e = g.spawn(w, t.x, ax + 0.5, face === 1 ? h.hy : ay, az + 0.5); if (e) { e.yaw = Math.random() * 6.28; if (s.nm) { e.nm = s.nm; e.keep = true; } p.consume(hand); p.swing(); } return true; }
    case 'firework': if (!p.glide) { g.firework(w, h.hx + DX[face] * 0.15, h.hy + DY[face] * 0.15, h.hz + DZ[face] * 0.15, s); p.consume(hand); return true; } return false;
    case 'lead': { if (b.shape === Shape.FENCE) { return g.tieLeads(p, x, y, z); } return false; }
    case 'bottle': case 'bucket': case 'boat': return false;
  }
  if (t.block >= 0) return placeBlock(p, h, s, hand);
  return false;
}
function fired(p: Player, s: Stack, hand: number) { if (s.i === 'fire_charge') p.consume(hand); else p.wearHand(hand); p.swing(); }
/** 空中で(またはブロックに効かなかったとき)アイテムを使う */
export function useItem(p: Player, hand: number): boolean {
  const w = p.w, g = w.game, s = p.handStack(hand); if (!s) return false; const t = ITEM[s.i];
  if (p.cool.has(s.i)) return false;
  const [lx, ly, lz] = p.look(), eye: [number, number, number] = [p.x, p.ey, p.z], ray = (fluid: number) => w.ray(...eye, lx, ly, lz, p.reach(), 2 as any, fluid);
  const food = t.food;
  if (t.block >= 0 && BLOCKS[t.block].support === 'water') { const h = ray(1); if (h?.fluid && w.get(h.x, h.y + 1, h.z) === 0) { w.set(h.x, h.y + 1, h.z, t.block << 4); g.blockSound(w, 'place', t.block << 4, h.x, h.y + 1, h.z); p.consume(hand); p.swing(); return true; } return false; }
  switch (t.use) {
    case 'plant': if (t.x === 'rice') { const h = ray(1); if (h?.fluid) return useOnBlock(p, h, hand); } break;
    case 'throw': g.throwItem(p, s, hand); return true;
    case 'bow': { if (!p.creative && !hasArrow(p)) return false; start(p, hand, 72000); return true; }
    case 'crossbow': { if (s.x?.loaded) { g.fireCrossbow(p, s, hand); return true; } if (!p.creative && !hasArrow(p)) return false; start(p, hand, Math.max(5, 25 - 5 * elv(s, 'quick_charge'))); g.sound('cb_load', ...eye, 0.6, 1); return true; }
    case 'trident': if (elv(s, 'riptide') && !p.wet && !g.rainAt(Math.floor(p.x), Math.floor(p.y + 1), Math.floor(p.z))) return false; if ((s.d || 0) >= t.dur - 1) return false; start(p, hand, 72000); return true;
    case 'kusanagi': g.windBlade(p); p.setCool(s.i, 30); p.wearHand(hand); return true;
    case 'shield': if (p.cool.has('shield')) return false; start(p, hand, 72000); return true;
    case 'spyglass': start(p, hand, 1200); g.sound('spyglass', ...eye, 0.5, 1); return true;
    case 'potion': case 'milk': start(p, hand, 32); return true;
    case 'bottle': { const h = ray(1); if (h?.fluid && (h.s >> 4 === B.water || WATERY[h.s >> 4])) { p.consume(hand); p.give({ i: 'potion', n: 1, x: 'water' }); g.sound('bucket_fill', ...eye, 0.7, 1.3); p.swing(); return true; } const c = w.near(p.x, p.y, p.z, 4, (e) => e.type === 'cloud' && (e as any).breath)[0]; if (c) { (c as any).dead = true; p.consume(hand); p.give(mk('star_breath')); return true; } return false; }
    case 'bucket': return bucket(p, s, hand, ray);
    case 'boat': { const h = ray(2); if (!h) return false; const [w0, ch] = String(t.x).split(':'); const e = g.spawn(w, 'boat', h.hx, h.hy + (h.fluid ? 0 : 0.01), h.hz, { wood: w0, chest: !!ch }); if (!e) return false; if (w.hits([h.hx - 0.65, h.hy + 0.05, h.hz - 0.65, h.hx + 0.65, h.hy + 0.6, h.hz + 0.65])) { e.dead = true; return false; } e.yaw = e.pyaw = p.yaw; p.consume(hand); p.swing(); g.sound('place_wood', h.hx, h.hy, h.hz, 0.8, 1); return true; }
    case 'fish': g.castRod(p, s, hand); return true;
    case 'carrot_rod': { const m: any = p.ride; if (m && (m.type === 'uribo' || m.type === 'magame') && m.boostT <= 0) { m.boostT = 60 + Math.floor(Math.random() * 80); p.wearHand(hand, 3); p.swing(); m.say?.('eat', 0.6); return true; } return false; }
    case 'map': g.useMap(p, s, hand); return true;
    case 'book': g.openBook(s, s.i === 'book_quill' ? hand : null); return true;
    case 'star_eye': g.throwEye(p, hand); return true;
    case 'firework': if (p.glide) { g.boost(p, s); p.consume(hand); return true; } return false;
    case 'warp_fruit': start(p, hand, 32); return true;
    case 'ignite': return false;
  }
  if (t.slot >= 0 && (t.def > 0 || s.i === 'tengu_wings' || s.i === 'kappa_dish')) { const k = 2 + t.slot, o = p.eq[k]; if (o && elv(o, 'binding')) return false; p.setEq(k, copy(s, 1)); if (s.n > 1) { s.n--; if (o) p.give(o); } else p.setHand(hand, o); g.sound('equip', ...eye, 0.8, 1); return true; }
  if (food && (p.food < 20 || food.any || p.creative)) { start(p, hand, food.t || 32); return true; }
  return false;
}
export const hasArrow = (p: Player): Stack => { for (const s of [p.eq[1], p.hand, ...p.inv]) if (s && (s.i === 'arrow' || s.i === 'glow_arrow' || s.i === 'tipped_arrow')) return s; return null; };
function bucket(p: Player, s: Stack, hand: number, ray: (f: number) => Hit): boolean {
  const w = p.w, g = w.game, x = ITEM[s.i].x as string;
  if (!x) {
    const sn = ray(0); if (sn && sn.s >> 4 === B.fresh_snow) { w.set(sn.x, sn.y, sn.z, 0); if (p.creative) { if (!p.count('snow_bucket')) p.give(mk('snow_bucket')); } else p.consume(hand, 1, 'snow_bucket'); g.sound('bucket_fill', sn.hx, sn.hy, sn.hz, 0.7, 1.4); g.fx('snowfx', sn.x + 0.5, sn.y + 0.8, sn.z + 0.5, 8); p.swing(); return true; }
    const h = ray(1); if (!h || !h.fluid) return false; const id = h.s >> 4, fish = w.inBox([h.x - 1, h.y - 1, h.z - 1, h.x + 2, h.y + 2, h.z + 2], (e) => ['aji', 'sake', 'fugu', 'kingyo', 'maguro'].includes(e.type) && false); void fish;
    if (id === B.water || id === B.lava) w.set(h.x, h.y, h.z, 0); else if (WATERY[id]) { destroy(w, h.x, h.y, h.z); w.set(h.x, h.y, h.z, 0); }
    const n = id === B.lava ? 'lava_bucket' : 'water_bucket'; if (p.creative) { if (!p.count(n)) p.give(mk(n)); } else p.consume(hand, 1, n); g.sound(id === B.lava ? 'bucket_lava' : 'bucket_fill', h.hx, h.hy, h.hz, 0.9, 1); p.swing(); return true;
  }
  const h = ray(0); if (!h) return false; const [liq, fish] = x.split(':'); let X = h.x, Y = h.y, Z = h.z; const v = w.get(X, Y, Z);
  if (v >> 4 === B.cauldron && !p.sneak) return false;
  if (!canReplace(v) || v >> 4 === B.snow) { X += DX[h.face]; Y += DY[h.face]; Z += DZ[h.face]; }
  const o = w.get(X, Y, Z); if ((!canReplace(o) && o && SOLID[o >> 4]) || Y > 255) return false;
  if (w.dim === 1 && liq === 'water') { g.sound('fizz', X + 0.5, Y + 0.5, Z + 0.5, 0.8, 2); g.fx('smoke', X + 0.5, Y + 0.5, Z + 0.5, 10); p.consume(hand, 1, 'bucket'); return true; }
  if (liq === 'fresh_snow' && (WATERY[o >> 4] || o >> 4 === B.water || o >> 4 === B.lava)) return false;
  if (o && o >> 4 !== B.water && o >> 4 !== B.lava) destroy(w, X, Y, Z);
  w.set(X, Y, Z, B[liq] << 4); g.sound(liq === 'lava' ? 'bucket_lava' : 'bucket_empty', X + 0.5, Y + 0.5, Z + 0.5, 0.9, 1); if (fish) { const e = g.spawn(w, fish, X + 0.5, Y + 0.3, Z + 0.5); if (e) e.keep = true; }
  p.consume(hand, 1, 'bucket'); p.swing(); return true;
}
/** 使い続けている間(1tick) */
export function usingTick(p: Player) {
  const u = p.using, g = p.w.game; if (!u) return; const s = p.handStack(u.hand); if (!s || s.i !== u.i) { p.using = null; return; } const t = ITEM[s.i];
  u.t--; const n = u.max - u.t;
  if ((t.food || t.use === 'potion' || t.use === 'milk') && n > 6 && n % 4 === 0) { const dr = t.use === 'potion' || t.food?.drink; p.sound(dr ? 'drink' : 'eat', 0.6); if (!dr) { const [lx, ly, lz] = p.look(), k = p.isPlayer ? 0.95 : 0.5; g.fx('crumb', p.x + lx * k, p.ey - 0.32 + ly * k, p.z + lz * k, s.i); } }
  if (s.i === 'bow') p.bowPull = Math.min(1, n / 20);
  if (u.t <= 0) finish(p);
}
function finish(p: Player) {
  const u = p.using, g = p.w.game, s = p.handStack(u.hand), t = ITEM[s.i]; p.using = null;
  if (s.i === 'crossbow') { const a = hasArrow(p); if (a || p.creative) { const q = copy(s); q.x = { ...(q.x || {}), loaded: a ? copy(a, 1) : mk('arrow') }; if (!p.creative && a) p.take(a.i, 1); p.setHand(u.hand, q); g.sound('cb_ready', p.x, p.ey, p.z, 0.7, 1); } return; }
  if (t.use === 'potion') { for (const [e, d, a] of (POTIONS[s.x] || POTIONS.water).fx) p.addFx(e, d, a); p.consume(u.hand, 1, 'glass_bottle'); g.sound('drink', p.x, p.ey, p.z, 0.6, 1); p.stat('drunk'); return; }
  if (t.food) {
    const f = t.food; p.feed(f.h, f.s); if (s.i === 'milk_bucket') { for (const n of [...p.fx.keys()]) p.delFx(n); } if (s.i === 'honey_bottle') p.delFx('poison');
    for (const [e, d, a, c] of f.fx || []) if (chance(c)) p.addFx(e, d, a); const eaten = s.i; p.consume(u.hand, 1, f.ret); p.stat('eaten'); if (!f.drink) p.sound('burp', 0.4); g.ate(eaten);
    if (eaten === 'warp_fruit') { p.setCool('warp_fruit', 20); for (let k = 0; k < 16; k++) { const X = p.x + rfloat(-8, 8), Z = p.z + rfloat(-8, 8); let Y = clamp(Math.floor(p.y) + rint(16) - 8, 1, 250); while (Y > 1 && !SOLID[p.w.get(Math.floor(X), Y - 1, Math.floor(Z)) >> 4]) Y--; if (Y > 1 && g.teleport(p, X, Y, Z)) break; } }
  }
}
/** 使うのをやめた(弓を放す・モリを投げる) */
export function release(p: Player) {
  const u = p.using; if (!u) return; const s = p.handStack(u.hand), g = p.w.game, n = u.max - u.t; p.using = null; p.bowPull = 0; if (!s) return;
  if (s.i === 'bow') { let f = n / 20; f = (f * f + f * 2) / 3; if (f < 0.1) return; g.fireBow(p, s, u.hand, Math.min(1, f)); }
  else if (s.i === 'mori' && n >= 10) g.throwMori(p, s, u.hand);
}
/** 真ん中クリック: 見ているブロックを持つ */
export function pickBlock(p: Player, h: Hit, e: Entity) {
  let n = ''; if (e) { n = (ITEM['egg_' + e.type] && 'egg_' + e.type) || (ITEM[e.type] ? e.type : ''); } else if (h) { const s = p.w.get(h.x, h.y, h.z), b = BLOCKS[s >> 4], M: Record<string, string> = { wheat: 'wheat_seeds', carrots: 'carrot', potatoes: 'potato', daikon: 'daikon_seeds', soybean: 'soybean', rice: 'rice_item', melon_stem: 'melon_seeds', pumpkin_stem: 'pumpkin_seeds', berry_bush: 'berries', thunder_wire: 'thunder_dust', thunder_torch_off: 'thunder_torch', repeater_on: 'repeater', thunder_lamp_on: 'thunder_lamp', piston_head: 'piston', farmland: 'dirt' }; n = M[b.name] || (b.name.endsWith('_wall_sign') ? b.name.replace('_wall_sign', '_sign') : b.name); }
  if (!ITEM[n]) return; const at = p.inv.findIndex((s) => s && s.i === n && !s.e);
  if (at >= 0 && at < 9) { p.sel = at; return; }
  if (at >= 9) { const o = p.inv[p.sel]; p.inv[p.sel] = p.inv[at]; p.inv[at] = o; p.invDirty = true; return; }
  if (!p.creative) return; let k = p.inv[p.sel] ? p.inv.findIndex((s, i) => i < 9 && !s) : p.sel; if (k < 0) k = p.sel; const o = p.inv[k]; if (o) insert(p.bag, o, Array.from({ length: 27 }, (_, i) => i + 9)); p.inv[k] = mk(n, Math.min(1, maxOf(mk(n)))); p.sel = k; p.invDirty = true;
}
void SHAPE; void blockOf;
