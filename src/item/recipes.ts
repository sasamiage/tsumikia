// 作り方の一覧(クラフト・精錬・石切り・鍛冶・調合・堆肥)
import { BLOCKS, COLORS, SLAB_OF, STAIR_OF, WALL_OF, WOODS, WOOD_SETS } from '../world/blocks';
import { ARMOR_MATS, ARMOR_SLOTS, ITEM, POTIONS, Stack, TAGS, TOOL_MATS, copy, matches, mk } from './items';

export interface Recipe { out: Stack; w: number; h: number; ing: string[]; less: boolean; ret?: Record<string, string>; id: number; keep?: string }
export const RECIPES: Recipe[] = [];
const push = (r: any) => { r.id = RECIPES.length; if (!ITEM[r.out.i]) throw new Error('レシピの完成品がない: ' + r.out.i); for (const i of r.ing) for (const q of i.split('|')) if (q && !(q[0] === '#' ? TAGS[q.slice(1)] : ITEM[q])) throw new Error('レシピの材料がない: ' + q + ' → ' + r.out.i); RECIPES.push(r); return r as Recipe; };
/** 形のあるレシピ */
export function S(out: string | Stack, n: number, rows: string[], key: Record<string, string>, p: any = {}) { const w = Math.max(...rows.map((r) => r.length)), ing: string[] = []; for (const r of rows) for (let i = 0; i < w; i++) { const c = r[i] || ' '; ing.push(c === ' ' ? '' : key[c]); } return push({ out: typeof out === 'string' ? mk(out, n) : out, w, h: rows.length, ing, less: false, ...p }); }
/** 並べ方が自由なレシピ */
export function L(out: string | Stack, n: number, ing: string[], p: any = {}) { return push({ out: typeof out === 'string' ? mk(out, n) : out, w: Math.min(3, ing.length), h: Math.ceil(ing.length / 3), ing, less: true, ...p }); }
const nine = (block: string, item: string) => { S(block, 1, ['###', '###', '###'], { '#': item }); L(item, 9, [block]); };

// ---- 木 ----
for (const w of WOOD_SETS as any[]) {
  const n: string = typeof w === 'string' ? w : w.n, p = n + '_planks', P = { '#': p, s: 'stick' };
  if (n !== 'bamboo') L(p, 4, [n + '_log|stripped_' + n + '_log']); else S(p, 2, ['##', '##'], { '#': 'bamboo' });
  S(p + '_stairs', 4, ['#  ', '## ', '###'], P); S(p + '_slab', 6, ['###'], P); S(n + '_fence', 3, ['#s#', '#s#'], P); S(n + '_gate', 1, ['s#s', 's#s'], P); S(n + '_door', 3, ['##', '##', '##'], P); S(n + '_trapdoor', 2, ['###', '###'], P);
  L(n + '_button', 1, [p]); S(n + '_plate', 1, ['##'], P); S(n + '_sign', 3, ['###', '###', ' s '], P);
  if (ITEM[n + '_boat']) S(n + '_boat', 1, ['# #', '###'], P);
}
const PL = '#planks', SL = '#wooden_slab', I = 'iron_ingot', G = 'gold_ingot', T = 'thunder_dust', ST = 'stick', CO = '#cobble';
S('stick', 4, ['#', '#'], { '#': PL }); S('stick', 1, ['#', '#'], { '#': 'bamboo' });
S('crafting_table', 1, ['##', '##'], { '#': PL }); S('chest', 1, ['###', '# #', '###'], { '#': PL }); S('barrel', 1, ['#_#', '# #', '#_#'], { '#': PL, _: SL });
S('bookshelf', 1, ['###', 'bbb', '###'], { '#': PL, b: 'book' }); S('lectern', 1, ['___', ' b ', ' _ '], { _: SL, b: 'bookshelf' }); S('composter', 1, ['_ _', '_ _', '___'], { _: SL });
S('ladder', 3, ['s s', 'sss', 's s'], { s: ST }); S('scaffold', 6, ['bsb', 'b b', 'b b'], { b: 'bamboo', s: 'string' }); S('bowl', 4, ['# #', ' # '], { '#': PL });
S('note_block', 1, ['###', '#t#', '###'], { '#': PL, t: T }); S('phonograph', 1, ['###', '#d#', '###'], { '#': PL, d: 'diamond' }); S('loom', 1, ['ss', '##'], { s: 'string', '#': PL });
S('cartography', 1, ['pp', '##', '##'], { p: 'washi', '#': PL }); S('smithing_table', 1, ['ii', '##', '##'], { i: I, '#': PL }); S('stonecutter', 1, [' i ', 'ooo'], { i: I, o: 'stone' }); S('grindstone', 1, ['s_s', '# #'], { s: ST, _: 'stone_slab', '#': PL });
S('furnace', 1, ['###', '# #', '###'], { '#': CO }); S('blast_furnace', 1, ['iii', 'ifi', 'ooo'], { i: I, f: 'furnace', o: 'smooth_stone' }); S('smoker', 1, [' l ', 'lfl', ' l '], { l: '#logs', f: 'furnace' }); S('campfire', 1, [' s ', 'scs', 'lll'], { s: ST, c: '#coals', l: '#logs' });
S('hive', 1, ['###', 'hhh', '###'], { '#': PL, h: 'honeycomb' }); S('chest_boat', 1, ['c', 'b'], { c: 'chest', b: 'oak_boat' });
// ---- 明かり ----
S('torch', 4, ['c', 's'], { c: '#coals', s: ST }); S('azure_torch', 4, ['c', 's', 'a'], { c: '#coals', s: ST, a: 'ash_sand' }); S('lantern', 1, ['nnn', 'ntn', 'nnn'], { n: 'iron_nugget', t: 'torch' });
S('andon', 1, ['sws', 'wtw', 'sws'], { s: ST, w: 'washi', t: 'torch' }); S('stone_lantern', 1, ['_', 't', 'w'], { _: 'stone_slab', t: 'torch', w: 'cobble_wall' }); S('white_chochin', 2, [' s ', 'wtw', ' w '], { s: ST, w: 'washi', t: 'torch' });
S('white_candle', 1, ['s', 'h'], { s: 'string', h: 'honeycomb' }); S('sea_lantern', 1, ['scs', 'ccc', 'scs'], { s: 'ryugu_shard', c: 'ryugu_crystal' }); S('shine_stone', 1, ['##', '##'], { '#': 'shine_dust' }); S('pumpkin_lantern', 1, ['p', 't'], { p: 'carved_pumpkin', t: 'torch' }); S('star_rod', 4, ['e', 'f'], { e: 'ember_rod', f: 'warp_fruit' }); S('frog_light', 2, ['js', 'sj'], { j: 'ember_jelly', s: 'shine_dust' });
S('prayer_light', 1, ['ggg', 'gmg', 'ooo'], { g: 'glass', m: 'magatama', o: 'obsidian' });
// ---- 色 ----
for (const { n: c } of COLORS) {
  const d = c + '_dye', W = c + '_wool', dy = (out: string, tag: string) => L(out, 1, [d, tag]);
  if (c !== 'white') { dy(W, '#wool'); L(c + '_carpet', 1, [d, 'white_carpet']); L(c + '_bed', 1, [d, 'white_bed']); L(c + '_candle', 1, [d, 'white_candle']); L(c + '_chochin', 1, [d, 'white_chochin']); L(c + '_nobori', 1, [d, 'white_nobori']); } else L(W, 1, [d, '#wool']);
  S(c + '_carpet', 3, ['##'], { '#': W }); S(c + '_bed', 1, ['www', '###'], { w: W, '#': PL }); S(c + '_nobori', 1, ['##', ' s', ' s'], { '#': W, s: ST });
  S(c + '_glass', 8, ['###', '#d#', '###'], { '#': 'glass', d }); S(c + '_pane', 16, ['###', '###'], { '#': c + '_glass' }); S(c + '_pane', 8, ['###', '#d#', '###'], { '#': 'glass_pane', d }); S(c + '_terracotta', 8, ['###', '#d#', '###'], { '#': 'terracotta', d });
  L(c + '_plaster', 8, [d, '#sand', '#sand', '#sand', '#sand', 'gravel', 'gravel', 'gravel', 'gravel']);
}
S('white_wool', 1, ['##', '##'], { '#': 'string' }); S('glass_pane', 16, ['###', '###'], { '#': 'glass' });
for (const [i, c, n] of [['dandelion', 'yellow', 1], ['poppy', 'red', 1], ['higanbana', 'red', 1], ['cornflower', 'blue', 1], ['lily_bell', 'white', 1], ['kikyo', 'purple', 1], ['cosmos', 'pink', 1], ['tulip', 'orange', 1], ['hydrangea', 'sky', 1], ['sunflower', 'yellow', 2], ['rose_bush', 'red', 2], ['susuki', 'lgray', 2], ['bone_meal', 'white', 1], ['coal', 'black', 2], ['azurite', 'blue', 1], ['brown_mushroom', 'brown', 1], ['berries', 'magenta', 1], ['lotus', 'pink', 2]] as [string, string, number][]) L(c + '_dye', n, [i]);
for (const [c, n, ...i] of [['lime', 2, 'green', 'white'], ['cyan', 2, 'green', 'blue'], ['gray', 2, 'black', 'white'], ['lgray', 2, 'gray', 'white'], ['orange', 2, 'red', 'yellow'], ['pink', 2, 'red', 'white'], ['magenta', 2, 'purple', 'pink'], ['sky', 2, 'blue', 'white'], ['purple', 2, 'red', 'blue'], ['brown', 2, 'orange', 'black']] as any[]) L(c + '_dye', n, i.map((q: string) => q + '_dye'));
// ---- 石と建材 ----
const four = (o: string, i: string, n = 4) => S(o, n, ['##', '##'], { '#': i });
four('stone_bricks', 'stone'); L('mossy_stone_bricks', 1, ['stone_bricks', 'vine|moss']); L('mossy_cobble', 1, ['cobble', 'vine|moss']); S('chiseled_stone_bricks', 1, ['#', '#'], { '#': 'stone_bricks_slab' });
for (const s of ['granite', 'diorite', 'andesite']) four('polished_' + s, s); four('polished_deepstone', 'deep_cobble'); four('deep_bricks', 'polished_deepstone'); four('deep_tiles', 'deep_bricks'); S('chiseled_deepstone', 1, ['#', '#'], { '#': 'deep_cobble_slab' });
L('diorite', 2, ['cobble', 'quartz', 'cobble', 'quartz']); L('andesite', 2, ['diorite', 'cobble']); L('granite', 1, ['diorite', 'quartz']);
four('bricks', 'brick', 1); four('mud_bricks', 'mud'); four('sandstone', 'sand', 1); four('red_sandstone', 'red_sand', 1); S('chiseled_sandstone', 1, ['#', '#'], { '#': 'sandstone_slab' }); four('quartz_block', 'quartz', 1); four('quartz_bricks', 'quartz_block'); S('quartz_pillar', 2, ['#', '#'], { '#': 'quartz_block' });
four('ryugu_stone', 'ryugu_shard', 1); S('ryugu_bricks', 1, ['###', '###', '###'], { '#': 'ryugu_shard' }); S('dark_ryugu', 1, ['###', '#d#', '###'], { '#': 'ryugu_shard', d: 'black_dye' });
S('kawara', 8, ['bbb', 'bcb', 'bbb'], { b: 'brick', c: '#coals' }); S('blue_kawara', 8, ['kkk', 'kdk', 'kkk'], { k: 'kawara', d: 'blue_dye' }); S('red_kawara', 8, ['kkk', 'kdk', 'kkk'], { k: 'kawara', d: 'red_dye' }); S('namako', 4, ['kw', 'wk'], { k: 'kawara', w: 'white_plaster' });
four('scorched_bricks', 'scorched_brick', 1); S('red_scorched_bricks', 1, ['ew', 'we'], { e: 'emberwood_sapling', w: 'scorched_brick' }); four('blackstone_bricks', 'blackstone'); four('polished_basalt', 'basalt'); four('star_bricks', 'star_stone'); S('starlit_block', 4, ['sa', 'as'], { s: 'star_stone', a: 'amethyst_shard' }); S('starlit_pillar', 2, ['#', '#'], { '#': 'starlit_block' });
four('snow_block', 'snowball', 1); S('snow', 6, ['###'], { '#': 'snow_block' }); four('clay', 'clay_ball', 1); four('amethyst', 'amethyst_shard', 1); four('dripstone_block', 'dripstone', 1); four('magma', 'ember_jelly', 1); S('packed_ice', 1, ['###', '###', '###'], { '#': 'ice' }); S('blue_ice', 1, ['###', '###', '###'], { '#': 'packed_ice' });
L('coarse_dirt', 4, ['dirt', 'gravel', 'dirt', 'gravel']); L('mud', 1, ['dirt', 'water_bucket'], { ret: { water_bucket: 'bucket' } }); S('moss', 1, ['###', '###', '###'], { '#': 'vine' });
S('shoji', 6, ['sws', 'wsw', 'sws'], { s: ST, w: 'washi' }); S('shoji_door', 3, ['sw', 'sw', 'sw'], { s: ST, w: 'washi' }); four('tatami', 'straw', 1); S('straw_mat', 2, ['##'], { '#': 'straw' }); S('flower_pot', 1, ['b b', ' b '], { b: 'brick' });
for (const base in STAIR_OF) if (!ITEM[base]?.name.endsWith('_planks')) S(STAIR_OF[base], 4, ['#  ', '## ', '###'], { '#': base });
for (const base in SLAB_OF) if (!base.endsWith('_planks')) S(SLAB_OF[base], 6, ['###'], { '#': base });
for (const base in WALL_OF) S(WALL_OF[base], 6, ['###', '###'], { '#': base });
// ---- かたまり ----
nine('coal_block', 'coal'); nine('copper_block', 'copper_ingot'); nine('iron_block', I); nine('gold_block', G); nine('azure_block', 'azurite'); nine('diamond_block', 'diamond'); nine('jade_block', 'jade'); nine('meteor_block', 'meteor_ingot'); nine('thunder_block', T); nine('jelly_block', 'jelly_ball'); nine('bone_block', 'bone_meal'); nine('hay', 'wheat_item');
S('melon', 1, ['###', '###', '###'], { '#': 'melon_slice' }); S(I, 1, ['###', '###', '###'], { '#': 'iron_nugget' }); L('iron_nugget', 9, [I]); S(G, 1, ['###', '###', '###'], { '#': 'gold_nugget' }); L('gold_nugget', 9, [G]); S('serpent_scale_block', 1, ['##', '##'], { '#': 'serpent_scale' });
// ---- 金属・道具 ----
S('iron_bars', 16, ['iii', 'iii'], { i: I }); S('chain', 1, ['n', 'i', 'n'], { n: 'iron_nugget', i: I }); S('iron_door', 3, ['ii', 'ii', 'ii'], { i: I }); S('iron_trapdoor', 1, ['ii', 'ii'], { i: I }); S('anvil', 1, ['BBB', ' i ', 'iii'], { B: 'iron_block', i: I }); S('cauldron', 1, ['i i', 'i i', 'iii'], { i: I }); S('hopper', 1, ['i i', 'ici', ' i '], { i: I, c: 'chest' });
S('bucket', 1, ['i i', ' i '], { i: I }); S('shears', 1, [' i', 'i '], { i: I }); L('flint_and_steel', 1, [I, 'flint']); S('compass', 1, [' i ', 'iti', ' i '], { i: I, t: T }); S('clock', 1, [' g ', 'gtg', ' g '], { g: G, t: T }); S('map', 1, ['ppp', 'pcp', 'ppp'], { p: 'washi', c: 'compass' }); S('spyglass', 1, ['a', 'c', 'c'], { a: 'amethyst_shard', c: 'copper_ingot' });
S('minecart', 1, ['i i', 'iii'], { i: I }); S('chest_minecart', 1, ['c', 'm'], { c: 'chest', m: 'minecart' }); S('furnace_minecart', 1, ['c', 'm'], { c: 'furnace', m: 'minecart' }); S('hopper_minecart', 1, ['c', 'm'], { c: 'hopper', m: 'minecart' }); S('keg_minecart', 1, ['c', 'm'], { c: 'powder_keg', m: 'minecart' });
S('rail', 16, ['i i', 'isi', 'i i'], { i: I, s: ST }); S('powered_rail', 6, ['g g', 'gsg', 'gtg'], { g: G, s: ST, t: T }); S('detector_rail', 6, ['i i', 'ipi', 'iti'], { i: I, p: 'stone_plate', t: T }); S('activator_rail', 6, ['isi', 'iti', 'isi'], { i: I, s: ST, t: 'thunder_torch' });
S('bow', 1, [' st', 's t', ' st'], { s: ST, t: 'string' }); S('crossbow', 1, ['sis', 'tnt', ' s '], { s: ST, i: I, t: 'string', n: 'iron_nugget' }); S('arrow', 4, ['f', 's', 'e'], { f: 'flint', s: ST, e: 'feather' }); S('glow_arrow', 2, [' d ', 'dad', ' d '], { d: 'shine_dust', a: 'arrow' }); S('shield', 1, ['#i#', '###', ' # '], { '#': PL, i: I });
S('fishing_rod', 1, ['  s', ' st', 's t'], { s: ST, t: 'string' }); L('carrot_rod', 1, ['fishing_rod', 'carrot']); S('lead', 2, ['ss ', 'sj ', '  s'], { s: 'string', j: 'jelly_ball' }); L('name_tag', 1, ['washi', 'string', 'black_dye']); S('saddle', 1, ['lll', 'l l', 'i i'], { l: 'leather', i: I });
S('leather', 1, ['##', '##'], { '#': 'rabbit_hide' }); S('leather_horse_armor', 1, ['l l', 'lll', 'l l'], { l: 'leather' }); S('item_frame', 1, ['sss', 'sls', 'sss'], { s: ST, l: 'leather' }); S('painting', 1, ['sss', 'sws', 'sss'], { s: ST, w: '#wool' }); S('armor_stand', 1, ['sss', ' s ', 's_s'], { s: ST, _: 'smooth_stone_slab' });
L('firework', 3, ['washi', 'gunpowder']); L('fire_charge', 3, ['gunpowder', 'ember_powder', '#coals']); L('wind_charge', 4, ['feather', 'gunpowder', 'snowball']); L('book_quill', 1, ['book', 'feather', 'black_dye']); S('glass_bottle', 3, ['g g', ' g '], { g: 'glass' }); L('washi', 3, ['sugar_cane', 'sugar_cane', 'sugar_cane']); L('book', 1, ['washi', 'washi', 'washi', 'leather']);
S('kappa_dish', 1, ['sss', 's s'], { s: 'ryugu_shard' }); S('omamori', 1, ['gjg', 'jwj', 'gjg'], { g: G, j: 'jade', w: 'mystic_washi' });
for (const t of TOOL_MATS) { if (t.n === 'meteor') continue; const k = { '#': t.rep, s: ST }; S(t.n + '_sword', 1, ['#', '#', 's'], k); S(t.n + '_pickaxe', 1, ['###', ' s ', ' s '], k); S(t.n + '_axe', 1, ['##', '#s', ' s'], k); S(t.n + '_shovel', 1, ['#', 's', 's'], k); S(t.n + '_hoe', 1, ['##', ' s', ' s'], k); }
for (const a of ARMOR_MATS) { if (a.n === 'meteor' || a.n === 'chain') continue; const k = { '#': a.rep }; S(a.n + '_helmet', 1, ['###', '# #'], k); S(a.n + '_chestplate', 1, ['# #', '###', '###'], k); S(a.n + '_leggings', 1, ['###', '# #', '# #'], k); S(a.n + '_boots', 1, ['# #', '# #'], k); }
{ const k = { '#': 'chain' }; S('chain_helmet', 1, ['###', '# #'], k); S('chain_chestplate', 1, ['# #', '###', '###'], k); S('chain_leggings', 1, ['###', '# #', '# #'], k); S('chain_boots', 1, ['# #', '# #'], k); }
L('meteor_ingot', 1, ['meteor_shard', 'meteor_shard', 'meteor_shard', 'meteor_shard', G, G, G, G]); S('meteor_template', 2, ['dtd', 'dbd', 'ddd'], { d: 'diamond', t: 'meteor_template', b: 'blackstone' });
// ---- 回路 ----
S('thunder_torch', 1, ['t', 's'], { t: T, s: ST }); S('repeater', 1, ['TtT', 'ooo'], { T: 'thunder_torch', t: T, o: 'stone' }); S('comparator', 1, [' T ', 'TqT', 'ooo'], { T: 'thunder_torch', q: 'quartz', o: 'stone' }); S('piston', 1, ['###', 'cic', 'ctc'], { '#': PL, c: 'cobble', i: I, t: T }); S('sticky_piston', 1, ['j', 'p'], { j: 'jelly_ball', p: 'piston' });
S('observer', 1, ['ccc', 'ttq', 'ccc'], { c: 'cobble', t: T, q: 'quartz' }); S('dispenser', 1, ['ccc', 'cbc', 'ctc'], { c: 'cobble', b: 'bow', t: T }); S('dropper', 1, ['ccc', 'c c', 'ctc'], { c: 'cobble', t: T }); S('thunder_lamp', 1, [' t ', 'tgt', ' t '], { t: T, g: 'shine_stone' }); S('daylight_sensor', 1, ['ggg', 'qqq', '___'], { g: 'glass', q: 'quartz', _: SL }); L('night_sensor', 1, ['daylight_sensor']); L('daylight_sensor', 1, ['night_sensor']);
S('target', 1, [' t ', 'tht', ' t '], { t: T, h: 'hay' }); S('powder_keg', 1, ['gsg', 'sgs', 'gsg'], { g: 'gunpowder', s: '#sand' }); S('lever', 1, ['s', 'c'], { s: ST, c: 'cobble' }); L('stone_button', 1, ['stone']); S('stone_plate', 1, ['oo'], { o: 'stone' }); S('gold_plate', 1, ['oo'], { o: G }); S('iron_plate', 1, ['oo'], { o: I }); L('trapped_chest', 1, ['chest', 'string', 'iron_nugget']); S('bell', 1, [' s ', ' g ', 'ggg'], { s: ST, g: G });
// ---- ふしぎな物 ----
S('enchanting_table', 1, [' b ', 'dod', 'ooo'], { b: 'book', d: 'diamond', o: 'obsidian' }); S('brewing_stand', 1, [' e ', 'ccc'], { e: 'ember_rod', c: CO }); L('ember_powder', 2, ['ember_rod']); L('star_eye', 1, ['warp_orb', 'ember_powder']); S('warp_chest', 1, ['ooo', 'oeo', 'ooo'], { o: 'obsidian', e: 'star_eye' }); S('furoshiki', 1, ['h', 'c', 'h'], { h: 'hako_shell', c: 'chest' });
L('ember_jelly', 1, ['jelly_ball', 'ember_powder']); L('ferment_eye', 1, ['spider_eye', 'brown_mushroom', 'sugar']); S('magatama_altar', 1, ['gjg', 'odo', 'ooo'], { g: G, j: 'jade_block', o: 'obsidian', d: 'diamond' }); S('star_crystal_item', 1, ['ggg', 'gsg', 'gtg'], { g: 'glass', s: 'star_eye', t: 'fugu_tear' }); L('mystic_washi', 1, ['washi', 'azurite', 'red_dye']);
// ---- 食べ物 ----
L('bone_meal', 3, ['bone']); L('sugar', 1, ['sugar_cane']); L('sugar', 3, ['honey_bottle'], { ret: { honey_bottle: 'glass_bottle' } }); S('bread', 1, ['###'], { '#': 'wheat_item' }); S('cookie', 8, ['wsw'], { w: 'wheat_item', s: 'sugar' }); S('cake', 1, ['mmm', 'ses', 'www'], { m: 'milk_bucket', s: 'sugar', e: 'egg', w: 'wheat_item' }, { ret: { milk_bucket: 'bucket' } });
L('rice_bowl', 1, ['cooked_rice', 'cooked_rice', 'bowl']); L('onigiri', 2, ['cooked_rice', 'cooked_rice', 'nori']); L('mochi', 2, ['cooked_rice', 'cooked_rice', 'cooked_rice']); L('dango', 2, ['mochi', 'stick', 'sugar']); L('sushi_maguro', 2, ['maguro', 'cooked_rice']); L('sushi_sake', 2, ['sake', 'cooked_rice']); L('sushi_ebi', 2, ['kani', 'cooked_rice', 'nori']); L('inari', 2, ['fried_tofu', 'cooked_rice']);
L('tofu', 1, ['soybean', 'soybean', 'soybean']); L('miso', 2, ['soybean', 'soybean', 'rice_item']); L('miso_soup', 1, ['miso', 'tofu', 'bowl']); L('oden', 1, ['daikon_root', 'tofu', 'egg_dish', 'kelp', 'bowl']); L('udon', 1, ['wheat_item', 'wheat_item', 'fried_tofu', 'bowl']); L('ramen', 1, ['wheat_item', 'wheat_item', 'egg_dish', 'cooked_boar', 'nori', 'bowl']); L('nabe', 1, ['#meat', 'daikon_root', '#mushroom', 'tofu', 'bowl']);
L('mushroom_stew', 1, ['red_mushroom', 'brown_mushroom', 'bowl']); L('rabbit_stew', 1, ['cooked_rabbit', 'carrot', 'baked_potato', '#mushroom', 'bowl']); L('tempura', 2, ['kani|aji', 'daikon_root|carrot|potato', 'wheat_item', 'egg']); L('curry', 1, ['cooked_rice', 'steak|cooked_boar|cooked_chicken|cooked_venison', 'carrot', 'potato', 'bowl']); L('pickles', 2, ['daikon_root', 'sugar']); L('pumpkin_manju', 1, ['pumpkin', 'sugar', 'egg']); L('amazake', 1, ['rice_item', 'rice_item', 'sugar', 'glass_bottle']);
L('wheat_seeds', 1, ['bread'], {}).out.n = 1; L('melon_seeds', 1, ['melon_slice']); L('pumpkin_seeds', 4, ['pumpkin']); S('golden_apple', 1, ['ggg', 'gag', 'ggg'], { g: G, a: 'apple' }); S('golden_carrot', 1, ['ggg', 'gag', 'ggg'], { g: 'gold_nugget', a: 'carrot' }); S('gold_melon', 1, ['ggg', 'gag', 'ggg'], { g: 'gold_nugget', a: 'melon_slice' }); S('honeycomb', 1, ['h'], { h: 'honeycomb' }).out.n = 1;
RECIPES.splice(RECIPES.findIndex((r) => r.out.i === 'honeycomb'), 1); RECIPES.splice(RECIPES.findIndex((r) => r.out.i === 'wheat_seeds'), 1); RECIPES.forEach((r, i) => (r.id = i));
// 薬の矢は種類が多いのでまとめて作る
for (const k in POTIONS) if (k !== 'awkward' && k !== 'water') S({ i: 'tipped_arrow', n: 8, x: k }, 8, ['aaa', 'apa', 'aaa'], { a: 'arrow', p: 'linger_potion' }, { keep: k });

/** 並べた材料に合うレシピ。gは幅wの配列 */
export function findRecipe(g: Stack[], w: number): Recipe {
  let x0 = w, y0 = 9, x1 = -1, y1 = -1; const h = g.length / w, have: Stack[] = [];
  for (let i = 0; i < g.length; i++) if (g[i]) { const x = i % w, y = (i / w) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); have.push(g[i]); }
  if (!have.length) return null;
  const W = x1 - x0 + 1, H = y1 - y0 + 1; void h;
  for (const r of RECIPES) {
    if (r.less) {
      const need = r.ing; if (need.length !== have.length) continue;
      const used = new Array(have.length).fill(false);
      const go = (k: number): boolean => { if (k >= need.length) return true; for (let i = 0; i < have.length; i++) if (!used[i] && matches(need[k], have[i].i)) { used[i] = true; if (go(k + 1)) return true; used[i] = false; } return false; };
      if (go(0)) return r;
    } else {
      if (r.w !== W || r.h !== H) continue;
      for (const mir of [false, true]) {
        let ok = true;
        for (let y = 0; y < H && ok; y++) for (let x = 0; x < W; x++) { const s = g[(y + y0) * w + x + x0], q = r.ing[y * W + (mir ? W - 1 - x : x)]; if (q ? !s || !matches(q, s.i) || (r.keep && s.i === 'linger_potion' && s.x !== r.keep) : s) { ok = false; break; } }
        if (ok) return r;
      }
    }
  }
  return null;
}
/** 道具の修理や染色など、表にないクラフト */
export function special(g: Stack[]): Stack {
  const a = g.filter((x) => x);
  if (a.length === 2 && a[0].i === a[1].i && ITEM[a[0].i].dur && !a[0].e && !a[1].e) { const D = ITEM[a[0].i].dur, left = D - (a[0].d || 0) + (D - (a[1].d || 0)) + Math.floor(D * 0.05); return { i: a[0].i, n: 1, d: Math.max(0, D - left) || undefined }; }
  const L = a.filter((s) => s.i.startsWith('leather_')), D = a.filter((s) => s.i.endsWith('_dye'));
  if (L.length === 1 && D.length >= 1 && L.length + D.length === a.length) { const o = copy(L[0], 1); let r = 0, gg = 0, b = 0; for (const d of D) { const h = parseInt(COLORS[ITEM[d.i].color].hex.slice(1), 16); r += h >> 16; gg += (h >> 8) & 255; b += h & 255; } const k = D.length; o.x = { ...(typeof o.x === 'object' ? o.x : {}), col: (((r / k) | 0) << 16) | (((gg / k) | 0) << 8) | ((b / k) | 0) }; return o; }
  const F = a.find((s) => s.i === 'furoshiki'); if (F && a.length === 2 && D.length === 1) { const o = copy(F, 1); o.x = { ...(o.x || {}), col: ITEM[D[0].i].color }; return o; }
  const wb = a.filter((s) => s.i === 'written_book'), q = a.filter((s) => s.i === 'book_quill' && !s.x); if (wb.length === 1 && q.length && a.length === 1 + q.length) return copy(wb[0], q.length + 1);
  const fw = a.filter((s) => s.i === 'firework'), dy = D.length; if (fw.length === 1 && dy && a.length === 1 + dy) { const o = copy(fw[0], 1); o.x = { cols: D.map((d) => parseInt(COLORS[ITEM[d.i].color].hex.slice(1), 16)) }; return o; }
  return null;
}
export const remainder = (r: Recipe, i: string): string => (r?.ret && r.ret[i]) || (i === 'water_bucket' || i === 'milk_bucket' || i === 'lava_bucket' ? 'bucket' : '');

// ======================== 精錬 ========================
export interface Smelt { out: string; n: number; xp: number; kind: string } // kind: ore food misc
export const SMELT: Record<string, Smelt> = {};
const sm = (i: string, out: string, xp: number, kind = 'misc', n = 1) => { if (!ITEM[i] || !ITEM[out]) throw new Error('精錬: ' + i + '→' + out); SMELT[i] = { out, n, xp, kind }; };
for (const [o, r, x] of [['iron', I, 0.7], ['gold', G, 1], ['copper', 'copper_ingot', 0.7]] as any) { sm('raw_' + o, r, x, 'ore'); sm(o + '_ore', r, x, 'ore'); sm('deep_' + o + '_ore', r, x, 'ore'); }
for (const [o, r, x] of [['coal', 'coal', 0.1], ['thunder', T, 0.7], ['azure', 'azurite', 0.2], ['diamond', 'diamond', 1], ['jade', 'jade', 1]] as any) { sm(o + '_ore', r, x, 'ore'); sm('deep_' + o + '_ore', r, x, 'ore'); }
sm('quartz_ore', 'quartz', 0.2, 'ore'); sm('ember_gold_ore', G, 1, 'ore'); sm('raw_meteor', 'meteor_shard', 2, 'ore'); sm('meteor_ore', 'meteor_shard', 2, 'ore');
sm('cobble', 'stone', 0.1); sm('stone', 'smooth_stone', 0.1); sm('deep_cobble', 'deepstone', 0.1); sm('sand', 'glass', 0.1); sm('red_sand', 'glass', 0.1); sm('sandstone', 'smooth_sandstone', 0.1); sm('red_sandstone', 'smooth_red_sandstone', 0.1); sm('clay_ball', 'brick', 0.3); sm('clay', 'terracotta', 0.35); sm('scorched_rock', 'scorched_brick', 0.1); sm('stone_bricks', 'cracked_stone_bricks', 0.1); sm('cactus', 'green_dye', 1); sm('wet_sponge', 'sponge', 0.15);
for (const l of TAGS.logs) sm(l, 'charcoal', 0.15);
for (const [a, b, x] of [['raw_beef', 'steak', 0.35], ['raw_boar', 'cooked_boar', 0.35], ['raw_mutton', 'cooked_mutton', 0.35], ['raw_chicken', 'cooked_chicken', 0.35], ['raw_rabbit', 'cooked_rabbit', 0.35], ['raw_venison', 'cooked_venison', 0.35], ['aji', 'cooked_aji', 0.35], ['sake', 'cooked_sake', 0.35], ['potato', 'baked_potato', 0.35], ['kelp', 'nori', 0.1], ['egg', 'egg_dish', 0.2], ['tofu', 'fried_tofu', 0.2], ['onigiri', 'grilled_onigiri', 0.2], ['rice_item', 'cooked_rice', 0.1]] as any) sm(a, b, x, 'food');
for (const m of ['iron', 'golden']) for (const k of ['sword', 'pickaxe', 'axe', 'shovel', 'hoe', ...ARMOR_SLOTS]) sm(m + '_' + k, m === 'iron' ? 'iron_nugget' : 'gold_nugget', 0.1, 'ore'); for (const k of ARMOR_SLOTS) sm('chain_' + k, 'iron_nugget', 0.1, 'ore');
export const smeltFor = (id: string, station: string): Smelt => { const r = SMELT[id]; return !r ? null : station === 'blast_furnace' ? (r.kind === 'ore' ? r : null) : station === 'smoker' || station === 'campfire' ? (r.kind === 'food' ? r : null) : r; };

// ======================== 石切台 ========================
export const CUT: Record<string, [string, number][]> = {};
const cut = (a: string, b: string, n = 1) => { if (ITEM[a] && ITEM[b] && a !== b && !(CUT[a] ||= []).some((q) => q[0] === b)) CUT[a].push([b, n]); };
const kids = (from: string, base: string) => { if (from !== base) cut(from, base); if (STAIR_OF[base]) cut(from, STAIR_OF[base]); if (SLAB_OF[base]) cut(from, SLAB_OF[base], 2); if (WALL_OF[base]) cut(from, WALL_OF[base]); };
for (const base of new Set([...Object.keys(STAIR_OF), ...Object.keys(SLAB_OF), ...Object.keys(WALL_OF)])) if (!base.endsWith('_planks')) kids(base, base);
const chain = (...c: string[]) => { for (let i = 0; i < c.length; i++) for (let j = i + 1; j < c.length; j++) kids(c[i], c[j]); };
chain('stone', 'stone_bricks', 'chiseled_stone_bricks'); for (const s of ['granite', 'diorite', 'andesite']) chain(s, 'polished_' + s); chain('deep_cobble', 'polished_deepstone', 'deep_bricks', 'deep_tiles', 'chiseled_deepstone'); chain('sandstone', 'chiseled_sandstone'); chain('quartz_block', 'quartz_bricks'); cut('quartz_block', 'quartz_pillar'); chain('blackstone', 'blackstone_bricks'); chain('basalt', 'polished_basalt'); chain('star_stone', 'star_bricks'); cut('starlit_block', 'starlit_pillar'); chain('ryugu_stone', 'ryugu_bricks');
// ======================== 機織り機(布) ========================
export const WEAVE: Record<string, [string, number][]> = {};
for (const { n: c } of COLORS) WEAVE[c + '_wool'] = [[c + '_carpet', 2], [c + '_nobori', 1], ['string', 3], ...COLORS.filter((d) => d.n !== c).map((d) => [d.n + '_wool', 1] as [string, number])];
// ======================== 鍛冶台 ========================
export function smith(tpl: Stack, base: Stack, add: Stack): Stack { if (!tpl || !base || !add || tpl.i !== 'meteor_template' || add.i !== 'meteor_ingot' || !base.i.startsWith('diamond_')) return null; const o = 'meteor_' + base.i.slice(8); return ITEM[o] ? { ...copy(base, 1), i: o } : null; }
// ======================== 調合 ========================
const BREW: [string, string, string][] = [['water', 'emberwood_sapling', 'awkward']];
for (const [i, o] of [['sugar', 'speed'], ['golden_carrot', 'night'], ['ember_jelly', 'fireres'], ['rabbit_foot', 'jump'], ['gold_melon', 'heal'], ['fugu_tear', 'regen'], ['ember_powder', 'strength'], ['fugu', 'waterb'], ['spider_eye', 'poison'], ['tengu_feather', 'slowfall'], ['serpent_scale', 'resist'], ['spider_crystal', 'luck']]) BREW.push(['awkward', i, o]);
BREW.push(['water', 'ferment_eye', 'weak']);
for (const [a, b] of [['speed', 'slow'], ['jump', 'slow'], ['night', 'invis'], ['heal', 'harm'], ['poison', 'harm']]) for (const s of ['', '+', '2']) if (POTIONS[a + s]) BREW.push([a + s, 'ferment_eye', POTIONS[b + s] ? b + s : b]);
for (const k in POTIONS) { if (POTIONS[k + '+']) BREW.push([k, 'thunder_dust', k + '+']); if (POTIONS[k + '2']) BREW.push([k, 'shine_dust', k + '2']); }
const brewMap = new Map(BREW.map((b) => [b[0] + '|' + b[1], b[2]]));
export const BREWS = BREW;
export function brew(b: Stack, ing: string): Stack {
  if (!b || (b.i !== 'potion' && b.i !== 'splash_potion' && b.i !== 'linger_potion')) return null;
  const k = b.x || 'water';
  if (ing === 'gunpowder' && b.i === 'potion') return { ...b, i: 'splash_potion' };
  if (ing === 'star_breath' && b.i === 'splash_potion') return { ...b, i: 'linger_potion' };
  const o = brewMap.get(k + '|' + ing); return o ? { ...b, x: o } : null;
}
export const isBrewIng = (i: string) => i === 'gunpowder' || i === 'star_breath' || BREW.some((b) => b[1] === i);
// ======================== 堆肥 ========================
export const compostOf = (i: string): number => { const d = ITEM[i]; if (!d) return 0; if (TAGS.leaves.includes(i) || TAGS.sapling.includes(i) || i.endsWith('_seeds') || ['tall_grass', 'kelp', 'seagrass', 'berries', 'nori', 'moss', 'straw'].includes(i)) return 0.3; if (['cactus', 'sugar_cane', 'vine', 'melon_slice', 'double_grass'].includes(i)) return 0.5; if (TAGS.flower.includes(i) || ['apple', 'carrot', 'potato', 'daikon_root', 'wheat_item', 'rice_item', 'soybean', 'melon', 'pumpkin', 'red_mushroom', 'brown_mushroom', 'lily_pad', 'fern', 'lotus'].includes(i)) return 0.65; if (['bread', 'baked_potato', 'cookie', 'hay', 'onigiri', 'mochi', 'red_mushroom_block', 'brown_mushroom_block'].includes(i)) return 0.85; if (['cake', 'pumpkin_manju'].includes(i)) return 1; return 0; };
void BLOCKS; void WOODS;
