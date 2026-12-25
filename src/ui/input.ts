// キーボード・マウス・ゲームパッドの入力。遊んでいるときは操作(Control)へ、画面を開いているときは画面へ渡す
import { ACTS, NATIVE, codeOf, settings } from './settings';
import { clamp } from '../core/util';

const PAD: Record<number, string> = { 0: 'jump', 1: 'sneakT', 2: 'swap', 3: 'inv', 4: 'prev', 5: 'next', 6: 'use', 7: 'atk', 8: 'map', 9: 'pause', 10: 'sprint', 11: 'pick', 12: 'view', 13: 'drop', 14: 'chat', 15: 'award' };
const PADUI: Record<number, string> = { 0: 'Enter', 1: 'Escape', 2: 'KeyR', 3: 'KeyT', 4: 'PageUp', 5: 'PageDown', 6: 'Backspace', 7: 'KeyQ', 9: 'Escape', 12: 'ArrowUp', 13: 'ArrowDown', 14: 'ArrowLeft', 15: 'ArrowRight' };
export class Input {
  down = new Map<string, number>(); map = new Map<string, string[]>(); mouse = { x: 0, y: 0, b: 0 }; locked = false; noLock = false; dev = 'kb'; onDev: (d: string) => void = null; grab: (c: string) => void = null; wheel = 0; private pb: boolean[] = []; private pt: number[] = []; pad = { mx: 0, my: 0, lx: 0, ly: 0, on: false }; tSneak = false; tSprint = false; kv = [0, 0]; mdx = 0; mdy = 0; private lastLock = 0; blurT = 0; private navT = 0; private last: { x: number; y: number } = null;
  constructor(public app: any) {
    this.rebind(); const o = { passive: false } as any, cv = app.cv as HTMLCanvasElement;
    addEventListener('keydown', (e) => this.key(e, true), o); addEventListener('keyup', (e) => this.key(e, false), o); addEventListener('blur', () => this.release()); document.addEventListener('visibilitychange', () => { if (document.hidden) { this.release(); app.hidden(); } else app.shown(); });
    addEventListener('pointerdown', (e) => (this.ptr = e.pointerType), true); addEventListener('mousemove', (e) => this.move(e)); addEventListener('mousedown', (e) => this.btn(e, true)); addEventListener('mouseup', (e) => this.btn(e, false)); addEventListener('contextmenu', (e) => { if (!(e.target as any)?.closest?.('input,textarea')) e.preventDefault(); }); addEventListener('wheel', (e) => { if (app.playing()) { e.preventDefault(); this.scroll(e.deltaY || e.deltaX); } }, o);
    document.addEventListener('pointerlockchange', () => { const l = document.pointerLockElement === cv; if (this.locked && !l) { this.lastLock = performance.now(); this.release(); if (app.playing() && !document.hidden) app.ui.pause(); } this.locked = l; if (l) this.lf = 0; }); document.addEventListener('pointerlockerror', () => this.lockFail()); document.addEventListener('mouseleave', () => (this.last = null));
    addEventListener('gesturestart', (e) => e.preventDefault()); document.addEventListener('dblclick', (e) => e.preventDefault());
    // APKのネイティブ側から呼ばれる
    (globalThis as any).__nkey = (c: string, d: number) => { const e = new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c, key: c, bubbles: true, cancelable: true }); (document.activeElement || document.body).dispatchEvent(e); }; (globalThis as any).__nback = () => app.ui.back(); (globalThis as any).__npause = () => app.hidden(); (globalThis as any).__nresume = () => app.shown(); (globalThis as any).__nsafe = (l: number, t: number, r: number, b: number) => { const s = document.documentElement.style; [['left', l], ['top', t], ['right', r], ['bottom', b]].forEach(([k, v]) => s.setProperty('--sa-' + k, `max(env(safe-area-inset-${k},0px),${+v || 0}px)`)); app.ui.resize(); }; (globalThis as any).__nime = (h: number) => app.ui.ime(h); (globalThis as any).__ncap = (v: number) => { this.locked = !!v; if (!v) this.release(); };
  }
  rebind() { this.map.clear(); const k = settings().keys; for (const a of ACTS) for (const c of k[a.id] || []) if (c) { const l = this.map.get(c); if (l) l.push(a.id); else this.map.set(c, [a.id]); } }
  setDev(d: string) { if (this.dev !== d) { this.dev = d; this.onDev?.(d); } }
  release() { this.down.clear(); this.mouse.b = 0; this.app.ctl?.clear(); }
  /** 押している間はtrue */
  on(a: string) { for (const v of this.down.keys()) { const l = this.map.get(v); if (l && l.includes(a)) return true; } return false; }
  private key(e: KeyboardEvent, d: boolean) {
    const c = codeOf(e), app = this.app, t = e.target as HTMLElement, typing = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA') && (t as any).type !== 'range'; if (e.isComposing || e.keyCode === 229) return; if (!c) return;
    if (d) { if (!e.repeat) this.setDev('kb'); app.gesture(); } if (this.grab && d) { e.preventDefault(); const f = this.grab; this.grab = null; f(c); return; }
    if (typing) { if (d && app.ui.typing(c, e)) e.preventDefault(); return; }
    if (e.metaKey || (e.ctrlKey && /^(KeyR|KeyC|KeyV|KeyA|KeyX|KeyT|KeyN|Minus|Equal|Digit0)$/.test(c) && !NATIVE && !this.map.get('ControlLeft'))) { if (/^(KeyR|KeyT|KeyN|Minus|Equal|Digit0)$/.test(c)) return; }
    if (!d) { this.down.delete(c); if (app.playing()) this.act(c, false); return; }
    if (!/^F1[02]$/.test(c)) e.preventDefault(); if (app.ui.top) { if (!this.down.has(c) || /^Arrow|Page|Backspace/.test(c)) { this.down.set(c, performance.now()); app.ui.key(c, e.shiftKey, e.repeat); } return; }
    if (e.repeat || this.down.has(c)) return; this.down.set(c, performance.now()); if (app.playing()) this.act(c, true, e.shiftKey);
  }
  private act(c: string, d: boolean, shift = false) { const l = this.map.get(c); if (l) for (const a of l) this.fire(a, d, shift); }
  /** 押した瞬間・離した瞬間の動き */
  fire(a: string, d: boolean, shift = false) {
    const app = this.app, C = app.ctl, S = settings(); if (d) app.ui.hud.used(a);
    if (!d) return;
    switch (a) {
      case 'fwd': C.fwdP = true; break; case 'jump': C.jumpP = true; break; case 'atk': C.atkP++; break; case 'use': C.useP++; break; case 'pick': C.pick = true; break; case 'swap': C.swapP = true; break; case 'drop': C.drop = shift || this.down.has('ShiftLeft') || this.down.has('ControlLeft') ? 2 : 1; break;
      case 'sneakT': this.tSneak = !this.tSneak; break; case 'sneak': if (S.tgSneak && !this.sneakHold()) this.tSneak = !this.tSneak; break; case 'sprint': if (S.tgSprint) this.tSprint = !this.tSprint; break;
      case 'prev': app.slot(-1, true); break; case 'next': app.slot(1, true); break; case 'inv': app.ui.openInv(); break; case 'map': app.ui.openMap(null); break; case 'award': app.ui.open('awards'); break; case 'chat': app.ui.open('chat', { t: '' }); break; case 'cmd': app.ui.open('chat', { t: '/' }); break; case 'view': app.cycleView(); break; case 'hud': app.ui.hud.toggle(); break; case 'shot': app.shot(); break; case 'dbg': app.ui.hud.debug(); break; case 'pause': app.ui.pause(); break; case 'full': app.fullscreen(); break; case 'level': app.g.player.pitch = 0; break;
      default: if (/^s[1-9]$/.test(a)) app.slot(+a[1] - 1);
    }
  }
  /** 飛ぶ・泳ぐ・乗っているときは、切りかえ式でも押している間だけ */
  private sneakHold(): boolean { const p = this.app.g.player; return !p || p.flying || !!p.ride || p.wet > 0.3 || !!p.bed; }
  private scroll(d: number) { this.wheel += d; const q = 40; if (Math.abs(this.wheel) >= q) { this.app.slot(this.wheel > 0 ? 1 : -1, true); this.wheel = 0; } }
  private move(e: MouseEvent) {
    const app = this.app; if ((e as any).sourceCapabilities?.firesTouchEvents) return; const dx = e.movementX || 0, dy = e.movementY || 0; if (dx || dy) { if (!app.ui.touching()) this.setDev('kb'); } this.mouse.x = e.clientX; this.mouse.y = e.clientY; if (app.ui.top) return; if (!app.playing()) return;
    if (this.locked) { if (Math.abs(dx) < 400 && Math.abs(dy) < 400) { this.mdx += dx; this.mdy += dy; } } else if (this.noLock && !app.ui.touching()) { const l = this.last; if (l) { this.mdx += clamp(e.clientX - l.x, -120, 120); this.mdy += clamp(e.clientY - l.y, -120, 120); } this.last = { x: e.clientX, y: e.clientY }; }
  }
  private btn(e: MouseEvent, d: boolean) {
    const app = this.app; if ((e as any).sourceCapabilities?.firesTouchEvents) return; if (d && this.ptr === 'mouse' && app.ui.touching()) this.setDev('kb'); /* 指で遊んでいる途中に本物のマウスを押した */ if (d) { app.gesture(); app.usedMouse = true; this.clickT = performance.now(); } if (app.ui.top) { return; } if (!app.playing() || app.ui.touching()) return; const cv = e.target === app.cv || (e.target as any)?.closest?.('#touch'); if (!cv && !this.locked) return; e.preventDefault(); if (d) this.setDev('kb');
    if (d && !this.locked && !this.noLock) { this.lock(); return; } const c = 'M' + e.button; if (d) { this.down.set(c, performance.now()); if (e.button === 0) app.ctl.atkP++; else if (e.button === 2) app.ctl.useP++; else if (e.button === 1) app.ctl.pick = true; else this.act(c, true); } else this.down.delete(c);
  }
  private ptr = ''; private lf = 0; private failT = -1e9; private clickT = -1e9;
  /** マウスをつかまえられなかった。押した直後に2回続けてだめなら、つかまえない方式に変える */
  private lockFail(x?: any) { const n = performance.now(); if (x?.name === 'NotSupportedError') return; if (/sandbox/i.test(x?.message || '')) this.noLock = true; if (n - this.failT < 250) return; this.failT = n; if (n - this.clickT < 1500 && ++this.lf > 1) this.noLock = true; }
  /** マウスをつかまえる */
  lock() { if (this.locked || this.app.ui.touching()) return; if (NATIVE?.capture) { if (!NATIVE.capture(true)) this.noLock = true; return; } const cv = this.app.cv; if (!cv.requestPointerLock) { this.noLock = true; return; } const go = () => { try { const p = cv.requestPointerLock({ unadjustedMovement: true }); if (p?.catch) p.catch((x: any) => { if (x?.name === 'NotSupportedError') { const q = cv.requestPointerLock(); q?.catch?.((y: any) => this.lockFail(y)); } else this.lockFail(x); }); } catch { this.noLock = true; } }; const w = 1300 - (performance.now() - this.lastLock); if (this.lastLock && w > 0) setTimeout(() => { if (this.app.playing()) go(); }, w); else go(); }
  unlock() { if (NATIVE?.capture) { NATIVE.capture(false); this.locked = false; return; } if (this.locked) { this.locked = false; document.exitPointerLock?.(); } this.last = null; }
  /** 毎コマ: 押されているものを操作に直す */
  frame(dt: number) {
    const app = this.app, S = settings(), C = app.ctl; this.pads(dt); if (NATIVE?.mouse && this.locked) { const s = NATIVE.mouse(); if (s) { const [dx, dy, b, wh, ev] = s.split(',').map(Number); this.mdx += dx; this.mdy += dy; if (dx || dy || b) this.setDev('kb'); const was = this.mouse.b; for (let i = 0; i < 3; i++) { const k = 'M' + i, on = (b >> i) & 1; if (on && !((was >> i) & 1)) { this.down.set(k, performance.now()); if (app.playing()) { if (i === 0) C.atkP++; else if (i === 2) C.useP++; else C.pick = true; } } else if (!on) this.down.delete(k); } this.mouse.b = b; if (wh) this.scroll(wh * 50); if (ev) app.ui.pause(); } }
    if (!app.playing()) { this.mdx = this.mdy = 0; this.kv[0] = this.kv[1] = 0; return; } const p = app.g.player, T = app.ui.touch;
    const kx = (this.on('lr') ? 1 : 0) - (this.on('ll') ? 1 : 0), ky = (this.on('ld') ? 1 : 0) - (this.on('lu') ? 1 : 0), ks = 2.5 * S.ksens, f = (v: number, t: number) => { const q = t ? Math.min(1, Math.abs(v) + dt * 4.2) : 0; return t ? Math.max(0.22, q) * Math.sign(t) : 0; }; this.kv[0] = Math.sign(this.kv[0]) === kx ? f(this.kv[0], kx) : f(0, kx); this.kv[1] = Math.sign(this.kv[1]) === ky ? f(this.kv[1], ky) : f(0, ky);
    const z = app.zoomK || 1, m = 0.0023 * S.sens; let yaw = -this.mdx * m - this.kv[0] * ks * dt, pit = -this.mdy * m - this.kv[1] * ks * 0.8 * dt; const pl = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), 1.7); yaw -= pl(this.pad.lx) * 3.6 * S.psens * dt; pit -= pl(this.pad.ly) * 2.6 * S.psens * dt; this.mdx = this.mdy = 0; yaw += T.dyaw; pit += T.dpit; T.dyaw = T.dpit = 0; if (this.noLock && !this.locked && this.last && this.dev === 'kb' && app.usedMouse) { const W = innerWidth, H = innerHeight, l = this.last, ex = Math.max(18, W * 0.02), ey = Math.max(14, H * 0.02); if (l.x < ex) yaw += 2.4 * dt; else if (l.x > W - ex) yaw -= 2.4 * dt; if (l.y < ey) pit += 1.4 * dt; else if (l.y > H - ey) pit -= 1.4 * dt; } if (S.invY) pit = -pit; if (yaw || pit) { p.yaw += yaw * z; p.pitch = clamp(p.pitch + pit * z, -1.5607, 1.5607); }
    let mf = (this.on('fwd') ? 1 : 0) - (this.on('back') ? 1 : 0), ms = (this.on('right') ? 1 : 0) - (this.on('left') ? 1 : 0); mf += -this.pad.my; ms += this.pad.mx; mf += T.mf; ms += T.ms; const l = Math.hypot(mf, ms); if (l > 1) { mf /= l; ms /= l; } C.mf = mf; C.ms = ms;
    C.jump = this.on('jump') || this.pb[0] || T.jump; C.sneak = ((!S.tgSneak || this.sneakHold()) && this.on('sneak')) || this.tSneak || T.down; C.sprint = this.on('sprint') || this.tSprint || this.pb[10] || T.run; C.atk = this.on('atk') || this.down.has('M0') || this.pb[7] || T.atk; C.use = this.on('use') || this.down.has('M2') || this.pb[6] || T.use; C.autoJump = S.autoJump; app.zoom = this.on('zoom');
    if (p.ride && this.tSneak) this.tSneak = false;
    /* はじめの案内: キー・マウス・指・パッドのどれでも、やってみた事から消していく */
    const H = app.ui.hud; if (H.guide.size) { const t = this.tried; if (mf || ms) t.move += dt; t.look += Math.abs(yaw) + Math.abs(pit); if (C.atk) t.atk += dt; if (t.move > 0.4) H.learned('move'); if (t.look > 0.6) H.learned('look'); if (t.atk > 0.25) H.learned('atk'); if (C.jump) H.learned('jump'); if (C.use) H.learned('use'); }
  }
  tried = { move: 0, look: 0, atk: 0 };
  private pads(dt: number) {
    let g: Gamepad = null; try { for (const q of navigator.getGamepads?.() || []) if (q && q.connected && q.axes.length >= 2 && q.buttons.length >= 8) { g = q; break; } } catch { return; } if (!g) { this.pad.on = false; this.pad.mx = this.pad.my = this.pad.lx = this.pad.ly = 0; this.pb.length = 0; return; } const app = this.app, dz = (v: number) => (Math.abs(v || 0) < 0.16 ? 0 : (v - Math.sign(v) * 0.16) / 0.84), P = this.pad, now = performance.now(); P.on = true; P.mx = dz(g.axes[0]); P.my = dz(g.axes[1]); P.lx = dz(g.axes[2]); P.ly = dz(g.axes[3]); if (P.mx || P.my || P.lx || P.ly) this.setDev('pad');
    const up = !!app.ui.top; for (let i = 0; i < g.buttons.length; i++) { const d = g.buttons[i].pressed || g.buttons[i].value > 0.5, was = this.pb[i]; if (d && !was) { this.setDev('pad'); app.gesture(); this.pt[i] = now + 380; if (up) { const c = PADUI[i]; if (c) app.ui.key(c, false, false); } else if (app.playing() && PAD[i]) this.fire(PAD[i], true); } else if (d && up && PADUI[i]?.startsWith('Arrow') && now > this.pt[i]) { this.pt[i] = now + 110; app.ui.key(PADUI[i], false, true); } this.pb[i] = d; }
    if (up) { const a = Math.abs(P.mx) > Math.abs(P.my) ? (P.mx > 0.5 ? 'ArrowRight' : P.mx < -0.5 ? 'ArrowLeft' : '') : P.my > 0.5 ? 'ArrowDown' : P.my < -0.5 ? 'ArrowUp' : ''; if (a) { if (now > this.navT) { this.navT = now + 170; app.ui.key(a, false, true); } } else this.navT = 0; app.ui.scrollBy?.(P.ly * dt * 900); }
  }
}
