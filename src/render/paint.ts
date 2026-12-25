// 16x16の絵をプログラムで描くための道具
import { RNG, clamp, hashStr, hash2 } from '../core/util';

export type RGB = [number, number, number];
export const hex = (h: string): RGB => {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
export const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const DARK: RGB = [24, 18, 48], LIGHT: RGB = [255, 246, 214];
/** 暗い側は青紫へ、明るい側は黄みへ寄せた階調 */
export function ramp(base: string | RGB, n = 6, spread = 0.42): RGB[] {
  const b = typeof base === 'string' ? hex(base) : base;
  const r: RGB[] = [];
  for (let i = 0; i < n; i++) {
    const t = (i / (n - 1)) * 2 - 1;
    r.push(t < 0 ? mix(b, DARK, -t * spread) : mix(b, LIGHT, t * spread * 0.62));
  }
  return r;
}
export class Pic {
  d: Uint8ClampedArray;
  r: RNG;
  seed: number;
  constructor(public name: string, public w = 16, public h = 16) {
    this.d = new Uint8ClampedArray(w * h * 4);
    this.seed = hashStr(name);
    this.r = new RNG(this.seed);
  }
  px(x: number, y: number, c: RGB, a = 255) {
    x |= 0; y |= 0;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 4;
    this.d[i] = c[0]; this.d[i + 1] = c[1]; this.d[i + 2] = c[2]; this.d[i + 3] = a;
  }
  /** はみ出したら反対側に回り込む */
  wpx(x: number, y: number, c: RGB, a = 255) {
    this.px(((x % this.w) + this.w) % this.w, ((y % this.h) + this.h) % this.h, c, a);
  }
  get(x: number, y: number): RGB {
    const i = ((((y % this.h) + this.h) % this.h) * this.w + (((x % this.w) + this.w) % this.w)) * 4;
    return [this.d[i], this.d[i + 1], this.d[i + 2]];
  }
  alpha(x: number, y: number): number {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return 0;
    return this.d[(y * this.w + x) * 4 + 3];
  }
  fill(c: RGB, a = 255) {
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) this.px(x, y, c, a);
    return this;
  }
  rect(x: number, y: number, w: number, h: number, c: RGB, a = 255) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.px(x + i, y + j, c, a);
    return this;
  }
  line(x0: number, y0: number, x1: number, y1: number, c: RGB, a = 255) {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= n; i++) this.px(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), c, a);
    return this;
  }
  disc(cx: number, cy: number, r: number, c: RGB, a = 255) {
    for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r + 0.2) this.px(x, y, c, a);
    return this;
  }
  /** 値→階調。f(x,y)は0..1 */
  tone(rp: RGB[], f: (x: number, y: number) => number, dither = 0.12) {
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      const v = clamp(f(x, y) + (hash2(this.seed, x, y) / 4294967295 - 0.5) * dither, 0, 0.9999);
      this.px(x, y, rp[(v * rp.length) | 0]);
    }
    return this;
  }
  shade(x: number, y: number, k: number) {
    const c = this.get(x, y), a = this.d[(y * this.w + x) * 4 + 3];
    this.px(x, y, k < 1 ? mix(c, DARK, 1 - k) : mix(c, LIGHT, k - 1), a);
  }
  copy(o: Pic) { this.d.set(o.d); return this; }
  over(o: Pic, dx = 0, dy = 0) {
    for (let y = 0; y < o.h; y++) for (let x = 0; x < o.w; x++) if (o.alpha(x, y) > 0) this.px(x + dx, y + dy, o.get(x, y), o.alpha(x, y));
    return this;
  }
  /** 文字の絵。palは文字→色。'.'は透明 */
  art(rows: string[], pal: Record<string, RGB | string>, ox = 0, oy = 0) {
    rows.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        const ch = row[x];
        if (ch === '.' || ch === ' ') continue;
        const c = pal[ch];
        if (c) this.px(ox + x, oy + y, typeof c === 'string' ? hex(c) : c);
      }
    });
    return this;
  }
  /** 絵のまわりに暗い縁を付ける */
  outline(c?: RGB, k = 0.55) {
    const src = this.d.slice();
    const al = (x: number, y: number) => (x < 0 || y < 0 || x >= this.w || y >= this.h ? 0 : src[(y * this.w + x) * 4 + 3]);
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      if (al(x, y)) continue;
      let best = -1;
      for (const [dx, dy] of [[0, -1], [-1, 0], [1, 0], [0, 1]]) if (al(x + dx, y + dy)) { best = ((y + dy) * this.w + x + dx) * 4; break; }
      if (best >= 0) this.px(x, y, c || mix([src[best], src[best + 1], src[best + 2]], DARK, k));
    }
    return this;
  }
  frame(light: number, dark: number) {
    for (let i = 0; i < this.w; i++) { this.shade(i, 0, light); this.shade(i, this.h - 1, dark); }
    for (let i = 1; i < this.h - 1; i++) { this.shade(0, i, light); this.shade(this.w - 1, i, dark); }
    return this;
  }
}

/** 継ぎ目のない値ノイズ(0..1)。pは格子の数 */
export function vn(seed: number, x: number, y: number, p: number, size = 16): number {
  const fx = (x / size) * p, fy = (y / size) * p;
  const x0 = Math.floor(fx), y0 = Math.floor(fy);
  const tx = fx - x0, ty = fy - y0;
  const s = (t: number) => t * t * (3 - 2 * t);
  const g = (i: number, j: number) => hash2(seed, ((i % p) + p) % p, ((j % p) + p) % p) / 4294967295;
  const a = g(x0, y0) + (g(x0 + 1, y0) - g(x0, y0)) * s(tx);
  const b = g(x0, y0 + 1) + (g(x0 + 1, y0 + 1) - g(x0, y0 + 1)) * s(tx);
  return a + (b - a) * s(ty);
}
export const fb = (seed: number, x: number, y: number, p = 4) => vn(seed, x, y, p) * 0.55 + vn(seed + 1, x, y, p * 2) * 0.3 + vn(seed + 2, x, y, p * 4) * 0.15;

/** 継ぎ目のない小石もよう。戻り値: [一番近い点の番号, 境目までの近さ, 中心からのずれx, y] */
export function cells(seed: number, n: number, size = 16): (x: number, y: number) => [number, number, number, number] {
  const r = new RNG(seed);
  const pts: number[][] = [];
  // なるべく離して置く
  for (let i = 0; i < n; i++) {
    let best = [0, 0], bd = -1;
    for (let t = 0; t < 12; t++) {
      const c = [r.next() * size, r.next() * size];
      let m = 1e9;
      for (const q of pts) {
        let dx = Math.abs(q[0] - c[0]), dy = Math.abs(q[1] - c[1]);
        dx = Math.min(dx, size - dx); dy = Math.min(dy, size - dy);
        m = Math.min(m, dx * dx + dy * dy);
      }
      if (m > bd) { bd = m; best = c; }
    }
    pts.push(best);
  }
  return (x, y) => {
    let d1 = 1e9, d2 = 1e9, k = 0, ox = 0, oy = 0;
    for (let i = 0; i < n; i++) {
      let dx = x + 0.5 - pts[i][0], dy = y + 0.5 - pts[i][1];
      if (dx > size / 2) dx -= size; if (dx < -size / 2) dx += size;
      if (dy > size / 2) dy -= size; if (dy < -size / 2) dy += size;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d < d1) { d2 = d1; d1 = d; k = i; ox = dx; oy = dy; } else if (d < d2) d2 = d;
    }
    return [k, d2 - d1, ox, oy];
  };
}
