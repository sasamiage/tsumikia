// 宝箱の中身
import { RNG } from '../core/util';
import { DISCS, ITEM, Stack, mk } from './items';
import { roll } from './enchant';

type Row = [string, number, number, number]; // 名前, 重み, 最少, 最多 (名前の前に'*'=付呪つき, '~'=使い古し)
const T: Record<string, { n: [number, number]; rows: Row[]; sure?: Row[]; more?: { n: [number, number]; rows: Row[] } }> = {
  dungeon: { n: [3, 6], rows: [['bread', 20, 1, 3], ['iron_ingot', 14, 1, 4], ['gold_ingot', 7, 1, 4], ['thunder_dust', 12, 1, 6], ['coal', 14, 1, 6], ['string', 10, 1, 8], ['bone', 10, 1, 8], ['mud_lump', 8, 1, 6], ['saddle', 8, 1, 1], ['name_tag', 8, 1, 1], ['golden_apple', 5, 1, 1], ['#disc', 9, 1, 1], ['*book', 8, 1, 1], ['iron_horse_armor', 5, 1, 1], ['golden_horse_armor', 4, 1, 1], ['diamond_horse_armor', 2, 1, 1], ['melon_seeds', 8, 2, 4], ['pumpkin_seeds', 8, 2, 4], ['daikon_seeds', 8, 2, 4]] },
  mine: { n: [3, 6], rows: [['rail', 18, 4, 9], ['powered_rail', 5, 1, 4], ['detector_rail', 5, 1, 4], ['torch', 14, 1, 16], ['iron_ingot', 11, 1, 5], ['gold_ingot', 6, 1, 3], ['thunder_dust', 6, 4, 9], ['azurite', 6, 4, 9], ['diamond', 4, 1, 2], ['coal', 12, 3, 8], ['bread', 14, 1, 3], ['melon_seeds', 8, 2, 4], ['~iron_pickaxe', 8, 1, 1], ['name_tag', 8, 1, 1], ['golden_apple', 6, 1, 1], ['*book', 7, 1, 1]] },
  house_farmer: { n: [3, 7], rows: [['wheat_item', 10, 2, 7], ['rice_item', 10, 2, 7], ['bread', 8, 1, 4], ['onigiri', 8, 1, 3], ['daikon_root', 6, 1, 4], ['jade', 3, 1, 3], ['wheat_seeds', 5, 2, 6], ['soybean', 6, 2, 6], ['daikon_seeds', 5, 1, 5], ['stone_hoe', 3, 1, 1]] },
  house_smith: { n: [4, 8], rows: [['iron_ingot', 14, 1, 5], ['gold_ingot', 5, 1, 3], ['coal', 10, 2, 6], ['diamond', 2, 1, 2], ['iron_pickaxe', 4, 1, 1], ['iron_sword', 4, 1, 1], ['iron_helmet', 3, 1, 1], ['iron_chestplate', 3, 1, 1], ['iron_leggings', 3, 1, 1], ['iron_boots', 3, 1, 1], ['bread', 8, 1, 3], ['apple', 6, 1, 3], ['obsidian', 4, 3, 7], ['iron_horse_armor', 2, 1, 1], ['saddle', 3, 1, 1]] },
  house_scholar: { n: [3, 6], rows: [['book', 12, 1, 4], ['washi', 14, 2, 8], ['*book', 5, 1, 1], ['jade', 5, 1, 4], ['azurite', 8, 2, 6], ['compass', 3, 1, 1], ['black_dye', 5, 1, 4], ['bread', 6, 1, 3]] },
  house_priest: { n: [2, 5], rows: [['mystic_washi', 8, 1, 2], ['jade', 6, 1, 4], ['gold_ingot', 3, 1, 2], ['thunder_dust', 6, 1, 5], ['azurite', 6, 1, 4], ['white_candle', 8, 1, 4], ['dango', 8, 1, 3]] },
  house_cook: { n: [3, 7], rows: [['bread', 9, 1, 4], ['cooked_rice', 9, 2, 6], ['miso', 8, 1, 4], ['cooked_chicken', 6, 1, 3], ['steak', 4, 1, 3], ['coal', 8, 1, 6], ['jade', 4, 1, 3], ['nori', 7, 1, 6], ['tofu', 7, 1, 4]] },
  house_fisher: { n: [2, 6], rows: [['aji', 10, 1, 4], ['sake', 8, 1, 4], ['kani', 5, 1, 3], ['string', 6, 1, 4], ['~fishing_rod', 5, 1, 1], ['jade', 4, 1, 3], ['kelp', 8, 2, 6], ['oak_boat', 2, 1, 1]] },
  house_bowyer: { n: [3, 6], rows: [['arrow', 12, 4, 14], ['flint', 8, 1, 5], ['feather', 8, 1, 5], ['stick', 8, 2, 8], ['jade', 4, 1, 3], ['bow', 2, 1, 1], ['string', 6, 1, 4]] },
  house_mason: { n: [3, 6], rows: [['clay_ball', 10, 2, 8], ['brick', 8, 2, 8], ['stone_bricks', 7, 4, 12], ['kawara', 8, 4, 12], ['flower_pot', 4, 1, 2], ['jade', 4, 1, 3], ['yellow_dye', 4, 1, 3]] },
  house_weaver: { n: [3, 6], rows: [['white_wool', 9, 2, 6], ['string', 8, 2, 6], ['red_dye', 5, 1, 4], ['blue_dye', 5, 1, 4], ['purple_dye', 5, 1, 4], ['shears', 4, 1, 1], ['jade', 4, 1, 3], ['pink_wool', 4, 1, 3]] },
  house_mapper: { n: [3, 6], rows: [['washi', 10, 2, 8], ['map', 7, 1, 2], ['compass', 5, 1, 1], ['bread', 7, 1, 3], ['jade', 4, 1, 4], ['spyglass', 1, 1, 1], ['stick', 6, 2, 6]] },
  shrine: { n: [2, 5], rows: [['mystic_washi', 10, 1, 3], ['jade', 6, 1, 4], ['gold_nugget', 10, 3, 12], ['inari', 8, 1, 3], ['amazake', 6, 1, 2], ['golden_apple', 3, 1, 1], ['red_chochin', 6, 1, 3], ['omamori', 1, 1, 1], ['*book', 4, 1, 1]] },
  castle: { n: [3, 7], rows: [['iron_ingot', 12, 2, 6], ['gold_ingot', 7, 1, 4], ['arrow', 10, 4, 16], ['bread', 8, 1, 4], ['*iron_sword', 4, 1, 1], ['*iron_chestplate', 3, 1, 1], ['iron_helmet', 5, 1, 1], ['jade', 5, 1, 4], ['bow', 5, 1, 1], ['*book', 5, 1, 1], ['onigiri', 8, 1, 4]] },
  castle_top: { n: [4, 7], sure: [['*diamond_sword', 1, 1, 1]], rows: [['diamond', 9, 1, 4], ['gold_ingot', 10, 3, 8], ['jade', 8, 2, 8], ['*book', 9, 1, 1], ['golden_apple', 7, 1, 2], ['omamori', 4, 1, 1], ['*diamond_helmet', 3, 1, 1], ['diamond_horse_armor', 4, 1, 1], ['#disc', 4, 1, 1]] },
  tomb: { n: [3, 6], rows: [['gold_ingot', 13, 2, 7], ['iron_ingot', 10, 1, 5], ['jade', 8, 1, 3], ['diamond', 4, 1, 3], ['bone', 12, 4, 6], ['spider_eye', 8, 1, 3], ['mud_lump', 10, 3, 7], ['*book', 7, 1, 1], ['golden_apple', 6, 1, 1], ['god_apple', 1, 1, 1], ['iron_horse_armor', 5, 1, 1], ['golden_horse_armor', 4, 1, 1], ['diamond_horse_armor', 2, 1, 1], ['gunpowder', 8, 1, 8], ['string', 8, 1, 8]] },
  jungle: { n: [3, 6], rows: [['bamboo', 12, 1, 6], ['gold_ingot', 12, 2, 7], ['jade', 6, 1, 3], ['diamond', 4, 1, 3], ['bone', 10, 2, 6], ['iron_ingot', 9, 1, 5], ['*book', 4, 1, 1], ['iron_horse_armor', 3, 1, 1], ['amethyst_shard', 7, 2, 6]] },
  arrows: { n: [2, 4], rows: [['arrow', 10, 3, 7]] },
  library: { n: [3, 6], rows: [['book', 15, 1, 4], ['washi', 14, 2, 8], ['*book', 14, 1, 1], ['compass', 3, 1, 1], ['map', 3, 1, 1], ['azurite', 8, 2, 6]] },
  temple: { n: [2, 5], rows: [['warp_orb', 10, 1, 1], ['iron_ingot', 11, 1, 5], ['gold_ingot', 7, 1, 3], ['thunder_dust', 7, 4, 9], ['bread', 14, 1, 3], ['apple', 12, 1, 3], ['iron_pickaxe', 6, 1, 1], ['iron_sword', 5, 1, 1], ['iron_chestplate', 4, 1, 1], ['golden_apple', 3, 1, 1], ['*book', 6, 1, 1], ['jade', 5, 1, 3], ['diamond', 3, 1, 2], ['#disc', 3, 1, 1]] },
  ryugu: { n: [3, 6], rows: [['ryugu_shard', 14, 3, 9], ['ryugu_crystal', 10, 2, 6], ['gold_ingot', 8, 1, 5], ['maguro', 8, 1, 3], ['wet_sponge', 6, 1, 2], ['jade', 6, 1, 4], ['*book', 5, 1, 1], ['lotus', 5, 1, 3], ['#disc', 4, 1, 1]] },
  ryugu_top: { n: [4, 7], sure: [['sea_heart', 1, 1, 1], ['*mori', 1, 1, 1]], rows: [['diamond', 8, 1, 4], ['gold_ingot', 9, 3, 9], ['ryugu_crystal', 9, 3, 8], ['sponge', 7, 1, 3], ['jade_block', 3, 1, 1], ['*book', 7, 1, 1], ['disc_umi', 5, 1, 1], ['golden_apple', 5, 1, 1]] },
  ship: { n: [3, 7], rows: [['washi', 8, 1, 12], ['potato', 7, 2, 6], ['bad_potato', 5, 2, 6], ['wheat_item', 7, 8, 16], ['coal', 6, 2, 8], ['mud_lump', 8, 5, 16], ['gunpowder', 5, 1, 5], ['iron_ingot', 11, 1, 5], ['gold_ingot', 6, 1, 4], ['jade', 6, 1, 5], ['diamond', 2, 1, 1], ['azurite', 6, 1, 9], ['xp_bottle', 3, 1, 3], ['compass', 3, 1, 1], ['map', 5, 1, 1], ['*leather_boots', 3, 1, 1], ['rice_item', 6, 3, 10]] },
  kamakura: { n: [2, 5], rows: [['snowball', 10, 4, 12], ['mochi', 10, 1, 4], ['coal', 8, 1, 5], ['bread', 7, 1, 3], ['stone_axe', 4, 1, 1], ['golden_apple', 3, 1, 1], ['jade', 4, 1, 2], ['disc_yuki', 2, 1, 1], ['nabe', 5, 1, 1]] },
  hut: { n: [2, 5], rows: [['glass_bottle', 10, 1, 4], ['thunder_dust', 8, 1, 6], ['shine_dust', 8, 1, 6], ['spider_eye', 7, 1, 3], ['sugar', 8, 1, 6], ['gunpowder', 6, 1, 4], ['red_mushroom', 8, 1, 4], ['!potion', 7, 1, 1], ['ferment_eye', 5, 1, 2]] },
  ruin_gate: { n: [3, 7], rows: [['obsidian', 12, 1, 3], ['flint', 12, 1, 4], ['iron_nugget', 12, 9, 18], ['flint_and_steel', 10, 1, 1], ['fire_charge', 10, 1, 3], ['golden_apple', 6, 1, 1], ['gold_nugget', 9, 4, 20], ['*golden_sword', 6, 1, 1], ['*golden_axe', 6, 1, 1], ['*golden_pickaxe', 5, 1, 1], ['*golden_helmet', 5, 1, 1], ['*golden_boots', 5, 1, 1], ['gold_melon', 4, 4, 9], ['god_apple', 1, 1, 1], ['gold_ingot', 5, 2, 8]] },
  tower: { n: [3, 6], rows: [['arrow', 10, 2, 7], ['string', 6, 1, 6], ['xp_bottle', 5, 1, 2], ['iron_ingot', 7, 1, 4], ['jade', 7, 1, 5], ['*book', 5, 1, 1], ['crossbow', 5, 1, 1], ['oak_log', 6, 2, 5], ['wheat_item', 6, 3, 5], ['carrot', 5, 3, 5], ['disc_oni', 3, 1, 1], ['golden_apple', 2, 1, 1]] },
  ember_fort: { n: [3, 6], rows: [['diamond', 5, 1, 3], ['iron_ingot', 6, 1, 5], ['gold_ingot', 14, 1, 3], ['golden_sword', 5, 1, 1], ['golden_chestplate', 5, 1, 1], ['flint_and_steel', 5, 1, 1], ['emberwood_sapling', 9, 3, 7], ['saddle', 8, 1, 1], ['golden_horse_armor', 7, 1, 1], ['iron_horse_armor', 5, 1, 1], ['diamond_horse_armor', 3, 1, 1], ['obsidian', 4, 2, 4], ['ember_rod', 5, 1, 2], ['disc_homura', 4, 1, 1], ['meteor_template', 1, 1, 1]] },
  mogura: { n: [3, 6], sure: [['meteor_template', 1, 1, 1]], rows: [['gold_ingot', 12, 3, 9], ['gold_block', 5, 1, 3], ['meteor_shard', 6, 1, 3], ['meteor_ingot', 2, 1, 1], ['*diamond_pickaxe', 3, 1, 1], ['*diamond_sword', 2, 1, 1], ['*golden_axe', 6, 1, 1], ['ember_jelly', 6, 2, 6], ['quartz', 8, 8, 23], ['glow_arrow', 7, 10, 22], ['iron_ingot', 6, 3, 9], ['crossbow', 6, 1, 1], ['god_apple', 1, 1, 1]] },
  star_castle: { n: [3, 6], rows: [['diamond', 6, 2, 7], ['iron_ingot', 10, 4, 8], ['gold_ingot', 12, 2, 7], ['jade', 4, 2, 6], ['daikon_seeds', 3, 1, 10], ['saddle', 3, 1, 1], ['*diamond_sword', 3, 1, 1], ['*diamond_pickaxe', 3, 1, 1], ['*diamond_helmet', 3, 1, 1], ['*diamond_chestplate', 3, 1, 1], ['*diamond_leggings', 3, 1, 1], ['*diamond_boots', 3, 1, 1], ['*iron_sword', 3, 1, 1], ['disc_hoshi', 3, 1, 1], ['hako_shell', 3, 1, 2]] },
  tengu: { n: [2, 4], sure: [['tengu_wings', 1, 1, 1], ['firework', 1, 8, 24]], rows: [['tengu_feather', 10, 2, 5], ['diamond', 8, 2, 5], ['god_apple', 1, 1, 1], ['*book', 8, 1, 1], ['wind_charge', 8, 6, 16]] },
  // 釣り
  fish: { n: [1, 1], rows: [['aji', 50, 1, 1], ['sake', 25, 1, 1], ['maguro', 10, 1, 1], ['kingyo', 4, 1, 1], ['fugu', 11, 1, 1], ['kani', 6, 1, 1]] },
  junk: { n: [1, 1], rows: [['lily_pad', 17, 1, 1], ['~leather_boots', 10, 1, 1], ['leather', 10, 1, 1], ['bone', 10, 1, 1], ['string', 5, 1, 1], ['~fishing_rod', 2, 1, 1], ['bowl', 10, 1, 1], ['stick', 5, 1, 1], ['black_dye', 1, 10, 10], ['glass_bottle', 10, 1, 1], ['mud_lump', 10, 1, 1], ['bamboo', 10, 1, 1]] },
  treasure: { n: [1, 1], rows: [['*~bow', 1, 1, 1], ['*book', 1, 1, 1], ['*~fishing_rod', 1, 1, 1], ['name_tag', 1, 1, 1], ['saddle', 1, 1, 1], ['ryugu_shard', 1, 2, 5], ['disc_umi', 1, 1, 1]] },
};
const DISC = DISCS.map((d) => d[0]);
function make(row: Row, r: RNG): Stack {
  let n = row[0], en = false, old = false; while ('*~!#'.includes(n[0])) { if (n[0] === '*') en = true; if (n[0] === '~') old = true; if (n[0] === '!') return { i: 'potion', n: 1, x: r.pick(['heal', 'regen', 'poison', 'speed', 'night', 'waterb']) }; if (n === '#disc') return mk(r.pick(DISC)); n = n.slice(1); }
  if (!ITEM[n]) { console.warn('宝箱: 不明な物 ' + n); return mk('stick'); }
  let s = mk(n, Math.min(ITEM[n].max, r.range(row[2], row[3])));
  if (old && ITEM[n].dur) s.d = r.int(Math.floor(ITEM[n].dur * 0.75));
  if (en) { const e = roll(s, 20 + r.int(19), () => r.next(), true); s = n === 'book' ? { i: 'enchanted_book', n: 1, e } : { ...s, e }; }
  return s;
}
export function rollLoot(name: string, seed: number): Stack[] {
  const t = T[name] || T.dungeon, r = new RNG(seed >>> 0 || 1), o: Stack[] = [];
  for (const s of t.sure || []) o.push(make(s, r));
  const n = r.range(t.n[0], t.n[1]), tot = t.rows.reduce((a, q) => a + q[1], 0);
  for (let i = 0; i < n; i++) { let k = r.next() * tot; for (const q of t.rows) { k -= q[1]; if (k <= 0) { o.push(make(q, r)); break; } } }
  return o;
}
export const LOOT = T;
