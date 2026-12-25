// 物・経験値・落ちるブロック・爆薬・額ぶちなど
import { Entity, MAKE } from './entity';
import { Living } from './living';
import { B, BLOCKS, SHAPE, SOLID } from "../world/blocks";
import { AABB, DX, DY, DZ, chance, clamp, rfloat, rint } from '../core/util';
import { canReplace, canStay, drops } from '../world/rules';
import { ITEM, POTIONS, Stack, copy, maxOf, mk, same } from '../item/items';
import { Bag } from '../item/inventory';

// ======================== 落ちている物 ========================
export class ItemEnt extends Entity {
  type = 'item'; s: Stack = null; delay = 10; life = 6000; width = 0.25; h = 0.25; persist = true; spin = Math.random() * 6.28; hp = 5; thrower: any = null; ghost = true;
  constructor() { super(); this.hurt = (n, k) => { if (this.s && (this.s.i.startsWith('meteor') || this.s.i === 'raw_meteor') && (k === 'fire' || k === 'lava')) return false; this.hp -= n; if (this.hp <= 0) this.dead = true; return true; }; }
  tick() {
    this.base(); if (this.delay > 0) this.delay--; if (this.age > this.life || !this.s || this.s.n <= 0) { this.dead = true; return; }
    this.fluids(); const m = this.s.i.startsWith('meteor'); if (this.hot) { if (m) { this.vy = Math.min(0.1, this.vy + 0.06); this.fire = 0; } else if (chance(0.1)) this.sound('fizz', 0.3, 2); } if (this.fire > 0) { this.fire--; if (this.age % 10 === 0) this.hurt(1, 'fire'); }
    if (this.wet) { this.vx *= 0.96; this.vz *= 0.96; this.vy += this.wet > 0.12 ? 0.008 : 0; if (this.vy > 0.06) this.vy = 0.06; if (this.wet <= 0.12) this.vy -= 0.02; } else this.vy -= 0.04;
    if (this.w.hits(this.box(-0.02))) this.eject();
    if (!this.ground || Math.abs(this.vx) + Math.abs(this.vz) > 0.001 || (this.age + this.uid) % 4 === 0) this.move(this.vx, this.vy, this.vz);
    const f = this.ground ? BLOCKS[this.floorAt()[3] >> 4].slip * 0.98 : 0.98; this.vx *= f; this.vz *= f; this.vy *= 0.98; if (this.ground) this.vy = Math.max(0, this.vy * -0.5);
    if (this.age % 20 === 0 && this.s.n < maxOf(this.s)) for (const e of this.w.near(this.x, this.y, this.z, 0.9, (q) => q !== this && q.type === 'item') as ItemEnt[]) { if (same(e.s, this.s) && e.s.n + this.s.n <= maxOf(this.s)) { this.s.n += e.s.n; e.dead = true; this.age = Math.min(this.age, e.age); this.delay = Math.max(this.delay, e.delay); } }
    const p = this.w.game.player; if (this.delay <= 0 && p.hp > 0 && !p.spectator && !p.dead && p.w === this.w && Math.abs(p.x - this.x) < 1.35 && Math.abs(p.z - this.z) < 1.35 && this.y > p.y - 0.6 && this.y < p.y + p.h + 0.4) { const n = this.s.n, r = p.pickup(this.s); if (!r || r.n < n) { this.w.game.collect(this, p); this.sound('pickup', 0.25, rfloat(1.2, 2)); if (!r) this.dead = true; else this.s = r; } }
  }
  eject() { const x = Math.floor(this.x), y = Math.floor(this.y), z = Math.floor(this.z); let bd = 9, b = 1; for (const d of [1, 2, 3, 4, 5]) if (!SOLID[this.w.get(x + DX[d], y + DY[d], z + DZ[d]) >> 4]) { const q = d === 1 ? y + 1 - this.y : d === 2 ? this.z - z : d === 3 ? z + 1 - this.z : d === 4 ? this.x - x : x + 1 - this.x; if (q < bd) { bd = q; b = d; } } this.vx += DX[b] * 0.1; this.vy += DY[b] * 0.15; this.vz += DZ[b] * 0.1; this.x += DX[b] * 0.08; this.y += DY[b] * 0.1; this.z += DZ[b] * 0.08; }
  data() { return { s: this.s, a: this.age, dl: this.delay }; } load(d: any) { this.s = d.s; this.age = d.a || 0; this.delay = d.dl || 0; if (!this.s || !ITEM[this.s.i]) this.dead = true; return this; }
}
// ======================== 経験値 ========================
export class XpOrb extends Entity {
  type = 'xp'; n = 1; width = 0.4; h = 0.4; persist = true; ghost = true; spin = Math.random() * 6;
  tick() {
    this.base(); if (this.age > 6000) { this.dead = true; return; } this.fluids(); this.vy -= this.wet ? -0.01 : 0.03; if (this.hot) { this.vy = 0.2; this.vx = rfloat(-0.1, 0.1); this.vz = rfloat(-0.1, 0.1); }
    const p = this.w.game.player; if (p.hp > 0 && !p.spectator && p.w === this.w) { const dx = p.x - this.x, dy = p.y + p.h * 0.5 - this.y, dz = p.z - this.z, d = Math.hypot(dx, dy, dz); if (d < 8) { const k = 1 - d / 8; this.vx += (dx / d) * k * k * 0.1; this.vy += (dy / d) * k * k * 0.1; this.vz += (dz / d) * k * k * 0.1; } if (d < 1.4 && p.xpCd <= 0 && this.age > 4) { p.xpCd = 2; p.addXp(this.n); this.sound('xp', 0.25, rfloat(0.55, 1.25)); this.dead = true; return; } }
    if (this.age % 20 === 0) for (const e of this.w.near(this.x, this.y, this.z, 0.7, (q) => q !== this && q.type === 'xp') as XpOrb[]) if (e.n + this.n < 200) { this.n += e.n; e.dead = true; }
    this.move(this.vx, this.vy, this.vz); const f = this.ground ? 0.6 * 0.98 : 0.98; this.vx *= f; this.vz *= f; this.vy *= 0.98; if (this.ground) this.vy = Math.max(0, this.vy * -0.9);
  }
  data() { return { n: this.n, a: this.age }; } load(d: any) { this.n = d.n || 1; this.age = d.a || 0; return this; }
}
// ======================== 落ちるブロック ========================
export class Falling extends Entity {
  type = 'falling'; s = 0; width = 0.98; h = 0.98; persist = true; t = 0; ghost = true;
  tick() {
    this.base(); this.t++; const w = this.w; this.vy -= 0.04; this.move(this.vx, this.vy, this.vz); this.vx *= 0.98; this.vy *= 0.98; this.vz *= 0.98; const f0 = this.fall;
    const x = Math.floor(this.x), y = Math.floor(this.y + 0.02), z = Math.floor(this.z); if (this.s >> 4 === B.anvil && this.vy < -0.3) for (const e of w.inBox(this.box(), (q) => q.living) as any[]) e.hurt(Math.min(40, Math.ceil(-this.vy * 14)), 'anvil');
    if (this.ground) {
      this.dead = true; const o = w.get(x, y, z), id = this.s >> 4, g = w.game; if (o >> 4 === B.moving_block) { this.dead = false; return; }
      if (canReplace(o) && !(o >> 4 === id)) { if (o && o >> 4 !== B.water && o >> 4 !== B.lava) g.breakFx(w, x, y, z, o); w.set(x, y, z, this.s); if (id === B.anvil) { g.sound('anvil_land', x + 0.5, y + 0.5, z + 0.5, 1, 1); } else g.blockSound(w, 'place', this.s, x, y, z); }
      else for (const s of drops(w, x, y, z, this.s, null)) g.drop(w, this.x, this.y, this.z, s);
      void f0; void canStay;
    } else if (this.t > 600 || this.y < -10) this.dead = true;
  }
  data() { return { s: this.s }; } load(d: any) { this.s = d.s; return this; }
}
/** 火のついた爆薬 */
export class Primed extends Entity {
  type = 'primed'; fuse = 80; width = 0.98; h = 0.98; persist = true; by: any = null; ghost = true; big = 4;
  tick() { this.base(); if (this.fuse-- <= 0) { this.dead = true; this.w.game.explode(this.w, this.x, this.y + 0.06, this.z, this.big, { src: this, by: this.by }); return; } this.fluids(); this.vy -= 0.04; this.move(this.vx, this.vy, this.vz); const f = this.ground ? 0.7 : 0.98; this.vx *= f; this.vy *= 0.98; this.vz *= f; if (this.age % 2 === 0) this.w.game.fx('smoke', this.x, this.y + 1.05, this.z, 1); if (this.age % 3 === 0) this.w.game.fx('spark', this.x, this.y + 1.05, this.z, 0xffc040); }
  data() { return { fuse: this.fuse }; } load(d: any) { this.fuse = d.fuse ?? 80; return this; }
}
/** いなずま */
export class Bolt extends Entity { type = 'bolt'; seed = rint(1e6); width = 0; h = 0; ghost = true; life = 8; tick() { this.base(); if (this.age > this.life) this.dead = true; } }
/** ただよう雲 */
export class Cloud extends Entity {
  type = 'cloud'; kind = 'water'; r = 3; lifeT = 600; ghost = true; width = 0.1; h = 0.4; breath = false; owner: any = null; seen = new Map<number, number>();
  tick() { this.base(); const g = this.w.game, R = this.r * (1 - this.age / this.lifeT); if (this.age > this.lifeT || R < 0.4) { this.dead = true; return; } const p = POTIONS[this.kind] || POTIONS.water, col = this.breath ? 0xb46aff : p.col; for (let k = 0; k < 3; k++) { const a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * R; g.fx('cloud', this.x + Math.cos(a) * d, this.y + 0.1, this.z + Math.sin(a) * d, col); }
    if (this.age > 10 && this.age % 5 === 0) for (const e of this.w.inBox([this.x - R, this.y - 0.5, this.z - R, this.x + R, this.y + 1, this.z + R], (q) => q.living && q !== this.owner) as any[]) { if (e.type === 'hoshikui' || Math.hypot(e.x - this.x, e.z - this.z) > R || (this.seen.get(e.uid) || 0) > this.age) continue; this.seen.set(e.uid, this.age + 20); if (this.breath) e.hurt(6, 'magic', this.owner); else { for (const [f, t, a] of p.fx) e.addFx(f, Math.max(1, Math.floor(t / 4)), a, false, this.owner); this.r -= 0.3; } } }
}
// ======================== 額ぶち・掛け軸・鎧かけ ========================
export abstract class Hanging extends Entity {
  d = 2; persist = true; ghost = false; W = 0.75; H = 0.75; bx = 0; by = 0; bz = 0;
  constructor() { super(); this.hurt = (n, k, by) => { if (this.dead) return false; if (this.onBreak(by)) return true; this.drop(by); return true; }; }
  onBreak(by: any) { return false; } abstract item(): string;
  drop(by?: any) { this.dead = true; this.sound('break_wood', 0.7); if (!(by?.isPlayer && by.creative)) this.w.game.drop(this.w, this.x, this.y + 0.2, this.z, mk(this.item())); }
  setup(x: number, y: number, z: number, d: number) { this.bx = x; this.by = y; this.bz = z; this.d = d; this.width = d < 2 ? this.W : this.W; this.h = d < 2 ? 0.1 : this.H; const o = 0.47; this.put(x + 0.5 - DX[d] * o, d === 1 ? y : d === 0 ? y + 0.9 : y + 0.5 - this.H / 2, z + 0.5 - DZ[d] * o); }
  box(g = 0): AABB { const d = this.d, t = 0.0625 + g, w = this.W / 2 + g; if (d < 2) return [this.x - w, this.y - g, this.z - w, this.x + w, this.y + 0.1 + g, this.z + w]; return d < 4 ? [this.x - w, this.y - g, this.z - t, this.x + w, this.y + this.H + g, this.z + t] : [this.x - t, this.y - g, this.z - w, this.x + t, this.y + this.H + g, this.z + w]; }
  stay() { const d = this.d ^ 1; return SOLID[this.w.get(this.bx + DX[d], this.by + DY[d], this.bz + DZ[d]) >> 4] > 0; }
  tick() { this.base(); if (this.age % 20 === 0 && this.w.loaded(this.bx + DX[this.d ^ 1], this.bz + DZ[this.d ^ 1]) && !this.stay()) this.drop(); }
  data(): any { return { d: this.d, bx: this.bx, by: this.by, bz: this.bz }; } load(d: any) { if (d.d !== undefined) this.setup(d.bx ?? Math.floor(d.x), d.by ?? Math.floor(d.y), d.bz ?? Math.floor(d.z), d.d); return this; }
}
export class Frame extends Hanging {
  type = 'item_frame'; s: Stack = null; rot = 0; item() { return 'item_frame'; }
  onBreak(by: any) { if (this.s) { if (!(by?.isPlayer && by.creative)) this.w.game.drop(this.w, this.x, this.y + 0.2, this.z, this.s); this.s = null; this.sound('frame_out', 0.6); this.upd(); return true; } return false; }
  drop(by?: any) { if (this.s && !(by?.isPlayer && by.creative)) this.w.game.drop(this.w, this.x, this.y + 0.2, this.z, this.s); super.drop(by); }
  interact(p: any, s: Stack) { if (this.s) { this.rot = (this.rot + 1) & 7; this.sound('frame_turn', 0.6); } else if (s) { this.s = copy(s, 1); p.consume(p._hand || 0); this.sound('frame_in', 0.6); } else return false; this.upd(); return true; }
  upd() { const d = this.d ^ 1; this.w.notify(this.bx + DX[d], this.by + DY[d], this.bz + DZ[d]); }
  data() { return { ...super.data(), s: this.s, rot: this.rot }; } load(d: any) { super.load(d); this.s = d.s && ITEM[d.s.i] ? d.s : null; this.rot = d.rot || 0; return this; }
}
export const PAINT: [string, number, number][] = [['fuji', 2, 2], ['wave', 2, 1], ['sakura', 1, 2], ['crane', 1, 2], ['moon', 1, 1], ['goldfish', 1, 1], ['bamboo', 1, 2], ['mask', 1, 1], ['castle', 2, 2], ['koi', 2, 1], ['whale', 3, 2], ['maple', 1, 1]];
export class Painting extends Hanging {
  type = 'painting'; k = 0; item() { return 'painting'; }
  fit(): boolean { const ok: number[] = []; const x = this.bx, y = this.by, z = this.bz, d = this.d; for (let i = 0; i < PAINT.length; i++) { this.k = i; this.size(); this.setup(x, y, z, d); if (this.stay()) ok.push(i); } if (!ok.length) return false; const big = Math.max(...ok.map((i) => PAINT[i][1] * PAINT[i][2])), l = ok.filter((i) => PAINT[i][1] * PAINT[i][2] >= big * (chance(0.6) ? 1 : 0)); this.k = l[rint(l.length)]; this.size(); this.setup(x, y, z, d); return true; }
  size() { this.W = PAINT[this.k][1] - 0.02; this.H = PAINT[this.k][2] - 0.02; }
  setup(x: number, y: number, z: number, d: number) { super.setup(x, y, z, d); this.width = this.W; const [, w, h] = PAINT[this.k], ox = w % 2 === 0 ? 0.5 : 0, sx = d === 2 || d === 4 ? 1 : -1; if (d < 4) this.x += ox * sx; else this.z += ox * sx; this.y = this.py = y + 0.01 - (h > 2 ? 1 : 0); this.px = this.x; this.pz = this.z; }
  stay() { const [, w, h] = PAINT[this.k], d = this.d ^ 1, b = this.box(); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const X = this.d < 4 ? Math.floor(b[0] + 0.01 + i + 0.4) : this.bx, Z = this.d < 4 ? this.bz : Math.floor(b[2] + 0.01 + i + 0.4), Y = Math.floor(this.y + 0.2) + j; if (!SOLID[this.w.get(X + DX[d], Y, Z + DZ[d]) >> 4]) return false; if (SOLID[this.w.get(X, Y, Z) >> 4]) return false; } return !this.w.inBox(this.box(-0.03), (e) => e !== this && (e.type === 'painting' || e.type === 'item_frame')).length; }
  data() { return { ...super.data(), k: this.k }; } load(d: any) { this.k = d.k || 0; this.size(); super.load(d); return this; }
}
export class ArmorStand extends Living {
  type = 'armor_stand'; hp = 4; maxHp = 4; width = 0.5; h = 1.9; hitT = -99; ghost = false; still = true; lastHitT = 0;
  constructor() { super(); this.kbRes = 1; this.hurt = this.damage = (n: number, k: string, by?: any) => { if (this.dead) return false; if (k === 'explode' || k === 'void') { this.smash(); return true; } if (!by) return false; if (by.isPlayer && by.creative) { this.dead = true; this.w.game.fx('poof', this.x, this.y + 1, this.z, 8); return true; } if (this.age - this.hitT < 12) this.smash(); this.hitT = this.age; this.sound('hit_wood', 0.8); return true; }; }
  smash() { this.dead = true; this.sound('break_wood', 1); this.w.game.fx('step', this.x, this.y + 1, this.z, B.oak_planks << 4, 14); this.w.game.drop(this.w, this.x, this.y + 0.5, this.z, mk('armor_stand')); for (const s of this.eq) if (s) this.w.game.drop(this.w, this.x, this.y + 0.8, this.z, s); }
  tick() { this.base(); this.fluids(); this.vy -= 0.08; this.move(this.vx, this.vy, this.vz); const f = this.ground ? 0.5 : 0.95; this.vx *= f; this.vz *= f; this.vy *= 0.98; this.hyaw = this.bodyYaw = this.yaw; }
  interact(p: any, s: Stack) { const h = p._hand || 0; let k = -1; if (s) { const sl = ITEM[s.i].slot; k = sl >= 0 ? 2 + sl : 0; } else { const y = (p._hity ?? this.y + 1) - this.y; const o = y > 1.5 ? [2, 3, 0] : y > 0.9 ? [3, 0, 2] : y > 0.45 ? [4, 5, 0] : [5, 4, 0]; for (const q of [...o, 0, 1, 2, 3, 4, 5]) if (this.eq[q]) { k = q; break; } } if (k < 0) return false; const o = this.eq[k]; this.eq[k] = s ? copy(s, 1) : null; if (s) { if (p.creative) { if (o) p.give(o); } else if (s.n > 1) { s.n--; if (o) p.give(o); p.invDirty = true; } else p.setHand(h, o); } else p.setHand(h, o); this.sound('equip', 0.8); return true; }
}
/** 星の結晶(星喰いクジラを癒やす) */
export class StarCrystal extends Entity {
  type = 'star_crystal'; width = 1.6; h = 1.6; persist = true; beam: [number, number, number] = null; fireproof = true;
  constructor() { super(); this.hurt = (n, k, by) => { if (this.dead) return false; this.dead = true; if (k !== 'explode') this.w.game.explode(this.w, this.x, this.y + 0.6, this.z, 6, { src: this, by }); this.w.game.crystalDead(this, by); return true; }; }
  tick() { this.base(); }
}
MAKE.item = () => new ItemEnt(); MAKE.xp = () => new XpOrb(); MAKE.falling = () => new Falling(); MAKE.primed = () => new Primed(); MAKE.bolt = () => new Bolt(); MAKE.cloud = () => new Cloud(); MAKE.item_frame = () => new Frame(); MAKE.painting = () => new Painting(); MAKE.armor_stand = () => new ArmorStand(); MAKE.star_crystal = () => new StarCrystal();
void SHAPE; void Bag; void clamp; void rfloat;
