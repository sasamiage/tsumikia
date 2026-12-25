// 生き物の共通部分。種類ごとの違いは mobs.ts の表にある
import { Living } from './living';
import { Entity } from './entity';
import { B, SOLID, WATERY } from '../world/blocks';
import { AABB, chance, clamp, rfloat, rint, rrange, wrapAngle } from '../core/util';
import { ITEM, Stack, copy, elv, matches, mk } from '../item/items';
import { enchanted } from '../item/enchant';
import { smeltFor } from '../item/recipes';
import type { Goal } from './ai';
import { findPath, topOf } from './ai';
import { isOcean } from '../world/biomes';

export type Drop = [string, number, number, number?, ('p' | 'c')?]; // 物, 最少, 最多, 確率(ドロップ増加で増える), p=プレイヤーが倒したときだけ c=燃えていたら焼ける
export interface Spec {
  ja: string; hp: number; w: number; h: number; walk: number; egg?: [number, number]; cat: 'animal' | 'hostile' | 'water' | 'npc' | 'golem' | 'ambient' | 'boss';
  model: string; dmg?: number; xp?: [number, number]; drops?: Drop[]; snd?: string; sp?: number; vol?: number;
  goals: Goal[]; food?: string; follow?: number; prey?: (m: Mob, e: Entity) => boolean; init?: (m: Mob, d: any) => void; tick?: (m: Mob) => void; use?: (m: Mob, p: any, s: Stack) => boolean; hit?: (m: Mob, t: Entity) => void; hurt?: (m: Mob, n: number, k: string, by: Entity) => number; death?: (m: Mob, by: Entity) => void;
  undead?: boolean; bug?: boolean; aquatic?: boolean; fireproof?: boolean; fly?: boolean; sun?: 'dry' | 'burn'; kb?: number; armor?: number; eye?: number; rate?: number; reach?: number; seat?: number; shadow?: number; glow?: boolean; neutral?: boolean; size?: (m: Mob) => number; keep?: boolean; drop?: number; idle?: number;
}
export const SPEC: Record<string, Spec> = {};
export class Mob extends Living {
  spec: Spec; target: Entity = null; path: number[][] = null; pi = 0; pathT = 0; pathCd = 0; goalX = 0; goalY = 0; goalZ = 0; stuckT = 0; sx = 0; sz = 0;
  atkCd = 0; atkRate = 20; reachR = 1.0; shotCd = 0; aim = 0; seeT = 0; strafe = 0; kites = false; hurtMark = 0; scared: Entity = null; temptCd = 0; tempted = false; love = 0; partner: Mob = null; mateT = 0; breedCd = 0;
  baby = 0; parent: Entity = null; tamed = false; sit = false; following = false; wandering = false; lookT = 0; looked: Entity = null; lookYaw = 0; want: any = null; fly: [number, number, number] = null; leash: any = null; home: any = null; anger = 0; angry: Entity = null;
  doors = false; lavaWalk = false; maxDrop = 3; vr = 0; col = 0; sz2 = 1; made = false; elite = false; job = ''; saddle = false; armor: Stack = null; chestInv: Stack[] = null; fuse = 0; pfuse = 0; charged = false; x1 = 0; x2 = 0; t1 = 0; t2 = 0; tele = 0; vis = 0; talkT = 0; ownerless = false; idleT = 0; noAI = false; still = false; dance = 0; raid = false; grow = 0; ext: any = null; rear = 0; stunT = 0; roarT = 0; fresh = false; gearDrop = 0.085; convert = 0; airT = 0;
  constructor(public tp: string) {
    super(); const s = (this.spec = SPEC[tp]); this.type = tp; this.hp = this.maxHp = s.hp; this.undead = !!s.undead; this.bug = !!s.bug; this.aquatic = !!s.aquatic; this.fireproof = !!s.fireproof; this.kbRes = s.kb || 0; this.armorPts = s.armor || 0; this.atkRate = s.rate || 20; this.reachR = s.reach || 1.0; this.maxDrop = s.drop || 3;
    this.noGrav = !!s.fly; this.noFall = !!s.fly; this.persist = s.cat !== 'hostile' && s.cat !== 'ambient'; this.resize();
  }
  get hostile() { return this.spec.cat === 'hostile' && !this.spec.neutral; }
  get tamedBy() { return this.tamed; }
  get eye() { return this.h * (this.spec.eye || 0.85); }
  scale() { return (this.baby ? 0.5 : 1) * (this.spec.size ? this.spec.size(this) : 1) * (1 + this.grow * 0); }
  resize() { const k = this.scale(); this.width = this.spec.w * k; this.h = this.spec.h * k; }
  bps(v: number) { return (v / 20) * 0.4633; } // 秒速から歩く力へ
  sayPitch() { return (this.spec.sp || 1) * (this.baby ? 1.5 : 1) * (0.92 + Math.random() * 0.16); }
  say(k: string, vol = 1) { if (this.spec.snd) this.w.game.sound('mob_' + this.spec.snd + '_' + k, this.x, this.ey, this.z, vol * (this.spec.vol || 1), this.sayPitch()); }
  hurtSound() { this.say('hurt'); }
  // ======== 考えて動く ========
  tick() {
    this.limbs(); this.base(); /* 手足は前の1回の移動量で動かすので、位置を写す前に */ this.pfuse = this.fuse;
    if (this.hp <= 0) { this.deathT++; if (this.deathT > 20) { this.dead = true; this.w.game.fx('poof', this.x, this.y + this.h / 2, this.z, 14, this.width); return; } this.mf = this.ms = 0; this.jump = false; if (!this.spec.fly) this.travel(); return; }
    const g = this.w.game;
    if (this.atkCd > 0) this.atkCd--; if (this.breedCd > 0) this.breedCd--; if (this.pathCd > 0) this.pathCd--; if (this.love > 0) { this.love--; if (this.age % 10 === 0) g.fx('heart', this.x + rfloat(-0.4, 0.4), this.y + this.h + 0.2, this.z + rfloat(-0.4, 0.4), 1); }
    if (this.baby > 0 && --this.baby === 0) { this.resize(); } if (this.anger > 0 && --this.anger === 0) { this.angry = null; this.target = null; }
    this.fluids(); this.mf = this.ms = 0; this.jump = false; this.speed = this.bps(this.spec.walk);
    if (this.ride) { this.rideTick(); this.spec.tick?.(this); this.think(); this.mf = this.ms = 0; }
    else {
      const rd: any = this.riders[0]; const drive = rd?.isPlayer && this.canDrive(rd);
      if (drive) this.drive(rd); else if (!this.noAI) { this.pickTarget(); this.think(); }
      this.spec.tick?.(this); if (this.dead) return;
      if (this.leash) this.leashTick();
      if (this.noGrav) this.floatMove(); else this.travel();
    }
    this.vitals(); if (!this.dead && this.hp > 0) { this.crowd(); this.sunlight(); }
    if (this.spec.snd && rint(1000) < this.idleT++ - (this.spec.idle || 80)) { this.idleT = 0; this.say('idle', 0.8); }
    this.bodyYaw += wrapAngle(this.yaw - this.bodyYaw) * 0.4; this.despawn();
  }
  think() { for (const f of this.spec.goals) if (f(this)) break; }
  /** 空中・水中を行くものの動き */
  floatMove() { this.move(this.vx, this.vy, this.vz); const d = this.wet && !this.aquatic ? 0.8 : 0.91; this.vx *= d; this.vy *= d; this.vz *= d; }
  flyTo(x: number, y: number, z: number, sp: number) { const dx = x - this.x, dy = y - this.y, dz = z - this.z, l = Math.hypot(dx, dy, dz) || 1; const k = Math.min(1, l) * sp * 0.1; this.vx += (dx / l) * k; this.vy += (dy / l) * k; this.vz += (dz / l) * k; if (Math.hypot(dx, dz) > 0.3) this.turn(Math.atan2(-dx, -dz), 0.3); }
  swimTo(x: number, y: number, z: number, sp: number) { const dx = x - this.x, dy = y - this.y, dz = z - this.z, l = Math.hypot(dx, dy, dz) || 1, k = (this.spec.walk / 20) * 0.09 * sp; this.vx += (dx / l) * k; this.vy += (dy / l) * k; this.vz += (dz / l) * k; this.turn(Math.atan2(-dx, -dz), 0.3); this.pitch += (clamp(Math.asin(dy / l), -0.7, 0.7) - this.pitch) * 0.2; }
  turn(y: number, max: number) { this.yaw += clamp(wrapAngle(y - this.yaw), -max, max); this.hyaw = this.yaw; }
  turnHead(y: number, p: number, max = 0.25) { this.hyaw += clamp(wrapAngle(y - this.hyaw), -max, max); const d = wrapAngle(this.hyaw - this.yaw); if (Math.abs(d) > 1.2) this.hyaw = this.yaw + Math.sign(d) * 1.2; this.pitch += clamp(p - this.pitch, -0.2, 0.2); }
  lookAt(e: Entity, max = 0.35) { const dx = e.ex - this.x, dz = e.ez - this.z, dy = e.ey - this.ey; this.turnHead(Math.atan2(-dx, -dz), Math.atan2(dy, Math.hypot(dx, dz)), max); }
  steer(x: number, z: number, sp: number) { const a = Math.atan2(-(x - this.x), -(z - this.z)); this.yaw += clamp(wrapAngle(a - this.yaw), -0.6, 0.6); this.mf = 1; this.speed = this.bps(this.spec.walk * sp * (this.baby && this.hostile ? 1.5 : 1)); if (this.hitWall && this.ground) this.jump = true; }
  goTo(x: number, y: number, z: number, sp: number, every: number) {
    const far = (x - this.goalX) ** 2 + (y - this.goalY) ** 2 + (z - this.goalZ) ** 2;
    if (this.path && (every === 0 || (far < 1.5 && this.pathT < 100)) ) return; if (this.pathCd > 0) return;
    const p = findPath(this.w, this, Math.floor(x), Math.floor(y + 0.2), Math.floor(z)); this.pathCd = Math.max(every, 4) + rint(5); if (!p) return; this.path = p; this.pi = 0; this.pathT = 0; this.goalX = x; this.goalY = y; this.goalZ = z; this.stuckT = 0; void sp;
  }
  /** 道に沿って一歩。歩いている間true */
  follow(sp: number): boolean {
    const p = this.path; if (!p) return false; if (this.pi >= p.length) { this.path = null; return false; } this.pathT++;
    let n = p[this.pi]; const r = Math.max(0.3, Math.min(0.7, this.width * 0.55));
    while (n && Math.hypot(n[0] + 0.5 - this.x, n[2] + 0.5 - this.z) < r && Math.abs(n[1] - this.y) < 1.3) { this.pi++; n = p[this.pi]; }
    if (!n) { this.path = null; return false; }
    if (this.pi + 1 < p.length && p[this.pi + 1][1] === n[1] && this.ground) { const q = p[this.pi + 1]; if (Math.hypot(q[0] + 0.5 - this.x, q[2] + 0.5 - this.z) < Math.hypot(q[0] - n[0], q[2] - n[2])) { this.pi++; n = q; } }
    this.steer(n[0] + 0.5, n[2] + 0.5, sp);
    const dy = n[1] - this.y, d = Math.hypot(n[0] + 0.5 - this.x, n[2] + 0.5 - this.z);
    if (this.jumpCd === 0 && this.ground && dy > this.step && d < 1 + this.width * 0.6) this.jump = true; else if (!(this.hitWall && this.ground && dy > -0.2)) this.jump = this.wet > 0.3 && !this.aquatic;
    if (this.wet && dy > 0.2) this.jump = true;
    if (this.doors) this.openDoors(n);
    if (this.pathT % 40 === 0) { if (Math.hypot(this.x - this.sx, this.z - this.sz) < 0.4) { this.path = null; this.pathCd = 10; return false; } this.sx = this.x; this.sz = this.z; }
    if (this.pathT > 500) this.path = null; return true;
  }
  openDoors(n: number[]) { const w = this.w, s = w.get(n[0], n[1], n[2]); if (w.game.isWoodDoor(s) && !(s & 8) && !(s & 4)) { w.set(n[0], n[1], n[2], s | 4, 0); w.touch(n[0], n[1] + 1, n[2]); w.game.sound('door_open', n[0] + 0.5, n[1] + 0.5, n[2] + 0.5, 0.6, 1); this.ext ||= {}; this.ext.door = [n[0], n[1], n[2], this.age]; } if (this.ext?.door && this.age - this.ext.door[3] > 24) this.shutDoor(); }
  shutDoor() { const d = this.ext?.door; if (!d) return; const w = this.w, s = w.get(d[0], d[1], d[2]); this.ext.door = null; if (w.game.isWoodDoor(s) && s & 4 && !w.inBox([d[0], d[1], d[2], d[0] + 1, d[1] + 2, d[2] + 1], (e) => e.living).length) { w.set(d[0], d[1], d[2], s & ~4, 0); w.touch(d[0], d[1] + 1, d[2]); w.game.sound('door_close', d[0] + 0.5, d[1] + 0.5, d[2] + 0.5, 0.6, 1); } }
  // ======== 行き先えらび ========
  randomSpot(r: number, v: number): [number, number, number] { for (let k = 0; k < 8; k++) { const x = Math.floor(this.x + rfloat(-r, r)), z = Math.floor(this.z + rfloat(-r, r)); let y = Math.floor(this.y) + rint(v * 2 + 1) - v; for (let q = 0; q < v * 2 + 2 && topOf(this.w.get(x, y - 1, z)) < 0.6; q++) y--; for (let q = 0; q < 4 && topOf(this.w.get(x, y, z)) > 0.6; q++) y++; const s = this.w.get(x, y, z); if (topOf(this.w.get(x, y - 1, z)) >= 0.6 && s >> 4 !== B.lava) return [x, y, z]; } return [Math.floor(this.x), Math.floor(this.y), Math.floor(this.z)]; }
  wanderSpot(): [number, number, number] { let b: [number, number, number] = null, bs = -1e9; for (let k = 0; k < 5; k++) { const p = this.randomSpot(this.home && !this.tamed ? 8 : 10, 5); const s = this.spotScore(p[0], p[1], p[2]) + Math.random() * 0.2; if (s > bs) { bs = s; b = p; } } return b; }
  spotScore(x: number, y: number, z: number) { const w = this.w; let v = w.bright(x, y, z) / 15 - 0.5; if (this.hostile) v = -v; else if (w.get(x, y - 1, z) >> 4 === B.grass) v += 1; const s = w.get(x, y, z) >> 4; if (s === B.water || WATERY[s]) v -= this.aquatic ? -2 : 3; return v; }
  awayFrom(e: { x: number; y: number; z: number }, r: number): [number, number, number] { let b: [number, number, number] = null, bs = -1; for (let k = 0; k < 6; k++) { const a = Math.atan2(this.z - e.z, this.x - e.x) + rfloat(-0.9, 0.9), x = Math.floor(this.x + Math.cos(a) * r), z = Math.floor(this.z + Math.sin(a) * r); let y = Math.floor(this.y) + 3; for (let q = 0; q < 8 && topOf(this.w.get(x, y - 1, z)) < 0.6; q++) y--; const d = (x - e.x) ** 2 + (z - e.z) ** 2; if (d > bs && topOf(this.w.get(x, y - 1, z)) >= 0.6) { bs = d; b = [x, y, z]; } } return b || this.randomSpot(r, 4); }
  warpNear(p: Entity) { for (let k = 0; k < 10; k++) { const x = Math.floor(p.x) + rint(7) - 3, z = Math.floor(p.z) + rint(7) - 3, y = Math.floor(p.y) + rint(3) - 1; if (Math.abs(x - p.x) < 2 && Math.abs(z - p.z) < 2) continue; if (SOLID[this.w.get(x, y - 1, z) >> 4] && !this.w.hits(this.boxAt(x + 0.5, y, z + 0.5))) { this.put(x + 0.5, y, z + 0.5); this.path = null; this.fall = 0; return; } } }
  boxAt(x: number, y: number, z: number): AABB { const q = this.width / 2; return [x - q, y + 0.01, z - q, x + q, y + this.h, z + q]; }
  // ======== 戦う ========
  pickTarget() {
    const g = this.w.game, t: any = this.target;
    if (t && (t.dead || t.hp <= 0 || this.dist(t) > (this.spec.follow || 16) * 1.8 || (t.isPlayer && (t.creative || t.spectator || g.level.diff === 0)) || t.w !== this.w)) { this.target = null; this.path = null; }
    if (this.angry && !this.angry.dead) { const a: any = this.angry; if (!(a.isPlayer && (a.creative || a.spectator))) { this.target = a; return; } this.angry = null; }
    if (this.target && this.age % 20) return; if (this.age % 10 !== this.uid % 10) return;
    if (this.spec.neutral && !this.anger && !this.spec.prey) return;
    const R = this.spec.follow || 16; let best: Entity = null, bd = 1e9;
    if (this.spec.cat === 'hostile' && !(this.spec.neutral && !this.anger) && !this.tamed) { const p = g.player; if (!p.dead && p.hp > 0 && !p.creative && !p.spectator && g.level.diff > 0 && p.w === this.w) { let r = R; if (p.sneak) r *= 0.8; if (p.has('invis')) r *= 0.2; const hd = p.eq[2]?.i; if (hd === 'haniwa_head' || hd === 'carved_pumpkin') r *= 0.7; const d = this.dist(p); if (d < r && this.wants(p) && this.sees(p)) { best = p; bd = d; } } }
    if (this.spec.prey) for (const e of this.w.near(this.x, this.y, this.z, R, (q) => q !== this && q.living && (q as any).hp > 0 && this.spec.prey(this, q))) { const d = this.dist(e); if (d < bd && this.sees(e)) { bd = d; best = e; } }
    if (best !== this.target && (best || !this.seeAny())) { this.target = best; if (best) { this.path = null; this.pathCd = 0; } }
  }
  seeAny() { return !!this.target && this.dist(this.target) < (this.spec.follow || 16) * 1.5; }
  wants(p: any): boolean { return true; }
  strike(t: any): boolean {
    this.swing(); const h = this.eq[0], it = h && ITEM[h.i]; let n = (this.spec.dmg || 2) + (it && it.dmg > 1 ? it.dmg - 1 : 0) + 3 * this.amp('strength') - 4 * this.amp('weak') + (elv(h, 'sharpness') ? 0.5 * elv(h, 'sharpness') + 0.5 : 0); if (this.baby) n *= 0.8;
    const ok = t.hurt ? t.hurt(Math.max(0, n), 'mob', this) : false; if (ok) { t.knock?.(0.4 + 0.5 * elv(h, 'knockback'), this.x - t.x, this.z - t.z); if (elv(h, 'fire_aspect') || (this.fire > 0 && this.undead && chance(0.3))) t.fire = Math.max(t.fire, 80); this.spec.hit?.(this, t); } this.say('attack'); return ok;
  }
  onHurt(n: number, kind: string, by?: Entity) {
    if (this.spec.hurt) { n = this.spec.hurt(this, n, kind, by); if (n < 0) return n; }
    this.hurtMark = 60; this.sit = false; this.path = null; this.love = 0; const b: any = by;
    if (b && b.living && !(b.isPlayer && (b.creative || b.spectator)) && b !== this) { if (this.tamed && b.isPlayer) return n; if (this.spec.cat === 'hostile' || this.spec.cat === 'golem' || this.spec.neutral) { if (!(b.type === this.type && !b.isPlayer)) { this.enrage(b); for (const e of this.w.near(this.x, this.y, this.z, 12, (q: any) => q.type === this.type && q !== this && !q.tamed) as Mob[]) if (this.spec.neutral || chance(0.3)) if (!e.target) e.enrage(b); } } }
    return n;
  }
  enrage(b: Entity) { if (this.noAI) return; this.angry = b; this.target = b; this.anger = 400 + rint(300); }
  afterHurt(n: number, kind: string, by?: Entity) { const p = this.w.game.player; if (this.isMine() && by && by !== p) this.enrage(by); }
  isMine() { return this.tamed; }
  onDeath(kind: string, by?: Entity) {
    const g = this.w.game; this.say('death'); this.leash = null; const pl = this.byPlayerT > 0 || (by as any)?.isPlayer;
    if (this.ext?.door) this.shutDoor(); this.spec.death?.(this, by);
    if (pl) { g.player.stat('kills'); g.player.stat('k:' + this.type); g.killed(this, by); }
    if (this.tamed) g.toast((this.nm || this.spec.ja) + 'が倒れた…');
    if (this.baby && !this.hostile) return; if (g.level.rules.doMobLoot === false) return; const lt = pl ? elv(g.player.hand, 'looting') : 0;
    for (const [i, a, b, c, f] of this.spec.drops || []) { if (f === 'p' && !pl) continue; if (c !== undefined && Math.random() >= c + lt * 0.01 * (c < 0.2 ? 1 : 3)) continue; const n = a + rint(b - a + 1) + (b > a || (c === undefined && b > 1) ? rint(lt + 1) : 0); if (n <= 0) continue; let q = i; if (this.fire > 0) { const r = smeltFor(i, 'smoker'); if (r) q = r.out; } g.drop(this.w, this.x, this.y + this.h * 0.4, this.z, mk(q, n)); }
    for (let k = 0; k < 6; k++) { const s = this.eq[k]; if (s && (this.fresh || (pl && chance(this.gearDrop + lt * 0.01)))) { const q = copy(s); if (ITEM[q.i].dur && !this.fresh) q.d = rint(Math.floor(ITEM[q.i].dur * 0.85)); g.drop(this.w, this.x, this.y + 0.5, this.z, q); } }
    if (this.saddle) g.drop(this.w, this.x, this.y + 0.5, this.z, mk('saddle')); if (this.armor) g.drop(this.w, this.x, this.y + 0.5, this.z, this.armor); if (this.chestInv) { g.drop(this.w, this.x, this.y + 0.5, this.z, mk('chest')); for (const s of this.chestInv) if (s) g.drop(this.w, this.x, this.y + 0.5, this.z, s); }
    if (pl && this.spec.xp) g.dropXp(this.w, this.x, this.y + 0.4, this.z, rrange(this.spec.xp[0], this.spec.xp[1]) + (this.eq.some((s) => s) ? 1 : 0));
  }
  // ======== 日光・消える ========
  inSun() { const w = this.w; if (!w.hasSky || w.game.skyDark() > 3 || w.game.level.rain > 0.2 || this.wet) return false; const x = Math.floor(this.x), y = Math.floor(this.ey), z = Math.floor(this.z); return w.topY(x, z) <= y + 1 && w.lit(x, y, z) >> 4 === 15; }
  sunlight() {
    const k = this.spec.sun; if (!k || this.age % 20 || !this.inSun()) return; const hd = this.eq[2]; if (hd && ITEM[hd.i].slot === 0) { if (ITEM[hd.i].dur && chance(0.3)) { hd.d = (hd.d || 0) + 1 + rint(2); if (hd.d >= ITEM[hd.i].dur) this.eq[2] = null; } return; }
    if (k === 'burn') this.fire = Math.max(this.fire, 160); else { this.hurt(2, 'magic'); this.w.game.fx('step', this.x, this.y + this.h * 0.6, this.z, B.mud << 4, 8); }
  }
  despawn() {
    if (this.spec.cat !== 'hostile' && this.spec.cat !== 'ambient') return; if (this.w.game.level.diff === 0 && this.spec.cat === 'hostile' && !this.spec.neutral) { this.dead = true; return; } if (this.keep || this.nm || this.riders.length || this.ride) return;
    const d = this.dist(this.w.game.player); if (d > 110) this.dead = true; else if (d > 32 && this.age > 600 && rint(800) === 0) this.dead = true;
  }
  // ======== なつく・ふえる・乗る ========
  likes(s: Stack) { return !!s && !!this.spec.food && matches(this.spec.food, s.i); }
  breedWith(o: Mob) {
    const g = this.w.game; this.love = o.love = 0; this.breedCd = o.breedCd = 6000; this.partner = o.partner = null; this.mateT = o.mateT = 0; const c = g.spawn(this.w, this.type, (this.x + o.x) / 2, this.y, (this.z + o.z) / 2, { baby: 1 }) as Mob; if (c) { c.vr = chance(0.5) ? this.vr : o.vr; c.col = chance(0.5) ? this.col : o.col; c.tamed = this.tamed; c.keep = true; c.x1 = (this.x1 + o.x1) / 2 + rfloat(-0.02, 0.02); c.x2 = (this.x2 + o.x2) / 2; }
    g.dropXp(this.w, this.x, this.y + 0.5, this.z, 1 + rint(7)); g.player.stat('bred'); g.award('breed');
  }
  feedMe(p: any, s: Stack, h: number): boolean {
    if (!this.likes(s)) return false; const g = this.w.game;
    if (this.baby > 0) { this.baby = Math.max(1, this.baby - 2400); p.consume(h); g.fx('grow', this.x, this.y + this.h / 2, this.z, 6); this.say('eat', 0.7); return true; }
    if (this.hp < this.maxHp && (this.tamed || this.spec.neutral)) { this.heal(4); p.consume(h); g.fx('heart', this.x, this.y + this.h, this.z, 2); this.say('eat', 0.7); return true; }
    if (this.love <= 0 && this.breedCd <= 0 && this.spec.cat === 'animal') { this.love = 600; p.consume(h); this.say('eat', 0.7); this.keep = true; return true; } return false;
  }
  interact(p: any, s: Stack): boolean {
    const g = this.w.game, h = p._hand || 0; if (this.hp <= 0) return false;
    if (s?.i === 'name_tag' && s.nm) { this.nm = s.nm; this.keep = true; this.persist = true; p.consume(h); g.award('name'); return true; }
    if (this.leash?.p) { this.leash = null; g.drop(this.w, this.x, this.y + 0.5, this.z, mk('lead')); return true; }
    if (s?.i === 'lead' && !this.leash && this.spec.cat !== 'hostile' && this.spec.cat !== 'boss' && this.type !== 'donguri') { this.leash = { p }; p.consume(h); this.sound('pick', 0.7); return true; }
    if (this.spec.use && this.spec.use(this, p, s)) { p.swing(); return true; }
    if (this.feedMe(p, s, h)) { p.swing(); return true; } return false;
  }
  tameTry(p: any, h: number, c: number): boolean { const g = this.w.game; p.consume(h); if (chance(c)) { this.tamed = true; this.persist = true; this.keep = true; this.sit = true; this.target = null; this.angry = null; this.anger = 0; this.path = null; g.fx('heart', this.x, this.y + this.h, this.z, 7); g.award('tame'); g.toast(this.spec.ja + 'がなついた!'); } else g.fx('smoke', this.x, this.y + this.h, this.z, 6); return true; }
  canDrive(p: any): boolean { if (!this.saddle) return false; if (this.type === 'uribo' || this.type === 'magame') return p.hand?.i === 'carrot_rod' || p.eq?.[1]?.i === 'carrot_rod'; return true; }
  driveSpeed(p: any) { if (this.type === 'uma') return 9.6 * (this.x1 || 0.9); if (this.boostT > 0) this.boostT--; return this.spec.walk * 1.6 * (this.boostT > 0 ? 1.9 : 1); }
  boostT = 0; jumpHold = 0;
  jumpPow() { return this.type === 'uma' && this.riders[0]?.isPlayer ? 0.42 + (this.x2 || 0.7) * 0.42 * clamp(this.jumpHold, 0, 1) : super.jumpPow(); }
  drive(p: any) { if (this.type === 'uribo' || this.type === 'magame') { this.yaw += clamp(wrapAngle(p.yaw - this.yaw), -0.2, 0.2); this.hyaw = this.yaw; this.path = null; this.mf = 1; this.ms = 0; this.speed = this.bps(this.driveSpeed(p)); this.jump = this.hitWall; return; }
    if (this.type === 'uma') { if (p.jump) { this.jumpHold = Math.min(1, this.jumpHold + 0.08); p.jumpGauge = this.jumpHold; } const go = !p.jump && this.jumpHold > 0; this.yaw = p.yaw; this.hyaw = p.yaw; this.pitch = p.pitch * 0.5; this.path = null; this.mf = p.mf > 0 ? p.mf : p.mf * 0.4; this.ms = p.ms * 0.5; this.speed = this.bps(this.driveSpeed(p)); this.jump = go; if (go && !this.ground) { this.jumpHold = 0; this.jump = false; } if (go && this.ground && this.jumpCd === 0) { this.doJump(); this.jumpCd = 10; this.jumpHold = 0; this.jump = false; if (p.mf > 0) { this.vx -= Math.sin(this.yaw) * 0.35; this.vz -= Math.cos(this.yaw) * 0.35; } p.jumpGauge = 0; } return; }
    this.yaw = p.yaw; this.hyaw = p.yaw; this.pitch = p.pitch * 0.5; this.path = null; this.mf = p.mf > 0 ? p.mf : p.mf * 0.4; this.ms = p.ms * 0.5; this.speed = this.bps(this.driveSpeed(p)); this.jump = p.jump; }
  seatPos(k: number, e: Entity): [number, number, number] { const y = this.y + this.h * (this.spec.seat || 0.75) + (e.isPlayer ? -0.42 : -e.h * 0.2); return [this.x, y, this.z]; }
  leashTick() { const l = this.leash, t = l.p || { x: l.x + 0.5, y: l.y + 0.5, z: l.z + 0.5 }; if (l.p && (l.p.dead || l.p.w !== this.w)) { this.leash = null; return; } const d = this.dist(t); if (d > 10) { this.leash = null; this.w.game.drop(this.w, this.x, this.y + 0.5, this.z, mk('lead')); this.sound('leash_break', 0.8); return; } if (d > 5) { const k = 0.06 * (d - 5) * 0.5; this.vx += ((t.x - this.x) / d) * k; this.vz += ((t.z - this.z) / d) * k; if (t.y - this.y > 1) this.vy += ((t.y - this.y) / d) * k * 1.2; this.fall = 0; } else if (d > 3 && l.p) { this.goTo(t.x, t.y, t.z, 1.2, 10); this.follow(1.2); } }
  gear(k: number, i: string, ench = 0) { let s = mk(i); if (ench && chance(ench)) s = enchanted(s, 5 + rint(15)); this.eq[k] = s; }
  // ======== 保存 ========
  data(): any { const o: any = super.data(); const S = (k: string, d: any = 0) => { const v = (this as any)[k]; if (v !== d && v !== null && v !== undefined) o[k] = v; }; for (const k of ['baby', 'breedCd', 'vr', 'col', 'x1', 'x2']) S(k); for (const k of ['tamed', 'sit', 'saddle', 'made', 'elite', 'charged', 'raid', 'noAI']) S(k, false); S('job', ''); S('home', null); S('sz2', 1); if (this.maxHp !== this.spec.hp) o.mx = this.maxHp; if (this.armor) o.armor = this.armor; if (this.chestInv) o.chestInv = this.chestInv; if (this.anger > 0) o.anger = this.anger; if (this.leash && !this.leash.p) o.leash = this.leash; return o; }
  load(d: any): this { super.load(d); for (const k of ['baby', 'breedCd', 'vr', 'col', 'x1', 'x2', 'tamed', 'sit', 'saddle', 'made', 'elite', 'charged', 'raid', 'noAI', 'job', 'home', 'sz2', 'armor', 'chestInv', 'anger', 'leash']) if (d[k] !== undefined) (this as any)[k] = d[k]; if (d.mx) this.maxHp = d.mx; if (d.baby === 1 || d.baby === true) this.baby = 24000; if (this.tamed || this.keep) this.persist = true; this.resize(); return this; }
}
void isOcean;
