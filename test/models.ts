import { Renderer } from '../src/render/renderer'; import { newEnv, updateEnv } from '../src/render/sky'; import { EntRender } from '../src/render/entityrender';
import { DEFS, getModel, overflow } from '../src/render/model'; import { m4, mul, perspective, rotX, rotY, scale, translate } from '../src/render/gl';
const cv = document.createElement('canvas'); document.body.appendChild(cv); document.body.style.cssText = 'margin:0;background:#888;font:11px sans-serif';
const r = new Renderer(cv, true); r.env = newEnv(); updateEnv(r.env, { dim: 0, time: 5000, day: 0, rain: 0, thunder: 0, flash: 0, biome: 10, viewR: 8, under: 0, dt: 10, gamma: 0.2, night: 0, y: 80, blind: 0, boss: 0, waterC: 0x3a7ad8 });
const er = new EntRender({ world: null, level: {}, player: null, look: {} }, r);
(window as any).names = () => Object.keys(DEFS); (window as any).over = () => overflow;
(window as any).show = async (list: any[], o: any) => {
  const W = o.w || 1280, H = o.h || 720, cols = o.cols || 8, rows = Math.ceil(list.length / cols); r.resize(W, H); cv.style.width = W + 'px'; cv.style.height = H + 'px'; const gl = r.gl; document.querySelectorAll('.lb').forEach((e) => e.remove());
  const err: string[] = [];
  for (let pass = 0; pass < 2; pass++) {
    r.setCamera({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, fov: 40 }); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(0.55, 0.68, 0.78, 1); gl.depthMask(true); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, r.blockTex);
    const D = 14, hh = Math.tan((20 * Math.PI) / 180) * D, hw = (hh * W) / H, cw = (hw * 2) / cols, ch = (hh * 2) / rows;
    const vp = m4(), p = m4(), v = m4(); perspective(p, (40 * Math.PI) / 180, W / H, 0.1, 100); mul(vp, p, v); er.cvp = vp; er.begin(vp);
    list.forEach((it, i) => {
      const n = it.n, e = { age: 20, la: 0, ls: 0, pla: 0, eq: [], vr: 0, col: 0, hp: 10, maxHp: 10, vx: 0, vy: 0, vz: 0, ground: true, wet: it.wet || 0, x: 0, z: 0, px: 0, pz: 0, ...it.e }; let md: any; try { md = getModel(n); } catch (x) { err.push(n + ': ' + x); return; } if (!md) { err.push('なし ' + n); return; }
      let x0 = 99, y0 = 99, z0 = 99, x1 = -99, y1 = -99, z1 = -99; for (const b of md.boxes) { x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); z0 = Math.min(z0, b.z); x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h); z1 = Math.max(z1, b.z + b.d); }
      const s = it.s || Math.min((ch * 0.8) / Math.max(y1 - y0, 12), (cw * 0.86) / Math.max(x1 - x0, z1 - z0, (x1 - x0) * 0.8 + (z1 - z0) * 0.6)); const m = m4(), cx = -hw + cw * ((i % cols) + 0.5), cy = hh - ch * (Math.floor(i / cols) + 0.5); translate(m, cx, cy, -D); rotX(m, it.pit ?? 0.28); rotY(m, it.yaw ?? Math.PI + 0.65); scale(m, s); translate(m, 0, -(y0 + y1) / 2, 0);
      try { (er as any).simple2 ? 0 : 0; const pp = (er as any).pose2.begin(md); pp.t = e.age; pp.ls = e.ls; pp.la = e.la; pp.sw = it.sw || 0; md.d.pose?.(pp, e); pp.calc(m); const vv = md.d.v ? md.d.v(e) : { vr: 0, col: 0 }; er.model(md, pp, er.skinLayer(n, vv), md.d.show ? md.d.show(e) : [], [1, 0.2]); if (it.item) { const h = (er as any); h.held({ ...e, eq: [it.item, it.off || null], isPlayer: false }, md, pp, [1, 0], 0); if (it.off) h.held({ ...e, eq: [it.item, it.off], isPlayer: false }, md, pp, [1, 0], 1); } if (it.gear) (er as any).pose2 = new (er as any).pose.constructor(), (er as any).gear({ ...e, eq: [null, null, ...it.gear] }, md, pp, [1, 0]); } catch (x) { err.push(n + ': ' + (x as any).stack.slice(0, 300)); }
      if (!pass && !o.nolabel) { const d = document.createElement('div'); d.className = 'lb'; d.textContent = it.t || n; d.style.cssText = `position:absolute;left:${((i % cols) / cols) * W + 3}px;top:${(Math.floor(i / cols) / rows) * H + 2}px;color:#123`; document.body.appendChild(d); }
    }); await new Promise((q) => requestAnimationFrame(q));
  } return err;
};
(window as any).ready = true;
