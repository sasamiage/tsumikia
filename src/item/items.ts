// アイテムの登録簿。ブロックのアイテムもここで作る
import { B, BLOCKS, COLORS, Tool, WOODS } from '../world/blocks';

/** w=金床で手を入れた回数 */
export interface Stack { i: string; n: number; d?: number; e?: Record<string, number>; nm?: string; x?: any; w?: number }
export interface Food { h: number; s: number; fx?: [string, number, number, number][]; t?: number; any?: boolean; ret?: string; drink?: boolean }
export interface ItemDef {
  name: string; ja: string; max: number; group: string; tex: string; block: number;
  tool: Tool; lvl: number; speed: number; dmg: number; as: number; dur: number; mat: string;
  slot: number; def: number; tough: number; kb: number; ench: number; repair: string;
  food: Food; use: string; fuel: number; color: number; glow: boolean; hidden: boolean; tip: string; x: any; big: boolean; order: number;
}
export const ITEMS: ItemDef[] = [];
export const ITEM: Record<string, ItemDef> = Object.create(null);

export function reg(name: string, ja: string, p: Partial<ItemDef> = {}): ItemDef {
  const d: ItemDef = {
    name, ja, max: p.max ?? (p.dur || p.slot >= 0 ? 1 : 64), group: 'mat', tex: name, block: -1, tool: Tool.NONE, lvl: 0, speed: 1, dmg: 1, as: 4, dur: 0, mat: '',
    slot: -1, def: 0, tough: 0, kb: 0, ench: 0, repair: '', food: null, use: '', fuel: 0, color: -1, glow: false, hidden: false, tip: '', x: null, big: false, order: ITEMS.length, ...p,
  };
  if (ITEM[name]) throw new Error('アイテム名の重複: ' + name);
  ITEMS.push(d); ITEM[name] = d;
  return d;
}
// ======== ブロック ========
const NO_ITEM = new Set(['air']);
for (const b of BLOCKS) {
  if (b.hidden || NO_ITEM.has(b.name)) continue;
  const fam = b.family, wood = !!b.wood && !['emberwood', 'azurewood'].includes(b.wood);
  let fuel = 0;
  if (wood) fuel = fam === 'slab' ? 150 : fam === 'sapling' ? 100 : fam === 'button' ? 100 : fam === 'door' || fam === 'sign' ? 200 : fam === 'leaves' ? 0 : 300;
  if (fam === 'wool') fuel = 100; if (fam === 'carpet') fuel = 67;
  reg(b.name, b.ja, {
    group: b.group, block: b.id, tex: b.item === 'flat' ? 'b:' + (b.flat || (typeof b.tex === 'string' ? b.tex : b.tex.all || b.tex.side || b.name)) : '',
    fuel, color: b.color, max: fam === 'sign' || fam === 'nobori' ? 16 : fam === 'bed' || b.name === 'cake' || b.name === 'furoshiki' ? 1 : 64,
    slot: b.name === 'carved_pumpkin' || b.name === 'haniwa_head' ? 0 : -1,
  });
}
for (const [n, f] of Object.entries({ bamboo: 50, scaffold: 400, ladder: 300, chest: 300, trapped_chest: 300, barrel: 300, crafting_table: 300, bookshelf: 300, lectern: 300, loom: 300, cartography: 300, smithing_table: 300, composter: 300, note_block: 300, phonograph: 300, daylight_sensor: 300, night_sensor: 300, coal_block: 16000, hay: 0, dead_bush: 100, straw_mat: 100, tatami: 100 })) if (ITEM[n]) ITEM[n].fuel = f;
if (ITEM.rail) ITEM.rail.tex = 'b:rail';

// ======== 素材 ========
const m = (n: string, ja: string, p: Partial<ItemDef> = {}) => reg(n, ja, { group: 'mat', ...p });
m('stick', '棒', { fuel: 100 });
m('coal', '石炭', { fuel: 1600 }); m('charcoal', '木炭', { fuel: 1600 });
m('raw_copper', '銅の原石'); m('raw_iron', '鉄の原石'); m('raw_gold', '金の原石'); m('raw_meteor', '隕鉄の原石');
m('copper_ingot', '銅のインゴット'); m('iron_ingot', '鉄のインゴット'); m('gold_ingot', '金のインゴット'); m('meteor_shard', '隕鉄のかけら'); m('meteor_ingot', '隕鉄のインゴット');
m('iron_nugget', '鉄の粒'); m('gold_nugget', '金の粒');
m('diamond', 'ダイヤモンド'); m('jade', 'ヒスイ', { tip: 'ドングリ族のお金' }); m('azurite', '群青石', { tip: '付呪に使う' }); m('quartz', '水晶'); m('amethyst_shard', '紫水晶のかけら');
m('thunder_dust', '雷石の粉', { use: 'wire', tip: '地面に置くと回路の線になる' }); m('shine_dust', '輝石の粉'); m('ryugu_shard', '竜宮石のかけら'); m('ryugu_crystal', '竜宮の結晶');
m('flint', '火打ち石'); m('clay_ball', '粘土玉'); m('brick', 'レンガ'); m('scorched_brick', '焦土レンガ');
m('string', '糸', {}); m('feather', '羽'); m('leather', '革'); m('rabbit_hide', 'ウサギの皮'); m('rabbit_foot', 'ウサギの足'); m('bone', '骨'); m('bone_meal', '骨粉', { use: 'bonemeal', tip: '植物を育てる' });
m('gunpowder', '火薬'); m('jelly_ball', 'プルン玉'); m('washi', '和紙'); m('book', '本', { ench: 1 }); m('sugar', '砂糖'); m('honeycomb', 'ミツロウ', { use: 'wax' });
m('straw', 'わら'); m('soybean', '大豆', { use: 'plant', x: 'soybean', food: null, tip: '畑にまける' });
m('ember_rod', '炎の芯', { fuel: 2400 }); m('ember_powder', '炎の粉', { tip: '調合の燃料にもなる' }); m('ember_jelly', '溶岩プルン'); m('fugu_tear', '火フグの涙');
m('spider_eye', '毒グモの目', { food: { h: 2, s: 3.2, fx: [['poison', 100, 0, 1]] } }); m('ferment_eye', '発酵した目');
m('tengu_feather', '天狗の羽根'); m('star_breath', '星の息吹', { use: '' }); m('hako_shell', 'ハコガイの殻'); m('magatama', '勾玉', { glow: true, tip: '祈りの灯を作れる' }); m('serpent_scale', '大蛇のうろこ');
m('sea_heart', '海の心'); m('spider_crystal', 'クモ水晶'); m('mystic_washi', 'お札');
m('glass_bottle', '空きびん', { use: 'bottle' });
m('star_eye', '星の瞳', { use: 'star_eye', tip: '投げると星見の神殿の方へ飛ぶ' });
m('meteor_template', '隕鉄の鍛造書', { tip: '鍛冶台でダイヤの道具を隕鉄に' });
for (const c of COLORS) m(c.n + '_dye', c.ja + '色の染料', { color: COLORS.indexOf(c), use: 'dye' });
m('star_crystal_item', '星の結晶', { use: 'star_crystal', glow: true, tip: '黒曜石の上に置く。とても危ない' });

// ======== 食べ物 ========
const f = (n: string, ja: string, h: number, s: number, p: Partial<ItemDef> = {}, fo: Partial<Food> = {}) => reg(n, ja, { group: 'food', ...p, food: { h, s, ...fo } });
f('apple', 'りんご', 4, 2.4);
f('golden_apple', '金のりんご', 4, 9.6, {}, { any: true, fx: [['regen', 100, 1, 1], ['absorb', 2400, 0, 1]] });
f('god_apple', '神のりんご', 4, 9.6, { glow: true }, { any: true, fx: [['regen', 400, 1, 1], ['absorb', 2400, 3, 1], ['resist', 6000, 0, 1], ['fireres', 6000, 0, 1]] });
f('bread', 'パン', 5, 6); f('cookie', 'クッキー', 2, 0.4);
f('cooked_rice', '炊いたお米', 2, 2, {}, { t: 20 }); f('amazake', '甘酒', 3, 4, { max: 16, tip: '勾玉の祭壇にお供えできる' }, { ret: 'glass_bottle', drink: true });
f('rice_bowl', 'ごはん', 5, 5, { max: 16 }, { ret: 'bowl' });
f('onigiri', 'おにぎり', 6, 7.2); f('grilled_onigiri', '焼きおにぎり', 7, 9);
f('mochi', 'もち', 4, 6); f('dango', '団子', 5, 4, {}, { t: 20 });
f('sushi_maguro', 'マグロ寿司', 7, 9.6); f('sushi_sake', 'サケ寿司', 6, 8); f('sushi_ebi', 'カニカマ寿司', 5, 6); f('inari', 'いなり寿司', 6, 6, { tip: 'キツネの大好物' });
f('tofu', '豆腐', 3, 3); f('fried_tofu', '油あげ', 4, 4.8); f('miso', 'みそ', 1, 1, { max: 64 });
f('miso_soup', 'みそ汁', 6, 7.2, { max: 16 }, { ret: 'bowl' }); f('oden', 'おでん', 9, 12, { max: 16 }, { ret: 'bowl' }); f('udon', 'うどん', 8, 10, { max: 16 }, { ret: 'bowl' }); f('ramen', 'ラーメン', 10, 14, { max: 16 }, { ret: 'bowl', fx: [['speed', 400, 0, 1]] });
f('nabe', '鍋', 10, 12, { max: 16 }, { ret: 'bowl', fx: [['regen', 100, 0, 1]] }); f('mushroom_stew', 'キノコ汁', 6, 7.2, { max: 16 }, { ret: 'bowl' }); f('rabbit_stew', 'ウサギ汁', 10, 12, { max: 16 }, { ret: 'bowl' });
f('tempura', '天ぷら', 7, 8); f('curry', 'カレーライス', 10, 13, { max: 16 }, { ret: 'bowl', fx: [['strength', 300, 0, 1]] });
f('carrot', 'ニンジン', 3, 3.6, { use: 'plant', x: 'carrots' }); f('golden_carrot', '金のニンジン', 6, 14.4);
f('potato', 'ジャガイモ', 1, 0.6, { use: 'plant', x: 'potatoes' }); f('baked_potato', '焼きイモ', 5, 6); f('bad_potato', '青いイモ', 2, 1.2, {}, { fx: [['poison', 100, 0, 0.6]] });
f('daikon_root', '大根', 2, 1.2); f('pickles', 'たくあん', 3, 3);
f('melon_slice', 'スイカ', 2, 1.2, {}, { t: 20 }); f('gold_melon', '金のスイカ', 2, 2); f('berries', 'キイチゴ', 2, 0.4, { use: 'plant', x: 'berry_bush' }, { t: 20 });
f('pumpkin_manju', 'かぼちゃまんじゅう', 8, 4.8); f('nori', '焼きのり', 1, 0.6, { fuel: 0 }, { t: 16 }); f('honey_bottle', 'ハチミツ', 6, 1.2, { max: 16 }, { ret: 'glass_bottle', any: true, drink: true });
f('raw_beef', '生のケウシ肉', 3, 1.8); f('steak', 'ステーキ', 8, 12.8); f('raw_boar', '生のシシ肉', 3, 1.8); f('cooked_boar', '焼きシシ肉', 8, 12.8);
f('raw_mutton', '生のモフリ肉', 2, 1.2); f('cooked_mutton', '焼きモフリ肉', 6, 9.6); f('raw_chicken', '生のコッコ肉', 2, 1.2, {}, { fx: [['hunger', 600, 0, 0.3]] }); f('cooked_chicken', '焼き鳥', 6, 7.2);
f('raw_rabbit', '生のウサギ肉', 3, 1.8); f('cooked_rabbit', '焼きウサギ肉', 5, 6); f('raw_venison', '生のシカ肉', 3, 1.8); f('cooked_venison', '焼きシカ肉', 7, 11);
f('aji', 'アジ', 2, 0.4); f('cooked_aji', '焼きアジ', 5, 6); f('sake', 'サケ', 2, 0.4); f('cooked_sake', '焼きサケ', 6, 9.6); f('maguro', 'マグロ', 3, 1); f('fugu', 'フグ', 1, 0.2, {}, { fx: [['poison', 1200, 1, 1], ['hunger', 300, 2, 1], ['nausea', 300, 0, 1]] }); f('kingyo', '金魚', 1, 0.2); f('kani', 'カニ', 3, 2);
f('mud_lump', '泥のかたまり', 2, 0.4, {}, { fx: [['hunger', 600, 0, 0.8]] });
f('warp_fruit', '星の実', 4, 2.4, {}, { any: true }); f('egg_dish', '玉子焼き', 5, 6);
ITEM.warp_fruit.use = 'warp_fruit';
reg('bowl', 'おわん', { group: 'mat', fuel: 100 });
reg('milk_bucket', '牛乳バケツ', { group: 'food', max: 1, food: { h: 0, s: 0, any: true, ret: 'bucket', drink: true }, use: 'milk' });
reg('egg', '卵', { group: 'food', max: 16, use: 'throw' });
reg('wheat_item', '小麦', { group: 'food' }); reg('rice_item', '米', { group: 'food', use: 'plant', x: 'rice', tip: '水をはった田んぼに植える' });
reg('wheat_seeds', '小麦の種', { group: 'food', use: 'plant', x: 'wheat' }); reg('melon_seeds', 'スイカの種', { group: 'food', use: 'plant', x: 'melon_stem' }); reg('pumpkin_seeds', 'カボチャの種', { group: 'food', use: 'plant', x: 'pumpkin_stem' }); reg('daikon_seeds', '大根の種', { group: 'food', use: 'plant', x: 'daikon' });

// ======== 道具 ========
export interface Mat { n: string; ja: string; lvl: number; speed: number; dur: number; atk: number; ench: number; rep: string }
export const TOOL_MATS: Mat[] = [
  { n: 'wooden', ja: '木', lvl: 1, speed: 2, dur: 59, atk: 0, ench: 15, rep: '#planks' },
  { n: 'stone', ja: '石', lvl: 2, speed: 4, dur: 131, atk: 1, ench: 5, rep: '#cobble' },
  { n: 'copper', ja: '銅', lvl: 2, speed: 5, dur: 190, atk: 1, ench: 13, rep: 'copper_ingot' },
  { n: 'iron', ja: '鉄', lvl: 3, speed: 6, dur: 250, atk: 2, ench: 14, rep: 'iron_ingot' },
  { n: 'golden', ja: '金', lvl: 1, speed: 12, dur: 32, atk: 0, ench: 22, rep: 'gold_ingot' },
  { n: 'diamond', ja: 'ダイヤ', lvl: 4, speed: 8, dur: 1561, atk: 3, ench: 10, rep: 'diamond' },
  { n: 'meteor', ja: '隕鉄', lvl: 5, speed: 9, dur: 2031, atk: 4, ench: 15, rep: 'meteor_ingot' },
];
for (const t of TOOL_MATS) {
  const c = { group: 'tool', max: 1, dur: t.dur, mat: t.n, ench: t.ench, repair: t.rep, lvl: t.lvl, fuel: t.n === 'wooden' ? 200 : 0, big: true };
  reg(t.n + '_sword', t.n === 'wooden' ? '木刀' : t.ja + 'の刀', { ...c, tool: Tool.SWORD, dmg: 4 + t.atk, as: 1.6, speed: 1.5 });
  reg(t.n + '_pickaxe', t.ja + 'のツルハシ', { ...c, tool: Tool.PICK, dmg: 2 + t.atk, as: 1.2, speed: t.speed });
  reg(t.n + '_axe', t.ja + 'の斧', { ...c, tool: Tool.AXE, dmg: [7, 9, 9, 9, 7, 9, 10][TOOL_MATS.indexOf(t)], as: 1, speed: t.speed, use: 'axe' });
  reg(t.n + '_shovel', t.ja + 'のシャベル', { ...c, tool: Tool.SHOVEL, dmg: 2.5 + t.atk, as: 1, speed: t.speed, use: 'shovel' });
  reg(t.n + '_hoe', t.ja + 'のクワ', { ...c, tool: Tool.HOE, dmg: 1, as: 1 + t.atk, speed: t.speed, use: 'hoe' });
}
export const ARMOR_MATS: { n: string; ja: string; def: number[]; dur: number; tough: number; kb: number; ench: number; rep: string }[] = [
  { n: 'leather', ja: '革', def: [1, 3, 2, 1], dur: 5, tough: 0, kb: 0, ench: 15, rep: 'leather' },
  { n: 'copper', ja: '銅', def: [2, 4, 3, 1], dur: 11, tough: 0, kb: 0, ench: 8, rep: 'copper_ingot' },
  { n: 'chain', ja: '鎖', def: [2, 5, 4, 1], dur: 15, tough: 0, kb: 0, ench: 12, rep: 'iron_ingot' },
  { n: 'iron', ja: '鉄', def: [2, 6, 5, 2], dur: 15, tough: 0, kb: 0, ench: 9, rep: 'iron_ingot' },
  { n: 'golden', ja: '金', def: [2, 5, 3, 1], dur: 7, tough: 0, kb: 0, ench: 25, rep: 'gold_ingot' },
  { n: 'diamond', ja: 'ダイヤ', def: [3, 8, 6, 3], dur: 33, tough: 2, kb: 0, ench: 10, rep: 'diamond' },
  { n: 'meteor', ja: '隕鉄', def: [3, 8, 6, 3], dur: 37, tough: 3, kb: 0.1, ench: 15, rep: 'meteor_ingot' },
];
export const ARMOR_SLOTS = ['helmet', 'chestplate', 'leggings', 'boots'];
const ARMOR_JA = ['のかぶと', 'のよろい', 'のすね当て', 'のくつ'];
for (const a of ARMOR_MATS) for (let k = 0; k < 4; k++) reg(a.n + '_' + ARMOR_SLOTS[k], a.ja + ARMOR_JA[k], { group: 'tool', max: 1, slot: k, def: a.def[k], tough: a.tough, kb: a.kb, dur: [11, 16, 15, 13][k] * a.dur, mat: a.n, ench: a.ench, repair: a.rep });
reg('kappa_dish', 'カッパの皿', { group: 'tool', max: 1, slot: 0, def: 2, dur: 275, mat: 'kappa', ench: 9, repair: 'ryugu_shard', tip: '水の中で10秒長く息がつづく' });
reg('tengu_wings', '天狗の翼', { group: 'tool', max: 1, slot: 1, def: 0, dur: 432, mat: 'tengu', ench: 1, repair: 'tengu_feather', tip: '落ちながらジャンプで滑空' });
const t = (n: string, ja: string, p: Partial<ItemDef> = {}) => reg(n, ja, { group: 'tool', max: 1, ...p });
t('bow', '弓', { dur: 384, use: 'bow', ench: 1, big: true, repair: 'string' }); t('crossbow', '弩', { dur: 465, use: 'crossbow', ench: 1, repair: 'string' });
t('arrow', '矢', { max: 64 }); t('glow_arrow', '光る矢', { max: 64 });
t('mori', '竜宮のモリ', { dur: 250, dmg: 9, as: 1.1, use: 'trident', ench: 1, big: true, repair: 'ryugu_crystal' });
t('kusanagi', '草薙の剣', { dur: 2500, dmg: 9, as: 1.7, tool: Tool.SWORD, speed: 1.5, ench: 18, big: true, glow: true, repair: 'serpent_scale', use: 'kusanagi', tip: '使うと風の刃を飛ばす' });
t('shield', '盾', { dur: 336, use: 'shield', repair: '#planks', ench: 1 });
t('shears', 'ハサミ', { dur: 238, tool: Tool.SHEARS, speed: 5, use: 'shears', ench: 1, repair: 'iron_ingot' });
t('flint_and_steel', '火打ち金', { dur: 64, use: 'ignite', ench: 1, repair: 'iron_ingot' }); t('fire_charge', '火の玉', { max: 64, use: 'ignite' });
t('fishing_rod', '釣りざお', { dur: 64, use: 'fish', ench: 1, big: true, repair: 'string' }); t('carrot_rod', 'ニンジンつきさお', { dur: 25, big: true, use: 'carrot_rod', tip: 'ウリボに乗って走らせる' });
t('brush', 'ハケ', { dur: 64, use: '' , hidden: true });
t('bucket', 'バケツ', { max: 16, use: 'bucket' }); t('water_bucket', '水バケツ', { use: 'bucket', x: 'water' }); t('snow_bucket', '新雪バケツ', { use: 'bucket', x: 'fresh_snow' }); t('lava_bucket', '溶岩バケツ', { use: 'bucket', x: 'lava', fuel: 20000 });
for (const [n, ja] of [['aji', 'アジ'], ['sake', 'サケ'], ['fugu', 'フグ'], ['kingyo', '金魚'], ['maguro', 'マグロ']]) t(n + '_bucket', ja + 'バケツ', { use: 'bucket', x: 'water:' + n });
t('compass', '羅針盤', { max: 64, tip: '初めの場所をさす' }); t('clock', '和時計', { max: 64, tip: '時刻がわかる' }); t('map', '白地図', { max: 64, use: 'map' }); t('filled_map', '地図', { max: 1, use: 'map', hidden: true });
t('spyglass', '遠眼鏡', { use: 'spyglass' }); t('lead', '手綱', { max: 64, use: 'lead' }); t('name_tag', '名札', { max: 64, use: 'name' }); t('saddle', '鞍', { use: 'saddle' });
for (const [n, ja, d] of [['leather', '革', 3], ['iron', '鉄', 5], ['golden', '金', 7], ['diamond', 'ダイヤ', 11]] as any) t(n + '_horse_armor', ja + 'の馬よろい', { x: d, use: 'saddle', mat: n });
t('omamori', '身代わりのお守り', { tip: '手に持っていると一度だけ命を守る' }); t('warp_orb', '転移珠', { max: 16, use: 'throw' }); t('snowball', '雪玉', { max: 16, use: 'throw' }); t('xp_bottle', '経験のびん', { max: 64, use: 'throw', glow: true });
t('firework', '花火', { max: 64, use: 'firework' }); t('wind_charge', '風の玉', { max: 64, use: 'throw' });
t('book_quill', '筆と帳面', { max: 1, use: 'book' }); t('written_book', '書き上げた本', { max: 16, use: 'book', hidden: true, glow: true }); t('enchanted_book', '付呪の本', { max: 1, glow: true, hidden: true });
t('minecart', 'トロッコ', { use: 'cart' }); t('chest_minecart', '荷物トロッコ', { use: 'cart' }); t('furnace_minecart', 'かまどトロッコ', { use: 'cart' }); t('hopper_minecart', 'ホッパートロッコ', { use: 'cart' }); t('keg_minecart', '爆薬トロッコ', { use: 'cart' });
for (const w of WOODS) { if (w.n === 'emberwood' || w.n === 'azurewood') continue; t(w.n + '_boat', w.ja + 'の舟', { use: 'boat', x: w.n, fuel: 1200 }); }
t('chest_boat', '荷物舟', { use: 'boat', x: 'oak:chest' });
t('armor_stand', '鎧かけ', { max: 16, use: 'armor_stand', group: 'deco' }); t('item_frame', '額ぶち', { max: 64, use: 'frame', group: 'deco' }); t('painting', '掛け軸', { max: 64, use: 'painting', group: 'deco' });
export const DISCS: [string, string, string][] = [['disc_sakura', '桜色の盤', '桜舞う道'], ['disc_umi', '海色の盤', '竜宮の夢'], ['disc_yama', '山色の盤', '山のあさ'], ['disc_yoru', '夜色の盤', 'ホタルの夜'], ['disc_matsuri', '祭色の盤', 'まつりばやし'], ['disc_homura', '炎色の盤', 'ほむら'], ['disc_hoshi', '星色の盤', '星わたり'], ['disc_yuki', '雪色の盤', '雪あかり'], ['disc_oni', '鬼色の盤', '鬼ごっこ']];
for (const [n, ja, s] of DISCS) reg(n, ja, { group: 'tool', max: 1, use: '', x: s, tip: '蓄音機で「' + s + '」が流れる' });

// ======== 薬 ========
export const POTIONS: Record<string, { ja: string; fx: [string, number, number][]; col: number }> = {
  water: { ja: '水', fx: [], col: 0x3a68d8 }, awkward: { ja: '妙な薬', fx: [], col: 0x4a78c8 },
};
const PO: [string, string, number, string, number, number, number][] = [ // 名前, 日本語, 色, 効果, 時間, 延長, 強化(段階2の時間。0なら無し)
  ['speed', '俊足', 0x7fd4e8, 'speed', 3600, 9600, 1800], ['slow', '鈍足', 0x5a6c81, 'slow', 1800, 4800, 400], ['strength', '怪力', 0xc2352b, 'strength', 3600, 9600, 1800], ['heal', '治癒', 0xf0384a, 'heal', 1, 0, 1], ['harm', '負傷', 0x5a1420, 'harm', 1, 0, 1],
  ['jump', '跳躍', 0x4fe05a, 'jump', 3600, 9600, 1800], ['regen', '再生', 0xe86fb8, 'regen', 900, 1800, 450], ['fireres', '耐火', 0xe8a23a, 'fireres', 3600, 9600, 0], ['waterb', '水中呼吸', 0x3a5ad0, 'waterb', 3600, 9600, 0],
  ['invis', '透明', 0xa8b0c0, 'invis', 3600, 9600, 0], ['night', '暗視', 0x2a3ab8, 'night', 3600, 9600, 0], ['weak', '弱化', 0x5c5c5c, 'weak', 1800, 4800, 0], ['poison', '毒', 0x5a9a3a, 'poison', 900, 1800, 432], ['slowfall', 'ゆっくり落下', 0xf0ead0, 'slowfall', 1800, 4800, 0], ['resist', '守護', 0x8a7a6a, 'resist', 1800, 4800, 900], ['luck', '幸運', 0x59c06a, 'luck', 6000, 0, 0],
];
for (const [n, ja, col, e, a, l, s2] of PO) {
  POTIONS[n] = { ja: ja + 'の薬', fx: [[e, a, 0]], col };
  if (l) POTIONS[n + '+'] = { ja: ja + 'の薬(長)', fx: [[e, l, 0]], col };
  if (s2) POTIONS[n + '2'] = { ja: ja + 'の薬II', fx: [[e, s2, n === 'slow' ? 3 : 1]], col };
}
export const potionStack = (kind: string, form = 'potion', n = 1): Stack => ({ i: form, n, x: kind });
reg('potion', '薬', { group: 'food', max: 1, use: 'potion', hidden: true }); reg('splash_potion', '投げる薬', { group: 'tool', max: 1, use: 'throw', hidden: true }); reg('linger_potion', 'ただよう薬', { group: 'tool', max: 1, use: 'throw', hidden: true }); reg('tipped_arrow', '薬の矢', { group: 'tool', max: 64, hidden: true });

// ======== 生き物の卵 ========(名前はmobsの登録側で足す)
export const EGGS: string[] = [];
export function regEgg(mob: string, ja: string, a: number, b: number) { EGGS.push(mob); reg('egg_' + mob, ja + 'の卵', { group: 'egg', use: 'spawn_egg', x: mob, tex: 'egg:' + a.toString(16).padStart(6, '0') + ':' + b.toString(16).padStart(6, '0') }); }

// ======== 小道具 ========
export const mk = (i: string, n = 1, p: Partial<Stack> = {}): Stack => ({ i, n, ...p });
export const maxOf = (s: Stack) => { const d = ITEM[s.i]; return d ? d.max : 64; };
const xkey = (s: Stack) => (s.x === undefined ? '' : typeof s.x === 'object' ? JSON.stringify(s.x) : String(s.x));
const ekey = (s: Stack) => (s.e ? JSON.stringify(s.e) : '');
/** 重ねられる同じ物か */
export const same = (a: Stack, b: Stack) => !!a && !!b && a.i === b.i && (a.d || 0) === (b.d || 0) && (a.nm || '') === (b.nm || '') && ekey(a) === ekey(b) && xkey(a) === xkey(b);
export const copy = (s: Stack, n = s.n): Stack => (s ? { ...s, n, e: s.e ? { ...s.e } : undefined, x: s.x && typeof s.x === 'object' ? JSON.parse(JSON.stringify(s.x)) : s.x } : null);
/** 保存データの中にある、今のゲームに無いアイテムを取りのぞく(版が変わっても世界が開けるように) */
export function sane(o: any): any { if (Array.isArray(o)) { for (let k = 0; k < o.length; k++) o[k] = sane(o[k]); return o; } if (!o || typeof o !== 'object' || ArrayBuffer.isView(o) || o instanceof ArrayBuffer) return o; if (typeof o.i === 'string' && typeof o.n === 'number' && !ITEM[o.i]) return null; for (const k in o) { const v = o[k]; if (v && typeof v === 'object') o[k] = sane(v); } return o; }
export const blockOf = (s: Stack) => (s && ITEM[s.i] ? ITEM[s.i].block : -1);
export const elv = (s: Stack, name: string) => (s && s.e && s.e[name]) || 0;
export function stackName(s: Stack): string {
  const d = ITEM[s.i]; if (!d) return s.i;
  if (s.nm) return s.nm;
  if (s.i === 'potion' || s.i === 'splash_potion' || s.i === 'linger_potion' || s.i === 'tipped_arrow') {
    const p = POTIONS[s.x] || POTIONS.water;
    const nm = s.x === 'water' || !s.x ? (s.i === 'potion' ? '水びん' : '水') : p.ja;
    return s.i === 'splash_potion' ? '投げる' + nm : s.i === 'linger_potion' ? 'ただよう' + nm : s.i === 'tipped_arrow' ? nm.replace('の薬', '') + 'の矢' : nm;
  }
  if (s.i === 'written_book' && s.x?.title) return s.x.title;
  if (s.i === 'filled_map' && s.x?.t) return s.x.t;
  return d.ja;
}
/** 材料の仲間分け */
export const TAGS: Record<string, string[]> = {};
const tag = (n: string, f: (d: ItemDef) => boolean) => (TAGS[n] = ITEMS.filter(f).map((d) => d.name));
const fam = (d: ItemDef) => (d.block >= 0 ? BLOCKS[d.block].family : '');
tag('planks', (d) => fam(d) === 'planks'); tag('logs', (d) => fam(d) === 'log'); tag('wool', (d) => fam(d) === 'wool'); tag('leaves', (d) => fam(d) === 'leaves'); tag('sapling', (d) => fam(d) === 'sapling');
tag('flower', (d) => fam(d) === 'flower' || fam(d) === 'tallflower'); tag('wooden_slab', (d) => fam(d) === 'slab' && !!BLOCKS[d.block].wood); tag('bed', (d) => fam(d) === 'bed'); tag('carpet', (d) => fam(d) === 'carpet');
tag('cobble', (d) => ['cobble', 'deep_cobble', 'blackstone'].includes(d.name)); tag('stonelike', (d) => ['stone', 'cobble', 'deep_cobble', 'deepstone', 'blackstone', 'andesite', 'diorite', 'granite'].includes(d.name));
tag('coals', (d) => d.name === 'coal' || d.name === 'charcoal'); tag('sand', (d) => d.name === 'sand' || d.name === 'red_sand'); tag('fish', (d) => ['aji', 'sake', 'maguro'].includes(d.name));
tag('meat', (d) => /^raw_(beef|boar|mutton|chicken|rabbit|venison)$/.test(d.name)); tag('dye', (d) => d.name.endsWith('_dye')); tag('disc', (d) => d.name.startsWith('disc_')); tag('mushroom', (d) => d.name === 'red_mushroom' || d.name === 'brown_mushroom');
tag('candle', (d) => fam(d) === 'candle'); tag('plaster', (d) => fam(d) === 'plaster');
/** レシピの材料1つに当てはまるか('#名'は仲間、'a|b'はどちらでも) */
const mcache = new Map<string, Set<string>>();
export function matches(ing: string, i: string): boolean {
  if (ing === i) return true;
  let s = mcache.get(ing);
  if (!s) { s = new Set(); for (const p of ing.split('|')) if (p[0] === '#') for (const q of TAGS[p.slice(1)] || []) s.add(q); else s.add(p); mcache.set(ing, s); }
  return s.has(i);
}
void B;
