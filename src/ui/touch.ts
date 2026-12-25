// 指での操作。左側をなでると歩き、右側をなでると見回す。軽くたたくと使う・置く、長く押すと掘る・たたく
import { settings, saveSettings } from './settings';
import { ITEM } from '../item/items';
import { clamp } from '../core/util';

const I: Record<string, string> = {
  jump: '<path d="M12 20V5M5 12l7-7 7 7"/>', down: '<path d="M12 4v15M5 12l7 7 7-7"/>', sneak: '<path d="M6 7l6 5 6-5M6 13l6 5 6-5"/>', atk: '<path d="M4 9c5-6 11-6 16 0-5-2.5-11-2.5-16 0zM12 6.5V21"/>', use: '<path d="M8 12V6.5a1.5 1.5 0 013 0V11V4.8a1.5 1.5 0 013 0V11V6.3a1.5 1.5 0 013 0V14c0 4-2 7-6 7-3 0-4.500-1.500-6-4l-2-3.500c-.7-1.400 1.200-2.600 2.200-1.300z"/>',
  inv: '<circle cx="5" cy="12" r="1.600" fill="#fff"/><circle cx="12" cy="12" r="1.600" fill="#fff"/><circle cx="19" cy="12" r="1.600" fill="#fff"/>', pause: '<path d="M5 7h14M5 12h14M5 17h14"/>', chat: '<path d="M4 5h16v11h-9l-4 4v-4H4z"/>', map: '<path d="M4 6l5-2 6 2 5-2v14l-5 2-6-2-5 2zM9 4v14M15 6v14"/>', view: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.500"/>',
};
interface B { id: string; el: HTMLElement; x: number; y: number; s: number; side: string; hold?: boolean }
interface F { id: number; role: string; x0: number; y0: number; x: number; y: number; t: number; b?: B; moved: boolean; r?: number }
export class Touch {
  el: HTMLElement; btns: Record<string, B> = {}; f = new Map<number, F>(); dyaw = 0; dpit = 0; mf = 0; ms = 0; jump = false; down = false; run = false; atk = false; use = false; stick: HTMLElement; knob: HTMLElement; edit = false; private key = ''; cross = false; flyMode = false; onEditEnd: () => void = null;
  constructor(public app: any, root: HTMLElement) {
    this.el = root; const mk = (id: string, side: string, x: number, y: number, s: number, cls = '', hold = false) => { const e = document.createElement('div'); e.className = 'tb ' + cls; e.innerHTML = `<svg viewBox="0 0 24 24">${I[id]}</svg>`; root.appendChild(e); this.btns[id] = { id, el: e, x, y, s, side, hold }; };
    mk('jump', 'r', 1.8, 8.5, 6.8, '', true); mk('sneak', 'r', 10, 1.4, 5.4); mk('atk', 'r', 9.6, 14, 6.4, '', true); mk('use', 'r', 1.8, 17, 6.4, '', true); mk('inv', 'c', 21.2, 0.8, 4.6, 'top'); mk('pause', 't', -9.6, 0.7, 4.4, 'top'); mk('chat', 't', -4.8, 0.7, 4.4, 'top'); mk('map', 't', 0, 0.7, 4.4, 'top'); mk('view', 't', 4.8, 0.7, 4.4, 'top');
    this.stick = document.createElement('div'); this.stick.className = 'stick'; this.stick.innerHTML = '<i></i>'; this.knob = this.stick.firstChild as HTMLElement; root.appendChild(this.stick);
    const o = { passive: false } as any; root.addEventListener('pointerdown', (e) => this.pd(e), o); addEventListener('pointermove', (e) => this.pm(e), o); addEventListener('pointerup', (e) => this.pu(e, false), o); addEventListener('pointercancel', (e) => this.pu(e, true), o); root.addEventListener('touchstart', (e) => e.preventDefault(), o); this.layout();
  }
  get R() { return parseFloat(getComputedStyle(document.documentElement).fontSize) || 10; }
  layout() {
    const S = settings(), k = S.tScale, P = innerWidth < innerHeight, up = P ? 8.8 : 0; for (const id in this.btns) { const b = this.btns[id], st = b.el.style, o = S.tpos[id] || [0, 0], s = b.s * (b.side === 't' || b.side === 'c' ? 1 : k), L = S.tLeft && b.side === 'r'; st.width = st.height = s + 'rem'; st.opacity = String(S.tAlpha); st.transform = `translate(${o[0] * 100}vw,${o[1] * 100}vh)`; const e = (n: string) => `calc(${n} + var(--sa-${n.includes('x') ? 'right' : 'bottom'}))`; void e;
      if (b.side === 'r') { st[L ? 'left' : 'right'] = `calc(${b.x * k}rem + var(--sa-${L ? 'left' : 'right'}))`; st[L ? 'right' : 'left'] = 'auto'; st.bottom = `calc(${b.y * k + up}rem + var(--sa-bottom))`; } else if (b.side === 'c' && P) { const l = S.tLeft; st[l ? 'left' : 'right'] = `calc(2.4rem + var(--sa-${l ? 'left' : 'right'}))`; st[l ? 'right' : 'left'] = 'auto'; st.bottom = `calc(${up + 0.9}rem + var(--sa-bottom))`; } else if (b.side === 'c') { st.right = 'auto'; st.left = `calc(50% + ${b.x - 2.3}rem)`; st.bottom = `calc(${b.y}rem + var(--sa-bottom))`; } else { st.left = `calc(50% + ${b.x - 2.2}rem)`; st.top = `calc(${b.y}rem + var(--sa-top))`; } }
    this.home(); this.key = '';
  }
  private home() { const S = settings(), s = this.stick.style, k = S.tScale * 13, o = S.tpos.stick || [0, 0]; s.width = s.height = k + 'rem'; s.transform = `translate(${o[0] * 100}vw,${o[1] * 100}vh)`; s.top = 'auto'; s.bottom = `calc(${3.4 * S.tScale + (innerWidth < innerHeight ? 7.6 : 0)}rem + var(--sa-bottom))`; const L = S.tLeft; s[L ? 'right' : 'left'] = `calc(${3 * S.tScale}rem + var(--sa-${L ? 'right' : 'left'}))`; s[L ? 'left' : 'right'] = 'auto'; s.opacity = String(S.tAlpha * 0.75); this.knob.style.transform = ''; this.stick.classList.remove('run'); }
  /** 状態に合わせて出すボタンを変える */
  refresh() {
    const a = this.app, p = a.g.player; if (!p) return; const S = settings(), fly = p.flying || (p.wet > 0.5 && !p.ride) || p.climbing, k = [S.tMode, fly, a.input.tSneak, p.ride ? 1 : 0, a.input.dev].join(); if (k === this.key) return; this.key = k; this.flyMode = fly; const show = (id: string, v: boolean) => (this.btns[id].el.style.display = v ? '' : 'none'); show('atk', S.tMode === 'cross'); show('use', S.tMode === 'cross'); const sn = this.btns.sneak.el; sn.classList.toggle('lk', a.input.tSneak && !fly); const ic = fly || p.ride ? 'down' : 'sneak'; if (sn.dataset.i !== ic) { sn.dataset.i = ic; sn.innerHTML = `<svg viewBox="0 0 24 24">${I[ic]}</svg>`; } document.body.classList.toggle('notouch', a.input.dev !== 'touch');
  }
  private hit(x: number, y: number): B { for (const id in this.btns) { const b = this.btns[id]; if (b.el.style.display === 'none') continue; const r = b.el.getBoundingClientRect(), m = 5; if (x >= r.left - m && x <= r.right + m && y >= r.top - m && y <= r.bottom + m) return b; } return null; }
  private pd(e: PointerEvent) {
    const a = this.app; if (e.pointerType === 'mouse' && !this.edit) return; e.preventDefault(); a.gesture(); if (this.edit) { const b = this.hit(e.clientX, e.clientY), r = this.stick.getBoundingClientRect(), s = !b && e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom; if (b || s) this.f.set(e.pointerId, { id: e.pointerId, role: b ? b.id : 'stick', x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t: 0, moved: false }); return; }
    if (!a.playing()) return; a.input.setDev('touch'); this.refresh(); const x = e.clientX, y = e.clientY, b = this.hit(x, y), n: F = { id: e.pointerId, role: 'free', x0: x, y0: y, x, y, t: performance.now(), moved: false }; this.f.set(e.pointerId, n); try { this.el.setPointerCapture(e.pointerId); } catch { /* なくてもよい */ }
    if (b) { n.role = 'btn'; n.b = b; b.el.classList.add('on'); this.press(b, true); return; } const S = settings(), W = innerWidth, H = innerHeight, left = S.tLeft ? x > W * 0.56 : x < W * 0.44, r = this.stick.getBoundingClientRect(), inS = x > r.left - 12 && x < r.right + 12 && y > r.top - 12 && y < r.bottom + 12, has = [...this.f.values()].some((q) => q.role === 'stick'); if (!has && (inS || (!S.tFix && left && y > H * 0.28))) { if (inS) this.startStick(n); else n.role = 'maybe'; }
  }
  private startStick(n: F) { const S = settings(); n.role = 'stick'; const r = this.stick.getBoundingClientRect(); n.r = r.width / 2; if (!S.tFix) { const s = this.stick.style; s.left = clamp(n.x0 - n.r, 4, innerWidth - r.width - 4) + 'px'; s.right = 'auto'; s.top = clamp(n.y0 - n.r, 4, innerHeight - r.height - 4) + 'px'; s.bottom = 'auto'; s.transform = ''; const q = this.stick.getBoundingClientRect(); n.x0 = q.left + n.r; n.y0 = q.top + n.r; } else { n.x0 = r.left + n.r; n.y0 = r.top + n.r; } this.stick.style.opacity = String(S.tAlpha); this.doStick(n); }
  private doStick(n: F) { let dx = n.x - n.x0, dy = n.y - n.y0; const R = n.r * 0.72, l = Math.hypot(dx, dy); if (l > R * 1.5 && dy < -Math.abs(dx) * 0.9) this.run = true; if (l > R) { dx *= R / l; dy *= R / l; } this.knob.style.transform = `translate(${dx}px,${dy}px)`; const v = l < R * 0.18 ? 0 : 1, q = Math.min(1, l / (R * 0.75)) / (l || 1); this.ms = v * (n.x - n.x0) * q; this.mf = -v * (n.y - n.y0) * q; if (Math.abs(this.ms) < 0.22) this.ms = 0; if (Math.abs(this.mf) < 0.22) this.mf = 0; if (this.mf < 0.5) this.run = false; this.stick.classList.toggle('run', this.run); }
  private pm(e: PointerEvent) {
    const n = this.f.get(e.pointerId); if (!n) return; const dx = e.clientX - n.x, dy = e.clientY - n.y; n.x = e.clientX; n.y = e.clientY; if (this.edit) { const S = settings(), o = S.tpos[n.role] || [0, 0]; S.tpos[n.role] = [o[0] + dx / innerWidth, o[1] + dy / innerHeight]; this.layout(); return; } if (e.pointerType !== 'mouse') e.preventDefault(); if (n.role === 'btn') { if (n.b.id === 'jump' || n.b.id === 'atk' || n.b.id === 'use') this.lookBy(dx, dy); return; } if (n.role === 'stick') return this.doStick(n); const far = Math.hypot(n.x - n.x0, n.y - n.y0) > 11; if (n.role === 'maybe') { if (far) this.startStick(n); return; } if (n.role === 'dig') return; if (!n.moved && far) { n.moved = true; } if (n.moved) this.lookBy(dx, dy);
  }
  private lookBy(dx: number, dy: number) { const k = (3 / Math.min(innerHeight, innerWidth)) * settings().tsens; this.dyaw -= dx * k; this.dpit -= dy * k; }
  private pu(e: PointerEvent, cancel: boolean) {
    const n = this.f.get(e.pointerId); if (!n) return; this.f.delete(e.pointerId); if (this.edit) { saveSettings(); return; } const a = this.app, C = a.ctl; if (n.role === 'btn') { n.b.el.classList.remove('on'); this.press(n.b, false); return; } if (n.role === 'stick') { this.mf = this.ms = 0; this.run = false; this.home(); return; }
    if (n.role === 'dig') { this.atk = this.use = false; if (a.g.player) a.g.player.aimV = null; this.tapAt = null; return; } if (cancel || n.moved || !a.playing() || performance.now() - n.t > 420) return; this.tapAt = this.aim(n.x, n.y); this.tapT = 3; C.tapP = true; a.ui.hud.used('use');
  }
  tapAt: number[] = null; tapT = 0;
  /** 画面の位置から、見る向き(一人称のときだけ) */
  private aim(x: number, y: number): number[] {
    const a = this.app, r = a.r; if (settings().tMode !== 'tap' || a.view !== 0) return null; const m = r.IVP, nx = (x / innerWidth) * 2 - 1, ny = 1 - (y / innerHeight) * 2, q = (z: number) => { const w = m[3] * nx + m[7] * ny + m[11] * z + m[15]; return [(m[0] * nx + m[4] * ny + m[8] * z + m[12]) / w, (m[1] * nx + m[5] * ny + m[9] * z + m[13]) / w, (m[2] * nx + m[6] * ny + m[10] * z + m[14]) / w]; }, f = q(1), l = Math.hypot(f[0], f[1], f[2]); return [f[0] / l, f[1] / l, f[2] / l];
  }
  /** 長く押すと「使い続ける」もの */
  private holdItem(p: any): number { for (const h of [0, 1]) { const s = p.handStack(h); if (!s) continue; const d = ITEM[s.i]; if (['bow', 'crossbow', 'mori', 'spyglass'].includes(s.i) || d.use === 'horn') return 2; if (h === 0 && s.i === 'shield') return 2; if (d.food && (d.food.any || p.food < 20 || p.creative)) return h === 0 || !p.handStack(0) ? 1 : 0; if (s.i === 'potion') return 1; if (h === 0) break; } return 0; }
  /** 毎コマ */
  frame() {
    const a = this.app, p = a.g.player; if (!a.playing() || !p) { if (this.f.size && !this.edit) this.reset(); return; } this.refresh(); const now = performance.now();
    if (this.tapT > 0) { p.aimV = this.tapAt; } else if (p.aimV && ![...this.f.values()].some((n) => n.role === 'dig')) p.aimV = null;
    for (const n of this.f.values()) if ((n.role === 'free' && !n.moved && now - n.t > 260) || (n.role === 'maybe' && now - n.t > 420)) { const H = this.holdItem(p); if (n.role === 'maybe' && H !== 0) { this.startStick(n); continue; } n.role = 'dig'; n.r = H; if (H) this.use = true; else { this.atk = true; a.ctl.atkP++; } a.ui.vibrate(12); }
    let dg: F = null; for (const n of this.f.values()) if (n.role === 'dig') dg = n; if (dg) { if (dg.r) p.aimV = null; else { p.aimV = this.aim(dg.x, dg.y); if (!p.aimV) { /* 三人称は中央 */ } } }
    const sh = a.input.tSneak && a.input.dev === 'touch' && !p.flying && (p.eq[1]?.i === 'shield' || p.hand?.i === 'shield') && !this.holdItem({ ...p, handStack: (h: number) => (h ? null : p.hand?.i === 'shield' ? null : p.hand) }); if (sh) this.use = true; else if (this.shd) this.use = !!dg?.r || !!this.useB; this.shd = sh;
  }
  private shd = false; private useB = false;
  /** Controlのtickのあとで呼ぶ */
  tick() { if (this.tapT > 0 && --this.tapT === 0) { this.tapAt = null; } }
  private press(b: B, d: boolean) {
    const a = this.app, C = a.ctl, p = a.g.player; switch (b.id) {
      case 'jump': this.jump = d; if (d) { C.jumpP = true; a.ui.vibrate(8); } break; case 'sneak': if (this.flyMode || p.ride) { this.down = d; } else if (d) { a.input.tSneak = !a.input.tSneak; this.key = ''; a.ui.vibrate(8); } if (!d) this.down = false; break;
      case 'atk': this.atk = d; if (d) C.atkP++; break; case 'use': this.use = this.useB = d; if (d) C.useP++; break; default: if (d) { a.ui.vibrate(8); return; } if (b.id === 'inv') a.ui.openInv(); else if (b.id === 'pause') a.ui.pause(); else if (b.id === 'chat') a.ui.open('chat', { t: '' }); else if (b.id === 'map') a.ui.openMap(null); else if (b.id === 'view') a.cycleView(); }
  }
  reset() { for (const n of this.f.values()) n.b?.el.classList.remove('on'); this.f.clear(); this.mf = this.ms = 0; this.jump = this.down = this.run = this.atk = this.use = this.useB = false; this.home(); const p = this.app.g?.player; if (p) p.aimV = null; }
  setEdit(v: boolean) { this.edit = v; for (const id in this.btns) this.btns[id].el.style.display = ''; this.f.clear(); if (!v) { saveSettings(); this.layout(); } }
}
