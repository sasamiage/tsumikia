// 画面の重なりを管理する。キーボードだけでも全部の画面を動かせるようにする
import { Hud } from './hud';
import { Touch } from './touch';
import { NATIVE, keyName, settings } from './settings';
import { h, VGrid } from './dom';
import { ITEM, Stack } from '../item/items';

export class Scr {
  el: HTMLElement; box: HTMLElement; kind = ''; pauses = false; hideHud = false; letters = true; arg: any = null;
  constructor(public ui: UI, cls = 'dim') { this.box = h('div.fit'); this.el = h('div.scr' + (cls ? '.' + cls : ''), this.box); this.el.addEventListener('pointerdown', (e) => { if (e.target === this.el) this.outside(e); }); }
  opened() {} closed() {} tick() {} frame(dt: number) {} outside(e: PointerEvent) {} resized() {}
  key(c: string, shift: boolean, rep: boolean): boolean { return false; }
  typing(c: string, e: KeyboardEvent): boolean { return false; }
  first(): HTMLElement { return this.el.querySelector('.nav'); }
  back() { this.ui.close(this); }
  /** 画面に入りきるように縮める */
  fit() { const b = this.box; b.style.transform = ''; const k = Math.min(1, (innerHeight - 4) / Math.max(1, b.offsetHeight), (innerWidth - 6) / Math.max(1, b.offsetWidth)); b.style.transform = k < 0.999 ? `scale(${k})` : ''; this.el.classList.toggle('edge', k < 0.999 || b.offsetHeight > innerHeight - 24 || b.offsetWidth > innerWidth - 24); }
  closeBtn() { return h('div.x', { onclick: () => { this.ui.snd('click'); this.back(); } }, '✕'); }
}
export class UI {
  root = h('div', { id: 'scr' }); hud: Hud; touch: Touch; stack: Scr[] = []; tip = h('div', { id: 'tip' }); held = h('div', { id: 'held' }, document.createElement('canvas'), h('span.cnt')); loadEl: HTMLElement; fo: HTMLElement = null; hidden = false; tipT: any = 0; cur: Stack = null; heldAt = 'fo'; mx = 0; my = 0; private lastDev = ''; factory: Record<string, (a: any) => Scr> = {}; loading_ = false;
  constructor(public app: any) {
    const D = document.body, t = h('div', { id: 'touch' }); this.hud = new Hud(this); D.append(this.hud.ov, t, this.hud.el); /* 手持ち欄を指でえらべるよう、指の操作面はHUDの下 */ this.touch = new Touch(app, t); D.append(this.root, this.held, this.tip); this.loadEl = h('div', { id: 'load' }, h('div.cub', h('i'), h('i'), h('i')), h('p'), h('div.bar', h('i')), h('small')); D.append(this.loadEl); (globalThis as any).__uis = (n: string) => this.snd(n);
    addEventListener('resize', () => this.resize()); this.resize(); for (const n of ['focusin', 'focusout']) this.root.addEventListener(n, () => setTimeout(() => this.lift(), 60));
    const vv = (globalThis as any).visualViewport; if (vv) for (const n of ['resize', 'scroll']) vv.addEventListener(n, () => this.lift());
    this.root.addEventListener('pointerover', (e) => { if (e.pointerType !== 'mouse') return; const n = (e.target as HTMLElement).closest?.('.nav') as HTMLElement; if (n && n !== this.fo) this.setFocus(n, false); });
    this.root.addEventListener('pointerdown', (e) => { app.gesture(); if (e.pointerType === 'mouse') app.input.dev !== 'kb' && app.input.setDev('kb'); else app.input.setDev('touch'); document.body.classList.add('noring'); this.setFocus((e.target as HTMLElement).closest?.('.nav') as HTMLElement, false); });
  }
  get top(): Scr { return this.stack[this.stack.length - 1] || null; }
  private imeH = 0; private lifted = 0;
  /** (APK)画面のキーボードが出て、下から h(px) がかくれた。ブラウザは visualViewport で分かる */
  ime(h: number) { this.imeH = h; this.lift(); }
  /** キーボードなどにかくれずに見えている下のはし */
  private seen(): number { const v = (globalThis as any).visualViewport; return v && innerHeight - v.height > 50 ? v.offsetTop + v.height : innerHeight - this.imeH; }
  /** 打っている欄が見えるように、画面を持ち上げる */
  private lift() { const R = this.root, t = document.activeElement as HTMLElement; let y = 0; const b = this.seen(); if (innerHeight - b > 50 && t && /^(INPUT|TEXTAREA)$/.test(t.tagName) && (t as any).type !== 'range' && R.contains(t)) { const r = t.getBoundingClientRect(), o = this.lifted; y = Math.max(0, Math.min(r.bottom + o - (b - 10), Math.max(0, r.top + o - 6))); } if (y === this.lifted) return; this.lifted = y; R.style.transform = y ? `translateY(${-y}px)` : ''; }
  resize() { const W = innerWidth, H = innerHeight, S = settings(), p = W < H, u = (p ? Math.min(W / 392, H / 690) : Math.min(W / 640, H / 360)) * S.ui; document.documentElement.style.fontSize = Math.max(6.5, Math.min(26, u * 10)).toFixed(2) + 'px'; this.touch?.layout(); for (const s of this.stack) { s.fit(); s.resized(); } }
  snd(n: string, v = 0.5, p = 1) { this.app.audio?.ui(n, v, p); }
  touching(): boolean { return this.app.input?.dev === 'touch'; }
  devChanged(d: string) { document.body.classList.toggle('touchui', d === 'touch'); document.body.classList.toggle('notouch', d !== 'touch'); if (d !== 'touch') document.body.classList.toggle('noring', false); this.hud.drawGuide(); if (this.top && d !== 'touch' && !this.fo) this.setFocus(this.top.first()); this.lastDev = d; }
  // ---------------- 開く・閉じる ----------------
  push(s: Scr) { const a = this.app; this.top?.el.classList.add('under'); this.hideTip(); s.arg ??= null; this.stack.push(s); document.body.classList.add('scron'); this.root.appendChild(s.el); a.input.release(); a.input.unlock(); this.touch.reset(); this.setFocus(null); s.opened(); s.fit(); requestAnimationFrame(() => { if (this.top === s) { s.fit(); s.resized(); if (!this.fo && a.input.dev !== 'touch') this.setFocus(s.first()); } }); return s; }
  close(s = this.top) { if (!s) return; const i = this.stack.indexOf(s); if (i < 0) return; this.stack.splice(i, 1); document.body.classList.toggle('scron', this.stack.length > 0); this.top?.el.classList.remove('under'); this.hideTip(); (document.activeElement as any)?.blur?.(); s.closed(); s.el.remove(); this.setFocus(null); const a = this.app; a.input.release(); if (!this.stack.length) { this.held.style.display = 'none'; if (a.playing() && a.input.dev === 'kb' && a.usedMouse) a.input.lock(); } else if (a.input.dev !== 'touch') this.setFocus(this.top.first()); }
  closeAll() { while (this.stack.length) this.close(); }
  open(kind: string, arg: any = null): Scr { const f = this.factory[kind]; if (!f) { console.warn('画面がない: ' + kind); return null; } if (this.top?.kind === kind && kind !== 'ask') return this.top; const s = f(arg); if (!s) return null; s.kind = kind; s.arg = arg; return this.push(s); }
  openInv() { const p = this.app.g.player; if (!p || p.hp <= 0) return; if (p.spectator) return; if (p.ride?.type === 'uma' || p.ride?.type === 'roba') { if (p.ride.tamed) { this.open('horse', { m: p.ride }); return; } } if (p.ride?.bag && p.ride.type === 'boat') { this.open('entity', { e: p.ride }); return; } this.open(p.creative ? 'creative' : 'inv'); this.hud.learned('inv'); }
  openMap(s: Stack) { this.open('map', { s }); }
  pause() { if (!this.top) this.open('pause'); }
  /** 戻るボタン(Androidの戻る・Esc) */
  back() { const t = this.top; if (this.loading_) return; if (t) t.back(); else if (this.app.playing()) this.pause(); }
  screenIs(k: string) { return this.stack.some((s) => s.kind === k); }
  // ---------------- 選んでいるもの ----------------
  setFocus(e: HTMLElement, ring = true) { if (this.fo && this.fo !== e) this.fo.classList.remove('f'); this.fo = e; if (!e) { this.hideTip(); return; } e.classList.add('f'); if (ring) { document.body.classList.remove('noring'); e.scrollIntoView?.({ block: 'nearest', inline: 'nearest' }); } (e as any)._foc?.(ring); const t = (e as any)._tip; if (t) { const s = typeof t === 'function' ? t() : t; if (s) this.showTip(s, e); else this.hideTip(); } else this.hideTip(); }
  private cands(): HTMLElement[] { return ([...this.top.el.querySelectorAll('.nav')] as HTMLElement[]).filter((e) => e.offsetParent !== null && !e.classList.contains('hide')); }
  move(dx: number, dy: number): boolean {
    if (!this.top) return false; let c = this.fo; if (!c || !c.isConnected) { this.setFocus(this.top.first()); return true; } const vg: VGrid<any> = (c as any)._vg; if (vg && c !== vg.el) { const n = vg.go((c as any)._vi, dx, dy); if (n) { this.setFocus(n); return true; } } const l = this.cands(), a = c.getBoundingClientRect(), vb = vg ? vg.el.getBoundingClientRect() : null; let b: HTMLElement = null, bs = 1e9;
    for (const e of l) { if (e === c || (vg && (e as any)._vg === vg)) continue; const r = e.getBoundingClientRect(); if (!r.width) continue; const ev: VGrid<any> = (e as any)._vg; if (ev) { const v = ev.el.getBoundingClientRect(); if (r.bottom > v.bottom + 4 || r.top < v.top - 4) continue; } let m = 0, o = 0; const A = vb && (dy !== 0) ? { left: a.left, right: a.right, top: Math.max(a.top, vb.top), bottom: Math.min(a.bottom, vb.bottom) } : a, cx = (r.left + r.right) / 2, cy = (r.top + r.bottom) / 2, ax = (A.left + A.right) / 2, ay = (A.top + A.bottom) / 2; if (dx) { if ((cx - ax) * dx <= 2 || (dx > 0 ? r.left < A.right - 6 && cx - ax < 12 : r.right > A.left + 6 && ax - cx < 12)) continue; m = Math.max(0, dx > 0 ? r.left - A.right : A.left - r.right); o = Math.max(0, r.top - A.bottom + 2, A.top - r.bottom + 2) * 3 + Math.abs(cy - ay) * 0.25; } else { if ((cy - ay) * dy <= 2 || (dy > 0 ? r.top < A.bottom - 6 && cy - ay < 12 : r.bottom > A.top + 6 && ay - cy < 12)) continue; m = Math.max(0, dy > 0 ? r.top - A.bottom : A.top - r.bottom); o = Math.max(0, r.left - A.right + 2, A.left - r.right + 2) * 3 + Math.abs(cx - ax) * 0.25; } const s = m + o; if (s < bs) { bs = s; b = e; } }
    if (b) { this.setFocus(b); return true; } return false;
  }
  seq(d: number) { const l = this.cands().filter((e) => !(e as any)._vg || (e as any)._vi === undefined || (e as any)._vi === 0 || e === this.fo); if (!l.length) return; const i = l.indexOf(this.fo); this.setFocus(l[(i + d + l.length) % l.length]); }
  /** 決定 */
  act(shift = false, right = false) { const e: any = this.fo; if (!e || !e.isConnected) return; if (e._act) { e._act(right ? 2 : 0, shift); return; } if (e.tagName === 'INPUT' || e.tagName === 'TEXTAREA') { e.focus(); return; } e.click(); }
  key(c: string, shift: boolean, rep: boolean) {
    const s = this.top; if (!s || this.loading_) return; if (s.key(c, shift, rep)) return; const L = s.letters, K = settings().keys;
    const dir: Record<string, [number, number]> = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }; if (L) { dir.KeyW = [0, -1]; dir.KeyS = [0, 1]; dir.KeyA = [-1, 0]; dir.KeyD = [1, 0]; }
    if (dir[c]) { const [x, y] = dir[c], f: any = this.fo; if (x && f?._adj && f.classList.contains('sld')) { f._adj(x); return; } if (this.move(x, y)) this.snd('tick', 0.25); return; } if (rep) { if (c === 'PageUp' || c === 'PageDown') this.scrollBy((c === 'PageDown' ? 1 : -1) * innerHeight * 0.5); return; }
    if (c === 'Escape' || (L && K.inv.includes(c) && c !== 'Tab')) { this.snd('click'); s.back(); return; } if (c === 'Backspace' && L) { if ((this.fo as any)?._act) this.act(false, true); else { this.snd('click'); s.back(); } return; } if (c === 'Tab') { this.seq(shift ? -1 : 1); return; } if (c === 'Enter' || c === 'NumpadEnter' || c === 'Space' || (L && K.atk.includes(c))) { this.act(shift); return; } if (L && (c === 'KeyR' || K.use.includes(c))) { this.act(shift, true); return; } if (c === 'PageUp' || c === 'PageDown') this.scrollBy((c === 'PageDown' ? 1 : -1) * innerHeight * 0.5);
  }
  scrollBy(d: number) { if (!d || !this.top) return; let e = this.fo as HTMLElement; while (e && e !== this.top.el && !(e.scrollHeight > e.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(e).overflowY))) e = e.parentElement; if (!e || e === this.top.el) e = this.top.el.querySelector('.list,.vg'); if (e) e.scrollTop += d; }
  /** 文字を入力しているときのキー。trueなら打ちこまない */
  typing(c: string, e: KeyboardEvent): boolean { const s = this.top, t = document.activeElement as HTMLElement; if (s?.typing(c, e)) return true; if (c === 'Escape') { t.blur(); this.setFocus(t); return true; } if (c === 'Tab') { t.blur(); this.seq(e.shiftKey ? -1 : 1); return true; } if (t.tagName === 'INPUT' && (c === 'Enter' || c === 'NumpadEnter')) { t.blur(); this.setFocus(t); return true; } if (t.tagName === 'INPUT' && (c === 'ArrowUp' || c === 'ArrowDown')) { t.blur(); this.setFocus(t); this.move(0, c === 'ArrowDown' ? 1 : -1); return true; } return false; }
  // ---------------- 説明 ----------------
  showTip(html: string, at: HTMLElement, ms = 0) { const t = this.tip; t.innerHTML = html; t.style.display = 'block'; const r = at.getBoundingClientRect(), w = t.offsetWidth, hh = t.offsetHeight; let x = r.right + 8, y = r.top - 4; if (x + w > innerWidth - 4) x = r.left - w - 8; if (x < 4) x = Math.max(4, Math.min(innerWidth - w - 4, r.left)); if (y + hh > innerHeight - 4) y = innerHeight - hh - 4; if (this.touching()) { x = Math.max(4, Math.min(innerWidth - w - 4, (r.left + r.right) / 2 - w / 2)); y = r.top - hh - r.height * 1.3; if (y < 2) y = r.bottom + r.height * 0.4; if (y + hh > innerHeight - 2) y = 2; } t.style.left = Math.max(2, x) + 'px'; t.style.top = Math.max(2, y) + 'px'; clearTimeout(this.tipT); if (ms) this.tipT = setTimeout(() => this.hideTip(), ms); }
  hideTip() { this.tip.style.display = 'none'; clearTimeout(this.tipT); }
  // ---------------- ゲームから呼ばれるもの ----------------
  title(a: string, b: string) { this.hud.title(a, b); } place(n: string, first: boolean) { this.hud.place(n, first); if (first) this.app.audio?.ui('discover', 0.35, 1.3); } toast(t: string) { this.hud.toast(t); } chat(t: string, c?: string) { this.hud.chat(t, c); this.app.log.push(t); if (this.app.log.length > 200) this.app.log.shift(); }
  vibrate(ms: number) { if (!settings().vib) return; try { if (NATIVE?.vibrate) NATIVE.vibrate(Math.round(ms)); else if (this.touching()) navigator.vibrate?.(ms); } catch { /* なくてもよい */ } }
  award(a: any) { this.hud.award(a); this.snd('award', 0.7); this.chat(`実績「${a.ja}」をたっせいした`, '#ffe08a'); } hurt(n: number, k: string) { this.hud.onHurt(n, k); if (this.top?.kind === 'inv' || this.top?.kind === 'creative') return; } totem() { this.app.totemT = 1; }
  recipes(n: number, i: string) { if (n && this.app.g.level.age > 40) { const r = this.app; r.newRec = (r.newRec || 0) + n; clearTimeout(r.recT); r.recT = setTimeout(() => { if (r.newRec) this.hud.toast(`${ITEM[i]?.ja || ''} で作れる物が増えた(${this.touching() ? '「…」' : keyName(settings().keys.inv[0])})`); r.newRec = 0; }, 900); } }
  died(p: any, t: string) { this.closeAll(); this.open('death', { p, t }); } ending() { this.app.endingSoon = true; }
  loading(k: number, t: string) { const e = this.loadEl; if (k < 0) { this.loading_ = false; e.classList.remove('on'); return; } if (!this.loading_) { this.loading_ = true; e.classList.add('on'); this.closeAll(); (e.children[3] as HTMLElement).textContent = TIPS[Math.floor(Math.random() * TIPS.length)]; } if (t) e.children[1].textContent = t; ((e.children[2] as HTMLElement).firstChild as HTMLElement).style.width = Math.round(k * 100) + '%'; }
  ask(t: string, f: () => void, ok = 'はい', no = 'やめる') { const s = this.factory.ask({ t, f, ok, no }); s.kind = 'ask'; this.push(s); }
  prompt(t: string, v: string, f: (t: string) => void) { const s = this.factory.prompt({ t, v, f }); s.kind = 'prompt'; this.push(s); }
  /** 時間のかかる処理のあいだの表示(空文字で消す) */
  busy(t: string) { const e = this.loadEl; if (!t) { if (!this.loading_) e.classList.remove('on'); return; } e.classList.add('on'); e.children[1].textContent = t; (e.children[3] as HTMLElement).textContent = ''; }
  nowPlaying(i: string) { this.hud.toast('♪ ' + (ITEM[i]?.x || ITEM[i]?.ja)); }
  frame(dt: number) { this.top?.frame(dt); if (this.cur && this.held.style.display !== 'none') { let x = this.mx, y = this.my; if (this.heldAt === 'fo' && this.fo) { const r = this.fo.getBoundingClientRect(); x = r.left + r.width * 0.72; y = r.top + r.height * 0.3; } this.held.style.left = x + 'px'; this.held.style.top = y + 'px'; } }
}
export const TIPS = ['木の幹をたたき続けると原木が手に入る。まずは作業台を作ろう。', '夜は敵が出る。灯りのある家で寝床に入れば、朝までとばせる。', 'しゃがむと、足場のふちから落ちなくなる。', '地下深くにはダイヤモンドが眠っている。溶岩に気をつけて。', 'ドングリ族とは、ヒスイで取引ができる。', '桜の丘、竹林、温泉…歩いてみると景色が変わる。', 'カッパはきゅうりではなく、水辺で静かにすると仲良くなれるらしい。', '灼熱界の門は、黒曜石のわくに火をつけると開く。', '星の瞳は、星見の神殿のある方角へ飛んでいく。', '雷石の粉で回路を作れば、自動ドアや収穫機も作れる。', '落とした持ち物は5分で消える。急いで取りに戻ろう。', '竜宮は海の底に。息つぎの用意を忘れずに。', '甘酒を勾玉の祭壇にお供えすると、大蛇がめざめる。', '黒い煙が出たら爆だけ(爆発キノコ)が近い。はなれて弓でねらおう。', '花火と天狗の翼があれば、空を飛んで旅ができる。', 'お腹がいっぱいだと体力がどんどん回復する。', '看板や本には好きな言葉を書ける。', '雪山の新雪は、踏むと沈んでしまう。革のくつをはけば上を歩ける。'];
