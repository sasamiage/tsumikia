// ブロックの登録簿。メインとワーカーの両方で同じ順番で実行される。
// 状態 = id<<4 | meta(0..15)

export const enum Shape {
  NONE, CUBE, CROSS, CROP, SLAB, STAIRS, FENCE, GATE, WALL, PANE, TORCH, DOOR, TRAPDOOR, LADDER, CARPET, SNOW,
  CACTUS, RAIL, WIRE, REPEATER, COMPARATOR, LEVER, BUTTON, PLATE, PISTON, PISTON_HEAD, CHEST, BED, LIQUID, LANTERN,
  CHAIN, ANVIL, HOPPER, CAULDRON, CAMPFIRE, LILY, VINE, BAMBOO, SIGN, WALL_SIGN, POT, FARMLAND, PATH, FIRE, PORTAL,
  CAKE, BREWING, TABLE, STAR_PEDESTAL, DRIPSTONE, CLUSTER, TALL, SENSOR, STONE_LANTERN, BELL, BARREL_KEG, GRINDSTONE,
  STONECUTTER, SCAFFOLD, ROD, EGG, BUNDLE, ROOF, STAR_GATE, HIVE, SEAGRASS, ANDON, MOVING, HEAD, BERRY, RICE, STEM,
  CANDLE, NOBORI, MAT, COMPOSTER, LECTERN,
}
export const enum Tool { NONE, PICK, AXE, SHOVEL, HOE, SWORD, SHEARS }
export const enum Tint { NONE, GRASS, FOLIAGE, WATER, WIRE, STEM }
export const enum Layer { SOLID, CUTOUT, TRANS }
export const enum Wave { NONE, LEAF, PLANT, WATER, LAVA, FIRE, PORTAL, GLOW }

export interface BlockDef {
  id: number;
  name: string;
  ja: string;
  shape: Shape;
  tex: any;
  hard: number;
  blast: number;
  tool: Tool;
  lvl: number;
  need: boolean;
  mat: string;
  light: any;
  opacity: number;
  opaque: boolean;
  solid: boolean;
  replace: boolean;
  climb: boolean;
  fall: boolean;
  tick: boolean;
  burn: [number, number];
  support: string;
  rot: string;
  drop: any;
  xp: [number, number];
  layer: Layer;
  tint: Tint;
  group: string;
  be: string;
  wave: Wave;
  slip: number;
  slow: number;
  bounce: number;
  hidden: boolean;
  wood: string;
  color: number;
  item: string; // アイテムとしての見た目('block'|'flat')
  flat: string; // 平らなアイコンのテクスチャ名
  push: number; // 0:押せる 1:壊れる 2:動かない
  water: boolean; // 水中に生える(水を含む)
  family: string;
}

export const BLOCKS: BlockDef[] = [];
export const B: Record<string, number> = {};
export const byName: Record<string, BlockDef> = {};

// ---- テクスチャ名 → 層番号 ----
export const TEX_NAMES: string[] = [];
const texIdx: Record<string, number> = {};
/** アニメーションするテクスチャは連続した層をまとめて取る */
export const TEX_ANIM: Record<string, number> = {
  water: 16, water_flow: 16, lava: 16, lava_flow: 16, fire: 8, azure_fire: 8, gate: 16, star_gate: 16, magma: 8, campfire_fire: 8,
};
export function tex(name: string): number {
  let i = texIdx[name];
  if (i === undefined) {
    i = texIdx[name] = TEX_NAMES.length;
    const n = TEX_ANIM[name] || 1;
    for (let k = 0; k < n; k++) TEX_NAMES.push(k ? name + '#' + k : name);
  }
  return i;
}
tex('missing');

type P = Partial<BlockDef> & { [k: string]: any };
export function def(name: string, ja: string, p: P): BlockDef {
  const id = BLOCKS.length;
  const shape = p.shape ?? Shape.CUBE;
  const cube = shape === Shape.CUBE;
  const layer = p.layer ?? (cube ? Layer.SOLID : Layer.CUTOUT);
  const opaque = p.opaque ?? (cube && layer === Layer.SOLID);
  const hard = p.hard ?? 1;
  const d: BlockDef = {
    id, name, ja, shape, tex: p.tex ?? name, hard,
    blast: p.blast ?? hard * 1.2, tool: p.tool ?? Tool.NONE, lvl: p.lvl ?? 0, need: p.need ?? (p.lvl ?? 0) > 0,
    mat: p.mat ?? 'stone', light: p.light ?? 0, opacity: p.opacity ?? (opaque ? 15 : 0), opaque,
    solid: p.solid ?? true, replace: !!p.replace, climb: !!p.climb, fall: !!p.fall, tick: !!p.tick,
    burn: p.burn ?? [0, 0], support: p.support ?? '', rot: p.rot ?? 'none', drop: p.drop === undefined ? name : p.drop,
    xp: p.xp ?? [0, 0], layer, tint: p.tint ?? Tint.NONE, group: p.group ?? 'build', be: p.be ?? '',
    wave: p.wave ?? Wave.NONE, slip: p.slip ?? 0.6, slow: p.slow ?? 1, bounce: p.bounce ?? 0, hidden: !!p.hidden,
    wood: p.wood ?? '', color: p.color ?? -1, item: p.item ?? 'block', flat: p.flat ?? '', push: p.push ?? 0,
    water: !!p.water, family: p.family ?? '',
  };
  BLOCKS.push(d);
  B[name] = id;
  byName[name] = d;
  return d;
}

// ======================== 色と木 ========================
export const COLORS: { n: string; ja: string; hex: string }[] = [
  { n: 'white', ja: '白', hex: '#f2efe6' }, { n: 'lgray', ja: '銀ねず', hex: '#a9aba6' },
  { n: 'gray', ja: '灰', hex: '#5b5e63' }, { n: 'black', ja: '黒', hex: '#25252c' },
  { n: 'brown', ja: '茶', hex: '#7a4f31' }, { n: 'red', ja: '朱', hex: '#c93a2c' },
  { n: 'orange', ja: '橙', hex: '#e27a27' }, { n: 'yellow', ja: '黄', hex: '#f0c23a' },
  { n: 'lime', ja: '萌黄', hex: '#8cbf3a' }, { n: 'green', ja: '緑', hex: '#4a7a35' },
  { n: 'cyan', ja: '浅葱', hex: '#2a938f' }, { n: 'sky', ja: '空', hex: '#6fb3dc' },
  { n: 'blue', ja: '藍', hex: '#35509c' }, { n: 'purple', ja: '紫', hex: '#76459c' },
  { n: 'magenta', ja: '牡丹', hex: '#bb4b94' }, { n: 'pink', ja: '桃', hex: '#ec9fb8' },
];
export const WOODS: { n: string; ja: string; bark: string; wood: string; plank: string; leaf: string; tint: boolean; fire: boolean }[] = [
  { n: 'oak', ja: 'ナラ', bark: '#6d5436', wood: '#b8925a', plank: '#b98f55', leaf: '#6fa23c', tint: true, fire: true },
  { n: 'birch', ja: 'シラカバ', bark: '#dedacb', wood: '#d9c48c', plank: '#dcc78f', leaf: '#86b04a', tint: false, fire: true },
  { n: 'cedar', ja: 'スギ', bark: '#5a3a26', wood: '#a5714a', plank: '#9a6540', leaf: '#3f6f45', tint: false, fire: true },
  { n: 'sakura', ja: 'サクラ', bark: '#5b3a3e', wood: '#e3a7a0', plank: '#e6b0a8', leaf: '#f6b9cf', tint: false, fire: true },
  { n: 'maple', ja: 'カエデ', bark: '#76604f', wood: '#cf9a62', plank: '#cc8a4e', leaf: '#d9562b', tint: false, fire: true },
  { n: 'mahogany', ja: 'マホガニー', bark: '#6a5a35', wood: '#b87a5a', plank: '#ab6b4c', leaf: '#3f9a2c', tint: true, fire: true },
  { n: 'acacia', ja: 'アカシア', bark: '#7a746a', wood: '#c4663a', plank: '#bf6234', leaf: '#8a9a3a', tint: true, fire: true },
  { n: 'ebony', ja: 'コクタン', bark: '#3a2f2a', wood: '#5a4234', plank: '#4b372c', leaf: '#3d6b2a', tint: true, fire: true },
  { n: 'emberwood', ja: 'ホムラギ', bark: '#6e2430', wood: '#9a3a48', plank: '#8a3344', leaf: '#c23a32', tint: false, fire: false },
  { n: 'azurewood', ja: 'アオビギ', bark: '#24505e', wood: '#3a8a90', plank: '#327e86', leaf: '#2fb5a4', tint: false, fire: false },
];

// ======================== 登録 ========================
const PK = Tool.PICK, AX = Tool.AXE, SH = Tool.SHOVEL, HO = Tool.HOE;
const stone = (name: string, ja: string, hard: number, p: P = {}) => def(name, ja, { hard, blast: 6, tool: PK, lvl: 1, mat: 'stone', ...p });

def('air', '空気', { shape: Shape.NONE, solid: false, opacity: 0, hidden: true, replace: true, drop: null, hard: 0 });
stone('stone', '石', 1.5, { drop: 'cobble', group: 'nature' });
stone('granite', '花崗岩', 1.5, { group: 'nature' });
stone('diorite', '閃緑岩', 1.5, { group: 'nature' });
stone('andesite', '安山岩', 1.5, { group: 'nature' });
stone('deepstone', '深層岩', 3, { drop: 'deep_cobble', group: 'nature', mat: 'deep' });
stone('tuff', '凝灰岩', 1.5, { group: 'nature' });
stone('calcite', '方解石', 0.75, { group: 'nature' });
stone('basalt', '玄武岩', 1.25, { group: 'nature', rot: 'axis', tex: { side: 'basalt', end: 'basalt_top' } });
def('grass', '草ブロック', { hard: 0.6, tool: SH, mat: 'grass', tex: { top: 'grass_top', bottom: 'dirt', side: 'grass_side' }, drop: 'dirt', tick: true, group: 'nature', tint: Tint.GRASS });
def('dirt', '土', { hard: 0.5, tool: SH, mat: 'gravel', group: 'nature' });
def('coarse_dirt', '粗い土', { hard: 0.5, tool: SH, mat: 'gravel', group: 'nature' });
def('podzol', '腐葉土', { hard: 0.5, tool: SH, mat: 'gravel', tex: { top: 'podzol_top', bottom: 'dirt', side: 'podzol_side' }, drop: 'dirt', group: 'nature' });
def('mycelium', '菌糸の土', { hard: 0.6, tool: SH, mat: 'grass', tex: { top: 'mycelium_top', bottom: 'dirt', side: 'mycelium_side' }, drop: 'dirt', tick: true, group: 'nature' });
def('moss', '苔ブロック', { hard: 0.1, tool: HO, mat: 'grass', group: 'nature' });
def('mud', '泥', { hard: 0.5, tool: SH, mat: 'wet', group: 'nature', slow: 0.8 });
def('clay', '粘土', { hard: 0.6, tool: SH, mat: 'gravel', drop: ['clay_ball', 4, 4], group: 'nature' });
def('gravel', '砂利', { hard: 0.6, tool: SH, mat: 'gravel', fall: true, drop: 'fn:gravel', group: 'nature' });
def('sand', '砂', { hard: 0.5, tool: SH, mat: 'sand', fall: true, group: 'nature' });
def('red_sand', '赤い砂', { hard: 0.5, tool: SH, mat: 'sand', fall: true, group: 'nature' });
stone('sandstone', '砂岩', 0.8, { tex: { top: 'sandstone_top', bottom: 'sandstone_bottom', side: 'sandstone' }, group: 'nature' });
stone('red_sandstone', '赤い砂岩', 0.8, { tex: { top: 'red_sandstone_top', bottom: 'red_sandstone_bottom', side: 'red_sandstone' }, group: 'nature' });
def('snow_block', '雪ブロック', { hard: 0.2, tool: SH, mat: 'snow', tex: 'snow', drop: ['snowball', 4, 4], group: 'nature' });
def('fresh_snow', '新雪', { hard: 0.25, tool: SH, mat: 'snow', solid: false, opaque: true, tex: 'fresh_snow', drop: ['snowball', 2, 4], group: 'nature', push: 1 });
def('snow', '雪', { shape: Shape.SNOW, hard: 0.1, tool: SH, mat: 'snow', drop: 'fn:snow', replace: true, support: 'full', tick: true, group: 'nature', opaque: false });
def('ice', '氷', { hard: 0.5, tool: PK, mat: 'glass', layer: Layer.TRANS, opacity: 1, slip: 0.98, drop: null, tick: true, group: 'nature' });
def('packed_ice', '固めた氷', { hard: 0.5, tool: PK, mat: 'glass', slip: 0.98, drop: 'fn:silk', group: 'nature' });
def('blue_ice', '青い氷', { hard: 2.8, tool: PK, mat: 'glass', slip: 0.989, drop: 'fn:silk', group: 'nature' });
def('bedrock', '岩盤', { hard: -1, blast: 1e9, mat: 'stone', drop: null, group: 'nature', push: 2 });
stone('obsidian', '黒曜石', 50, { blast: 1200, lvl: 4, group: 'nature', push: 2 });
stone('crying_obsidian', '光る黒曜石', 50, { blast: 1200, lvl: 4, light: 10, group: 'nature', push: 2 });
def('water', '水', { shape: Shape.LIQUID, solid: false, opacity: 1, hard: 100, hidden: true, replace: true, drop: null, layer: Layer.TRANS, tint: Tint.WATER, wave: Wave.WATER, tex: { all: 'water', side: 'water_flow' }, mat: 'water', push: 1 });
def('lava', '溶岩', { shape: Shape.LIQUID, solid: false, opacity: 1, hard: 100, hidden: true, replace: true, drop: null, layer: Layer.SOLID, opaque: false, light: 15, wave: Wave.LAVA, tex: { all: 'lava', side: 'lava_flow' }, mat: 'lava', tick: true, push: 1 });
stone('magma', 'マグマ岩', 0.5, { light: 3, wave: Wave.GLOW, tex: 'magma', group: 'nature' });

// 鉱石
const ore = (n: string, ja: string, lvl: number, drop: any, xp: [number, number], p: P = {}) => {
  stone(n + '_ore', ja + '鉱石', 3, { lvl, drop, xp, group: 'nature', ...p });
  stone('deep_' + n + '_ore', '深層' + ja + '鉱石', 4.5, { lvl, drop, xp, group: 'nature', mat: 'deep', ...p });
};
ore('coal', '石炭', 1, 'fn:ore:coal:1:1', [0, 2]);
ore('copper', '銅', 2, 'fn:ore:raw_copper:2:4', [0, 0]);
ore('iron', '鉄', 2, 'fn:ore:raw_iron:1:1', [0, 0]);
ore('gold', '金', 3, 'fn:ore:raw_gold:1:1', [0, 0]);
ore('thunder', '雷石', 3, 'fn:ore:thunder_dust:4:5', [1, 5], { light: 2 });
ore('azure', '藍晶石', 2, 'fn:ore:azurite:4:9', [2, 5]);
ore('diamond', 'ダイヤ', 3, 'fn:ore:diamond:1:1', [3, 7]);
ore('jade', 'ヒスイ', 3, 'fn:ore:jade:1:1', [3, 7]);
stone('quartz_ore', '水晶鉱石', 3, { drop: 'fn:ore:quartz:1:1', xp: [2, 5], group: 'nature' });
stone('ember_gold_ore', '焦土の金鉱石', 3, { drop: 'fn:ore:gold_nugget:2:6', xp: [0, 1], group: 'nature' });
stone('meteor_ore', '隕鉄鉱', 30, { lvl: 4, blast: 1200, drop: 'raw_meteor', group: 'nature', tex: { all: 'meteor_ore', top: 'meteor_ore_top', bottom: 'meteor_ore_top' } });
stone('meteor_rock', '隕石', 2.5, { group: 'nature' });

// 植物
const plant = (n: string, ja: string, p: P = {}) => def(n, ja, { shape: Shape.CROSS, solid: false, hard: 0, mat: 'grass', support: 'plant', group: 'nature', item: 'flat', wave: Wave.PLANT, burn: [60, 100], push: 1, ...p });
plant('tall_grass', '草', { tint: Tint.GRASS, replace: true, drop: 'fn:grass' });
plant('fern', 'シダ', { tint: Tint.GRASS, replace: true, drop: 'fn:grass' });
plant('dead_bush', '枯れ木', { replace: true, drop: ['stick', 0, 2], support: 'sandy' });
export const FLOWERS = [
  ['dandelion', 'タンポポ', 'yellow'], ['poppy', 'ヒナゲシ', 'red'], ['cornflower', 'ヤグルマギク', 'blue'], ['lily_bell', 'スズラン', 'white'],
  ['higanbana', 'ヒガンバナ', 'red'], ['kikyo', 'キキョウ', 'purple'], ['cosmos', 'コスモス', 'pink'], ['tulip', 'チューリップ', 'orange'], ['hydrangea', 'アジサイ', 'sky'],
];
for (const [n, ja] of FLOWERS) plant(n, ja, { family: 'flower' });
const tall = (n: string, ja: string, p: P = {}) => plant(n, ja, { shape: Shape.TALL, flat: n + '_top', ...p });
tall('double_grass', '背の高い草', { tint: Tint.GRASS, replace: true, drop: 'fn:grass', flat: 'double_grass_top' });
tall('sunflower', 'ヒマワリ', { family: 'tallflower' });
tall('susuki', 'ススキ', { family: 'tallflower' });
tall('rose_bush', 'バラの茂み', { family: 'tallflower' });
plant('red_mushroom', 'ベニタケ', { support: 'mushroom', tick: true, wave: Wave.NONE, burn: [0, 0] });
plant('brown_mushroom', 'チャタケ', { support: 'mushroom', tick: true, light: 1, wave: Wave.NONE, burn: [0, 0] });
plant('glow_mushroom', 'ヒカリダケ', { support: 'mushroom', light: 9, wave: Wave.NONE, burn: [0, 0] });
plant('star_fruit', '星の実の房', { support: 'hang', light: 7, wave: Wave.NONE, burn: [0, 0], drop: ['warp_fruit', 1, 3] });
def('red_mushroom_block', 'ベニタケのかさ', { hard: 0.2, tool: AX, mat: 'wood', drop: 'fn:shroom:red_mushroom', group: 'nature' });
def('brown_mushroom_block', 'チャタケのかさ', { hard: 0.2, tool: AX, mat: 'wood', drop: 'fn:shroom:brown_mushroom', group: 'nature' });
def('mushroom_stem', 'キノコの柄', { hard: 0.2, tool: AX, mat: 'wood', drop: 'fn:silk', group: 'nature' });
plant('sugar_cane', 'サトウキビ', { support: 'cane', tick: true, tint: Tint.NONE, wave: Wave.NONE, burn: [0, 0] });
def('bamboo', '竹', { shape: Shape.BAMBOO, hard: 1, tool: AX, mat: 'bamboo', support: 'bamboo', tick: true, group: 'nature', item: 'flat', flat: 'bamboo_item', burn: [30, 60], push: 1 });
def('cactus', 'サボテン', { shape: Shape.CACTUS, hard: 0.4, mat: 'cloth', support: 'cactus', tick: true, tex: { top: 'cactus_top', bottom: 'cactus_top', side: 'cactus' }, group: 'nature', push: 1 });
def('vine', 'ツタ', { shape: Shape.VINE, solid: false, hard: 0.2, tool: AX, mat: 'grass', climb: true, tint: Tint.FOLIAGE, support: 'vine', tick: true, replace: true, drop: 'fn:shears', group: 'nature', item: 'flat', burn: [15, 100], push: 1 });
def('lily_pad', 'スイレンの葉', { shape: Shape.LILY, solid: true, hard: 0, mat: 'grass', support: 'water', tint: Tint.FOLIAGE, group: 'nature', item: 'flat', push: 1 });
def('lotus', 'ハスの花', { shape: Shape.LILY, solid: true, hard: 0, mat: 'grass', support: 'water', group: 'nature', item: 'flat', flat: 'lotus_flower', tex: { all: 'lotus_leaf', top: 'lotus_flower' }, push: 1 });
def('seagrass', '海草', { shape: Shape.SEAGRASS, solid: false, hard: 0, mat: 'wet', support: 'seabed', water: true, opacity: 1, drop: 'fn:shears', group: 'nature', item: 'flat', wave: Wave.PLANT, push: 1 });
def('kelp', 'コンブ', { shape: Shape.SEAGRASS, solid: false, hard: 0, mat: 'wet', support: 'kelp', water: true, opacity: 1, tick: true, group: 'nature', item: 'flat', wave: Wave.PLANT, push: 1 });
for (const [n, ja] of [['tube', 'クダ'], ['brain', 'ノウ'], ['bubble', 'アワ'], ['fire', 'ヒ'], ['horn', 'ツノ']]) {
  def('coral_' + n, ja + 'サンゴ', { hard: 1.5, tool: PK, lvl: 1, mat: 'stone', group: 'nature' });
  def('coral_fan_' + n, ja + 'サンゴの枝', { shape: Shape.SEAGRASS, solid: false, hard: 0, mat: 'wet', support: 'seabed', water: true, opacity: 1, drop: 'fn:silk', group: 'nature', item: 'flat', push: 1 });
}
def('melon', 'スイカ', { hard: 1, tool: AX, mat: 'wood', tex: { top: 'melon_top', bottom: 'melon_top', side: 'melon' }, drop: ['melon_slice', 3, 7], group: 'nature', push: 1 });
def('pumpkin', 'カボチャ', { hard: 1, tool: AX, mat: 'wood', tex: { top: 'pumpkin_top', bottom: 'pumpkin_top', side: 'pumpkin' }, group: 'nature', push: 1 });
def('carved_pumpkin', '彫ったカボチャ', { hard: 1, tool: AX, mat: 'wood', rot: 'face4', tex: { top: 'pumpkin_top', bottom: 'pumpkin_top', side: 'pumpkin', front: 'pumpkin_face' }, group: 'nature', push: 1 });
def('pumpkin_lantern', 'カボチャ提灯', { hard: 1, tool: AX, mat: 'wood', rot: 'face4', light: 15, tex: { top: 'pumpkin_top', bottom: 'pumpkin_top', side: 'pumpkin', front: 'pumpkin_lit' }, group: 'nature', push: 1 });
const crop = (n: string, ja: string, p: P = {}) => def(n, ja, { shape: Shape.CROP, solid: false, hard: 0, mat: 'grass', support: 'farm', tick: true, hidden: true, drop: 'fn:crop', push: 1, ...p });
crop('wheat', '小麦');
crop('carrots', 'ニンジン');
crop('potatoes', 'ジャガイモ');
crop('daikon', 'ダイコン');
crop('soybean', '大豆');
crop('rice', '稲', { shape: Shape.RICE, support: 'paddy', water: true, opacity: 1 });
crop('melon_stem', 'スイカのつる', { shape: Shape.STEM, tint: Tint.STEM });
crop('pumpkin_stem', 'カボチャのつる', { shape: Shape.STEM, tint: Tint.STEM });
def('berry_bush', 'キイチゴの茂み', { shape: Shape.BERRY, solid: false, hard: 0.1, mat: 'grass', support: 'plant', tick: true, hidden: true, drop: 'fn:berry', burn: [60, 100], push: 1 });
def('farmland', '耕地', { shape: Shape.FARMLAND, hard: 0.6, tool: SH, mat: 'gravel', tick: true, drop: 'dirt', opacity: 15, hidden: true, tex: { top: 'farmland', bottom: 'dirt', side: 'dirt', wet: 'farmland_wet' } });
def('dirt_path', '土の道', { shape: Shape.PATH, hard: 0.65, tool: SH, mat: 'grass', drop: 'dirt', opacity: 15, tex: { top: 'path_top', bottom: 'dirt', side: 'path_side' }, group: 'nature' });
def('hay', '俵', { hard: 0.5, tool: HO, mat: 'grass', rot: 'axis', tex: { side: 'hay', end: 'hay_top' }, burn: [60, 20], group: 'nature' });
def('cobweb', 'クモの巣', { shape: Shape.CROSS, solid: false, hard: 4, tool: Tool.SWORD, mat: 'cloth', drop: 'string', need: true, lvl: 0, opacity: 1, group: 'deco', item: 'flat', push: 1 });
def('glow_lichen', 'ヒカリゴケ', { shape: Shape.VINE, solid: false, hard: 0.2, tool: AX, mat: 'grass', light: 7, support: 'vine', drop: 'fn:shears', replace: true, group: 'nature', item: 'flat', push: 1 });
plant('firefly_vine', 'ホタルヅル', { support: 'hang', climb: true, tick: true, light: (m: number) => (m & 1 ? 14 : 0), drop: 'fn:fireflyvine', wave: Wave.PLANT, group: 'nature' });
def('dripstone_block', '鍾乳石ブロック', { hard: 1.5, tool: PK, lvl: 1, mat: 'stone', tex: 'dripstone', group: 'nature' });
def('dripstone', '鍾乳石', { shape: Shape.DRIPSTONE, hard: 1.5, tool: PK, mat: 'stone', support: 'drip', group: 'nature', item: 'flat', flat: 'dripstone_tip', push: 1 });
def('amethyst', '紫水晶ブロック', { hard: 1.5, tool: PK, lvl: 1, mat: 'crystal', group: 'nature' });
def('amethyst_cluster', '紫水晶の結晶', { shape: Shape.CLUSTER, solid: false, hard: 1.5, tool: PK, mat: 'crystal', light: 5, support: 'attach', drop: ['amethyst_shard', 4, 4], group: 'nature', item: 'flat', push: 1 });
def('sponge', 'スポンジ', { hard: 0.6, tool: HO, mat: 'grass', group: 'nature' });
def('wet_sponge', 'ぬれたスポンジ', { hard: 0.6, tool: HO, mat: 'grass', group: 'nature' });
def('jelly_block', 'プルンブロック', { hard: 0, mat: 'slime', layer: Layer.TRANS, opacity: 1, slip: 0.8, bounce: 0.85, group: 'circuit' });
def('hive', 'ハチの巣箱', { shape: Shape.CUBE, hard: 0.6, tool: AX, mat: 'wood', rot: 'face4', be: 'hive', tex: { top: 'hive_top', bottom: 'hive_top', side: 'hive_side', front: 'hive_front' }, burn: [5, 20], group: 'func' });

// 木材の一家
for (const w of WOODS) {
  const f: [number, number] = w.fire ? [5, 20] : [0, 0], fl: [number, number] = w.fire ? [5, 5] : [0, 0];
  const W = { wood: w.n, mat: 'wood', tool: AX };
  def(w.n + '_log', w.ja + 'の原木', { ...W, hard: 2, rot: 'axis', tex: { side: 'log_' + w.n, end: 'log_top_' + w.n }, burn: fl, family: 'log' });
  def('stripped_' + w.n + '_log', '皮をはいだ' + w.ja + 'の原木', { ...W, hard: 2, rot: 'axis', tex: { side: 'slog_' + w.n, end: 'slog_top_' + w.n }, burn: fl, family: 'log' });
  def(w.n + '_planks', w.ja + 'の板', { ...W, hard: 2, blast: 3, tex: 'planks_' + w.n, burn: f, family: 'planks' });
  if (w.fire) {
    def(w.n + '_leaves', w.ja + 'の葉', { hard: 0.2, tool: HO, mat: 'leaves', layer: Layer.CUTOUT, opaque: false, opacity: 1, tex: 'leaves_' + w.n, tint: w.tint ? Tint.FOLIAGE : Tint.NONE, wave: Wave.LEAF, burn: [30, 60], tick: true, drop: 'fn:leaves:' + w.n, group: 'nature', family: 'leaves', wood: w.n, push: 1 });
    plant(w.n + '_sapling', w.ja + 'の苗木', { tick: true, wood: w.n, family: 'sapling', wave: Wave.NONE });
  } else {
    def(w.n + '_leaves', w.ja + 'のかさ', { hard: 0.8, tool: HO, mat: 'leaves', tex: 'leaves_' + w.n, group: 'nature', family: 'leaves', wood: w.n, drop: w.n + '_leaves' });
    plant(w.n + '_sapling', w.ja + 'の芽', { wood: w.n, family: 'sapling', wave: Wave.NONE, support: 'nylium', burn: [0, 0] });
  }
}
def('bamboo_planks', '竹の板', { hard: 2, blast: 3, tool: AX, mat: 'bamboo', tex: 'planks_bamboo', burn: [5, 20], family: 'planks', wood: 'bamboo' });
export const WOOD_SETS = [...WOODS.map((w) => ({ n: w.n, ja: w.ja, fire: w.fire })), { n: 'bamboo', ja: '竹', fire: true }];
export const STAIR_OF: Record<string, string> = {};
export const SLAB_OF: Record<string, string> = {};
export const WALL_OF: Record<string, string> = {};
function variants(base: string, ja: string, what: string, over: P = {}) {
  const b = byName[base];
  const p: P = { hard: b.hard, blast: b.blast, tool: b.tool, lvl: b.lvl, mat: b.mat, tex: b.tex, burn: b.burn, group: b.group === 'nature' ? 'build' : b.group, opaque: false, layer: Layer.SOLID, ...over };
  if (what.includes('t')) { def(base + '_stairs', ja + 'の階段', { ...p, shape: Shape.STAIRS, opacity: 15, family: 'stairs' }); STAIR_OF[base] = base + '_stairs'; }
  if (what.includes('s')) { def(base + '_slab', ja + 'のハーフ', { ...p, shape: Shape.SLAB, opacity: 15, drop: 'fn:slab', family: 'slab' }); SLAB_OF[base] = base + '_slab'; }
  if (what.includes('w')) { def(base + '_wall', ja + 'の塀', { ...p, shape: Shape.WALL, family: 'wall' }); WALL_OF[base] = base + '_wall'; }
}
for (const w of WOOD_SETS) {
  const pl = w.n + '_planks', t = 'planks_' + w.n;
  const f: [number, number] = w.fire ? [5, 20] : [0, 0];
  const W: P = { wood: w.n, mat: w.n === 'bamboo' ? 'bamboo' : 'wood', tool: AX, burn: f, layer: Layer.SOLID, opaque: false };
  variants(pl, w.ja, 'ts', { wood: w.n });
  def(w.n + '_fence', w.ja + 'の柵', { ...W, shape: Shape.FENCE, hard: 2, tex: t, family: 'fence' });
  def(w.n + '_gate', w.ja + 'の柵の戸', { ...W, shape: Shape.GATE, hard: 2, tex: t, family: 'gate', group: 'circuit' });
  def(w.n + '_door', w.ja + 'の戸', { ...W, shape: Shape.DOOR, layer: Layer.CUTOUT, hard: 3, tex: { all: 'door_' + w.n, top: 'door_top_' + w.n }, support: 'door', family: 'door', item: 'flat', flat: 'item_door_' + w.n, group: 'circuit', push: 1 });
  def(w.n + '_trapdoor', w.ja + 'の落とし戸', { ...W, shape: Shape.TRAPDOOR, layer: Layer.CUTOUT, hard: 3, tex: 'trapdoor_' + w.n, family: 'trapdoor', group: 'circuit' });
  def(w.n + '_button', w.ja + 'のボタン', { ...W, shape: Shape.BUTTON, solid: false, hard: 0.5, tex: t, support: 'attach', family: 'button', group: 'circuit', push: 1 });
  def(w.n + '_plate', w.ja + 'の感圧板', { ...W, shape: Shape.PLATE, solid: false, hard: 0.5, tex: t, support: 'floor', family: 'plate', group: 'circuit', push: 1 });
  def(w.n + '_sign', w.ja + 'の看板', { ...W, shape: Shape.SIGN, solid: false, hard: 1, tex: t, support: 'floor', be: 'sign', family: 'sign', item: 'flat', flat: 'item_sign_' + w.n, group: 'deco', push: 1 });
  def(w.n + '_wall_sign', w.ja + 'の看板', { ...W, shape: Shape.WALL_SIGN, solid: false, hard: 1, tex: t, support: 'wall', be: 'sign', family: 'wallsign', hidden: true, drop: w.n + '_sign', push: 1 });
}

// 石の一家
stone('cobble', '丸石', 2);
stone('mossy_cobble', '苔むした丸石', 2);
stone('smooth_stone', 'なめらかな石', 2);
stone('stone_bricks', '石レンガ', 1.5);
stone('mossy_stone_bricks', '苔むした石レンガ', 1.5);
stone('cracked_stone_bricks', 'ひび割れた石レンガ', 1.5);
stone('chiseled_stone_bricks', '模様入り石レンガ', 1.5);
stone('polished_granite', '磨いた花崗岩', 1.5);
stone('polished_diorite', '磨いた閃緑岩', 1.5);
stone('polished_andesite', '磨いた安山岩', 1.5);
stone('deep_cobble', '深層岩の丸石', 3.5, { mat: 'deep' });
stone('polished_deepstone', '磨いた深層岩', 3.5, { mat: 'deep' });
stone('deep_bricks', '深層岩レンガ', 3.5, { mat: 'deep' });
stone('deep_tiles', '深層岩タイル', 3.5, { mat: 'deep' });
stone('chiseled_deepstone', '模様入り深層岩', 3.5, { mat: 'deep' });
stone('bricks', 'レンガ', 2);
stone('mud_bricks', '日干しレンガ', 1.5);
stone('smooth_sandstone', 'なめらかな砂岩', 2, { tex: 'sandstone_top' });
stone('chiseled_sandstone', '模様入り砂岩', 0.8, { tex: { top: 'sandstone_top', bottom: 'sandstone_top', side: 'chiseled_sandstone' } });
stone('smooth_red_sandstone', 'なめらかな赤い砂岩', 2, { tex: 'red_sandstone_top' });
stone('quartz_block', '水晶石ブロック', 0.8);
stone('quartz_bricks', '水晶石レンガ', 0.8);
stone('quartz_pillar', '水晶石の柱', 0.8, { rot: 'axis', tex: { side: 'quartz_pillar', end: 'quartz_pillar_top' } });
stone('ryugu_stone', '竜宮石', 1.5);
stone('ryugu_bricks', '竜宮レンガ', 1.5);
stone('dark_ryugu', '濃い竜宮石', 1.5);
stone('namako', 'なまこ壁', 1.5);
stone('kawara', '瓦', 1.5);
stone('blue_kawara', '青瓦', 1.5);
stone('red_kawara', '赤瓦', 1.5);
stone('scorched_rock', '焦土岩', 0.4, { group: 'nature' });
stone('scorched_bricks', '焦土レンガ', 2);
stone('red_scorched_bricks', '赤い焦土レンガ', 2);
stone('ember_nylium', 'ホムラ菌土', 0.4, { tex: { top: 'ember_nylium', bottom: 'scorched_rock', side: 'ember_nylium_side' }, drop: 'scorched_rock', group: 'nature' });
stone('azure_nylium', 'アオビ菌土', 0.4, { tex: { top: 'azure_nylium', bottom: 'scorched_rock', side: 'azure_nylium_side' }, drop: 'scorched_rock', group: 'nature' });
def('ash_sand', '灰砂', { hard: 0.5, tool: SH, mat: 'sand', slow: 0.55, group: 'nature' });
stone('blackstone', '黒石', 1.5, { group: 'nature' });
stone('blackstone_bricks', '黒石レンガ', 1.5);
stone('polished_basalt', '磨いた玄武岩', 1.25, { rot: 'axis', tex: { side: 'polished_basalt', end: 'polished_basalt_top' } });
stone('star_stone', '星岩', 3, { blast: 9, group: 'nature' });
stone('star_bricks', '星岩レンガ', 3, { blast: 9 });
stone('starlit_block', '夜光石', 1.5);
stone('starlit_pillar', '夜光石の柱', 1.5, { rot: 'axis', tex: { side: 'starlit_pillar', end: 'starlit_pillar_top' } });
def('terracotta', '素焼き', { hard: 1.25, blast: 4, tool: PK, lvl: 1, group: 'deco' });
for (const [b, ja, w] of [
  ['stone', '石', 'ts'], ['cobble', '丸石', 'tsw'], ['mossy_cobble', '苔むした丸石', 'tsw'], ['smooth_stone', 'なめらかな石', 's'], ['stone_bricks', '石レンガ', 'tsw'], ['mossy_stone_bricks', '苔むした石レンガ', 'tsw'],
  ['granite', '花崗岩', 'tsw'], ['diorite', '閃緑岩', 'tsw'], ['andesite', '安山岩', 'tsw'], ['polished_granite', '磨いた花崗岩', 'ts'], ['polished_diorite', '磨いた閃緑岩', 'ts'], ['polished_andesite', '磨いた安山岩', 'ts'],
  ['deep_cobble', '深層岩の丸石', 'tsw'], ['deep_bricks', '深層岩レンガ', 'tsw'], ['deep_tiles', '深層岩タイル', 'tsw'], ['bricks', 'レンガ', 'tsw'], ['mud_bricks', '日干しレンガ', 'tsw'],
  ['sandstone', '砂岩', 'tsw'], ['red_sandstone', '赤い砂岩', 'tsw'], ['quartz_block', '水晶石', 'ts'], ['ryugu_stone', '竜宮石', 'tsw'], ['ryugu_bricks', '竜宮レンガ', 'ts'], ['dark_ryugu', '濃い竜宮石', 'ts'],
  ['namako', 'なまこ壁', 'w'], ['kawara', '瓦', 'tsw'], ['blue_kawara', '青瓦', 'tsw'], ['red_kawara', '赤瓦', 'tsw'], ['scorched_bricks', '焦土レンガ', 'tsw'], ['red_scorched_bricks', '赤い焦土レンガ', 'tsw'],
  ['blackstone', '黒石', 'tsw'], ['blackstone_bricks', '黒石レンガ', 'tsw'], ['star_bricks', '星岩レンガ', 'tsw'], ['starlit_block', '夜光石', 'ts'],
]) variants(b, ja, w);

// 色もの
for (let i = 0; i < 16; i++) {
  const c = COLORS[i];
  const C = { color: i, group: 'deco' };
  def(c.n + '_wool', c.ja + '色の毛織', { ...C, hard: 0.8, tool: Tool.SHEARS, mat: 'cloth', tex: 'wool_' + c.n, burn: [30, 60], family: 'wool' });
  def(c.n + '_carpet', c.ja + '色のじゅうたん', { ...C, shape: Shape.CARPET, hard: 0.1, mat: 'cloth', tex: 'wool_' + c.n, burn: [60, 20], support: 'any', layer: Layer.SOLID, opaque: false, family: 'carpet', push: 1 });
  def(c.n + '_plaster', c.ja + '色のしっくい', { ...C, hard: 1.8, tool: PK, lvl: 1, tex: 'plaster_' + c.n, family: 'plaster' });
  def(c.n + '_terracotta', c.ja + '色の素焼き', { ...C, hard: 1.25, blast: 4, tool: PK, lvl: 1, tex: 'terracotta_' + c.n, family: 'terracotta' });
  def(c.n + '_glass', c.ja + '色のガラス', { ...C, hard: 0.3, mat: 'glass', layer: Layer.TRANS, opacity: 0, tex: 'glass_' + c.n, drop: 'fn:silk', family: 'glass' });
  def(c.n + '_pane', c.ja + '色のガラス板', { ...C, shape: Shape.PANE, hard: 0.3, mat: 'glass', layer: Layer.TRANS, opacity: 0, tex: 'glass_' + c.n, drop: 'fn:silk', family: 'pane', item: 'flat', flat: 'glass_' + c.n });
  def(c.n + '_bed', c.ja + '色の布団', { ...C, shape: Shape.BED, hard: 0.2, mat: 'cloth', tex: { all: 'bed_' + c.n, side: 'bed_side_' + c.n, end: 'bed_pillow' }, burn: [30, 60], group: 'func', family: 'bed', item: 'flat', flat: 'item_bed_' + c.n, push: 1 });
  def(c.n + '_chochin', c.ja + '色の提灯', { ...C, shape: Shape.LANTERN, hard: 0.3, mat: 'cloth', light: 14, support: 'lantern', tex: 'chochin_' + c.n, family: 'chochin', layer: Layer.CUTOUT, push: 1 });
  def(c.n + '_nobori', c.ja + '色ののぼり', { ...C, shape: Shape.NOBORI, solid: false, hard: 0.5, tool: AX, mat: 'wood', support: 'floor', tex: 'wool_' + c.n, family: 'nobori', item: 'flat', flat: 'item_nobori_' + c.n, push: 1 });
  def(c.n + '_candle', c.ja + '色のろうそく', { ...C, shape: Shape.CANDLE, solid: false, hard: 0.1, mat: 'cloth', support: 'floor', light: (m: number) => (m & 4 ? 3 * ((m & 3) + 1) : 0), tex: 'wool_' + c.n, family: 'candle', item: 'flat', flat: 'item_candle_' + c.n, push: 1 });
}
def('glass', 'ガラス', { hard: 0.3, mat: 'glass', layer: Layer.CUTOUT, opaque: false, opacity: 0, drop: 'fn:silk', group: 'deco' });
def('glass_pane', 'ガラス板', { shape: Shape.PANE, hard: 0.3, mat: 'glass', opacity: 0, tex: 'glass', drop: 'fn:silk', group: 'deco', item: 'flat', flat: 'glass' });
def('shoji', '障子', { shape: Shape.PANE, hard: 0.4, tool: AX, mat: 'wood', opacity: 1, tex: 'shoji', group: 'deco', layer: Layer.CUTOUT, burn: [30, 60], item: 'flat', flat: 'shoji' });
def('shoji_door', '障子戸', { shape: Shape.DOOR, hard: 1, tool: AX, mat: 'wood', tex: { all: 'shoji_door', top: 'shoji_door_top' }, support: 'door', family: 'door', item: 'flat', flat: 'item_door_shoji', group: 'circuit', burn: [30, 60], push: 1 });
def('iron_door', '鉄の戸', { shape: Shape.DOOR, hard: 5, tool: PK, lvl: 1, mat: 'metal', tex: { all: 'door_iron', top: 'door_top_iron' }, support: 'door', family: 'irondoor', item: 'flat', flat: 'item_door_iron', group: 'circuit', push: 1 });
def('iron_trapdoor', '鉄の落とし戸', { shape: Shape.TRAPDOOR, hard: 5, tool: PK, lvl: 1, mat: 'metal', tex: 'trapdoor_iron', family: 'irontrapdoor', group: 'circuit' });
def('iron_bars', '鉄格子', { shape: Shape.PANE, hard: 5, tool: PK, lvl: 1, mat: 'metal', tex: 'iron_bars', group: 'deco', item: 'flat', flat: 'iron_bars' });
def('tatami', '畳', { hard: 0.6, tool: HO, mat: 'grass', rot: 'axis2', tex: { top: 'tatami', bottom: 'planks_cedar', side: 'tatami_side' }, burn: [30, 40], group: 'deco' });
def('straw_mat', 'ござ', { shape: Shape.CARPET, hard: 0.1, mat: 'grass', tex: 'tatami', support: 'any', burn: [60, 40], group: 'deco', layer: Layer.SOLID, opaque: false, push: 1 });
def('bookshelf', '本棚', { hard: 1.5, tool: AX, mat: 'wood', tex: { top: 'planks_oak', bottom: 'planks_oak', side: 'bookshelf' }, burn: [30, 20], drop: ['book', 3, 3], group: 'func' });
def('ladder', 'はしご', { shape: Shape.LADDER, hard: 0.4, tool: AX, mat: 'wood', climb: true, support: 'wall', group: 'deco', item: 'flat', push: 1 });
def('scaffold', '足場', { shape: Shape.SCAFFOLD, hard: 0, mat: 'bamboo', climb: true, solid: true, tex: { top: 'scaffold_top', side: 'scaffold_side', bottom: 'scaffold_top' }, group: 'deco', burn: [60, 60], push: 1 });
def('chain', '鎖', { shape: Shape.CHAIN, hard: 5, tool: PK, lvl: 1, mat: 'metal', rot: 'axis', group: 'deco', item: 'flat', flat: 'item_chain' });
def('flower_pot', '植木鉢', { shape: Shape.POT, hard: 0, mat: 'stone', be: 'pot', tex: 'pot', group: 'deco', item: 'flat', flat: 'item_pot', push: 1 });

// 明かり
def('torch', 'たいまつ', { shape: Shape.TORCH, solid: false, hard: 0, mat: 'wood', light: 14, support: 'torch', group: 'deco', item: 'flat', push: 1 });
def('azure_torch', '青いたいまつ', { shape: Shape.TORCH, solid: false, hard: 0, mat: 'wood', light: 10, support: 'torch', group: 'deco', item: 'flat', push: 1 });
def('lantern', 'ランタン', { shape: Shape.LANTERN, hard: 3.5, tool: PK, mat: 'metal', light: 15, support: 'lantern', group: 'deco', layer: Layer.CUTOUT, push: 1 });
def('andon', '行灯', { shape: Shape.ANDON, hard: 0.5, tool: AX, mat: 'wood', light: 15, group: 'deco', tex: { side: 'andon', top: 'andon_top', bottom: 'andon_top' }, burn: [5, 20] });
def('stone_lantern', '石灯籠', { shape: Shape.STONE_LANTERN, hard: 2, tool: PK, lvl: 1, mat: 'stone', light: 13, group: 'deco', tex: { all: 'smooth_stone', side: 'stone_lantern' } });
def('campfire', 'たき火', { shape: Shape.CAMPFIRE, hard: 2, tool: AX, mat: 'wood', light: (m: number) => (m & 4 ? 15 : 0), be: 'campfire', tex: { all: 'campfire_log', top: 'campfire_fire' }, group: 'func', drop: ['charcoal', 2, 2], item: 'flat', flat: 'item_campfire' });
def('shine_stone', '輝石', { hard: 0.3, mat: 'glass', light: 15, drop: 'fn:ore:shine_dust:2:4', group: 'nature' });
def('sea_lantern', '竜宮灯', { hard: 0.3, mat: 'glass', light: 15, drop: 'fn:ore:ryugu_crystal:2:3', group: 'deco' });
def('shroom_light', '光る菌塊', { hard: 1, tool: HO, mat: 'wood', light: 15, group: 'nature' });
def('star_rod', '星灯', { shape: Shape.ROD, hard: 0, mat: 'wood', light: 14, support: 'attach0', group: 'deco', tex: 'star_rod', push: 1 });
def('frog_light', '月明かり石', { hard: 0.3, mat: 'cloth', light: 15, group: 'deco', tex: 'moon_light' });

// 鉱物ブロック
const mblock = (n: string, ja: string, lvl: number, p: P = {}) => def(n + '_block', ja + 'ブロック', { hard: 5, blast: 6, tool: PK, lvl, mat: 'metal', ...p });
mblock('coal', '石炭', 1, { mat: 'stone', burn: [5, 5] });
mblock('copper', '銅', 2);
mblock('iron', '鉄', 2);
mblock('gold', '金', 3);
mblock('thunder', '雷石', 1, { group: 'circuit' });
mblock('azure', '藍晶石', 2, { mat: 'stone' });
mblock('diamond', 'ダイヤ', 3);
mblock('jade', 'ヒスイ', 3);
mblock('meteor', '隕鉄', 4, { hard: 50, blast: 1200 });
mblock('bone', '骨', 1, { hard: 2, mat: 'stone', rot: 'axis', tex: { side: 'bone_block', end: 'bone_block_top' } });

// 設備
def('crafting_table', '作業台', { hard: 2.5, tool: AX, mat: 'wood', tex: { top: 'crafting_top', bottom: 'planks_oak', side: 'crafting_side', front: 'crafting_front' }, rot: 'face4', group: 'func', burn: [5, 5] });
const furn = (n: string, ja: string, t: string) => stone(n, ja, 3.5, { rot: 'face4', be: 'furnace', light: (m: number) => (m & 4 ? 13 : 0), tex: { top: t + '_top', bottom: t + '_top', side: t + '_side', front: t + '_front', lit: t + '_front_on' }, group: 'func' });
furn('furnace', 'かまど', 'furnace');
furn('blast_furnace', '溶鉱炉', 'blast');
furn('smoker', '燻製器', 'smoker');
def('chest', 'チェスト', { shape: Shape.CHEST, hard: 2.5, tool: AX, mat: 'wood', be: 'chest', group: 'func', tex: { all: 'chest_side', top: 'chest_top', bottom: 'chest_top', latch: 'gold_block' } });
def('trapped_chest', 'しかけチェスト', { shape: Shape.CHEST, hard: 2.5, tool: AX, mat: 'wood', be: 'chest', group: 'circuit', tex: { all: 'chest_side', top: 'chest_top', bottom: 'chest_top', latch: 'wool_red' } });
stone('warp_chest', '転移チェスト', 22, { shape: Shape.CHEST, be: 'warp_chest', light: 7, drop: 'fn:warpchest', tex: { all: 'warp_side', top: 'warp_top', bottom: 'warp_top', latch: 'jade_block' }, group: 'func', opaque: false, opacity: 0, push: 2 });
def('barrel', '樽', { hard: 2.5, tool: AX, mat: 'wood', rot: 'face6', be: 'barrel', tex: { front: 'barrel_top', back: 'barrel_bottom', side: 'barrel_side' }, group: 'func' });
def('furoshiki', 'ふろしき包み', { shape: Shape.BUNDLE, hard: 0.6, mat: 'cloth', be: 'furoshiki', tex: 'furoshiki', group: 'func', drop: 'fn:furoshiki', push: 1 });
stone('enchanting_table', '付呪台', 5, { shape: Shape.TABLE, blast: 1200, light: 7, be: 'enchant', tex: { top: 'enchant_top', bottom: 'obsidian', side: 'enchant_side' }, group: 'func', opaque: false, opacity: 0 });
def('anvil', '金床', { shape: Shape.ANVIL, hard: 5, blast: 1200, tool: PK, lvl: 1, mat: 'metal', fall: true, tex: 'anvil', group: 'func', push: 2 });
stone('grindstone', '砥石', 2, { shape: Shape.GRINDSTONE, tex: { all: 'grindstone', side: 'planks_ebony' }, group: 'func', opaque: false, opacity: 0 });
stone('brewing_stand', '調合台', 0.5, { shape: Shape.BREWING, light: 1, be: 'brewing', tex: { all: 'brewing', bottom: 'smooth_stone' }, group: 'func', opaque: false, opacity: 0, item: 'flat', flat: 'item_brewing', lvl: 0 });
stone('cauldron', '大釜', 2, { shape: Shape.CAULDRON, mat: 'metal', tex: { side: 'cauldron', top: 'cauldron_top' }, group: 'func', opaque: false, opacity: 0 });
def('composter', '堆肥箱', { shape: Shape.COMPOSTER, hard: 0.6, tool: AX, mat: 'wood', tex: { side: 'composter', top: 'composter_top', bottom: 'planks_oak' }, group: 'func', burn: [5, 20] });
def('smithing_table', '鍛冶台', { hard: 2.5, tool: AX, mat: 'wood', tex: { top: 'smithing_top', bottom: 'planks_ebony', side: 'smithing_side' }, group: 'func' });
stone('stonecutter', '石切り台', 3.5, { shape: Shape.STONECUTTER, tex: { all: 'smooth_stone', top: 'stonecutter_top', side: 'stonecutter_side' }, group: 'func', opaque: false, opacity: 0 });
def('loom', '機織り機', { hard: 2.5, tool: AX, mat: 'wood', rot: 'face4', tex: { top: 'loom_top', bottom: 'planks_oak', side: 'loom_side', front: 'loom_front' }, group: 'func' });
def('cartography', '製図台', { hard: 2.5, tool: AX, mat: 'wood', tex: { top: 'carto_top', bottom: 'planks_ebony', side: 'carto_side' }, group: 'func' });
def('phonograph', '蓄音機', { hard: 2, tool: AX, mat: 'wood', be: 'phono', tex: { top: 'phono_top', bottom: 'phono_side', side: 'phono_side' }, group: 'func' });
def('note_block', '音ブロック', { hard: 0.8, tool: AX, mat: 'wood', be: 'note', group: 'circuit' });
def('bell', '鐘', { shape: Shape.BELL, hard: 5, tool: PK, mat: 'metal', tex: { all: 'bell', side: 'planks_ebony' }, group: 'func', item: 'flat', flat: 'item_bell' });
def('prayer_light', '祈りの灯台', { hard: 3, mat: 'glass', light: 15, be: 'beacon', tex: 'prayer_light', group: 'func', layer: Layer.CUTOUT, opaque: false, opacity: 1 });
def('spawner', '呼び出しの炉', { hard: 5, tool: PK, lvl: 1, mat: 'metal', be: 'spawner', drop: null, xp: [15, 40], group: 'func', layer: Layer.CUTOUT, opaque: false, opacity: 1, push: 2 });
def('powder_keg', '火薬樽', { hard: 0, mat: 'wood', tex: { top: 'keg_top', bottom: 'keg_top', side: 'keg_side' }, burn: [15, 100], group: 'circuit' });
def('target', '的', { hard: 0.5, tool: HO, mat: 'grass', tex: { top: 'target_side', bottom: 'target_side', side: 'target' }, group: 'circuit' });
def('cake', 'ケーキ', { shape: Shape.CAKE, hard: 0.5, mat: 'cloth', tex: { top: 'cake_top', side: 'cake_side', bottom: 'cake_bottom', inner: 'cake_inner' }, drop: null, group: 'food', support: 'floor', item: 'flat', flat: 'item_cake', push: 1 });
stone('star_pedestal', '星の台座', -1, { shape: Shape.STAR_PEDESTAL, blast: 1e9, light: 1, tex: { top: 'pedestal_top', side: 'pedestal_side', bottom: 'star_stone', eye: 'pedestal_eye' }, drop: null, group: 'func', opaque: false, push: 2 });
def('star_gate', '星の門', { shape: Shape.STAR_GATE, solid: false, hard: -1, blast: 1e9, light: 15, drop: null, hidden: true, tex: 'star_gate', wave: Wave.PORTAL, push: 2, layer: Layer.SOLID, opaque: false });
def('gate', '炎の門', { shape: Shape.PORTAL, solid: false, hard: -1, blast: 1, light: 11, drop: null, hidden: true, tex: 'gate', wave: Wave.PORTAL, layer: Layer.TRANS, push: 2 });
def('whale_egg', '星クジラの卵', { shape: Shape.EGG, hard: 3, blast: 9, light: 1, fall: true, tex: 'whale_egg', group: 'deco' });
def('fire', '火', { shape: Shape.FIRE, solid: false, hard: 0, light: 15, replace: true, drop: null, hidden: true, tick: true, wave: Wave.FIRE, mat: 'cloth', push: 1 });
def('azure_fire', '青い火', { shape: Shape.FIRE, solid: false, hard: 0, light: 10, replace: true, drop: null, hidden: true, wave: Wave.FIRE, mat: 'cloth', push: 1 });
def('moving_block', '動くブロック', { shape: Shape.MOVING, hard: -1, drop: null, hidden: true, be: 'moving', opacity: 0, opaque: false, tex: 'missing', push: 2 });
def('barrier', '見えない壁', { shape: Shape.MOVING, hard: -1, blast: 1e9, drop: null, opacity: 0, opaque: false, group: 'func', tex: 'missing', item: 'flat', flat: 'item_barrier', push: 2 });

// 雷石回路
def('thunder_wire', '雷石の粉', { shape: Shape.WIRE, solid: false, hard: 0, mat: 'stone', support: 'floor', tint: Tint.WIRE, tex: { all: 'wire_dot', side: 'wire_line' }, drop: 'thunder_dust', hidden: true, push: 1 });
def('thunder_torch', '雷石トーチ', { shape: Shape.TORCH, solid: false, hard: 0, mat: 'wood', light: 7, support: 'torch', group: 'circuit', item: 'flat', push: 1 });
def('thunder_torch_off', '雷石トーチ', { shape: Shape.TORCH, solid: false, hard: 0, mat: 'wood', support: 'torch', drop: 'thunder_torch', hidden: true, push: 1 });
def('repeater', '中継器', { shape: Shape.REPEATER, hard: 0, mat: 'wood', support: 'floor', tex: { all: 'smooth_stone', top: 'repeater', on: 'thunder_torch', off: 'thunder_torch_off' }, group: 'circuit', item: 'flat', flat: 'item_repeater', push: 1 });
def('repeater_on', '中継器', { shape: Shape.REPEATER, hard: 0, mat: 'wood', support: 'floor', light: 7, tex: { all: 'smooth_stone', top: 'repeater_on', on: 'thunder_torch', off: 'thunder_torch_off' }, drop: 'repeater', hidden: true, push: 1 });
def('comparator', '比較器', { shape: Shape.COMPARATOR, hard: 0, mat: 'wood', support: 'floor', be: 'comparator', tex: { all: 'smooth_stone', top: 'comparator', on: 'thunder_torch', off: 'thunder_torch_off' }, group: 'circuit', item: 'flat', flat: 'item_comparator', push: 1 });
def('lever', 'レバー', { shape: Shape.LEVER, solid: false, hard: 0.5, mat: 'wood', support: 'attach', tex: { all: 'cobble', side: 'lever' }, group: 'circuit', item: 'flat', flat: 'item_lever', push: 1 });
def('stone_button', '石のボタン', { shape: Shape.BUTTON, solid: false, hard: 0.5, tool: PK, mat: 'stone', support: 'attach', tex: 'stone', family: 'button', group: 'circuit', layer: Layer.SOLID, opaque: false, push: 1 });
def('stone_plate', '石の感圧板', { shape: Shape.PLATE, solid: false, hard: 0.5, tool: PK, mat: 'stone', support: 'floor', tex: 'stone', family: 'plate', group: 'circuit', layer: Layer.SOLID, opaque: false, push: 1 });
def('gold_plate', '軽量感圧板', { shape: Shape.PLATE, solid: false, hard: 0.5, tool: PK, mat: 'metal', support: 'floor', tex: 'gold_block', family: 'weightplate', group: 'circuit', layer: Layer.SOLID, opaque: false, push: 1 });
def('iron_plate', '重量感圧板', { shape: Shape.PLATE, solid: false, hard: 0.5, tool: PK, mat: 'metal', support: 'floor', tex: 'iron_block', family: 'weightplate', group: 'circuit', layer: Layer.SOLID, opaque: false, push: 1 });
def('piston', 'ピストン', { shape: Shape.PISTON, hard: 1.5, tool: PK, mat: 'stone', rot: 'face6', tex: { front: 'piston_top', side: 'piston_side', back: 'piston_bottom', inner: 'piston_inner' }, group: 'circuit', opaque: false, opacity: 0, layer: Layer.SOLID });
def('sticky_piston', '粘着ピストン', { shape: Shape.PISTON, hard: 1.5, tool: PK, mat: 'stone', rot: 'face6', tex: { front: 'piston_top_sticky', side: 'piston_side', back: 'piston_bottom', inner: 'piston_inner' }, group: 'circuit', opaque: false, opacity: 0, layer: Layer.SOLID });
def('piston_head', 'ピストンの先', { shape: Shape.PISTON_HEAD, hard: 1.5, tool: PK, mat: 'stone', tex: { front: 'piston_top', sticky: 'piston_top_sticky', side: 'piston_side', back: 'piston_top' }, drop: null, hidden: true, layer: Layer.SOLID, opaque: false, push: 2 });
def('observer', '観測器', { hard: 3, tool: PK, lvl: 1, mat: 'stone', rot: 'face6', tex: { front: 'observer_front', back: 'observer_back', side: 'observer_side', lit: 'observer_back_on' }, group: 'circuit' });
stone('dispenser', '発射装置', 3.5, { rot: 'face6', be: 'dispenser', tex: { front: 'dispenser_front', side: 'furnace_side', back: 'furnace_top' }, group: 'circuit' });
stone('dropper', '落下装置', 3.5, { rot: 'face6', be: 'dispenser', tex: { front: 'dropper_front', side: 'furnace_side', back: 'furnace_top' }, group: 'circuit' });
stone('hopper', 'ホッパー', 3, { shape: Shape.HOPPER, mat: 'metal', be: 'hopper', tex: { all: 'hopper', top: 'hopper_top' }, group: 'circuit', opaque: false, opacity: 0, item: 'flat', flat: 'item_hopper' });
def('thunder_lamp', '雷石ランプ', { hard: 0.3, mat: 'glass', tex: 'lamp', group: 'circuit' });
def('thunder_lamp_on', '雷石ランプ', { hard: 0.3, mat: 'glass', tex: 'lamp_on', light: 15, drop: 'thunder_lamp', hidden: true });
def('daylight_sensor', '日照計', { shape: Shape.SENSOR, hard: 0.2, tool: AX, mat: 'wood', tex: { top: 'sensor_top', side: 'sensor_side', bottom: 'sensor_side' }, group: 'circuit' });
def('night_sensor', '月光計', { shape: Shape.SENSOR, hard: 0.2, tool: AX, mat: 'wood', tex: { top: 'sensor_top_inv', side: 'sensor_side', bottom: 'sensor_side' }, group: 'circuit' });
const rail = (n: string, ja: string, p: P = {}) => def(n, ja, { shape: Shape.RAIL, solid: false, hard: 0.7, tool: PK, mat: 'metal', support: 'floor', group: 'circuit', item: 'flat', push: 0, ...p });
rail('rail', 'レール', { tex: { all: 'rail', side: 'rail_curve' } });
rail('powered_rail', '加速レール', { tex: { all: 'powered_rail', side: 'powered_rail_on' } });
rail('detector_rail', '感知レール', { tex: { all: 'detector_rail', side: 'detector_rail_on' } });
rail('activator_rail', '起動レール', { tex: { all: 'activator_rail', side: 'activator_rail_on' } });
// 頭・飾り
def('haniwa_head', 'ハニワの頭', { shape: Shape.HEAD, solid: true, hard: 1, mat: 'stone', rot: 'face4', tex: { front: 'haniwa_front', side: 'haniwa_face', top: 'haniwa_face', bottom: 'haniwa_face' }, group: 'deco' });
def('serpent_scale_block', '大蛇のうろこ', { hard: 3, tool: PK, lvl: 1, mat: 'stone', group: 'deco' });
def('magatama_altar', '勾玉の祭壇', { hard: 20, blast: 1200, tool: PK, lvl: 4, mat: 'stone', light: 5, tex: { top: 'altar_top', bottom: 'obsidian', side: 'altar_side' }, group: 'func', push: 2 });
def('lectern', '書見台', { shape: Shape.LECTERN, hard: 2.5, tool: AX, mat: 'wood', be: 'lectern', tex: { all: 'planks_oak', top: 'lectern_top', side: 'bookshelf' }, group: 'func' });
def('command_block', '言霊ブロック', { hard: -1, blast: 1e9, mat: 'metal', rot: 'face6', be: 'command', tex: { front: 'command_front', side: 'command_side', back: 'command_back' }, drop: null, group: 'func', push: 2 });
def('torii_gate_core', 'しめ縄', { shape: Shape.CARPET, solid: false, hard: 0.2, mat: 'grass', tex: 'shimenawa', group: 'deco', support: 'any', hidden: true });

// ======================== 状態ごとの表(速く引くため) ========================
export const N_BLOCKS = BLOCKS.length;
export const OPAQUE = new Uint8Array(65536); // 光も面も完全にさえぎる立方体
export const OPACITY = new Uint8Array(65536);
export const EMIT = new Uint8Array(65536);
export const SHAPE = new Uint8Array(4096);
export const LAYER = new Uint8Array(4096);
export const SOLID = new Uint8Array(4096);
export const REPLACE = new Uint8Array(4096);
export const TICKS = new Uint8Array(4096);
export const TINT = new Uint8Array(4096);
export const WAVE = new Uint8Array(4096);
export const WATERY = new Uint8Array(4096);
export const FULLCUBE = new Uint8Array(65536); // 当たり判定が立方体
export const STATE_TEX = new Uint16Array(65536 * 6);
export const STATE_ROT = new Uint8Array(65536 * 6);

export function texOf(d: BlockDef, key: string): number {
  const t = d.tex;
  if (typeof t === 'string') return tex(t);
  return tex(t[key] ?? t.all ?? t.side ?? t.top ?? 'missing');
}
/** d.texのうち、その名前があるときだけ返す */
export function texHas(d: BlockDef, key: string): number {
  const t = d.tex;
  return typeof t === 'object' && t[key] ? tex(t[key]) : -1;
}

for (const d of BLOCKS) {
  const id = d.id;
  SHAPE[id] = d.shape;
  LAYER[id] = d.layer;
  SOLID[id] = d.solid ? 1 : 0;
  REPLACE[id] = d.replace ? 1 : 0;
  TICKS[id] = d.tick ? 1 : 0;
  TINT[id] = d.tint;
  WAVE[id] = d.wave;
  WATERY[id] = d.water || d.name === 'water' ? 1 : 0;
  for (let m = 0; m < 16; m++) {
    const s = (id << 4) | m;
    let op = d.opaque;
    let opac = d.opacity;
    if (d.shape === Shape.SLAB && m === 2) op = true;
    if (d.shape === Shape.SNOW && m === 7) op = true;
    OPAQUE[s] = op ? 1 : 0;
    OPACITY[s] = op ? 15 : d.shape === Shape.SLAB || d.shape === Shape.STAIRS ? 0 : opac;
    EMIT[s] = typeof d.light === 'function' ? d.light(m) : d.light;
    FULLCUBE[s] = d.solid && (d.shape === Shape.CUBE || op) ? 1 : 0;
    // 面のテクスチャ
    const o = s * 6;
    const T = (f: number, k: string) => (STATE_TEX[o + f] = texOf(d, k));
    T(0, 'bottom'); T(1, 'top'); T(2, 'side'); T(3, 'side'); T(4, 'side'); T(5, 'side'); if (d.shape === Shape.FARMLAND && m > 2) T(1, 'wet');
    if (d.rot === 'axis') {
      const ax = m & 3;
      for (let f = 0; f < 6; f++) T(f, 'side');
      if (ax === 0) { T(0, 'end'); T(1, 'end'); }
      else if (ax === 1) { T(4, 'end'); T(5, 'end'); STATE_ROT[o] = STATE_ROT[o + 1] = 1; STATE_ROT[o + 2] = STATE_ROT[o + 3] = 1; }
      else { T(2, 'end'); T(3, 'end'); STATE_ROT[o + 4] = STATE_ROT[o + 5] = 1; }
    } else if (d.rot === 'axis2') {
      if (m & 1) STATE_ROT[o] = STATE_ROT[o + 1] = 1;
    } else if (d.rot === 'face4') {
      const f = (m & 3) + 2;
      T(f, m & 4 && texHas(d, 'lit') >= 0 ? 'lit' : 'front');
    } else if (d.rot === 'face6') {
      const f = Math.min(5, m & 7);
      for (let k = 0; k < 6; k++) T(k, 'side');
      T(f, 'front');
      T(opp6(f), m & 8 && texHas(d, 'lit') >= 0 ? 'lit' : 'back');
      // 横向きのときは側面の絵を正面向きに回す(上向きが基準)
      const R = [[0, 0, 2, 2, 2, 2], [0, 0, 0, 0, 0, 0], [0, 2, 0, 0, 3, 1], [2, 0, 0, 0, 1, 3], [3, 3, 1, 3, 0, 0], [1, 1, 3, 1, 0, 0]][f];
      for (let k = 0; k < 6; k++) STATE_ROT[o + k] = R[k];
    }
  }
}
function opp6(f: number) { return f ^ 1; }

// 特別な名前のテクスチャを先に登録しておく(順番をワーカーと合わせるため、必ずここで)
for (const s of ['destroy0', 'destroy1', 'destroy2', 'destroy3', 'destroy4', 'destroy5', 'destroy6', 'destroy7', 'destroy8', 'destroy9',
  'grass_side_overlay', 'snow_side', 'wire_dot', 'wire_line', 'wire_cross', 'bed_bottom', 'bamboo_stalk', 'bamboo_leaf_s', 'bamboo_leaf_l', 'item_pot', 'water', 'fire', 'azure_fire', 'farmland_wet',
  'dripstone_tip', 'dripstone_mid', 'dripstone_base', 'lava', 'campfire_ember', 'hopper_inner', 'white', 'tray', 'pages', 'white_flame', 'chain']) tex(s);
for (const d of BLOCKS) {
  if (d.flat) tex(d.flat);
  if (d.shape === Shape.CROP || d.shape === Shape.RICE) for (let i = 0; i < 8; i++) tex(d.name + '_' + i);
  if (d.shape === Shape.STEM) for (let i = 0; i < 9; i++) tex(d.name + '_' + i);
  if (d.shape === Shape.BERRY) for (let i = 0; i < 4; i++) tex(d.name + '_' + i);
  if (d.shape === Shape.TALL) { tex(d.name + '_top'); tex(d.name + '_bottom'); }
  if (d.name === 'kelp') tex('kelp_body');
  if (d.name === 'firefly_vine') tex('firefly_vine_lit');
}

for (const d of BLOCKS) if (typeof d.tex === 'object') for (const k in d.tex) tex(d.tex[k]);
/** ここから先で新しい名前を足すと番号がずれるので、分かるように止める */
let frozen = true;
export const TEX_COUNT = TEX_NAMES.length;
export function texFrozen(name: string): number {
  const i = texIdx[name];
  if (i === undefined && frozen) { console.warn('未登録のテクスチャ', name); return 0; }
  return i;
}
// 植木鉢に植えられるもの(metaの番号順)
export const POT_PLANTS = ['', 'dandelion', 'poppy', 'cornflower', 'lily_bell', 'higanbana', 'kikyo', 'cosmos', 'tulip', 'hydrangea', 'red_mushroom', 'brown_mushroom', 'cactus', 'fern', 'sakura_sapling', 'cedar_sapling'];

export const isWood = (id: number) => !!BLOCKS[id].wood;
export const st = (name: string, meta = 0) => (B[name] << 4) | meta;
