import { TEX_COUNT, Layer } from '../world/blocks';
import { buildTextures } from './texgen';
import { buildMesh, canSee, MeshOut, PAD, PV } from './mesher';
import type { Chunk } from '../world/chunk';
import { M4, Prog, ident, invert, m4, mul, ortho, perspective, program, rotX, rotY, rotZ } from './gl';
import * as S from './shaders';
import { Env } from './sky';
import { hash2, clamp } from '../core/util';

export interface SectionMesh { vao: WebGLVertexArrayObject; vbo: WebGLBuffer; solid: number; cut: number; trans: number; vis: number; x: number; y: number; z: number; bytes: number }
export interface Cam { x: number; y: number; z: number; yaw: number; pitch: number; roll: number; fov: number }
export interface GridWorld { getChunk(cx: number, cz: number): Chunk; viewR: number; gridVer: number }
export interface BlockModel { vao: WebGLVertexArrayObject; vbo: WebGLBuffer; solid: number; cut: number; trans: number }
export interface RenderOpts { bevel: number; clouds: number; shadows: boolean; wind: boolean; fancy: boolean }

const MIPS = 5;
export class Renderer {
  gl: WebGL2RenderingContext;
  w = 1; h = 1;
  blockTex: WebGLTexture; itemTex: WebGLTexture = null; skinTex: WebGLTexture = null;
  atlas = false;
  pSolid: Prog; pCut: Prog; pTrans: Prog; pMSolid: Prog; pMCut: Prog; pMTrans: Prog; pSh: Prog; pShC: Prog; pSolidS: Prog; pCutS: Prog; pTransS: Prog;
  pEnt: Prog; pPart: Prog; pSky: Prog; pCloud: Prog; pLine: Prog; pRain: Prog;
  ibo: WebGLBuffer; iboQuads = 0;
  empty: WebGLVertexArrayObject;
  P = m4(); V = m4(); VP = m4(); IVP = m4(); planes = new Float32Array(24);
  cam: Cam = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, fov: 70 };
  env: Env; opts: RenderOpts = { bevel: 1, clouds: 2, shadows: false, wind: true, fancy: true };
  time = 0; frame = 0;
  list: SectionMesh[] = [];
  drawn: SectionMesh[] = [];
  stats = { sections: 0, quads: 0, reach: 0, bytes: 0, draws: 0 };
  texData: Uint8Array = null;
  lost = false;
  onRestore: () => void = null;
  constructor(public canvas: HTMLCanvasElement, aa: boolean, lowPower = false) {
    const o: any = { alpha: false, antialias: aa, depth: true, stencil: false, powerPreference: lowPower ? 'low-power' : 'high-performance', preserveDrawingBuffer: false, desynchronized: false };
    this.gl = canvas.getContext('webgl2', o) as any;
    if (!this.gl) throw new Error('この端末では WebGL2 が使えないため、ゲームを動かせません。');
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; });
    canvas.addEventListener('webglcontextrestored', () => { this.lost = false; this.models.clear(); this.initGL(); if (this.onRestore) this.onRestore(); });
    this.initGL();
  }
  initGL() {
    const gl = this.gl;
    const maxL = gl.getParameter(gl.MAX_ARRAY_TEXTURE_LAYERS) as number;
    this.atlas = maxL < TEX_COUNT || (globalThis as any).__ATLAS === true;
    const D = this.atlas ? ['ATLAS'] : [];
    this.pSolid = program(gl, S.BLOCK_VS, S.BLOCK_FS, D);
    this.pCut = program(gl, S.BLOCK_VS, S.BLOCK_FS, [...D, 'CUT']);
    this.pTrans = program(gl, S.BLOCK_VS, S.BLOCK_FS, [...D, 'TRANS']);
    this.pMSolid = program(gl, S.BLOCK_VS, S.BLOCK_FS, [...D, 'MODEL']);
    this.pMCut = program(gl, S.BLOCK_VS, S.BLOCK_FS, [...D, 'MODEL', 'CUT']);
    this.pMTrans = program(gl, S.BLOCK_VS, S.BLOCK_FS, [...D, 'MODEL', 'TRANS']);
    this.pSolidS = this.pCutS = this.pTransS = this.pSh = this.pShC = null;
    this.pEnt = program(gl, S.ENT_VS, S.ENT_FS);
    this.pPart = program(gl, S.PART_VS, S.PART_FS, D);
    this.pSky = program(gl, S.SKY_VS, S.SKY_FS);
    this.pCloud = program(gl, S.CLOUD_VS, S.CLOUD_FS);
    this.pLine = program(gl, S.LINE_VS, S.LINE_FS);
    this.pRain = program(gl, S.RAIN_VS, S.RAIN_FS);
    this.empty = gl.createVertexArray();
    this.ibo = gl.createBuffer(); this.iboQuads = 0; this.ensureIdx(16384);
    this.blockTex = this.makeBlockTex();
    this.shTex = null; this.shFbo = null; this.cloudVao = null; this.cloudKey = ''; this.rainVao = null; this.lineVao = null; this.crackVao = null; this.pCrack = null; this.crackTex = null;
    this.lineBuf = gl.createBuffer(); this.lineVao = gl.createVertexArray(); gl.bindVertexArray(this.lineVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.lineBuf); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null);
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.depthFunc(gl.LEQUAL);
  }
  ensureIdx(q: number) {
    if (q <= this.iboQuads) return;
    q = Math.max(q, this.iboQuads * 2);
    const gl = this.gl, a = new Uint32Array(q * 6);
    for (let i = 0, k = 0, v = 0; i < q; i++, v += 4) { a[k++] = v; a[k++] = v + 1; a[k++] = v + 2; a[k++] = v + 2; a[k++] = v + 3; a[k++] = v; }
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ibo); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, a, gl.STATIC_DRAW); this.iboQuads = q;
  }
  /** 16x16の絵の束を配列テクスチャにする(ミップマップ付き) */
  makeArray(data: Uint8Array, n: number, size = 16, mips = MIPS, wrap = true): WebGLTexture {
    const gl = this.gl, t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, t);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, mips, gl.RGBA8, size, size, n);
    let cur = data, sz = size;
    for (let l = 0; l < mips; l++) {
      gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, l, 0, 0, 0, sz, sz, n, gl.RGBA, gl.UNSIGNED_BYTE, cur);
      if (l === mips - 1) break;
      const h = sz >> 1, nx = new Uint8Array(h * h * 4 * n);
      for (let k = 0; k < n; k++) {
        const A = k * sz * sz * 4, Bo = k * h * h * 4;
        for (let y = 0; y < h; y++) for (let x = 0; x < h; x++) {
          let r = 0, g = 0, b = 0, a = 0, m = 0;
          for (let j = 0; j < 4; j++) { const p = A + ((y * 2 + (j >> 1)) * sz + x * 2 + (j & 1)) * 4, al = cur[p + 3]; r += cur[p] * al; g += cur[p + 1] * al; b += cur[p + 2] * al; a += al; if (al > m) m = al; }
          const q = Bo + (y * h + x) * 4;
          if (a) { nx[q] = r / a; nx[q + 1] = g / a; nx[q + 2] = b / a; } else { nx[q] = cur[A + (y * 2 * sz + x * 2) * 4]; nx[q + 1] = cur[A + (y * 2 * sz + x * 2) * 4 + 1]; nx[q + 2] = cur[A + (y * 2 * sz + x * 2) * 4 + 2]; }
          // 葉などが遠くで消えないよう、透明度は大きめに残す
          nx[q + 3] = a / 4 * 0.6 + m * 0.4;
        }
      }
      cur = nx; sz = h;
    }
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, mips > 1 ? gl.NEAREST_MIPMAP_LINEAR : gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, wrap ? gl.REPEAT : gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, wrap ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    return t;
  }
  makeBlockTex(): WebGLTexture {
    const d = this.texData || (this.texData = buildTextures());
    if (!this.atlas) return this.makeArray(d, TEX_COUNT);
    // 層の数が足りない端末: 4x4枚ずつ64x64の絵にまとめる
    const n = Math.ceil(TEX_COUNT / 16), out = new Uint8Array(n * 64 * 64 * 4);
    for (let i = 0; i < TEX_COUNT; i++) { const L = i >> 4, tx = (i & 3) * 16, ty = ((i & 15) >> 2) * 16; for (let y = 0; y < 16; y++) out.set(d.subarray(i * 1024 + y * 64, i * 1024 + y * 64 + 64), (L * 4096 + (ty + y) * 64 + tx) * 4); }
    return this.makeArray(out, n, 64, 5, false);
  }
  resize(w: number, h: number) { w = Math.max(1, w | 0); h = Math.max(1, h | 0); if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; } this.w = w; this.h = h; }

  // ---- 区画 ----
  makeVao(data: Uint32Array): [WebGLVertexArrayObject, WebGLBuffer] {
    const gl = this.gl, vao = gl.createVertexArray(), vbo = gl.createBuffer();
    this.ensureIdx(data.length >> 4);
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribIPointer(0, 4, gl.UNSIGNED_INT, 16, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ibo); gl.bindVertexArray(null);
    return [vao, vbo];
  }
  upload(c: Chunk, sec: number, r: MeshOut) {
    if (this.lost) return;
    // 見える区画の一覧が作り直されるまでの間も絵が消えないよう、同じ入れ物の中身だけを入れかえる
    const n = r.solid + r.cut + r.trans, o = c.meshes[sec];
    if (o) { if (o.vao) { this.gl.deleteVertexArray(o.vao); this.gl.deleteBuffer(o.vbo); } this.stats.bytes -= o.bytes; }
    let vao = null, vbo = null;
    if (n) [vao, vbo] = this.makeVao(r.data);
    const m = { vao, vbo, solid: r.solid, cut: r.cut, trans: r.trans, vis: r.vis, x: c.cx * 16, y: sec * 16, z: c.cz * 16, bytes: r.data.byteLength };
    if (!o || o.vis !== r.vis || !o.solid !== !m.solid || (!o.cut && !o.trans && !o.solid)) this.dirtyVis = true;
    c.meshes[sec] = o ? Object.assign(o, m) : m;
    this.stats.bytes += r.data.byteLength;
  }
  free(c: Chunk, sec: number) {
    const m = c.meshes[sec];
    if (!m) return;
    if (m.vao) { this.gl.deleteVertexArray(m.vao); this.gl.deleteBuffer(m.vbo); }
    this.stats.bytes -= m.bytes; m.vao = null; m.solid = m.cut = m.trans = 0;
    c.meshes[sec] = null; this.dirtyVis = true;
  }
  freeChunk(c: Chunk) { for (let s = 0; s < 16; s++) this.free(c, s); }

  // ---- 見える区画をさがす ----
  dirtyVis = true;
  private vKey = ''; private grid: Chunk[] = []; private gridKey = '';
  private stamp = new Uint32Array(0); private stampN = 0; private q = new Int32Array(0); private qf = new Int8Array(0); private qd = new Uint8Array(0);
  cull = true;
  private visible(world: GridWorld) {
    const c = this.cam, R = world.viewR, cx = Math.floor(c.x) >> 4, cz = Math.floor(c.z) >> 4, sy = clamp(Math.floor(c.y) >> 4, 0, 15), N = 2 * R + 1;
    const gk = cx + ',' + cz + ',' + R + ',' + world.gridVer;
    if (gk !== this.gridKey) { this.gridKey = gk; this.grid.length = N * N; for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) this.grid[z * N + x] = world.getChunk(cx + x - R, cz + z - R); this.dirtyVis = true; }
    const vk = gk + ',' + sy + (c.y >= 256 ? 'u' : c.y < 0 ? 'd' : '') + this.cull;
    if (!this.dirtyVis && vk === this.vKey) return;
    if (this.dirtyVis && vk === this.vKey && this.frame % 3) return; // 読み込み中は毎フレームやり直さない
    this.vKey = vk; this.dirtyVis = false;
    const list = this.list; list.length = 0;
    const T = N * N * 16;
    if (this.stamp.length < T) { this.stamp = new Uint32Array(T); this.q = new Int32Array(T); this.qf = new Int8Array(T); this.qd = new Uint8Array(T); this.stampN = 0; }
    const st = ++this.stampN, stamp = this.stamp, q = this.q, qf = this.qf, qd = this.qd, grid = this.grid, R2 = (R + 0.6) * (R + 0.6);
    let h = 0, t = 0;
    const push = (gi: number, s: number, f: number, d: number) => { const k = gi * 16 + s; if (stamp[k] === st) return; stamp[k] = st; q[t] = k; qf[t] = f; qd[t] = d; t++; };
    if (c.y >= 256 || c.y < 0) { const s = c.y < 0 ? 0 : 15; const ord: number[] = []; for (let i = 0; i < N * N; i++) ord.push(i); ord.sort((a, b) => { const f = (i: number) => ((i % N) - R) ** 2 + (((i / N) | 0) - R) ** 2; return f(a) - f(b); }); for (const i of ord) push(i, s, c.y < 0 ? 0 : 1, 0); }
    else push(R * N + R, sy, -1, 0);
    while (h < t) {
      const k = q[h], f = qf[h], dm = qd[h]; h++;
      const gi = k >> 4, s = k & 15, gx = gi % N, gz = (gi / N) | 0, ch = grid[gi];
      let vis = 0x7fff;
      if (ch) { const m = ch.meshes[s]; if (m) { vis = m.vis; if (m.vao) list.push(m); } }
      for (let d = 0; d < 6; d++) {
        if (dm & (1 << (d ^ 1))) continue;
        if (this.cull && f >= 0 && !canSee(vis, f, d)) continue;
        let ng = gi, ns = s;
        switch (d) { case 0: if (s === 0) continue; ns--; break; case 1: if (s === 15) continue; ns++; break; case 2: if (gz === 0) continue; ng -= N; break; case 3: if (gz === N - 1) continue; ng += N; break; case 4: if (gx === 0) continue; ng--; break; case 5: if (gx === N - 1) continue; ng++; break; }
        const nx = (ng % N) - R, nz = ((ng / N) | 0) - R;
        if (nx * nx + nz * nz > R2) continue;
        push(ng, ns, d ^ 1, dm | (1 << d));
      }
    }
    this.stats.reach = list.length;
  }
  private frustum() {
    const m = this.VP, p = this.planes;
    for (let i = 0; i < 6; i++) { const s = i & 1 ? -1 : 1, r = i >> 1; for (let k = 0; k < 4; k++) p[i * 4 + k] = m[k * 4 + 3] + s * m[k * 4 + r]; }
  }
  /** カメラからの位置で箱が見えるか */
  inView(x: number, y: number, z: number, hx: number, hy: number, hz: number): boolean {
    const p = this.planes;
    for (let i = 0; i < 24; i += 4) { const a = p[i], b = p[i + 1], c = p[i + 2]; if (a * x + b * y + c * z + p[i + 3] + Math.abs(a) * hx + Math.abs(b) * hy + Math.abs(c) * hz < 0) return false; }
    return true;
  }
  setCamera(cam: Cam, bob?: (m: M4) => void) {
    this.cam = cam;
    const far = 1400;
    perspective(this.P, (cam.fov * Math.PI) / 180, this.w / this.h, 0.05, far);
    ident(this.V); if (bob) bob(this.V); rotZ(this.V, cam.roll); rotX(this.V, -cam.pitch); rotY(this.V, -cam.yaw);
    mul(this.VP, this.P, this.V); invert(this.IVP, this.VP);
    this.frustum();
  }
  /** 空・霧・光の値をプログラムへ */
  envU(p: Prog) {
    const gl = this.gl, u = p.u, e = this.env;
    if (u.uZen) gl.uniform3fv(u.uZen, e.zen); if (u.uHor) gl.uniform3fv(u.uHor, e.hor); if (u.uGlow) gl.uniform3fv(u.uGlow, e.glow); if (u.uSun) gl.uniform3fv(u.uSun, e.sun);
    if (u.uSkyL) gl.uniform3fv(u.uSkyL, e.skyL); if (u.uBlockL) gl.uniform3fv(u.uBlockL, e.blockL); if (u.uAmb) gl.uniform1f(u.uAmb, e.amb);
    if (u.uFog) gl.uniform2f(u.uFog, e.fog0, e.fog1); if (u.uFogC) gl.uniform4f(u.uFogC, ((this.cam.x % 512) + 512) % 512, ((this.cam.z % 512) + 512) % 512, 0, e.fogD);
    if (u.uTime) gl.uniform1f(u.uTime, this.time % 3600); if (u.uFrame) gl.uniform1i(u.uFrame, Math.floor(this.time * 20) % 100000);
    if (u.uTex) gl.uniform1i(u.uTex, 0); if (u.uItem) gl.uniform1i(u.uItem, 1); if (u.uShTex) gl.uniform1i(u.uShTex, 2);
  }
  use(p: Prog, vp = this.VP) { const gl = this.gl; gl.useProgram(p.p); if (p.u.uVP) gl.uniformMatrix4fv(p.u.uVP, false, vp); this.envU(p); }
  private blockU(p: Prog) {
    const gl = this.gl, u = p.u, c = this.cam;
    if (u.uAlpha) gl.uniform1f(u.uAlpha, 1); if (u.uOver) gl.uniform4f(u.uOver, 0, 0, 0, 0); if (u.uBevel) gl.uniform1f(u.uBevel, this.opts.bevel);
    if (u.uWind) gl.uniform4f(u.uWind, ((c.x % 512) + 512) % 512, ((c.y % 512) + 512) % 512, ((c.z % 512) + 512) % 512, this.opts.wind ? 1 + this.env.rain * 0.8 : 0);
  }

  // ---- 影 ----
  shTex: WebGLTexture = null; shFbo: WebGLFramebuffer = null; shM = m4(); shC: number[] = null; shSun = [0, 0, 0]; shFrame = 0; shN = 2048;
  private shadowPass(world: GridWorld): number {
    const e = this.env, gl = this.gl;
    const k = e.dim === 0 ? clamp((Math.abs(e.sunY) - 0.05) * 6, 0, 1) * (e.sunY > 0 ? e.day : 0) * (1 - e.rain) * (e.fogD > 0 ? 0 : 1) : 0;
    if (!this.opts.shadows || k <= 0.01) return 0;
    if (!this.pSh) { const D = this.atlas ? ['ATLAS'] : []; this.pSh = program(gl, S.BLOCK_VS, S.SHADOW_FS, D); this.pShC = program(gl, S.BLOCK_VS, S.SHADOW_FS, [...D, 'CUT']); this.pSolidS = program(gl, S.BLOCK_VS, S.BLOCK_FS, [...D, 'SHADOW']); this.pCutS = program(gl, S.BLOCK_VS, S.BLOCK_FS, [...D, 'SHADOW', 'CUT']); this.pTransS = program(gl, S.BLOCK_VS, S.BLOCK_FS, [...D, 'SHADOW', 'TRANS']); }
    if (!this.shTex) {
      this.shTex = gl.createTexture(); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.shTex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, this.shN, this.shN);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      this.shFbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.shFbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shTex, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.activeTexture(gl.TEXTURE0); this.shC = null;
    }
    const RAD = 72, c = this.cam, s = e.sun, L = m4(), O = m4();
    // 光の向きの座標系(テクセルに合わせて動かす)
    const up = Math.abs(s[1]) > 0.95 ? [0, 0, 1] : [0, 1, 0];
    const f = s, r = norm(cross(up, f)), u = cross(f, r);
    const old = this.shC, moved = !old || Math.hypot(old[0] - c.x, old[1] - c.y, old[2] - c.z) > 6 || Math.abs(s[0] - this.shSun[0]) + Math.abs(s[1] - this.shSun[1]) > 0.006 || this.frame - this.shFrame > 12;
    if (moved) { const tx = (RAD * 2) / this.shN; const snap = (v: number) => Math.round(v / tx) * tx; const px = snap(c.x * r[0] + c.y * r[1] + c.z * r[2]), py = snap(c.x * u[0] + c.y * u[1] + c.z * u[2]), pz = c.x * f[0] + c.y * f[1] + c.z * f[2]; this.shC = [px * r[0] + py * u[0] + pz * f[0], px * r[1] + py * u[1] + pz * f[1], px * r[2] + py * u[2] + pz * f[2]]; this.shSun = [...s]; this.shB = [r, u, f]; }
    const [R0, U0, F0] = this.shB, C = this.shC;
    // カメラからの位置 → 光の画面
    const dx = c.x - C[0], dy = c.y - C[1], dz = c.z - C[2];
    ident(L);
    for (let i = 0; i < 3; i++) { L[i * 4] = R0[i]; L[i * 4 + 1] = U0[i]; L[i * 4 + 2] = F0[i]; }
    L[12] = dx * R0[0] + dy * R0[1] + dz * R0[2]; L[13] = dx * U0[0] + dy * U0[1] + dz * U0[2]; L[14] = dx * F0[0] + dy * F0[1] + dz * F0[2];
    ortho(O, -RAD, RAD, -RAD, RAD, -160, 160); mul(this.shM, O, L);
    if (moved) {
      this.shFrame = this.frame;
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.shFbo); gl.viewport(0, 0, this.shN, this.shN); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.6, 3); gl.disable(gl.CULL_FACE);
      const cx = Math.floor(c.x) >> 4, cz = Math.floor(c.z) >> 4, ms: SectionMesh[] = [];
      for (let z = -6; z <= 6; z++) for (let x = -6; x <= 6; x++) { const ch = world.getChunk(cx + x, cz + z); if (!ch) continue; for (let q = 2; q < 16; q++) { const m = ch.meshes[q]; if (!m || !m.vao) continue; const ox = m.x + 8 - c.x, oy = m.y + 8 - c.y, oz = m.z + 8 - c.z; const M = this.shM; const X = M[0] * ox + M[4] * oy + M[8] * oz + M[12], Y = M[1] * ox + M[5] * oy + M[9] * oz + M[13]; if (Math.abs(X) > 1.2 || Math.abs(Y) > 1.2) continue; ms.push(m); } }
      for (const [p, cut] of [[this.pSh, false], [this.pShC, true]] as [Prog, boolean][]) { this.use(p, this.shM); this.blockU(p); for (const m of ms) { const n = cut ? m.cut : m.solid; if (!n) continue; gl.bindVertexArray(m.vao); gl.uniform3f(p.u.uOff, m.x - c.x, m.y - c.y, m.z - c.z); gl.drawElements(gl.TRIANGLES, n * 6, gl.UNSIGNED_INT, cut ? m.solid * 24 : 0); } }
      gl.disable(gl.POLYGON_OFFSET_FILL); gl.enable(gl.CULL_FACE); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    return k;
  }
  shB: number[][] = null;
  private shK = 0;

  // ---- 1フレーム ----
  begin(world: GridWorld, dt: number) {
    const gl = this.gl, e = this.env;
    this.time += dt; this.frame++;
    this.stats.draws = 0; this.stats.quads = 0;
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.blockTex);
    if (this.itemTex) { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.itemTex); gl.activeTexture(gl.TEXTURE0); }
    gl.depthMask(true); gl.disable(gl.BLEND); gl.enable(gl.CULL_FACE); gl.enable(gl.DEPTH_TEST);
    this.shK = this.shadowPass(world);
    gl.viewport(0, 0, this.w, this.h);
    gl.clearColor(e.hor[0], e.hor[1], e.hor[2], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (this.shTex) { gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.shTex); gl.activeTexture(gl.TEXTURE0); }
    this.visible(world);
    const c = this.cam, d = this.drawn; d.length = 0;
    for (const m of this.list) { if (this.inView(m.x + 8 - c.x, m.y + 8 - c.y, m.z + 8 - c.z, 8.6, 8.6, 8.6)) d.push(m); }
    this.stats.sections = d.length;
  }
  private pass(p: Prog, layer: Layer, rev = false) {
    const gl = this.gl, c = this.cam, d = this.drawn, off = p.u.uOff;
    this.use(p); this.blockU(p);
    if (p.u.uShVP) { gl.uniformMatrix4fv(p.u.uShVP, false, this.shM); gl.uniform1f(p.u.uShK, this.shK); }
    for (let i = 0; i < d.length; i++) {
      const m = d[rev ? d.length - 1 - i : i], n = layer === Layer.SOLID ? m.solid : layer === Layer.CUTOUT ? m.cut : m.trans;
      if (!n) continue;
      gl.bindVertexArray(m.vao); gl.uniform3f(off, m.x - c.x, m.y - c.y, m.z - c.z);
      gl.drawElements(gl.TRIANGLES, n * 6, gl.UNSIGNED_INT, layer === Layer.SOLID ? 0 : layer === Layer.CUTOUT ? m.solid * 24 : (m.solid + m.cut) * 24);
      this.stats.draws++; this.stats.quads += n;
    }
  }
  opaque() {
    const s = this.shK > 0, gl = this.gl;
    this.pass(s ? this.pSolidS : this.pSolid, Layer.SOLID);
    gl.disable(gl.CULL_FACE);
    this.pass(s ? this.pCutS : this.pCut, Layer.CUTOUT);
    gl.enable(gl.CULL_FACE);
  }
  sky() {
    const gl = this.gl, p = this.pSky, e = this.env;
    if (e.fogD > 0.2) return;
    gl.depthMask(false); this.use(p);
    gl.uniformMatrix4fv(p.u.uInv, false, this.IVP); if (p.u.uStars) gl.uniform1f(p.u.uStars, e.stars); if (p.u.uMoon) gl.uniform1f(p.u.uMoon, e.phase); if (p.u.uRain) gl.uniform1f(p.u.uRain, e.rain); if (p.u.uDim) gl.uniform1i(p.u.uDim, e.fogD > 0 ? 9 : e.dim); if (p.u.uMoonDir) gl.uniform3fv(p.u.uMoonDir, e.moon);
    gl.bindVertexArray(this.empty); gl.disable(gl.CULL_FACE); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.enable(gl.CULL_FACE); gl.depthMask(true);
  }
  // ---- 雲(積み木の雲) ----
  cloudVao: WebGLVertexArrayObject = null; cloudBuf: WebGLBuffer = null; cloudKey = ''; cloudN = 0;
  clouds() {
    const e = this.env, gl = this.gl;
    if (!this.opts.clouds || e.dim !== 0 || e.fogD > 0) return;
    const CELL = 12, Y = 176, TH = this.opts.clouds > 1 ? 5 : 0, drift = this.time * 0.6, wx = this.cam.x + drift, wz = this.cam.z, cx = Math.floor(wx / CELL), cz = Math.floor(wz / CELL), R = 26;
    const key = cx + ',' + cz + ',' + TH;
    if (key !== this.cloudKey) {
      this.cloudKey = key;
      const on = (x: number, z: number) => { const v = cv(x, z, 9, 1) * 0.6 + cv(x, z, 4, 2) * 0.4; return v > 0.56; };
      const N = R * 2 + 3, g = new Uint8Array(N * N);
      for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) g[z * N + x] = on(cx + x - R - 1, cz + z - R - 1) ? 1 : 0;
      const v: number[] = [];
      const quad = (a: number[], b: number[], c: number[], d: number[], s: number) => { for (const p of [a, b, c, a, c, d]) v.push(p[0], p[1], p[2], s); };
      for (let z = 1; z < N - 1; z++) for (let x = 1; x < N - 1; x++) {
        if (!g[z * N + x]) continue;
        const X = (x - R - 1) * CELL, Z = (z - R - 1) * CELL, X1 = X + CELL, Z1 = Z + CELL;
        quad([X, 0, Z], [X1, 0, Z], [X1, 0, Z1], [X, 0, Z1], 0.80);
        if (!TH) continue;
        quad([X, TH, Z1], [X1, TH, Z1], [X1, TH, Z], [X, TH, Z], 1.0);
        if (!g[(z - 1) * N + x]) quad([X1, 0, Z], [X, 0, Z], [X, TH, Z], [X1, TH, Z], 0.90);
        if (!g[(z + 1) * N + x]) quad([X, 0, Z1], [X1, 0, Z1], [X1, TH, Z1], [X, TH, Z1], 0.90);
        if (!g[z * N + x - 1]) quad([X, 0, Z], [X, 0, Z1], [X, TH, Z1], [X, TH, Z], 0.86);
        if (!g[z * N + x + 1]) quad([X1, 0, Z1], [X1, 0, Z], [X1, TH, Z], [X1, TH, Z1], 0.86);
      }
      if (!this.cloudVao) { this.cloudVao = gl.createVertexArray(); this.cloudBuf = gl.createBuffer(); gl.bindVertexArray(this.cloudVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.cloudBuf); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0); }
      gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, this.cloudBuf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.DYNAMIC_DRAW); this.cloudN = v.length / 4;
    }
    if (!this.cloudN) return;
    const p = this.pCloud; this.use(p);
    gl.uniform3f(p.u.uOff, cx * CELL - wx, Y - this.cam.y, cz * CELL - wz); gl.uniform4f(p.u.uC, e.cloud[0], e.cloud[1], e.cloud[2], 0.82); gl.uniform2f(p.u.uFogCl, 130, 300);
    gl.bindVertexArray(this.cloudVao); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.disable(gl.CULL_FACE);
    gl.colorMask(false, false, false, false); gl.drawArrays(gl.TRIANGLES, 0, this.cloudN); gl.colorMask(true, true, true, true); gl.depthMask(false); gl.drawArrays(gl.TRIANGLES, 0, this.cloudN); gl.depthMask(true);
    gl.disable(gl.BLEND); gl.enable(gl.CULL_FACE);
  }
  trans() {
    const gl = this.gl;
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.disable(gl.CULL_FACE);
    this.pass(this.pTrans, Layer.TRANS, true);
    gl.enable(gl.CULL_FACE); gl.disable(gl.BLEND);
  }

  // ---- 雨と雪 ----
  rainVao: WebGLVertexArrayObject = null; rainBuf: WebGLBuffer = null;
  weather(at: (x: number, z: number) => [number, number], k: number) {
    if (k <= 0.01) return;
    const gl = this.gl, c = this.cam, R = 8, x0 = Math.floor(c.x), z0 = Math.floor(c.z), v: number[] = [];
    for (let z = -R; z <= R; z++) for (let x = -R; x <= R; x++) {
      if ((x + z + x0 + z0) & 1) continue;
      const d = Math.hypot(x, z); if (d > R) continue;
      const [top, kind] = at(x0 + x, z0 + z); if (!kind) continue;
      const yb = Math.max(top, c.y - 14), yt = Math.max(yb, c.y + 16); if (yt - yb < 0.5) continue;
      const cx = x0 + x + 0.5 - c.x, cz = z0 + z + 0.5 - c.z, l = Math.hypot(cx, cz) || 1, ax = (-cz / l) * 0.72, az = (cx / l) * 0.72, a = k * clamp(1.15 - d / R, 0, 1), h = hash2(3, x0 + x, z0 + z) % 8, sn = h + (kind === 2 ? 8 : 0), u = hash2(5, x0 + x, z0 + z) % 97;
      const P = (s: number, y: number) => v.push(cx + ax * s, y - c.y, cz + az * s, u + (s + 1) * 0.7, y, sn, a);
      P(-1, yb); P(1, yb); P(1, yt); P(-1, yb); P(1, yt); P(-1, yt);
    }
    if (!v.length) return;
    if (!this.rainVao) { this.rainVao = gl.createVertexArray(); this.rainBuf = gl.createBuffer(); gl.bindVertexArray(this.rainVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.rainBuf); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 28, 12); }
    gl.bindVertexArray(this.rainVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.rainBuf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.DYNAMIC_DRAW);
    const p = this.pRain, e = this.env; this.use(p); gl.uniform3f(p.u.uRC, 0.55 * (0.25 + e.day), 0.62 * (0.25 + e.day), 0.78 * (0.25 + e.day));
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.disable(gl.CULL_FACE); gl.depthMask(false); gl.drawArrays(gl.TRIANGLES, 0, v.length / 7); gl.depthMask(true); gl.enable(gl.CULL_FACE); gl.disable(gl.BLEND);
  }

  // ---- ブロック1個のモデル(落ちる砂・手に持つ・アイコンなど) ----
  models = new Map<string, BlockModel>();
  private mb = new Uint16Array(PV); private ml = new Uint8Array(PV).fill(0xf0);
  /** parts: [dx,dy,dz,state] 中心は(8.5,8.5,8.5)のマス */
  blockModel(s: number, parts?: number[][], tint?: number[]): BlockModel {
    const key = parts ? JSON.stringify(parts) : s + (tint ? 't' + tint.join() : '');
    let m = this.models.get(key);
    if (m) return m;
    const b = this.mb; b.fill(0);
    for (const [x, y, z, v] of parts || [[0, 0, 0, s]]) b[(y + 9) * PAD * PAD + (z + 9) * PAD + x + 9] = v;
    const t = new Uint32Array(768); t.fill(tint ? tint[0] : 0x4cb488, 0, 256); t.fill(tint ? tint[1] : 0x3ca46c, 256, 512); t.fill(tint ? tint[2] : 0xd08040, 512, 768);
    const r = buildMesh({ blk: b, lit: this.ml, tint: t, cx: 0, cy: 0, cz: 0, fancy: true });
    let vao = null, vbo = null; if (r.data.length) [vao, vbo] = this.makeVao(r.data);
    m = { vao, vbo, solid: r.solid, cut: r.cut, trans: r.trans };
    if (this.models.size > 900) { for (const q of this.models.values()) if (q.vao) { this.gl.deleteVertexArray(q.vao); this.gl.deleteBuffer(q.vbo); } this.models.clear(); }
    this.models.set(key, m);
    return m;
  }
  /** モデルを描く。mは「マスの角(8,8,8)」が原点に来る前の行列 */
  drawModel(b: BlockModel, m: M4, sky: number, blk: number, o: { over?: number[]; alpha?: number; vp?: M4; bevel?: number } = {}) {
    if (!b.vao) return;
    const gl = this.gl;
    gl.bindVertexArray(b.vao);
    const al = o.alpha ?? 1;
    const go = (p: Prog, n: number, off: number) => { this.use(p, o.vp || this.VP); this.blockU(p); if (o.bevel !== undefined && p.u.uBevel) gl.uniform1f(p.u.uBevel, o.bevel); gl.uniformMatrix4fv(p.u.uModel, false, m); gl.uniform2f(p.u.uLit, sky, blk); if (o.over && p.u.uOver) gl.uniform4fv(p.u.uOver, o.over); if (p.u.uAlpha) gl.uniform1f(p.u.uAlpha, al); gl.drawElements(gl.TRIANGLES, n * 6, gl.UNSIGNED_INT, off * 24); };
    if (al < 1) { gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); }
    gl.disable(gl.CULL_FACE);
    if (b.solid) go(this.pMSolid, b.solid, 0);
    if (b.cut) go(this.pMCut, b.cut, b.solid);
    if (b.trans) { gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); go(this.pMTrans, b.trans, b.solid + b.cut); }
    gl.disable(gl.BLEND); gl.enable(gl.CULL_FACE);
  }

  // ---- 線(ねらっているブロックの枠など) ----
  lineVao: WebGLVertexArrayObject = null; lineBuf: WebGLBuffer = null; crackVao: WebGLVertexArrayObject = null; crackBuf: WebGLBuffer = null; crackTex: WebGLTexture = null; pCrack: Prog = null;
  /** 太さのある枠線。boxesは世界座標の箱 */
  boxes(bs: number[][], col: number[], px = 2) {
    const gl = this.gl, c = this.cam, v: number[] = [], t = (this.cam.fov / 70) * px / this.h;
    for (const b of bs) {
      const x0 = b[0] - c.x, y0 = b[1] - c.y, z0 = b[2] - c.z, x1 = b[3] - c.x, y1 = b[4] - c.y, z1 = b[5] - c.z;
      const L = (ax: number, ay: number, az: number, bx: number, by: number, bz: number) => {
        // 視線に向いた細い帯
        const mx = (ax + bx) / 2, my = (ay + by) / 2, mz = (az + bz) / 2, dx = bx - ax, dy = by - ay, dz = bz - az;
        let nx = my * dz - mz * dy, ny = mz * dx - mx * dz, nz = mx * dy - my * dx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
        const wa = Math.hypot(ax, ay, az) * t, wb = Math.hypot(bx, by, bz) * t;
        const A = [ax + nx * wa, ay + ny * wa, az + nz * wa], B = [ax - nx * wa, ay - ny * wa, az - nz * wa], C = [bx - nx * wb, by - ny * wb, bz - nz * wb], D = [bx + nx * wb, by + ny * wb, bz + nz * wb];
        v.push(...A, ...B, ...C, ...A, ...C, ...D);
      };
      for (const y of [y0, y1]) { L(x0, y, z0, x1, y, z0); L(x1, y, z0, x1, y, z1); L(x1, y, z1, x0, y, z1); L(x0, y, z1, x0, y, z0); }
      for (const [x, z] of [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]) L(x, y0, z, x, y1, z);
    }
    if (!v.length) return;
    this.use(this.pLine); gl.uniform4fv(this.pLine.u.uC, col); gl.uniform3f(this.pLine.u.uOff, 0, 0, 0);
    gl.bindVertexArray(this.lineVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.lineBuf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.DYNAMIC_DRAW);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.disable(gl.CULL_FACE); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-1, -2);
    gl.drawArrays(gl.TRIANGLES, 0, v.length / 3);
    gl.disable(gl.POLYGON_OFFSET_FILL); gl.enable(gl.CULL_FACE); gl.disable(gl.BLEND);
  }
  /** 掘っている途中のひび。boxesは世界座標の箱、kは進みぐあい0〜1 */
  crack(bs: number[][], k: number) {
    const gl = this.gl, c = this.cam, v: number[] = []; if (!bs.length || k <= 0) return;
    if (!this.pCrack) {
      this.pCrack = program(gl, S.CRACK_VS, S.CRACK_FS); this.crackTex = gl.createTexture(); gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, this.crackTex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, 16, 16, 0, gl.RG, gl.UNSIGNED_BYTE, crackMap()); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
      for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.REPEAT], [gl.TEXTURE_WRAP_T, gl.REPEAT]]) gl.texParameteri(gl.TEXTURE_2D, a, b); gl.activeTexture(gl.TEXTURE0);
      this.crackVao = gl.createVertexArray(); this.crackBuf = gl.createBuffer(); gl.bindVertexArray(this.crackVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.crackBuf); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 20, 12);
    }
    const q = (p: number[][], uv: number[][]) => { for (const i of [0, 1, 2, 0, 2, 3]) v.push(p[i][0] - c.x, p[i][1] - c.y, p[i][2] - c.z, uv[i][0], uv[i][1]); };
    for (const [x0, y0, z0, x1, y1, z1] of bs) {
      q([[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], [[-x0, -y0], [-x1, -y0], [-x1, -y1], [-x0, -y1]]); q([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [[x0, -y0], [x1, -y0], [x1, -y1], [x0, -y1]]);
      q([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [[z0, -y0], [z1, -y0], [z1, -y1], [z0, -y1]]); q([[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]], [[-z0, -y0], [-z1, -y0], [-z1, -y1], [-z0, -y1]]);
      q([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]); q([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]);
    }
    const p = this.pCrack; gl.useProgram(p.p); gl.uniformMatrix4fv(p.u.uVP, false, this.VP); gl.uniform1i(p.u.uCr, 5); gl.uniform1f(p.u.uK, k); gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, this.crackTex); gl.activeTexture(gl.TEXTURE0);
    gl.bindVertexArray(this.crackVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.crackBuf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.DYNAMIC_DRAW); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.disable(gl.CULL_FACE); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-2, -4); gl.depthMask(false);
    gl.drawArrays(gl.TRIANGLES, 0, v.length / 5); gl.depthMask(true); gl.disable(gl.POLYGON_OFFSET_FILL); gl.enable(gl.CULL_FACE); gl.disable(gl.BLEND);
  }
}
/** ひびの広がる順番(R=線、G=線のわきの明るいふち)。まんなかから枝わかれしながら広がる */
function crackMap(): Uint8Array {
  const o = new Uint8Array(512).fill(255), has = (x: number, y: number) => x >= 0 && y >= 0 && x < 16 && y < 16 && o[(y * 16 + x) * 2] < 255;
  // 2×2のかたまりにならない所だけに置いて、線を細くたもつ
  const put = (x: number, y: number, t: number) => { if (x < 0 || y < 0 || x > 15 || y > 15) return; const i = (y * 16 + x) * 2; if (o[i] < 255) return; for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) if (has(x + a, y) && has(x, y + b) && has(x + a, y + b)) return; o[i] = t; };
  const walk = (x: number, y: number, a: number, t: number, n: number, sd: number, dep: number) => { const a0 = a; for (let k = 0; k < n; k++) { const h = hash2(77, sd, k) / 4294967296; a = a0 + (h - 0.5) * 1.9; const px = x | 0, py = y | 0; x += Math.cos(a); y += Math.sin(a); if ((x | 0) !== px && (y | 0) !== py) put(h > 0.5 ? x | 0 : px, h > 0.5 ? py : y | 0, t); t = Math.min(248, t + 13 + dep * 5); put(x | 0, y | 0, t); if (dep < 2 && k > 0 && k % 3 === 1) walk(x, y, a0 + (h > 0.5 ? 1 : -1) * (0.8 + h * 0.5), t + 16, 5 - dep, sd * 7 + k + 3, dep + 1); } };
  put(8, 8, 4); put(7, 7, 10); for (let i = 0; i < 5; i++) walk(8, 8, (i / 5) * 6.283 + 0.35, 6 + i * 16, 11, i + 21, 0);
  for (let y = 0; y < 15; y++) for (let x = 0; x < 15; x++) { const t = o[(y * 16 + x) * 2]; if (t < 255 && !has(x + 1, y + 1)) o[((y + 1) * 16 + x + 1) * 2 + 1] = t; } return o;
}
const cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: number[]) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cv = (x: number, z: number, p: number, s: number) => { const fx = x / p, fz = z / p, i = Math.floor(fx), j = Math.floor(fz), a = fx - i, b = fz - j, q = (t: number) => t * t * (3 - 2 * t), g = (m: number, n: number) => hash2(900 + s, m, n) / 4294967295; const u = g(i, j) + (g(i + 1, j) - g(i, j)) * q(a), v = g(i, j + 1) + (g(i + 1, j + 1) - g(i, j + 1)) * q(a); return u + (v - u) * q(b); };
