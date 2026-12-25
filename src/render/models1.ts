// 生き物の形と動き(1): 動物・水の生き物・守り神
import { COLORS } from '../world/blocks';
import { dye, fur, glow, Grp, half, MB, model, on, Paint, Pose, spots, stripe } from './model';

const sin = Math.sin, cos = Math.cos, PI = Math.PI;
export const legs4 = (b: MB, x: number, z1: number, z2: number, y: number, w: number, d: number, c: Paint, foot?: Paint, fh = 1, x2 = x) => { ([['l1', 1, z1, x], ['l2', -1, z1, x], ['l3', 1, z2, x2], ['l4', -1, z2, x2]] as [string, number, number, number][]).forEach(([n, s, z, X]) => { b.part(n, 'root', s * X, y, z).box(s * X - w / 2, foot ? fh : 0, z - d / 2, w, y - (foot ? fh : 0) + 1, d, c); if (foot) b.box(s * X - w / 2, 0, z - d / 2 - 0.5, w, fh, d + 0.5, foot, 0.12); }); return b; };
const quad = (p: Pose, k = 1) => { p.look(); p.walk4(k); p.r('tail', 0, sin(p.t * 0.12) * 0.12 + sin(p.ls * 0.66) * 0.35 * p.la, 0); p.o('body', 0, Math.abs(sin(p.ls * 0.66)) * 0.5 * p.la); };
/** 草を食べる(t1: 40→0) */
const graze = (p: Pose, e: any) => { const t = e.t1 || 0; if (t > 0) { const k = Math.min(1, (40 - t) / 5, t / 5); p.set('head', 0.9 * k + sin(p.t * 1.1) * 0.1 * k, 0, 0).o('head', 0, -3 * k, -0.5 * k); } };
/** おすわり */
const sitQ = (p: Pose, down = 3, len = 1) => { p.r('body', -0.62).o('body', 0, -down, 0); p.set('l3', -1.35, 0.18, 0).set('l4', -1.35, -0.18, 0).o('l3', 0, -down - 1, -1).o('l4', 0, -down - 1, -1); p.set('l1', -0.12).set('l2', -0.12).o('l1', 0, 0, 1 * len).o('l2', 0, 0, 1 * len); p.r('head', 0.55); p.r('tail', 0.5, sin(p.t * 0.2) * 0.4); };
const saddle = (e: any, x: Grp[] = []): Grp[] => { if (e.saddle) x.push({ g: 'saddle' }); return x; };
const leather = fur('#9a5a30', { sp: 0.4 }), redCloth = on(fur('#c23a30', { n: 0.6 }), { side: ['', '', 'yyyyyyyyyyyyyyyyyyyyy'.slice(0, 21)] }, { y: '#e8c050' }), metal = fur('#c6cad2', { n: 0.5 });
const saddleBox = (b: MB, x: number, y: number, z: number, w: number, d: number, side: number) => b.g('saddle').box(x - 0.4, y - side, z, w + 0.8, side + 0.4, d, redCloth, 0.1).box(x + 0.6, y + 0.3, z + 1, w - 1.2, 1.5, d - 2, leather).box(x + 0.6, y + 1.6, z + d - 2.6, w - 1.2, 1.6, 1.6, leather).box(x + w / 2 - 1.2, y + 1.6, z + 0.8, 2.4, 1.8, 1.4, leather).g();
const COL = (e: any) => COLORS[e.col ?? 0]?.n ? hexCol(e.col ?? 0) : 0xffffff;
export const hexCol = (k: number) => parseInt(COLORS[k].hex.slice(1), 16);

// ======================== 牧場の動物 ========================
model('mofuri', { // 雲のような毛の羊
  build(b) {
    const face = fur('#efdcc2', { n: 0.6 }), wool = dye(0.24, '#efefef', 1.5), skin = fur('#eebfae', { n: 0.7 }), horn = stripe(fur('#c9a878'), fur('#a5825a'), (f, u, v) => (u + v) % 3 === 0);
    b.part('body', 'root', 0, 12, 0).g('bare').box(-4, 8, -6, 8, 8, 12, skin).g('wool').box(-5.5, 7, -6.5, 11, 9, 13, wool).box(-4.5, 16, -5.5, 9, 2, 11, wool).box(-6.7, 8.6, -4.5, 13.4, 5.6, 9, wool).box(-3.6, 8.5, -7.6, 7.2, 6, 15, wool).g();
    b.part('tail', 'body', 0, 13, 7).g('wool').box(-2.5, 10.5, 7, 5, 5, 3, wool).g('bare').box(-1, 11, 6, 2, 3, 2, skin).g();
    b.part('head', 'body', 0, 15, -6).box(-3, 13, -12, 6, 6, 6, on(face, { n: ['', 'w....w', 'k....k', 'c....c', '..nn..', '..mm..'], side: ['', '.w', '.k'] }, { n: '#8a5a4a', m: '#c89a84', c: '#f2b8a8' })).box(-2, 13, -13, 4, 3, 1.4, on(face, { n: ['.nn.', '....', '.mm.'] }, { n: '#8a5a4a', m: '#c08a74' }));
    b.pair(3, 15, -10.6, 2, 4, 3.4, horn).pair(3.6, 13.4, -11.4, 1.6, 2, 2, horn).pair(3, 17.4, -8, 3.4, 1.4, 2, face);
    b.g('wool').box(-3.6, 18, -12.4, 7.2, 3.4, 7, wool).box(-2.4, 21, -11.4, 4.8, 1.8, 5, wool).g(); legs4(b, 3, -4, 4, 8, 3, 3, face, fur('#6d5546'), 2);
  },
  pose(p, e) { quad(p); graze(p, e); if (!e.vr) p.s('body', 1 + sin(p.t * 0.08) * 0.008); }, show: (e) => (e.vr ? [{ g: 'bare' }] : [{ g: 'wool', col: COL(e) }]),
});
model('uribo', { // しま模様のイノシシの子
  build(b) {
    const base = fur('#a9743f'), st = fur('#ecd09a'), body = stripe(base, st, (f, u, v, w) => (f === 'u' ? u === 1 || u === w - 2 || u === (w >> 1) : (f === 'w' || f === 'e') && (v === 1 || v === 4))), belly = fur('#d8a870');
    b.part('body', 'root', 0, 8, 0).box(-4.5, 5, -7, 9, 8, 14, half(body, belly, 0.8)).box(-3.5, 13, -5, 7, 1, 10, body).box(-3.5, 6, 7, 7, 6, 1, base); saddleBox(b, -4.5, 13, -4, 9, 8, 5);
    b.part('tail', 'body', 0, 11, 8).box(-0.5, 9, 7.8, 1, 3, 1, base);
    b.part('head', 'body', 0, 9.5, -7).box(-3.5, 6, -12, 7, 7, 5, on(base, { n: ['.......', 'w.....w', 'k.....k', '.......'], side: ['', '..w', '..k'], u: ['.s.s.s.', '.s.s.s.', '.s.s.s.', '.s.s.s.', '.s.s.s.'] }, { s: '#ecd09a' })).box(-2, 6.4, -15, 4, 3.4, 3, on(fur('#8a5a34'), { n: ['....', 'k..k', '....'] })).pair(1.6, 13, -9.6, 2, 2.4, 1, base).pair(1.8, 6, -14.4, 1, 1.6, 1, fur('#f4ecd8'));
    legs4(b, 2.8, -4.4, 4.6, 5, 3, 3, base, fur('#4a3324'), 1.4);
  }, pose(p) { quad(p, 1.05); }, show: (e) => saddle(e),
});
model('keushi', { // 長い毛の牛
  build(b, v) {
    const m = v.vr === 1, hair = fur(m ? '#a83e34' : '#b9743c', { n: 1.3, sp: 0.42 }), dark = fur(m ? '#7a2a28' : '#8a5228', { n: 1.2 }), nose = fur('#e0a890'), horn = fur('#ece0c4');
    b.part('body', 'root', 0, 15, 0).box(-6, 10, -9, 12, 10, 18, hair).box(-6.6, 7, -8, 13.2, 6, 16, stripe(hair, dark, (f, u) => u % 3 === 1)).box(-2.5, 8.4, 4, 5, 2, 4, nose).box(-4.5, 20, -8, 9, 1.4, 8, hair);
    b.part('tail', 'body', 0, 18, 9).box(-0.6, 9, 9, 1.2, 9, 1.2, dark).box(-1.2, 6.4, 8.6, 2.4, 3.6, 2, dark);
    b.part('head', 'body', 0, 18, -9).box(-4, 13, -15, 8, 8, 7, on(hair, { side: ['', '', '..k', '..k'] })).box(-3, 12.6, -17, 6, 4.6, 2.4, on(nose, { n: ['......', 'n....n', '......', '.nnnn.'] }, { n: '#8a5646' })).box(-4.4, 17.6, -15.8, 8.8, 4, 2, stripe(hair, dark, (f, u) => u % 2 === 0)).box(-3.4, 16, -15.7, 2, 2, 1, dark).box(1.4, 16, -15.7, 2, 2, 1, dark);
    b.pair(4, 18.6, -13, 4, 2, 2, horn).pair(6.4, 20, -13, 2, 4, 2, horn).pair(4, 16.6, -11.6, 3, 1.6, 2, hair);
    legs4(b, 3.8, -6, 6.4, 10, 4, 4, dark, fur('#3e2a20'), 2);
    b.at('body').g('mush'); const cap = spots(fur('#d83a2c'), fur('#f8f0e4'), 0.25), stem = fur('#efe4d0'); for (const [x, y, z, s] of [[-3, 21, -5, 1], [2.6, 21, 0, 1.25], [-2, 20, 5, 1.1]]) b.box(x - 1, y, z - 1, 2, 3, 2, stem).box(x - 2.4 * s, y + 2.6, z - 2.4 * s, 4.8 * s, 2.4, 4.8 * s, cap); b.g();
  }, v: (e) => ({ vr: e.vr || 0, col: 0 }), pose(p) { quad(p, 0.85); }, show: (e) => (e.vr && !e.baby ? [{ g: 'mush' }] : []),
});
model('kokko', { // 尾を高く立てた小さなニワトリ
  build(b, v) {
    const c = [['#f6f2ea', '#2c2c38'], ['#b8652c', '#23382e'], ['#3a3a46', '#1c1c26']][v.vr] || ['#f6f2ea', '#2c2c38'], w = fur(c[0], { n: 0.8 }), t = fur(c[1], { sp: 0.6 }), red = fur('#d8362c'), leg = fur('#e8a030');
    b.part('body', 'root', 0, 6, 0).box(-3, 3.6, -4, 6, 6, 8, w).box(-2.4, 5, 3.6, 4.8, 4, 2, w); b.part('tail', 'body', 0, 8, 4).box(-1.4, 7, 4, 2.8, 7, 2.4, t).box(-0.8, 11, 5.4, 1.6, 5, 2, t).box(-2, 6.6, 4.6, 4, 4, 1.6, t);
    b.part('w1', 'body', 3, 9, 0).box(3, 4.6, -2.6, 1, 4.4, 6, half(w, t, 0.7)); b.part('w2', 'body', -3, 9, 0).box(-4, 4.6, -2.6, 1, 4.4, 6, half(w, t, 0.7));
    b.part('head', 'body', 0, 9, -3).box(-2, 8.4, -5.4, 4, 5, 3.6, on(w, { n: ['', 'k..k'], side: ['', '.k', '.r', '.r'] }, { r: '#d8362c' })).box(-0.6, 13, -5.8, 1.2, 2, 4, red).box(-1, 10.6, -7.4, 2, 1.4, 2, fur('#f0b030')).box(-0.8, 8.4, -6.4, 1.6, 2, 1, red);
    for (const [n, s] of [['l1', 1], ['l2', -1]] as [string, number][]) b.part(n, 'root', s * 1.6, 4, 0).box(s * 1.6 - 0.5, 0.4, -0.5, 1, 3.6, 1, leg).box(s * 1.6 - 1.3, 0, -2, 2.6, 0.6, 2.8, leg);
  }, v: (e) => ({ vr: e.vr % 3 || 0, col: 0 }),
  pose(p, e) { p.look(); const c = cos(p.ls * 0.9) * 1.2 * p.la; p.r('l1', c).r('l2', -c); p.o('head', 0, 0, sin(p.ls * 0.9) * 0.8 * p.la); const f = e.ground ? sin(p.t * 0.1) * 0.03 : Math.abs(sin((e.x2 || 0) + p.a * 0.9)) * 1.5; p.r('w1', 0, 0, f).r('w2', 0, 0, -f).r('tail', sin(p.t * 0.09) * 0.05); },
});
model('usagi', {
  build(b, v) {
    const c = ['#c09a6c', '#f6f4f0', '#3c383c', '#a8a4a0'][v.vr] || '#c09a6c', f = fur(c), w = fur(v.vr === 1 ? '#ffffff' : '#efe6d8'), eye = v.vr === 1 ? '#d8344a' : '#1d1722';
    b.part('body', 'root', 0, 3, 1.5).box(-2.5, 1.2, -3, 5, 5, 7, half(f, w, 0.85)).box(-2, 5.8, -1, 4, 1, 4.6, f); b.part('tail', 'body', 0, 4, 4).box(-1.3, 3, 3.6, 2.6, 2.6, 2.2, w);
    b.part('head', 'body', 0, 5.4, -2.6).box(-2.2, 4.4, -6, 4.4, 4.2, 4.4, on(f, { n: ['.....', 'e...e', '..n..', '.www.'], side: ['', '.e'] }, { e: eye, n: '#e88a98' })); b.part('e1', 'head', 1.2, 8.4, -3).box(0.3, 8.4, -3.6, 1.7, 5, 1, on(f, { n: ['..', 'pp', 'pp', 'pp', 'pp'] }, { p: '#eab0b0' })); b.part('e2', 'head', -1.2, 8.4, -3).box(-2, 8.4, -3.6, 1.7, 5, 1, on(f, { n: ['..', 'pp', 'pp', 'pp', 'pp'] }, { p: '#eab0b0' }));
    b.part('l1', 'root', 1.4, 2, -1.4).box(0.7, 0, -2.4, 1.5, 2.6, 1.6, f); b.part('l2', 'root', -1.4, 2, -1.4).box(-2.2, 0, -2.4, 1.5, 2.6, 1.6, f); b.part('l3', 'root', 2, 2, 3).box(1.2, 0, 0, 1.8, 1.2, 4, w).box(1.2, 0.8, 1.6, 1.8, 2.8, 3, f); b.part('l4', 'root', -2, 2, 3).box(-3, 0, 0, 1.8, 1.2, 4, w).box(-3, 0.8, 1.6, 1.8, 2.8, 3, f);
  }, v: (e) => ({ vr: e.vr || 0, col: 0 }),
  pose(p, e) { p.look(); const j = e.ground ? 0 : 1, k = j ? 0.7 : 0; p.r('l3', k * 1.4).r('l4', k * 1.4).r('l1', -k).r('l2', -k).r('body', j ? -0.25 : 0); const w = sin(p.t * 0.17) > 0.93 ? 0.4 : 0; p.r('e1', 0.12 + k * 0.7, 0, -0.1 + w).r('e2', 0.12 + k * 0.7, 0, 0.1); },
});
model('shika', { // 白い斑点の鹿
  build(b) {
    const f = fur('#bb7a44', { n: 0.7 }), body: Paint = (F, u, v, w, h, s) => ((F === 'u' && (u * 3 + v * 5) % 11 === 0) || ((F === 'w' || F === 'e') && v < h * 0.6 && (u * 3 + v * 7) % 11 === 2) ? [250, 240, 220] : half(f, fur('#f0dfc2'), 0.78)(F, u, v, w, h, s)), dark = fur('#6e4428'), ant = fur('#8a6a48', { n: 1.2 });
    b.part('body', 'root', 0, 16, 0).box(-3.8, 12, -7.5, 7.6, 7.6, 15, body); b.part('tail', 'body', 0, 18, 7.6).box(-1.2, 14.6, 7.2, 2.4, 4, 1.6, fur('#fbf6ea'));
    b.part('head', 'body', 0, 18, -6.6).box(-2, 16, -9.4, 4, 9, 4, half(f, fur('#f0dfc2'), 0.7)).box(-2.6, 22.6, -12.4, 5.2, 5, 6, on(f, { n: ['', '......', 'k....k'], side: ['', '..w', '..k'] })).box(-1.6, 22.4, -15.2, 3.2, 3, 3, on(fur('#e8d0ac'), { n: ['kkkk', '.kk.'] })).pair(2.4, 25.4, -8.4, 3.4, 1.8, 1.2, f);
    b.g('ant').pair(1, 27.4, -9, 1.2, 5, 1.2, ant).pair(1.8, 31, -9, 3.4, 1.2, 1.2, ant).pair(4.4, 31.6, -9, 1.2, 4, 1.2, ant).pair(1, 29.6, -12, 1.2, 1.2, 3.4, ant).pair(1, 30.2, -12, 1.2, 2.6, 1.2, ant).g(); legs4(b, 2.4, -5.4, 5.6, 12, 2.4, 2.6, f, dark, 2);
  }, pose(p, e) { quad(p, 0.95); graze(p, e); if (e.t1 > 0) p.o('head', 0, -2, -1); }, show: (e) => (e.vr || e.baby ? [] : [{ g: 'ant' }]),
});
const collar = (b: MB, x: number, y: number, z: number, w: number, h: number, d: number) => b.g('col').box(x, y, z, w, h, d, dye(0.2, '#f0f0f0', 0.4)).box(-0.8, y - 1.3, z - 0.7, 1.6, 1.6, 1.4, fur('#f0c040', { n: 0.4 })).g();
const petShow = (e: any): Grp[] => (e.tamed ? [{ g: 'col', col: hexCol(e.col ? (e.col - 1) & 15 : 6) }] : []);
model('kitsune', {
  build(b, v) {
    const w = fur(v.vr ? '#ffffff' : '#fbf3e4', { n: 0.5 }), f = fur(v.vr ? '#eef2f6' : '#e8822e'), leg = fur(v.vr ? '#c8d0dc' : '#4e2f24'), red = '#d8362c';
    b.part('body', 'root', 0, 8, 1).box(-3, 5, -5, 6, 5.6, 11, half(f, w, 0.75)).box(-3.4, 5.6, -5.8, 6.8, 5.6, 4, half(f, w, 0.6)); b.part('tail', 'body', 0, 9, 6).box(-1.4, 7, 5.6, 2.8, 3, 3, f).box(-2.4, 6, 8, 4.8, 5, 6, f).box(-1.7, 6.8, 14, 3.4, 3.4, 3, w);
    b.part('head', 'body', 0, 10, -5).box(-3.6, 8.4, -10.4, 7.2, 5.8, 5.4, on(half(f, w, 0.68), { n: ['...r....', '........', 'k......k', 'kw....wk', 'w......w'], side: ['', '', '.k', '.r'] }, { r: v.vr ? red : '#c05a1c' })).box(-1.5, 8.4, -13.2, 3, 2.6, 3, on(half(f, w, 0.4), { n: ['.k.', '...'] })).pair(1.2, 13.8, -7.6, 2.4, 4, 1.3, on(f, { n: ['.k', 'pp', 'pp', 'pp'] }, { p: '#f4d8c8', k: v.vr ? red : '#3a2420' }));
    collar(b, -3.2, 8.2, -6, 6.4, 1.2, 1.4); legs4(b, 1.9, -3.6, 5, 5.4, 2, 2.2, stripe(f, leg, (F, u, V, W, H) => V > H * 0.4 || F === 'd')); // 足先だけ色ちがい
  }, v: (e) => ({ vr: e.vr ? 1 : 0, col: 0 }),
  pose(p, e) { quad(p); p.r('tail', e.sit ? -0.3 : 0.15 - p.la * 0.4); if (e.angry) p.r('tail', 0.6); if (e.sit) sitQ(p, 2.4); }, show: petShow,
});
const NEKO: { a: string; b: string; w: string; m: number }[] = [{ a: '#f4ede0', b: '#e08a3a', w: '#3a3238', m: 0 }, { a: '#8a7458', b: '#4e3e30', w: '#efe4d0', m: 1 }, { a: '#e8a050', b: '#c87428', w: '#fbeed8', m: 1 }, { a: '#33303a', b: '#26242c', w: '#33303a', m: 2 }, { a: '#f8f6f2', b: '#eceae4', w: '#ffffff', m: 2 }, { a: '#3a3842', b: '#2c2a34', w: '#f8f6f2', m: 3 }];
model('neko', {
  build(b, v) {
    const c = NEKO[v.vr] || NEKO[0], A = fur(c.a), B2 = fur(c.b), W = fur(c.w), f: Paint = c.m === 0 ? (F, u, V, w, h, s) => { const n = sin(u * 1.1 + F.charCodeAt(0)) + cos(V * 1.3 + s % 5); return (n > 0.9 ? B2 : n < -1 ? W : A)(F, u, V, w, h, s); } : c.m === 1 ? stripe(A, B2, (F, u, V) => (F === 'u' || F === 'd' ? V : u) % 3 === 0) : c.m === 3 ? half(A, W, 0.6) : A, foot = c.m === 3 || c.m === 1 ? W : A, eye = ['#5aa85a', '#c8b03a', '#3a9a6a', '#f0c83a', '#58a8e0', '#8ac04a'][v.vr];
    b.part('body', 'root', 0, 7, 0).box(-2.6, 4.6, -5, 5.2, 5, 10, f); b.part('tail', 'body', 0, 9, 5).box(-0.8, 8, 4.6, 1.6, 1.6, 5, f); b.part('tail2', 'tail', 0, 9, 9.4).box(-0.8, 8, 9.2, 1.6, 6, 1.6, f);
    b.part('head', 'body', 0, 9, -5).box(-3, 7.4, -9.6, 6, 5.4, 5, on(f, { n: ['......', 'e....e', 'k....k', '..nn..', '.wmmw.'], side: ['', '.k'] }, { e: eye, n: '#e88a90', m: '#8a5a5a', w: c.m === 2 ? c.a : '#fbf6ee' })).pair(1, 12.4, -7.4, 2, 2.2, 1.2, on(f, { n: ['.p', 'pp'] }, { p: '#efb0a8' }));
    collar(b, -2.8, 7.4, -5.6, 5.6, 1, 1.2); legs4(b, 1.6, -3.6, 3.8, 5, 1.8, 2, f, foot, 1.4);
  }, v: (e) => ({ vr: e.vr || 0, col: 0 }),
  pose(p, e) { quad(p); p.r('tail', 0.5 - p.la * 0.5, sin(p.t * 0.09) * 0.2).r('tail2', 0.3, sin(p.t * 0.09 - 0.8) * 0.4); if (e.sit) sitQ(p, 2.4); }, show: petShow,
});
const UMA = [['#8a5a34', '#2c2228', 0], ['#5a3a28', '#241a18', 0], ['#c08a50', '#efe0c0', 0], ['#efeae0', '#d8d0c4', 0], ['#3a3438', '#1e1a20', 0], ['#a8a4a4', '#5a5658', 1], ['#a8643a', '#f4ecdc', 2]] as [string, string, number][];
model('uma', { // ずんぐりした里の馬
  build(b, v) {
    const [c, m, k] = UMA[v.vr] || UMA[0], A = fur(c, { n: 0.7 }), w = fur('#f4efe6'), f: Paint = k === 1 ? spots(A, fur('#d8d4d0'), 0.2) : k === 2 ? (F, u, V, W, h, s) => ((sin(u * 0.5 + 1) + cos(V * 0.6) > 0.8 ? w : A)(F, u, V, W, h, s)) : A, M = fur(m, { sp: 0.5 }), hoof = fur('#3a302c');
    b.part('body', 'root', 0, 17, 0).box(-5, 12, -10, 10, 10, 20, f).box(-5.4, 13, 3, 10.8, 8, 6.6, f); saddleBox(b, -5, 22, -5, 10, 10, 8); b.g('bag').pair(5, 14.6, 3, 3, 6, 6, on(fur('#a8743c'), { side: ['', 'bbbbbb', '', '..yy'] }, { b: '#6a4424', y: '#e0b040' })).g();
    b.part('tail', 'body', 0, 21, 10).box(-1.4, 9, 9.6, 2.8, 12.6, 2.6, stripe(M, fur(m), (F, u) => u % 2 === 0));
    b.part('head', 'body', 0, 20, -8.6).box(-2.6, 18, -12.4, 5.2, 12, 6, f).box(-3, 26, -14.4, 6, 6.4, 7, on(f, { side: ['', '', '..w', '..k', '..k'] })).box(-2.4, 25.6, -19, 4.8, 5, 5, on(k === 1 ? A : fur(v.vr === 3 ? '#d8c8bc' : c), { n: ['', '.....', 'k...k', '', '.kkk.'] })).pair(1.4, 32, -9.6, 1.6, 3, 1.2, f).box(-1, 19, -6.8, 2, 14, 2, M).box(-1.6, 30, -14.8, 3.2, 3.4, 4, M);
    b.g('saddle').box(-2.7, 27.4, -17.6, 5.4, 1, 1, leather, 0.2).pair(2.6, 27, -17.4, 0.8, 1.6, 1.6, metal).g();
    const ar = on(dye(0.3, '#f0f0f0', 0.5), { side: ['yyyyyyyyyyyyyyyyyyyyyyyy'], n: ['yyyyyyyyyyyyyy'] }, { y: '#d8a83a' }); b.g('armor').box(-3.3, 25.8, -19.4, 6.6, 7, 8, ar, 0.1).at('body').box(-5.4, 11.6, -10.4, 10.8, 8, 6, ar, 0.2).box(-5.4, 11.6, 4, 10.8, 10.8, 6.6, ar, 0.3).g();
    legs4(b, 3, -7.4, 7.4, 12, 3.6, 3.8, stripe(f, k === 3 || v.vr === 3 ? f : M, (F, u, V, W, h) => V > h * 0.55), hoof, 2);
  }, v: (e) => ({ vr: e.vr || 0, col: 0 }),
  pose(p, e) { quad(p, 0.85); p.r('head', -0.1 + sin(p.ls * 0.66) * 0.12 * p.la).r('tail', 0.25 + p.la * 0.7); graze(p, e); if (e.t1 > 0) p.o('head', 0, -5, -1).r('head', 0.4); const j = Math.min(1, (e as any).rear || 0); if (j) { p.r('body', -0.6 * j).r('l1', -1.2 * j).r('l2', -0.8 * j).o('l1', 0, 5 * j).o('l2', 0, 5 * j); } },
  show: (e) => { const l = saddle(e); if (e.chestInv) l.push({ g: 'bag' }); if (e.armor) l.push({ g: 'armor', col: ({ iron: 0xd4d8e0, golden: 0xf4c63c, diamond: 0x58d6d8, leather: 0xa0663a } as any)[e.armor.i.split('_')[0]] || 0xffffff }); return l; },
});
model('tanuki', {
  build(b) {
    const f = fur('#8f6f50'), d = fur('#453328'), l = fur('#e0cba4'), pot = fur('#b0703e', { n: 0.7 });
    b.part('body', 'root', 0, 7, 0).box(-3.6, 4, -5, 7.2, 6.6, 10, half(f, l, 0.7)).box(-3, 10, -3.6, 6, 1, 7.4, f).box(-4, 4.6, -5.4, 8, 5.4, 3.4, d); b.part('tail', 'body', 0, 8, 5).box(-2, 5.6, 4.6, 4, 4.4, 5, f).box(-1.6, 6, 9.4, 3.2, 3.6, 2.4, d);
    b.part('head', 'body', 0, 9, -5).box(-4, 6.6, -10, 8, 6, 5, on(f, { n: ['........', '..llll..', '.kkllkk.', '.kwkkwk.', 'lkkllkkl', 'll....ll'], side: ['', '', '.kk', '.kk'] }, { l: '#e0cba4', k: '#33261f' })).box(-1.6, 6.6, -12.2, 3.2, 2.6, 2.4, on(l, { n: ['.kk.', '....'] })).pair(1.8, 12, -8, 2.4, 2, 1.2, on(f, { n: ['.d', 'dd'] }, { d: '#453328' })); collar(b, -3, 6.2, -5.8, 6, 1, 1.2);
    legs4(b, 2.2, -3.4, 3.6, 4.6, 2.2, 2.4, d); b.part('stat', 'root', 0, 0, 0).g('stat').box(-3.4, 0, -3, 6.8, 9, 6, on(pot, { n: ['', '..cccc.', '.cccccc', '.cckkcc', '.cccccc', '.cccccc', '..cccc.'] }, { c: '#e8d4ac' })).box(-3, 9, -3, 6, 5, 5.4, on(pot, { n: ['', '.k..k.', 'kw..wk', '..kk..', '.c..c.'] }, { c: '#e8d4ac' })).box(-4.4, 14, -4, 8.8, 1, 7.6, fur('#d8b45c')).box(-2.6, 15, -2.4, 5.2, 1.4, 4.6, fur('#d8b45c')).box(3.2, 3, -4, 2.2, 4.4, 2.2, fur('#efe8d8')).pair(1.4, 0, -4, 2, 1.2, 1.4, pot).g();
  }, pose(p, e) { quad(p); if (e.t1 > 0) { for (const n of ['body', 'l1', 'l2', 'l3', 'l4']) p.hide(n); } else { p.hide('stat'); if (e.sit) sitQ(p, 2); } }, show: (e) => (e.t1 > 0 ? [{ g: 'stat' }] : petShow(e)),
});
model('kaeru', {
  build(b, v) {
    const c = [['#5cae42', '#e8f0b0'], ['#c8803a', '#f4e4c0'], ['#3a8ab8', '#e0f0e8']][v.vr] || ['#5cae42', '#e8f0b0'], f = spots(fur(c[0]), fur(c[0], { gr: 4 }), 0.1), l = fur(c[1], { n: 0.4 });
    b.part('body', 'root', 0, 2, 2).box(-3.5, 1, -4, 7, 4, 8, half(f, l, 0.7)); b.part('head', 'body', 0, 3, -1).box(-3.6, 2.6, -5, 7.2, 2.8, 6, half(f, l, 0.8)).pair(1.6, 5, -4, 2, 2, 2, on(f, { n: ['ky', 'kk'], side: ['ky', 'kk'] }, { y: '#f8e88a' })); b.part('thr', 'body', 0, 2, -4).box(-2.6, 1, -5.4, 5.2, 2, 1.6, l);
    for (const [n, s] of [['l1', 1], ['l2', -1]] as [string, number][]) b.part(n, 'root', s * 3.2, 3, -2).box(s * 3.4 - 0.8, 0, -2.8, 1.6, 3, 1.6, f).box(s * 3.6 - 1.4, 0, -4.4, 2.8, 0.6, 2.6, f); for (const [n, s] of [['l3', 1], ['l4', -1]] as [string, number][]) b.part(n, 'root', s * 3.4, 2.4, 3).box(s * 4 - 1, 0.6, 0.4, 2, 2.6, 4.6, f).box(s * 4.4 - 1.6, 0, -0.6, 3.2, 0.7, 4, f);
  }, v: (e) => ({ vr: e.vr || 0, col: 0 }), pose(p, e) { const j = !e.ground ? 1 : 0; p.r('l1', cos(p.ls) * p.la * 0.6 - j).r('l2', -cos(p.ls) * p.la * 0.6 - j).r('l3', -cos(p.ls) * p.la * 0.6 + j * 1.3).r('l4', cos(p.ls) * p.la * 0.6 + j * 1.3).r('body', -0.2 - j * 0.25); const c = Math.max(0, sin(p.t * 0.25)) * (sin(p.t * 0.02) > 0.4 ? 1 : 0.2); p.s('thr', 1 + c * 0.3, 1 + c * 0.6, 1 + c); },
});
model('hachi', { // まるい蜜蜂
  build(b) {
    const y = fur('#f0b83a'), k = fur('#3a2a26'), body = stripe(y, k, (f, u, v, w, h) => (f === 'u' || f === 'd' ? v : f === 'n' || f === 's' ? -1 : u) % 4 === 1);
    b.part('body', 'root', 0, 5, 0).box(-3.5, 2, -3, 7, 6, 7, body).box(-2.6, 2.8, 4, 5.2, 4.4, 1.6, k); b.part('head', 'body', 0, 5, -3).box(-3, 2.2, -5.6, 6, 5.4, 3, on(y, { n: ['......', 'kk..kk', 'kw..wk', 'kk..kk', '......'], side: ['', '.k', '.k'] })).pair(0.8, 7.4, -5.4, 0.8, 2.4, 0.8, k); b.box(-4, 6.4, -3.4, 8, 1.6, 2.2, fur('#fbf0cc'));
    b.g('st').at('body').box(-0.5, 4, 5.6, 1, 1, 1.6, k).g('pol').box(-3.8, 1.6, -1, 7.6, 1.4, 3, fur('#ffe04a', { a: 230 })).g(); const wi: Paint = (f, u, v, w, h) => (f === 'u' || f === 'd' ? ((u === 0 || v === 0 || u === w - 1 || v === h - 1) ? [210, 230, 245, 255] : [236, 246, 252, 255]) : [210, 230, 245, 255]); b.g('wing'); b.part('w1', 'body', 1, 8, -1).box(1, 8, -1.6, 6, 0.4, 4, wi); b.part('w2', 'body', -1, 8, -1).box(-7, 8, -1.6, 6, 0.4, 4, wi); b.g(); b.part('l1', 'body', 0, 2, -1.6).box(-2.4, 0.6, -1.8, 4.8, 1.6, 0.6, k); b.part('l2', 'body', 0, 2, 1.6).box(-2.4, 0.6, 1.4, 4.8, 1.6, 0.6, k);
  }, pose(p, e) { const f = e.ground ? 0.1 : sin(p.t * 2.6) * 0.9; p.r('w1', 0, 0, 0.3 + f).r('w2', 0, 0, -0.3 - f).o('body', 0, sin(p.t * 0.18) * 0.6).r('body', e.angry ? 0.35 : 0.08).r('l1', 0.4).r('l2', 0.5); }, show: (e) => { const l: Grp[] = [{ g: 'wing', a: 0.7 }]; if (!(e.t2 > 0)) l.push({ g: 'st' }); if (e.x1) l.push({ g: 'pol' }); return l; },
});
const INKO = [['#d8402e', '#3a6ad0', '#f0c83a'], ['#3a78d8', '#e8c83a', '#2a4a9a'], ['#4aa84a', '#d84a3a', '#2a7a3a'], ['#f2d84a', '#8ad0f0', '#e89a3a'], ['#e8eaec', '#f0a0b8', '#a8acb4']];
model('inko', {
  build(b, v) {
    const c = INKO[v.vr] || INKO[0], a = fur(c[0]), w = stripe(fur(c[1]), fur(c[2]), (f, u, V, W, h) => V < h * 0.35), t = fur(c[1]);
    b.part('body', 'root', 0, 4, 0, 0.35).box(-2, 1.6, -2, 4, 6.4, 4, half(a, fur(c[2]), 0.85)); b.part('tail', 'body', 0, 2.4, 2).box(-1.2, -3, 1, 2.4, 6, 1.2, t); b.part('head', 'body', 0, 8, 0, -0.35).box(-2, 7.4, -2.4, 4, 4, 4.2, on(a, { n: ['....', 'k..k', 'w..w'], side: ['', '.k', '.w'] })).box(-0.7, 8, -4, 1.4, 2, 1.8, fur('#3a3438')).box(-0.6, 11, -1.8, 1.2, 1.6, 2.6, fur(c[2]));
    b.part('w1', 'body', 2, 7.6, 0).box(2, 1.4, -1.6, 0.9, 6.4, 3.4, w); b.part('w2', 'body', -2, 7.6, 0).box(-2.9, 1.4, -1.6, 0.9, 6.4, 3.4, w); b.part('l1', 'root', 1, 2, 0).box(0.5, 0, -1, 1, 2, 1.6, fur('#8a7a6a')); b.part('l2', 'root', -1, 2, 0).box(-1.5, 0, -1, 1, 2, 1.6, fur('#8a7a6a'));
  }, v: (e) => ({ vr: e.vr || 0, col: 0 }), pose(p, e) { p.look('head'); const fl = !e.ground && !e.ride && !e.sit; const f = fl ? Math.abs(sin((e.x2 || p.t * 0.5) + p.a * 0.5)) * 1.7 : 0.02; p.r('w1', 0, 0, f).r('w2', 0, 0, -f); if (fl) { p.r('body', 0.5).r('head', -0.5).hide('l1').hide('l2'); } if (e.dance) { p.r('head', 0, 0, sin(p.t * 0.5) * 0.4).r('body', 0, 0, sin(p.t * 0.5) * 0.25).o('body', 0, Math.abs(sin(p.t * 0.5))); } },
});
model('yagi', {
  build(b) {
    const f = fur('#efece4', { n: 0.7 }), l = stripe(f, fur('#d2cdc2'), (F, u) => u % 3 === 0), horn = stripe(fur('#8a7a66'), fur('#6a5c4c'), (F, u, v) => v % 2 === 0);
    b.part('body', 'root', 0, 13, 0).box(-4.4, 9, -7, 8.8, 8, 14, f).box(-4.8, 6.6, -6, 9.6, 5, 12, l); b.part('tail', 'body', 0, 16, 7).box(-1, 15, 6.6, 2, 3, 1.6, f);
    b.part('head', 'body', 0, 16, -6.4).box(-2, 14, -9.4, 4, 6, 4, f).box(-2.5, 18, -12.4, 5, 5, 6.4, on(f, { n: ['', 'y...y'], side: ['', '..y', '..k'] }, { y: '#d8a030' })).box(-1.8, 17.6, -14.8, 3.6, 3.2, 3, on(fur('#e8d8c8'), { n: ['k..k', '....', '.kk.'] })).box(-1, 13.4, -13.4, 2, 4.4, 1.2, l).pair(2.4, 20.4, -8.6, 3, 1.4, 1.4, f); b.g('h1').box(0.8, 22.6, -9.6, 1.6, 4, 1.8, horn).box(0.8, 25.4, -8, 1.6, 1.8, 4, horn).g('h2').box(-2.4, 22.6, -9.6, 1.6, 4, 1.8, horn).box(-2.4, 25.4, -8, 1.6, 1.8, 4, horn).g(); legs4(b, 2.8, -5, 5, 9, 2.6, 2.8, f, fur('#5a5048'), 2);
  }, pose(p, e) { quad(p); graze(p, e); const r = e.ext?.ram; if (r) { p.r('head', 0.7).o('head', 0, -2, 0); } if (e.vr) p.r('head', 0, 0, sin(p.t * 0.9) * 0.05); }, show: (e) => (e.baby ? [] : [{ g: 'h1' }, { g: 'h2' }]),
});
model('saru', { // 温泉ずきのサル
  build(b) {
    const f = fur('#b09a80', { n: 1.1 }), face = fur('#e08478', { n: 0.5 }), hand2 = fur('#7a5a50');
    b.part('body', 'root', 0, 6, 1).box(-3.4, 4, -2, 6.8, 8, 5.6, half(f, fur('#d8ccb8'), 0.7)).box(-1.6, 4, 3.4, 3.2, 2.4, 1, face); b.part('tail', 'body', 0, 6, 3.6).box(-0.7, 6, 3.4, 1.4, 1.4, 2, f);
    b.part('head', 'body', 0, 12, 0).box(-3.6, 11.4, -3.4, 7.2, 6.4, 6.4, f).box(-2.6, 12, -4.2, 5.2, 4.6, 1.2, on(face, { n: ['k...k', 'w...w', '.....', '.nnn.'] }, { n: '#a84a48' })).pair(3.4, 13.4, -1.4, 1, 2.4, 1.8, face); b.g('tw').box(-2.6, 17.8, -2.6, 5.2, 1.2, 4.6, stripe(fur('#fbfbfb'), fur('#5a8ad0'), (F, u, v, w) => (F === 'u' ? u === 1 : u === 1))).g();
    for (const [n, s] of [['l1', 1], ['l2', -1]] as [string, number][]) b.part(n, 'body', s * 4, 11, 0).box(s * 4.4 - 1.2, 3.4, -1.2, 2.4, 8, 2.6, f).box(s * 4.4 - 1.2, 1.6, -1.4, 2.4, 2, 2.8, hand2); for (const [n, s] of [['l3', 1], ['l4', -1]] as [string, number][]) b.part(n, 'root', s * 2, 5, 1).box(s * 2 - 1.3, 1, -0.6, 2.6, 4.6, 3, f).box(s * 2 - 1.3, 0, -2, 2.6, 1.2, 4.4, hand2);
  }, pose(p, e) { p.look(); p.walk4(0.8); p.r('body', 0.1 + p.la * 0.4).r('head', -p.la * 0.4); p.r('l1', -p.la * 0.3).r('l2', -p.la * 0.3); if (e.vr) { p.r('l1', -0.6, 0, -0.3).r('l2', -0.6, 0, 0.3).set('l3', -1.4).set('l4', -1.4).o('body', 0, -2).o('l3', 0, -2).o('l4', 0, -2).r('head', -0.2); } }, show: (e) => (e.vr ? [{ g: 'tw' }] : []),
});
model('kuma', { // 胸に三日月
  build(b, v) {
    const c = v.vr ? '#f1efe8' : '#4d3a30', f = fur(c, { n: 0.8 }), d = fur(v.vr ? '#d8d4c8' : '#38291f'), mz = fur(v.vr ? '#e4ded0' : '#b08a62');
    b.part('body', 'root', 0, 13, 0).box(-7, 8, -9, 14, 12, 19, on(f, v.vr ? {} : { n: [2, 5, ['l........l', 'll......ll', '.lll..lll.', '...llll...']] }, { l: '#f0e6cc' })).box(-6, 20, -8, 12, 2, 9, f); b.part('tail', 'body', 0, 16, 10).box(-1.6, 14, 9.8, 3.2, 3, 2, f);
    b.part('head', 'body', 0, 16, -9).box(-5, 11, -16, 10, 9, 7.4, on(f, { n: ['', '', '.w......w.', '.k......k.'], side: ['', '', '.w', '.k'] })).box(-2.4, 11, -19, 4.8, 4.6, 3.2, on(mz, { n: ['.kkk.', '..k..', '.....', '.kkk.'] })).pair(2.6, 19.2, -13, 3, 2.8, 1.6, on(f, { n: ['.ii', 'iii'] }, { i: v.vr ? '#c8c0b0' : '#7a5a44' })); legs4(b, 4.4, -5.6, 6, 8.4, 5, 5, d, fur(v.vr ? '#4a4644' : '#2a2020'), 1);
  }, v: (e) => ({ vr: e.vr ? 1 : 0, col: 0 }), pose(p, e) { quad(p, 0.7); if (e.target && e.dist && e.dist(e.target) < 3) { p.r('body', -0.5).o('body', 0, 3, 2).r('head', 0.3).r('l1', -1.6 + sin(p.t * 0.5) * 0.6).r('l2', -1.6 - sin(p.t * 0.5) * 0.6).o('l1', 0, 5).o('l2', 0, 5); } },
});
model('kame', {
  build(b) {
    const s = fur('#6a8a4a', { n: 1.1 }), sh: Paint = (f, u, v, w, h, q) => ((f === 'u' ? (u % 5 === 0 || v % 5 === 0) : v === h - 1) ? fur('#4a5a34') : s)(f, u, v, w, h, q), k = spots(fur('#8ab87a'), fur('#4e7a4c'), 0.3), belly = fur('#e8dca8');
    b.part('body', 'root', 0, 3, 0).box(-8, 1.6, -8, 16, 3.4, 17, half(sh, belly, 0.9)).box(-6.4, 5, -6.4, 12.8, 2, 14, sh).box(-4, 7, -4, 8, 1.2, 9, sh); b.part('head', 'body', 0, 3, -8).box(-2.8, 1.4, -13.4, 5.6, 5, 6, on(k, { n: ['', 'k....k', 'w....w'], side: ['', '.k', '.w'] })).box(-1.8, 1.4, -14.4, 3.6, 2.6, 1.4, belly); b.part('tail', 'body', 0, 2, 9).box(-0.8, 1.4, 8.6, 1.6, 1.4, 2.4, k);
    b.part('l1', 'body', 7, 2.6, -5).box(6.6, 1.4, -8, 9, 1.4, 4.4, k); b.part('l2', 'body', -7, 2.6, -5).box(-15.6, 1.4, -8, 9, 1.4, 4.4, k); b.part('l3', 'body', 6, 2.6, 6).box(5.6, 1.4, 4.6, 5, 1.4, 4, k); b.part('l4', 'body', -6, 2.6, 6).box(-10.6, 1.4, 4.6, 5, 1.4, 4, k);
    b.g('lei').at('body').box(-3, 8.2, -3, 6, 0.8, 6, fur('#5a9a3a')).g();
  }, pose(p, e) { p.look('head', 0.6); const w = (e.wet > 0.05), t = w ? p.t * 0.14 : p.ls * 0.8, k = w ? 0.7 : p.la; if (w) { p.r('l1', 0, 0.2, sin(t) * k).r('l2', 0, -0.2, -sin(t) * k).r('l3', 0, sin(t + 1) * 0.3, 0).r('l4', 0, -sin(t + 1) * 0.3, 0); } else { p.r('l1', 0, -sin(t) * k * 1.2, -0.12).r('l2', 0, -sin(t) * k * 1.2, 0.12).r('l3', 0, sin(t) * k, 0).r('l4', 0, sin(t) * k, 0); } },
});

// ======================== 水の生き物 ========================
const swim = (p: Pose, e: any, k = 1) => { const w = (e.wet || 0) > 0.05 || e.wet === undefined, t = p.t * 0.32 * k; p.r('body', 0, sin(t) * 0.12).r('tail', 0, sin(t - 0.9) * 0.55); if (!w) { p.r('root', 0, 0, PI / 2).o('root', 2, 1); } else p.r('root', -p.hp * 0.0); };
const fin = (c: string): Paint => (f, u, v, w, h, s) => fur(c, { sp: 0.5 })(f, u, v, w, h, s);
const fishM = (n: string, sc: number, c: string, bel: string, fn: string, o: { h?: number; l?: number; w?: number; tail?: number; pat?: (a: Paint) => Paint } = {}) => model(n, {
  scale: sc, build(b) {
    const H = o.h || 4, L = o.l || 8, W = o.w || 2.4, f0 = half(fur(c, { n: 0.7 }), fur(bel, { n: 0.4 }), 0.6), f = o.pat ? o.pat(f0) : f0, F = fin(fn), y = 1, T = o.tail || 3;
    b.part('body', 'root', 0, y + H / 2, 0).box(-W / 2, y, -L / 2 + 1, W, H, L - 1, f).box(-W / 2 + 0.3, y + 0.5, -L / 2 - 1.2, W - 0.6, H - 1.2, 2.4, on(f, { side: ['', '.k'] })).box(-0.15, y + H, -L / 2 + 2.4, 0.3, 1.6, L * 0.5, F).box(-0.15, y - 1, 0.6, 0.3, 1.2, 2, F).pair(W / 2, y + 0.8, -L / 4, 1.6, 0.3, 1.8, F); b.part('tail', 'body', 0, y + H / 2, L / 2).box(-W / 4, y + H * 0.25, L / 2 - 0.4, W / 2, H * 0.5, 1.6, f).box(-0.15, y - 0.3, L / 2 + 1, 0.3, H + 0.6, T, on(F, { side: T > 4 ? [] : ['', '..', '..***'.slice(0, 5)] }));
  }, pose(p, e) { swim(p, e, n === 'maguro' ? 0.8 : 1); },
});
fishM('aji', 0.8, '#6f9cbc', '#eef2f4', '#8fb2c8'); fishM('sake', 1.1, '#c4604a', '#d8c4b8', '#9a5a4a', { l: 11, pat: (a) => spots(a, fur('#7a3a34'), 0.08) }); fishM('maguro', 1.7, '#2f4f86', '#dfe4ea', '#e8c84a', { l: 11, h: 4.6, w: 3.4 });
model('kingyo', { scale: 0.75, build(b, v) { const c = [['#ee5a28', '#fff0e0'], ['#f8f4ee', '#ea4a30'], ['#3a343c', '#5a525e']][v.vr] || ['#ee5a28', '#fff0e0'], f = v.vr === 1 ? spots(fur(c[0]), fur(c[1]), 0.35, 2) : half(fur(c[0]), fur(c[1]), 0.8), F: Paint = (q, u, w, W, H, s) => { const r = fur(v.vr === 1 ? '#ffe8e0' : c[0], { sp: 0.3 })(q, u, w, W, H, s); return [Math.min(255, r[0] + 20), r[1] + 20, r[2] + 20]; }; b.part('body', 'root', 0, 3, 0).box(-2.2, 1, -2.6, 4.4, 4.6, 5.6, f).box(-1.7, 1.6, -4, 3.4, 3.2, 1.6, on(f, { side: ['', 'k'] })).pair(1.6, 2.8, -3.6, 1, 1.4, 1.4, on(f, { side: ['kk'], n: ['k'] })).box(-0.2, 5.4, -1.6, 0.4, 2.2, 4, F).pair(2, 1.4, -1, 2.4, 0.3, 2, F); b.part('tail', 'body', 0, 3.2, 3).box(-0.2, 1, 2.8, 0.4, 5, 5, F).box(-2.4, 2.6, 3, 4.8, 0.3, 5, F); }, v: (e) => ({ vr: e.vr || 0, col: 0 }), pose(p, e) { swim(p, e, 0.8); } });
model('fugu', {
  build(b) {
    const f = half(spots(fur('#c8a848'), fur('#8a6a2a'), 0.14), fur('#fbf6e6'), 0.55), F = fin('#e8c060'), s = fur('#fff8e0');
    b.part('body', 'root', 0, 4, 0).box(-3, 1, -3, 6, 6, 6.4, on(f, { n: ['', 'k....k', 'w....w', '..nn..', '..nn..'], side: ['', 'k'] }, { n: '#a86a5a' })).pair(3, 3.4, -1, 1.8, 2, 0.4, F).box(-0.2, 7, 0, 0.4, 1.6, 2, F); b.part('tail', 'body', 0, 4, 3.4).box(-1, 3, 3.2, 2, 2, 1.6, f).box(-0.2, 2, 4.4, 0.4, 4, 2.4, F); b.g('sp').at('body'); for (const [x, y, z] of [[-3.8, 2, -2], [-3.8, 5, 1], [3.2, 2, 1], [3.2, 5, -2], [-1.6, 7, -2], [1.4, 7, 1.4], [-1, 0.2, 0], [1.2, 0.2, -2], [-1.6, 3, -3.8], [1.2, 5, -3.8]]) b.box(x, y, z, 0.8, 0.8, 0.8, s); b.g();
  }, pose(p, e) { swim(p, e, 0.8); const k = 1 + (e.vis || 0) * 0.75; p.s('body', k, k, k); }, show: (e) => ((e.vis || 0) > 0.3 ? [{ g: 'sp' }] : []),
});
const ikaBuild = (glowOn: boolean) => (b: MB) => {
  const f = glowOn ? ((q, u, v, w, h, s) => ((u * 5 + v * 7 + (s % 3)) % 9 === 0 ? [120, 240, 255, 230] : fur('#3a4a98')(q, u, v, w, h, s))) as Paint : spots(fur('#e8c4b4'), fur('#c07a6a'), 0.2), t = glowOn ? glow('#5ac8e8') : fur('#d8a090');
  b.part('body', 'root', 0, 7, 0).box(-3, 5, -3, 6, 10, 6, f).box(-2, 15, -2, 4, 2, 4, f).pair(3, 11.6, -0.4, 3, 4, 0.8, f).box(-3.2, 3.4, -3.2, 6.4, 2.6, 6.4, on(f, { side: ['', '.kk', '.kw'] })).pair(3, 3.8, -1, 0.6, 2, 2, on(f, { side: ['kk', 'wk'] })); for (let k = 0; k < 8; k++) { const a = (k / 8) * 2 * PI, x = cos(a) * 2.4, z = sin(a) * 2.4, L = k % 4 === 1 ? 9 : 6; b.part('t' + k, 'body', x, 3.6, z).box(x - 0.6, 3.6 - L, z - 0.6, 1.2, L, 1.2, t); }
};
const ikaPose = (p: Pose, e: any) => { const w = (e.wet > 0.05), s = w ? sin(p.t * 0.16) * 0.5 + 0.5 : 0.1; for (let k = 0; k < 8; k++) { const a = (k / 8) * 2 * PI; p.r('t' + k, -sin(a) * (0.15 + s * 0.6), 0, cos(a) * (0.15 + s * 0.6)); } if (w) { const v = Math.hypot(e.vx, e.vz); p.r('root', Math.min(1.3, v * 14), 0, 0).o('root', 0, 0, 0); } p.s('body', 1 + s * 0.06, 1 - s * 0.05, 1 + s * 0.06); };
model('ika', { build: ikaBuild(false), pose: ikaPose }); model('hotaruika', { scale: 0.8, build: ikaBuild(true), pose: ikaPose });
const KURA = ['#a8c8ff', '#ffb0dc', '#b8ffd8', '#d8b0ff'];
model('kurage', {
  build(b, v) { const c = KURA[v.vr] || KURA[0], f = glow(c, 0.25, 0.8), g2 = glow('#ffffff', 0.15, 0.4); b.part('in', 'root', 0, 8, 0).box(-1.8, 7, -1.8, 3.6, 2.6, 3.6, g2); b.g('bell'); b.part('body', 'root', 0, 8, 0).box(-4, 7, -4, 8, 4, 8, f).box(-3, 11, -3, 6, 1.6, 6, f).box(-4.6, 6, -4.6, 9.2, 1.6, 9.2, stripe(f, g2, (q, u) => u % 2 === 0)); for (let k = 0; k < 6; k++) { const a = (k / 6) * 2 * PI, x = cos(a) * 2.6, z = sin(a) * 2.6; b.part('t' + k, 'body', x, 6, z).box(x - 0.4, -1, z - 0.4, 0.8, 7, 0.8, stripe(f, g2, (q, u, V) => V % 2 === 0)); } b.g(); },
  v: (e) => ({ vr: e.vr || 0, col: 0 }), pose(p) { const s = sin(p.t * 0.2); p.s('body', 1 + s * 0.1, 1 - s * 0.12, 1 + s * 0.1); for (let k = 0; k < 6; k++) { const a = (k / 6) * 2 * PI; p.r('t' + k, sin(p.t * 0.2 - 1 + k) * 0.12 - sin(a) * (0.1 + s * 0.12), 0, cos(a) * (0.1 + s * 0.12)); } }, show: () => [{ g: 'bell', a: 0.62, glow: 0.5 }],
});
model('iruka', {
  build(b) { const f = half(fur('#6f94b8', { n: 0.5 }), fur('#eef4f8', { n: 0.3 }), 0.62), F = fur('#54799e', { n: 0.5 }); b.part('body', 'root', 0, 5, 0).box(-3.5, 2, -6, 7, 7, 12, f).box(-0.5, 9, -1.6, 1, 3.4, 4, F); b.part('head', 'body', 0, 5, -6).box(-3, 2.2, -11, 6, 6, 5.2, on(f, { side: ['', '', '.k', '.w'] })).box(-1.3, 2.4, -14.4, 2.6, 2.4, 3.6, f); b.part('f1', 'body', 3.4, 3.4, -3).box(3.2, 2.8, -4.4, 5, 0.8, 3, F); b.part('f2', 'body', -3.4, 3.4, -3).box(-8.2, 2.8, -4.4, 5, 0.8, 3, F); b.part('tail', 'body', 0, 5, 6).box(-2.2, 3, 5.8, 4.4, 4.4, 6, f); b.part('fl', 'tail', 0, 5, 11.6).box(-6, 4.6, 11, 12, 0.9, 4, F); },
  pose(p, e) { const t = p.t * 0.3; if ((e.wet > 0.05) || !e.ground) { p.r('tail', sin(t) * 0.35).r('fl', sin(t - 0.8) * 0.5).r('body', cos(t) * 0.08); p.r('root', e.vy ? Math.max(-0.9, Math.min(0.9, e.vy * -2.2)) : 0).o('root', 0, 0); } else p.r('tail', sin(t * 0.5) * 0.1); p.r('f1', 0, 0, -0.35 + sin(t) * 0.2).r('f2', 0, 0, 0.35 - sin(t) * 0.2).look('head', 0.4); },
});

// ======================== 空と森 ========================
model('koumori', {
  build(b) { const f = fur('#5a4640', { n: 1.2 }), w = stripe(fur('#7a5650', { n: 0.5 }), fur('#4a322e'), (F, u) => u % 4 === 0); b.part('body', 'root', 0, 6, 0).box(-1.6, 3, -1.4, 3.2, 4.6, 2.8, f); b.part('head', 'body', 0, 7.4, 0).box(-1.8, 7.2, -2, 3.6, 3, 3.2, on(f, { n: ['....', 'k..k', '.pp.'] }, { p: '#e8a0a0' })).pair(0.6, 10, -0.8, 1.8, 2.8, 0.7, on(f, { n: ['.p', 'pp', 'pp'] }, { p: '#d8a090' })); b.part('w1', 'body', 1.6, 6.4, 0).box(1.6, 2.6, 0, 5, 5, 0.4, w); b.part('w3', 'w1', 6.6, 6.4, 0).box(6.6, 3, 0, 5, 4.4, 0.4, w); b.part('w2', 'body', -1.6, 6.4, 0).box(-6.6, 2.6, 0, 5, 5, 0.4, w); b.part('w4', 'w2', -6.6, 6.4, 0).box(-11.6, 3, 0, 5, 4.4, 0.4, w); },
  pose(p, e) { if (e.vr) { p.r('root', PI).o('root', 0, 11, 0).set('w1', 0, 1.35).set('w2', 0, -1.35).set('w3', 0, 1.6).set('w4', 0, -1.6); return; } const f = sin((e.x2 || p.t * 1.3) + p.a * 1.3); p.r('body', 0.5).r('head', -0.4); p.r('w1', 0, f * 0.9).r('w2', 0, -f * 0.9).r('w3', 0, f * 0.7).r('w4', 0, -f * 0.7).o('root', 0, f * 0.6); },
});
model('kodama', { // 芽ぶきの精。葉のマントと提灯花
  build(b) { const f = glow('#dff2b0', 0.16, 0.5), leaf = fur('#6cb84a', { n: 0.8 }), l2 = fur('#4a9438'), pet = glow('#ffd08a', 0.25); b.part('body', 'root', 0, 4, 0).box(-1.6, 1.4, -1.2, 3.2, 3.6, 2.6, f).box(-2.2, 1.8, 0.4, 4.4, 3.4, 1.6, leaf).pair(1.4, 2.6, -1, 1, 2.6, 2.4, l2); b.part('head', 'body', 0, 5, 0).box(-2.6, 4.8, -2.4, 5.2, 4.2, 4.6, on(f, { n: ['', 'g...g', 'g...g', '..m..'] }, { g: '#3a6a3a', m: '#8ab05a' })).box(-0.4, 9, -0.4, 0.8, 1.8, 0.8, l2); b.part('e1', 'head', 0, 10.6, 0).box(0.2, 10.4, -1, 3, 0.6, 2, leaf); b.part('e2', 'head', 0, 10.6, 0).box(-3.2, 10.4, -1, 3, 0.6, 2, leaf); b.part('armR', 'body', 1.8, 4.4, -0.4).box(1.6, 2.6, -1, 0.9, 2, 0.9, f).box(1.4, 1, -1.6, 1.8, 1.8, 1.8, pet); b.part('armL', 'body', -1.8, 4.4, -0.4).box(-2.5, 2.6, -1, 0.9, 2, 0.9, f); },
  pose(p, e) { p.look('head', 0.8); p.o('root', 0, 1 + sin(p.t * 0.12) * 0.8).r('e1', 0, 0, 0.35 + sin(p.t * 0.2) * 0.2).r('e2', 0, 0, -0.35 - sin(p.t * 0.2) * 0.2).r('armR', -0.7 + sin(p.t * 0.1) * 0.1).r('armL', -0.3 - Math.min(1, Math.hypot(e.vx, e.vz) * 6)); if (e.dance) p.r('root', 0, p.t * 0.3); },
});
model('kappa', {
  build(b) { const f = fur('#6aa84e'), l = fur('#d8e09a'), beak = fur('#e8b83a'), shell: Paint = (F, u, v, w, h, s) => fur((u % 3 === 0 || v % 4 === 0) ? '#4a3a24' : '#7a6238')(F, u, v, w, h, s); b.part('body', 'root', 0, 6, 0).box(-3, 5, -2, 6, 8, 4, half(f, f, 1)).box(-2.4, 5.4, -2.4, 4.8, 7, 0.6, stripe(l, fur('#c0c87a'), (F, u, v) => v % 2 === 1)).box(-3.6, 5.4, 2, 7.2, 7.8, 2.4, shell); b.part('head', 'body', 0, 13, 0).box(-3.4, 13, -3, 6.8, 5.6, 6, on(f, { n: ['.......', 'w.....w', 'k.....k'], side: ['', '..w', '..k'] })).box(-1.6, 13.6, -5, 3.2, 1.8, 2.2, beak).box(-4, 17.4, -3.6, 8, 1.4, 7.2, stripe(fur('#3a2a24'), fur('#54403a'), (F, u) => u % 2 === 0)); b.g('dish').box(-2.4, 18.6, -2.4, 4.8, 1, 4.8, on(fur('#f4f0e4'), { u: ['', '.www', '.www', '.www'] }, { w: '#5ab0e0' })).g();
    for (const [n, s] of [['armR', 1], ['armL', -1]] as [string, number][]) b.part(n, 'body', s * 3.6, 12, 0).box(s * 3.9 - 0.9, 5.6, -1, 1.8, 7, 2, f).box(s * 3.9 - 1.3, 4.6, -1.6, 2.6, 1.2, 3, l); for (const [n, s] of [['l1', 1], ['l2', -1]] as [string, number][]) b.part(n, 'root', s * 1.7, 5.4, 0).box(s * 1.7 - 1, 0.6, -1, 2, 5, 2, f).box(s * 1.9 - 1.6, 0, -3.4, 3.2, 0.8, 4.4, l); },
  pose(p, e) { p.look(); const c = cos(p.ls * 0.66) * 1.2 * p.la; p.r('l1', c).r('l2', -c).r('armR', -c * 0.8, 0, 0.12).r('armL', c * 0.8, 0, -0.12); if ((e.wet > 0.05)) { p.r('root', 0.9 * p.la).r('armR', -1.4, 0, sin(p.t * 0.3) * 0.5).r('armL', -1.4, 0, -sin(p.t * 0.3) * 0.5); } if (e.sit || e.t1 > 0) { p.r('head', 0.5).r('body', 0.3); } }, show: () => [{ g: 'dish' }],
});
model('haniwa', { // 土の大番人
  build(b, v) {
    const cr = v.vr, base = fur('#c4814e', { n: 0.9, sp: 0.4 }), f: Paint = (F, u, V, w, h, s) => { const n = sin(u * 1.7 + V * 0.9 + s % 7) + cos(V * 1.4 - u * 0.6 + s % 5); return cr && Math.abs(n) < cr * 0.09 ? [70, 40, 28] : base(F, u, V, w, h, s); }, line = fur('#8a4e2c'), dark = '#3a1f16', band = stripe(f, line, (F, u, V, w, h) => F !== 'u' && F !== 'd' && (V === 1 || V === h - 2));
    b.part('body', 'root', 0, 16, 0).box(-9, 22, -5, 18, 12, 10, on(band, { n: [5, 3, ['..y..y..', '.yjyyjy.', '..y..y..', '...jj...', '...jj...']] }, { y: '#e8c060', j: '#3aa86a' })).box(-7, 15, -4.4, 14, 7.4, 8.8, stripe(f, line, (F, u, V) => (u + V) % 5 === 0 && F !== 'u')).box(-7.6, 13.4, -5, 15.2, 2.4, 10, line);
    b.part('head', 'body', 0, 34, 0).box(-5, 33, -5, 10, 10, 9, on(f, { n: ['', '', '.kkk..kkk.', '.kkk..kkk.', '....nn....', '....nn....', '...kkkk...', '...kkkk...'] }, { k: dark, n: '#a0623a' })).box(-5.6, 41, -5.6, 11.2, 2.4, 10.4, line).box(-3, 43, -3, 6, 2.6, 5.6, f).pair(5, 34, -2, 2.4, 6, 3.4, line).pair(5.2, 32.4, -2.4, 3, 2.4, 4, f);
    for (const [n, s] of [['armR', 1], ['armL', -1]] as [string, number][]) b.part(n, 'body', s * 11, 32, 0).box(s * 11.4 - 2.6, 21, -3, 5.2, 13, 6, band).box(s * 11.4 - 3, 9, -3.4, 6, 12.4, 6.8, stripe(f, line, (F, u, V) => V === 2)).box(s * 11.4 - 3.2, 6.6, -3.6, 6.4, 3, 7.2, f); for (const [n, s] of [['l1', 1], ['l2', -1]] as [string, number][]) b.part(n, 'root', s * 4, 14, 0).box(s * 4 - 3, 2, -3.4, 6, 12.4, 6.8, f).box(s * 4 - 3.4, 0, -4.4, 6.8, 2.4, 8.4, line);
    b.g('fl').at('armR').box(10.4, 6, -6, 0.8, 4, 0.8, fur('#4a9a3a')).box(9.2, 5, -7.4, 3.2, 3, 2.4, on(fur('#f0a0b8'), { n: ['p.p', '.y.', 'p.p'] }, { p: '#ffd0dc', y: '#f8d84a' })).g();
  }, v: (e) => ({ vr: e.maxHp ? Math.min(3, Math.floor((1 - e.hp / e.maxHp) * 4)) : 0, col: 0 }),
  pose(p, e) { p.look('head', 0.7); const c = cos(p.ls * 0.45) * 0.9 * p.la; p.r('l1', c).r('l2', -c).r('armR', -c * 0.7).r('armL', c * 0.7).r('body', 0, 0, sin(p.ls * 0.45) * 0.04 * p.la); if (p.sw > 0) { const k = sin(p.sw * PI); p.r('armR', -2.2 * k).r('armL', -2.2 * k); } if (e.t1 > 0) p.set('armR', -0.9 + sin(p.t * 0.1) * 0.05); }, show: (e) => (e.t1 > 0 ? [{ g: 'fl' }] : []),
});
model('yukidaruma', { // ふた玉の雪だるま。バケツの帽子
  build(b) { const s = fur('#f4f8fc', { n: 0.5, sp: 0.2 }), st = fur('#6a4a30'), red = stripe(fur('#d8402e'), fur('#f4f0e4'), (F, u) => u % 4 === 1), bk = fur('#4a88c8', { n: 0.5 }); b.part('body', 'root', 0, 0, 0).box(-6, 0, -6, 12, 12, 12, on(s, { n: ['', '', '', '.....kk', '.....kk', '', '', '.....kk', '.....kk'] }, { k: '#3a3440' })).box(-5, 12, -5, 10, 1.4, 10, s).box(-4.8, 12.6, -4.8, 9.6, 2, 9.6, red).box(1.6, 8, -6.6, 2.4, 5, 1, red); b.part('head', 'body', 0, 14, 0).box(-4.6, 14, -4.6, 9.2, 8.4, 9.2, on(s, { n: ['', '', '..kk..kk..', '..kk..kk..', '', '..k....k..', '...kkkk...'] }, { k: '#3a3440' })).box(-0.7, 17, -8, 1.4, 1.4, 3.6, fur('#ee8424')); b.g('hat').box(-4, 22, -4, 8, 4, 8, bk).box(-4.6, 21.8, -4.6, 9.2, 1, 9.2, fur('#3a6ea8')).g(); for (const [n, q] of [['armR', 1], ['armL', -1]] as [string, number][]) b.part(n, 'body', q * 5.6, 10, 0, 0, 0, q * 0.5).box(q > 0 ? 5.4 : -13.4, 9.4, -0.5, 8, 1, 1, st).box(q > 0 ? 11 : -12, 10, -0.5, 1, 2.6, 1, st); },
  pose(p) { p.look('head', 1); p.r('armR', 0, sin(p.t * 0.05) * 0.1 + sin(p.sw * PI) * 1.3, 0).r('armL', 0, -sin(p.t * 0.05) * 0.1, 0).o('body', 0, Math.abs(sin(p.ls * 0.5)) * 1.4 * p.la).r('body', 0, 0, sin(p.ls * 0.5) * 0.07 * p.la); }, show: (e) => (e.vr ? [] : [{ g: 'hat' }]),
});
