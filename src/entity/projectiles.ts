// 飛ぶもの: 矢・投げる物・火の玉・モリ・花火・釣り糸の先
import { Entity, MAKE } from './entity';
import { B, BLOCKS, COLORS, SHAPE, Shape, WATERY } from '../world/blocks';
import { AABB, DX, DY, DZ, chance, clamp, rfloat, rint, rrange } from '../core/util';
import { Mode } from '../world/shapes';
import { Hit, rayBox } from '../world/world';
import { POTIONS, Stack, copy, elv, mk } from '../item/items';
import { enchanted } from '../item/enchant';
import { rollLoot } from '../item/loot';
import * as C from '../world/circuit';
import { setFire } from '../world/rules';

export abstract class Shot extends Entity {
  owner: any = null; grav = 0.03; drag = 0.99; wdrag = 0.8; ghost = true; width = 0.25; h = 0.25; life = 1200; left = false; spin = 0; r = 0.3;
  /** 飛ばす。速さと散らばり */
  aim(dx: number, dy: number, dz: number, sp: number, spread = 1): this { const l = Math.hypot(dx, dy, dz) || 1, g = () => (Math.random() + Math.random() + Math.random() - 1.5) * 0.0115 * spread; this.vx = (dx / l + g()) * sp; this.vy = (dy / l + g()) * sp; this.vz = (dz / l + g()) * sp; this.orient(true); return this; }
  orient(now = false) { const l = Math.hypot(this.vx, this.vz); this.yaw = Math.atan2(-this.vx, -this.vz); this.pitch = Math.atan2(this.vy, l); if (now) { this.pyaw = this.yaw; this.ppitch = this.pitch; } }
  canHit(e: any): boolean { return !e.ghost && !e.dead && e !== this && (e.living ? e.hp > 0 && !(e.isPlayer && e.spectator) : e.type === 'star_crystal' || e.type === 'boat' || e.cart || e.type === 'armor_stand' || e.type === 'item_frame' || e.type === 'painting' || e.type === 'fireball') && !(e === this.owner && this.age < 5 && !this.left) && !(this.owner && e === this.owner.ride && this.age < 8); }
  sweep(): { b: Hit; e: Entity; d: number } {
    const l = Math.hypot(this.vx, this.vy, this.vz); if (l < 1e-6) return null; const dx = this.vx / l, dy = this.vy / l, dz = this.vz / l, b = this.w.ray(this.x, this.y, this.z, dx, dy, dz, l, Mode.COL); let d = b ? b.dist : l, hit: Entity = null;
    const q: AABB = [Math.min(this.x, this.x + this.vx) - 1, Math.min(this.y, this.y + this.vy) - 1, Math.min(this.z, this.z + this.vz) - 1, Math.max(this.x, this.x + this.vx) + 1, Math.max(this.y, this.y + this.vy) + 1, Math.max(this.z, this.z + this.vz) + 1];
    for (const e of this.w.inBox(q, (o) => this.canHit(o))) { const h = rayBox(this.x, this.y, this.z, dx, dy, dz, e.box(this.r)); if (h && h[0] <= d) { d = h[0]; hit = e; } }
    return b || hit ? { b: hit ? null : b, e: hit, d } : null;
  }
  tick() {
    this.base(); if (this.age > this.life) { this.dead = true; return; }
    if (this.fly()) return; const h = this.sweep(), l = Math.hypot(this.vx, this.vy, this.vz);
    if (h) { const k = l > 0 ? h.d / l : 0; const X = this.x + this.vx * k, Y = this.y + this.vy * k, Z = this.z + this.vz * k; if (h.e) { if (this.hitEnt(h.e as any, X, Y, Z)) return; } else { this.x = X; this.y = Y; this.z = Z; if (this.hitBlock(h.b)) return; } }
    this.x += this.vx; this.y += this.vy; this.z += this.vz; this.physics(); this.trail();
  }
  physics() { const u = this.w.fluidH(Math.floor(this.x), Math.floor(this.y), Math.floor(this.z), B.water) > this.y - Math.floor(this.y); const d = u ? this.wdrag : this.drag; if (u && !this.wet) { this.wet = 1; this.w.game.fx('splash', this.x, this.y, this.z, 4, 0.2); } if (u && this.fire) this.fire = 0; this.vx *= d; this.vy *= d; this.vz *= d; this.vy -= this.grav; this.orient(); if (u && this.age % 2 === 0) this.w.game.fx('bubble', this.x, this.y, this.z, 1); }
  fly(): boolean { return false; }
  trail() {}
  hitEnt(e: any, x: number, y: number, z: number): boolean { return true; }
  hitBlock(h: Hit): boolean { return true; }
}
// ======================== 矢 ========================
export class Arrow extends Shot {
  dmg = 2; crit = false; punch = 0; pierce = 0; item: Stack = mk('arrow'); pick = 0; stuck: [number, number, number, number] = null; shake = 0; hitSet = new Set<number>(); fx: [string, number, number][] = null; persist = true; grav = 0.05; wdrag = 0.6; t2 = 0; kind = 'arrow';
  tick() {
    if (this.shake > 0) this.shake--; if (this.fire > 0) this.fire--;
    if (this.stuck) {
      this.base(); const [x, y, z, s] = this.stuck, n = this.w.get(x, y, z); if (n !== s && (n >> 4 !== s >> 4 || !BLOCKS[n >> 4].solid)) { this.stuck = null; this.vx = rfloat(-0.05, 0.05); this.vy = 0; this.vz = rfloat(-0.05, 0.05); this.t2 = 0; return; }
      if (++this.t2 > 1200) this.dead = true; const p = this.w.game.player; if (this.shake <= 0 && this.pick && p.hp > 0 && !p.spectator && Math.abs(p.x - this.x) < 1.2 && this.y > p.y - 0.8 && this.y < p.y + p.h + 0.6 && Math.abs(p.z - this.z) < 1.2) this.take(p); return;
    }
    super.tick();
  }
  take(p: any) { if (this.pick === 2 || p.creative) { if (!p.creative && this.pick === 2) return; this.dead = true; this.sound('pickup', 0.4, 1.4); return; } const q = { ...copy(this.item, 1) }; if (!p.pickup(q)) { this.dead = true; this.w.game.collect(this, p); this.sound('pickup', 0.4, 1.2); } }
  trail() { const g = this.w.game; if (this.crit) g.fx('crit1', this.x, this.y, this.z); if (this.fx && this.age % 2 === 0) g.fx('swirl', this.x, this.y, this.z, (POTIONS[this.item.x] || POTIONS.water).col); if (this.fire > 0 && chance(0.4)) g.fx('flame', this.x, this.y, this.z, 1); }
  hitEnt(e: any) {
    if (this.hitSet.has(e.uid)) return false; const v = Math.hypot(this.vx, this.vy, this.vz); let n = Math.ceil(clamp(v * this.dmg, 0, 200)); if (this.crit) n += rint(Math.floor(n / 2) + 2); if (this.fire > 0 && e.living && !e.fireproof) e.fire = Math.max(e.fire, 100);
    if (e.type === 'item_frame' || e.type === 'painting' || e.type === 'armor_stand' || e.type === 'boat' || e.cart) { e.hurt?.(n, 'arrow', this.owner || this); if (e.type === 'armor_stand') { this.dead = true; return true; } }
    const ok = e.hurt ? e.hurt(n, 'arrow', this.owner || this) : false;
    if (ok) {
      if (e.living) { if (this.punch) { const l = Math.hypot(this.vx, this.vz) || 1; e.push((this.vx / l) * this.punch * 0.6, 0.1, (this.vz / l) * this.punch * 0.6); } else e.knock?.(0.3, -this.vx, -this.vz); if (this.fx) for (const [f, t, a] of this.fx) e.addFx(f, Math.max(1, Math.floor(t / 8)), a, false, this.owner); if (this.kind === 'glow') e.addFx('glow', 200, 0); if (this.kind === 'slow') e.addFx('slow', 300, 0); if (!this.pierce && !e.isPlayer) e.arrows++; }
      this.sound('arrow_hit', 0.8, 1.1); if (this.owner?.isPlayer && e.living) { this.w.game.sound('ding', this.owner.x, this.owner.ey, this.owner.z, 0.35, 1.2); if (this.w.game.arrowHit) this.w.game.arrowHit(this, e); }
      if (this.pierce > 0) { this.pierce--; this.hitSet.add(e.uid); return false; } this.dead = true; return true;
    }
    this.vx *= -0.1; this.vy *= -0.1; this.vz *= -0.1; this.left = true; return true;
  }
  hitBlock(h: Hit) {
    const w = this.w, s = h.s, id = s >> 4, k = Math.hypot(this.vx, this.vy, this.vz) || 1; this.x -= (this.vx / k) * 0.05; this.y -= (this.vy / k) * 0.05; this.z -= (this.vz / k) * 0.05; this.stuck = [h.x, h.y, h.z, s]; this.vx = this.vy = this.vz = 0; this.shake = 7; this.crit = false; this.pierce = 0; this.sound('arrow_hit', 0.7, 1.2);
    if (SHAPE[id] === Shape.BUTTON && BLOCKS[id].wood && !(s & 8)) { w.set(h.x, h.y, h.z, s | 8, 0); C.notify2(w, h.x, h.y, h.z, s & 7); w.schedule(h.x, h.y, h.z, 30); this.stuck[3] = s | 8; } else if (id === B.bell) w.game.ring(w, h.x, h.y, h.z); else if (id === B.powder_keg && this.fire > 0) { C.ignite(w, h.x, h.y, h.z, this.owner); this.dead = true; } else if (SHAPE[id] === Shape.CANDLE && this.fire > 0 && !(s & 4)) w.set(h.x, h.y, h.z, s | 4, 0); else if (id === B.campfire && this.fire > 0 && !(s & 4)) w.set(h.x, h.y, h.z, s | 4, 4); return true;
  }
  save() { const o = super.save(); o.type = 'arrow'; o.item = this.item; o.pick = this.pick; o.dmg = this.dmg; if (this.stuck) o.st = this.stuck; if (this.kind !== 'arrow') o.kind = this.kind; return o; }
  load(d: any) { if (d.item) this.item = d.item; this.pick = d.pick || 0; this.dmg = d.dmg || 2; if (d.st) this.stuck = d.st; if (d.kind) this.kind = d.kind; return this; }
}
// ======================== 投げる物 ========================
export class Thrown extends Shot {
  item: Stack = mk('snowball'); constructor() { super(); }
  trail() { if (this.item.i === 'splash_potion' || this.item.i === 'linger_potion') return; }
  hitEnt(e: any) { const g = this.w.game; if (this.item.i === 'snowball') { const n = e.type === 'rinen' ? 3 : 0; e.hurt?.(n, 'shot', this.owner || this); e.knock?.(0.4, -this.vx, -this.vz); } else if (this.item.i === 'egg' || this.item.i === 'warp_orb') { e.hurt?.(0, 'shot', this.owner || this); } this.land(e); void g; return true; }
  hitBlock(h: Hit) { this.land(null, h); return true; }
  land(e: any, h?: Hit) {
    const w = this.w, g = w.game, i = this.item.i; this.dead = true;
    if (i === 'snowball') g.fx('item_break', this.x, this.y, this.z, 'snowball');
    else if (i === 'egg') { g.fx('item_break', this.x, this.y, this.z, 'egg'); if (rint(8) === 0) for (let k = rint(32) === 0 ? 4 : 1; k > 0; k--) g.spawn(w, 'kokko', this.x, this.y, this.z, { baby: 1 }); }
    else if (i === 'warp_orb') { const p = this.owner; g.fx('warp', this.x, this.y, this.z, 24); if (p && !p.dead && p.hp > 0 && p.w === w) { if (p.ride) p.dismount(); const X = this.x - (this.vx > 0 ? 1 : -1) * 0.31 * (h && h.face > 3 ? 1 : 0), Z = this.z - (this.vz > 0 ? 1 : -1) * 0.31 * (h && (h.face === 2 || h.face === 3) ? 1 : 0); g.teleport(p, X, this.y, Z, true); p.fall = 0; if (!p.creative) p.damage(5, 'fall'); if (chance(0.03)) g.spawn(w, 'ishimushi', p.x, p.y, p.z); } }
    else if (i === 'xp_bottle') { g.fx('splash_potion', this.x, this.y, this.z, 0x7fe03a); g.sound('glass_break', this.x, this.y, this.z, 0.9, 1.1); g.dropXp(w, this.x, this.y + 0.2, this.z, rrange(3, 11)); }
    else if (i === 'splash_potion') {
      const p = POTIONS[this.item.x] || POTIONS.water; g.fx('splash_potion', this.x, this.y, this.z, p.col); g.sound('glass_break', this.x, this.y, this.z, 1, 1);
      if (!p.fx.length) { for (const [a, b, c] of [[0, 0, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0]]) { const X = Math.floor(this.x) + a, Y = Math.floor(this.y) + b, Z = Math.floor(this.z) + c; const s = w.get(X, Y, Z) >> 4; if (s === B.fire || s === B.azure_fire) w.set(X, Y, Z, 0); } for (const o of w.near(this.x, this.y, this.z, 3.5) as any[]) { o.fire = 0; if (o.type === 'akarikui' || o.type === 'rinen') o.hurt?.(1, 'magic', this.owner); } }
      else for (const o of w.near(this.x, this.y, this.z, 4.5, (q) => q.living) as any[]) { const k = o === e ? 1 : 1 - Math.min(1, o.dist(this) / 4.5); if (k <= 0) continue; for (const [f, t, a] of p.fx) { if (f === 'heal' || f === 'harm') { const n = (f === 'heal') !== o.undead ? 0 : 1; if (n) o.damage((6 << a) * k, 'magic', this.owner); else o.heal((4 << a) * k); } else if (t * k > 20) o.addFx(f, Math.floor(t * k * 0.75), a, false, this.owner); } }
    }
    else if (i === 'linger_potion') { g.fx('splash_potion', this.x, this.y, this.z, (POTIONS[this.item.x] || POTIONS.water).col); g.sound('glass_break', this.x, this.y, this.z, 1, 1); const c: any = g.spawn(w, 'cloud', this.x, this.y, this.z); if (c) { c.kind = this.item.x; c.owner = this.owner; } }
    else if (i === 'wind_charge') { g.fx('wind', this.x, this.y, this.z, 14); g.sound('wind', this.x, this.y, this.z, 1, 1); for (const o of w.near(this.x, this.y, this.z, 3, (q) => !(q as any).still) as any[]) { const dx = o.x - this.x, dy = o.y + o.h * 0.5 - this.y, dz = o.z - this.z, l = Math.hypot(dx, dy, dz) || 1, k = (1 - l / 3.5) * 1.25; o.push((dx / l) * k, Math.max(0.35, (dy / l) * k + 0.45), (dz / l) * k); o.fall = 0; o.ground = false; if (o.isPlayer) o.windT = 40; } if (h) { const s = w.get(h.x, h.y, h.z), b = BLOCKS[s >> 4]; if ((b.shape === Shape.TRAPDOOR && b.name !== 'iron_trapdoor') || b.shape === Shape.BUTTON || b.shape === Shape.LEVER) { if (b.shape === Shape.TRAPDOOR) w.set(h.x, h.y, h.z, s ^ 8, 0); else { w.set(h.x, h.y, h.z, b.shape === Shape.LEVER ? s ^ 8 : s | 8, 0); C.notify2(w, h.x, h.y, h.z, s & 7); if (b.shape === Shape.BUTTON) w.schedule(h.x, h.y, h.z, 20); } } } }
  }
}
// ======================== 火の玉・妖術の玉 ========================
/** big=火フグの玉(爆発) small=輪炎の玉 star=クジラの息 orb=大蛇の玉 */
export class Fireball extends Shot {
  kind = 'small'; ax = 0; ay = 0; az = 0; grav = 0; drag = 0.95; col = 0xff8a30; pow = 1; dmgV = 5; width = 0.4; h = 0.4; life = 400; spinr = 0;
  constructor() { super(); this.hurt = (n, k, by) => { if (this.kind !== 'big' && this.kind !== 'orb') return false; if (by) { const l = (by as any).look ? (by as any).look() : [0, 0, 1]; this.vx = l[0]; this.vy = l[1]; this.vz = l[2]; this.ax = l[0] * 0.1; this.ay = l[1] * 0.1; this.az = l[2] * 0.1; this.owner = by; this.left = true; this.age = 0; this.sound('fireball', 0.7, 1.4); return true; } return false; }; }
  shootAt(tx: number, ty: number, tz: number, k = 0.1, sp = 0): this { const dx = tx - this.x, dy = ty - this.y, dz = tz - this.z, l = Math.hypot(dx, dy, dz) || 1; this.ax = (dx / l) * k; this.ay = (dy / l) * k; this.az = (dz / l) * k; this.vx = (dx / l) * sp; this.vy = (dy / l) * sp; this.vz = (dz / l) * sp; return this; }
  physics() { this.vx = (this.vx + this.ax) * this.drag; this.vy = (this.vy + this.ay) * this.drag; this.vz = (this.vz + this.az) * this.drag; this.orient(); }
  trail() { const g = this.w.game; if (this.kind === 'star') g.fx('starfall', this.x, this.y, this.z, 2); else if (this.kind === 'orb') g.fx('swirl', this.x, this.y, this.z, this.col); else { g.fx(this.kind === 'big' ? 'smoke' : 'flame', this.x, this.y, this.z, 1); } }
  boom(e?: any) {
    const g = this.w.game; this.dead = true; if (this.kind === 'big') g.explode(this.w, this.x, this.y, this.z, 1.4, { fire: true, src: this, by: this.owner }); else if (this.kind === 'orb') { g.fx('burst', this.x, this.y, this.z, this.col, 24); g.sound('explode', this.x, this.y, this.z, 0.5, 1.6); for (const o of this.w.near(this.x, this.y, this.z, 2.6, (q) => q.living && q !== this.owner) as any[]) if (o.hurt(this.dmgV, 'shot', this.owner)) this.onOrb(o); }
    else if (this.kind === 'star') { const c: any = g.spawn(this.w, 'cloud', this.x, this.y + 0.1, this.z); if (c) { c.breath = true; c.kind = 'harm'; c.owner = this.owner; c.r = 2.6; c.lifeT = 200; } g.sound('star_breath', this.x, this.y, this.z, 1, 1); } void e;
  }
  onOrb(o: any) { if (this.pow === 1) o.fire = Math.max(o.fire, 80); else if (this.pow === 2) o.addFx('slow', 80, 1); else if (this.pow === 3) o.addFx('poison', 80, 0); else if (this.pow === 4) o.push(0, 0.5, 0); }
  hitEnt(e: any) { if (e === this.owner && this.age < 20) return false; if (this.kind === 'small') { if (e.hurt?.(5, 'fire', this.owner) || e.hurt?.(5, 'shot', this.owner)) e.fire = Math.max(e.fire, 100); this.dead = true; } else { if (this.kind === 'big') e.hurt?.(6, 'shot', this.owner); this.boom(e); } return true; }
  hitBlock(h: Hit) { if (this.kind === 'small') { this.dead = true; if (this.w.game.level.rules.mobGriefing !== false || this.owner?.isPlayer || !this.owner) setFire(this.w, h.x + DX[h.face], h.y + DY[h.face], h.z + DZ[h.face]); } else this.boom(); return true; }
}
/** ハコガイの追いかける殻 */
export class Shell extends Shot {
  target: any = null; grav = 0; drag = 1; hp = 1; life = 400;
  constructor() { super(); this.hurt = () => { this.dead = true; this.w.game.fx('poof', this.x, this.y, this.z, 6); this.sound('shell_hit', 0.8); return true; }; }
  canHit(e: any) { return super.canHit(e) && e !== this.owner; }
  fly() { const t = this.target; if (t && !t.dead) { const dx = t.x - this.x, dy = t.y + t.h / 2 - this.y, dz = t.z - this.z, l = Math.hypot(dx, dy, dz) || 1, s = 0.2; this.vx += ((dx / l) * s - this.vx) * 0.12; this.vy += ((dy / l) * s - this.vy) * 0.12; this.vz += ((dz / l) * s - this.vz) * 0.12; } return false; }
  physics() { this.orient(); this.w.game.fx('starfall', this.x, this.y, this.z, 1); }
  hitEnt(e: any) { if (e.hurt?.(4, 'shot', this.owner)) e.addFx?.('levit', 200, 0); this.sound('shell_hit', 0.8); this.dead = true; return true; }
  hitBlock() { this.w.game.fx('poof', this.x, this.y, this.z, 4); this.sound('shell_hit', 0.8); this.dead = true; return true; }
}
/** 草薙の風の刃 */
export class Blade extends Shot {
  grav = 0; drag = 0.98; life = 24; dmg = 8; set = new Set<number>(); r = 0.7;
  physics() { this.orient(); if (this.age % 2 === 0) this.w.game.fx('wind', this.x, this.y, this.z, 1); const w = this.w, x = Math.floor(this.x), y = Math.floor(this.y), z = Math.floor(this.z); for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) { const s = w.get(x + a, y, z + c), b = BLOCKS[s >> 4]; if (s && (b.family === 'flower' || b.name === 'tall_grass' || b.name === 'grass_tuft' || b.name === 'fern' || b.name === 'cobweb')) { w.game.breakFx(w, x + a, y, z + c, s); w.set(x + a, y, z + c, 0); } } }
  hitEnt(e: any) { if (this.set.has(e.uid) || e === this.owner || e.tamed) return false; this.set.add(e.uid); if (e.hurt?.(this.dmg, 'player', this.owner)) e.knock?.(0.6, -this.vx, -this.vz); return false; }
  hitBlock() { this.dead = true; this.w.game.fx('wind', this.x, this.y, this.z, 6); return true; }
}
// ======================== モリ ========================
export class Mori extends Arrow {
  st: Stack = null; back = false; done = false; dmg = 8; wdrag = 0.99; constructor() { super(); this.kind = 'mori'; }
  tick() { const lo = elv(this.st, 'loyalty'), p = this.owner; if (lo && (this.stuck || this.done || this.y < -10) && p && !p.dead && p.w === this.w) this.back = true;
    if (this.back) { this.base(); this.stuck = null; const dx = p.x - this.x, dy = p.ey - 0.3 - this.y, dz = p.z - this.z, l = Math.hypot(dx, dy, dz) || 1, k = 0.05 * lo; this.vx = this.vx * 0.95 + (dx / l) * k; this.vy = this.vy * 0.95 + (dy / l) * k; this.vz = this.vz * 0.95 + (dz / l) * k; this.x += this.vx; this.y += this.vy; this.z += this.vz; this.orient(); if (l < 1.5) this.take(p); return; } super.tick(); }
  hitEnt(e: any) { if (this.done) return false; let n = 8; if (e.aquatic || e.wet) n += elv(this.st, 'impaling') * 2.5; const ok = e.hurt?.(n, 'shot', this.owner); this.done = true; if (ok) { e.knock?.(0.3, -this.vx, -this.vz); this.sound('arrow_hit', 1, 0.7); if (elv(this.st, 'channeling') && this.w.game.level.thunder > 0 && this.w.hasSky && this.w.topY(Math.floor(e.x), Math.floor(e.z)) <= e.y + 1) { this.w.game.lightning(this.w, e.x, e.y, e.z); this.w.game.award('channel'); } } this.vx *= -0.01; this.vy *= -0.1; this.vz *= -0.01; this.hitSet.add(e.uid); return false; }
  take(p: any) { if (p !== this.owner && this.owner) return; if (this.pick === 2) { this.dead = true; return; } if (!p.pickup(this.st)) { this.dead = true; this.sound('pickup', 0.5, 0.8); } }
  save() { const o = super.save(); o.type = 'mori'; o.st2 = this.st; return o; } load(d: any) { super.load(d); this.st = d.st2 || mk('mori'); this.kind = 'mori'; this.item = this.st; return this; }
}
// ======================== 花火・星の瞳 ========================
export class Rocket extends Shot {
  cols: number[] = []; big = 0; rider: any = null; fuse = 20 + rint(12); grav = 0; bolt = false; width = 0.25;
  tick() {
    this.base(); const g = this.w.game, r = this.rider; if (this.age === 1) this.sound('rocket', 0.9, 1);
    if (r && !r.dead) { if (r.glide) { const [lx, ly, lz] = r.look(); r.vx += lx * 0.1 + (lx * 1.5 - r.vx) * 0.5; r.vy += ly * 0.1 + (ly * 1.5 - r.vy) * 0.5; r.vz += lz * 0.1 + (lz * 1.5 - r.vz) * 0.5; } this.x = r.x; this.y = r.y + 0.3; this.z = r.z; }
    else if (this.bolt) { const h = this.sweep(); if (h) { this.boom(); return; } this.x += this.vx; this.y += this.vy; this.z += this.vz; this.orient(); }
    else { this.vx *= 1.05; this.vz *= 1.05; this.vy += 0.04; const h = this.w.ray(this.x, this.y, this.z, 0, 1, 0, this.vy + 0.2, Mode.COL); if (h) { this.boom(); return; } this.x += this.vx; this.y += this.vy; this.z += this.vz; }
    if (this.age % 2 === 0) g.fx('spark', this.x, this.y, this.z, 0xffe0a0); if (this.age > this.fuse) this.boom();
  }
  boom() { this.dead = true; if (this.rider && !this.cols.length) return; const g = this.w.game, c = this.cols.length ? this.cols.map((i) => parseInt((COLORS[i]?.hex || '#ffffff').slice(1), 16)) : [0xffd060]; g.fx('firework', this.x, this.y, this.z, c, this.big); g.sound('firework_boom', this.x, this.y, this.z, 3, 0.9 + Math.random() * 0.2); if (this.cols.length) for (const e of this.w.near(this.x, this.y, this.z, 5, (q) => q.living) as any[]) if (e !== this.rider) e.hurt(5 + this.cols.length * 2, 'explode', this.owner); }
}
export class EyeShot extends Shot {
  tx = 0; tz = 0; persist = false; life = 100; grav = 0;
  tick() { this.base(); const dx = this.tx - this.x, dz = this.tz - this.z, d = Math.hypot(dx, dz) || 1, near = d < 12; const s = Math.min(0.35, 0.08 + this.age * 0.01); this.vx = (dx / d) * s; this.vz = (dz / d) * s; this.vy = near ? -0.12 : this.age < 40 ? 0.14 : 0.02; this.x += this.vx; this.y += this.vy; this.z += this.vz; this.w.game.fx('starfall', this.x, this.y, this.z, 1); if (this.age > 80) { this.dead = true; const g = this.w.game; if (chance(0.2) && !g.player.creative) { g.fx('item_break', this.x, this.y, this.z, 'star_eye'); g.sound('glass_break', this.x, this.y, this.z, 0.8, 1.4); } else if (!g.player.creative) g.drop(this.w, this.x, this.y, this.z, mk('star_eye')); } }
}
// ======================== 釣り ========================
export class Bobber extends Shot {
  hooked: any = null; bite = 0; wait = 0; lure = 0; luck = 0; hand = 0; inW = false; persist = false; life = 1e9; approach = 0; ang = 0;
  tick() {
    this.base(); const p = this.owner, w = this.w, g = w.game; if (!p || p.dead || p.w !== w || p.dist(this) > 34 || !(p.hand?.i === 'fishing_rod' || p.off?.i === 'fishing_rod')) { this.dead = true; if (p) p.hook = null; return; }
    if (this.hooked) { if (this.hooked.dead) this.hooked = null; else { this.x = this.hooked.x; this.y = this.hooked.y + this.hooked.h * 0.8; this.z = this.hooked.z; return; } }
    const X = Math.floor(this.x), Y = Math.floor(this.y), Z = Math.floor(this.z), fh = w.fluidH(X, Y, Z, B.water), d = fh ? Y + fh - this.y : 0;
    if (fh && d > 0) {
      if (!this.inW) { this.inW = true; this.sound('splash', 0.3, 1.4); g.fx('splash', this.x, Y + fh, this.z, 8, 0.2); this.wait = this.next(); }
      this.vx *= 0.8; this.vz *= 0.8; this.vy = this.vy * 0.8 + (d > 0.12 ? 0.04 : -0.02) - (this.bite > 0 ? 0.05 : 0);
      if (this.bite > 0) { if (--this.bite === 0) { this.wait = this.next(); } if (this.age % 3 === 0) g.fx('splash', this.x, Y + fh, this.z, 3, 0.2); }
      else if (this.wait > 0) { this.wait -= w.hasSky && g.rainAt(X, Y + 1, Z) && chance(0.25) ? 2 : 1; if (this.wait <= 0) { this.approach = 20 + rint(40); this.ang = Math.random() * 6.28; } }
      else if (this.approach > 0) { this.approach--; this.ang += rfloat(-0.1, 0.1); const k = this.approach * 0.1; g.fx('wake', this.x + Math.sin(this.ang) * k, Y + fh + 0.02, this.z + Math.cos(this.ang) * k); if (this.approach === 0) { this.bite = 24 + rint(20); this.vy -= 0.25; this.sound('splash', 0.35, 1); g.fx('splash', this.x, Y + fh, this.z, 14, 0.3); if (p.isPlayer) g.vibrate(40); } }
    } else { this.vy -= 0.03; this.vx *= 0.92; this.vz *= 0.92; this.vy *= 0.98; }
    const l = Math.hypot(this.vx, this.vy, this.vz); if (l > 1e-4 && !this.inW) { const h = this.sweep(); if (h) { if (h.e) { this.hooked = h.e; return; } this.vx = this.vz = 0; this.vy = 0; const k = Math.max(0, h.d - 0.1) / l; this.x += this.vx * k; this.y += this.vy * k; this.z += this.vz * k; return; } } this.x += this.vx; this.y += this.vy; this.z += this.vz;
  }
  canHit(e: any) { return super.canHit(e) && e !== this.owner && (e.living || e.type === 'boat' || e.cart); }
  next() { return Math.max(20, rrange(100, 600) - this.lure * 100); }
  /** たぐる。釣りざおのいたみを返す */
  reel(): number {
    const p = this.owner, w = this.w, g = w.game; this.dead = true; p.hook = null; const dx = p.x - this.x, dy = p.y - this.y, dz = p.z - this.z;
    if (this.hooked) { const e = this.hooked; e.push(dx * 0.1, dy * 0.1 + 0.1, dz * 0.1); return e.type === 'item' ? 3 : 5; }
    if (this.bite > 0) {
      const open = this.openWater(), l = this.luck + p.amp('luck'), r = Math.random(), tr = open ? 0.05 + l * 0.021 : 0, ju = 0.1 - l * 0.02; const kind = r < tr ? 'treasure' : r < tr + Math.max(0, ju) ? 'junk' : 'fish', s = rollLoot(kind, rint(2e9))[0]; if (kind === 'fish' && w.biome(Math.floor(this.x), Math.floor(this.z)) === 0) void 0;
      const e = g.drop(w, this.x, this.y + 0.2, this.z, s, 0); if (e) { e.vx = dx * 0.1; e.vy = dy * 0.1 + Math.sqrt(Math.hypot(dx, dy, dz)) * 0.08; e.vz = dz * 0.1; e.delay = 0; } g.dropXp(w, p.x, p.y + 0.5, p.z, 1 + rint(6)); p.stat('fished'); g.award(kind === 'treasure' ? 'treasure' : 'fish'); return 1;
    }
    return this.inW ? 0 : 2;
  }
  openWater() { const X = Math.floor(this.x), Y = Math.floor(this.y), Z = Math.floor(this.z); for (let a = -2; a <= 2; a++) for (let c = -2; c <= 2; c++) { const s = this.w.get(X + a, Y, Z + c) >> 4; if (s !== B.water && !WATERY[s] && s !== B.lily_pad) return false; } return true; }
}
void enchanted;
MAKE.arrow = () => new Arrow(); MAKE.thrown = () => new Thrown(); MAKE.fireball = () => new Fireball(); MAKE.shell = () => new Shell(); MAKE.blade = () => new Blade(); MAKE.mori = () => new Mori(); MAKE.rocket = () => new Rocket(); MAKE.eye = () => new EyeShot(); MAKE.bobber = () => new Bobber();
