// 付呪(ふじゅ)。道具に不思議な力をつける
import { Stack, ITEM, elv } from './items';
import { Tool } from '../world/blocks';
import { chance, rint } from '../core/util';

export interface Ench { n: string; ja: string; max: number; w: number; a: number; b: number; r: number; on: string; tip: string; ex?: string; tre?: boolean; curse?: boolean }
// a+b*(lv-1) .. +r が必要な強さの幅
export const ENCH: Ench[] = [
  { n: 'protection', ja: '守り', max: 4, w: 10, a: 1, b: 11, r: 11, on: 'armor', ex: 'prot', tip: 'ダメージを減らす' },
  { n: 'fire_prot', ja: '火よけ', max: 4, w: 5, a: 10, b: 8, r: 8, on: 'armor', ex: 'prot', tip: '火のダメージを減らす' },
  { n: 'blast_prot', ja: '爆風よけ', max: 4, w: 2, a: 5, b: 8, r: 8, on: 'armor', ex: 'prot', tip: '爆発のダメージを減らす' },
  { n: 'proj_prot', ja: '矢よけ', max: 4, w: 5, a: 3, b: 6, r: 6, on: 'armor', ex: 'prot', tip: '飛び道具のダメージを減らす' },
  { n: 'feather', ja: '身軽', max: 4, w: 5, a: 5, b: 6, r: 6, on: 'boots', tip: '落ちたときのダメージを減らす' },
  { n: 'respiration', ja: '水息', max: 3, w: 2, a: 10, b: 10, r: 30, on: 'helmet', tip: '水の中で長く息がつづく' },
  { n: 'aqua', ja: '水中仕事', max: 1, w: 2, a: 1, b: 0, r: 40, on: 'helmet', tip: '水の中でも速く掘れる' },
  { n: 'thorns', ja: 'いばら', max: 3, w: 1, a: 10, b: 20, r: 50, on: 'armor', tip: 'なぐった相手にはね返す' },
  { n: 'depth', ja: '水かき', max: 3, w: 2, a: 10, b: 10, r: 15, on: 'boots', ex: 'feet', tip: '水の中を速く動ける' },
  { n: 'frost', ja: '氷渡り', max: 2, w: 2, a: 10, b: 10, r: 15, on: 'boots', ex: 'feet', tre: true, tip: '水の上を凍らせて歩ける' },
  { n: 'ash_speed', ja: '灰走り', max: 3, w: 1, a: 10, b: 10, r: 15, on: 'boots', tre: true, tip: '灰の砂の上で速くなる' },
  { n: 'sharpness', ja: '鋭い刃', max: 5, w: 10, a: 1, b: 11, r: 20, on: 'melee', ex: 'dmg', tip: '攻撃が強くなる' },
  { n: 'smite', ja: '破魔', max: 5, w: 5, a: 5, b: 8, r: 20, on: 'melee', ex: 'dmg', tip: 'ドロビトやカカシに強い' },
  { n: 'bane', ja: '虫封じ', max: 5, w: 5, a: 5, b: 8, r: 20, on: 'melee', ex: 'dmg', tip: 'クモや虫に強い' },
  { n: 'knockback', ja: '突き飛ばし', max: 2, w: 5, a: 5, b: 20, r: 50, on: 'sword', tip: '相手を遠くへ飛ばす' },
  { n: 'fire_aspect', ja: '炎の刃', max: 2, w: 2, a: 10, b: 20, r: 50, on: 'sword', tip: '相手を燃やす' },
  { n: 'looting', ja: '戦利品', max: 3, w: 2, a: 15, b: 9, r: 50, on: 'sword', tip: '落とし物が増える' },
  { n: 'sweeping', ja: 'なぎ払い', max: 3, w: 2, a: 5, b: 9, r: 15, on: 'sword', tip: 'まわりの敵にも当たる' },
  { n: 'efficiency', ja: '速掘り', max: 5, w: 10, a: 1, b: 10, r: 50, on: 'dig', tip: '掘るのが速くなる' },
  { n: 'silk_touch', ja: 'そのまま採り', max: 1, w: 1, a: 15, b: 0, r: 50, on: 'dig', ex: 'luck', tip: 'ブロックをそのままの形で採る' },
  { n: 'unbreaking', ja: '長持ち', max: 3, w: 5, a: 5, b: 8, r: 50, on: 'any', tip: 'こわれにくくなる' },
  { n: 'fortune', ja: '豊作', max: 3, w: 2, a: 15, b: 9, r: 50, on: 'dig', ex: 'luck', tip: '鉱石や作物がたくさん採れる' },
  { n: 'power', ja: '剛弓', max: 5, w: 10, a: 1, b: 10, r: 15, on: 'bow', tip: '矢が強くなる' },
  { n: 'punch', ja: '衝撃の矢', max: 2, w: 2, a: 12, b: 20, r: 25, on: 'bow', tip: '矢で遠くへ飛ばす' },
  { n: 'flame', ja: '火の矢', max: 1, w: 2, a: 20, b: 0, r: 30, on: 'bow', tip: '矢に火がつく' },
  { n: 'infinity', ja: '無尽の矢', max: 1, w: 1, a: 20, b: 0, r: 30, on: 'bow', ex: 'inf', tip: '矢が1本あれば減らない' },
  { n: 'luck_sea', ja: '大漁', max: 3, w: 2, a: 15, b: 9, r: 50, on: 'rod', tip: '宝物がつれやすい' },
  { n: 'lure', ja: '入れ食い', max: 3, w: 2, a: 15, b: 9, r: 50, on: 'rod', tip: '早くつれる' },
  { n: 'loyalty', ja: '帰りモリ', max: 3, w: 5, a: 12, b: 7, r: 50, on: 'mori', ex: 'mori', tip: '投げても手元に戻る' },
  { n: 'impaling', ja: '水突き', max: 5, w: 2, a: 1, b: 8, r: 20, on: 'mori', tip: '水の生き物に強い' },
  { n: 'riptide', ja: '激流', max: 3, w: 2, a: 17, b: 7, r: 50, on: 'mori', ex: 'mori', tip: '雨や水の中で自分ごと飛ぶ' },
  { n: 'channeling', ja: '雷呼び', max: 1, w: 1, a: 25, b: 0, r: 50, on: 'mori', ex: 'mori2', tip: '嵐の日に雷を落とす' },
  { n: 'multishot', ja: '三本撃ち', max: 1, w: 2, a: 20, b: 0, r: 30, on: 'crossbow', ex: 'cb', tip: '矢を3本同時にうつ' },
  { n: 'quick_charge', ja: '早込め', max: 3, w: 5, a: 12, b: 20, r: 50, on: 'crossbow', tip: '弩の準備が速くなる' },
  { n: 'piercing', ja: '貫き', max: 4, w: 10, a: 1, b: 10, r: 50, on: 'crossbow', ex: 'cb', tip: '矢が相手をつらぬく' },
  { n: 'mending', ja: '経験修理', max: 1, w: 2, a: 25, b: 0, r: 50, on: 'any', ex: 'inf', tre: true, tip: '経験値で自然に直る' },
  { n: 'binding', ja: '外せない呪い', max: 1, w: 1, a: 25, b: 0, r: 25, on: 'wear', tre: true, curse: true, tip: '着けると外せない' },
  { n: 'vanishing', ja: '消える呪い', max: 1, w: 1, a: 25, b: 0, r: 25, on: 'any', tre: true, curse: true, tip: 'たおれると消える' },
];
export const EN: Record<string, Ench> = {};
for (const e of ENCH) EN[e.n] = e;
const ROM = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
export const enchName = (n: string, l: number) => (EN[n] ? EN[n].ja + (EN[n].max > 1 || l > 1 ? ' ' + (ROM[l] || l) : '') : n);

export function canEnch(e: Ench, i: string): boolean {
  const d = ITEM[i]; if (!d) return false;
  if (i === 'book' || i === 'enchanted_book') return true;
  switch (e.on) {
    case 'any': return d.dur > 0;
    case 'wear': return d.slot >= 0;
    case 'armor': return d.slot >= 0 && d.def > 0;
    case 'helmet': return d.slot === 0 && d.def > 0;
    case 'boots': return d.slot === 3;
    case 'sword': return d.tool === Tool.SWORD;
    case 'melee': return d.tool === Tool.SWORD || d.tool === Tool.AXE;
    case 'dig': return d.tool === Tool.PICK || d.tool === Tool.AXE || d.tool === Tool.SHOVEL || d.tool === Tool.HOE || (d.tool === Tool.SHEARS && e.n === 'efficiency');
    case 'bow': return i === 'bow'; case 'crossbow': return i === 'crossbow'; case 'mori': return i === 'mori'; case 'rod': return i === 'fishing_rod';
  }
  return false;
}
export const clash = (a: Ench, b: Ench) => a !== b && !!a.ex && (a.ex === b.ex || (a.ex === 'mori2' && b.n === 'riptide') || (b.ex === 'mori2' && a.n === 'riptide'));
export const enchantable = (s: Stack) => !!s && !s.e && !!ITEM[s.i] && ITEM[s.i].ench > 0 && s.n >= 1;

/** 強さlvで付く付呪を決める */
export function roll(s: Stack, lv: number, rng: () => number, treasure = false): Record<string, number> {
  const en = ITEM[s.i].ench || 1;
  let k = lv + 1 + Math.floor(rng() * (en / 4 + 1)) + Math.floor(rng() * (en / 4 + 1));
  k = Math.max(1, Math.round(k + k * (rng() + rng() - 1) * 0.15));
  const list = () => { const o: [Ench, number][] = []; for (const e of ENCH) { if ((e.tre || e.curse) && !treasure) continue; if (!canEnch(e, s.i)) continue; for (let l = e.max; l >= 1; l--) { const lo = e.a + e.b * (l - 1); if (k >= lo && k <= lo + e.r) { o.push([e, l]); break; } } } return o; };
  let c = list(); const out: Record<string, number> = {};
  const take = () => { let t = 0; for (const q of c) t += q[0].w; let r = rng() * t; for (const q of c) { r -= q[0].w; if (r <= 0) return q; } return c[c.length - 1]; };
  if (!c.length) return s.i === 'book' || ITEM[s.i].dur ? { unbreaking: 1 } : {};
  const f = take(); out[f[0].n] = f[1];
  while (rng() < (k + 1) / 50) {
    c = c.filter((q) => !out[q[0].n] && !Object.keys(out).some((n) => clash(EN[n], q[0])));
    if (!c.length) break;
    const q = take(); out[q[0].n] = q[1]; k = k >> 1;
  }
  return out;
}
export function enchanted(s: Stack, lv: number, treasure = false): Stack {
  const e = roll(s, lv, Math.random, treasure);
  if (s.i === 'book') return { i: 'enchanted_book', n: 1, e };
  return { ...s, e };
}
/** 道具を1回使って減らす。こわれたらtrue */
export function wear(s: Stack, n = 1): boolean {
  const d = ITEM[s.i]; if (!d || !d.dur || s.x?.unbreakable) return false;
  const u = elv(s, 'unbreaking');
  for (let k = 0; k < n; k++) { if (u && (d.slot >= 0 ? !chance(0.6 + 0.4 / (u + 1)) : rint(u + 1) > 0)) continue; s.d = (s.d || 0) + 1; }
  return (s.d || 0) >= d.dur;
}
