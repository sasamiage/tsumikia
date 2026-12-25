// 動くものの土台: 位置・当たり判定・流体・落下
import type { World } from '../world/world';
import { B, BLOCKS, SHAPE, SOLID, Shape } from '../world/blocks';
import { AABB, clamp, rint, wrapAngle } from '../core/util';
import { current } from '../world/fluids';
import * as C from '../world/circuit';
import type { Stack } from '../item/items';

let nextId = 1;
export class Entity {
  w: World; uid = nextId++; type = '';
  x = 0; y = 0; z = 0; px = 0; py = 0; pz = 0; vx = 0; vy = 0; vz = 0;
  yaw = 0; pitch = 0; pyaw = 0; ppitch = 0;
  width = 0.6; h = 1.8; step = 0;
  ground = false; hitWall = false; hitTop = false; wet = 0; hot = 0; under = false; underLava = false;
  fall = 0; fire = 0; age = 0; dead = false; web = false; /** 新雪に入っている(最後に触れたときの年齢) */ snowT = -9; soft = 1; slowIn = 1;
  noGrav = false; noClip = false; ghost = false; living = false; cart = false; persist = false; isPlayer = false; fireproof = false;
  ride: Entity = null; riders: Entity[] = []; nm = ''; keep = false;
  portalT = 0; portalCd = 0; sinceGround = 0;
  hurt: (n: number, kind: string, by?: Entity) => boolean = null;
  get eye() { return this.h * 0.85; }
  get ex() { return this.x; } get ey() { return this.y + this.eye; } get ez() { return this.z; }
  put(x: number, y: number, z: number): this { this.x = this.px = x; this.y = this.py = y; this.z = this.pz = z; return this; }
  box(g = 0): AABB { const q = this.width / 2; return [this.x - q - g, this.y - g, this.z - q - g, this.x + q + g, this.y + this.h + g, this.z + q + g]; }
  push(vx: number, vy: number, vz: number) { this.vx += vx; this.vy += vy; this.vz += vz; }
  shift(dx: number, dy: number, dz: number) { const v = [this.vx, this.vy, this.vz], f = this.fall, g = this.ground; this.move(dx, dy, dz, true); [this.vx, this.vy, this.vz] = v; this.fall = f; this.ground = g || this.ground; }
  dist(e: { x: number; y: number; z: number }) { return Math.hypot(this.x - e.x, this.y - e.y, this.z - e.z); }
  dist2d(e: { x: number; z: number }) { return Math.hypot(this.x - e.x, this.z - e.z); }
  look(): [number, number, number] { const c = Math.cos(this.pitch); return [-Math.sin(this.yaw) * c, Math.sin(this.pitch), -Math.cos(this.yaw) * c]; }
  sees(e: Entity) { return this.w.clear(this.x, this.ey, this.z, e.x, e.ey, e.z) || this.w.clear(this.x, this.ey, this.z, e.x, e.y + 0.2, e.z); }
  face(x: number, y: number, z: number, max = 10) { const dx = x - this.x, dz = z - this.z, dy = y - this.ey; this.yaw += clamp(wrapAngle(Math.atan2(-dx, -dz) - this.yaw), -max, max); this.pitch += clamp(Math.atan2(dy, Math.hypot(dx, dz)) - this.pitch, -max, max); }
  sound(n: string, vol = 1, pitch = 0.9 + Math.random() * 0.2) { this.w.game.sound(n, this.x, this.y + this.h * 0.5, this.z, vol, pitch); }

  // ======== 動く ========
  move(dx: number, dy: number, dz: number, raw = false) {
    const w = this.w;
    if (this.noClip) { this.x += dx; this.y += dy; this.z += dz; this.ground = false; return; }
    if (!w.loaded(Math.floor(this.x), Math.floor(this.z))) { this.vx = this.vz = this.vy = 0; return; }
    if (this.web && !raw) { dx *= 0.25; dy *= 0.05; dz *= 0.25; this.vx = this.vy = this.vz = 0; this.web = false; }
    if (this.snowT === this.age - 1 && !raw && !(this as any).flying) { dx *= 0.6; dz *= 0.6; dy = clamp(dy, -0.11, 0.2); this.vy = clamp(this.vy, -0.11, 0.2); this.fall = 0; }
    const q = this.width / 2; let b = this.box();
    if (!raw && this.edgeStop()) { // しゃがみ中は端から落ちない
      const un = (X: number, Z: number) => { const t: AABB = [b[0] + X, b[1] - 0.61, b[2] + Z, b[3] + X, b[1], b[5] + Z]; return !w.hits(t); };
      while (dx && un(dx, 0)) dx = Math.abs(dx) < 0.05 ? 0 : dx - Math.sign(dx) * 0.05;
      while (dz && un(0, dz)) dz = Math.abs(dz) < 0.05 ? 0 : dz - Math.sign(dz) * 0.05;
      while (dx && dz && un(dx, dz)) { dx = Math.abs(dx) < 0.05 ? 0 : dx - Math.sign(dx) * 0.05; dz = Math.abs(dz) < 0.05 ? 0 : dz - Math.sign(dz) * 0.05; }
    }
    const ox = dx, oy = dy, oz = dz;
    const list = w.collide([b[0] + Math.min(0, dx), b[1] + Math.min(0, dy), b[2] + Math.min(0, dz), b[3] + Math.max(0, dx), b[4] + Math.max(0, dy), b[5] + Math.max(0, dz)]);
    this.solids(list, b, dx, dy, dz);
    const b0 = b.slice() as AABB;
    dy = clipY(list, b, dy); b[1] += dy; b[4] += dy;
    const xf = Math.abs(dx) >= Math.abs(dz);
    if (xf) { dx = clipX(list, b, dx); b[0] += dx; b[3] += dx; }
    dz = clipZ(list, b, dz); b[2] += dz; b[5] += dz;
    if (!xf) { dx = clipX(list, b, dx); b[0] += dx; b[3] += dx; }
    const land = oy < 0 && dy !== oy;
    if (this.step > 0 && (this.ground || land) && (dx !== ox || dz !== oz)) {
      const c = b0.slice() as AABB, st = this.step;
      const l2 = w.collide([c[0] + Math.min(0, ox), c[1], c[2] + Math.min(0, oz), c[3] + Math.max(0, ox), c[4] + st, c[5] + Math.max(0, oz)]); this.solids(l2, c, ox, st, oz);
      const up = clipY(l2, c, st); c[1] += up; c[4] += up;
      let sx = ox, sz = oz;
      if (xf) { sx = clipX(l2, c, sx); c[0] += sx; c[3] += sx; } sz = clipZ(l2, c, sz); c[2] += sz; c[5] += sz; if (!xf) { sx = clipX(l2, c, sx); c[0] += sx; c[3] += sx; }
      const dn = clipY(l2, c, -up); c[1] += dn; c[4] += dn;
      if (sx * sx + sz * sz > dx * dx + dz * dz + 1e-9) { b = c; dx = sx; dz = sz; dy = c[1] - b0[1]; }
    }
    this.x = (b[0] + b[3]) / 2; this.y = b[1]; this.z = (b[2] + b[5]) / 2; void q;
    if (raw) { if (land) this.ground = true; return; }
    this.hitWall = dx !== ox || dz !== oz; this.hitTop = oy > 0 && dy !== oy; const was = this.ground; this.ground = land;
    if (oy < 0 && !land) this.fall -= dy; 
    if (land) this.landed(oy, was); else if (this.hitTop) this.vy = 0;
    if (dx !== ox && Math.abs(dx) < Math.abs(ox)) this.vx = 0; if (dz !== oz && Math.abs(dz) < Math.abs(oz)) this.vz = 0;
    this.touch();
  }
  edgeStop(): boolean { return false; }
  /** 乗れる・ぶつかる生き物(舟など)を固い箱に加える */
  solids(list: AABB[], b: AABB, dx: number, dy: number, dz: number) {}
  /** 足もとのブロック */
  floorAt(): [number, number, number, number] { const x = Math.floor(this.x), z = Math.floor(this.z); let y = Math.floor(this.y - 0.2), s = this.w.get(x, y, z); if (!s) { const u = this.w.get(x, y - 1, z), sh = SHAPE[u >> 4]; if (sh === Shape.FENCE || sh === Shape.WALL || sh === Shape.GATE) { y--; s = u; } } return [x, y, z, s]; }
  landed(vy: number, was: boolean) {
    const [x, y, z, s] = this.floorAt(), b = BLOCKS[s >> 4], f = this.fall; this.fall = 0;
    if (f > 0.2 && !was) this.onLand(f, b.name, x, y, z, s);
    if (b.bounce && !this.edgeStop() && this.vy < -0.1) { this.vy = -this.vy * (this.living ? b.bounce : b.bounce * 0.8); this.ground = false; if (f > 1) this.sound('jelly', 0.6); } else this.vy = 0;
  }
  onLand(f: number, name: string, x: number, y: number, z: number, s: number) {
    if (this.living && f > 0.75 && s >> 4 === B.farmland && Math.random() < f - 0.5 && this.width * this.width * this.h > 0.4 && (this.isPlayer || this.w.game.level.rules.mobGriefing !== false)) { this.w.set(x, y, z, B.dirt << 4); }
  }
  /** 体が触れているブロックの働き */
  touch() {
    const w = this.w, b = this.box(-0.001);
    for (let y = Math.floor(b[1]); y <= Math.floor(b[4]); y++) for (let z = Math.floor(b[2]); z <= Math.floor(b[5]); z++) for (let x = Math.floor(b[0]); x <= Math.floor(b[3]); x++) {
      const s = w.get(x, y, z); if (!s) continue; const id = s >> 4;
      switch (SHAPE[id]) {
        case Shape.PLATE: if (!(s & 15) && !this.ghost && this.y < y + 0.25) C.pressPlate(w, x, y, z, s); break;
        case Shape.BERRY: if (this.living && (s & 15) > 0 && this.type !== 'kitsune') { this.vx *= 0.8; this.vz *= 0.8; if ((Math.abs(this.x - this.px) > 0.003 || Math.abs(this.z - this.pz) > 0.003) && this.age % 10 === 0) this.hurt?.(1, 'berry'); } break;
        case Shape.RAIL: if (this.cart && id === B.detector_rail && !(s & 8)) C.detector(w, x, y, z, s); break;
      }
      if (id === B.cobweb) { if (this.type !== 'suisho' && this.type !== 'dokugumo') { this.web = true; this.fall = 0; } }
      else if (id === B.fresh_snow) { if (b[1] < y + 0.97) { this.snowT = this.age; this.fall = 0; if (this.living && this.age % 6 === 0 && Math.abs(this.x - this.px) + Math.abs(this.z - this.pz) > 0.02) this.w.game.fx('snowfx', this.x, Math.min(this.ey, y + 1.1), this.z, 2); } }
      else if (id === B.gate) this.w.game.inGate(this, x, y, z);
      else if (id === B.star_gate) this.w.game.inStarGate(this, x, y, z);
      else if (id === B.fire || id === B.azure_fire) { if (!this.fireproof) { this.fire = Math.max(this.fire, 160); this.hurt?.(id === B.fire ? 1 : 2, 'fire'); } }
      else if (id === B.campfire && s & 4 && this.living && !this.fireproof) this.hurt?.(1, 'fire');
      else if (id === B.cactus) this.hurt?.(1, 'cactus');
      else if (id === B.cauldron && (s & 15) >> 2 === 1 && (s & 3) > 0 && !this.fireproof) { this.fire = 200; this.hurt?.(4, 'lava'); }
    }
  }
  /** 流体のようすを調べ、流れに押される */
  fluids() {
    const w = this.w, b = this.box(-0.001), was = this.wet;
    this.wet = w.inFluid(b, B.water); this.hot = w.inFluid(b, B.lava);
    const ex = Math.floor(this.x), ey = Math.floor(this.ey), ez = Math.floor(this.z), f = this.ey - ey;
    this.under = w.fluidH(ex, ey, ez, B.water) > f; this.underLava = w.fluidH(ex, ey, ez, B.lava) > f;
    if (this.wet) {
      this.fall = 0; if (this.fire > 0) { this.fire = 0; this.sound('fizz', 0.5); }
      if (!was && this.age > 2 && this.vy < -0.2) this.splash();
      if (!this.noGrav) { let cx = 0, cz = 0, n = 0; for (let y = Math.floor(b[1]); y <= Math.min(Math.floor(b[4]), Math.floor(b[1]) + 1); y++) { const [p, q] = current(w, ex, y, ez, B.water); if (p || q) { cx += p; cz += q; n++; } } if (n && !(this as any).flying) { this.vx += (cx / n) * 0.014; this.vz += (cz / n) * 0.014; } }
      if (w.get(ex, Math.floor(this.y), ez) >> 4 === B.water || true) { // 泡の柱
        let y = Math.floor(this.y), k = 0; while (k++ < 12 && w.get(ex, y, ez) >> 4 === B.water) y--;
        const un = w.get(ex, y, ez) >> 4; if (k < 13 && k > 1) { if (un === B.magma) this.vy = Math.max(-0.3, this.vy - 0.03); else if (un === B.ash_sand) this.vy = Math.min(this.under ? 0.7 : 1.4, this.vy + 0.06); }
      }
    }
    if (this.hot) { this.fall *= 0.5; if (!this.fireproof) { this.fire = Math.max(this.fire, 300); this.hurt?.(4, 'lava'); } }
  }
  splash() { this.sound('splash', clamp(Math.abs(this.vy) * 0.6, 0.1, 0.8)); this.w.game.fx('splash', this.x, Math.floor(this.y) + 1, this.z, 8 + this.width * 10, this.width); }
  base() { this.px = this.x; this.py = this.y; this.pz = this.z; this.pyaw = this.yaw; this.ppitch = this.pitch; this.age++; if (this.portalCd > 0) this.portalCd--; if (this.y < -20) this.void(); }
  void() { this.dead = true; }
  tick() { this.base(); }
  /** 右クリックされた。処理したらtrue */
  interact(p: any, s: Stack): boolean { return false; }
  mount(v: Entity): boolean { if (this.ride) this.dismount(); if (v.riders.length >= v.seats()) return false; this.ride = v; v.riders.push(this); this.vx = this.vy = this.vz = 0; return true; }
  seats() { return 1; }
  seatPos(k: number, e: Entity): [number, number, number] { return [this.x, this.y + this.h * 0.75, this.z]; }
  dismount() { const v = this.ride; if (!v) return; this.ride = null; const k = v.riders.indexOf(this); if (k >= 0) v.riders.splice(k, 1);
    for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) for (const up of [0, 1, -1]) { if (!a && !b && !up) continue; const X = Math.floor(v.x) + a + 0.5, Y = Math.floor(v.y) + up, Z = Math.floor(v.z) + b + 0.5, q = this.width / 2; if (!this.w.hits([X - q, Y + 0.01, Z - q, X + q, Y + this.h, Z + q]) && SOLID[this.w.get(Math.floor(X), Y - 1, Math.floor(Z)) >> 4]) { this.x = X; this.y = Y; this.z = Z; return; } }
    this.y = v.y + v.h + 0.05; }
  rideTick() { const v = this.ride; if (!v || v.dead) { this.dismount(); return; } const p = v.seatPos(v.riders.indexOf(this), this); this.x = p[0]; this.y = p[1]; this.z = p[2]; this.vx = this.vy = this.vz = 0; this.fall = 0; this.ground = false; }
  data(): any { return {}; }
  load(d: any): this { return this; }
  save(): any { const r = (v: number) => Math.round(v * 1000) / 1000; const o: any = { type: this.type, x: r(this.x), y: r(this.y), z: r(this.z), yaw: r(this.yaw), ...this.data() }; if (this.vx || this.vy || this.vz) o.v = [r(this.vx), r(this.vy), r(this.vz)]; if (this.nm) o.nm = this.nm; if (this.fire > 0) o.fire = this.fire; if (this.keep) o.keep = true; return o; }
  loadBase(d: any): this { this.put(d.x, d.y, d.z); if (d.yaw) this.yaw = this.pyaw = d.yaw; if (d.v) [this.vx, this.vy, this.vz] = d.v; if (d.nm) this.nm = d.nm; if (d.fire) this.fire = d.fire; if (d.keep) this.keep = true; return this.load(d); }
}
const E = 1e-7;
export function clipX(l: AABB[], b: AABB, d: number): number { if (!d) return 0; for (const q of l) { if (q[4] <= b[1] + E || q[1] >= b[4] - E || q[5] <= b[2] + E || q[2] >= b[5] - E) continue; if (d > 0 && b[3] <= q[0] + E) d = Math.max(0, Math.min(d, q[0] - b[3])); else if (d < 0 && b[0] >= q[3] - E) d = Math.min(0, Math.max(d, q[3] - b[0])); } return Math.abs(d) < E ? 0 : d; }
export function clipY(l: AABB[], b: AABB, d: number): number { if (!d) return 0; for (const q of l) { if (q[3] <= b[0] + E || q[0] >= b[3] - E || q[5] <= b[2] + E || q[2] >= b[5] - E) continue; if (d > 0 && b[4] <= q[1] + E) d = Math.max(0, Math.min(d, q[1] - b[4])); else if (d < 0 && b[1] >= q[4] - E) d = Math.min(0, Math.max(d, q[4] - b[1])); } return Math.abs(d) < E ? 0 : d; }
export function clipZ(l: AABB[], b: AABB, d: number): number { if (!d) return 0; for (const q of l) { if (q[3] <= b[0] + E || q[0] >= b[3] - E || q[4] <= b[1] + E || q[1] >= b[4] - E) continue; if (d > 0 && b[5] <= q[2] + E) d = Math.max(0, Math.min(d, q[2] - b[5])); else if (d < 0 && b[2] >= q[5] - E) d = Math.min(0, Math.max(d, q[5] - b[2])); } return Math.abs(d) < E ? 0 : d; }
// ======== 種類の登録 ========
export const MAKE: Record<string, (d: any) => Entity> = {};
export const create = (type: string, d: any = {}): Entity => { const f = MAKE[type]; if (!f) return null; const e = f(d); e.type = type; return e; };
void rint;
