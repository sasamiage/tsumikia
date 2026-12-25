// 歩いた場所を記録する地図。128×128マスを1枚として保存する
import { B, BLOCKS, STATE_TEX, TINT, WATERY } from '../world/blocks';
import { BIOMES } from '../world/biomes';
import { dbDelPrefix, dbGet, dbPutMany } from '../save/db';
import type { Stack } from '../item/items';
import type { Renderer } from '../render/renderer';

interface Tile { d: Uint16Array; cv: HTMLCanvasElement; x: CanvasRenderingContext2D; dirty: boolean; ver: number; any: boolean; use: number }
const T = 128;
export class Maps {
  tiles = new Map<string, Tile>(); loading = new Set<string>(); avg: Uint8Array = null; q = 0; tick = 0; ver = 0; seen = new Map<number, number>(); none = new Set<string>(); private off: number[][] = []; private offR = -1; fr = new Map<string, { key: string; ver: number; cv: HTMLCanvasElement; t: number }>();
  constructor(public g: any, public r: Renderer) {}
  reset() { this.tiles.clear(); this.loading.clear(); this.seen.clear(); this.none.clear(); this.fr.clear(); this.ver++; }
  /** ブロックの絵ごとの平均の色 */
  private colors() { const d = this.r.texData, n = d.length / 1024; this.avg = new Uint8Array(n * 3); for (let i = 0; i < n; i++) { let r = 0, g = 0, b = 0, k = 0; for (let j = 0; j < 1024; j += 4) { const o = i * 1024 + j; if (d[o + 3] < 30) continue; r += d[o]; g += d[o + 1]; b += d[o + 2]; k++; } if (k) { this.avg[i * 3] = r / k; this.avg[i * 3 + 1] = g / k; this.avg[i * 3 + 2] = b / k; } } }
  private key(dim: number, tx: number, tz: number) { return this.g.level.id + '|' + dim + '|' + tx + '|' + tz; }
  /** 読み込み(まだなら裏で読む) */
  tile(dim: number, tx: number, tz: number, make = false): Tile {
    const k = this.key(dim, tx, tz); let t = this.tiles.get(k); if (t) { t.use = this.tick; return t; } if (this.loading.has(k) || (!make && this.none.has(k))) return null; this.loading.add(k);
    const mk = (d: Uint16Array) => { const cv = document.createElement('canvas'); cv.width = cv.height = T; const n: Tile = { d, cv, x: cv.getContext('2d'), dirty: false, ver: 0, any: true, use: this.tick }; this.paint(n); this.tiles.set(k, n); this.loading.delete(k); this.ver++; };
    dbGet('maps', k).then((v) => { if (!this.g.level || !k.startsWith(this.g.level.id)) { this.loading.delete(k); return; } if (v) mk(v instanceof Uint16Array ? v : new Uint16Array(v)); else if (make) mk(new Uint16Array(T * T)); else { this.loading.delete(k); this.none.add(k); } }).catch(() => this.loading.delete(k)); return null;
  }
  private paint(t: Tile) { const im = t.x.createImageData(T, T), d = im.data; for (let i = 0; i < T * T; i++) { const c = t.d[i]; if (!c) continue; d[i * 4] = (c >> 11) << 3; d[i * 4 + 1] = ((c >> 5) & 63) << 2; d[i * 4 + 2] = (c & 31) << 3; d[i * 4 + 3] = 255; } t.x.putImageData(im, 0, 0); }
  /** 近くの区画を少しずつ記録する(毎tick呼ぶ) */
  update() {
    const g = this.g, w = g.world, p = g.player; this.tick++; if (!w || !p || g.trip || this.tick % 3) return; if (!this.avg) { if (!this.r.texData) return; this.colors(); }
    const R = Math.min(w.viewR, 8), n = (R * 2 + 1) ** 2, px = Math.floor(p.x) >> 4, pz = Math.floor(p.z) >> 4;
    // まだ記録していない所は、近い順に
    if (this.offR !== R) { this.offR = R; this.off = []; for (let z = -R; z <= R; z++) for (let x = -R; x <= R; x++) if (x * x + z * z <= R * R + 1) this.off.push([x, z]); this.off.sort((a, b) => a[0] ** 2 + a[1] ** 2 - b[0] ** 2 - b[1] ** 2); }
    let did = 0; for (const [ox, oz] of this.off) { const cx = px + ox, cz = pz + oz, id = cx * 65536 + cz + w.dim * 1e11; if (this.seen.has(id) || (w.dim === 1 && ox * ox + oz * oz > 16)) continue; const c = w.getChunk(cx, cz); if (!c || c.state !== 1) continue; this.scan(w, c, p); if (this.has(w.dim, cx, cz)) this.seen.set(id, this.tick); if (++did >= 2) return; } if (did) return;
    for (let k = 0; k < 24; k++) { this.q = (this.q + 1) % n; const cx = (Math.floor(p.x) >> 4) + (this.q % (R * 2 + 1)) - R, cz = (Math.floor(p.z) >> 4) + ((this.q / (R * 2 + 1)) | 0) - R, c = w.getChunk(cx, cz); if (!c || c.state !== 1) continue; const id = cx * 65536 + cz + w.dim * 1e11, last = this.seen.get(id) || -1e9, near = Math.abs(cx - (Math.floor(p.x) >> 4)) < 2 && Math.abs(cz - (Math.floor(p.z) >> 4)) < 2; if (this.tick - last < (near ? 60 : 1200)) continue; if (w.dim === 1 && (cx - p.x / 16) ** 2 + (cz - p.z / 16) ** 2 > 16) continue; this.scan(w, c, p); if (this.has(w.dim, cx, cz)) this.seen.set(id, this.tick); break; }
    if (this.tick % 1200 === 0) { for (const [k, t] of this.tiles) if (!t.dirty && this.tick - t.use > 2400) this.tiles.delete(k); if (this.seen.size > 4000) this.seen.clear(); }
  }
  private has(dim: number, cx: number, cz: number) { return this.tiles.has(this.key(dim, cx >> 3, cz >> 3)); }
  private scan(w: any, c: any, p: any) {
    const t = this.tile(w.dim, c.cx >> 3, c.cz >> 3, true); if (!t) return; const ox = (c.cx & 7) * 16, oz = (c.cz & 7) * 16, bl: Uint16Array = c.blocks, A = this.avg; let ch = false; const cave = w.dim === 1; let hi = 255; if (!cave) { let s = 15; while (s > 0 && !(c.filled & (1 << s))) s--; hi = s * 16 + 15; } const im = t.x.createImageData(16, 16), D = im.data; const prev = new Int16Array(16).fill(-1);
    const top = (x: number, z: number): number => { let y = cave ? Math.min(118, Math.floor(p.y) + 10) : hi; if (cave) { while (y > 2 && bl[(y << 8) | (z << 4) | x]) y--; } for (; y > 0; y--) { const s = bl[(y << 8) | (z << 4) | x]; if (!s) continue; const b = BLOCKS[s >> 4]; if (b.name === 'barrier' || (!b.solid && !WATERY[s >> 4] && s >> 4 !== B.lava && !b.opaque && b.family !== 'carpet' && b.name !== 'snow')) continue; return y; } return 0; };
    for (let x = 0; x < 16; x++) { const nz = w.getChunk(c.cx, c.cz - 1); prev[x] = nz && nz.state === 1 && nz.top && !cave ? nz.top[(15 << 4) | x] : -1; }
    for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
      const y = top(x, z), s = bl[(y << 8) | (z << 4) | x]; let r = 0, g = 0, b = 0, k = 1; if (s) {
        const id = s >> 4; let L = STATE_TEX[s * 6 + 1]; if (!A[L * 3] && !A[L * 3 + 1] && !A[L * 3 + 2]) L = STATE_TEX[s * 6 + 2]; r = A[L * 3]; g = A[L * 3 + 1]; b = A[L * 3 + 2]; const ti = TINT[id], bi = BIOMES[c.biomes[(z << 4) | x]];
        if (id === B.water) { let d = 1; while (d < 12 && y - d > 0 && bl[((y - d) << 8) | (z << 4) | x] >> 4 === B.water) d++; const u = bi.water, q = 1.05 - d * 0.045; r = ((u >> 16) & 255) * q; g = ((u >> 8) & 255) * q; b = (u & 255) * q; k = 1; }
        else { if (ti) { const u = ti === 1 ? bi.grass : ti === 2 ? bi.leaf : bi.water; r = (r * ((u >> 16) & 255)) / 255; g = (g * ((u >> 8) & 255)) / 255; b = (b * (u & 255)) / 255; } const pv = prev[x]; if (pv >= 0) { const dy = y + 1 - pv; k = dy > 0 ? 1.13 : dy < 0 ? 0.84 : 0.98; } if (cave) k *= 1.25; }
      } prev[x] = y + 1; const R = Math.min(255, r * k), G = Math.min(255, g * k), Q = Math.min(255, b * k); let v = s ? ((R >> 3) << 11) | ((G >> 2) << 5) | (Q >> 3) : 0; if (s && !v) v = 1; const i = (oz + z) * T + ox + x; if (t.d[i] !== v) { t.d[i] = v; ch = true; } const o = ((z << 4) | x) * 4; if (v) { D[o] = R; D[o + 1] = G; D[o + 2] = Q; D[o + 3] = 255; }
    } if (ch) { t.dirty = true; t.ver++; this.ver++; t.x.clearRect(ox, oz, 16, 16); t.x.putImageData(im, ox, oz); }
  }
  async save() { const l: [string, any][] = []; for (const [k, t] of this.tiles) if (t.dirty) { t.dirty = false; l.push([k, t.d.slice()]); } if (l.length) await dbPutMany('maps', l); }
  /** canvasへ描く。中心(cx,cz)、1マス=sピクセル */
  draw(x: CanvasRenderingContext2D, W: number, H: number, dim: number, cx: number, cz: number, s: number, rot = 0) {
    x.imageSmoothingEnabled = s < 1; const r = (rot ? Math.hypot(W, H) : Math.max(W, H)) / 2 / s, hx = rot ? r : W / 2 / s, hz = rot ? r : H / 2 / s; x.save(); x.translate(W / 2, H / 2); if (rot) x.rotate(rot); for (let tz = Math.floor((cz - hz) / T); tz <= Math.floor((cz + hz) / T); tz++) for (let tx = Math.floor((cx - hx) / T); tx <= Math.floor((cx + hx) / T); tx++) { const t = this.tile(dim, tx, tz); if (t) x.drawImage(t.cv, Math.floor((tx * T - cx) * s), Math.floor((tz * T - cz) * s), Math.ceil(T * s) + 1, Math.ceil(T * s) + 1); } x.restore();
  }
  /** 額ぶちや手に持った地図の絵 */
  frameTex(s: Stack): { key: string; ver: number; cv: HTMLCanvasElement } {
    const m = s?.x; if (!m || !this.g.level) return null; const cx = m.to ? m.to[0] : m.cx ?? 0, cz = m.to ? m.to[1] : m.cz ?? 0, R = 2 ** (m.z ?? (m.to ? 1 : 0)), k = 'map' + (m.dim || 0) + '_' + cx + '_' + cz + '_' + R; let f = this.fr.get(k); if (!f) { const cv = document.createElement('canvas'); cv.width = cv.height = 128; f = { key: k, ver: 0, cv, t: -99 }; this.fr.set(k, f); if (this.fr.size > 24) this.fr.delete(this.fr.keys().next().value); }
    if (this.tick - f.t > 30) { f.t = this.tick; f.ver++; const x = f.cv.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#d8c49a'; x.fillRect(0, 0, 128, 128); x.globalAlpha = 0.95; this.draw(x, 128, 128, m.dim || 0, cx, cz, 1 / R); x.globalAlpha = 1; x.strokeStyle = '#7a5a34'; x.lineWidth = 3; x.strokeRect(1.5, 1.5, 125, 125); if (m.to) { x.strokeStyle = '#d02a1c'; x.lineWidth = 4; x.beginPath(); x.moveTo(57, 57); x.lineTo(71, 71); x.moveTo(71, 57); x.lineTo(57, 71); x.stroke(); } const p = this.g.player; if (p && this.g.world?.dim === (m.dim || 0)) { let px = 64 + (p.x - cx) / R, pz = 64 + (p.z - cz) / R; px = Math.max(5, Math.min(123, px)); pz = Math.max(5, Math.min(123, pz)); x.save(); x.translate(px, pz); x.rotate(-p.yaw); x.fillStyle = '#fff'; x.strokeStyle = '#222'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(0, -6); x.lineTo(4, 5); x.lineTo(0, 2.5); x.lineTo(-4, 5); x.closePath(); x.fill(); x.stroke(); x.restore(); } } return f;
  }
  async wipe(id: string) { await dbDelPrefix('maps', id + '|'); }
}
