// 生きもの共通: 体力・ダメージ・効果・歩き方
import { Entity } from './entity';
import { B, BLOCKS, FULLCUBE, OPAQUE, SHAPE, SOLID, Shape } from '../world/blocks';
import { AABB, chance, clamp, rfloat, rint } from '../core/util';
import { FX } from '../item/effects';
import { ITEM, Stack, copy, elv } from '../item/items';
import { wear } from '../item/enchant';

export interface Eff { t: number; a: number; amb?: boolean }
const NOARMOR = new Set(['fall', 'fire', 'drown', 'starve', 'void', 'magic', 'wither', 'poison', 'freeze', 'suffocate', 'fly', 'kill', 'sonic']);
export class Living extends Entity {
  living = true; hp = 20; maxHp = 20; absorb = 0; hurtT = 0; lastHurt = 0; deathT = 0; armorPts = 0;
  fx = new Map<string, Eff>(); fxDirty = true;
  /** 0手 1左手 2頭 3胴 4脚 5足 */
  eq: Stack[] = [null, null, null, null, null, null];
  mf = 0; ms = 0; jump = false; sprint = false; sneak = false; swim = false; flying = false; speed = 0.1; air = 300; arrows = 0;
  hyaw = 0; phyaw = 0; ls = 0; la = 0; pla = 0; sw = 0; psw = 0; swinging = false; hurtDir = 0; jumpCd = 0; lastBy: Entity = null; lastByT = 0; byPlayerT = 0; undead = false; bug = false; aquatic = false; noFall = false; freeze = 0; glide = false; bodyYaw = 0; pbody = 0; kbRes = 0; climbing = false;
  constructor() { super(); this.persist = true; this.step = 0.6; this.hurt = this.damage; }
  has(n: string) { return this.fx.has(n); }
  amp(n: string) { const e = this.fx.get(n); return e ? e.a + 1 : 0; }
  addFx(n: string, t: number, a = 0, amb = false, by?: Entity) {
    if (!FX[n] || this.dead) return; if (this.undead && (n === 'poison' || n === 'regen')) return;
    if (FX[n].now) { if (n === 'heal') { if (this.undead) this.damage(6 << a, 'magic', by); else this.heal(4 << a); } else if (n === 'harm') { if (this.undead) this.heal(4 << a); else this.damage(6 << a, 'magic', by); } else if (n === 'satur') (this as any).feed?.(a + 1, (a + 1) * 2); return; }
    const o = this.fx.get(n); if (o && (o.a > a || (o.a === a && o.t >= t))) return;
    this.fx.set(n, { t, a, amb }); this.fxDirty = true; if (n === 'absorb') this.absorb = Math.max(this.absorb, 4 * (a + 1)); if (n === 'hpboost') this.heal(4 * (a + 1));
  }
  delFx(n: string) { if (this.fx.delete(n)) { this.fxDirty = true; if (n === 'absorb') this.absorb = 0; this.hp = Math.min(this.hp, this.max()); } }
  max() { return this.maxHp + 4 * this.amp('hpboost'); }
  heal(n: number) { if (this.hp > 0) this.hp = Math.min(this.max(), this.hp + n); }
  tickFx() {
    for (const [n, e] of this.fx) {
      const a = e.a;
      if (n === 'regen' && e.t % Math.max(1, 50 >> a) === 0) this.heal(1);
      else if (n === 'poison' && e.t % Math.max(1, 25 >> a) === 0) { if (this.hp > 1) this.damage(1, 'poison'); }
      else if (n === 'wither' && e.t % Math.max(1, 40 >> a) === 0) this.damage(1, 'wither');
      else if (n === 'hunger' && this.isPlayer) (this as any).exhaust(0.005 * (a + 1));
      if (--e.t <= 0) { this.fx.delete(n); this.fxDirty = true; if (n === 'absorb') this.absorb = 0; this.hp = Math.min(this.hp, this.max()); }
    }
    if (this.fx.size && this.age % 5 === 0 && !this.has('invis')) { const k = [...this.fx.keys()][rint(this.fx.size)], e = this.fx.get(k); if (e && !e.amb) this.w.game.fx('swirl', this.x + rfloat(-0.5, 0.5) * this.width, this.y + Math.random() * this.h, this.z + rfloat(-0.5, 0.5) * this.width, FX[k].col); }
  }
  // ======== 守り ========
  armorDef() { let d = this.armorPts; for (let k = 2; k < 6; k++) if (this.eq[k]) d += ITEM[this.eq[k].i].def; return d; }
  tough() { let d = 0; for (let k = 2; k < 6; k++) if (this.eq[k]) d += ITEM[this.eq[k].i].tough; return d; }
  enchSum(n: string) { let v = 0; for (let k = 2; k < 6; k++) v += elv(this.eq[k], n); return v; }
  enchMax(n: string) { let v = 0; for (let k = 2; k < 6; k++) v = Math.max(v, elv(this.eq[k], n)); return v; }
  reduce(n: number, kind: string): number {
    if (!NOARMOR.has(kind)) { const d = this.armorDef(), t = this.tough(); n *= 1 - Math.min(20, Math.max(d / 5, d - (4 * n) / (t + 8))) / 25; if (n > 0.2) this.wearArmor(Math.max(1, Math.floor(n / 4)), kind); }
    if (kind === 'void' || kind === 'starve' || kind === 'kill') return n;
    n *= Math.max(0, 1 - 0.2 * this.amp('resist'));
    let e = this.enchSum('protection'); if (kind === 'fire' || kind === 'lava') e += this.enchSum('fire_prot') * 2; if (kind === 'explode') e += this.enchSum('blast_prot') * 2; if (kind === 'arrow' || kind === 'shot') e += this.enchSum('proj_prot') * 2; if (kind === 'fall') e += this.enchSum('feather') * 3;
    return n * (1 - Math.min(20, e) / 25);
  }
  wearArmor(n: number, kind: string) { for (let k = 2; k < 6; k++) { const s = this.eq[k]; if (s && ITEM[s.i].dur && !(kind === 'fire' && s.i.startsWith('meteor'))) if (wear(s, n)) { this.sound('item_break', 0.8); this.setEq(k, null); } else if (this.isPlayer) this.setEq(k, s); } }
  setEq(k: number, s: Stack) { this.eq[k] = s; }
  damage = (n: number, kind: string, by?: Entity): boolean => {
    if (this.dead || this.hp <= 0 || n < 0 || this.immune(kind, by)) return false;
    if ((kind === 'fire' || kind === 'lava') && (this.fireproof || this.has('fireres'))) return false;
    let inv = false;
    if (this.hurtT > 0 && kind !== 'void' && kind !== 'kill') { if (n <= this.lastHurt) return false; const o = n; n -= this.lastHurt; this.lastHurt = o; inv = true; } else { this.lastHurt = n; this.hurtT = 10; }
    n = this.onHurt(n, kind, by); if (n < 0) { this.lastHurt = 0; return false; }
    n = this.reduce(n, kind);
    const ab = Math.min(this.absorb, n); this.absorb -= ab; n -= ab;
    if (by && by !== this) { this.lastBy = by; this.lastByT = 100; const o: any = by; if (o.isPlayer || o.owner?.isPlayer || o.tamedBy) this.byPlayerT = 100; }
    this.hp -= n;
    if (!inv) this.w.game.hurtFx(this, kind, n);
    if (this.hp <= 0) { if (this.saveLife(kind)) return true; this.hp = 0; this.die(kind, by); }
    else if (!inv) { this.hurtSound(kind); this.afterHurt(n, kind, by); }
    return true;
  };
  immune(kind: string, by?: Entity): boolean { return false; }
  /** 盾など。減らした値を返す。負なら防いだ */
  onHurt(n: number, kind: string, by?: Entity): number { return n; }
  afterHurt(n: number, kind: string, by?: Entity) {}
  hurtSound(kind: string) { this.sound('hurt', 1); }
  saveLife(kind: string) {
    if (kind === 'void' || kind === 'kill') return false;
    for (const k of [0, 1]) if (this.eq[k]?.i === 'omamori') { const s = this.eq[k]; s.n--; this.setEq(k, s.n > 0 ? s : null); this.hp = 1; this.fx.clear(); this.addFx('regen', 900, 1); this.addFx('absorb', 100, 1); this.addFx('fireres', 800, 0); this.w.game.fx('totem', this.x, this.y + 1, this.z, 60); this.sound('totem', 1, 1); this.w.game.onTotem(this); return true; }
    return false;
  }
  knock(p: number, dx: number, dz: number) { p *= 1 - clamp(this.kbRes + this.enchKb(), 0, 1); if (p <= 0) return; const l = Math.hypot(dx, dz) || 1; this.vx = this.vx / 2 - (dx / l) * p; this.vz = this.vz / 2 - (dz / l) * p; if (this.ground || this.y - this.py < 0.1) this.vy = Math.min(0.4, this.vy / 2 + p); this.ground = false; }
  enchKb() { let v = 0; for (let k = 2; k < 6; k++) if (this.eq[k]) v += ITEM[this.eq[k].i].kb; return v; }
  die(kind: string, by?: Entity) { this.deathT = 1; this.riders.slice().forEach((r) => r.dismount()); if (this.ride) this.dismount(); this.onDeath(kind, by); }
  onDeath(kind: string, by?: Entity) {}
  // ======== 毎回 ========
  swing() { if (!this.swinging || this.sw >= 0.5) { this.swinging = true; this.sw = 0; } }
  onLand(f: number, name: string, x: number, y: number, z: number, s: number) {
    super.onLand(f, name, x, y, z, s); if (f > 0.7 && s && !(this.sneak && this.isPlayer) && (this.isPlayer || (this.w.game.player && this.dist(this.w.game.player) < 14))) this.w.game.blockSound(this.w, 'step', s, this.x - 0.5, this.y - 0.5, this.z - 0.5, Math.min(2.6, 0.7 + f * 0.35) * (this.isPlayer ? 1 : 0.5));
    if (this.noFall || this.has('slowfall') || this.has('levit') || this.w.game.level.rules.fallDamage === false && this.isPlayer) return;
    let n = f - 3 - this.amp('jump'); if (name === 'hay' || name === 'straw_mat' || name === 'tatami') n *= 0.2; if (name === 'jelly_block' && !this.sneak) n = 0; if (name.endsWith('_bed')) n *= 0.5; if (name === 'dripstone' && s & 1) n = f * 2;
    n = Math.ceil(n); if (n > 0) { this.sound(n > 4 ? 'fall_big' : 'fall_small', 1); this.damage(n, 'fall'); if (s) this.w.game.fx('step', this.x, this.y, this.z, s, 12); }
  }
  /** 新雪の上を歩けるか(革のくつをはいているか、身の軽い生き物) */
  snowWalk() { return this.eq[5]?.i === 'leather_boots' || this.type === 'usagi' || this.type === 'kitsune' || this.type === 'yukionna'; }
  get inSnow() { return this.snowT >= this.age - 1; }
  solids(list: AABB[], b: AABB, dx: number, dy: number, dz: number) {
    if (this.sneak || this.fall > 3 || !this.snowWalk()) return; const w = this.w, y = Math.floor(b[1] + 0.001) - 1; for (let Y = y; Y >= Math.floor(b[1] + Math.min(0, dy)) - 1; Y--) for (let z = Math.floor(b[2] + Math.min(0, dz)); z <= Math.floor(b[5] + Math.max(0, dz)); z++) for (let x = Math.floor(b[0] + Math.min(0, dx)); x <= Math.floor(b[3] + Math.max(0, dx)); x++) if (w.get(x, Y, z) >> 4 === B.fresh_snow) list.push([x, Y, z, x + 1, Y + 1, z + 1]);
  }
  /** 新雪の中でこごえる */
  chill() {
    const cold = this.inSnow && !(this as any).creative && !(this as any).spectator && !/^yuki/.test(this.type) && this.type !== 'haniwa' && !this.eq.some((s, k) => k > 1 && s && /^leather_/.test(s.i));
    if (cold) this.freeze = Math.min(180, this.freeze + 1); else if (this.freeze > 0) this.freeze = Math.max(0, this.freeze - 2);
    if (this.freeze >= 140 && this.age % 40 === 0) this.damage(this.fireproof ? 5 : 1, 'freeze');
  }
  /** 息・火・窒息など */
  vitals() {
    const w = this.w; this.chill(); if (this.inSnow && this.fire > 0) { this.fire = 0; this.sound('fizz', 0.5); }
    if (this.hurtT > 0) this.hurtT--; if (this.lastByT > 0) this.lastByT--; else this.lastBy = null; if (this.byPlayerT > 0) this.byPlayerT--;
    if (this.fire > 0) { this.fire--; if (this.fireproof || this.has('fireres')) this.fire = 0; else { if (this.fire % 20 === 0) this.damage(1, 'fire'); if (w.hasSky && w.game.rainAt(Math.floor(this.x), Math.floor(this.y + this.h), Math.floor(this.z))) this.fire = Math.min(this.fire, 1) && 0; } }
    if (!this.aquatic) { if (this.under && !this.has('waterb') && !this.has('conduit') && !this.undead) { const r = this.enchMax('respiration') + (this.eq[2]?.i === 'kappa_dish' ? 1 : 0); if (!r || rint(r + 1) === 0) this.air--; if (this.air <= -20) { this.air = 0; this.damage(2, 'drown'); w.game.fx('bubble', this.x, this.ey, this.z, 6); } } else if (this.air < 300) this.air = Math.min(300, this.air + 4); }
    else if (!this.wet) { if (--this.air < -20) { this.air = 0; this.damage(1, 'drown'); } } else this.air = 300;
    if (!this.noClip && !this.ride) { const x = Math.floor(this.x), y = Math.floor(this.ey), z = Math.floor(this.z), s = w.get(x, y, z); if (OPAQUE[s] && FULLCUBE[s] && s >> 4 !== B.moving_block) this.damage(1, 'suffocate'); }
    if (this.ground) { const f = w.get(Math.floor(this.x), Math.floor(this.y - 0.01), Math.floor(this.z)) >> 4; if (f === B.magma && !this.sneak && !this.fireproof && !elv(this.eq[5], 'frost')) this.damage(1, 'fire'); }
    this.tickFx();
  }
  onLadder(): boolean {
    const x = Math.floor(this.x), y = Math.floor(this.y), z = Math.floor(this.z), s = this.w.get(x, y, z), id = s >> 4;
    if (BLOCKS[id].climb) return true;
    return SHAPE[id] === Shape.TRAPDOOR && !!(s & 8) && this.w.get(x, y - 1, z) >> 4 === B.ladder;
  }
  moveSpeed() { let v = this.speed * (this.sprint ? 1.3 : 1); v *= 1 + 0.2 * this.amp('speed'); v *= Math.max(0, 1 - 0.15 * this.amp('slow')); if (this.freeze > 0) v *= 1 - 0.4 * Math.min(1, this.freeze / 140); return v; }
  jumpPow() { return 0.42 + 0.1 * this.amp('jump'); }
  doJump() { this.vy = this.jumpPow(); if (this.sprint) { this.vx -= Math.sin(this.yaw) * 0.2; this.vz -= Math.cos(this.yaw) * 0.2; } this.ground = false; }
  accel(f: number, s: number, k: number) { let l = f * f + s * s; if (l < 1e-4) return; l = Math.sqrt(l); const q = k / Math.max(1, l), a = Math.sin(this.yaw), b = Math.cos(this.yaw); f *= q; s *= q; this.vx += -a * f + b * s; this.vz += -b * f - a * s; }
  /** 入力(mf 前, ms 右, jump)に合わせて動く */
  travel() {
    const w = this.w, slowfall = this.vy <= 0 && this.has('slowfall'), g = this.noGrav ? 0 : slowfall ? 0.01 : 0.08;
    if (slowfall) this.fall = 0;
    if (this.jumpCd > 0) this.jumpCd--;
    if (Math.abs(this.vx) < 0.003) this.vx = 0; if (Math.abs(this.vy) < 0.003) this.vy = 0; if (Math.abs(this.vz) < 0.003) this.vz = 0;
    if (this.jump) {
      if (this.wet > 0 && (!this.ground || this.wet > 0.4)) this.vy += 0.04; else if (this.hot > 0 && (!this.ground || this.hot > 0.4)) this.vy += 0.04;
      else if (this.inSnow && !this.flying) this.vy = 0.2;
      else if (this.ground && this.jumpCd === 0) { this.doJump(); this.jumpCd = 10; }
    } else this.jumpCd = 0;
    const f = this.mf * 0.98, s = this.ms * 0.98; this.climbing = false;
    if (this.wet > 0 && !this.flying) {
      let d = this.sprint ? 0.9 : 0.8, k = 0.02; const dep = Math.min(3, elv(this.eq[5], 'depth')) * (this.ground ? 1 : 0.5); if (dep) { d += ((0.546 - d) * dep) / 3; k += ((this.moveSpeed() - k) * dep) / 3; } if (this.aquatic) { d = 0.9; k = this.moveSpeed(); } if (this.has('conduit')) d = 0.96;
      this.accel(f, s, k); this.move(this.vx, this.vy, this.vz);
      const cl = this.hitWall && this.onLadder(); if (cl) this.vy = 0.2;
      this.vx *= d; this.vy *= 0.8; this.vz *= d; if (!this.noGrav && !this.swim) this.vy -= this.sprint && this.isPlayer ? 0.005 : 0.02;
      if (this.hitWall && !w.hits([this.x - this.width / 2 + this.vx, this.y + 0.6, this.z - this.width / 2 + this.vz, this.x + this.width / 2 + this.vx, this.y + 0.6 + this.h, this.z + this.width / 2 + this.vz]) && (this.jump || !this.isPlayer)) this.vy = 0.3;
    } else if (this.hot > 0 && !this.flying) {
      this.accel(f, s, 0.02); this.move(this.vx, this.vy, this.vz); this.vx *= 0.5; this.vy *= 0.5; this.vz *= 0.5; if (!this.noGrav) this.vy -= 0.02;
      if (this.hitWall && !w.hits([this.x - this.width / 2, this.y + 0.6, this.z - this.width / 2, this.x + this.width / 2, this.y + 0.6 + this.h, this.z + this.width / 2])) this.vy = 0.3;
    } else if (this.glide) {
      const [lx, ly, lz] = this.look(), hl = Math.hypot(lx, lz), hv = Math.hypot(this.vx, this.vz), c = Math.cos(this.pitch) ** 2 * Math.min(1, 1 / 0.4);
      this.vy += g * (-1 + c * 0.75);
      if (this.vy < 0 && hl > 0) { const q = this.vy * -0.1 * c; this.vy += q; this.vx += (lx * q) / hl; this.vz += (lz * q) / hl; }
      if (this.pitch > 0 && hl > 0) { const q = hv * Math.sin(this.pitch) * 0.04; this.vy += q * 3.2; this.vx -= (lx * q) / hl; this.vz -= (lz * q) / hl; }
      if (hl > 0) { this.vx += ((lx / hl) * hv - this.vx) * 0.1; this.vz += ((lz / hl) * hv - this.vz) * 0.1; }
      this.vx *= 0.99; this.vy *= 0.98; this.vz *= 0.99; const o = Math.hypot(this.vx, this.vz);
      if (this.vy > -0.5) this.fall = 1; this.move(this.vx, this.vy, this.vz);
      if (this.hitWall) { const n = (o - Math.hypot(this.vx, this.vz)) * 10 - 3; if (n > 0) { this.sound(n > 4 ? 'fall_big' : 'fall_small'); this.damage(n, 'fly'); } }
      if (this.ground) this.glide = false;
    } else {
      const fl = this.floorAt()[3] >> 4, b = BLOCKS[fl], sl = this.ground ? b.slip : 1; let sp = this.moveSpeed(); if (this.ground && b.slow < 1) sp *= fl === B.ash_sand && elv(this.eq[5], 'ash_speed') ? 1 + 0.15 * elv(this.eq[5], 'ash_speed') : b.slow;
      const k = this.ground ? sp * (0.21600002 / (sl * sl * sl)) : this.flying ? sp * 0.5 : this.sprint ? 0.026 : 0.02;
      this.accel(f, s, k);
      const lad = this.onLadder() && !this.flying;
      if (lad) { this.climbing = true; this.fall = 0; this.vx = clamp(this.vx, -0.15, 0.15); this.vz = clamp(this.vz, -0.15, 0.15); this.vy = Math.max(this.vy, -0.15); if (this.sneak && this.vy < 0 && this.isPlayer) this.vy = 0; }
      this.move(this.vx, this.vy, this.vz);
      if (lad && (this.hitWall || this.jump)) this.vy = 0.2;
      if (this.has('levit')) { this.vy += (0.05 * this.amp('levit') - this.vy) * 0.2; this.fall = 0; } else if (!w.loaded(Math.floor(this.x), Math.floor(this.z))) this.vy = 0; else this.vy -= g;
      const d = this.ground || sl !== 1 ? sl * 0.91 : 0.91; this.vx *= d; this.vz *= d; this.vy *= 0.98;
    }
  }
  /** 足音。はしごをのぼる音、水をかく音も */
  private stepD = 0;
  steps() {
    if (this.ride || this.noClip || (this as any).flying || (this as any).spectator) return; const g = this.w.game, p = g.player; if (!this.isPlayer && (this.noGrav || !p || this.dist(p) > 14)) return;
    const d = Math.hypot(this.x - this.px, this.z - this.pz), dy = Math.abs(this.y - this.py), v = (this.isPlayer ? 1 : 0.55) * clamp(this.h * 0.7, 0.4, 1.2); if (d > 2 || d + dy < 0.004) return;
    if (this.wet > 0.2) { this.stepD += Math.hypot(d, dy); if (this.stepD > 1.7) { this.stepD = 0; if (!this.under || this.isPlayer) this.sound('swim', (this.under ? 0.12 : 0.24) * v, 0.85 + Math.random() * 0.4); } return; }
    if (this.climbing && !this.ground) this.stepD += dy * 1.25; else if (this.ground) this.stepD += d; else return;
    if (this.stepD < (this.sprint ? 1.9 : 1.55) * clamp(this.h * 0.55, 0.45, 1)) return; this.stepD = 0; if (!(this.sneak && this.isPlayer)) this.footfall(v);
  }
  /** 足もとのブロックの音を鳴らす */
  footfall(v: number) {
    const w = this.w, x = Math.floor(this.x), y = Math.floor(this.y + 0.02), z = Math.floor(this.z); let s = w.get(x, y, z); const sh = SHAPE[s >> 4]; if (!s || !(this.climbing || sh === Shape.SNOW || sh === Shape.CARPET || (SOLID[s >> 4] && !FULLCUBE[s]))) s = this.floorAt()[3]; if (s) w.game.blockSound(w, 'step', s, this.x - 0.5, this.y - 0.5, this.z - 0.5, v);
  }
  /** 手足の振り */
  limbs() { this.steps(); this.pla = this.la; this.psw = this.sw; this.phyaw = this.hyaw; this.pbody = this.bodyYaw; const d = Math.hypot(this.x - this.px, this.z - this.pz); this.la += (Math.min(1, d * 4) - this.la) * 0.4; this.ls += this.la; if (this.swinging) { this.sw += 1 / 6; if (this.sw >= 1) { this.sw = 0; this.swinging = false; } } }
  /** まわりの生き物と押し合う */
  crowd() { if (this.ghost || this.ride) return; for (const e of this.w.inBox(this.box(-0.05), (q) => q !== this && q.living && !q.ghost && !q.ride)) { let dx = e.x - this.x, dz = e.z - this.z, m = Math.max(Math.abs(dx), Math.abs(dz)); if (m < 0.01) { dx = rfloat(-0.01, 0.01); dz = rfloat(-0.01, 0.01); m = 0.01; } m = Math.sqrt(m); const k = Math.min(1, 1 / m) * 0.05 / m; if (!(e as any).still) e.push(dx * k, 0, dz * k); if (!(this as any).still) this.push(-dx * k, 0, -dz * k); } }
  data(): any { const o: any = { hp: this.hp }; if (this.fx.size) o.fx = [...this.fx].map(([n, e]) => [n, e.t, e.a, e.amb ? 1 : 0]); if (this.eq.some((s) => s)) o.eq = this.eq; if (this.absorb) o.ab = this.absorb; return o; }
  load(d: any): this { if (d.hp !== undefined) this.hp = d.hp; if (d.fx) for (const [n, t, a, m] of d.fx) this.fx.set(n, { t, a, amb: !!m }); if (d.eq) this.eq = d.eq.map((s: Stack) => (s ? copy(s) : null)); if (d.ab) this.absorb = d.ab; return this; }
}
void chance; void SOLID;
