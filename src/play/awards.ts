// 実績
export interface Award { id: string; ja: string; tip: string; icon: string; g: string; big?: boolean }
export const AWARDS: Award[] = [];
export const AW: Record<string, Award> = {};
const G = (g: string, l: [string, string, string, string, boolean?][]) => { for (const [id, ja, tip, icon, big] of l) AWARDS.push((AW[id] = { id, ja, tip, icon, g, big })); };
G('はじめの一歩', [
  ['wood', '木を切る', '木をなぐって原木を手に入れる', 'oak_log'], ['table', 'ものづくりの始まり', '作業台を作る', 'crafting_table'], ['pick', '石のある方へ', '木のツルハシを作る', 'wooden_pickaxe'], ['stone', '石器時代', '石を採掘する', 'cobble'], ['furnace', '火のある暮らし', 'かまどを作る', 'furnace'],
  ['iron', '鉄は熱いうちに', '鉄のインゴットを手に入れる', 'iron_ingot'], ['ironpick', '一人前の道具', '鉄のツルハシを作る', 'iron_pickaxe'], ['armor', '身を守る', '鉄の防具を1つ着る', 'iron_chestplate'], ['diamond', 'きらめく青', 'ダイヤモンドを見つける', 'diamond', true], ['sleep', 'おやすみなさい', '寝床で眠って朝をむかえる', 'red_bed'], ['farm', '種まき', '畑に種をまく', 'wheat_seeds'], ['bread', 'いただきます', 'パンを作る', 'bread'],
]);
G('くらし', [
  ['breed', 'かわいい家族', '動物を増やす', 'wheat_item'], ['tame', '友だち', '動物をなつかせる', 'cooked_boar'], ['milk', 'しぼりたて', 'ケウシの乳をしぼる', 'milk_bucket'], ['honey', '甘い宝物', 'ハチの巣から蜜をとる', 'honey_bottle'], ['fish', '一匹目', '魚をつる', 'fishing_rod'], ['treasure', '大物', '釣りで宝物をつる', 'enchanted_book'], ['trade', 'まいどあり', 'ドングリ族と取引する', 'jade'], ['master', '達人の店', 'ドングリ族を達人まで育てる', 'jade_block', true], ['name', '名づけ親', '生き物に名前をつける', 'name_tag'],
  ['enchant', 'ふしぎな力', '道具に付呪をする', 'enchanting_table'], ['lv30', 'もの知り', '経験レベル30になる', 'xp_bottle'], ['brew', '薬屋さん', '薬を調合する', 'brewing_stand'], ['beacon', '祈りの灯', '祈りの灯をともす', 'prayer_light', true], ['disc', '音のある風景', '蓄音機で曲をかける', 'phonograph'], ['golem', 'ねんどの番人', 'ハニワ番人を組み立てる', 'haniwa_head'], ['cure', 'もとの姿へ', '泥にされたドングリ族を治す', 'golden_apple', true], ['feast', '食いしん坊', '20種類の食べ物を食べる', 'sushi_maguro', true], ['circuit', '雷の知恵', '雷石を手に入れる', 'thunder_dust'],
]);
G('冒険', [
  ['shield', '受け流し', '盾で攻撃を防ぐ', 'shield'], ['hunt', '怪物退治', '敵を1体たおす', 'iron_sword'], ['hunter', '怪物はかせ', '15種類の敵をたおす', 'diamond_sword', true], ['boat', '舟の旅', '舟に乗る', 'oak_boat'], ['cart', 'ガタンゴトン', 'トロッコに乗る', 'minecart'], ['horse', '人馬一体', 'ウマに乗る', 'saddle'], ['village', '村をたずねて', '村を見つける', 'bell'], ['shrine', '鳥居の先へ', '神社を見つける', 'red_plaster'], ['castle', '天守閣', 'お城の宝をあける', 'kawara'], ['mine', '廃坑の闇', '廃坑を見つける', 'rail'], ['tomb', 'ねむる古墳', '古墳を見つける', 'haniwa_head'],
  ['ryugu', '竜宮の夢', '竜宮にたどり着く', 'ryugu_shard', true], ['urashima', 'カメの背に乗って', 'ウミガメに乗る', 'seagrass'], ['kappa', '川の友だち', 'カッパに好物をあげて、お礼をもらう', 'pickles'], ['kodama', '森の声', 'コダマと仲よくなる', 'oak_sapling'], ['channel', '天のいかずち', '雷呼びのモリで雷を落とす', 'mori'], ['hero', '村の英雄', '山賊の襲撃をしりぞける', 'crossbow', true], ['far', '遠くへ', 'はじまりの場所から2000ブロックはなれる', 'compass'], ['deep', '地の底', '岩盤のすぐ上まで掘り進む', 'deepstone'], ['peak', '頂上', '高さ160より上に立つ', 'snow_block'],
]);
G('別の世界', [
  ['ember', '灼熱の門', '灼熱界に入る', 'obsidian', true], ['fort', '焦土の砦', '灼熱界の砦を見つける', 'scorched_bricks'], ['barter', '金の取引', 'モグラ族と物々交換する', 'gold_ingot'], ['lava_ride', '溶岩の川下り', 'マグマガメに乗る', 'magma'], ['flame', '輪炎の棒', '輪炎の棒を手に入れる', 'ember_rod'], ['meteor', '星の鉄', '流星鉄の道具を手に入れる', 'meteor_ingot', true], ['star_gate', '門がひらく', '星の門をひらく', 'star_eye'], ['star', '星の世界', '星界に入る', 'star_stone', true], ['whale', '星喰いをしずめる', '星喰いクジラをたおす', 'whale_egg', true], ['wings', '天狗の翼', '天狗の翼を手に入れる', 'tengu_wings', true], ['yamata', '八つ首退治', 'ヤマタをたおす', 'kusanagi', true], ['all', 'ツミキアの達人', 'ほかの実績をすべて集める', 'star_crystal_item', true],
]);
/** 手に入れた物で取れる実績 */
export const GOT: Record<string, string> = { crafting_table: 'table', wooden_pickaxe: 'pick', cobble: 'stone', deep_cobble: 'stone', furnace: 'furnace', iron_ingot: 'iron', iron_pickaxe: 'ironpick', diamond: 'diamond', bread: 'bread', thunder_dust: 'circuit', ember_rod: 'flame', meteor_ingot: 'meteor', tengu_wings: 'wings' };
/** 見つけた場所で取れる実績 */
export const PLACE_AW: Record<string, string> = { village: 'village', shrine: 'shrine', mine: 'mine', tomb: 'tomb', ryugu: 'ryugu', ember_fort: 'fort' };
export const PLACE_JA: Record<string, string> = { village: 'ドングリ族の村', shrine: '神社', castle: 'お城', tomb: '古墳', jungle_ruin: '密林の遺跡', mine: '廃坑', ryugu: '竜宮', shipwreck: '沈没船', kamakura: 'かまくら', swamp_hut: '沼の庵', ruined_gate: 'くずれた門', crater: '隕石のあと', watchtower: '山賊の見張り台', star_temple: '星見の神殿', ember_fort: '焦土の砦', mogura_den: 'モグラ族のすみか', ember_ruin: '灼熱の遺跡', star_castle: '天狗の館' };
