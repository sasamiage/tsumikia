// 舟とトロッコ
import { Entity, MAKE } from './entity';
import { B, BLOCKS, SHAPE, SOLID, Shape } from '../world/blocks';
import { AABB, chance, clamp, rfloat, rint, wrapAngle } from '../core/util';
import { ITEM, Stack, mk } from '../item/items';
import { Bag } from '../item/inventory';
import { pullIn } from '../world/blockents';
import * as C from '../world/circuit';

abstract class Vehicle extends Entity {
  dmgT = 0; dmgV = 0; dir = 1; persist = true; items: Stack[] = null; bag: Bag = null;
  constructor() { super(); this.hurt = (n, k, by: any) => { if (this.dead) return false; this.dmgT = 10; this.dir = -this.dir; this.dmgV += n * 10; const cr = by?.isPlayer && by.creative; if (cr || this.dmgV > 40 || k === 'explode' || k === 'void') this.smash(cr, by, k); else this.sound('hit_wood', 0.6); return true; }; }
  abstract item(): string[];
  smash(cr: boolean, by: any, k: string) { this.dead = true; for (const r of this.riders.slice()) r.dismount(); if (this.items) for (const s of this.items) if (s) this.w.game.drop(this.w, this.x, this.y + 0.3, this.z, s); if (!cr && this.w.game.level.rules.doMobLoot !== false) for (const i of this.item()) this.w.game.drop(this.w, this.x, this.y + 0.3, this.z, mk(i)); this.sound('break_wood', 0.7); void by; void k; }
  decay() { if (this.dmgT > 0) this.dmgT--; if (this.dmgV > 0) this.dmgV--; }
  void() { this.dead = true; }
  makeBag(n: number) { this.items ||= new Array(n).fill(null); this.bag = new Bag(this.items); }
}
// ======================== 舟 ========================
export class Boat extends Vehicle {
  type = 'boat'; width = 1.375; h = 0.5625; wood = 'oak'; chest = false; vyaw = 0; row = 0; prow = 0; bub = 0; surf = 0; out = 0;
  init(d: any) { if (d.wood) this.wood = d.wood; if (d.chest) { this.chest = true; this.makeBag(27); } }
  item() { return this.chest ? ['chest_boat'] : [this.wood + '_boat']; }
  seats() { return this.chest ? 1 : 2; }
  seatPos(k: number, e: Entity): [number, number, number] { const n = this.riders.length, f = n > 1 ? (k === 0 ? 0.25 : -0.55) : this.chest ? 0.2 : 0; return [this.x - Math.sin(this.yaw) * f, this.y + (e.isPlayer ? -0.22 : 0.05), this.z - Math.cos(this.yaw) * f]; }
  interact(p: any, s: Stack) { if (p.sneak && this.chest) { this.w.game.openCart(this); return true; } if (p.ride === this) return false; if (this.riders.length < this.seats()) { p.mount(this); this.w.game.award('boat'); return true; } if (this.chest) { this.w.game.openCart(this); return true; } void s; return false; }
  tick() {
    this.base(); this.decay(); const w = this.w, b = this.box(); let sf = 0; const wasY = this.vy;
    for (let y = Math.floor(b[1] - 0.05); y <= Math.floor(b[4]); y++) for (let z = Math.floor(b[2]); z <= Math.floor(b[5]); z++) for (let x = Math.floor(b[0]); x <= Math.floor(b[3]); x++) { const h = w.fluidH(x, y, z, B.water); if (h) sf = Math.max(sf, y + h); }
    let fr = 0.9; const inW = sf > this.y + 0.02;
    if (inW) { const d = sf - this.y - 0.36; this.vy = this.vy * 0.75 + clamp(d * 0.12, -0.04, 0.09); this.fall = 0; }
    else { this.vy -= 0.04; if (this.ground) { let sl = 0, n = 0; for (let z = Math.floor(b[2]); z <= Math.floor(b[5]); z++) for (let x = Math.floor(b[0]); x <= Math.floor(b[3]); x++) { const s = w.get(x, Math.floor(this.y - 0.1), z); if (s && SOLID[s >> 4]) { sl += BLOCKS[s >> 4].slip; n++; } } fr = n ? sl / n : 0.6; if (fr <= 0.61) fr = 0.5; } else fr = 0.95; }
    const p: any = this.riders.find((r) => r.isPlayer); this.prow = this.row;
    if (p && this.riders[0] === p) { let f = 0; if (p.ms < -0.1) this.vyaw += 0.0175 * -p.ms; if (p.ms > 0.1) this.vyaw -= 0.0175 * p.ms; if (Math.abs(p.ms) > 0.1 && !p.mf) f += 0.005; if (p.mf > 0) f += 0.04 * p.mf; if (p.mf < 0) f += 0.007 * p.mf; this.vx -= Math.sin(this.yaw) * f; this.vz -= Math.cos(this.yaw) * f; if (p.mf || p.ms) { this.row += p.mf >= 0 ? 0.16 : -0.1; if (inW && Math.floor(this.row / Math.PI) !== Math.floor(this.prow / Math.PI)) this.sound('paddle', 0.35); } }
    this.vx *= fr; this.vz *= fr; this.vyaw *= inW ? 0.9 : Math.max(0.8, Math.min(0.96, fr)); this.yaw += this.vyaw; if (p) p.yaw += this.vyaw;
    const f0 = this.fall; this.move(this.vx, this.vy, this.vz); if (this.ground && f0 > 3.2 && !inW && wasY < -0.3) { this.smash(false, null, 'fall'); return; }
    if (inW && Math.hypot(this.vx, this.vz) > 0.12 && this.age % 3 === 0) w.game.fx('wake', this.x + Math.sin(this.yaw) * 0.7, sf + 0.02, this.z + Math.cos(this.yaw) * 0.7);
    if (this.age % 5 === 0 && this.riders.length < this.seats()) for (const e of w.inBox(this.box(0.1), (q: any) => q.living && !q.isPlayer && !q.ride && !q.riders.length && q.width < 1.2 && !q.aquatic && q.type !== 'donguri' && q.type !== 'armor_stand' && !q.leash) as any[]) { if (this.riders.length < this.seats() && !(p && e.hostile)) e.mount(this); }
    for (const e of w.inBox(this.box(0.02), (q) => (q as any).type === 'boat' && q !== this)) { const dx = this.x - e.x, dz = this.z - e.z, l = Math.hypot(dx, dz) || 1; this.vx += (dx / l) * 0.03; this.vz += (dz / l) * 0.03; }
  }
  data() { return { wood: this.wood, chest: this.chest, items: this.items }; } load(d: any) { this.wood = d.wood || 'oak'; if (d.chest) { this.chest = true; this.items = d.items || null; this.makeBag(27); } return this; }
}
// ======================== トロッコ ========================
const EX: number[][][] = [[[0, 0, -1], [0, 0, 1]], [[-1, 0, 0], [1, 0, 0]], [[-1, -1, 0], [1, 0, 0]], [[-1, 0, 0], [1, -1, 0]], [[0, 0, -1], [0, -1, 1]], [[0, -1, -1], [0, 0, 1]], [[0, 0, 1], [1, 0, 0]], [[0, 0, 1], [-1, 0, 0]], [[0, 0, -1], [-1, 0, 0]], [[0, 0, -1], [1, 0, 0]]];
export class Cart extends Vehicle {
  cart = true; width = 0.98; h = 0.7; kind = ''; fuel = 0; pushX = 0; pushZ = 0; fuse = -1; on = true; cd = 0; pit = 0; ppit = 0; flip = false; snd = 0;
  constructor(public t: string) { super(); this.type = t; this.kind = t.replace('_minecart', '').replace('minecart', ''); if (this.kind === 'chest') this.makeBag(27); if (this.kind === 'hopper') this.makeBag(5); }
  item() { return [this.t]; }
  smash(cr: boolean, by: any, k: string) { if (this.kind === 'keg' && (k === 'explode' || k === 'fire' || this.fuse >= 0)) { this.dead = true; this.w.game.explode(this.w, this.x, this.y + 0.3, this.z, 4 + Math.random() * 1.5 * Math.min(5, Math.hypot(this.vx, this.vz) * 10), { src: this, by }); return; } super.smash(cr, by, k); }
  seatPos(k: number, e: Entity): [number, number, number] { return [this.x, this.y + (e.isPlayer ? -0.25 : 0.1), this.z]; }
  seats() { return this.kind ? 0 : 1; }
  interact(p: any, s: Stack) { if (this.kind === 'chest' || this.kind === 'hopper') { this.w.game.openCart(this); return true; } if (this.kind === 'furnace') { if (s && (s.i === 'coal' || s.i === 'charcoal')) { this.fuel = Math.min(32000, this.fuel + 3600); p.consume(p._hand || 0); const dx = this.x - p.x, dz = this.z - p.z, l = Math.hypot(dx, dz) || 1; this.pushX = dx / l; this.pushZ = dz / l; return true; } return false; } if (this.kind === 'keg') { if (s && (s.i === 'flint_and_steel' || s.i === 'fire_charge')) { this.light(); return true; } return false; } if (!this.riders.length && !p.sneak) { p.mount(this); this.w.game.award('cart'); return true; } return false; }
  light() { if (this.fuse < 0) { this.fuse = 80; this.sound('fuse', 1); } }
  max() { return this.wet ? 0.2 : 0.4; }
  railAt(): [number, number, number, number] { const x = Math.floor(this.x), z = Math.floor(this.z); for (const y of [Math.floor(this.y), Math.floor(this.y) - 1]) { const s = this.w.get(x, y, z); if (SHAPE[s >> 4] === Shape.RAIL) return [x, y, z, s]; } return null; }
  pos(): [number, number, number] { const r = this.railAt(); if (!r) return null; const [x, y, z, s] = r, m = s >> 4 === B.rail ? s & 15 : s & 7, [a, b] = EX[m] || EX[0]; const i = x + 0.5 + a[0] * 0.5, j = y + 0.0625 + a[1] * 0.5, k = z + 0.5 + a[2] * 0.5, dx = b[0] * 0.5 - a[0] * 0.5, dy = (b[1] - a[1]) * 0.5 * 2, dz = b[2] * 0.5 - a[2] * 0.5; let t = dx === 0 ? this.z - z : dz === 0 ? this.x - x : ((this.x - i) * dx + (this.z - k) * dz) * 2; t = clamp(t, 0, 1); void j; const base = y + 0.0625, ya = base + (a[1] < 0 ? 0 : (a[1] !== b[1] ? 1 : 0)), yb = base + (b[1] < 0 ? 0 : (a[1] !== b[1] ? 1 : 0)); void dy; return [i + dx * t, ya + (yb - ya) * t, k + dz * t]; }
  tick() {
    this.base(); this.decay(); const w = this.w, g = w.game; this.wet = w.inFluid(this.box(-0.1), B.water);
    if (this.fuse >= 0) { if (this.fuse-- === 0) { this.smash(false, null, 'explode'); return; } g.fx('smoke', this.x, this.y + 0.9, this.z, 1); }
    this.vy -= 0.04; const r = this.railAt(), ox = this.x, oz = this.z, oy = this.y;
    if (r) this.track(r); else { const m = this.max(); this.vx = clamp(this.vx, -m, m); this.vz = clamp(this.vz, -m, m); if (this.ground) { this.vx *= 0.5; this.vy *= 0.5; this.vz *= 0.5; } this.move(this.vx, this.vy, this.vz); if (!this.ground) { this.vx *= 0.95; this.vy *= 0.95; this.vz *= 0.95; } }
    const dx = this.x - ox, dz = this.z - oz, dy = this.y - oy, sp = Math.hypot(dx, dz); this.ppit = this.pit;
    if (sp > 0.01) { let y = Math.atan2(-dx, -dz); if (Math.abs(wrapAngle(y - this.yaw)) > Math.PI / 2) y += Math.PI; const d = wrapAngle(y - this.yaw); this.yaw += clamp(d, -0.6, 0.6); this.pit = r ? Math.atan2(dy * (Math.cos(this.yaw) * -dz + Math.sin(this.yaw) * -dx > 0 ? 1 : -1), sp) : this.pit * 0.8; if (this.snd++ % 6 === 0) this.sound('cart', Math.min(0.5, sp), 0.8 + sp); }
    if (this.kind === 'hopper' && this.on) { if (this.cd > 0) this.cd--; else if (pullIn(w, this.bag, Math.floor(this.x), Math.floor(this.y + 1.2), Math.floor(this.z)) || this.suck()) this.cd = 7; }
    if (this.kind === 'furnace' && this.fuel > 0) { this.fuel--; if (chance(0.25)) g.fx('smoke', this.x, this.y + 1, this.z, 1); }
    for (const e of w.inBox(this.box(0.15), (q) => q !== this && !q.ghost && (q.living || q.cart) && q.ride !== this) as any[]) {
      if (!this.kind && !this.riders.length && e.living && !e.isPlayer && !e.ride && sp > 0.02 && e.type !== 'haniwa' && e.width < 1.3 && e.type !== 'armor_stand') { e.mount(this); continue; }
      let ax = e.x - this.x, az = e.z - this.z; const l = Math.hypot(ax, az); if (l < 0.01) continue; ax /= l; az /= l; const k = Math.min(1, 1 / l) * 0.05; if (e.cart) { const mx = (this.vx + e.vx) / 2, mz = (this.vz + e.vz) / 2; this.vx = this.vx * 0.2 + mx * 0.8 - ax * k; this.vz = this.vz * 0.2 + mz * 0.8 - az * k; e.vx = e.vx * 0.2 + mx * 0.8 + ax * k; e.vz = e.vz * 0.2 + mz * 0.8 + az * k; } else { this.vx -= ax * k; this.vz -= az * k; if (!e.still) e.push(ax * k * 0.25 + this.vx * 0.3, 0, az * k * 0.25 + this.vz * 0.3); }
    }
    this.touch();
  }
  suck() { for (const e of this.w.inBox(this.box(0.25), (q) => q.type === 'item') as any[]) { for (let i = 0; i < 5; i++) { const s = this.items[i]; if (!s) { this.items[i] = e.s; e.dead = true; return true; } } } return false; }
  track([bx, by, bz, s]: [number, number, number, number]) {
    const id = s >> 4, m = id === B.rail ? s & 15 : s & 7, pw = id === B.powered_rail, on = pw && !!(s & 8), brake = pw && !on, w = this.w; this.fall = 0; const before = this.pos(); let y = by; this.y = by + 0.0625;
    const sl = 0.0078125 * (this.wet ? 0.2 : 1); if (m === 2) { this.vx -= sl; y++; } else if (m === 3) { this.vx += sl; y++; } else if (m === 4) { this.vz += sl; y++; } else if (m === 5) { this.vz -= sl; y++; }
    const [a, b] = EX[m] || EX[0]; let dx = b[0] - a[0], dz = b[2] - a[2]; const f = Math.hypot(dx, dz); if (this.vx * dx + this.vz * dz < 0) { dx = -dx; dz = -dz; } let sp = Math.min(2, Math.hypot(this.vx, this.vz)); this.vx = (sp * dx) / f; this.vz = (sp * dz) / f;
    const p: any = this.riders[0]; if (p?.isPlayer && p.mf > 0 && this.vx * this.vx + this.vz * this.vz < 0.01) { this.vx -= Math.sin(p.yaw) * 0.02; this.vz -= Math.cos(p.yaw) * 0.02; }
    if (brake) { if (Math.hypot(this.vx, this.vz) < 0.03) this.vx = this.vz = 0; else { this.vx *= 0.5; this.vz *= 0.5; } }
    const i = bx + 0.5 + a[0] * 0.5, j = bz + 0.5 + a[2] * 0.5, k = bx + 0.5 + b[0] * 0.5, l = bz + 0.5 + b[2] * 0.5; dx = k - i; dz = l - j; const t = dx === 0 ? this.z - bz : dz === 0 ? this.x - bx : ((this.x - i) * dx + (this.z - j) * dz) * 2; this.x = i + dx * t; this.z = j + dz * t; this.y = y + 0.0625;
    const mx = this.max(), q = this.riders.length ? 0.75 : 1; const X = this.x, Z = this.z; const mvx = clamp(q * this.vx, -mx, mx), mvz = clamp(q * this.vz, -mx, mx), kv = [this.vx, this.vz]; this.move(mvx, 0, mvz, true); [this.vx, this.vz] = kv; if (Math.abs(this.x - X) < Math.abs(mvx) * 0.2 && Math.abs(mvx) > 0.01) this.vx = 0; if (Math.abs(this.z - Z) < Math.abs(mvz) * 0.2 && Math.abs(mvz) > 0.01) this.vz = 0;
    const cx = Math.floor(this.x) - bx, cz = Math.floor(this.z) - bz; if (a[1] && cx === a[0] && cz === a[2]) this.y += a[1]; else if (b[1] && cx === b[0] && cz === b[2]) this.y += b[1];
    if (this.kind === 'furnace') { const P = Math.hypot(this.pushX, this.pushZ); if (this.fuel > 0 && P > 0.01) { this.vx = this.vx * 0.8 + (this.pushX / P) * 0.05; this.vz = this.vz * 0.8 + (this.pushZ / P) * 0.05; const v = Math.hypot(this.vx, this.vz); if (v > 0.01) { this.pushX = this.vx / v; this.pushZ = this.vz / v; } } else { this.vx *= 0.98; this.vz *= 0.98; } }
    const fr = this.riders.length || this.kind ? 0.997 : 0.96; this.vx *= fr; this.vz *= fr; this.vy = 0;
    const after = this.pos(); if (after && before) { const d = (before[1] - after[1]) * 0.05; sp = Math.hypot(this.vx, this.vz); if (sp > 0) { this.vx *= (sp + d) / sp; this.vz *= (sp + d) / sp; } this.y = after[1]; }
    const nx = Math.floor(this.x), nz = Math.floor(this.z); if (nx !== bx || nz !== bz) { sp = Math.hypot(this.vx, this.vz); this.vx = sp * clamp(nx - bx, -1, 1); this.vz = sp * clamp(nz - bz, -1, 1); }
    if (on) { sp = Math.hypot(this.vx, this.vz); if (sp > 0.01) { this.vx += (this.vx / sp) * 0.06; this.vz += (this.vz / sp) * 0.06; } else if (m === 1) { if (SOLID[w.get(bx - 1, by, bz) >> 4]) this.vx = 0.02; else if (SOLID[w.get(bx + 1, by, bz) >> 4]) this.vx = -0.02; } else if (m === 0) { if (SOLID[w.get(bx, by, bz - 1) >> 4]) this.vz = 0.02; else if (SOLID[w.get(bx, by, bz + 1) >> 4]) this.vz = -0.02; } }
    if (id === B.activator_rail) { const act = !!(s & 8); if (this.kind === 'hopper') this.on = !act; else if (act && this.kind === 'keg') this.light(); else if (act && this.riders.length && this.age % 10 === 0) this.riders[0].dismount(); }
    if (id === B.detector_rail && !(s & 8)) C.detector(w, bx, by, bz, s);
  }
  data() { return { items: this.items, fuel: this.fuel, px: this.pushX, pz: this.pushZ, fuse: this.fuse }; } load(d: any) { if (d.items) { this.items = d.items; this.bag = new Bag(this.items); } this.fuel = d.fuel || 0; this.pushX = d.px || 0; this.pushZ = d.pz || 0; this.fuse = d.fuse ?? -1; return this; }
}
MAKE.boat = () => new Boat(); for (const t of ['minecart', 'chest_minecart', 'furnace_minecart', 'hopper_minecart', 'keg_minecart']) MAKE[t] = () => new Cart(t);
void rint; void rfloat; void ITEM; export type { AABB };
