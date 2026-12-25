// DOMの小さな道具
export function h(sel: string, p?: any, ...kids: any[]): HTMLElement {
  const m = sel.split('.'), e = document.createElement(m[0] || 'div'); if (m.length > 1) e.className = m.slice(1).join(' ');
  if (p && (typeof p !== 'object' || p instanceof Node || Array.isArray(p))) { kids.unshift(p); p = null; }
  if (p) for (const k in p) { const v = p[k]; if (k.startsWith('on')) (e as any)[k.toLowerCase()] = v; else if (k === 'style') e.style.cssText = v; else if (k in e && k !== 'list') (e as any)[k] = v; else e.setAttribute(k, v); }
  const add = (k: any) => { if (k === null || k === undefined || k === false) return; if (Array.isArray(k)) k.forEach(add); else e.append(k instanceof Node ? k : String(k)); }; kids.forEach(add); return e;
}
export const setT = (e: HTMLElement, t: string) => { if ((e as any)._t !== t) { (e as any)._t = t; e.textContent = t; } };
export const setS = (e: HTMLElement, k: string, v: string) => { const o = ((e as any)._s ||= {}); if (o[k] !== v) { o[k] = v; (e.style as any)[k] = v; } };
/** 押すボタン */
export function btn(t: string | Node, f: (e?: any) => void, cls = ''): HTMLElement { const b = h('div.btn.nav' + (cls ? '.' + cls.replace(/ /g, '.') : ''), t as any); (b as any)._f = f; b.onclick = (e) => { if (!b.classList.contains('off')) { (globalThis as any).__uis?.('click'); f(e); } }; return b; }
/** つまみ */
export function slider(ja: string, lo: number, hi: number, st: number, get: () => number, set: (v: number) => void, fmt: (v: number) => string = (v) => String(v)): HTMLElement {
  const i = h('i'), s = h('span'), e = h('div.sld.nav', i, s), up = () => { const v = get(); i.style.width = ((v - lo) / (hi - lo)) * 100 + '%'; s.textContent = ja + ': ' + fmt(v); }; const put = (v: number) => { v = Math.max(lo, Math.min(hi, Math.round(v / st) * st)); v = Math.round(v * 1000) / 1000; if (v !== get()) { set(v); up(); } }; (e as any)._adj = (d: number) => put(get() + d * (hi - lo > st * 25 ? st * Math.max(1, Math.round((hi - lo) / st / 20)) : st)); (e as any)._up = up; const mv = (x: number) => { const r = e.getBoundingClientRect(); put(lo + ((x - r.left) / r.width) * (hi - lo)); };
  e.onpointerdown = (ev) => { e.setPointerCapture(ev.pointerId); mv(ev.clientX); e.onpointermove = (q) => mv(q.clientX); }; e.onpointerup = e.onpointercancel = () => { e.onpointermove = null; }; up(); return e;
}
/** 押すたびに次へ変わるボタン */
export function cycle(ja: string, opts: [any, string][], get: () => any, set: (v: any) => void, cls = ''): HTMLElement { const b = btn('', () => go(1), cls), up = () => { const o = opts.find((q) => q[0] === get()) || opts[0]; b.textContent = ja + ': ' + o[1]; }; const go = (d: number) => { const i = opts.findIndex((q) => q[0] === get()); set(opts[(i + d + opts.length) % opts.length][0]); up(); }; (b as any)._adj = go; (b as any)._up = up; up(); return b; }
export const toggle = (ja: string, get: () => boolean, set: (v: boolean) => void, cls = '') => cycle(ja, [[true, 'オン'], [false, 'オフ']], get, set, cls);
/** 見えている所だけ作る、たくさんのマスの一覧 */
export class VGrid<T> {
  el: HTMLElement; inn: HTMLElement; items: T[] = []; cols = 1; cells = new Map<number, HTMLElement>(); private raf = 0;
  constructor(public cell: number, public make: (t: T, i: number) => HTMLElement, public gap = 0.15, cls = '') { this.inn = h('div.in'); this.el = h('div.vg' + (cls ? '.' + cls : ''), this.inn); this.el.addEventListener('scroll', () => this.draw(), { passive: true }); (this.el as any)._vg = this; new ResizeObserver(() => this.layout()).observe(this.el); }
  get R() { return parseFloat(getComputedStyle(document.documentElement).fontSize) || 10; }
  set(l: T[], keep = false) { this.items = l; if (!keep) this.el.scrollTop = 0; for (const e of this.cells.values()) e.remove(); this.cells.clear(); this.layout(); }
  layout() { const p = (this.cell + this.gap) * this.R, w = this.el.clientWidth; if (!w) return; const c = Math.max(1, Math.floor((w + this.gap * this.R) / p)); if (c !== this.cols) { this.cols = c; for (const e of this.cells.values()) e.remove(); this.cells.clear(); } this.inn.style.height = Math.ceil(this.items.length / this.cols) * p + 'px'; this.inn.style.marginLeft = Math.max(0, Math.floor((w - (this.cols * p - this.gap * this.R)) / 2)) + 'px'; this.draw(); }
  draw() { const p = (this.cell + this.gap) * this.R, H = this.el.clientHeight; if (!H) return; const a = Math.max(0, Math.floor(this.el.scrollTop / p) - 1) * this.cols, b = Math.min(this.items.length, (Math.ceil((this.el.scrollTop + H) / p) + 1) * this.cols); for (const [i, e] of this.cells) if (i < a || i >= b) { if (e.classList.contains('f')) continue; e.remove(); this.cells.delete(i); } for (let i = a; i < b; i++) if (!this.cells.has(i)) { const e = this.make(this.items[i], i); e.style.left = (i % this.cols) * p + 'px'; e.style.top = Math.floor(i / this.cols) * p + 'px'; (e as any)._vi = i; (e as any)._vg = this; this.inn.appendChild(e); this.cells.set(i, e); } }
  /** 全部の見た目を作り直す(位置はそのまま) */
  redo() { const y = this.el.scrollTop, f = [...this.cells].find(([, e]) => e.classList.contains('f'))?.[0]; for (const e of this.cells.values()) e.remove(); this.cells.clear(); this.layout(); this.el.scrollTop = y; if (f !== undefined) this.at(f)?.classList.add('f'); }
  at(i: number): HTMLElement { if (i < 0 || i >= this.items.length) return null; const p = (this.cell + this.gap) * this.R, y = Math.floor(i / this.cols) * p, H = this.el.clientHeight; if (y < this.el.scrollTop) this.el.scrollTop = y; else if (y + p > this.el.scrollTop + H) this.el.scrollTop = y + p - H; this.draw(); return this.cells.get(i) || null; }
  /** 矢印での移動。外へ出るならnull */
  go(i: number, dx: number, dy: number): HTMLElement { const c = i % this.cols; if (dx && (c + dx < 0 || c + dx >= this.cols || i + dx >= this.items.length)) return null; const j = i + dx + dy * this.cols; if (j < 0) return null; if (j >= this.items.length) return dy > 0 && Math.floor(i / this.cols) < Math.floor((this.items.length - 1) / this.cols) ? this.at(this.items.length - 1) : null; return this.at(j); }
}
export const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
export const fmtT = (ticks: number) => { const s = Math.max(0, Math.ceil(ticks / 20)); return s >= 3600 ? `${Math.floor(s / 3600)}時間${Math.floor((s % 3600) / 60)}分` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
