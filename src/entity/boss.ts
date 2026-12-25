// ボス: 星喰いクジラ と ヤマタ
import { Mob, SPEC } from './mob';
import { Entity, MAKE } from './entity';
import { B, BLOCKS, st } from '../world/blocks';
import { chance, clamp, rfloat, rint, wrapAngle } from '../core/util';
import { ITEM, mk, regEgg } from '../item/items';
import { Fireball } from './projectiles';
import { STAR_PILLARS, STAR_Y } from '../world/gen2';

// ======================== 星喰いクジラ(星界の主) ========================
/** 体の後ろは通った道をなぞる。segは頭からの位置の記録 */
export class Whale extends Mob {
  trail: [number, number, number, number, number][] = []; mode = 'circle'; mt = 0; ang = 0; tgt: [number, number, number] = [0, 90, 0]; phase = 0; healBy: any = null; breath = 0; mouth = 0; pmouth = 0; dyingT = 0; flap = 0; vyw = 0; perched = 0; landY = STAR_Y + 7;
  constructor() { super('hoshikui'); this.persist = false; this.keep = true; this.noGrav = true; this.noClip = true; this.fireproof = true; this.still = true; }
  /** 体の部品の位置(頭0, 胸1, 腹2, 尾3, 尾びれ4) */
  seg(k: number, a = 1): [number, number, number, number, number] { const i = Math.min(this.trail.length - 1, Math.round(k * 7)), t = this.trail[i] || [this.x, this.y, this.z, this.yaw, this.pitch], n = this.trail[Math.min(this.trail.length - 1, i + 1)] || t, f = 1 - a; return [t[0] + (n[0] - t[0]) * f, t[1] + (n[1] - t[1]) * f, t[2] + (n[2] - t[2]) * f, t[3] + wrapAngle(n[3] - t[3]) * f, t[4] + (n[4] - t[4]) * f]; }
  parts(): [number, number, number, number][] { return [0, 1, 2, 3].map((k) => { const s = this.seg(k); return [s[0], s[1], s[2], [2.6, 3.4, 3, 1.6][k]] as [number, number, number, number]; }); }
  tick() {
    this.base(); this.pmouth = this.mouth; const w = this.w, g = w.game, p = g.player;
    if (this.hp <= 0) { this.dyingT++; this.y += 0.05; this.trail.unshift([this.x, this.y, this.z, this.yaw, this.pitch]); if (this.trail.length > 60) this.trail.length = 60; g.fx('burst', this.x + rfloat(-5, 5), this.y + rfloat(-3, 3), this.z + rfloat(-5, 5), 0xc8a0ff, 10); if (this.dyingT % 12 === 0) g.sound('explode', this.x, this.y, this.z, 2, 1.2); if (this.dyingT > 100 && this.dyingT % 5 === 0) g.dropXp(w, this.x, this.y, this.z, 220); if (this.dyingT > 200) { this.dead = true; g.whaleDead(this); } return; }
    if (this.hurtT > 0) this.hurtT--; if (this.byPlayerT > 0) this.byPlayerT--; if (this.lastByT > 0) this.lastByT--;
    this.mt++; const slow = this.hp < this.maxHp * 0.5;
    // 結晶で回復
    if (this.age % 10 === 0) { const c = w.near(this.x, this.y, this.z, 60, (e) => e.type === 'star_crystal'); this.healBy = c.sort((a, b) => a.dist(this) - b.dist(this))[0] || null; if (this.healBy) this.heal(1); }
    let sp = 0.62, turn = 0.045, ty: number;
    switch (this.mode) {
      case 'circle': { this.ang += 0.011; this.tgt = [Math.cos(this.ang) * 46, 92 + Math.sin(this.ang * 2.3) * 9, Math.sin(this.ang) * 46]; if (this.mt > 260 && p.w === w && p.hp > 0) { const r = Math.random(), nC = w.ents.filter((e) => e.type === 'star_crystal' && !e.dead).length; this.go(r < 0.35 ? 'charge' : r < 0.7 ? 'strafe' : nC <= 4 || slow ? 'land' : 'strafe'); } break; }
      case 'charge': { this.tgt = [p.x, p.y + 1, p.z]; sp = 0.95; turn = 0.06; if (this.mt === 1) g.sound('whale_roar', this.x, this.y, this.z, 5, 1); if (this.dist(p) < 6 || this.mt > 160) this.go('rise'); break; }
      case 'strafe': { const a = Math.atan2(this.z - p.z, this.x - p.x) + 0.02; this.tgt = [p.x + Math.cos(a) * 30, p.y + 20, p.z + Math.sin(a) * 30]; this.mouth += ((this.mt % 40 > 24 ? 1 : 0) - this.mouth) * 0.3; if (this.mt % 40 === 34 && this.dist(p) < 70 && w.clear(this.x, this.y, this.z, p.x, p.ey, p.z)) { const e = new Fireball(); e.type = 'fireball'; e.kind = 'star'; e.owner = this; const [lx, ly, lz] = this.fwd(); e.put(this.x + lx * 4, this.y + ly * 4, this.z + lz * 4); e.width = e.h = 0.8; w.add(e); e.shootAt(p.x + rfloat(-1, 1), p.y, p.z + rfloat(-1, 1), 0.1, 0.3); g.sound('star_breath', this.x, this.y, this.z, 3, 0.8); } if (this.mt > 170) this.go('rise'); break; }
      case 'rise': this.tgt = [this.x * 0.7 + rfloat(-3, 3), 108, this.z * 0.7]; if (this.y > 98 || this.mt > 120) this.go('circle'); break;
      case 'land': { this.tgt = [0, this.landY + 2.5, 0]; sp = Math.hypot(this.x, this.z) < 14 ? 0.35 : 0.7; turn = 0.09; if (Math.hypot(this.x, this.z) < 3 && Math.abs(this.y - this.tgt[1]) < 2) { this.go('perch'); this.perched = 0; } if (this.mt > 400) this.go('rise'); break; }
      case 'perch': { sp = 0; this.x *= 0.9; this.z *= 0.9; this.y += (this.landY + 2.2 - this.y) * 0.2; const a = Math.atan2(-(p.x - this.x), -(p.z - this.z)); this.yaw += clamp(wrapAngle(a - this.yaw), -0.05, 0.05); this.pitch *= 0.8; if (this.mt % 80 < 40 && this.dist(p) < 30) { this.mouth = Math.min(1, this.mouth + 0.1); if (this.mt % 80 > 12) { const [lx, , lz] = this.fwd(); for (let k = 0; k < 4; k++) { const d = 4 + Math.random() * 10; g.fx('starfall', this.x + lx * d + rfloat(-1, 1) * d * 0.15, this.landY - 0.4 + rfloat(0, 1.4), this.z + lz * d + rfloat(-1, 1) * d * 0.15, 1); } if (this.mt % 10 === 0) { const dx = p.x - this.x, dz = p.z - this.z, l = Math.hypot(dx, dz); if (l < 15 && (dx * lx + dz * lz) / l > 0.85 && Math.abs(p.y - this.landY) < 5) p.hurt(6, 'magic', this); } if (this.mt % 16 === 0) g.sound('star_breath', this.x, this.y, this.z, 2, 0.6); } } else this.mouth *= 0.8; if (this.mt % 100 === 90) { g.sound('whale_roar', this.x, this.y, this.z, 5, 0.8); for (const e of w.near(this.x, this.y, this.z, 11, (q) => q.living && q !== this) as any[]) { const dx = e.x - this.x, dz = e.z - this.z, l = Math.hypot(dx, dz) || 1; e.push((dx / l) * 1.3, 0.6, (dz / l) * 1.3); } } if (this.mt > 320 || this.perched > 60) this.go('rise'); break; }
    }
    if (sp > 0) {
      const dx = this.tgt[0] - this.x, dy = this.tgt[1] - this.y, dz = this.tgt[2] - this.z, hd = Math.hypot(dx, dz), wy = Math.atan2(-dx, -dz), d = wrapAngle(wy - this.yaw); this.vyw += (clamp(d, -1, 1) * turn - this.vyw) * 0.2; this.yaw += this.vyw; ty = clamp(Math.atan2(dy, hd), -0.8, 0.8); this.pitch += (ty - this.pitch) * 0.06; const [lx, ly, lz] = this.fwd(); this.vx += (lx * sp - this.vx) * 0.1; this.vy += (ly * sp - this.vy) * 0.1; this.vz += (lz * sp - this.vz) * 0.1; this.x += this.vx; this.y += this.vy; this.z += this.vz; if (this.mode !== 'strafe') this.mouth += ((this.mode === 'charge' && this.dist(p) < 20 ? 1 : 0) - this.mouth) * 0.15;
    }
    this.flap += 0.09 + sp * 0.06; this.trail.unshift([this.x, this.y, this.z, this.yaw, this.pitch]); if (this.trail.length > 60) this.trail.length = 60;
    if (this.age % 2 === 0) g.fx('starfall', this.x + rfloat(-3, 3), this.y - 2, this.z + rfloat(-3, 3), 1);
    // ぶつかる・ブロックを食べる
    const parts = this.parts(); for (const [x, y, z, r] of parts) for (const e of w.near(x, y, z, r + 0.6, (q) => q.living && q !== this && !(q as any).spectator) as any[]) if (e.hurt(this.mode === 'perch' ? 3 : 8, 'mob', this)) { const dx = e.x - x, dz = e.z - z, l = Math.hypot(dx, dz) || 1; e.push((dx / l) * 0.9, 0.45, (dz / l) * 0.9); }
    if (g.level.rules.mobGriefing !== false && this.mode !== 'perch' && this.age % 3 === 0) for (const [x, y, z, r] of parts.slice(0, 2)) { const R = Math.ceil(r - 0.6); let n = 0; for (let a = -R; a <= R; a++) for (let b = -R; b <= R; b++) for (let c = -R; c <= R; c++) { if (a * a + b * b + c * c > R * R) continue; const X = Math.floor(x) + a, Y = Math.floor(y) + b, Z = Math.floor(z) + c, s = w.get(X, Y, Z), id = s >> 4; if (!s || id === B.bedrock || id === B.obsidian || id === B.star_stone || id === B.star_gate || id === B.whale_egg || id === B.crying_obsidian || BLOCKS[id].hard < 0 || BLOCKS[id].name.startsWith('iron_bars')) continue; w.set(X, Y, Z, 0); if (n++ < 5) g.breakFx(w, X, Y, Z, s); } }
    if (chance(0.004)) g.sound('whale_song', this.x, this.y, this.z, 5, 0.9 + Math.random() * 0.2);
    this.bodyYaw = this.hyaw = this.yaw;
  }
  fwd(): [number, number, number] { const c = Math.cos(this.pitch); return [-Math.sin(this.yaw) * c, Math.sin(this.pitch), -Math.cos(this.yaw) * c]; }
  go(m: string) { this.mode = m; this.mt = 0; }
  /** 矢などが当たるか確かめる箱 */
  box(g = 0): any { const r = 2.4 + g; return [this.x - r, this.y - r, this.z - r, this.x + r, this.y + r, this.z + r]; }
  onHurt(n: number, kind: string, by?: Entity) { if (kind === 'magic' && by !== this.w.game.player) return -1; if (this.mode === 'perch') { this.perched += n; if (kind === 'arrow') { return n * 0.5; } } return kind === 'explode' ? n * 0.6 : n; }
  hurtSound() { this.w.game.sound('whale_hurt', this.x, this.y, this.z, 4, 1); }
  onDeath() { this.w.game.sound('whale_death', this.x, this.y, this.z, 6, 1); this.dyingT = 0; this.w.game.player.stat('k:hoshikui'); }
  despawn() {} data() { const o = super.data(); o.mode = this.mode === 'perch' || this.mode === 'land' ? 'rise' : this.mode; o.phase = this.phase; return o; } load(d: any) { super.load(d); this.mode = d.mode || 'circle'; return this; }
}
SPEC.hoshikui = { ja: '星喰いクジラ', hp: 200, w: 5, h: 5, walk: 0, cat: 'boss', model: 'whale', goals: [], snd: 'none', kb: 1, fly: true, fireproof: true };
MAKE.hoshikui = () => new Whale();
export const pillarsOf = (seed: number) => STAR_PILLARS(seed);

// ======================== ヤマタ(八つ首の大蛇) ========================
export const HEADS: { ja: string; col: number; pow: number }[] = [{ ja: '火', col: 0xff6a2a, pow: 1 }, { ja: '水', col: 0x3a9aff, pow: 4 }, { ja: '氷', col: 0xa8e8ff, pow: 2 }, { ja: '雷', col: 0xffe04a, pow: 0 }, { ja: '毒', col: 0x8ae03a, pow: 3 }, { ja: '風', col: 0xc8ffd8, pow: 4 }, { ja: '土', col: 0xc89a5a, pow: 0 }, { ja: '闇', col: 0x9a5aff, pow: 2 }];
export class Yamata extends Mob {
  hd: { x: number; y: number; z: number; px: number; py: number; pz: number; m: number; t: number; hp: number }[] = []; spawnT = 160; rage = false; sleepT = 0; stomp = 0; tailT = 0; pstomp = 0;
  constructor() { super('yamata'); this.persist = this.keep = true; this.still = true; this.fireproof = true; this.step = 1.2; for (let k = 0; k < 8; k++) this.hd.push({ x: 0, y: 0, z: 0, px: 0, py: 0, pz: 0, m: 0, t: 60 + k * 17, hp: 40 }); }
  alive() { return Math.max(1, Math.ceil((this.hp / this.maxHp) * 8)); }
  tick() {
    this.limbs(); this.base(); const w = this.w, g = w.game, p = g.player; this.pstomp = this.stomp; if (this.stomp > 0) this.stomp--;
    if (this.hp <= 0) { this.deathT++; if (this.deathT % 5 === 0) { g.fx('burst', this.x + rfloat(-2, 2), this.y + rfloat(0, 5), this.z + rfloat(-2, 2), HEADS[rint(8)].col, 16); g.sound('explode', this.x, this.y, this.z, 1.4, 1.4); } if (this.deathT > 100) { this.dead = true; g.fx('burst', this.x, this.y + 2, this.z, 0xffe080, 80); for (const [i, n] of [['magatama', 1], ['kusanagi', 1], ['serpent_scale', 8 + rint(9)], ['disc_oni', 1]] as [string, number][]) { const e = g.drop(w, this.x, this.y + 1, this.z, mk(i, n)); if (e) e.life = 1e9; } g.dropXp(w, this.x, this.y + 1, this.z, 1200); g.award('yamata'); g.bossDown('yamata'); } return; }
    if (this.hurtT > 0) this.hurtT--; if (this.atkCd > 0) this.atkCd--; if (this.pathCd > 0) this.pathCd--; if (this.lastByT > 0) this.lastByT--; if (this.byPlayerT > 0) this.byPlayerT--; this.fluids(); this.mf = this.ms = 0; this.jump = false;
    if (this.spawnT > 0) { this.spawnT--; this.hp = Math.min(this.maxHp, this.hp + this.maxHp / 160); if (this.spawnT % 8 === 0) g.fx('burst', this.x + rfloat(-2, 2), this.y + rfloat(0, 3), this.z + rfloat(-2, 2), 0x9a5aff, 8); if (this.spawnT === 0) { g.explode(w, this.x, this.y + 1, this.z, 5, { src: this }); g.sound('yamata_roar', this.x, this.y, this.z, 5, 1); } }
    else {
      const t: any = p.w === w && p.hp > 0 && !p.creative && !p.spectator && this.dist(p) < 70 ? p : null; this.target = t; if (this.hp < this.maxHp * 0.5 && !this.rage) { this.rage = true; g.sound('yamata_roar', this.x, this.y, this.z, 5, 0.7); g.toast('ヤマタが怒りだした!'); for (let k = 0; k < 4; k++) g.lightning(w, this.x + rfloat(-12, 12), this.y, this.z + rfloat(-12, 12), true); }
      if (t) { this.lookAt(t, 0.08); this.yaw += clamp(wrapAngle(this.hyaw - this.yaw), -0.04, 0.04); const d = this.dist2d(t); this.speed = this.bps(this.rage ? 4 : 3); if (d > 7) { this.goTo(t.x, t.y, t.z, 1, 15); if (!this.follow(1)) this.steer(t.x, t.z, 1); this.speed = this.bps(this.rage ? 4 : 3); } else if (this.atkCd <= 0) { this.atkCd = this.rage ? 50 : 80; this.stomp = 20; this.tailT = 1; g.sound('stomp', this.x, this.y, this.z, 2, 1); g.shake(6); for (const e of w.near(this.x, this.y + 1, this.z, 7, (q) => q.living && q !== this) as any[]) { const dx = e.x - this.x, dz = e.z - this.z, l = Math.hypot(dx, dz) || 1; if (e.hurt(10, 'mob', this)) e.push((dx / l) * 0.9, 0.7, (dz / l) * 0.9); } this.crush(); } if (this.hitWall && this.age % 10 === 0) this.crush(); }
      const n = this.alive(); for (let k = 0; k < n; k++) { const h = this.hd[k]; h.m *= 0.9; if (!t) continue; if (--h.t <= 0) { h.t = (this.rage ? 44 : 74) + rint(70); if (w.clear(h.x, h.y, h.z, t.x, t.ey, t.z) || chance(0.3)) this.spit(k, h, t); } }
      if (this.age % 40 === 0) this.heal(1); if (chance(0.004)) g.sound('yamata_roar', this.x, this.y, this.z, 3, 0.9 + Math.random() * 0.2);
    }
    this.travel(); this.placeHeads(); this.bodyYaw += wrapAngle(this.yaw - this.bodyYaw) * 0.2; for (const e of w.inBox(this.box(0.1), (q) => q.living && q !== this && !(q as any).spectator) as any[]) if (e.hurt(6, 'mob', this)) e.push((e.x - this.x) * 0.2, 0.3, (e.z - this.z) * 0.2);
  }
  /** 首の先の位置 */
  placeHeads() { const n = 8; for (let k = 0; k < n; k++) { const h = this.hd[k]; h.px = h.x; h.py = h.y; h.pz = h.z; const a = this.bodyYaw + (k - 3.5) * 0.36, T = this.age * 0.05 + k * 1.7, r = 3.4 + (k % 2) * 1.3 + Math.sin(T) * 0.3 + h.m * 1.5, y = 4.3 + ((k * 5) % 4) * 0.75 + Math.sin(T * 0.7 + k) * 0.35 - h.m * 0.6 - (k >= this.alive() ? 5 : 0); h.x = this.x - Math.sin(a) * r; h.y = this.y + y; h.z = this.z - Math.cos(a) * r; if (this.age < 3) { h.px = h.x; h.py = h.y; h.pz = h.z; } } }
  spit(k: number, h: any, t: any) { const g = this.w.game, q = HEADS[k]; h.m = 1; if (q.ja === '雷') { g.lightning(this.w, t.x + rfloat(-2, 2), t.y, t.z + rfloat(-2, 2)); return; } const e = new Fireball(); e.type = 'fireball'; e.kind = 'orb'; e.col = q.col; e.pow = q.pow; e.owner = this; e.dmgV = this.rage ? 9 : 7; e.width = e.h = 0.6; e.put(h.x, h.y, h.z); this.w.add(e); const d = this.dist(t); e.shootAt(t.x + t.vx * d * 0.6 + rfloat(-1, 1), t.y + 0.8, t.z + t.vz * d * 0.6 + rfloat(-1, 1), 0.06, 0.5); g.sound('orb', h.x, h.y, h.z, 1.4, 0.7 + k * 0.08); }
  crush() { if (this.w.game.level.rules.mobGriefing === false) return; const w = this.w, b = this.box(1); let n = 0; for (let y = Math.floor(this.y); y <= Math.floor(this.y + 4); y++) for (let z = Math.floor(b[2]); z <= Math.floor(b[5]); z++) for (let x = Math.floor(b[0]); x <= Math.floor(b[3]); x++) { const s = w.get(x, y, z), d = BLOCKS[s >> 4]; if (!s || d.hard < 0 || d.hard > 40 || s >> 4 === B.water || s >> 4 === B.lava) continue; if (n++ < 14) w.game.breakFx(w, x, y, z, s); w.set(x, y, z, 0); } }
  onHurt(n: number, kind: string, by?: Entity) { if (this.spawnT > 0) return -1; if (kind === 'arrow' && this.rage) n *= 0.4; if (kind === 'explode') n *= 0.5; const a = this.alive(); const h = this.hp - n * 0.7; const b = Math.max(1, Math.ceil((h / this.maxHp) * 8)); if (b < a) { const q = this.hd[a - 1]; this.w.game.fx('burst', q.x, q.y, q.z, HEADS[a - 1].col, 30); this.w.game.sound('yamata_roar', q.x, q.y, q.z, 3, 1.4); } void by; return n; }
  hurtSound() { this.w.game.sound('yamata_hurt', this.x, this.y + 3, this.z, 3, 1); } onDeath() { this.w.game.sound('yamata_roar', this.x, this.y, this.z, 6, 0.5); this.w.game.player.stat('k:yamata'); } despawn() { if (this.w.game.level.diff === 0) this.dead = true; }
}
SPEC.yamata = { ja: 'ヤマタ', hp: 320, w: 3.4, h: 4.2, walk: 3, cat: 'boss', model: 'yamata', goals: [], snd: 'none', kb: 1, armor: 6, fireproof: true };
MAKE.yamata = () => new Yamata();
regEgg('hoshikui', '星喰いクジラ', 0x2a1c5a, 0xffe08a); regEgg('yamata', 'ヤマタ', 0x3a5a3a, 0xc83a4a); ITEM.egg_hoshikui.hidden = true; ITEM.egg_yamata.hidden = true;
void st;
