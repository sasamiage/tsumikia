// 世界の本体。チャンクの出し入れ、ブロックの読み書き、時間の進行
import { B, BLOCKS, EMIT, FULLCUBE, OPAQUE, SOLID, TICKS, WATERY } from './blocks';
import { BE, Chunk, CS } from './chunk';
import { AABB, DX, DY, DZ, chunkKey, clamp, rint } from '../core/util';
import { Mode, getBoxes } from './shapes';
import { markCell, relight, stitch } from './light';
import { AnyGen, ChunkMsg, Pool, makeGen } from '../worker';
import { PAD, PV, buildMesh } from '../render/mesher';
import type { Renderer } from '../render/renderer';
import type { Entity } from '../entity/entity';
import type { Game } from '../game';
import * as R from './rules';
import { makeBE, tickBE, beRemoved } from './blockents';

export interface Hit { x: number; y: number; z: number; face: number; s: number; hx: number; hy: number; hz: number; dist: number; fluid?: boolean }
interface Sched { x: number; y: number; z: number; id: number; p: number }
export const posKey = (x: number, y: number, z: number) => chunkKey(x >> 4, z >> 4) * 65536 + ((y << 8) | ((z & 15) << 4) | (x & 15));

export class World {
  chunks = new Map<number, Chunk>();
  loading = new Map<number, Chunk>();
  order: Chunk[] = [];
  viewR = 8; simR = 6; gridVer = 0;
  gen: AnyGen;
  ents: Entity[] = [];
  tickN = 0;
  hasSky: boolean;
  private lc: Chunk = null; private lx = 1e9; private lz = 1e9;
  private arrived: [Chunk, any, any][] = [];
  private want: [number, number][] = []; private wantI = 0; private center = ''; private cx = 0; private cz = 0;
  inflightGen = 0; inflightMesh = 0;
  closed = false;
  r: Renderer;
  constructor(public game: Game, public dim: number, public seed: number, public kind: string, public pool: Pool) {
    this.gen = makeGen(dim, seed, kind);
    this.hasSky = dim === 0;
    this.r = game.r;
  }
  // ======== ブロックの読み書き ========
  getChunk = (cx: number, cz: number): Chunk => {
    if (cx === this.lx && cz === this.lz) return this.lc;
    const c = this.chunks.get(chunkKey(cx, cz)) || null;
    if (c) { this.lx = cx; this.lz = cz; this.lc = c; }
    return c;
  };
  loaded(x: number, z: number) { return !!this.getChunk(x >> 4, z >> 4); }
  get = (x: number, y: number, z: number): number => {
    if (y < 0 || y > 255) return 0;
    const c = this.getChunk(x >> 4, z >> 4);
    return c ? c.blocks[(y << 8) | ((z & 15) << 4) | (x & 15)] : 0;
  };
  id(x: number, y: number, z: number) { return this.get(x, y, z) >> 4; }
  /** 光 (空<<4 | ブロック) */
  lit(x: number, y: number, z: number): number {
    if (y > 255) return this.hasSky ? 0xf0 : 0;
    if (y < 0) return 0;
    const c = this.getChunk(x >> 4, z >> 4);
    return c ? c.light[(y << 8) | ((z & 15) << 4) | (x & 15)] : this.hasSky ? 0xf0 : 0;
  }
  /** 今の時刻も考えた明るさ 0..15 */
  bright(x: number, y: number, z: number): number { const l = this.lit(x, y, z); return Math.max(l & 15, (l >> 4) - this.game.skyDark()); }
  biome(x: number, z: number): number { const c = this.getChunk(x >> 4, z >> 4); return c ? c.biomes[((z & 15) << 4) | (x & 15)] : this.gen.biomeAt(x, z); }
  topY(x: number, z: number): number { const c = this.getChunk(x >> 4, z >> 4); return c ? c.top[((z & 15) << 4) | (x & 15)] : 0; }
  /** f: 1=隣に知らせる 2=すぐ描き直す 4=中身を消したときの処理をしない 8=光を直さない */
  set(x: number, y: number, z: number, s: number, f = 1): boolean {
    if (y < 0 || y > 255) return false;
    const c = this.getChunk(x >> 4, z >> 4);
    if (!c) return false;
    const i = (y << 8) | ((z & 15) << 4) | (x & 15), old = c.blocks[i];
    if (old === s) return false;
    c.blocks[i] = s; c.modified = true;
    const m = 1 << (y >> 4), id = s >> 4, oid = old >> 4;
    if (s) c.filled |= m;
    if (TICKS[id]) c.ticky |= m;
    relight(c, i, old, s, this.hasSky);
    markCell(c, i, true);
    if (id !== oid) {
      const be = c.be.get(i);
      if (be && !(f & 4 && BLOCKS[id].be === be.type)) { c.be.delete(i); if (!(f & 4)) beRemoved(this, be, old); if (c.hide) c.hide.delete(i); }
      const t = BLOCKS[id].be;
      if (t && !c.be.has(i)) { const b = makeBE(t, x, y, z, id); if (b) c.be.set(i, b); }
      if (!(f & 16)) R.replaced(this, x, y, z, old, s);
    }
    if (f & 1) this.notify(x, y, z);
    return true;
  }
  /** まわり6マスに「変わったよ」と知らせる */
  notify(x: number, y: number, z: number, skip = -1) { for (let d = 0; d < 6; d++) if (d !== skip) R.neighbor(this, x + DX[d], y + DY[d], z + DZ[d], x, y, z, d ^ 1); }
  be(x: number, y: number, z: number): BE { if (y < 0 || y > 255) return null; const c = this.getChunk(x >> 4, z >> 4); return c ? c.be.get((y << 8) | ((z & 15) << 4) | (x & 15)) || null : null; }
  setBE(b: BE) { const c = this.getChunk(b.x >> 4, b.z >> 4); if (c) { c.be.set((b.y << 8) | ((b.z & 15) << 4) | (b.x & 15), b); c.modified = true; } }
  dirtyBE(b: { x: number; z: number }) { const c = this.getChunk(b.x >> 4, b.z >> 4); if (c) c.modified = true; }
  /** 絵だけ描き直す */
  touch(x: number, y: number, z: number) { const c = this.getChunk(x >> 4, z >> 4); if (c && y >= 0 && y < 256) markCell(c, (y << 8) | ((z & 15) << 4) | (x & 15), true); }
  hide(x: number, y: number, z: number, on: boolean) { const c = this.getChunk(x >> 4, z >> 4); if (!c) return; const i = (y << 8) | ((z & 15) << 4) | (x & 15); if (on) { if (c.hide?.has(i)) return; (c.hide ||= new Set()).add(i); } else if (!c.hide?.delete(i)) return; markCell(c, i, true); }

  // ======== 予約した更新 ========
  sched = new Map<number, Sched[]>();
  schedSet = new Set<number>();
  schedule(x: number, y: number, z: number, delay: number, id = -1) {
    const k = posKey(x, y, z);
    if (this.schedSet.has(k)) return;
    this.schedSet.add(k);
    const t = this.tickN + Math.max(1, delay), a = this.sched.get(t), e = { x, y, z, id: id < 0 ? this.id(x, y, z) : id, p: k };
    if (a) a.push(e); else this.sched.set(t, [e]);
  }
  isScheduled(x: number, y: number, z: number) { return this.schedSet.has(posKey(x, y, z)); }

  // ======== 時間を進める(1秒20回) ========
  tick() {
    this.tickN++;
    const q = this.sched.get(this.tickN);
    if (q) {
      this.sched.delete(this.tickN);
      for (const e of q) this.schedSet.delete(e.p);
      for (const e of q) { if (!this.loaded(e.x, e.z)) continue; const s = this.get(e.x, e.y, e.z); if (s >> 4 === e.id || e.id < 0) R.scheduled(this, e.x, e.y, e.z, s); }
    }
    R.afterTick(this);
    const g = this.game, speed = g.level.rules.randomTickSpeed ?? 3, p = g.player, pcx = Math.floor(p.x) >> 4, pcz = Math.floor(p.z) >> 4;
    const R2 = (this.simR + 0.5) ** 2;
    for (const c of this.order) {
      const dx = c.cx - pcx, dz = c.cz - pcz;
      if (dx * dx + dz * dz > R2) { if (dx * dx + dz * dz > (this.simR + 6) ** 2) break; continue; }
      if (c.state !== CS.READY) continue;
      c.inhabited++;
      if (speed > 0 && c.ticky) for (let s = 0; s < 16; s++) if (c.ticky & (1 << s)) for (let k = 0; k < speed; k++) {
        const i = (s << 12) | rint(4096), v = c.blocks[i];
        if (TICKS[v >> 4]) R.randomTick(this, c.cx * 16 + (i & 15), i >> 8, c.cz * 16 + ((i >> 4) & 15), v);
      }
      if (c.be.size) for (const b of c.be.values()) tickBE(this, b);
      if (this.hasSky && rint(16) === 0) R.weatherTick(this, c);
    }
  }

  // ======== チャンクの出し入れ ========
  update(px: number, pz: number, ms: number) {
    const cx = Math.floor(px) >> 4, cz = Math.floor(pz) >> 4, key = cx + ',' + cz + ',' + this.viewR;
    if (key !== this.center) {
      this.center = key; this.cx = cx; this.cz = cz;
      const Rl = this.viewR + 1, w: [number, number, number][] = [];
      for (let z = -Rl - 1; z <= Rl + 1; z++) for (let x = -Rl - 1; x <= Rl + 1; x++) { const d = x * x + z * z; if (d <= (Rl + 0.9) ** 2) w.push([cx + x, cz + z, d]); }
      w.sort((a, b) => a[2] - b[2]);
      this.want = w as any; this.wantI = 0;
      const far = (Rl + 2.5) ** 2;
      for (const c of [...this.chunks.values()]) if ((c.cx - cx) ** 2 + (c.cz - cz) ** 2 > far) this.unload(c);
      this.sortOrder();
    }
    const t0 = performance.now();
    // 発注
    const maxG = Math.max(4, this.pool.ws.length * 4);
    while (this.wantI < this.want.length && this.inflightGen < maxG) {
      const [x, z] = this.want[this.wantI++], k = chunkKey(x, z);
      if (this.chunks.has(k) || this.loading.has(k)) continue;
      this.request(x, z);
    }
    this.pool.pump(ms);
    while (this.arrived.length && performance.now() - t0 < ms) { const a = this.arrived.shift(); this.integrate(a[0], a[1], a[2]); }
    this.meshWork(ms, t0);
  }
  private sortOrder() { const a = [...this.chunks.values()]; for (const c of a) c.visFrame = (c.cx - this.cx) ** 2 + (c.cz - this.cz) ** 2; a.sort((p, q) => p.visFrame - q.visFrame); this.order = a; }
  private request(x: number, z: number) {
    const c = new Chunk(x, z);
    this.loading.set(c.key, c); this.inflightGen++;
    const go = (rec: any) => {
      if (this.closed) return;
      const m: any = { t: 'gen', dim: this.dim, seed: this.seed, kind: this.kind, cx: x, cz: z };
      if (rec?.b) { m.data = rec.b; m.remap = this.game.remap; }
      this.pool.send(m, (r) => { this.inflightGen--; if (this.closed) return; this.arrived.push([c, r, rec]); }, [], ((x >> 2) * 7 + (z >> 2) * 13) & 1023);
    };
    const st = this.game.store;
    if (st && st.hasChunk(this.dim, x, z)) st.loadChunk(this.dim, x, z).then(go, (e: any) => { console.warn('読み込み失敗', e); go(null); }); else go(null);
  }
  private integrate(c: Chunk, r: ChunkMsg, rec: any) {
    this.loading.delete(c.key);
    if ((c.cx - this.cx) ** 2 + (c.cz - this.cz) ** 2 > (this.viewR + 4) ** 2) return;
    c.blocks = r.blocks; c.light = r.light; c.biomes = r.biomes; c.tint = r.tint; (c as any).top = r.top; c.filled = r.filled; c.ticky = r.ticky; c.state = CS.READY;
    this.chunks.set(c.key, c); this.lx = 1e9;
    for (let d = 2; d < 6; d++) { const n = this.getChunk(c.cx + DX[d], c.cz + DZ[d]); c.nb[d] = n; if (n) n.nb[d ^ 1] = c; }
    // 中身
    const X = c.cx * 16, Z = c.cz * 16;
    const bes = rec?.be || r.be || [];
    for (const b of bes) {
      const i = (b.y << 8) | ((b.z & 15) << 4) | (b.x & 15), id = c.blocks[i] >> 4;
      const kind = BLOCKS[id].be;
      if (!kind) continue;
      const base = makeBE(kind, b.x, b.y, b.z, id);
      if (base) c.be.set(i, Object.assign(base, b, { type: kind }));
    }
    c.saved = !!rec; c.modified = false; c.inhabited = rec?.inh || 0; (c as any).hadE = rec?.e?.length || 0;
    const o = this.order, d = (c.cx - this.cx) ** 2 + (c.cz - this.cz) ** 2; c.visFrame = d;
    let k = o.length; while (k > 0 && o[k - 1].visFrame > d) k--; o.splice(k, 0, c);
    this.gridVer++;
    stitch(c);
    c.dirty = c.filled;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dz) continue; const n = this.getChunk(c.cx + dx, c.cz + dz); if (n && n.meshes.some((m) => m)) n.dirty |= n.filled; }
    // 生き物と予約
    if (rec?.t) for (const [i, dl, id] of rec.t) this.schedule(X + (i & 15), i >> 8, Z + ((i >> 4) & 15), dl, id);
    const es = rec ? rec.e || [] : r.ents || [];
    if (es.length) this.game.loadEnts(this, es, !rec, c);
    if (!rec && es.length) c.modified = true;
  }
  unload(c: Chunk) {
    this.saveChunk(c, true);
    this.r.freeChunk(c);
    for (let d = 2; d < 6; d++) if (c.nb[d]) c.nb[d].nb[d ^ 1] = null;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const n = this.getChunk(c.cx + dx, c.cz + dz); if (n) n.ready8 = false; }
    this.chunks.delete(c.key); this.lx = 1e9; this.gridVer++;
    const k = this.order.indexOf(c); if (k >= 0) this.order.splice(k, 1);
  }
  /** チャンクを保存する。goneなら中の生き物も世界から外す */
  saveChunk(c: Chunk, gone: boolean) {
    const st = this.game.store, X = c.cx * 16, Z = c.cz * 16;
    const mine = this.ents.filter((e) => e.persist && !e.dead && e.x >= X && e.x < X + 16 && e.z >= Z && e.z < Z + 16);
    if (gone) this.ents = this.ents.filter((e) => e.isPlayer || !(e.x >= X && e.x < X + 16 && e.z >= Z && e.z < Z + 16));
    if (!st) return;
    if (!c.modified && !mine.length && !(c as any).hadE) return; (c as any).hadE = mine.length;
    const t: number[][] = [];
    for (const [tm, a] of this.sched) for (const e of a) if (e.x >> 4 === c.cx && e.z >> 4 === c.cz) t.push([(e.y << 8) | ((e.z & 15) << 4) | (e.x & 15), Math.max(1, tm - this.tickN), e.id]);
    const be: any[] = [];
    const blocks = c.blocks.slice(), put = (b: BE) => { const o: any = {}; for (const k in b) if (k[0] !== '_') o[k] = b[k]; be.push(o); };
    // ピストンで動いている途中のブロックは、着いたことにして残す
    for (const b of c.be.values()) { if (b.type !== 'moving') { put(b); continue; } blocks[(b.y << 8) | ((b.z & 15) << 4) | (b.x & 15)] = b.s || 0; if (b.be) put({ ...b.be, x: b.x, y: b.y, z: b.z }); }
    const rec: any = { be, e: mine.map((e) => e.save()).filter((x) => x), t, inh: c.inhabited };
    c.modified = false; c.saved = true;
    st.saveChunk(this.dim, c.cx, c.cz, rec, { t: 'pack', blocks, biomes: c.biomes.slice(), tint: c.tint.slice() }, this.pool);
  }
  saveAll() { for (const c of this.chunks.values()) if (c.state === CS.READY) this.saveChunk(c, false); }
  close() { this.saveAll(); this.closed = true; for (const c of this.chunks.values()) this.r.freeChunk(c); this.chunks.clear(); this.order = []; this.lx = 1e9; this.gridVer++; }

  // ======== 面づくり ========
  private ring8(c: Chunk): boolean {
    if (c.ready8) return true;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) if (dx || dz) if (!this.chunks.has(chunkKey(c.cx + dx, c.cz + dz))) return false;
    return (c.ready8 = true);
  }
  /** まわり1マスを足した18x18x18を取り出す */
  private slab(c: Chunk, sec: number): any {
    const blk = new Uint16Array(PV), lit = new Uint8Array(PV), y0 = sec * 16;
    const N = c.nb[2], So = c.nb[3], W = c.nb[4], E = c.nb[5];
    const zs: [Chunk, Chunk, Chunk, number][] = [];
    for (let z = -1; z <= 16; z++) zs.push(z < 0 ? [N?.nb[4] || W?.nb[2], N, N?.nb[5] || E?.nb[2], 15] : z > 15 ? [So?.nb[4] || W?.nb[3], So, So?.nb[5] || E?.nb[3], 0] : [W, c, E, z]);
    for (let y = -1; y <= 16; y++) {
      const wy = y0 + y, oy = (y + 1) * PAD * PAD;
      if (wy < 0) { continue; }
      if (wy > 255) { lit.fill(this.hasSky ? 0xf0 : 0, oy, oy + PAD * PAD); continue; }
      for (let z = 0; z < PAD; z++) {
        const [a, m, b, lz] = zs[z], o = oy + z * PAD, q = (wy << 8) | (lz << 4);
        if (m) { blk.set(m.blocks.subarray(q, q + 16), o + 1); lit.set(m.light.subarray(q, q + 16), o + 1); }
        if (a) { blk[o] = a.blocks[q + 15]; lit[o] = a.light[q + 15]; }
        if (b) { blk[o + 17] = b.blocks[q]; lit[o + 17] = b.light[q]; }
      }
    }
    if (sec === 0) blk.fill(B.bedrock << 4, 0, PAD * PAD);
    if (c.hide) for (const i of c.hide) if (i >> 12 === sec) { blk[((i >> 8) & 15) * PAD * PAD + PAD * PAD + (((i >> 4) & 15) + 1) * PAD + (i & 15) + 1] = 0; }
    return { blk, lit, tint: c.tint, cx: c.cx, cy: sec, cz: c.cz, fancy: this.r.opts.fancy };
  }
  private meshWork(ms: number, t0: number) { if (this.game.r?.noMesh) return;
    const maxM = Math.max(3, this.pool.ws.length * 5), vr = (this.viewR + 0.6) ** 2;
    let urgent = 0;
    for (const c of this.order) {
      if (!c.dirty) continue;
      if (c.visFrame > vr) break;
      if (!this.ring8(c)) continue;
      if (c.urgent) {
        for (let s = 0; s < 16; s++) if (c.urgent & c.dirty & (1 << s) && urgent < 10) { urgent++; c.dirty &= ~(1 << s); c.meshVer[s]++; this.r.upload(c, s, buildMesh(this.slab(c, s))); }
        c.urgent = 0;
      }
      for (let s = 15; s >= 0 && c.dirty; s--) {
        if (!(c.dirty & (1 << s))) continue;
        if (!(c.filled & (1 << s))) { c.dirty &= ~(1 << s); continue; }
        if (this.inflightMesh >= maxM || (!this.pool.ws.length && performance.now() - t0 > ms)) return;
        c.dirty &= ~(1 << s);
        const ver = ++c.meshVer[s];
        this.inflightMesh++;
        this.pool.send({ t: 'mesh', key: c.key, sec: s, ver, inp: this.slab(c, s) }, (r) => { this.inflightMesh--; if (this.closed || this.chunks.get(c.key) !== c || r.ver !== c.meshVer[s]) return; this.r.upload(c, s, r); });
      }
    }
  }
  /** 読み込みも面づくりも終わったか */
  idle(): boolean { if (this.wantI < this.want.length || this.inflightGen || this.inflightMesh || this.arrived.length || this.loading.size) return false; const vr = (this.viewR + 0.6) ** 2; for (const c of this.order) if (c.visFrame <= vr && c.dirty & c.filled && this.ring8(c)) return false; return true; }
  remeshAll() { for (const c of this.chunks.values()) { for (let s = 0; s < 16; s++) c.meshes[s] = null; c.dirty = c.filled; } this.r.dirtyVis = true; }
  redrawAll() { for (const c of this.chunks.values()) c.dirty = c.filled; }
  /** まわりのチャンクがそろったか(0..1) */
  progress(r: number): number { let n = 0, k = 0; const R2 = this.viewR * this.viewR; for (let z = -r; z <= r; z++) for (let x = -r; x <= r; x++) { if (x * x + z * z > R2) continue; n++; const c = this.chunks.get(chunkKey(this.cx + x, this.cz + z)); if (c) { k += 0.5; if (!c.dirty || this.game.r?.noMesh) k += 0.5; } } return k / n; }

  // ======== 当たり判定・視線 ========
  /** 箱に重なる固いブロックの箱を集める */
  collide(b: AABB, out: AABB[] = []): AABB[] {
    const x0 = Math.floor(b[0]), y0 = Math.floor(b[1]) - 1, z0 = Math.floor(b[2]), x1 = Math.floor(b[3]), y1 = Math.floor(b[4]), z1 = Math.floor(b[5]);
    for (let y = Math.max(0, y0); y <= y1 && y < 256; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
      const s = this.get(x, y, z);
      if (!s || !SOLID[s >> 4]) continue;
      if (FULLCUBE[s]) { if (y >= y0 + 1) out.push([x, y, z, x + 1, y + 1, z + 1]); continue; }
      for (const q of getBoxes((dx, dy, dz) => this.get(x + dx, y + dy, z + dz), s, Mode.COL)) out.push([x + q[0] / 16, y + q[1] / 16, z + q[2] / 16, x + q[3] / 16, y + q[4] / 16, z + q[5] / 16]);
    }
    return out;
  }
  /** 重なっているか */
  hits(b: AABB): boolean { for (const q of this.collide(b)) if (q[0] < b[3] && q[3] > b[0] && q[1] < b[4] && q[4] > b[1] && q[2] < b[5] && q[5] > b[2]) return true; return false; }
  boxesAt(x: number, y: number, z: number, mode: Mode, s = this.get(x, y, z)): AABB[] { return getBoxes((dx, dy, dz) => (dx || dy || dz ? this.get(x + dx, y + dy, z + dz) : s), s, mode).map((q) => [x + q[0] / 16, y + q[1] / 16, z + q[2] / 16, x + q[3] / 16, y + q[4] / 16, z + q[5] / 16] as AABB); }
  ray(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number, mode: Mode = Mode.SEL, fluid = 0): Hit {
    let x = Math.floor(ox), y = Math.floor(oy), z = Math.floor(oz);
    const sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1;
    const ix = dx ? Math.abs(1 / dx) : 1e9, iy = dy ? Math.abs(1 / dy) : 1e9, iz = dz ? Math.abs(1 / dz) : 1e9;
    let tx = (dx > 0 ? x + 1 - ox : ox - x) * ix, ty = (dy > 0 ? y + 1 - oy : oy - y) * iy, tz = (dz > 0 ? z + 1 - oz : oz - z) * iz;
    let t = 0;
    for (let n = 0; n < 400 && t <= max; n++) {
      const s = this.get(x, y, z);
      if (s) {
        const id = s >> 4;
        if (id === B.water || id === B.lava) {
          if (fluid && ((s & 15) === 0 || fluid === 2)) { const h = rayBox(ox, oy, oz, dx, dy, dz, [x, y, z, x + 1, y + 0.9, z + 1]); if (h && h[0] <= max) return { x, y, z, face: h[1], s, hx: ox + dx * h[0], hy: oy + dy * h[0], hz: oz + dz * h[0], dist: h[0], fluid: true }; }
        } else {
          let best: Hit = null;
          for (const b of FULLCUBE[s] ? [[x, y, z, x + 1, y + 1, z + 1] as AABB] : this.boxesAt(x, y, z, mode, s)) { const h = rayBox(ox, oy, oz, dx, dy, dz, b); if (h && h[0] <= max && (!best || h[0] < best.dist)) best = { x, y, z, face: h[1], s, hx: ox + dx * h[0], hy: oy + dy * h[0], hz: oz + dz * h[0], dist: h[0] }; }
          if (best) return best;
          if (fluid && WATERY[id]) { const h = rayBox(ox, oy, oz, dx, dy, dz, [x, y, z, x + 1, y + 0.9, z + 1]); if (h && h[0] <= max) return { x, y, z, face: h[1], s, hx: ox + dx * h[0], hy: oy + dy * h[0], hz: oz + dz * h[0], dist: h[0], fluid: true }; }
        }
      }
      if (tx < ty) { if (tx < tz) { t = tx; tx += ix; x += sx; } else { t = tz; tz += iz; z += sz; } } else if (ty < tz) { t = ty; ty += iy; y += sy; } else { t = tz; tz += iz; z += sz; }
    }
    return null;
  }
  /** さえぎるものがないか */
  clear(ax: number, ay: number, az: number, bx: number, by: number, bz: number): boolean { const dx = bx - ax, dy = by - ay, dz = bz - az, l = Math.hypot(dx, dy, dz); if (l < 0.01) return true; return !this.ray(ax, ay, az, dx / l, dy / l, dz / l, l, Mode.COL); }
  inFluid(b: AABB, id: number): number {
    let m = 0;
    for (let y = Math.floor(b[1]); y <= Math.floor(b[4]); y++) for (let z = Math.floor(b[2]); z <= Math.floor(b[5]); z++) for (let x = Math.floor(b[0]); x <= Math.floor(b[3]); x++) { const h = this.fluidH(x, y, z, id); if (h && y + h > b[1]) m = Math.max(m, y + h - b[1]); }
    return m;
  }
  /** そのマスの水や溶岩の高さ(0なら無し) */
  fluidH(x: number, y: number, z: number, id: number): number { const s = this.get(x, y, z), i = s >> 4; if (i !== id && !(id === B.water && WATERY[i])) return 0; const u = this.get(x, y + 1, z) >> 4; if (u === id || (id === B.water && WATERY[u])) return 1; const l = i === id ? s & 15 : 0; return l >= 8 ? 1 : (8 - l) / 9; }
  // ======== 生き物をさがす ========
  add(e: Entity) { e.w = this; this.ents.push(e); return e; }
  near(x: number, y: number, z: number, r: number, f?: (e: Entity) => boolean): Entity[] { const o: Entity[] = [], r2 = r * r; for (const e of this.ents) { if (e.dead) continue; const d = (e.x - x) ** 2 + (e.y + e.h * 0.5 - y) ** 2 + (e.z - z) ** 2; if (d <= r2 && (!f || f(e))) o.push(e); } return o; }
  inBox(b: AABB, f?: (e: Entity) => boolean): Entity[] { const o: Entity[] = []; for (const e of this.ents) { if (e.dead) continue; const w = e.width / 2; if (e.x + w > b[0] && e.x - w < b[3] && e.y + e.h > b[1] && e.y < b[4] && e.z + w > b[2] && e.z - w < b[5] && (!f || f(e))) o.push(e); } return o; }
  surface(x: number, z: number): number { let y = 255; const top = this.topY(x, z); if (top) y = Math.min(255, top); while (y > 0 && !(SOLID[this.get(x, y - 1, z) >> 4] && FULLCUBE[this.get(x, y - 1, z)])) y--; return y; }
}
export function rayBox(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, b: ArrayLike<number>): [number, number] {
  let t0 = -1e9, t1 = 1e9, f = 1;
  const ax = (a: number, d: number, lo: number, hi: number, fl: number, fh: number) => { if (Math.abs(d) < 1e-9) return a >= lo && a <= hi; let p = (lo - a) / d, q = (hi - a) / d, fp = fl; if (p > q) { const m = p; p = q; q = m; fp = fh; } if (p > t0) { t0 = p; f = fp; } if (q < t1) t1 = q; return t0 <= t1; };
  if (!ax(ox, dx, b[0], b[3], 4, 5) || !ax(oy, dy, b[1], b[4], 0, 1) || !ax(oz, dz, b[2], b[5], 2, 3)) return null;
  if (t1 < 0) return null;
  return [t0 < 0 ? 0 : t0, f];
}
void EMIT; void OPAQUE; void clamp;
