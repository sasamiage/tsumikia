// 音の合成。音のファイルは使わず、波形をすべて計算で作る
export const SR = 32000;
const PI = Math.PI, TAU = PI * 2;
export interface ToneO { vib?: number; vd?: number; fm?: number; fr?: number; fd?: number; am?: number; ad?: number; cur?: number; sus?: number }
export interface VoiceO { a?: number; p?: number; rough?: number; breath?: number; trem?: number; td?: number; vib?: number; vd?: number; w?: number; sus?: number }

export class Syn {
  b: Float32Array; private s: number;
  constructor(dur: number, seed: number) { this.b = new Float32Array(Math.max(64, Math.ceil(dur * SR))); this.s = (Math.imul(seed | 0, 2654435761) ^ 0x5bd1e995) | 0 || 1; for (let i = 0; i < 4; i++) this.r(); }
  /** 0〜1の乱数(種で決まる) */
  r(): number { let x = this.s; x ^= x << 13; x ^= x >>> 17; x ^= x << 5; this.s = x; return (x >>> 0) / 4294967296; }
  R(a: number, b: number) { return a + (b - a) * this.r(); }
  /** 雑音の層。ty 0=低い所だけ 1=まんなか 2=高い所だけ、f0→f1 に動く、a=立ち上がり、p=消え方 */
  n(t: number, d: number, v: number, ty: number, f0: number, f1 = f0, q = 0.8, a = 0.002, p = 3, sus = 0) {
    const b = this.b, i0 = (t * SR) | 0, n = Math.min(b.length - i0, (d * SR) | 0), k = 1 / q, A = Math.max(1, a * SR), S = sus * n, rt = Math.pow(f1 / f0, 16 / Math.max(1, n)); let s1 = 0, s2 = 0, g = 0, a1 = 0, a2 = 0, a3 = 0, f = f0;
    for (let i = 0; i < n; i++) {
      if ((i & 15) === 0) { g = Math.tan((PI * Math.min(f, SR * 0.46)) / SR); a1 = 1 / (1 + g * (g + k)); a2 = g * a1; a3 = g * a2; f *= rt; }
      const x = this.r() * 2 - 1, v3 = x - s2, v1 = a1 * s1 + a2 * v3, v2 = s2 + a2 * s1 + a3 * v3; s1 = 2 * v1 - s1; s2 = 2 * v2 - s2; const y = ty === 0 ? v2 : ty === 1 ? v1 * k : x - k * v1 - v2;
      const e = i < A ? i / A : i < S ? 1 : Math.pow(Math.max(0, 1 - (i - Math.max(A, S)) / (n - Math.max(A, S))), p); b[i0 + i] += y * e * v;
    }
    return this;
  }
  /** 音程のある層。w 0=丸い 1=三角 2=のこぎり 3=四角 4=細い四角 */
  t(t: number, d: number, v: number, w: number, f0: number, f1 = f0, a = 0.003, p = 3, o: ToneO = {}) {
    const b = this.b, i0 = (t * SR) | 0, n = Math.min(b.length - i0, (d * SR) | 0), A = Math.max(1, a * SR), S = (o.sus || 0) * n, cur = o.cur || 1; let ph = 0, mp = 0;
    for (let i = 0; i < n; i++) {
      const u = i / n, s = i / SR; let f = f0 * Math.pow(f1 / f0, cur === 1 ? u : Math.pow(u, cur)); if (o.vib) f *= 1 + (o.vd || 0.02) * Math.sin(TAU * o.vib * s); let y: number;
      if (o.fm) { mp += (f * (o.fr || 2)) / SR; ph += f / SR; y = Math.sin(TAU * ph + o.fm * (o.fd ? Math.exp(-s / o.fd) : 1) * Math.sin(TAU * mp)); }
      else { const dt = f / SR; ph += dt; if (ph >= 1) ph -= 1; if (w === 0) y = Math.sin(TAU * ph); else if (w === 1) y = 4 * Math.abs(ph - 0.5) - 1; else if (w === 2) y = 2 * ph - 1 - blep(ph, dt); else { const pw = w === 3 ? 0.5 : 0.22; let q = ph + 1 - pw; if (q >= 1) q -= 1; y = (ph < pw ? 1 : -1) + blep(ph, dt) - blep(q, dt); } }
      if (o.am) y *= 1 - (o.ad || 0.5) * (0.5 + 0.5 * Math.sin(TAU * o.am * s)); const e = i < A ? i / A : i < S ? 1 : Math.pow(Math.max(0, 1 - (i - Math.max(A, S)) / (n - Math.max(A, S))), p); b[i0 + i] += y * e * v;
    }
    return this;
  }
  /** たたいた響き: [比, 大きさ, 余韻の秒] の重なり */
  m(t: number, v: number, f: number, l: number[][], a = 0.0008) {
    const b = this.b, i0 = (t * SR) | 0, A = Math.max(1, a * SR); for (const [k, g, d] of l) { const w = (TAU * f * k) / SR; if (w > PI * 0.92) continue; const c = 2 * Math.cos(w), n = Math.min(b.length - i0, (d * 6.5 * SR) | 0), dc = Math.exp(-1 / (d * SR)); let y1 = -Math.sin(w), y2 = -Math.sin(2 * w), e = v * g; const ph = 0; void ph; for (let i = 0; i < n; i++) { const y = c * y1 - y2; y2 = y1; y1 = y; b[i0 + i] += y * e * (i < A ? i / A : 1); e *= dc; } }
    return this;
  }
  /** 細かい粒の集まり(砂利・葉・火のはぜる音) */
  g(t: number, dur: number, n: number, d: number, v: number, f0: number, f1: number, sh = 1.4) {
    const b = this.b; for (let k = 0; k < n; k++) { const i0 = ((t + dur * Math.pow(this.r(), sh)) * SR) | 0, f = f0 * Math.pow(f1 / f0, this.r()), dd = d * this.R(0.5, 1.5), w = (TAU * f) / SR, dc = Math.exp(-1 / (dd * SR)), N = Math.min(b.length - i0, (dd * 6 * SR) | 0); let e = v * this.R(0.35, 1), ph = this.r() * TAU, z = 0; for (let i = 0; i < N; i++) { z = z * 0.4 + (this.r() * 2 - 1) * 0.6; b[i0 + i] += Math.sin((ph += w)) * (0.55 + z) * e; e *= dc; } }
    return this;
  }
  /** 弦をはじく(カープラス・ストロング)。br=明るさ、dp=のび、pos=はじく位置 */
  k(t: number, d: number, v: number, f: number, br = 0.5, dp = 0.996, pos = 0.17, buzz = 0) {
    const L = SR / f - 0.5, N = Math.ceil(L) + 2, q = new Float32Array(N), b = this.b, i0 = (t * SR) | 0, n = Math.min(b.length - i0, (d * SR) | 0), I = Math.floor(L), fr = L - I; let lp = 0; for (let i = 0; i < N; i++) { lp += (this.r() * 2 - 1 - lp) * (0.25 + br * 0.75); q[i] = lp; } const P = Math.max(1, (I * pos) | 0); for (let i = N - 1; i >= P; i--) q[i] -= q[i - P] * 0.9;
    let w = 0, y1 = 0; const s = 0.5 - br * 0.32; for (let i = 0; i < n; i++) { let r0 = w - I; if (r0 < 0) r0 += N; let r1 = r0 - 1; if (r1 < 0) r1 += N; let y = q[r0] * (1 - fr) + q[r1] * fr; if (buzz) y = Math.tanh(y * (1 + buzz)) / (1 + buzz * 0.6); const o = (y * (1 - s) + y1 * s) * dp; y1 = y; q[w] = o; if (++w >= N) w = 0; const e = i > n - 900 ? (n - i) / 900 : 1; b[i0 + i] += y * v * e; }
    return this;
  }
  /** 声: 声帯の波をのどの共鳴に通す。f=高さの道すじ、fo=[[はじめ,おわり,鋭さ,大きさ]…] */
  v(t: number, d: number, v: number, f: number[], fo: number[][], o: VoiceO = {}) {
    const b = this.b, i0 = (t * SR) | 0, n = Math.min(b.length - i0, (d * SR) | 0), A = Math.max(1, (o.a ?? 0.02) * SR), S = (o.sus ?? 0.5) * n, pw = o.p ?? 1.6, F = fo.map((q) => ({ q, s1: 0, s2: 0, a1: 0, a2: 0, a3: 0 })), K = f.length - 1, rg = o.rough || 0, br = o.breath || 0, wv = o.w ?? 2; let ph = 0, ja = 1, jf = 1;
    for (let i = 0; i < n; i++) {
      const u = i / n, s = i / SR, x = u * K, j = Math.min(K - 1, x | 0), c = K > 0 ? x - j : 0, cc = c * c * (3 - 2 * c); let fq = K > 0 ? f[j] + (f[j + 1] - f[j]) * cc : f[0]; if (o.vib) fq *= 1 + (o.vd ?? 0.03) * Math.sin(TAU * o.vib * s); const dt = (fq * jf) / SR; ph += dt; if (ph >= 1) { ph -= 1; if (rg) { ja = 1 - rg * this.r(); jf = 1 + rg * 0.35 * (this.r() - 0.5); } }
      let y = wv === 0 ? Math.sin(TAU * ph) : wv === 1 ? 4 * Math.abs(ph - 0.5) - 1 : 2 * ph - 1 - blep(ph, dt); y = y * ja * (1 - br) + (this.r() * 2 - 1) * br * 1.3; if (o.trem) y *= 1 - (o.td ?? 0.5) * (0.5 + 0.5 * Math.sin(TAU * o.trem * s)); let out = 0;
      for (const z of F) { if ((i & 31) === 0) { const g = Math.tan((PI * (z.q[0] + (z.q[1] - z.q[0]) * u)) / SR), k = 1 / z.q[2]; z.a1 = 1 / (1 + g * (g + k)); z.a2 = g * z.a1; z.a3 = g * z.a2; } const v3 = y - z.s2, v1 = z.a1 * z.s1 + z.a2 * v3, v2 = z.s2 + z.a2 * z.s1 + z.a3 * v3; z.s1 = 2 * v1 - z.s1; z.s2 = 2 * v2 - z.s2; out += (v1 / z.q[2]) * z.q[3]; }
      const e = i < A ? i / A : i < S ? 1 : Math.pow(Math.max(0, 1 - (i - Math.max(A, S)) / (n - Math.max(A, S))), pw); b[i0 + i] += out * e * v;
    }
    return this;
  }
  /** ひびき(短い部屋) */
  rev(mix: number, time = 0.6) { const b = this.b, D = [0.0297, 0.0371, 0.0411, 0.0437], out = new Float32Array(b.length); for (const d of D) { const L = (d * SR) | 0, q = new Float32Array(L), fb = Math.pow(0.001, d / time); let w = 0, lp = 0; for (let i = 0; i < b.length; i++) { const y = q[w]; lp += (y - lp) * 0.45; q[w] = b[i] + lp * fb; if (++w >= L) w = 0; out[i] += y * 0.25; } } for (const d of [0.005, 0.0017]) { const L = (d * SR) | 0, q = new Float32Array(L); let w = 0; for (let i = 0; i < b.length; i++) { const y = q[w], x = out[i] + y * 0.6; q[w] = x; out[i] = y - x * 0.6; if (++w >= L) w = 0; } } for (let i = 0; i < b.length; i++) b[i] += out[i] * mix; return this; }
  /** 全体に低い所だけを通す */
  lp(f: number) { const b = this.b, a = 1 - Math.exp((-TAU * f) / SR); let y = 0, z = 0; for (let i = 0; i < b.length; i++) { y += (b[i] - y) * a; z += (y - z) * a; b[i] = z; } return this; }
  drive(k: number) { const b = this.b; for (let i = 0; i < b.length; i++) b[i] = Math.tanh(b[i] * k); return this; }
  /** 大きさをそろえて、頭と尻のプチッという音を消す */
  fin(lv = 1): Float32Array {
    let b = this.b, e = b.length; while (e > 200 && Math.abs(b[e - 1]) < 0.0006) e--; b = b.subarray(0, Math.min(b.length, e + 64)); const W = Math.min(b.length, (0.045 * SR) | 0); let s = 0, mx = 0, pk = 0, h = 0, px = 0; const sq = new Float32Array(b.length); for (let i = 0; i < b.length; i++) { h = 0.93 * (h + b[i] - px); px = b[i]; const w = h * 0.75 + b[i] * 0.25; sq[i] = w * w; s += sq[i]; if (i >= W) s -= sq[i - W]; if (i >= W - 1 && s > mx) mx = s; const a = Math.abs(b[i]); if (a > pk) pk = a; }
    const rms = Math.sqrt(mx / W) || 1e-6, g = Math.min((0.13 * lv) / rms, 0.97 / (pk || 1)); const f = Math.min(400, b.length >> 2), out = new Float32Array(b.length); for (let i = 0; i < b.length; i++) out[i] = b[i] * g * (i > b.length - f ? (b.length - i) / f : 1); return out;
  }
}
const blep = (p: number, d: number) => { if (p < d) { const t = p / d; return t + t - t * t - 1; } if (p > 1 - d) { const t = (p - 1) / d; return t * t + t + t + 1; } return 0; };

/** つなぎ目のない、くり返し用の雑音 */
export function loopOf(dur: number, seed: number, f: (s: Syn) => void, lv = 1): Float32Array { const x = 0.6, s = new Syn(dur + x, seed); f(s); const b = s.b, n = (dur * SR) | 0, m = (x * SR) | 0, o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = b[i]; for (let i = 0; i < m; i++) { const u = i / m; o[i] = b[i] * Math.sqrt(u) + (b[n + i] || 0) * Math.sqrt(1 - u); } let e = 0; for (let i = 0; i < n; i++) e += o[i] * o[i]; const g = (0.1 * lv) / Math.sqrt(e / n || 1e-9); let pk = 0; for (let i = 0; i < n; i++) { o[i] *= g; pk = Math.max(pk, Math.abs(o[i])); } if (pk > 0.98) for (let i = 0; i < n; i++) o[i] *= 0.98 / pk; return o; }

// ================================ 楽器 ================================
const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
export interface Inst { d: number; f: (s: Syn, f: number, m: number) => void; g?: number; sus?: boolean; rel?: number; drum?: boolean }
export const INST: Record<string, Inst> = {
  // 琴
  koto: { d: 2.6, f: (s, f) => { s.k(0, 2.5, 0.8, f, 0.62, 0.9965, 0.13); s.m(0, 0.1, f, [[1, 1, 0.5], [2, 0.4, 0.25]]); s.n(0, 0.012, 0.25, 1, 2600, 1800, 1.5); } },
  // 三味線
  shamisen: { d: 1.5, f: (s, f) => { s.k(0, 1.4, 0.85, f, 0.8, 0.988, 0.09, 1.2); s.n(0, 0.03, 0.4, 1, 900, 600, 2); s.m(0, 0.12, 210, [[1, 1, 0.03]]); } },
  // 三線(やわらかい)
  sanshin: { d: 1.8, f: (s, f) => { s.k(0, 1.7, 0.85, f, 0.4, 0.992, 0.22, 0.4); s.n(0, 0.02, 0.2, 1, 700, 500, 2); } },
  // 笛
  flute: { d: 2.6, sus: true, rel: 0.16, f: (s, f) => { const o = { vib: 5.2, vd: 0.006, sus: 0.86 }; s.t(0, 2.5, 0.5, 0, f * 0.985, f, 0.07, 1, { ...o, cur: 0.06 }); s.t(0, 2.5, 0.16, 0, f * 1.97, f * 2, 0.09, 1, { ...o, cur: 0.06 }); s.t(0, 2.5, 0.05, 0, f * 3, f * 3, 0.1, 1, o); s.n(0, 2.5, 0.05, 1, f * 2.1, f * 2, 6, 0.03, 1, 0.86); s.n(0, 0.09, 0.13, 1, f * 3, f * 2, 2, 0.01, 2); } },
  // 尺八ふうの低い笛
  shaku: { d: 3.2, sus: true, rel: 0.25, f: (s, f) => { const o = { vib: 4.4, vd: 0.011, sus: 0.8 }; s.t(0, 3.1, 0.5, 0, f * 0.95, f, 0.12, 1.2, { ...o, cur: 0.09 }); s.t(0, 3.1, 0.2, 0, f * 1.9, f * 2, 0.16, 1.2, { ...o, cur: 0.09 }); s.t(0, 3.1, 0.09, 0, f * 3, f * 3, 0.2, 1, o); s.n(0, 3.1, 0.13, 1, f * 2, f * 2, 4, 0.05, 1, 0.8); s.n(0, 0.2, 0.22, 1, f * 2.6, f * 1.8, 1.4, 0.03, 2); } },
  // 木琴
  xylo: { d: 0.9, f: (s, f) => { s.m(0, 0.8, f, [[1, 1, 0.13], [3.93, 0.35, 0.05], [9.2, 0.12, 0.02]]); s.n(0, 0.008, 0.2, 1, 2400, 1800, 1); } },
  marimba: { d: 1.4, f: (s, f) => { s.m(0, 0.9, f, [[1, 1, 0.24], [3.98, 0.22, 0.08], [10, 0.06, 0.03]], 0.002); } },
  // 鉄琴・鈴・鐘
  vibra: { d: 3, f: (s, f) => { s.m(0, 0.7, f, [[1, 1, 0.75], [4, 0.2, 0.25], [10.1, 0.05, 0.06]], 0.002); for (let i = 0; i < s.b.length; i++) s.b[i] *= 0.84 + 0.16 * Math.sin((i / SR) * TAU * 4.6); } },
  chime: { d: 3, f: (s, f) => { s.m(0, 0.5, f, [[1, 1, 0.7], [2.76, 0.5, 0.4], [5.4, 0.28, 0.2], [8.93, 0.1, 0.1]]); } },
  bell: { d: 3.4, f: (s, f) => { s.m(0, 0.5, f, [[0.5, 0.3, 0.9], [1, 1, 0.8], [1.19, 0.35, 0.6], [2, 0.5, 0.45], [2.74, 0.3, 0.3], [4.1, 0.14, 0.14]]); } },
  box: { d: 2.2, f: (s, f) => { s.m(0, 0.6, f, [[1, 1, 0.5], [2.01, 0.24, 0.3], [5.95, 0.2, 0.08], [9.7, 0.07, 0.03]]); s.n(0, 0.005, 0.1, 1, 5200, 4000, 1.5); } },
  // 弓でひく
  kokyu: { d: 3, sus: true, rel: 0.2, f: (s, f) => { s.v(0, 2.9, 0.8, [f * 0.985, f, f, f], [[f * 1.2, f * 1.2, 1.2, 1], [1250, 1250, 3, 0.7], [2600, 2600, 3, 0.25]], { a: 0.12, vib: 5.4, vd: 0.007, sus: 0.86, breath: 0.03, p: 1 }); } },
  // ふんわりした重なり
  pad: { d: 7, sus: true, rel: 1.4, g: 0.8, f: (s, f) => { for (const [k, g] of [[0.996, 1], [1.004, 1], [2.003, 0.35], [0.5, 0.45], [2.99, 0.1]]) s.t(0, 6.9, 0.22 * g, 1, f * k, f * k, 1.1, 1.2, { sus: 0.75, vib: 0.4 + k * 0.1, vd: 0.0018 }); s.lp(1700); } },
  air: { d: 7, sus: true, rel: 1.6, g: 0.7, f: (s, f) => { for (const [k, g] of [[1, 1], [2.001, 0.6], [3.002, 0.25], [4.01, 0.16]]) s.t(0, 6.9, 0.2 * g, 0, f * k, f * k, 1.5, 1.2, { sus: 0.7, am: 0.35 + k * 0.17, ad: 0.45 }); s.n(0, 6.9, 0.06, 1, f * 4, f * 4, 5, 1.6, 1.2, 0.7); } },
  drone: { d: 8, sus: true, rel: 2, f: (s, f) => { for (const [k, g] of [[1, 1], [1.007, 0.8], [1.5, 0.35], [2.01, 0.3]]) s.t(0, 7.9, 0.24 * g, 2, f * k, f * k, 1.6, 1.2, { sus: 0.72, vib: 0.23 * k, vd: 0.003 }); s.lp(420); s.n(0, 7.9, 0.05, 1, f * 5, f * 7, 3, 2, 1, 0.7); } },
  // 低音
  bass: { d: 1.6, f: (s, f) => { s.k(0, 1.5, 0.6, f, 0.28, 0.994, 0.3); s.m(0, 0.55, f, [[1, 1, 0.42], [2, 0.3, 0.2]], 0.004); } },
  sbass: { d: 1.4, sus: true, rel: 0.08, f: (s, f) => { s.t(0, 1.3, 0.7, 2, f, f, 0.006, 1, { sus: 0.7 }); s.t(0, 1.3, 0.5, 0, f, f, 0.006, 1, { sus: 0.7 }); s.lp(620); } },
  didge: { d: 2, sus: true, rel: 0.15, f: (s, f) => { s.v(0, 1.9, 0.9, [f * 0.94, f, f, f], [[f * 3, f * 6, 3, 1], [900, 500, 4, 0.6], [f * 1.2, f * 1.2, 1, 1]], { a: 0.03, sus: 0.8, trem: 7, td: 0.25, rough: 0.1 }); } },
  bit: { d: 0.9, sus: true, rel: 0.05, f: (s, f) => { s.t(0, 0.85, 0.35, 4, f, f, 0.003, 1.6, { sus: 0.25 }); s.t(0, 0.85, 0.2, 1, f, f, 0.003, 1.4, { sus: 0.25 }); } },
  pling: { d: 1.8, f: (s, f) => { s.t(0, 1.7, 0.5, 0, f, f, 0.002, 3.4, { fm: 1.6, fr: 2, fd: 0.25 }); s.m(0, 0.25, f, [[1, 1, 0.5], [2, 0.3, 0.3], [3, 0.12, 0.12]]); } },
  banjo: { d: 1.2, f: (s, f) => { s.k(0, 1.1, 0.9, f, 0.95, 0.985, 0.07); s.n(0, 0.012, 0.3, 1, 1500, 1200, 2); } },
  // 太鼓など(音の高さはそのまま)
  bdrum: { d: 0.9, drum: true, f: (s, f) => { const k = f / 370; s.t(0, 0.6, 1, 0, 135 * k, 52 * k, 0.001, 3.2, { cur: 0.35 }); s.m(0, 0.35, 92 * k, [[1, 1, 0.14], [1.6, 0.5, 0.08], [2.3, 0.3, 0.05]]); s.n(0, 0.03, 0.3, 0, 900 * k, 300, 0.8); } },
  taiko: { d: 1.6, drum: true, f: (s, f) => { const k = f / 370; s.t(0, 1.3, 1, 0, 118 * k, 66 * k, 0.001, 3.6, { cur: 0.25 }); s.m(0, 0.5, 78 * k, [[1, 1, 0.3], [1.5, 0.5, 0.18], [2.1, 0.3, 0.1], [2.9, 0.2, 0.06]]); s.n(0, 0.05, 0.35, 0, 1400 * k, 300, 0.8); } },
  snare: { d: 0.4, drum: true, f: (s, f) => { const k = f / 370; s.t(0, 0.12, 0.5, 0, 260 * k, 180 * k, 0.001, 3); s.n(0, 0.22, 0.55, 2, 1900 * k, 2400 * k, 0.7, 0.001, 3.2); } },
  hat: { d: 0.2, drum: true, f: (s, f) => { s.n(0, 0.09, 0.6, 2, Math.min(9000, 7000 * (f / 370)), 9000, 0.9, 0.001, 3.6); } },
  tsuzumi: { d: 0.7, drum: true, f: (s, f) => { const k = f / 370; s.t(0, 0.45, 0.9, 0, 300 * k, 420 * k, 0.001, 3, { cur: 0.5 }); s.n(0, 0.02, 0.35, 1, 1600 * k, 900, 1.2); } },
  kane: { d: 0.9, drum: true, f: (s, f) => { const k = f / 370; s.m(0, 0.5, 1900 * k, [[1, 1, 0.12], [1.47, 0.7, 0.09], [2.09, 0.5, 0.07], [2.71, 0.4, 0.04]]); s.n(0, 0.01, 0.2, 2, 5000, 6000, 0.8); } },
  clap: { d: 0.3, drum: true, f: (s, f) => { const k = f / 370; s.m(0, 0.6, 1150 * k, [[1, 1, 0.022], [1.9, 0.6, 0.014], [3.1, 0.3, 0.008]]); s.n(0, 0.03, 0.25, 1, 2500 * k, 2000, 1.4); } },
  shaker: { d: 0.2, drum: true, f: (s) => { s.n(0, 0.12, 0.5, 1, 6200, 7200, 1.2, 0.03, 2); } },
};
export const instBuf = (name: string, midi: number): Float32Array => { const I = INST[name], s = new Syn(I.d, midi * 131 + name.length * 17 + name.charCodeAt(0)); I.f(s, hz(midi), midi); return s.fin(I.drum ? 1.1 : I.sus ? 0.8 : 1); };
export { hz };
