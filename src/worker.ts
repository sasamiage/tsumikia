// 重い計算の置き場(地形の生成・面づくり・圧縮)。ワーカーでもメインでも同じ関数を使う
import { deflateSync, inflateSync } from 'fflate';
import { OverGen, GenOut } from './world/gen';
import { EmberGen, StarGen } from './world/gen2';
import { FlatGen } from './world/genflat';
import { initLight } from './world/light';
import { buildMesh, MeshIn } from './render/mesher';
import { TICKS } from './world/blocks';
import { render } from './audio/sfx';
import { instBuf } from './audio/synth';
import { LOOPS } from './audio/loops';

export type AnyGen = OverGen | EmberGen | StarGen | FlatGen;
export function makeGen(dim: number, seed: number, kind: string): AnyGen {
  if (dim === 1) return new EmberGen(seed);
  if (dim === 2) return new StarGen(seed);
  return kind === 'flat' || kind === 'void' ? new FlatGen(seed, kind) : new OverGen(seed);
}
const gens = new Map<string, AnyGen>();
const genOf = (dim: number, seed: number, kind: string) => { const k = dim + ':' + seed + ':' + kind; let g = gens.get(k); if (!g) { if (gens.size > 3) gens.clear(); gens.set(k, (g = makeGen(dim, seed, kind))); } return g; };

export interface ChunkMsg { t: 'chunk'; id: number; cx: number; cz: number; blocks: Uint16Array; light: Uint8Array; biomes: Uint8Array; tint: Uint32Array; top: Uint8Array; be: any[]; ents: any[]; filled: number; ticky: number }
const masks = (b: Uint16Array) => {
  let filled = 0, ticky = 0;
  for (let s = 0; s < 16; s++) { const e = (s + 1) << 12; let f = 0, t = 0; for (let i = s << 12; i < e; i++) { const v = b[i]; if (v) { f = 1; if (TICKS[v >> 4]) { t = 1; break; } } } if (f) filled |= 1 << s; if (t) ticky |= 1 << s; }
  return [filled, ticky];
};
export function handle(m: any): [any, Transferable[]] {
  switch (m.t) {
    case 'gen': {
      const g = genOf(m.dim, m.seed, m.kind);
      let o: GenOut;
      if (m.data) {
        // 保存してあったチャンク
        const raw = inflateSync(m.data), blocks = new Uint16Array(raw.buffer, raw.byteOffset, 65536).slice();
        if (m.remap) { const r: Uint16Array = m.remap; for (let i = 0; i < 65536; i++) { const v = blocks[i]; blocks[i] = (r[v >> 4] << 4) | (v & 15); } }
        const biomes = raw.slice(131072, 131072 + 256);
        const tint = new Uint32Array(raw.slice(131072 + 256, 131072 + 256 + 3072).buffer);
        o = { blocks, biomes, tint, be: null, ents: null };
      } else o = g.generate(m.cx, m.cz);
      const light = new Uint8Array(65536), top = new Uint8Array(256);
      initLight(o.blocks, light, top, m.dim === 0);
      const [filled, ticky] = masks(o.blocks);
      return [{ t: 'chunk', id: m.id, cx: m.cx, cz: m.cz, blocks: o.blocks, light, biomes: o.biomes, tint: o.tint, top, be: o.be, ents: o.ents, filled, ticky }, [o.blocks.buffer, light.buffer, o.biomes.buffer, o.tint.buffer, top.buffer] as any];
    }
    case 'mesh': {
      const r = buildMesh(m.inp as MeshIn);
      return [{ t: 'mesh', id: m.id, key: m.key, sec: m.sec, ver: m.ver, data: r.data, solid: r.solid, cut: r.cut, trans: r.trans, vis: r.vis }, [r.data.buffer] as any];
    }
    case 'snd': { const d = m.k === 'i' ? instBuf(m.n, m.v) : m.k === 'l' ? LOOPS[m.n]() : render(m.n, m.v); return [{ t: 'snd', id: m.id, d }, d ? [d.buffer as any] : []]; }
    case 'pack': {
      const raw = new Uint8Array(131072 + 256 + 3072);
      raw.set(new Uint8Array(m.blocks.buffer, m.blocks.byteOffset, 131072), 0); raw.set(m.biomes, 131072); raw.set(new Uint8Array(m.tint.buffer, m.tint.byteOffset, 3072), 131072 + 256);
      const data = deflateSync(raw, { level: 3 });
      return [{ t: 'pack', id: m.id, key: m.key, data }, [data.buffer] as any];
    }
  }
  return [null, []];
}
export function workerMain() {
  (self as any).onmessage = (e: MessageEvent) => { const [r, tr] = handle(e.data); (self as any).postMessage(r, tr); };
}

// ---- 仕事の割り振り ----
export class Pool {
  ws: Worker[] = [];
  load: number[] = [];
  cbs = new Map<number, (r: any) => void>();
  own = new Map<number, number>();
  local: any[] = [];
  id = 1;
  constructor(n: number, src: string) {
    try {
      const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
      for (let i = 0; i < n; i++) {
        const w = new Worker(url), k = i;
        w.onmessage = (e) => this.done(e.data);
        w.onerror = (e) => { console.warn('ワーカーが使えません', e.message); this.fail(k); };
        this.ws.push(w); this.load.push(0);
      }
    } catch (e) { console.warn('ワーカーなしで動きます', e); this.ws = []; }
  }
  jobs = new Map<number, any>();
  private fail(_k: number) { // 動かないときは全部メインで引き受ける
    for (const w of this.ws) w.terminate();
    this.ws = []; this.load = [];
    for (const m of this.jobs.values()) this.local.push(m);
  }
  private done(r: any) { const w = this.own.get(r.id); if (w !== undefined && this.load[w] !== undefined) this.load[w]--; this.own.delete(r.id); this.jobs.delete(r.id); const f = this.cbs.get(r.id); this.cbs.delete(r.id); if (f) f(r); }
  get pending() { return this.jobs.size; }
  send(m: any, cb: (r: any) => void, transfer: Transferable[] = [], prefer = -1) {
    m.id = this.id++;
    this.cbs.set(m.id, cb);
    this.jobs.set(m.id, m);
    if (!this.ws.length) { this.local.push(m); return; }
    let k = prefer >= 0 ? prefer % this.ws.length : 0;
    if (prefer < 0) for (let i = 1; i < this.ws.length; i++) if (this.load[i] < this.load[k]) k = i;
    this.own.set(m.id, k); this.load[k]++;
    if (m.t === 'mesh') this.ws[k].postMessage(m); else this.ws[k].postMessage(m, transfer);
  }
  /** ワーカーが無いとき、少しずつ進める */
  pump(ms: number) { if (!this.local.length) return; const t = performance.now(); while (this.local.length && performance.now() - t < ms) { const m = this.local.shift(); if (!m) continue; const [r] = handle(m); this.done(r); } }
  /** すぐ結果がほしいとき */
  now(m: any) { return handle(m)[0]; }
}
