import { RNG } from './util';

// シンプレックスノイズ(2D/3D)。範囲はおよそ -1..1
const F2 = 0.5 * (Math.sqrt(3) - 1);
const G2 = (3 - Math.sqrt(3)) / 6;
const F3 = 1 / 3;
const G3 = 1 / 6;
const GX = new Float64Array([1, -1, 1, -1, 1, -1, 1, -1, 0, 0, 0, 0]);
const GY = new Float64Array([1, 1, -1, -1, 0, 0, 0, 0, 1, -1, 1, -1]);
const GZ = new Float64Array([0, 0, 0, 0, 1, 1, -1, -1, 1, 1, -1, -1]);

export class Noise {
  private p = new Uint8Array(512);
  private g = new Uint8Array(512);
  ox: number;
  oz: number;
  constructor(seed: number) {
    const r = new RNG(seed);
    const a = new Uint8Array(256);
    for (let i = 0; i < 256; i++) a[i] = i;
    for (let i = 255; i > 0; i--) {
      const j = r.int(i + 1);
      const t = a[i];
      a[i] = a[j];
      a[j] = t;
    }
    for (let i = 0; i < 512; i++) {
      this.p[i] = a[i & 255];
      this.g[i] = this.p[i] % 12;
    }
    this.ox = r.float(-5000, 5000);
    this.oz = r.float(-5000, 5000);
  }
  n2(x: number, y: number): number {
    x += this.ox;
    y += this.oz;
    const p = this.p,
      g = this.g;
    const s = (x + y) * F2;
    const i = Math.floor(x + s),
      j = Math.floor(y + s);
    const t = (i + j) * G2;
    const x0 = x - (i - t),
      y0 = y - (j - t);
    const i1 = x0 > y0 ? 1 : 0,
      j1 = 1 - i1;
    const x1 = x0 - i1 + G2,
      y1 = y0 - j1 + G2,
      x2 = x0 - 1 + 2 * G2,
      y2 = y0 - 1 + 2 * G2;
    const ii = i & 255,
      jj = j & 255;
    let n = 0;
    let t0 = 0.5 - x0 * x0 - y0 * y0;
    if (t0 > 0) {
      const q = g[ii + p[jj]];
      t0 *= t0;
      n += t0 * t0 * (GX[q] * x0 + GY[q] * y0);
    }
    t0 = 0.5 - x1 * x1 - y1 * y1;
    if (t0 > 0) {
      const q = g[ii + i1 + p[jj + j1]];
      t0 *= t0;
      n += t0 * t0 * (GX[q] * x1 + GY[q] * y1);
    }
    t0 = 0.5 - x2 * x2 - y2 * y2;
    if (t0 > 0) {
      const q = g[ii + 1 + p[jj + 1]];
      t0 *= t0;
      n += t0 * t0 * (GX[q] * x2 + GY[q] * y2);
    }
    return 70 * n;
  }
  n3(x: number, y: number, z: number): number {
    x += this.ox;
    z += this.oz;
    const p = this.p,
      g = this.g;
    const s = (x + y + z) * F3;
    const i = Math.floor(x + s),
      j = Math.floor(y + s),
      k = Math.floor(z + s);
    const t = (i + j + k) * G3;
    const x0 = x - (i - t),
      y0 = y - (j - t),
      z0 = z - (k - t);
    let i1 = 0,
      j1 = 0,
      k1 = 0,
      i2 = 0,
      j2 = 0,
      k2 = 0;
    if (x0 >= y0) {
      if (y0 >= z0) {
        i1 = 1; i2 = 1; j2 = 1;
      } else if (x0 >= z0) {
        i1 = 1; i2 = 1; k2 = 1;
      } else {
        k1 = 1; i2 = 1; k2 = 1;
      }
    } else {
      if (y0 < z0) {
        k1 = 1; j2 = 1; k2 = 1;
      } else if (x0 < z0) {
        j1 = 1; j2 = 1; k2 = 1;
      } else {
        j1 = 1; i2 = 1; j2 = 1;
      }
    }
    const x1 = x0 - i1 + G3, y1 = y0 - j1 + G3, z1 = z0 - k1 + G3;
    const x2 = x0 - i2 + 2 * G3, y2 = y0 - j2 + 2 * G3, z2 = z0 - k2 + 2 * G3;
    const x3 = x0 - 1 + 0.5, y3 = y0 - 1 + 0.5, z3 = z0 - 1 + 0.5;
    const ii = i & 255, jj = j & 255, kk = k & 255;
    let n = 0;
    let t0 = 0.6 - x0 * x0 - y0 * y0 - z0 * z0;
    if (t0 > 0) {
      const q = g[ii + p[jj + p[kk]]];
      t0 *= t0;
      n += t0 * t0 * (GX[q] * x0 + GY[q] * y0 + GZ[q] * z0);
    }
    t0 = 0.6 - x1 * x1 - y1 * y1 - z1 * z1;
    if (t0 > 0) {
      const q = g[ii + i1 + p[jj + j1 + p[kk + k1]]];
      t0 *= t0;
      n += t0 * t0 * (GX[q] * x1 + GY[q] * y1 + GZ[q] * z1);
    }
    t0 = 0.6 - x2 * x2 - y2 * y2 - z2 * z2;
    if (t0 > 0) {
      const q = g[ii + i2 + p[jj + j2 + p[kk + k2]]];
      t0 *= t0;
      n += t0 * t0 * (GX[q] * x2 + GY[q] * y2 + GZ[q] * z2);
    }
    t0 = 0.6 - x3 * x3 - y3 * y3 - z3 * z3;
    if (t0 > 0) {
      const q = g[ii + 1 + p[jj + 1 + p[kk + 1]]];
      t0 *= t0;
      n += t0 * t0 * (GX[q] * x3 + GY[q] * y3 + GZ[q] * z3);
    }
    return 32 * n;
  }
  fbm2(x: number, y: number, oct: number, gain = 0.5, lac = 2): number {
    let a = 1, s = 0, m = 0;
    for (let i = 0; i < oct; i++) {
      s += a * this.n2(x, y);
      m += a;
      a *= gain;
      x *= lac;
      y *= lac;
    }
    return s / m;
  }
  fbm3(x: number, y: number, z: number, oct: number): number {
    let a = 1, s = 0, m = 0;
    for (let i = 0; i < oct; i++) {
      s += a * this.n3(x, y, z);
      m += a;
      a *= 0.5;
      x *= 2;
      y *= 2;
      z *= 2;
    }
    return s / m;
  }
}
