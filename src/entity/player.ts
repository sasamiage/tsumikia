// プレイヤー
import { Living } from './living';
import { Entity } from './entity';
import { B, BLOCKS, SHAPE, SOLID, Shape, Tool } from '../world/blocks';
import { AABB, chance, clamp, rint, wrapAngle } from '../core/util';
import { ITEM, Stack, copy, elv, maxOf, same } from '../item/items';
import { Bag, insert } from '../item/inventory';
import { wear } from '../item/enchant';
import { canHarvest, destroy } from '../world/rules';

import type { Hit } from '../world/world';

export const enum GM { SURVIVAL, CREATIVE, ADVENTURE, SPECTATOR }
export interface Using { hand: number; t: number; max: number; i: string }
export class Player extends Living {
  isPlayer = true; type = 'player'; mode: GM = GM.SURVIVAL;
  inv: Stack[] = new Array(36).fill(null); sel = 0; bag = new Bag(this.inv, () => (this.invDirty = true)); invDirty = true;
  food = 20; sat = 5; exh = 0; foodT = 0; xp = 0; lv = 0; xpTotal = 0; xpCd = 0;
  canFly = false; atk = 100; using: Using = null; warp: Stack[] = new Array(27).fill(null);
  spawn: { x: number; y: number; z: number; dim: number } = null; bed: [number, number, number] = null; sleepT = 0; hook: any = null; shieldCd = 0; cool = new Map<string, number>();
  dig: { x: number; y: number; z: number; p: number; face: number; s: number; snd: number } = null; digCd = 0; useCd = 0; deathMsg = ''; stats: Record<string, number> = {}; done: Record<string, number> = {}; skin: any = null; riptide = 0; low = false; eyeH = 1.62; peye = 1.62; seenRecipes = new Set<string>(); lastHit: Entity = null; dash = 0; omen = 0; bowPull = 0;
  /** 指でさした向き(指で操作しているときだけ) */
  aimV: number[] = null;
  constructor() { super(); this.persist = false; }
  rideAge = 0; coolMax = new Map<string, number>(); setCool(i: string, t: number) { this.cool.set(i, t); this.coolMax.set(i, t); }
  mount(v: Entity): boolean { const ok = super.mount(v); if (ok) this.rideAge = this.age; return ok; }
  look(): [number, number, number] { return this.aimV && !this.glide && !this.swim ? (this.aimV as [number, number, number]) : super.look(); }
  get eye() { return this.eyeH; }
  get creative() { return this.mode === GM.CREATIVE; } get spectator() { return this.mode === GM.SPECTATOR; }
  get hand(): Stack { return this.inv[this.sel]; } get off(): Stack { return this.eq[1]; }
  edgeStop() { return this.sneak && !this.flying && this.ground; }
  setEq(k: number, s: Stack) { if (k === 0) { this.inv[this.sel] = s; this.eq[0] = s; } else this.eq[k] = s; this.invDirty = true; }
  handStack(h: number) { return h ? this.eq[1] : this.inv[this.sel]; }
  setHand(h: number, s: Stack) { this.setEq(h ? 1 : 0, s && s.n > 0 ? s : null); }
  /** 手の物を1つ使う */
  consume(h: number, n = 1, ret?: string) { if (this.creative) return; const s = this.handStack(h); if (!s) return; s.n -= n; if (s.n <= 0) this.setHand(h, ret ? { i: ret, n: 1 } : null); else if (ret) this.give({ i: ret, n: 1 }); this.invDirty = true; }
  wearHand(h: number, n = 1) { if (this.creative) return; const s = this.handStack(h); if (!s || !ITEM[s.i].dur) return; if (wear(s, n)) { this.sound('item_break', 0.8); this.w.game.fx('item_break', this.x, this.ey - 0.3, this.z, s.i); this.setHand(h, s.i === 'carrot_rod' ? { i: 'fishing_rod', n: 1 } : null); this.stat('broken'); } this.invDirty = true; }
  stat(k: string, n = 1) { this.stats[k] = (this.stats[k] || 0) + n; }
  /** 持ち物に入れる。入らない分は足もとに落とす */
  give(s: Stack, drop = true): boolean { if (!s) return true; if (this.creative && s.n > maxOf(s)) s = copy(s, maxOf(s)); const o = this.pickup(s); if (o && drop) { this.w.game.toss(this, o); } return !o; }
  pickup(s: Stack): Stack { let r = copy(s); if (this.eq[1] && same(this.eq[1], r) && maxOf(r) > 1) { const k = Math.min(r.n, maxOf(r) - this.eq[1].n); if (k > 0) { this.eq[1].n += k; r.n -= k; } } if (r.n > 0) { const order = [this.sel, ...Array.from({ length: 36 }, (_, i) => i).filter((i) => i !== this.sel)]; const has = order.filter((i) => this.inv[i] && same(this.inv[i], r)), free = Array.from({ length: 36 }, (_, i) => i).filter((i) => !this.inv[i]); r = insert(this.bag, r, [...has, ...free]); } this.invDirty = true; if (!r || r.n < s.n) this.w.game.gotItem(s.i); return r && r.n > 0 ? r : null; }
  count(i: string) { let n = 0; for (const s of [...this.inv, this.eq[1]]) if (s && s.i === i) n += s.n; return n; }
  take(i: string, n = 1): boolean { if (this.creative) return true; if (this.count(i) < n) return false; for (let k = 0; k < 36 && n > 0; k++) { const s = this.inv[k]; if (s && s.i === i) { const t = Math.min(n, s.n); s.n -= t; n -= t; if (s.n <= 0) this.inv[k] = null; } } if (n > 0 && this.eq[1]?.i === i) { this.eq[1].n -= n; if (this.eq[1].n <= 0) this.eq[1] = null; } this.invDirty = true; return true; }
  // ======== おなか・経験値 ========
  exhaust(n: number) { if (this.mode === GM.SURVIVAL || this.mode === GM.ADVENTURE) this.exh = Math.min(40, this.exh + n); }
  feed(h: number, s: number) { this.food = Math.min(20, this.food + h); this.sat = Math.min(this.food, this.sat + s); }
  hungerTick() {
    const g = this.w.game, d = g.level.diff;
    if (this.exh > 4) { this.exh -= 4; if (this.sat > 0) this.sat = Math.max(0, this.sat - 1); else if (d > 0) this.food = Math.max(0, this.food - 1); }
    const nat = g.level.rules.naturalRegen !== false, hurt = this.hp > 0 && this.hp < this.max();
    if (d === 0) { if (hurt && this.age % 20 === 0) this.heal(1); if (this.food < 20 && this.age % 10 === 0) this.food++; }
    if (nat && this.sat > 0 && hurt && this.food >= 20) { if (++this.foodT >= 10) { const k = Math.min(this.sat, 6); this.heal(k / 6); this.exh += k; this.foodT = 0; } }
    else if (nat && this.food >= 18 && hurt) { if (++this.foodT >= 80) { this.heal(1); this.exh += 6; this.foodT = 0; } }
    else if (this.food <= 0) { if (++this.foodT >= 80) { if (this.hp > 10 || d === 3 || (this.hp > 1 && d === 2)) this.damage(1, 'starve'); this.foodT = 0; } } else this.foodT = 0;
  }
  need(l = this.lv) { return l >= 30 ? 112 + (l - 30) * 9 : l >= 15 ? 37 + (l - 15) * 5 : 7 + l * 2; }
  addXp(n: number) { // 経験修理つきの道具を先に直す
    if (n > 0) { const m = [this.inv[this.sel], ...this.eq.slice(1)].filter((s) => s && elv(s, 'mending') && s.d > 0); if (m.length) { const s = m[rint(m.length)], k = Math.min(n * 2, s.d); s.d -= k; n -= Math.ceil(k / 2); this.invDirty = true; } }
    if (n <= 0) return; this.xpTotal += n; let v = this.xp * this.need() + n; while (v >= this.need()) { v -= this.need(); this.lv++; if (this.lv % 5 === 0) this.sound('levelup', 0.7, 1); if (this.lv >= 30) this.w.game.award('lv30'); } this.xp = v / this.need();
  }
  takeLv(n: number) { this.lv -= n; if (this.lv < 0) { this.lv = 0; this.xp = 0; this.xpTotal = 0; } }
  // ======== 掘る ========
  digSpeed(s: number): number {
    const b = BLOCKS[s >> 4], h = this.hand, t = h && ITEM[h.i]; let v = 1;
    if (t && t.tool && (t.tool === b.tool || (t.tool === Tool.SWORD && (b.name === 'cobweb' || b.name === 'bamboo')) || (t.tool === Tool.SHEARS && (b.family === 'leaves' || b.family === 'wool' || b.name === 'cobweb' || b.name === 'vine')))) { v = t.tool === Tool.SWORD || t.tool === Tool.SHEARS ? (b.name === 'cobweb' ? 15 : b.name === 'bamboo' ? 30 : t.tool === Tool.SHEARS ? 5 : 1.5) : t.speed; const e = elv(h, 'efficiency'); if (e) v += e * e + 1; }
    v *= 1 + 0.2 * Math.max(this.amp('haste'), this.amp('conduit')); if (this.has('fatigue')) v *= [1, 0.3, 0.09, 0.0027, 0.00081][Math.min(4, this.amp('fatigue'))];
    if (this.under && !this.enchMax('aqua')) v /= 5; if (!this.ground && !this.flying && !this.ride) v /= 5; return v;
  }
  /** 1tickで進む割合 */
  digRate(s: number): number { const b = BLOCKS[s >> 4]; if (this.creative) return 1; if (b.hard < 0) return 0; if (b.hard === 0) return 1; return this.digSpeed(s) / b.hard / (canHarvest(b.id, this.hand) ? 30 : 100); }
  canEdit(x: number, y: number, z: number): boolean { return this.mode !== GM.SPECTATOR && this.mode !== GM.ADVENTURE; }
  digAt(h: Hit, first: boolean) {
    const g = this.w.game, w = this.w;
    if (this.digCd > 0 && !first) { this.digCd--; return; }
    const s = w.get(h.x, h.y, h.z); if (!s) return;
    if (!this.canEdit(h.x, h.y, h.z)) return;
    if (this.dig && (this.dig.x !== h.x || this.dig.y !== h.y || this.dig.z !== h.z || this.dig.s >> 4 !== s >> 4)) this.dig = null;
    if (first || !this.dig) { if (w.get(h.x, h.y, h.z) >> 4 === B.note_block && first && !this.creative) { g.playNoteAt(w, h.x, h.y, h.z); } if (s >> 4 === B.whale_egg && !this.creative) { g.eggHop(w, h.x, h.y, h.z); return; } this.dig = { x: h.x, y: h.y, z: h.z, p: 0, face: h.face, s, snd: 0 }; }
    const d = this.dig; d.face = h.face;
    if (this.creative && this.hand && (ITEM[this.hand.i].tool === Tool.SWORD || this.hand.i === 'mori')) { this.swing(); return; }
    d.p += this.digRate(s); this.swing();
    if (d.snd++ % 4 === 0) g.blockSound(w, 'hit', s, h.x, h.y, h.z);
    if (rint(2) === 0) g.fx('dig', h.hx, h.hy, h.hz, s, h.face);
    if (d.p >= 1) { this.breakBlock(h.x, h.y, h.z); this.dig = null; this.digCd = this.creative ? 5 : BLOCKS[s >> 4].hard === 0 || this.digRate(s) >= 1 ? 1 : 5; }
  }
  breakBlock(x: number, y: number, z: number): boolean {
    const w = this.w, g = w.game, s = w.get(x, y, z), b = BLOCKS[s >> 4], tool = this.hand; if (!s) return false;
    const can = canHarvest(b.id, tool), silk = elv(tool, 'silk_touch') > 0;
    if (g.beforeBreak && g.beforeBreak(this, x, y, z, s) === false) return false;
    const xpv = !this.creative && can && !silk && b.xp[1] > 0 ? b.xp[0] + rint(b.xp[1] - b.xp[0] + 1) : 0;
    const be = w.be(x, y, z); if (b.name === 'hive' && be && !silk && !this.nearCampfire(x, y, z)) g.angerBees(w, x, y, z, this);
    if (!destroy(w, x, y, z, { drop: !this.creative && (g.level.rules.doTileDrops !== false), tool, by: this })) return false;
    if (xpv) g.dropXp(w, x + 0.5, y + 0.5, z + 0.5, xpv);
    if (!this.creative) { this.exhaust(0.005); if (b.hard > 0 && tool && ITEM[tool.i].dur && ITEM[tool.i].slot < 0) this.wearHand(0, ITEM[tool.i].tool === Tool.SWORD || tool.i === 'mori' ? 2 : 1); }
    if (['stone', 'deepstone', 'tuff', 'granite', 'andesite', 'diorite'].includes(b.name) && chance(0.0035)) void 0;
    this.stat('mined'); this.stat('m:' + b.name); g.mined(b.name, x, y, z); return true;
  }
  nearCampfire(x: number, y: number, z: number) { for (let k = 1; k < 6; k++) { const s = this.w.get(x, y - k, z); if (s >> 4 === B.campfire && s & 4) return true; if (SOLID[s >> 4]) return false; } return false; }
  // ======== 攻撃 ========
  atkSpeed() { const h = this.hand, d = h && ITEM[h.i]; return (d && ITEM[h.i].as < 4 ? d.as : 4) * (1 + 0.1 * this.amp('haste')); }
  charge() { return clamp((this.atk + 0.5) / (20 / this.atkSpeed()), 0, 1); }
  hit(e: any) {
    const g = this.w.game, h = this.hand, it = h && ITEM[h.i], k = this.charge(); this.swing(); this.atk = 0;
    if (this.spectator) return;
    if (e.onHit && e.onHit(this)) return;
    if (!e.hurt) return;
    let n = (it ? it.dmg : 1) + 3 * this.amp('strength') - 4 * this.amp('weak'); if (n < 0) n = 0; n *= 0.2 + k * k * 0.8;
    let en = 0; const sh = elv(h, 'sharpness'); if (sh) en += 0.5 * sh + 0.5; if (e.undead) en += 2.5 * elv(h, 'smite'); if (e.bug) en += 2.5 * elv(h, 'bane'); if (e.aquatic) en += 2.5 * elv(h, 'impaling'); en *= k;
    const crit = k > 0.9 && this.fall > 0 && !this.ground && !this.climbing && !this.wet && !this.ride && !this.has('blind') && !this.sprint && e.living;
    if (crit) n *= 1.5; n += en; if (this.creative && e.dodge) e.dodge = 0;
    const hp = e.hp, ok = e.hurt(n, 'player', this);
    if (!ok) { this.sound('swing_weak', 0.6); return; }
    this.lastHit = e; let kb = elv(h, 'knockback') + (this.sprint && k > 0.9 ? 1 : 0);
    if (e.knock) e.knock(0.4, this.x - e.x, this.z - e.z); if (kb) { if (e.knock) e.knock(kb * 0.5, Math.sin(this.yaw), Math.cos(this.yaw)); this.vx *= 0.6; this.vz *= 0.6; this.sprint = false; }
    if (it && it.tool === Tool.SWORD && k > 0.9 && this.ground && !crit && !this.sprint) { const sw = elv(h, 'sweeping'), dm = 1 + (sw ? n * (sw / (sw + 1)) : 0); let any = false; for (const o of this.w.inBox([e.x - e.width / 2 - 1, e.y - 0.25, e.z - e.width / 2 - 1, e.x + e.width / 2 + 1, e.y + e.h + 0.25, e.z + e.width / 2 + 1], (q: any) => q !== this && q !== e && q.living && !q.tamedBy && q.dist(this) < 3) as any[]) { o.hurt(dm, 'player', this); o.knock(0.4, Math.sin(this.yaw), Math.cos(this.yaw)); any = true; } g.fx('sweep', this.x - Math.sin(this.yaw) * 1.2, this.y + 1, this.z - Math.cos(this.yaw) * 1.2, 1); this.sound('sweep', 0.8); void any; }
    if (crit) { g.fx('crit', e.x, e.y + e.h * 0.6, e.z, 10, e.width); this.sound('crit', 0.8); } else this.sound(k > 0.9 ? 'hit' : 'swing_weak', 0.8); if (en > 0) g.fx('magic_hit', e.x, e.y + e.h * 0.6, e.z, 8, e.width);
    const fa = elv(h, 'fire_aspect'); if (fa && !e.fireproof) e.fire = Math.max(e.fire, fa * 80);
    if (it && it.dur && it.slot < 0 && e.living) this.wearHand(0, it.tool === Tool.SWORD || h.i === 'mori' ? 1 : it.tool ? 2 : 0);
    this.stat('dealt', Math.max(0, hp - e.hp)); this.exhaust(0.1);
  }
  // ======== 守り ========
  immune(kind: string) { if (kind === 'void' || kind === 'kill') return false; return this.creative || this.spectator || (this.sleepT > 0 && false); }
  blocking() { return !!this.using && this.using.i === 'shield' && this.using.max - this.using.t >= 5; }
  onHurt(n: number, kind: string, by?: Entity) {
    if (this.bed) this.wake();
    const d = this.w.game.level.diff; if (by && !by.isPlayer && kind !== 'player') n = d === 0 ? 0 : d === 1 ? Math.min(n / 2 + 1, n) : d === 3 ? n * 1.5 : n; if (n === 0 && by) return -1;
    if (this.blocking() && by && !['fall', 'fire', 'lava', 'magic', 'drown', 'starve', 'void', 'wither', 'poison', 'sonic'].includes(kind)) { const [lx, , lz] = this.look(), dx = by.x - this.x, dz = by.z - this.z, l = Math.hypot(dx, dz) || 1; if ((dx / l) * lx + (dz / l) * lz > 0) { this.sound('shield', 1); if (n >= 3) this.wearHand(this.using.hand, 1 + Math.floor(n)); const a: any = by; if (a.knock && kind === 'mob') a.knock(0.5, this.x - a.x, this.z - a.z); if (a.type === 'abare') { a.stunT = 45; a.path = null; this.w.game.fx('crit', a.x, a.y + a.h, a.z, 8, 1); } if (/_axe$/.test(a.eq?.[0]?.i || '') && chance(0.6)) { this.setCool('shield', 100); this.using = null; this.sound('item_break'); } this.w.game.award('shield'); return -1; } }
    this.exhaust(0.1); return n;
  }
  afterHurt(n: number, kind: string, by?: Entity) { this.stat('taken', n); if (by) this.hurtDir = wrapAngle(Math.atan2(-(by.x - this.x), -(by.z - this.z)) - this.yaw); const th = by && (by as any).living ? this.enchSum('thorns') : 0; if (th && chance(th * 0.15)) { by.hurt?.(1 + rint(4), 'thorns', this); this.wearArmor(2, 'thorns'); } }
  hurtSound(kind: string) { this.sound(kind === 'drown' ? 'hurt_drown' : kind === 'fire' || kind === 'lava' ? 'hurt_fire' : 'hurt_player', 1); }
  onDeath(kind: string, by?: Entity) { this.w.game.playerDied(this, kind, by); }
  void() { if (this.age % 10 === 0) this.damage(4, 'void'); if (this.spectator || this.creative) { if (this.y < -60) { this.damage(1000, 'void'); } } }
  // ======== 眠る ========
  wake(ok = false) { if (!this.bed) return; const [x, y, z] = this.bed; const s = this.w.get(x, y, z); if (SHAPE[s >> 4] === Shape.BED) this.w.set(x, y, z, s & ~4, 0); this.bed = null; this.sleepT = 0; this.standNear(x, y, z); void ok; }
  standNear(x: number, y: number, z: number) { for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1], [2, 0], [-2, 0], [0, 2], [0, -2]]) for (const u of [0, -1, 1]) { const X = x + a, Y = y + u, Z = z + b; if (SOLID[this.w.get(X, Y - 1, Z) >> 4] && !this.w.hits([X + 0.2, Y + 0.05, Z + 0.2, X + 0.8, Y + 1.8, Z + 0.8])) { this.put(X + 0.5, Y, Z + 0.5); return; } } this.put(x + 0.5, y + 0.6, z + 0.5); }
  // ======== 毎回 ========
  poseSize() {
    let h = this.bed ? 0.2 : this.glide || (this.swim && this.wet) || this.riptide > 0 ? 0.6 : this.sneak && !this.flying ? 1.5 : 1.8;
    if (!this.noClip && !this.bed && h > this.h) { const q = this.width / 2, fits = (H: number) => !this.w.hits([this.x - q, this.y + 0.01, this.z - q, this.x + q, this.y + H, this.z + q]); if (!fits(h)) h = h > 1.5 && fits(1.5) ? 1.5 : Math.max(0.6, this.h); }
    this.low = h < 1.8 && !this.sneak; this.h = h; const e = h < 0.3 ? 0.2 : h < 1 ? 0.4 : h < 1.7 ? 1.27 : 1.62; this.peye = this.eyeH; this.eyeH += (e - this.eyeH) * 0.5;
  }
  tick() {
    this.limbs(); this.base(); this.eq[0] = this.inv[this.sel]; if (this.atk < 1000) this.atk++; if (this.useCd > 0) this.useCd--; if (this.xpCd > 0) this.xpCd--; if (this.riptide > 0) this.riptide--; for (const [k, v] of this.cool) if (v <= 1) this.cool.delete(k); else this.cool.set(k, v - 1);
    const w = this.w;
    if (this.hp <= 0) { this.deathT++; this.vx = this.vz = 0; return; }
    this.noClip = this.spectator; this.noGrav = false; if (this.spectator) this.flying = true; if (this.flying && !this.canFly && !this.spectator) this.flying = false;
    if (this.bed) { this.sleepT++; this.vx = this.vy = this.vz = 0; this.poseSize(); this.vitals(); const s = w.get(...this.bed); if (SHAPE[s >> 4] !== Shape.BED) this.wake(); return; }
    this.fluids(); if (this.spectator) { this.wet = this.hot = 0; }
    this.swim = (this.sprint && this.under) || (this.swim && this.sprint && this.wet > 0.3 && !this.flying); if (this.swim && !this.wet) this.swim = false;
    if (this.food <= 6 && !this.creative) this.sprint = false; if (this.has('blind') && this.sprint) this.sprint = false;
    if (this.glide && (this.ground || this.wet || this.eq[3]?.i !== 'tengu_wings')) this.glide = false;
    if (this.glide && this.age % 20 === 0 && !this.creative) { const s = this.eq[3]; if (wear(s)) { this.setEq(3, null); this.glide = false; } }
    const X = this.x, Y = this.y, Z = this.z;
    if (this.ride) { this.rideTick(); }
    else {
      this.poseSize();
      if (this.flying) {
        const v = (this.jump ? 1 : 0) - (this.sneak ? 1 : 0), sp = (this.sprint ? 0.1 : 0.05) * (this.spectator ? 1.6 : 1); this.fall = 0;
        this.vy = this.vy * 0.6 + v * sp * 3.4 * 0.4 * 2; const o = this.speed; this.speed = sp * 2; this.noGrav = true; const j = this.jump; this.jump = false; const vy = this.vy; this.travel(); this.jump = j; if (!this.hitTop && !this.ground) this.vy = vy; this.speed = o;
        if (this.ground && !this.spectator && !this.jump) this.flying = false;
      } else { if (this.swim) { const [, ly] = this.look(); this.vy += (ly * 0.2 * (this.mf > 0 ? 1 : 0) - this.vy) * 0.085; } this.travel(); }
    }
    if (!this.spectator) { this.vitals(); this.hungerTick(); this.crowd(); this.frost(); }
    const d = Math.hypot(this.x - X, this.z - Z);
    if (d > 0.001 && d < 5) { const cm = d; if (this.swim || this.wet) { this.exhaust(0.01 * cm); this.stat('swum', cm); } else if (this.ground) { if (this.sprint) { this.exhaust(0.1 * cm); this.stat('sprinted', cm); } else this.stat('walked', cm); } else if (this.glide) this.stat('glided', cm); else if (this.ride) this.stat('ridden', cm); }
    if (this.jump && this.y > Y + 0.3 && !this.flying && !this.wet) { this.stat('jumps'); this.exhaust(this.sprint ? 0.2 : 0.05); }
    this.bodyYaw += wrapAngle(this.yaw - this.bodyYaw) * (this.la > 0.1 ? 0.4 : 0.08); const df = wrapAngle(this.yaw - this.bodyYaw); if (Math.abs(df) > 0.9) this.bodyYaw = this.yaw - Math.sign(df) * 0.9;
    if (this.eq[2]?.i === 'kappa_dish' && !this.under && this.wet) this.addFx('waterb', 200, 0, true);
  }
  /** 氷渡りの靴 */
  frost() { const l = elv(this.eq[5], 'frost'); if (!l || !this.ground) return; const r = l + 2, Y = Math.floor(this.y) - 1; for (let a = -r; a <= r; a++) for (let c = -r; c <= r; c++) { if (a * a + c * c > r * r) continue; const X = Math.floor(this.x) + a, Z = Math.floor(this.z) + c; if (this.w.get(X, Y, Z) === B.water << 4 && this.w.get(X, Y + 1, Z) === 0) { this.w.set(X, Y, Z, (B.ice << 4) | 1); this.w.schedule(X, Y, Z, 60 + rint(60)); } } }
  onLand(f: number, name: string, x: number, y: number, z: number, s: number) { if (this.canFly && this.mode === GM.CREATIVE) { return; } if (this.spectator) return; super.onLand(f, name, x, y, z, s); }
  reach() { return this.creative ? 5.5 : 4.5; }
  data(): any { return { ...super.data(), inv: this.inv, sel: this.sel, food: this.food, sat: this.sat, exh: this.exh, xp: this.xp, lv: this.lv, xpTotal: this.xpTotal, warp: this.warp, spawn: this.spawn, mode: this.mode, fly: this.flying, stats: this.stats, done: this.done, pitch: this.pitch, seen: [...this.seenRecipes] }; }
  load(d: any): this { super.load(d); if (d.inv) { for (let i = 0; i < 36; i++) this.inv[i] = d.inv[i] && ITEM[d.inv[i].i] ? d.inv[i] : null; } if (d.warp) this.warp = d.warp; for (const k of ['sel', 'food', 'sat', 'exh', 'xp', 'lv', 'xpTotal', 'spawn', 'mode', 'pitch'] as const) if (d[k] !== undefined) (this as any)[k] = d[k]; this.flying = !!d.fly; this.stats = d.stats || {}; this.done = d.done || {}; this.seenRecipes = new Set(d.seen || []); this.canFly = this.mode === GM.CREATIVE || this.mode === GM.SPECTATOR; return this; }
}
export type { AABB };
