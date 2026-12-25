// マスのある画面の土台。マウス・指・キーボードのどれでも同じことができる
import { Scr } from './ui';
import type { UI } from './ui';
import { btn, esc, h, setS, setT, fmtT } from './dom';
import { ITEM, POTIONS, Stack, copy, matches, maxOf, same, stackName } from '../item/items';
import { Recipe, RECIPES, findRecipe, remainder, special } from '../item/recipes';
import { Inv, sortInv } from '../item/inventory';
import { EN, enchName } from '../item/enchant';
import { FX } from '../item/effects';
import { Tool } from '../world/blocks';
import { shiny } from '../render/entityrender';
import { settings } from './settings';

/** 1つのマス */
export interface Sl {
  get(): Stack; set(s: Stack): void; ok?(s: Stack): boolean; lim?: number; out?: boolean; took?(s: Stack): void; can?(): boolean; grp: string; ghost?: string; inv?: Inv; i?: number;
  el?: HTMLElement; cv?: HTMLCanvasElement; n?: HTMLElement; d?: HTMLElement; k?: string; n0?: number;
}
const TOOL_JA: Record<number, string> = { [Tool.PICK]: '石や鉱石を掘る', [Tool.AXE]: '木を切る', [Tool.SHOVEL]: '土や砂を掘る', [Tool.HOE]: '畑をたがやす・草をかる' };
const LV_JA = ['', '木', '石・銅', '鉄', 'ダイヤ', '隕鉄'];
/** 物の説明 */
export function itemTip(s: Stack, g?: any): string {
  const d = s && ITEM[s.i]; if (!d) return ''; const o: string[] = [`<b${s.e || s.nm ? ' style="color:#ffe08a"' : ''}>${esc(stackName(s))}</b>`]; if (s.nm) o.push(`<span class="g">${esc(d.ja)}</span>`);
  if (s.e) for (const n in s.e) o.push(`<span class="${EN[n]?.curse ? 'r' : 'e'}">${esc(enchName(n, s.e[n]))}</span>` + (s.i === 'enchanted_book' && EN[n] ? ` <span class="g">${esc(EN[n].tip)}</span>` : ''));
  const po = /potion$|^tipped_arrow$/.test(s.i) ? POTIONS[s.x || 'water'] : null; if (po) for (const [n, t, a] of po.fx) o.push(`<span class="${FX[n]?.bad ? 'r' : 'b'}">${FX[n]?.ja}${a ? ' ' + (a + 1) : ''}${t > 1 ? ' ' + fmtT(s.i === 'tipped_arrow' ? t / 8 : t) : ''}</span>`);
  if (d.food && (d.food.h || d.food.fx)) o.push(`<span class="b">おなか +${d.food.h / 2}</span>` + (d.food.fx || []).map(([n, t, a, c]) => ` <span class="${FX[n]?.bad ? 'r' : 'b'}">${FX[n]?.ja}${a ? ' ' + (a + 1) : ''}${c < 1 ? '(ときどき)' : ''}</span>`).join(''));
  if (d.slot >= 0 && d.def) o.push(`<span class="b">守り +${d.def}${d.tough ? ` かたさ +${d.tough}` : ''}</span>`); if (d.dur && d.slot < 0 && (d.dmg > 1 || d.tool)) o.push(`<span class="b">攻撃 ${d.dmg} 速さ ${d.as}</span>`); if (d.tool && TOOL_JA[d.tool]) o.push(`<span class="g">${TOOL_JA[d.tool]}${d.tool === Tool.PICK && d.lvl ? `(${LV_JA[d.lvl]}の強さ)` : ''}</span>`);
  if (d.dur) o.push(`<span class="g">丈夫さ ${d.dur - (s.d || 0)} / ${d.dur}</span>`); if (typeof s.x === 'object' && s.x?.items) { const l = s.x.items.filter((q: Stack) => q); for (const q of l.slice(0, 5)) o.push(`<span class="g">${esc(stackName(q))} ×${q.n}</span>`); if (l.length > 5) o.push(`<span class="g">ほか${l.length - 5}種類</span>`); }
  if (s.i === 'written_book' && s.x?.by) o.push(`<span class="g">${esc(s.x.by)} 作</span>`); if (d.tip) o.push(`<span class="g">${esc(d.tip)}</span>`); if (d.fuel > 0 && !d.tip) o.push('<span class="g">燃料になる</span>'); if (g?.dbgTips) o.push(`<span class="g">${s.i}</span>`); return o.join('<br>');
}
export class Win extends Scr {
  sl: Sl[] = []; drag: { b: number; set: Sl[] } = null; swipe = false; private tp: any = null; private last: Sl = null; private lastT = 0; private lastPick: Sl = null; pan: HTMLElement; be: any = null; ent: any = null; at: number[] = null; body: HTMLElement; quietKeys = false; nd = 0;
  constructor(ui: UI, title = '', cls = '') {
    super(ui, 'dim'); this.pan = h('div.pan' + (cls ? '.' + cls : '')); if (title) this.pan.append(h('h2', title)); this.box.append(this.pan); this.pan.append(this.closeBtn()); const E = this.el;
    E.addEventListener('pointerdown', (e) => this.down(e)); E.addEventListener('pointermove', (e) => this.mv(e)); E.addEventListener('pointerup', (e) => this.up(e)); E.addEventListener('pointercancel', () => { clearTimeout(this.tp?.tm); this.tp = null; this.endDrag(false); }); E.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  get p() { return this.ui.app.g.player; } get g() { return this.ui.app.g; } get cur(): Stack { return this.ui.cur; } set cur(s: Stack) { this.ui.cur = s && s.n > 0 ? s : null; }
  add(...k: any[]) { this.pan.append(...k.filter((q) => q)); return this; }
  // ---------------- マスを作る ----------------
  slot(d: Sl, cls = ''): HTMLElement { const cv = document.createElement('canvas'), n = h('span.cnt'), du = h('div.dur', h('i')), el = h('div.sl.nav' + (cls ? '.' + cls : ''), cv, du, n); du.style.display = 'none'; d.el = el; d.cv = cv; d.n = n; d.d = du; d.k = '?'; const e: any = el; e._sl = d; e._act = (b: number, sh: boolean) => { this.ui.heldAt = 'fo'; if (sh) this.quick(d); else this.click(d, b); }; e._tip = () => { const s = d.get(); return this.cur ? '' : s ? itemTip(s, this.g) : ''; }; this.sl.push(d); this.paint(d); return el; }
  invSlot(v: Inv, i: number, grp: string, o: Partial<Sl> = {}, cls = ''): HTMLElement { return this.slot({ inv: v, i, grp, get: () => v.get(i), set: (s) => v.set(i, s), ok: v.ok ? (s) => v.ok(i, s) : undefined, ...o }, cls); }
  grid(v: Inv, a: number, b: number, grp: string, cols = 9): HTMLElement { const g = h('div.grid'); g.style.gridTemplateColumns = `repeat(${cols},3.4rem)`; for (let i = a; i < b; i++) g.append(this.invSlot(v, i, grp)); return g; }
  /** 自分の持ち物の部分 */
  mine(sort = true): HTMLElement { const hot = this.grid(this.p.bag, 0, 9, 'hot'); hot.classList.add('hotrow'); return h('div.mine', h('div.row.sp.ctr', { style: 'height:2.2rem' }, h('h3', { style: 'margin:0' }, '持ち物'), sort ? h('div.lnk.nav', { onclick: () => { this.sort(this.p.bag, 9, 36); } }, 'ならべる') : null), this.grid(this.p.bag, 9, 36, 'inv'), hot); }
  sort(v: Inv, a: number, b: number) { sortInv(v, a, b, (i) => ITEM[i]?.order ?? 9999); this.ui.snd('click'); this.sync(); }
  paint(d: Sl) {
    const s = d.get(), ic = this.ui.app.icons, k = s ? ic.key(s, this.g) + (shiny(s) ? '*' : '') : d.ghost ? '~' + d.ghost : ''; if (k !== d.k) { d.k = k; const q = d.cv; ic.draw(q, s || (d.ghost ? { i: d.ghost, n: 1 } : null), this.g); if (!s && d.ghost) q.classList.add('gh'); else q.classList.remove('gh'); d.el.classList.toggle('ench', shiny(s)); }
    setT(d.n, s && s.n > 1 ? String(s.n) : ''); const m = s && ITEM[s.i]?.dur, on = m && s.d > 0; setS(d.d, 'display', on ? '' : 'none'); if (on) { const u = 1 - s.d / m; setS(d.d.firstChild as any, 'width', Math.max(3, Math.round(u * 100)) + '%'); setS(d.d.firstChild as any, 'background', `hsl(${Math.round(u * 115)},80%,46%)`); }
  }
  sync() { for (const d of this.sl) this.paint(d); this.paintCur(); const f: any = this.ui.fo; if (f?._sl && f._tip && this.ui.tip.style.display !== 'none') { const t = f._tip(); if (!t) this.ui.hideTip(); } }
  paintCur() { const c = this.cur, H = this.ui.held; if (!c) { setS(H, 'display', 'none'); return; } setS(H, 'display', 'block'); const cv = H.firstChild as HTMLCanvasElement, k = this.ui.app.icons.key(c, this.g); if ((H as any)._k !== k) { (H as any)._k = k; this.ui.app.icons.draw(cv, c, this.g); } setT(H.lastChild as HTMLElement, c.n > 1 ? String(c.n) : ''); }
  // ---------------- 動かす ----------------
  private okTo(d: Sl, s: Stack) { return !d.out && (!d.ok || d.ok(s)); }
  private lim(d: Sl, s: Stack) { return Math.min(d.lim || 64, maxOf(s)); }
  moved(d: Sl) { this.p.invDirty = true; void d; }
  click(d: Sl, b = 0) {
    const c = this.cur, s = d.get(); if (d.can && !d.can()) { this.ui.snd('no', 0.4); return; } this.lastPick = null;
    if (d.out) { if (!s) return; if (c && (!same(c, s) || c.n + s.n > maxOf(c))) return; const t = copy(s); if (c) c.n += t.n; else this.cur = t; d.took?.(t); this.g.gotItem(t.i); this.after(d); return; }
    if (b === 0) {
      if (!c) { if (!s) return; this.cur = copy(s); d.set(null); this.lastPick = d; d.took?.(this.cur); }
      else if (!s) { if (!this.okTo(d, c)) { if (d.ok) this.ui.snd('no', 0.3); return; } const n = Math.min(c.n, this.lim(d, c)); d.set(copy(c, n)); c.n -= n; this.cur = c; }
      else if (same(s, c)) { if (!this.okTo(d, c)) { const n = Math.min(s.n, maxOf(c) - c.n); if (n <= 0) return; c.n += n; const t = copy(s, n); s.n -= n; d.set(s.n > 0 ? s : null); d.took?.(t); } else { const n = Math.min(c.n, this.lim(d, c) - s.n); if (n <= 0) return; s.n += n; c.n -= n; d.set(s); this.cur = c; } }
      else { if (!this.okTo(d, c) || c.n > this.lim(d, c)) return; d.set(copy(c)); this.cur = copy(s); d.took?.(this.cur); }
    } else {
      if (!c) { if (!s) return; const n = Math.ceil(s.n / 2); this.cur = copy(s, n); s.n -= n; d.set(s.n > 0 ? s : null); d.took?.(this.cur); }
      else if (!s || same(s, c)) { if (!this.okTo(d, c)) return; const have = s ? s.n : 0; if (have >= this.lim(d, c)) return; if (s) { s.n++; d.set(s); } else d.set(copy(c, 1)); c.n--; this.cur = c; }
      else { if (!this.okTo(d, c) || c.n > this.lim(d, c)) return; d.set(copy(c)); this.cur = copy(s); d.took?.(this.cur); }
    }
    this.after(d);
  }
  after(d: Sl) { this.ui.snd('slot', 0.35, 0.95 + Math.random() * 0.1); this.moved(d); this.sync(); this.ui.hideTip(); if (!this.cur && this.ui.fo && (this.ui.fo as any)._sl === d && !this.ui.touching() && !document.body.classList.contains('noring')) this.ui.setFocus(d.el); }
  /** まとめて移すときの行き先(先に入れたい順) */
  dest(d: Sl, s: Stack): Sl[] { const f = (g: string) => this.sl.filter((q) => q.grp === g); if (d.grp === 'hot') { const b = f('box'); return b.length ? b : f('inv'); } if (d.grp === 'inv') { const b = f('box'); return b.length ? b : f('hot'); } return [...f('hot').reverse(), ...f('inv').reverse()].sort((a, b) => (a.grp === b.grp ? 0 : a.grp === 'inv' ? -1 : 1)).reverse().filter((q) => q).sort((a, b) => (a.grp === 'hot' ? 0 : 1) - (b.grp === 'hot' ? 0 : 1) || a.i - b.i); }
  /** 入れる。残りの数を返す */
  putTo(s: Stack, l: Sl[], dry = false): number { let n = s.n; for (const pass of [0, 1]) for (const d of l) { if (n <= 0) return 0; const q = d.get(); if (!this.okTo(d, s)) continue; if (pass === 0) { if (!q || !same(q, s)) continue; const k = Math.min(n, this.lim(d, s) - q.n); if (k <= 0) continue; if (!dry) { q.n += k; d.set(q); } n -= k; } else { if (q) continue; const k = Math.min(n, this.lim(d, s)); if (!dry) d.set(copy(s, k)); n -= k; } } return n; }
  quick(d: Sl) {
    if (d.can && !d.can()) { this.ui.snd('no', 0.4); return; } const s = d.get(); if (!s) return; if (d.out) { const f = copy(s); let t = 0; for (let k = 0; k < 64; k++) { const q = d.get(); if (!q || !same({ ...q, n: 1 }, { ...f, n: 1 }) || t + q.n > Math.max(maxOf(f), f.n)) break; const c = copy(q), l = this.dest(d, c); if (this.putTo(c, l, true) > 0) break; this.putTo(c, l); t += c.n; d.took?.(c); } if (t) { this.g.gotItem(f.i); this.after(d); } else this.ui.snd('no', 0.3); return; }
    const l = this.dest(d, s).filter((q) => q !== d), r = this.putTo(s, l); if (r === s.n) return; const t = copy(s, s.n - r); if (r > 0) { s.n = r; d.set(s); } else d.set(null); d.took?.(t); this.after(d);
  }
  /** 同じ物を手に集める */
  collect() { const c = this.cur; if (!c) return; const mx = maxOf(c); for (const pass of [0, 1]) for (const d of this.sl) { if (c.n >= mx) break; if (d.out || (d.can && !d.can())) continue; const s = d.get(); if (!s || !same(s, c) || (pass === 0 && s.n >= mx)) continue; const n = Math.min(s.n, mx - c.n); c.n += n; s.n -= n; d.set(s.n > 0 ? s : null); d.took?.(copy(c, n)); } this.after(this.sl[0]); }
  /** 決まった手前の欄と入れかえる */
  swapHot(d: Sl, k: number, inv: Stack[] = this.p.inv) { if (d.can && !d.can()) return; const s = d.get(), o = inv[k]; if (d.inv === this.p.bag && d.i === k) return; if (d.out) { if (!s) return; if (o) { this.quick(d); return; } inv[k] = copy(s); d.took?.(s); this.g.gotItem(s.i); this.after(d); return; } if (o && (!this.okTo(d, o) || o.n > this.lim(d, o))) return; inv[k] = s; d.set(o); if (s) d.took?.(s); this.after(d); }
  dropCur(one = false) { const c = this.cur; if (!c) return; const n = one ? 1 : c.n; this.g.toss(this.p, copy(c, n)); c.n -= n; this.cur = c; this.p.swing(); this.sync(); }
  private endDrag(go: boolean) { const D = this.drag; this.drag = null; if (!D) return; for (const s of D.set) s.el.classList.remove('drag'); if (!go || !this.cur) return; const c = this.cur, each = D.b === 0 ? Math.max(1, Math.floor(c.n / D.set.length)) : 1; for (const d of D.set) { if (c.n <= 0) break; const q = d.get(); if (q && !same(q, c)) continue; const n = Math.min(each, c.n, this.lim(d, c) - (q ? q.n : 0)); if (n <= 0) continue; if (q) { q.n += n; d.set(q); } else d.set(copy(c, n)); c.n -= n; this.moved(d); } this.cur = c; this.after(D.set[0]); }
  private can(d: Sl) { const c = this.cur; if (!c || !this.okTo(d, c)) return false; const q = d.get(); return !q || (same(q, c) && q.n < this.lim(d, c)); }
  // ---------------- 指とマウス ----------------
  private slAt(e: PointerEvent): Sl { const t = (e.pointerType === 'mouse' ? e.target : document.elementFromPoint(e.clientX, e.clientY)) as HTMLElement; return (t?.closest?.('.sl') as any)?._sl || null; }
  private down(e: PointerEvent) {
    const u = this.ui; u.mx = e.clientX; u.my = e.clientY; u.heldAt = 'pt'; const d = this.slAt(e); if (!d) { if (e.target === this.el || e.target === this.box) { if (this.cur) { this.dropCur(e.button === 2); e.preventDefault(); } } return; } const now = performance.now();
    if (e.pointerType === 'mouse') { const b = e.button === 2 ? 2 : e.button === 0 ? 0 : -1; if (b < 0) { if (e.button === 1 && this.p.creative && !this.cur && d.get()) { this.cur = copy(d.get(), maxOf(d.get())); this.sync(); } return; } e.preventDefault(); if (e.shiftKey && !this.cur) { this.swipe = true; this.quick(d); return; } if (this.cur) { if (b === 0 && this.last === d && now - this.lastT < 300 && !d.out) { this.lastT = 0; this.collect(); return; } if (d.out) { this.click(d, b); return; } this.drag = { b, set: this.can(d) ? [d] : [] }; this.tp = { d, b }; if (this.drag.set.length) d.el.classList.add('drag'); } else { this.press(d, b); this.last = d; this.lastT = now; } return; }
    // 指
    this.tp = { d, x: e.clientX, y: e.clientY, mv: false, done: false, tm: setTimeout(() => { const T = this.tp; if (!T || T.mv) return; T.done = true; u.vibrate(18); if (d.out) this.quick(d); else this.press(d, 2); this.sync(); }, 360) };
  }
  /** マスを直接押した(品ぞろえの一覧などで上書きする) */
  press(d: Sl, b: number) { this.click(d, b); }
  private mv(e: PointerEvent) {
    const u = this.ui; u.mx = e.clientX; u.my = e.clientY; if (e.pointerType === 'mouse') { u.heldAt = 'pt'; if (this.swipe && e.buttons & 1 && e.shiftKey) { const d = this.slAt(e); if (d && d.get() && !d.out && d !== this.last) { this.last = d; this.quick(d); } } if (this.drag) { const d = this.slAt(e); if (d && !this.drag.set.includes(d) && this.can(d) && this.drag.set.length < this.cur.n) { this.drag.set.push(d); d.el.classList.add('drag'); } } return; }
    const T = this.tp; if (!T) return; if (!T.mv && Math.hypot(e.clientX - T.x, e.clientY - T.y) > 12) { T.mv = true; clearTimeout(T.tm); if (!T.done) { if (this.cur) { this.drag = { b: 0, set: this.can(T.d) ? [T.d] : [] }; this.drag.set[0]?.el.classList.add('drag'); } else if (T.d.get() && !T.d.out && T.d.grp !== 'pal') { this.click(T.d, 0); T.carry = true; } } else T.carry = !!this.cur; }
    if (this.drag) { const d = this.slAt(e); if (d && !this.drag.set.includes(d) && this.can(d) && this.drag.set.length < this.cur.n) { this.drag.set.push(d); d.el.classList.add('drag'); } }
  }
  private up(e: PointerEvent) {
    this.swipe = false; const T = this.tp; this.tp = null; if (e.pointerType === 'mouse') { if (this.drag) { if (this.drag.set.length > 1) this.endDrag(true); else { const b = this.drag.b; this.endDrag(false); if (T?.d) { this.click(T.d, b); this.last = T.d; this.lastT = performance.now(); } } } else if (this.cur && this.lastPick) { const d = this.slAt(e); if (d && d !== this.lastPick && performance.now() - this.lastT > 160) this.click(d, 0); } return; }
    if (!T) return; clearTimeout(T.tm); if (this.drag) { if (this.drag.set.length > 1) this.endDrag(true); else { const d = this.drag.set[0] || this.slAt(e); this.endDrag(false); const q = this.slAt(e) || d; if (q) this.click(q, 0); } return; }
    if (T.carry) { const d = this.slAt(e); if (d) { if (d !== T.d || T.mv) this.click(d, 0); } else { const t = document.elementFromPoint(e.clientX, e.clientY); if (t === this.el || t === this.box) this.dropCur(); } return; }
    if (T.done || T.mv) return; const now = performance.now(), d = T.d; if (!d.out && d.grp !== 'pal' && this.last === d && now - this.lastT < 330 && this.cur && this.wasPick === d) { this.lastT = 0; this.click(d, 0); this.quick(d); return; } const had = !!this.cur, s = d.get(); this.press(d, 0); this.wasPick = !had && this.cur ? d : null; this.last = d; this.lastT = now; if (s && !had) this.ui.showTip(itemTip(s, this.g), d.el, 1500);
  }
  private wasPick: Sl = null;
  outside() { /* downで落とす */ }
  key(c: string, shift: boolean, rep: boolean): boolean {
    const f: any = this.ui.fo, d: Sl = f?._sl, K = settings().keys; if (rep) return false; for (let k = 0; k < 9; k++) if (c === 'Digit' + (k + 1) || c === 'Numpad' + (k + 1)) { if (d && d.grp !== 'pal') { this.swapHot(d, k); return true; } return false; }
    if (K.drop.includes(c)) { if (this.cur) { this.dropCur(!shift); return true; } if (d && !d.out && d.grp !== 'pal' && (!d.can || d.can())) { const s = d.get(); if (s) { const n = shift ? s.n : 1; this.g.toss(this.p, copy(s, n)); s.n -= n; d.set(s.n > 0 ? s : null); d.took?.(copy(s, n)); this.p.swing(); this.after(d); } return true; } return false; }
    if (K.swap.includes(c) && d && d.grp !== 'pal' && !d.out) { const o = this.p.eq[1], s = d.get(); if (!d.can || d.can()) if (!o || this.okTo(d, o)) { this.p.eq[1] = s; d.set(o); this.after(d); } return true; }
    if (c === 'KeyT' && d) { this.quick(d); return true; } if (c === 'KeyC' && this.cur) { this.collect(); return true; } return false;
  }
  tick() { if (this.at) { const p = this.p, w = this.g.world; if (Math.hypot(p.x - this.at[0] - 0.5, p.ey - this.at[1] - 0.5, p.z - this.at[2] - 0.5) > 8.5 || (this.be && w.be(this.at[0], this.at[1], this.at[2]) !== this.be) || p.hp <= 0) { this.ui.close(this); return; } } if (this.ent && (this.ent.dead || this.ent.hp <= 0 || this.ent.dist(this.p) > 9)) { this.ui.close(this); return; } this.sync(); }
  opened() { this.g.openBE = null; this.sync(); }
  closed() { this.endDrag(false); clearTimeout(this.tp?.tm); if (this.cur) { this.p.give(this.cur); this.cur = null; } this.ui.held.style.display = 'none'; this.p.invDirty = true; }
  /** 置いてある物を持ち物へ返す */
  giveBack(a: Stack[]) { for (let i = 0; i < a.length; i++) if (a[i]) { this.p.give(a[i]); a[i] = null; } }
}
// ================================ クラフト ================================
export class Craft {
  a: Stack[]; out: Stack = null; rec: Recipe = null; private sig = '?';
  constructor(public win: Win, public w: number, public hh = w) { this.a = new Array(w * hh).fill(null); }
  update() { this.rec = findRecipe(this.a, this.w); this.out = this.rec ? copy(this.rec.out) : special(this.a); }
  slots(): HTMLElement { const g = h('div.grid'); g.style.gridTemplateColumns = `repeat(${this.w},3.4rem)`; this.a.forEach((_, i) => g.append(this.win.slot({ grp: 'craft', get: () => this.a[i], set: (s) => { this.a[i] = s && s.n > 0 ? s : null; this.update(); } }))); return g; }
  outSlot(): HTMLElement { return this.win.slot({ grp: 'out', out: true, get: () => this.out, set: () => {}, took: (s) => this.took(s) }, 'big'); }
  private took(s: Stack) { const r = this.rec, p = this.win.p; for (let i = 0; i < this.a.length; i++) { const q = this.a[i]; if (!q) continue; const rem = remainder(r, q.i); q.n--; if (q.n <= 0) this.a[i] = rem ? { i: rem, n: 1 } : null; else if (rem) p.give({ i: rem, n: 1 }); } p.stat('crafted', s.n); this.win.ui.snd('craft', 0.5); this.update(); }
}
/** 作れるかどうかを数える */
export type Counts = Map<string, number>;
export function countsOf(p: any): Counts { const m: Counts = new Map(); for (const s of [...p.inv, p.eq[1]]) if (s && !s.e && !(s.d > 0)) { const k = s.i === 'linger_potion' ? s.i + ':' + s.x : s.i; m.set(k, (m.get(k) || 0) + s.n); } return m; }
const ingOk = (r: Recipe, q: string, i: string) => { const [n, x] = i.split(':'); return matches(q, n) && (n !== 'linger_potion' || !r.keep || r.keep === x); };
/** どの材料をいくつ使うか。足りなければnull */
export function plan(r: Recipe, c: Counts, times = 1): Counts { const left: Counts = new Map(c), use: Counts = new Map(), need = r.ing.filter((q) => q); const ex = need.filter((q) => ITEM[q]), tg = need.filter((q) => !ITEM[q]); for (const q of [...ex, ...tg]) { let n = times; while (n > 0) { let b = '', bn = 0; if (ITEM[q] && !r.keep && left.get(q) > 0) { b = q; bn = left.get(q); } else for (const [i, v] of left) if (v > bn && ingOk(r, q, i)) { b = i; bn = v; } if (!b) return null; const k = Math.min(n, bn); left.set(b, bn - k); use.set(b, (use.get(b) || 0) + k); n -= k; } } return use; }
export function maxTimes(r: Recipe, c: Counts): number { let lo = 0, hi = Math.max(1, Math.floor(64 / r.out.n)); while (lo < hi) { const m = (lo + hi + 1) >> 1; if (plan(r, c, m)) lo = m; else hi = m - 1; } return lo; }
export function craftNow(p: any, r: Recipe, times: number): boolean { const u = plan(r, countsOf(p), times); if (!u) return false; const back: string[] = []; for (const [k, n0] of u) { let n = n0; const [i, x] = k.split(':'); const rem = remainder(r, i); if (rem) for (let q = 0; q < n0; q++) back.push(rem); for (let j = 0; j <= 36 && n > 0; j++) { const s: Stack = j < 36 ? p.inv[j] : p.eq[1]; if (!s || s.i !== i || s.e || s.d > 0 || (x && s.x !== x)) continue; const t = Math.min(n, s.n); s.n -= t; n -= t; if (s.n <= 0) { if (j < 36) p.inv[j] = null; else p.eq[1] = null; } } } let left = r.out.n * times; const mx = maxOf(r.out); while (left > 0) { const k = Math.min(mx, left); p.give(copy(r.out, k)); left -= k; } for (const b of back) p.give({ i: b, n: 1 }); p.stat('crafted', r.out.n * times); p.invDirty = true; return true; }
/** 出来上がる物ごとにまとめたレシピ */
export interface Made { k: string; out: Stack; rs: Recipe[]; g: string }
let made: Made[] = null;
export function madeList(): Made[] { if (made) return made; const m = new Map<string, Made>(); for (const r of RECIPES) { const k = r.out.i + (r.out.x ? ':' + JSON.stringify(r.out.x) : '') + (r.out.e ? JSON.stringify(r.out.e) : ''); let q = m.get(k); if (!q) m.set(k, (q = { k, out: r.out, rs: [], g: ITEM[r.out.i].group })); q.rs.push(r); } return (made = [...m.values()].sort((a, b) => ITEM[a.out.i].order - ITEM[b.out.i].order)); }
export const fits = (r: Recipe, w: number) => (r.less ? r.ing.length <= w * w : r.w <= w && r.h <= w);
void btn;
