// 정식 도트 에셋 변환 (MVP 6C, 6D Re:END 굵은 도트 v2): assets-raw/*.png → public/assets/ + manifest.json
// 사용법: 원본 PNG를 assets-raw/에 넣고 npm run assets:build. 여러 번 돌려도 결과가 같다.
// 일부 파일만 있으면 그것만 다시 만들고, 원본이 없는 항목은 이미 만들어 둔 결과를 그대로 둔다
import { mkdir, readFile, writeFile, access } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { HELD } from '../src/view/theme.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RAW = path.join(ROOT, 'assets-raw');
const OUT = path.join(ROOT, 'public/assets');

/** 배경·UI 그림. trim: 투명 여백 자르기 (로고) */
const UI = [
  { key: 'bg_title', width: 1280, quality: 82 },
  { key: 'bg_lobby', width: 1280, quality: 80 },
  { key: 'banner_expedition', width: 960, quality: 82 },
  { key: 'banner_abyss', width: 960, quality: 82 },
  { key: 'logo', width: 640, quality: 88, trim: true },
];

/**
 * 2프레임 시트. 행 = 개체, 왼쪽 칸 = 대기(0), 오른쪽 칸 = 행동(1)
 * rows: [출력 이름, 게임 id, 좌우 반전할 프레임, 역할(시트와 다르면), 몸이 여러 조각인지(떠 있는 수정과 받침)]. 게임은 오른쪽을 보는 그림이 기준이라 왼쪽을 보는 그림은 뒤집는다
 * pairs: 한 줄에 놓인 개체 수 (없으면 1). area: 시트에서 이 부분만 쓴다 [x0, x1, y0, y1] (비율)
 * dot: 원본에서 도트 한 칸의 크기(px). 있으면 한 칸을 픽셀 하나로 되돌려 원래 도트 그대로 담는다. 격자가 고르지 않은 시트는 뺀다
 */
const SHEETS = [
  { file: 'sheet_units_expedition', role: 'unit', size: 64, dot: 3.6, rows: [['unit_pickaxe', 'pickaxe'], ['unit_sword', 'sword'], ['unit_mage', 'mage'], ['unit_hammer', 'hammer']] },
  {
    file: 'sheet_abyss_classes', role: 'abyssClass', size: 64,
    rows: [['abyss_knight', 'knight'], ['abyss_archmage', 'archmage'], ['abyss_earthbreaker', 'earthshaker'], ['abyss_voidbreaker', 'voidbreaker'], ['abyss_apprentice', 'novice']],
  },
  { file: 'sheet_bosses_expedition', role: 'boss', size: 128, rows: [['boss_golem', 'golem'], ['boss_guardian', 'guardian']] },
  {
    file: 'sheet_bosses_abyss_act', role: 'abyssBoss', size: 128, dot: 4,
    rows: [['abyss_boss_caveLord', 'caveLord'], ['abyss_boss_crystalQueen', 'crystalQueen'], ['abyss_boss_abyssColossus', 'abyssColossus']],
  },
  {
    file: 'sheet_bosses_abyss_hidden', role: 'abyssBoss', size: 128, dot: 4,
    rows: [['abyss_boss_crystalMirror', 'crystalMirror'], ['abyss_boss_voidDevourer', 'voidDevourer'], ['abyss_boss_abyssalSmith', 'abyssalSmith']],
  },
  {
    file: 'sheet_monsters_abyss_1', role: 'abyssMonster', size: 64, dot: 8,
    rows: [['monster_oreSlime', 'oreSlime'], ['monster_sonicBat', 'sonicBat'], ['monster_caveMole', 'caveMole'], ['monster_crystalSpider', 'crystalSpider']],
  },
  {
    file: 'sheet_monsters_abyss_2', role: 'abyssMonster', size: 64, dot: 4,
    rows: [['monster_frostSpirit', 'frostSpirit'], ['monster_lavaImp', 'lavaImp'], ['monster_fossilGolem', 'fossilGolem'], ['monster_abyssWraith', 'abyssWraith']],
  },
  {
    // 상자는 [닫힘, 열림], 상인은 [대기, 손인사], 포탈은 [프레임1, 프레임2]
    file: 'sheet_objects_abyss', role: 'abyssObject', size: 64,
    rows: [['object_chest_normal', 'chest-normal'], ['object_chest_golden', 'chest-golden'], ['object_chest_abyss', 'chest-abyss'], ['object_merchant', 'merchant', [1]], ['object_portal', 'portal']],
  },
  {
    // 원정 잡몹·포탑·깃발. 반사 수정은 심연 히든 보스가 세우는 몬스터라 심연에서 읽는다
    file: 'sheet_expedition_mobs_towers', size: 64, dot: 3.25, hole: { area: 30, from: 0.82 }, // 깃대와 깃발 사이 좁은 틈 (깃발 줄만. 동력 수정의 흰 반짝임은 남긴다)
    rows: [
      ['mob_mite', 'mite', [], 'mob'], ['mob_beetle', 'beetle', [], 'mob'], ['tower_laser', 'turret', [], 'expObject'],
      ['obj_power_crystal', 'powerCrystal', [], 'expObject'], ['obj_mirror_crystal', 'mirrorCrystal', [], 'abyssMonster', true], ['obj_rally_flag', 'rallyFlag', [], 'expObject'],
    ],
  },
  // 6I 원정 전용 몬스터 8종. 새 몬스터는 시트 한 줄과 data/monsters.js·theme.js 한 줄씩만 더하면 된다
  {
    file: 'sheet_monsters_expedition_1', role: 'mob', size: 64, dot: 5.76,
    rows: [['mob_gravel_crab', 'gravelCrab'], ['mob_cave_shroom', 'caveShroom'], ['mob_icicle_hare', 'icicleHare'], ['mob_frost_crab', 'frostCrab']],
  },
  {
    file: 'sheet_monsters_expedition_2', role: 'mob', size: 64, dot: 5.76,
    rows: [['mob_gear_bug', 'gearBug'], ['mob_shield_drone', 'shieldDrone'], ['mob_ember_lizard', 'emberLizard'], ['mob_magma_snail', 'magmaSnail']],
  },
  // 7H 한 줄에 두 종씩 [대기, 행동, 대기, 행동]
  {
    file: 'sheet_monsters_7g_v2', role: 'mob', size: 64, pairs: 2, rimLight: 170,
    // 늑대의 흰 입김은 배경과 함께 지워져 테두리만 남으므로 빈 자리로 덮는다
    marks: [{ box: [272 / 1344, 358 / 756, 318 / 1344, 404 / 756], from: [272 / 1344, 244 / 756] }, { box: [612 / 1344, 375 / 756, 658 / 1344, 420 / 756], from: [612 / 1344, 244 / 756] }],
    rows: [['mob_mimic', 'mimic'], ['mob_glow_jelly', 'glowJelly'], ['mob_frost_wolf', 'frostWolf'], ['mob_ancient_eye', 'ancientEye'], ['mob_flame_scorpion', 'flameScorpion'], ['mob_void_moth', 'voidMoth']],
  },
  { file: 'sheet_hidden_village_7g', role: 'abyssObject', size: 64, rimLight: 150, area: [0, 0.5, 0.5, 1], rows: [['chest_secret', 'chest_secret']] }, // 아래 줄 왼쪽 두 칸 [닫힘, 열림]
  // 6L 방식 A: 빈손 몸통. 무기는 sheet_weapons_equip의 그림을 손 위치(theme.js HAND_ANCHORS)에 겹쳐 그린다
  {
    file: 'sheet_units_empty_hand', role: 'unitBase', size: 64, hole: { area: 20, from: 0.75 }, rimLight: 150,
    rows: [['unit_base_miner', 'pickaxe'], ['unit_base_knight', 'sword'], ['unit_base_wizard', 'mage'], ['unit_base_warrior', 'hammer']],
  },
  {
    file: 'sheet_abyss_classes_empty', role: 'abyssBase', size: 64, hole: { area: 20, from: 0.6 }, rimLight: 150,
    rows: [['abyss_base_novice', 'novice'], ['abyss_base_knight', 'knight'], ['abyss_base_mage', 'archmage'], ['abyss_base_breaker', 'earthshaker'], ['abyss_base_void', 'voidbreaker']],
  },
];

/** 6S 아이템 그림 한 변 (도트). 격자 칸에서 1배, 팝업에서 2배로 보여 도트 크기가 늘 고르다 */
export const ITEM_DOTS = 48;

const EXP_KINDS = ['outer', 'inner', 'relic', 'nest', 'core', 'floor'];
/**
 * 지형 타일 시트: 칸마다 정사각 64×64 그림 하나로 나눈다.
 * marks: 생성 도구의 별표를 덮는 자리 [x0, y0, x1, y1] (타일 크기에 대한 비율).
 *   mirror면 좌우 대칭 자리를, 아니면 from [x, y]에서 시작하는 같은 크기 조각을 베껴 온다
 */
const TILES = [
  {
    file: 'sheet_tiles_expedition', size: 64,
    rows: ['rock', 'ice', 'machine', 'volcano'].map((theme) => EXP_KINDS.map((kind) => `tile_exp_${theme}_${kind}`)),
    inset: { tile_exp_ice_floor: 0.17 }, // 모서리 서리를 잘라 낸다. 이어 깔면 별무늬가 줄지어 보인다
    marks: { tile_exp_volcano_floor: { box: [0.6, 0.44, 1, 0.92], from: [0.02, 0.02] } },
  },
  {
    file: 'sheet_tiles_abyss', size: 64,
    rows: [
      ['tile_abyss_floor_act1', 'tile_abyss_floor_act2', 'tile_abyss_floor_act3', 'tile_abyss_floor_arena'],
      ['tile_abyss_rock', 'tile_abyss_hard_rock', 'tile_abyss_gold', 'tile_abyss_crystal'],
      ['tile_abyss_boss_wall', 'tile_abyss_gate_closed', 'tile_abyss_gate_open', 'tile_abyss_arena_wall'],
    ],
    marks: { tile_abyss_arena_wall: { box: [0.68, 0.66, 0.99, 0.99], mirror: true } },
  },
];

/**
 * 아이콘 시트: 칸마다 따로 48×48·64×64 그림으로 나눈다. 이름이 null인 칸은 게임에서 쓰지 않아 건너뛴다
 * fill: 그림의 긴 변을 이 도트 수로 맞춘다 (없으면 칸보다 클 때만 줄인다). solid: 그림 안쪽 흰빛을 구멍으로 보지 않는다. glow: 흰 배경과 섞인 색 있는 빛무리도 가장자리에서 지울 그림, colors: 색 수를 이만큼으로 모은다(6S). tiny: 톱니 사이처럼 작은 구멍까지 지울 그림 이름
 * cuts: 칸이 고르지 않은 시트는 빈 줄을 찾아 자르고, 경계에 걸친 옆 칸 조각을 버린다. corner: 왼쪽 아래에 붙인다 (손잡이 위치가 모두 같아진다)
 */
export const ICONS = [
  {
    file: 'sheet_ui_icons', group: 'icons', size: 48, dot: 5.25,
    rows: [
      ['icon_nav_expedition', 'icon_nav_forge', 'icon_nav_gear', 'icon_nav_codex', 'icon_nav_abyss'],
      ['icon_elem_physical', 'icon_elem_fire', 'icon_elem_ice', 'icon_elem_lightning', 'icon_elem_abyss'],
    ],
  },
  // 6K: HUD 버튼 12종 · 심연 스킬 10종과 소환권·출구 · 드롭 아이템 16종
  {
    file: 'sheet_hud_actions', group: 'icons', size: 64, keepCorner: true, rim: 1,
    rows: [
      ['hud_shard', 'hud_summon', 'hud_relic', 'hud_merge'],
      ['hud_rally', 'hud_dash', 'hud_attack', 'hud_map'],
      ['hud_bag', 'hud_portal', 'hud_speed', 'hud_settings'],
    ],
  },
  {
    file: 'sheet_abyss_skills', group: 'icons', size: 64, keepCorner: true,
    rows: [
      ['skill_heavy_mine', 'skill_fireball', 'skill_earth_slam', 'skill_whirlwind'],
      ['skill_weapon_clone', 'skill_blink_strike', 'skill_weapon_throw', 'skill_sawblade'],
      ['skill_chain_lightning', 'skill_meteor', 'hud_hero_summon', 'hud_exit'],
    ],
    // 문짝에 겹친 생성 도구 별표: 바로 위 나뭇결 6줄을 아래로 이어 덮는다
    marks: [{ box: [1012 / 1152, 719 / 864, 1058 / 1152, 762 / 864], from: [1012 / 1152, 712 / 864], repeat: 6 / 864 }],
  },
  {
    file: 'sheet_drop_items', group: 'drops', size: ITEM_DOTS, dot: 4, keepCorner: true, rim: 1, colors: 24,
    rows: [
      ['drop_rock_ore', 'drop_iron_ingot', 'drop_ice_crystal', 'drop_gear_part'],
      ['drop_lava_core', 'drop_abyss_crystal', 'drop_gold_coin', 'drop_boss_trophy'],
      ['drop_weapon_pickaxe', 'drop_weapon_hammer', 'drop_weapon_sword', 'drop_weapon_staff'],
      ['drop_charm', 'drop_rune_stone', 'drop_skill_gem', 'drop_summon_ticket'],
    ],
  },
  // 6L: 손에 드는 무기 20종 (손잡이가 왼쪽 아래) · 방어구 8종
  {
    file: 'sheet_weapons_equip', group: 'weapons', size: ITEM_DOTS, dot: 3.5, keepCorner: true, rim: 2, cuts: true, corner: true, colors: 24, tiny: ['eq_hammer_volt', 'eq_staff_phys'], glow: ['eq_pickaxe_abyss', 'eq_sword_abyss', 'eq_hammer_abyss', 'eq_staff_abyss', 'eq_staff_fire'],
    rows: ['pickaxe', 'sword', 'staff', 'hammer'].map((kind) => ['phys', 'fire', 'ice', 'volt', 'abyss'].map((el) => `eq_${kind}_${el}`)),
  },
  {
    file: 'sheet_armors_basic', group: 'armors', size: ITEM_DOTS, dot: 2.65, keepCorner: true, rim: 2, cuts: true, colors: 24, tiny: ['armor_abyss_robe', 'armor_guardian_plate'],
    rows: [
      ['armor_leather_vest', 'armor_quarry_plate', 'armor_frost_cloak', 'armor_clockwork_mail'],
      ['armor_obsidian_plate', 'armor_abyss_robe', 'armor_golem_fortress', 'armor_guardian_plate'],
    ],
  },
  // 6M: 숨겨진 마을 오브젝트 5종과 마을 사람 3종
  {
    file: 'sheet_abyss_village', group: 'village', size: 64, keepCorner: true, rim: 1,
    rows: [
      ['obj_village_campfire', 'obj_village_tent', 'obj_lore_tablet', null],
      [null, null, null, null], // 마을 사람·이정표·샘은 7H 시트로 바뀌었다
    ],
  },
  // 6N: 원정 룬 12 · 심연 보조 룬 16 · 액티브 젬 10(+룬워드 코어, 예비) · 부적과 인챈트 16. 긴 변을 모두 54도트로 맞춘다
  {
    file: 'sheet_runes_expedition', group: 'runes', size: ITEM_DOTS, dot: 4.5, keepCorner: true, solid: true, rim: 2, cuts: true, colors: 24,
    rows: [
      ['rune_stone', 'rune_iron', 'rune_wind', 'rune_flame'],
      ['rune_fang', 'rune_abyss', 'rune_ember', 'rune_frost'],
      ['rune_bolt', 'rune_leech', 'rune_pierce', 'rune_luck'],
    ],
    marks: [{ box: [1009 / 1152, 715 / 864, 1064 / 1152, 775 / 864], about: 1008 / 1152 }],
  },
  {
    file: 'sheet_runes_abyss_support', group: 'runes', size: ITEM_DOTS, fill: 46, keepCorner: true, solid: true, rim: 2, cuts: true, colors: 24,
    rows: [
      ['sup_mine', 'sup_area', 'sup_haste', 'sup_power'],
      ['sup_nova', 'sup_vortex', 'sup_multishot', 'sup_blast'],
      ['sup_chain', 'sup_echo', 'sup_fork', 'sup_return'],
      ['sup_summon', 'sup_blink_leap', 'sup_auto_cast', 'sup_shatter'],
    ],
  },
  {
    file: 'sheet_runes_abyss_active', group: 'runes', size: ITEM_DOTS, fill: 46, keepCorner: true, solid: true, rim: 2, cuts: true, colors: 24,
    rows: [
      ['gem_heavy_mine', 'gem_fireball', 'gem_earth_slam', 'gem_whirlwind'],
      ['gem_weapon_clone', 'gem_blink_strike', 'gem_weapon_throw', 'gem_sawblade'],
      ['gem_chain_lightning', 'gem_meteor', 'gem_active_core', 'gem_runeword_core'],
    ],
    marks: [{ box: [1009 / 1152, 715 / 864, 1064 / 1152, 775 / 864], about: 1008 / 1152 }],
  },
  {
    file: 'sheet_abyss_gear_trinkets', group: 'trinkets', size: ITEM_DOTS, fill: 46, keepCorner: true, tiny: ['charm_clockwork_spark'], rim: 2, cuts: true, colors: 24,
    rows: [
      ['charm_miner_stone', 'charm_iron_shield', 'charm_ice_drop', 'charm_magma_heart'],
      ['charm_clockwork_spark', 'charm_abyss_eye', 'charm_lucky_clover', 'charm_ancient_rune'],
      ['ench_iron_ring', 'ench_flame_seal', 'ench_frost_seal', 'ench_volt_seal'],
      ['ench_wind_compass', 'ench_void_crystal', 'ench_berserk_fang', 'ench_guardian_crown'],
    ],
    marks: [{ box: [897 / 1024, 865 / 1024, 940 / 1024, 940 / 1024], about: 896 / 1024 }],
  },
  // 7H: 숨겨진 마을 사람 셋·이정표·샘 (비밀 상자 두 칸은 SHEETS, 깨진 틈은 일부러 희미하게 그리므로 쓰지 않는다)
  {
    file: 'sheet_hidden_village_7g', group: 'village', size: 64, keepCorner: true, cuts: true, rim: 2, rimLight: 130,
    rows: [['npc_village_elder', 'npc_lore_scholar', 'npc_camp_keeper', 'obj_village_signpost'], [null, null, 'obj_healing_spring', null]],
  },
  // 8A: 320m 이후 안식처의 물건 여덟. 석문에 겹친 별표는 왼쪽 문짝을 거울처럼 옮겨 덮는다
  {
    file: 'sheet_village_props_extra', group: 'village', size: 64, keepCorner: true, cuts: true, rim: 2, rimLight: 170, glow: ['obj_refuge_compass'],
    rows: [['obj_refuge_anvil', 'obj_refuge_compass', 'obj_refuge_furnace', 'obj_refuge_obelisk'], ['npc_refuge_smith', 'obj_refuge_supply', 'obj_refuge_campfire', 'obj_refuge_gate']],
    marks: [{ box: [1186 / 1344, 600 / 756, 1254 / 1344, 668 / 756], about: 1176 / 1344 }],
  },
  // 부산물 시트의 나머지는 8B에서 쓴다. 지금은 열쇠만
  {
    file: 'sheet_items_7g_secret', group: 'icons', size: ITEM_DOTS, fill: 46, keepCorner: true, rim: 2, cuts: true, colors: 24,
    rows: [[null, null, null, null], [null, null, 'item_gate_key', null], [null, null, null, null], [null, null, null, null]],
  },
  {
    file: 'sheet_status_effects_7g', group: 'icons', size: ITEM_DOTS, fill: 46, dot: 5.25, keepCorner: true, solid: true, rim: 1, cuts: true, colors: 24,
    rows: [['status_burn', 'status_ice', 'status_shock', 'status_void'], ['status_poison', 'status_shield', 'status_stagger', 'status_heal']],
  },
  // 거미줄 사이의 흰 배경은 지우고(동굴 군주), 나머지는 흰 눈동자·광택이 뚫리지 않게 solid
  ...[true, false].map((solid) => ({
    file: 'sheet_boss_pet_icons_7f', group: 'icons', size: ITEM_DOTS, fill: 46, keepCorner: true, solid, rim: 2, cuts: true, colors: 24,
    rows: ['pet', 'seal'].map((kind) => ['golem', 'guardian', 'caveLord', 'crystalQueen', 'abyssColossus', 'voidDevourer', 'crystalMirror', 'abyssalSmith']
      .map((id) => ((id === 'caveLord') === solid ? null : `${kind}_${id}`))),
  })),
  {
    file: 'sheet_mythic_weapons_6z1', group: 'weapons', size: ITEM_DOTS, fill: 47, keepCorner: true, rim: 2, cuts: true, corner: true, colors: 24,
    rows: [['myth_pickaxe', 'myth_sword', 'myth_staff'], ['myth_hammer', 'myth_moonstaff', null]],
  },
  {
    file: 'sheet_mythic_weapons_6z1', group: 'trinkets', size: ITEM_DOTS, fill: 46, keepCorner: true, rim: 2, cuts: true, colors: 24,
    rows: [[null, null, null], [null, null, 'myth_titan_heart']],
  },
  {
    file: 'sheet_trial_shop_6z2', group: 'drops', size: ITEM_DOTS, fill: 46, keepCorner: true, rim: 2, cuts: true, colors: 24, glow: ['trial_box_mythic'],
    rows: [['mat_trial_shard', 'mat_mythic_core', 'trial_box_rune', 'trial_box_gem'], ['trial_catalyst', 'trial_box_mythic', 'title_boulder_crusher', 'title_abyss_overlord']],
  },
  {
    file: 'sheet_expedition_relics_7d', group: 'icons', size: ITEM_DOTS, fill: 46, keepCorner: true, rim: 2, cuts: true, colors: 24,
    rows: [['relic_pickaxe_muster', 'relic_shield_muster', 'relic_tower_call', 'relic_hammer_rally'], ['relic_core_drill', 'relic_golden_blood', 'relic_wind_boots', 'relic_giant_slayer']],
  },
];

const GRIP_KIND = { pickaxe: 'pickaxe', sword: 'sword', staff: 'mage', hammer: 'hammer', moonstaff: 'mage' }; // eq_·myth_ 이름 → 무기 종류(theme.js HELD)
const SEE = 24; // 이보다 옅은 픽셀은 빈 칸으로 본다 (알파)
const SOLID = 128; // 몸통 판정 (글로우·연기 제외)
const WHITE = 236; // 불투명 흰 배경 판정
const HOLE_AREA = 90; // 이보다 작은 흰 덩어리는 눈·반짝임으로 본다 (px)
const PURE = 249; // 그림 안쪽에 갇힌 흰 배경 판정 (흰 수염보다 밝다)

// ── 순수 픽셀 처리 (tests/core/stage6c.test.js) ─────────────────────
// 이미지 = { data: Uint8 RGBA, w, h }

/** 테두리가 거의 다 불투명한 흰색이면 바깥에서 이어진 흰색만 지운다. 외곽선 안쪽의 흰 눈·수염은 남는다 */
export function clearWhiteBackground({ data, w, h }) {
  const white = (i) => data[i * 4 + 3] > 250 && Math.min(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]) >= WHITE;
  const edge = [];
  for (let x = 0; x < w; x++) edge.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) edge.push(y * w, y * w + w - 1);
  if (edge.filter(white).length < edge.length * 0.9) return false;
  const stack = edge.filter(white);
  while (stack.length) {
    const i = stack.pop();
    if (!white(i)) continue;
    data[i * 4 + 3] = 0;
    const x = i % w;
    if (x > 0) stack.push(i - 1);
    if (x < w - 1) stack.push(i + 1);
    if (i >= w) stack.push(i - w);
    if (i < w * (h - 1)) stack.push(i + w);
  }
  return true;
}

/** 팔과 몸, 낫 궤적처럼 그림에 둘러싸여 바깥과 이어지지 않은 흰 배경을 지운다. 거의 순백이고 minArea보다 넓은 덩어리만 (수염·눈은 남는다). fromY 아래에서만 찾는다 */
export function clearEnclosedWhite({ data, w, h }, minArea, fromY = 0) {
  const n = w * h;
  const seen = new Uint8Array(n);
  const white = (i) => data[i * 4 + 3] > 250 && Math.min(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]) >= PURE;
  for (let s = fromY * w; s < n; s++) {
    if (seen[s] || !white(s)) continue;
    const list = [s];
    seen[s] = 1;
    for (let k = 0; k < list.length; k++) {
      const i = list[k];
      const x = i % w;
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
        if (j < 0 || j >= n || seen[j] || !white(j)) continue;
        seen[j] = 1;
        list.push(j);
      }
    }
    if (list.length >= minArea) for (const i of list) data[i * 4 + 3] = 0;
  }
}

/** 배경과 외곽선이 섞여 생긴 옅은 테두리 도트를 지운다: 빈 칸에 닿은, 색이 거의 없는 밝은 도트 */
export function clearPaleRim({ data, w, h }, passes = 2, light = 190, hue = 22) {
  for (let p = 0; p < passes; p++) {
    const drop = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const hi = Math.max(data[i], data[i + 1], data[i + 2]);
      const lo = Math.min(data[i], data[i + 1], data[i + 2]);
      if (!data[i + 3] || lo < light || hi - lo > hue) continue;
      const open = (dx, dy) => x + dx < 0 || y + dy < 0 || x + dx >= w || y + dy >= h || !data[i + (dy * w + dx) * 4 + 3];
      if (open(-1, 0) || open(1, 0) || open(0, -1) || open(0, 1)) drop.push(i);
    }
    for (const i of drop) data[i + 3] = 0;
  }
}

/** 시트 오른쪽 아래(가장자리에서 96px)의 48px 생성 도구 표시는 캐릭터가 아니므로 프레임 상자 계산에서 뺀다. 무채색 밝은 픽셀만 지운다 */
export function clearCornerMark({ data, w, h }) {
  for (let y = Math.max(0, h - 146); y < h - 94; y++) {
    for (let x = Math.max(0, w - 146); x < w - 94; x++) {
      const i = (y * w + x) * 4;
      const hi = Math.max(data[i], data[i + 1], data[i + 2]);
      const lo = Math.min(data[i], data[i + 1], data[i + 2]);
      if (lo > 170 && hi - lo < 30) data[i + 3] = 0;
    }
  }
}

/**
 * w×h 도트로 줄인다. 한 칸 안의 픽셀 중 절반 넘게 비면 빈 칸, 아니면 채널별 가운데 값을 쓴다.
 * 평균을 내지 않아 외곽선·색 경계가 번지지 않고, 원본 격자와 맞으면 원래 도트가 그대로 나온다
 */
export function shrinkDots(img, w, h) {
  const data = Buffer.alloc(w * h * 4);
  const mid = (list) => list.sort((a, b) => a - b)[list.length >> 1];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const x0 = Math.floor((x * img.w) / w);
    const x1 = Math.max(x0 + 1, Math.floor(((x + 1) * img.w) / w));
    const y0 = Math.floor((y * img.h) / h);
    const y1 = Math.max(y0 + 1, Math.floor(((y + 1) * img.h) / h));
    const rgb = [[], [], []];
    for (let sy = y0; sy < y1; sy++) for (let sx = x0; sx < x1; sx++) {
      const i = (sy * img.w + sx) * 4;
      if (img.data[i + 3] >= SOLID) for (let c = 0; c < 3; c++) rgb[c].push(img.data[i + c]);
    }
    if (rgb[0].length * 2 < (x1 - x0) * (y1 - y0)) continue;
    const o = (y * w + x) * 4;
    for (let c = 0; c < 3; c++) data[o + c] = mid(rgb[c]);
    data[o + 3] = 255;
  }
  return { data, w, h };
}

/** 블록 타일 테두리: 흰 배경과 섞여 안쪽보다 유난히 밝은 회색 도트를 지운다. 이어 붙이면 이음새에 흰 점으로 보인다 */
export function clearBrightRim({ data, w, h }, passes = 2) {
  const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h || !data[(y * w + x) * 4 + 3] ? -1 : (y * w + x) * 4);
  const lum = (i) => (data[i] + data[i + 1] + data[i + 2]) / 3;
  for (let p = 0; p < passes; p++) {
    const drop = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = at(x, y);
      if (i < 0 || (at(x - 1, y) >= 0 && at(x + 1, y) >= 0 && at(x, y - 1) >= 0 && at(x, y + 1) >= 0)) continue;
      const spread = Math.max(data[i], data[i + 1], data[i + 2]) - Math.min(data[i], data[i + 1], data[i + 2]);
      // 타일 가운데 쪽으로 2~3도트 들어간 자리와 비교한다
      const dx = Math.sign(Math.round((w / 2 - x) / (w / 3)));
      const dy = Math.sign(Math.round((h / 2 - y) / (h / 3)));
      const inner = [2, 3].map((d) => at(x + dx * d, y + dy * d)).filter((j) => j >= 0);
      if (!inner.length || spread > 45) continue;
      if (lum(i) > 100 && lum(i) > 1.35 * (inner.reduce((sum, j) => sum + lum(j), 0) / inner.length)) drop.push(i);
    }
    for (const i of drop) data[i + 3] = 0;
  }
}

/** 타일의 box 자리를 같은 타일의 다른 자리로 덮는다 (별표 지우기). about: 이 세로줄을 축으로 왼쪽을 뒤집어 덮는다. repeat이 있으면 그 높이만큼을 세로로 되풀이한다 */
export function coverMark({ data, w, h }, { box, from, mirror, about, repeat }) {
  const [x0, y0, x1, y1] = [box[0] * w, box[1] * h, box[2] * w, box[3] * h].map(Math.round);
  const src = Buffer.from(data);
  const lines = repeat ? Math.max(1, Math.round(repeat * h)) : Infinity;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const sx = about ? Math.round(2 * about * w) - x : mirror ? w - 1 - x : x - x0 + Math.round(from[0] * w);
    const sy = mirror || about ? y : ((y - y0) % lines) + Math.round(from[1] * h);
    src.copy(data, (y * w + x) * 4, (sy * w + sx) * 4, (sy * w + sx) * 4 + 4);
  }
}

/**
 * 6S 색을 n개로 모은다 (k-평균). 처음 색은 서로 가장 먼 것부터 골라 작은 보석·눈 색도 살아남고, 난수가 없어 늘 같은 결과가 나온다.
 * 반투명 도트는 남기지 않는다
 */
export function limitColors({ data, w, h }, n) {
  const px = [];
  for (let i = 0; i < w * h * 4; i += 4) {
    data[i + 3] = data[i + 3] >= SOLID ? 255 : 0;
    if (data[i + 3]) px.push(i);
  }
  if (!px.length) return;
  const far = (i, c) => 2 * (data[i] - c[0]) ** 2 + 4 * (data[i + 1] - c[1]) ** 2 + 3 * (data[i + 2] - c[2]) ** 2;
  const at = (i) => [data[i], data[i + 1], data[i + 2]];
  let pal = [at(px.reduce((a, b) => (at(b)[1] < at(a)[1] ? b : a)))];
  const gap = px.map((i) => far(i, pal[0]));
  while (pal.length < n) {
    const k = gap.indexOf(Math.max(...gap));
    if (gap[k] === 0) break;
    pal.push(at(px[k]));
    px.forEach((i, j) => { gap[j] = Math.min(gap[j], far(i, pal[pal.length - 1])); });
  }
  const nearest = (i) => pal.reduce((b, c, k) => { const d = far(i, c); return d < b[0] ? [d, k] : b; }, [Infinity, 0])[1];
  for (let round = 0; round < 12; round++) {
    const sum = pal.map(() => [0, 0, 0, 0]);
    for (const i of px) { const s = sum[nearest(i)]; for (let c = 0; c < 3; c++) s[c] += data[i + c]; s[3]++; }
    pal = pal.map((c, k) => (sum[k][3] ? sum[k].slice(0, 3).map((v) => v / sum[k][3]) : c));
  }
  const pick = px.map(nearest);
  px.forEach((i, j) => { for (let c = 0; c < 3; c++) data[i + c] = Math.round(pal[pick[j]][c]); });
}

/** 6S 아이템 외곽선: 가장자리 도트가 밝으면 같은 색조로 어둡게 눌러 테두리를 잇는다. 이미 어두운 외곽선은 그대로 둔다 */
export function outlineItem({ data, w, h }, max = 74) {
  const edge = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    if (!data[i + 3]) continue;
    const open = (dx, dy) => x + dx < 0 || y + dy < 0 || x + dx >= w || y + dy >= h || !data[i + (dy * w + dx) * 4 + 3];
    if (open(-1, 0) || open(1, 0) || open(0, -1) || open(0, 1)) edge.push(i);
  }
  for (const i of edge) {
    const lum = data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11;
    if (lum > max) for (let c = 0; c < 3; c++) data[i + c] = Math.round((data[i + c] * max) / lum);
  }
}

/** 0~length를 parts로 나누는 경계. 고른 간격 근처에서 그림이 가장 적은 줄(이어진 빈 줄이면 그 가운데)을 고른다 */
export function findCuts(weights, parts) {
  const n = weights.length;
  const cuts = [0];
  for (let p = 1; p < parts; p++) {
    const mid = (n * p) / parts;
    const from = Math.max(1, Math.round(mid - (n / parts) * 0.25));
    const to = Math.min(n - 1, Math.round(mid + (n / parts) * 0.25));
    const low = Math.min(...weights.slice(from, to + 1));
    let best = { len: 0, at: from };
    for (let i = from; i <= to; i++) {
      let j = i;
      while (j <= to && weights[j] <= low) j++;
      if (j - i > best.len) best = { len: j - i, at: Math.floor((i + j) / 2) };
      if (j > i) i = j;
    }
    cuts.push(best.at);
  }
  return [...cuts, n];
}

function weightsOf(img, axis, [x0, x1, y0, y1]) {
  const out = new Array(axis === 'x' ? x1 - x0 : y1 - y0).fill(0);
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const a = img.data[(y * img.w + x) * 4 + 3];
    if (a > SEE) out[axis === 'x' ? x - x0 : y - y0] += a;
  }
  return out;
}

export function crop(img, [x0, x1, y0, y1], flip = false) {
  const w = x1 - x0;
  const h = y1 - y0;
  const data = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const from = ((y + y0) * img.w + x + x0) * 4;
    img.data.copy(data, (y * w + (flip ? w - 1 - x : x)) * 4, from, from + 4);
  }
  return { data, w, h };
}

function boxOf(img, test) {
  const b = [Infinity, -Infinity, Infinity, -Infinity];
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) {
    if (!test(y * img.w + x)) continue;
    b[0] = Math.min(b[0], x); b[1] = Math.max(b[1], x + 1);
    b[2] = Math.min(b[2], y); b[3] = Math.max(b[3], y + 1);
  }
  return b;
}

/** 가장 큰 덩어리(몸통)의 마스크. 튀는 파편·떠 있는 수정·연기는 빠진다 */
function bodyMask(img) {
  const n = img.w * img.h;
  const label = new Int32Array(n);
  let best = { id: 0, size: 0 };
  let id = 0;
  for (let s = 0; s < n; s++) {
    if (label[s] || img.data[s * 4 + 3] < SOLID) continue;
    label[s] = ++id;
    const stack = [s];
    let size = 0;
    while (stack.length) {
      const i = stack.pop();
      size++;
      const x = i % img.w;
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        const j = i + dx + dy * img.w;
        if (x + dx < 0 || x + dx >= img.w || j < 0 || j >= n || label[j] || img.data[j * 4 + 3] < SOLID) continue;
        label[j] = id;
        stack.push(j);
      }
    }
    if (size > best.size) best = { id, size };
  }
  return (i) => label[i] === best.id;
}

/** 칸 가장자리에 닿은 작은 조각(옆 칸 그림의 끝)을 지운다. 가장 큰 덩어리는 남긴다 */
export function clearEdgeScraps(img) {
  const { data, w, h } = img;
  const isBody = bodyMask(img);
  const drop = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (x === 0 || y === 0 || x === w - 1 || y === h - 1) drop.push(y * w + x);
  while (drop.length) {
    const i = drop.pop();
    if (data[i * 4 + 3] <= SEE || isBody(i)) continue;
    data[i * 4 + 3] = 0;
    const x = i % w;
    if (x > 0) drop.push(i - 1);
    if (x < w - 1) drop.push(i + 1);
    if (i >= w) drop.push(i - w);
    if (i < w * (h - 1)) drop.push(i + w);
  }
}

/** 프레임 하나의 그림 상자, 몸통 상자, 발 위치(몸통 맨 아래 12% 띠의 가로 가운데) */
export function measureFrame(img, whole = false) {
  const isBody = whole ? (i) => img.data[i * 4 + 3] >= SOLID : bodyMask(img);
  const body = boxOf(img, isBody);
  const band = body[3] - (body[3] - body[2]) * 0.12;
  const feet = boxOf(img, (i) => isBody(i) && Math.floor(i / img.w) >= band);
  return { isBody, body, box: boxOf(img, (i) => img.data[i * 4 + 3] > SEE), footX: (feet[0] + feet[1]) / 2, footY: body[3] };
}

/** 두 번째 프레임을 가로로 얼마나 옮겨야 몸이 첫 프레임과 가장 많이 겹치는지 → 두 번째 프레임의 발 기준점 */
function alignFootX(a, ma, b, mb) {
  const reach = Math.round((ma.body[1] - ma.body[0]) * 0.3);
  let best = { score: -1, x: mb.footX };
  for (let d = -reach; d <= reach; d += 2) {
    const footX = Math.round(mb.footX) + d;
    let score = 0;
    for (let y = ma.body[2]; y < ma.body[3]; y += 3) {
      const by = y - ma.footY + mb.footY;
      if (by < 0 || by >= b.h) continue;
      for (let x = ma.body[0]; x < ma.body[1]; x += 3) {
        const bx = x - Math.round(ma.footX) + footX;
        if (bx >= 0 && bx < b.w && ma.isBody(y * a.w + x) && mb.isBody(by * b.w + bx)) score++;
      }
    }
    if (score > best.score) best = { score, x: footX };
  }
  return best.x;
}

/** 두 프레임을 발 기준점에 맞춰 같은 크기 정사각 칸에 놓는다 (배율은 아직 원본). minSide: 칸이 이보다 작으면 이 크기로 넓힌다 */
export function alignFrames([a, b], minSide = 0, whole = false) {
  const ma = measureFrame(a, whole);
  const mb = measureFrame(b, whole);
  const foot = [[Math.round(ma.footX), ma.footY], [alignFootX(a, ma, b, mb), mb.footY]];
  const rel = [ma.box, mb.box].map((bx, i) => [bx[0] - foot[i][0], bx[1] - foot[i][0], bx[2] - foot[i][1], bx[3] - foot[i][1]]);
  const u = [Math.min(rel[0][0], rel[1][0]), Math.max(rel[0][1], rel[1][1]), Math.min(rel[0][2], rel[1][2]), Math.max(rel[0][3], rel[1][3])];
  const long = Math.max(u[1] - u[0], u[3] - u[2]);
  const side = long + 2 <= minSide ? minSide : Math.ceil(long * 1.03) + 2;
  // 발 기준점의 칸 안 위치. 두 프레임이 똑같다
  const ox = Math.round(-u[0] + (side - (u[1] - u[0])) / 2);
  const oy = Math.round(side - 1 - u[3]);
  const cells = [a, b].map((img, i) => {
    const data = Buffer.alloc(side * side * 4);
    for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
      const sx = x - ox + foot[i][0];
      const sy = y - oy + foot[i][1];
      if (sx < 0 || sy < 0 || sx >= img.w || sy >= img.h) continue;
      img.data.copy(data, (y * side + x) * 4, (sy * img.w + sx) * 4, (sy * img.w + sx) * 4 + 4);
    }
    return { data, w: side, h: side };
  });
  return { cells, side, anchor: [ox / side, oy / side], bodyRatio: (ma.body[3] - ma.body[2]) / side };
}

/**
 * 무기 그림에서 손이 쥘 자리 (6N). 손잡이가 왼쪽 아래에서 오른쪽 위로 누워 있으므로, 어림잡은 자리 near를 지나는 수직 방향(↘) 줄에서
 * 가장 가까운 불투명 구간의 한가운데를 고른다. 결과는 비율 [x, y]
 */
export function findGrip({ data, w, h }, near) {
  const [cx, cy] = [near[0] * w, near[1] * h];
  const solid = (d) => {
    const x = Math.floor(cx + d);
    const y = Math.floor(cy + d);
    return x >= 0 && y >= 0 && x < w && y < h && data[(y * w + x) * 4 + 3] >= SOLID;
  };
  const reach = Math.round(w / 8);
  let best = null;
  for (let d = -reach; d <= reach; d++) {
    if (!solid(d)) continue;
    const from = d;
    while (d < reach && solid(d + 1)) d++;
    const mid = (from + d) / 2;
    if (!best || Math.abs(mid) < Math.abs(best)) best = mid;
  }
  return best === null ? near : [(cx + best) / w, (cy + best) / h];
}

// ── 파일 처리 ────────────────────────────────────────────────

const exists = (file) => access(file).then(() => true, () => false);
const round = (v) => +v.toFixed(4);

async function main() {
  const { default: sharp } = await import('sharp');
  const old = await readFile(path.join(OUT, 'manifest.json'), 'utf8').then(JSON.parse, () => ({}));
  const manifest = { version: 1, ui: { ...old.ui }, icons: { ...old.icons }, sprites: { ...old.sprites }, tiles: { ...old.tiles }, drops: { ...old.drops }, weapons: { ...old.weapons }, armors: { ...old.armors }, village: { ...old.village }, runes: { ...old.runes }, trinkets: { ...old.trinkets } };
  for (const dir of ['ui', 'sprites', 'icons', 'tiles', 'drops', 'weapons', 'armors', 'village', 'runes', 'trinkets']) await mkdir(path.join(OUT, dir), { recursive: true });
  const missing = [];
  let total = 0;
  const save = async (rel, buf) => {
    await writeFile(path.join(OUT, rel), buf);
    total += buf.length;
    console.log(`  ${rel.padEnd(42)} ${(buf.length / 1024).toFixed(1).padStart(7)} KB`);
    // 내용이 바뀌면 주소도 바뀌어 브라우저가 예전 그림을 쓰지 않는다
    return `${rel}?v=${createHash('sha256').update(buf).digest('hex').slice(0, 8)}`;
  };
  const readRaw = async (file) => {
    const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    return { data, w: info.width, h: info.height };
  };
  /** 배경을 지우고, 도트 크기를 알면 도트 한 칸 = 픽셀 하나로 되돌린다 */
  const readSheet = async (file, dot, hole, { marks = [], keepCorner = false, solid = false } = {}) => {
    const img = await readRaw(file);
    for (const m of marks) coverMark(img, m);
    clearWhiteBackground(img);
    if (!keepCorner) clearCornerMark(img);
    if (!solid) clearEnclosedWhite(img, HOLE_AREA);
    if (hole) clearEnclosedWhite(img, hole.area, Math.round(img.h * hole.from));
    if (!dot) return img;
    const dots = shrinkDots(img, Math.round(img.w / dot), Math.round(img.h / dot));
    clearPaleRim(dots);
    return dots;
  };
  const toSharp = (img) => sharp(img.data, { raw: { width: img.w, height: img.h, channels: 4 } });

  for (const u of UI) {
    const file = path.join(RAW, `${u.key}.png`);
    if (!(await exists(file))) { missing.push(`${u.key}.png`); continue; }
    let src = sharp(file);
    if (u.trim) {
      const img = await readRaw(file);
      clearWhiteBackground(img);
      clearCornerMark(img);
      src = toSharp(crop(img, boxOf(img, (i) => img.data[i * 4 + 3] > SEE)));
    }
    const { data, info } = await src.resize({ width: u.width, withoutEnlargement: true }).webp({ quality: u.quality, effort: 6 }).toBuffer({ resolveWithObject: true });
    manifest.ui[u.key] = { url: await save(`ui/${u.key}.webp`, data), width: info.width, height: info.height };
  }

  for (const s of SHEETS) {
    const file = path.join(RAW, `${s.file}.png`);
    if (!(await exists(file))) { missing.push(`${s.file}.png`); continue; }
    const sheet = await readSheet(file, s.dot, s.hole, { marks: s.marks });
    const img = s.area ? crop(sheet, s.area.map((v, i) => Math.round(v * (i < 2 ? sheet.w : sheet.h)))) : sheet;
    const { pairs = 1 } = s;
    const xs = findCuts(weightsOf(img, 'x', [0, img.w, 0, img.h]), pairs * 2);
    // 행 경계는 칸마다 따로 찾는다 (두 프레임의 높이가 다르다)
    const ys = xs.slice(1).map((x1, c) => findCuts(weightsOf(img, 'y', [xs[c], x1, 0, img.h]), s.rows.length / pairs));
    for (const [n, [name, id, flips = [], role = s.role, whole = false]] of s.rows.entries()) {
      const r = Math.floor(n / pairs);
      const left = (n % pairs) * 2;
      const frames = [0, 1].map((f) => crop(img, [xs[left + f], xs[left + f + 1], ys[left + f][r], ys[left + f][r + 1]], flips.includes(f)));
      const { cells, anchor, bodyRatio } = alignFrames(frames, s.dot ? s.size : 0, whole);
      const dots = cells.map((c) => (c.w === s.size ? c : shrinkDots(c, s.size, s.size)));
      if (!s.dot) dots.forEach((d) => clearPaleRim(d, 2, s.rimLight));
      const small = await Promise.all(dots.map((d) => toSharp(d).png().toBuffer()));
      const strip = await sharp({ create: { width: s.size * 2, height: s.size, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
        .composite(small.map((input, i) => ({ input, left: i * s.size, top: 0 }))).webp({ lossless: true, effort: 6 }).toBuffer();
      manifest.sprites[name] = {
        url: await save(`sprites/${name}.webp`, strip), role, id,
        frameWidth: s.size, frameHeight: s.size, frames: 2, anchor: anchor.map(round), bodyHeight: round(bodyRatio * s.size),
      };
    }
  }

  for (const { file, group, size, dot, rows, fill = 0, rim = 0, cuts = false, corner = false, tiny = [], glow = [], colors = 0, rimLight, ...opts } of ICONS) {
    const iconFile = path.join(RAW, `${file}.png`);
    if (!(await exists(iconFile))) { missing.push(`${file}.png`); continue; }
    const img = await readSheet(iconFile, dot, null, opts);
    const even = (length, n) => Array.from({ length: n + 1 }, (_, i) => Math.round((i * length) / n));
    const ys = cuts ? findCuts(weightsOf(img, 'y', [0, img.w, 0, img.h]), rows.length) : even(img.h, rows.length);
    const xs = rows.map((names, r) => (cuts ? findCuts(weightsOf(img, 'x', [0, img.w, ys[r], ys[r + 1]]), names.length) : even(img.w, names.length)));
    for (const [r, names] of rows.entries()) for (const [c, name] of names.entries()) {
      if (!name) continue;
      const cell = crop(img, [xs[r][c], xs[r][c + 1], ys[r], ys[r + 1]]);
      if (cuts) clearEdgeScraps(cell);
      if (tiny.includes(name)) clearEnclosedWhite(cell, dot ? 2 : 8);
      const icon = crop(cell, boxOf(cell, (i) => cell.data[i * 4 + 3] > SEE));
      const fit = Math.max(icon.w, icon.h) / (fill || size);
      const dots = fit > 1 ? shrinkDots(icon, Math.round(icon.w / fit), Math.round(icon.h / fit)) : icon;
      if (rim) clearPaleRim(dots, rim, rimLight); // 흰 배경과 섞인 가장자리 도트
      if (glow.includes(name)) clearPaleRim(dots, 2, 150, 255);
      if (colors) {
        limitColors(dots, colors);
        outlineItem(dots);
      }
      const buf = await sharp({ create: { width: size, height: size, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
        .composite([{ input: await toSharp(dots).png().toBuffer(), left: corner ? 0 : (size - dots.w) >> 1, top: corner ? size - dots.h : (size - dots.h) >> 1 }]).webp({ lossless: true, effort: 6 }).toBuffer();
      manifest[group][name] = { url: await save(`${group}/${name}.webp`, buf), width: size, height: size };
      if (group === 'weapons') {
        const { data } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
        manifest[group][name].grip = findGrip({ data, w: size, h: size }, HELD[GRIP_KIND[name.split('_')[1]]].grip).map(round);
      }
    }
  }

  for (const s of TILES) {
    const file = path.join(RAW, `${s.file}.png`);
    if (!(await exists(file))) { missing.push(`${s.file}.png`); continue; }
    const img = await readRaw(file);
    clearWhiteBackground(img);
    const xs = findCuts(weightsOf(img, 'x', [0, img.w, 0, img.h]), s.rows[0].length);
    const ys = findCuts(weightsOf(img, 'y', [0, img.w, 0, img.h]), s.rows.length);
    for (const [r, names] of s.rows.entries()) for (const [c, name] of names.entries()) {
      const cell = crop(img, [xs[c], xs[c + 1], ys[r], ys[r + 1]]);
      const [x0, x1, y0, y1] = boxOf(cell, bodyMask(cell));
      const cut = 1 + Math.round((x1 - x0) * (s.inset?.[name] ?? 0));
      const tile = crop(cell, [x0 + cut, x1 - cut, y0 + cut, y1 - cut]); // 흰 배경과 섞인 가장자리 한 줄은 버린다
      if (s.marks[name]) coverMark(tile, s.marks[name]);
      const dots = shrinkDots(tile, s.size, s.size);
      clearPaleRim(dots);
      if (!name.includes('floor')) clearBrightRim(dots);
      const buf = await toSharp(dots).webp({ lossless: true, effort: 6 }).toBuffer();
      manifest.tiles[name] = { url: await save(`tiles/${name}.webp`, buf), width: s.size, height: s.size };
    }
  }

  // 7H 강화 모루 [대기, 두드리는 순간]. 원본이 투명 배경이라 그대로 잘라 줄인다. 두 그림은 받침이 같은 자리에 오게 같은 크기로 자른다
  for (const [name, left] of [['forge_anvil', 120], ['forge_anvil_hit', 781]]) {
    const { data, info } = await sharp(path.join(RAW, 'sheet_forge_anvil_v2.png')).extract({ left, top: 98, width: 408, height: 582 })
      .resize(136, 194, { kernel: 'cubic' }).raw().toBuffer({ resolveWithObject: true });
    for (let i = 3; i < data.length; i += 4) data[i] = data[i] < 128 ? 0 : 255; // 옅은 번짐과 별 표시를 지운다
    const buf = await sharp(data, { raw: info }).webp({ lossless: true, effort: 6 }).toBuffer();
    manifest.icons[name] = { url: await save(`icons/${name}.webp`, buf), width: info.width, height: info.height };
  }
  await writeFile(path.join(OUT, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`합계 ${(total / 1024).toFixed(0)} KB · UI ${Object.keys(manifest.ui).length}종, 아이콘 ${Object.keys(manifest.icons).length}종, 스프라이트 ${Object.keys(manifest.sprites).length}종, 타일 ${Object.keys(manifest.tiles).length}종, 드롭 ${Object.keys(manifest.drops).length}종, 무기 ${Object.keys(manifest.weapons).length}종, 방어구 ${Object.keys(manifest.armors).length}종, 마을 ${Object.keys(manifest.village).length}종, 룬·젬 ${Object.keys(manifest.runes).length}종, 부적·인챈트 ${Object.keys(manifest.trinkets).length}종`);
  if (missing.length) console.log(`원본이 없어 건너뜀 (게임은 예전 결과나 코드 도트를 쓴다): ${missing.join(', ')}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
