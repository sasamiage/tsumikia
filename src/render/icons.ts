// 持ち物欄に出すアイコン。立体ブロックは先にまとめて描いておき、必要なときに小さなcanvasへ写す
import { B, BLOCKS, Shape } from '../world/blocks';
import { ITEM, ITEMS, Stack } from '../item/items';
import { M4, m4, mul, ortho, rotX, rotY, scale, translate } from './gl';
import { newEnv } from './sky';
import { flatName, itemPixels, itemState, tintOf } from './entityrender';
import type { EntRender } from './entityrender';
import type { Renderer } from './renderer';

export class Icons {
  T = 96; N = 8; bb: number[][] = []; sheets: HTMLCanvasElement[] = []; ix = new Map<number, number>(); flats = new Map<string, HTMLCanvasElement>(); done = false; list: number[] = [];
  constructor(public r: Renderer, public er: EntRender) { const seen = new Set<number>(); for (const d of ITEMS) if (d.tex === '' && d.block > 0 && !seen.has(d.block)) { seen.add(d.block); this.ix.set(d.block, this.list.length); this.list.push(d.block); } }
  /** 立体アイコンを少しずつ描く(1回で64個)。終わったらtrue */
  step(): boolean {
    const per = this.N * this.N, k = this.sheets.length; if (k * per >= this.list.length) { this.done = true; return true; }
    const r = this.r, gl = r.gl, S = this.T * this.N, cv = document.createElement('canvas'); cv.width = cv.height = S; const ids = this.list.slice(k * per, k * per + per);
    if (r.lost) { return false; }
    const ms = Math.min(4, gl.getParameter(gl.MAX_SAMPLES) || 0), rb = (fmt: number, s: number) => { const b = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, b); if (s) gl.renderbufferStorageMultisample(gl.RENDERBUFFER, s, fmt, S, S); else gl.renderbufferStorage(gl.RENDERBUFFER, fmt, S, S); return b; };
    const c0 = rb(gl.RGBA8, ms), z0 = rb(gl.DEPTH_COMPONENT24, ms), f0 = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, c0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, z0);
    const env = r.env, o = { ...r.opts }, w0 = r.w, h0 = r.h; r.env = { ...newEnv(), skyL: [1.06, 1.06, 1.04], blockL: [0, 0, 0], amb: 0, fog0: 900, fog1: 1000 }; r.opts.wind = false; r.opts.bevel = 1; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, r.blockTex); gl.depthMask(true); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.clearColor(0, 0, 0, 0); gl.viewport(0, 0, S, S); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    ids.forEach((id, i) => {
      gl.viewport((i % this.N) * this.T, S - (((i / this.N) | 0) + 1) * this.T, this.T, this.T); const st = itemState({ i: BLOCKS[id].name, n: 1 }), P = m4(), vp = m4(), v = m4(); ortho(P, -1, 1, -1, 1, 0.1, 40); translate(v, 0, 0, -12); rotX(v, 0.5236); rotY(v, -0.7854 + Math.PI); mul(vp, P, v);
      const m = this.pose(id); r.drawModel(r.blockModel(st), m, 1, 0, { vp, bevel: 1 });
    });
    const out = new Uint8Array(S * S * 4); let f1: WebGLFramebuffer = null, c1: WebGLRenderbuffer = null; if (ms) { c1 = rb(gl.RGBA8, 0); f1 = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f1); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, c1); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, f0); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, f1); gl.blitFramebuffer(0, 0, S, S, 0, 0, S, S, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.bindFramebuffer(gl.FRAMEBUFFER, f1); }
    gl.readPixels(0, 0, S, S, gl.RGBA, gl.UNSIGNED_BYTE, out); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(f0); gl.deleteRenderbuffer(c0); gl.deleteRenderbuffer(z0); if (f1) { gl.deleteFramebuffer(f1); gl.deleteRenderbuffer(c1); } gl.viewport(0, 0, w0, h0); r.env = env; Object.assign(r.opts, o);
    const x = cv.getContext('2d'), im = x.createImageData(S, S), d = im.data; for (let y = 0; y < S; y++) for (let i = 0, a = (S - 1 - y) * S * 4, b = y * S * 4; i < S * 4; i += 4, a += 4, b += 4) { const al = out[a + 3]; if (!al) continue; const q = 255 / al; d[b] = Math.min(255, out[a] * q); d[b + 1] = Math.min(255, out[a + 1] * q); d[b + 2] = Math.min(255, out[a + 2] * q); d[b + 3] = Math.min(255, al * 1.02); }
    x.putImageData(im, 0, 0);
    // 小さい形の物は、わくいっぱいまで少し大きく見せる
    const T = this.T; ids.forEach((_, i) => { const ox = (i % this.N) * T, oy = ((i / this.N) | 0) * T; let x0 = T, y0 = T, x1 = 0, y1 = 0; for (let v = 0; v < T; v++) for (let u = 0; u < T; u++) if (d[((oy + v) * S + ox + u) * 4 + 3] > 24) { if (u < x0) x0 = u; if (u > x1) x1 = u; if (v < y0) y0 = v; if (v > y1) y1 = v; } if (x1 < x0) { x0 = y0 = 0; x1 = y1 = T - 1; } this.bb.push([x0, y0, x1 - x0 + 1, y1 - y0 + 1]); });
    this.sheets.push(cv); return this.sheets.length * per >= this.list.length ? (this.done = true) : false;
  }
  /** 形ごとの見せ方 */
  private pose(id: number): M4 {
    const m = m4(), b = BLOCKS[id], s = b.shape; let k = 1.2, y = 0; if (s === Shape.STAIRS || s === Shape.CHEST) rotY(m, 0); if (s === Shape.FENCE || s === Shape.WALL) k = 1.3; else if (s === Shape.CARPET || s === Shape.PLATE) y = 0.42; else if (s === Shape.SLAB) y = 0.22; else if (s === Shape.BED) { k = 0.95; y = 0.2; } else if (s === Shape.BUTTON) k = 1.7; scale(m, k); translate(m, 0, y, 0); translate(m, -0.5, -0.5, -0.5); return m;
  }
  /** 16×16の絵(染まる部分は色をつける) */
  flat(n: string, tint?: [number, number, number]): HTMLCanvasElement {
    const k = n + (tint ? '|' + tint.map((v) => Math.round(v * 255)).join() : ''); let c = this.flats.get(k); if (c) return c; const p = itemPixels(n); c = document.createElement('canvas'); c.width = c.height = 16; const x = c.getContext('2d'), im = x.createImageData(16, 16), d = im.data;
    for (let i = 0; i < 1024; i += 4) { const a = p.d[i + 3]; if (a < 20) continue; let R = p.d[i], G = p.d[i + 1], q = p.d[i + 2]; if (a < 204 && tint) { R *= tint[0]; G *= tint[1]; q *= tint[2]; } d[i] = R; d[i + 1] = G; d[i + 2] = q; d[i + 3] = 255; } x.putImageData(im, 0, 0); if (this.flats.size > 900) this.flats.clear(); this.flats.set(k, c); return c;
  }
  key(s: Stack, g?: any): string { if (!s) return ''; const n = flatName(s, g), t = n ? tintOf(s) : null; return n ? n + (t ? '|' + t.join() : '') : '#' + ITEM[s.i].block; }
  /** canvasへ描く */
  draw(cv: HTMLCanvasElement, s: Stack, g?: any) {
    const x = cv.getContext('2d'); if (!s || !ITEM[s.i]) { cv.width = cv.height = 1; return; } const n = flatName(s, g);
    if (n) { if (cv.width !== 16 || cv.height !== 16) cv.width = cv.height = 16; else x.clearRect(0, 0, 16, 16); cv.className = 'px'; x.drawImage(this.flat(n, tintOf(s)), 0, 0); return; }
    const T = this.T, i = this.ix.get(ITEM[s.i].block); cv.className = ''; if (cv.width !== T || cv.height !== T) cv.width = cv.height = T; else x.clearRect(0, 0, T, T); if (i === undefined) return; const sh = this.sheets[(i / (this.N * this.N)) | 0], j = i % (this.N * this.N); const b = this.bb[i]; if (sh && b) { const k = Math.min(1.55, (T * 0.96) / Math.max(b[2], b[3])), w = b[2] * k, h = b[3] * k; x.drawImage(sh, (j % this.N) * T + b[0], ((j / this.N) | 0) * T + b[1], b[2], b[3], (T - w) / 2, (T - h) / 2, w, h); }
  }
  make(s: Stack | string, g?: any): HTMLCanvasElement { const c = document.createElement('canvas'); this.draw(c, typeof s === 'string' ? { i: s, n: 1 } : s, g); return c; }
}
void B;
